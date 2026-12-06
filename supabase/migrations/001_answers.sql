-- Zillion: answer storage and rarity counts.
-- Run once in the Supabase SQL editor (Dashboard > SQL Editor > New query).
-- Players never touch the tables directly: row level security is on with
-- no policies, and the two functions below are the only way in.

create extension if not exists pgcrypto;

-- Every submitted answer, valid or not.
create table if not exists public.answers (
  id           bigint generated always as identity primary key,
  player_id    uuid        not null,
  question_id  text        not null check (char_length(question_id) <= 64),
  answer_id    text                 check (char_length(answer_id) <= 128),  -- null = no match
  raw          text        not null check (char_length(raw) <= 80),
  mode         text        not null default 'solo' check (mode in ('solo', 'daily', 'party')),
  play_date    date        not null default (now() at time zone 'utc')::date,
  created_at   timestamptz not null default now()
);

create index if not exists answers_question_idx on public.answers (question_id, answer_id);
create index if not exists answers_unmatched_idx on public.answers (question_id) where answer_id is null;

-- Running totals per valid answer, kept in step by a trigger so reads stay cheap.
create table if not exists public.answer_counts (
  question_id  text   not null,
  answer_id    text   not null,
  count        bigint not null default 0,
  primary key (question_id, answer_id)
);

create or replace function public.bump_answer_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Party answers are kept for review but never count toward rarity.
  if new.answer_id is not null and new.mode in ('solo', 'daily') then
    insert into public.answer_counts (question_id, answer_id, count)
    values (new.question_id, new.answer_id, 1)
    on conflict (question_id, answer_id) do update set count = answer_counts.count + 1;
  end if;
  return new;
end $$;

drop trigger if exists answers_bump_count on public.answers;
create trigger answers_bump_count after insert on public.answers
  for each row execute function public.bump_answer_count();

alter table public.answers enable row level security;
alter table public.answer_counts enable row level security;

-- Counts for one question: {"counts": {"kenya": 12, ...}, "total": 40}
create or replace function public.get_stats(p_question_id text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'counts', coalesce(jsonb_object_agg(answer_id, count), '{}'::jsonb),
    'total',  coalesce(sum(count), 0)
  )
  from public.answer_counts
  where question_id = p_question_id;
$$;

-- Store one answer. A player's valid answer counts once per question per day
-- per mode; invalid attempts are always stored (for review) and never block
-- a later valid answer. In party mode each distinct answer is stored once.
create or replace function public.submit_answer(
  p_player_id uuid,
  p_question_id text,
  p_answer_id text,
  p_raw text,
  p_mode text default 'solo'
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if nullif(p_answer_id, '') is not null and exists (
    select 1 from public.answers
    where player_id = p_player_id
      and question_id = p_question_id
      and mode = p_mode
      and play_date = (now() at time zone 'utc')::date
      and answer_id is not null
      and (p_mode <> 'party' or answer_id = p_answer_id)
  ) then
    return;  -- already counted today: ignore quietly
  end if;

  insert into public.answers (player_id, question_id, answer_id, raw, mode)
  values (p_player_id, p_question_id, nullif(p_answer_id, ''), left(coalesce(p_raw, ''), 80), p_mode);
end $$;

-- Only the functions are exposed to the browser.
revoke all on public.answers, public.answer_counts from anon, authenticated;
revoke all on function public.bump_answer_count() from public, anon, authenticated;
grant execute on function public.get_stats(text) to anon, authenticated;
grant execute on function public.submit_answer(uuid, text, text, text, text) to anon, authenticated;
