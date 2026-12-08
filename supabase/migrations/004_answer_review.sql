-- Zillion: review the answers players typed that matched nothing.
-- Needs 001_answers.sql and 002_analytics.sql. Run once in the Supabase SQL
-- editor (Dashboard > SQL Editor > New query); safe to run again.
--
-- The owner dashboard (admin.html, "Answers that didn't count") lists unmatched
-- answers per prompt. The owner can accept one as a new valid answer, accept it
-- as another spelling of an existing answer, or dismiss it. Accepted answers:
--   * count in the game right away (the game reads get_answer_additions), and
--   * are copied into the question sheet at the next sync, then marked synced,
--     after which the game's own question files carry them.
-- Nothing personal is stored here: only the prompt id, the typed text and the
-- owner's decision. Typed text was already kept by 001_answers.sql.

-- Grouping key for typed text: lowercase, punctuation to spaces, one space
-- between words, leading "the/a/an" dropped. Close to the game's normalize().
create or replace function public.review_key(p_raw text) returns text
language sql immutable set search_path = public as $$
  select regexp_replace(
    btrim(regexp_replace(regexp_replace(lower(coalesce(p_raw, '')), '[''‘’`]', '', 'g'), '[^[:alnum:]]+', ' ', 'g')),
    '^(the|a|an) ', '');
$$;

create index if not exists answers_unmatched_key_idx
  on public.answers (question_id, public.review_key(raw)) where answer_id is null;

create table if not exists public.answer_reviews (
  question_id  text        not null check (char_length(question_id) <= 64),
  typed        text        not null check (char_length(typed) between 1 and 80),  -- review_key(raw)
  decision     text        not null check (decision in ('valid', 'alias', 'dismissed')),
  answer_id    text                 check (char_length(answer_id) <= 128),        -- new id ('valid') or existing id ('alias')
  label        text                 check (char_length(label) <= 80),             -- display name for a new answer
  planet       text                 check (planet in ('moon','mercury','venus','mars','jupiter','saturn','uranus','neptune')),
  backfilled   int         not null default 0,  -- past answers re-credited when accepted
  decided_at   timestamptz not null default now(),
  decided_by   uuid,
  synced_at    timestamptz,                     -- set once the sheet and game files carry it
  primary key (question_id, typed),
  check (decision = 'dismissed' or answer_id is not null),
  check (decision <> 'valid' or label is not null)
);

alter table public.answer_reviews enable row level security;
revoke all on public.answer_reviews from anon, authenticated;

-- Unmatched answers in the last p_days, grouped per prompt and typed text,
-- most common first, leaving out anything already decided. Admins only.
create or replace function public.review_unmatched(p_days int default 30, p_limit int default 1000)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 3650));
  result jsonb;
begin
  if not public.is_analytics_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  with grouped as (
    select a.question_id,
           public.review_key(a.raw)    as typed,
           count(*)                    as times,
           count(distinct a.player_id) as players,
           max(a.created_at)           as last_seen,
           mode() within group (order by btrim(a.raw)) as sample
    from public.answers a
    where a.answer_id is null
      and a.created_at >= since
      and public.review_key(a.raw) <> ''
    group by 1, 2
  )
  select coalesce(jsonb_agg(to_jsonb(g) order by g.players desc, g.times desc, g.question_id), '[]'::jsonb)
  into result
  from (
    select g.* from grouped g
    where not exists (select 1 from public.answer_reviews r where r.question_id = g.question_id and r.typed = g.typed)
    order by g.players desc, g.times desc
    limit least(greatest(coalesce(p_limit, 1000), 1), 5000)
  ) g;
  return result;
end $$;

-- Every decision, newest first. Admins only.
create or replace function public.review_decisions() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_analytics_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(r) - 'decided_by' order by r.decided_at desc)
    from public.answer_reviews r
  ), '[]'::jsonb);
end $$;

-- Re-credit (p_sign 1) or un-credit (p_sign -1) past answers with this typed
-- text, so an accepted answer's rarity reflects everyone who already gave it.
create or replace function public.review_recount(p_question_id text, p_typed text, p_answer_id text, p_sign int)
returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with changed as (
    update public.answers a
    set answer_id = case when p_sign > 0 then p_answer_id else null end
    where a.question_id = p_question_id
      and public.review_key(a.raw) = p_typed
      and (case when p_sign > 0 then a.answer_id is null else a.answer_id = p_answer_id end)
    returning a.player_id, a.play_date, a.mode
  )
  -- One count per player per day per mode, the same rule submit_answer uses.
  select count(*) into n from (
    select distinct player_id, play_date, mode from changed where mode in ('solo', 'daily')
  ) x;
  if n > 0 then
    insert into public.answer_counts (question_id, answer_id, count)
    values (p_question_id, p_answer_id, greatest(n * p_sign, 0))
    on conflict (question_id, answer_id)
      do update set count = greatest(answer_counts.count + n * p_sign, 0);
  end if;
  return n;
end $$;

-- Record a decision. p_decision: 'valid' (new answer p_answer_id named
-- p_label, landing on p_planet), 'alias' (another spelling of the existing
-- answer p_answer_id) or 'dismissed'. Admins only.
create or replace function public.review_decide(
  p_question_id text,
  p_typed text,
  p_decision text,
  p_answer_id text default null,
  p_label text default null,
  p_planet text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  k text := public.review_key(p_typed);
  n int := 0;
  rec public.answer_reviews;
begin
  if not public.is_analytics_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if k = '' then
    raise exception 'empty answer';
  end if;
  if exists (select 1 from public.answer_reviews where question_id = p_question_id and typed = k) then
    raise exception 'already decided: undo it first';
  end if;
  if p_decision in ('valid', 'alias') then
    n := public.review_recount(p_question_id, k, p_answer_id, 1);
  end if;
  insert into public.answer_reviews (question_id, typed, decision, answer_id, label, planet, backfilled, decided_by)
  values (
    p_question_id, k, p_decision,
    case when p_decision = 'dismissed' then null else nullif(btrim(p_answer_id), '') end,
    case when p_decision = 'valid' then nullif(btrim(p_label), '') end,
    case when p_decision = 'valid' then nullif(p_planet, '') end,
    n, auth.uid()
  )
  returning * into rec;
  return to_jsonb(rec) - 'decided_by';
end $$;

-- Take a decision back (not once it is in the sheet). Admins only.
create or replace function public.review_undo(p_question_id text, p_typed text) returns void
language plpgsql security definer set search_path = public as $$
declare r public.answer_reviews;
begin
  if not public.is_analytics_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  select * into r from public.answer_reviews where question_id = p_question_id and typed = p_typed;
  if not found then return; end if;
  if r.synced_at is not null then
    raise exception 'already in the sheet: remove it there instead';
  end if;
  if r.decision in ('valid', 'alias') then
    perform public.review_recount(r.question_id, r.typed, r.answer_id, -1);
  end if;
  delete from public.answer_reviews where question_id = p_question_id and typed = p_typed;
end $$;

-- Mark accepted answers as carried by the sheet and the deployed game files.
-- p_keys: [{"question_id": "...", "typed": "..."}]; null marks every accepted,
-- unsynced answer. Returns how many were marked. Admins only.
create or replace function public.review_mark_synced(p_keys jsonb default null) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_analytics_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  update public.answer_reviews r set synced_at = now()
  where r.synced_at is null
    and r.decision in ('valid', 'alias')
    and (p_keys is null or exists (
      select 1 from jsonb_array_elements(p_keys) k
      where k->>'question_id' = r.question_id and k->>'typed' = r.typed
    ));
  get diagnostics n = row_count;
  return n;
end $$;

-- What the game adds on top of its question files: accepted answers that the
-- sheet does not carry yet. Public; holds only owner-approved text.
create or replace function public.get_answer_additions() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'q', question_id, 'typed', typed, 'kind', decision,
    'id', answer_id, 'label', label, 'planet', planet
  ) order by decided_at), '[]'::jsonb)
  from public.answer_reviews
  where decision in ('valid', 'alias') and synced_at is null;
$$;

-- ---------------------------------------------------------------- grants

revoke all on function public.review_key(text) from public;
revoke all on function public.review_unmatched(int, int) from public;
revoke all on function public.review_decisions() from public;
revoke all on function public.review_recount(text, text, text, int) from public, anon, authenticated;
revoke all on function public.review_decide(text, text, text, text, text, text) from public;
revoke all on function public.review_undo(text, text) from public;
revoke all on function public.review_mark_synced(jsonb) from public;
revoke all on function public.get_answer_additions() from public;

grant execute on function public.review_unmatched(int, int) to authenticated;
grant execute on function public.review_decisions() to authenticated;
grant execute on function public.review_decide(text, text, text, text, text, text) to authenticated;
grant execute on function public.review_undo(text, text) to authenticated;
grant execute on function public.review_mark_synced(jsonb) to authenticated;
grant execute on function public.get_answer_additions() to anon, authenticated;
