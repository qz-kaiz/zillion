-- Zillion: the names players type on the entrance screen, for the owner's
-- dashboard (admin.html, "Pilots"). Run once in the Supabase SQL editor after
-- 002_analytics.sql. Safe to run again.
--
-- A name is tied to the same random visitor and session ids as the analytics
-- events, so the dashboard can show what each named player did. Visitors who
-- aren't tracked (Do Not Track, Global Privacy Control, ?notrack, bots) never
-- send a name.
--
-- Access: the browser can only call track_name (write-only, rate limited).
-- Reading is through analytics_players, for analytics_admins only.

create table if not exists public.analytics_names (
  visitor_id  uuid        not null,
  session_id  uuid        not null,
  name        text        not null check (char_length(name) between 1 and 14),
  first_seen  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  primary key (session_id, name)
);

create index if not exists analytics_names_visitor_idx on public.analytics_names (visitor_id, last_seen);
create index if not exists analytics_names_seen_idx on public.analytics_names (last_seen);

alter table public.analytics_names enable row level security;
revoke all on public.analytics_names from anon, authenticated;

-- ---------------------------------------------------------------- write

-- Record the name a visitor picked for this session. Cleaned the same way as
-- the game does (control characters out, spaces collapsed, 14 characters).
-- A visitor saving more than 30 names an hour is quietly ignored.
create or replace function public.track_name(p_visitor_id uuid, p_session_id uuid, p_name text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_name text := btrim(left(regexp_replace(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', '', 'g'), '\s+', ' ', 'g'), 14));
begin
  if p_visitor_id is null or p_session_id is null or v_name = '' then
    return;
  end if;
  if (select count(*) from public.analytics_names
      where visitor_id = p_visitor_id and first_seen > now() - interval '1 hour') > 30 then
    return;
  end if;

  insert into public.analytics_names (visitor_id, session_id, name)
  values (p_visitor_id, p_session_id, v_name)
  on conflict (session_id, name) do update set last_seen = now();
end $$;

-- ---------------------------------------------------------------- read

-- One row per named visitor seen in the last p_days days, playing-now first:
-- [{"name":"Kaiz","other_names":["K"],"first_seen":..,"last_seen":..,
--   "active":true,"mode_now":"party","rounds_started":4,"rounds_finished":3,
--   "party_games":1,"visits":2}, ...]
create or replace function public.analytics_players(p_days int default 30, p_tz text default 'UTC')
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  tz    text := 'UTC';
  days  int  := least(greatest(coalesce(p_days, 30), 1), 365);
  since timestamptz;
  result jsonb;
begin
  if not public.is_analytics_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if exists (select 1 from pg_timezone_names where name = p_tz) then
    tz := p_tz;
  end if;
  since := (((now() at time zone tz)::date - (days - 1))::timestamp at time zone tz);

  with names as (
    select visitor_id,
           (array_agg(name order by last_seen desc))[1] as name,
           array_agg(distinct name) as all_names,
           min(first_seen) as first_seen,
           max(last_seen) as name_seen
    from public.analytics_names
    where last_seen >= since
    group by visitor_id
  ),
  ev as (
    select e.visitor_id,
           max(e.created_at) as last_event,
           count(*) filter (where e.name = 'round_start') as rounds_started,
           count(*) filter (where e.name = 'round_end') as rounds_finished,
           count(*) filter (where e.name in ('party_create', 'party_join')) as party_games,
           count(distinct e.session_id) as visits
    from public.analytics_events e
    join names n using (visitor_id)
    where e.created_at >= since
    group by e.visitor_id
  ),
  live as (
    select distinct on (visitor_id) visitor_id, mode
    from public.analytics_events
    where created_at > now() - interval '5 minutes'
    order by visitor_id, created_at desc, id desc
  ),
  rows as (
    select n.name,
           array(select x from unnest(n.all_names) x where x <> n.name order by x) as other_names,
           n.first_seen,
           greatest(n.name_seen, ev.last_event) as last_seen,
           (live.visitor_id is not null) as active,
           live.mode as mode_now,
           coalesce(ev.rounds_started, 0) as rounds_started,
           coalesce(ev.rounds_finished, 0) as rounds_finished,
           coalesce(ev.party_games, 0) as party_games,
           greatest(coalesce(ev.visits, 0), 1) as visits
    from names n
    left join ev using (visitor_id)
    left join live using (visitor_id)
    order by (live.visitor_id is not null) desc, greatest(n.name_seen, ev.last_event) desc
    limit 300
  )
  select coalesce(jsonb_agg(to_jsonb(rows)), '[]'::jsonb) into result from rows;

  return result;
end $$;

-- Same as in 002, now also clearing old names. Admins only.
create or replace function public.analytics_purge(p_days int default 400) returns bigint
language plpgsql security definer set search_path = public as $$
declare n bigint;
begin
  if not public.is_analytics_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  delete from public.analytics_events where created_at < now() - make_interval(days => greatest(p_days, 30));
  get diagnostics n = row_count;
  delete from public.analytics_names where last_seen < now() - make_interval(days => greatest(p_days, 30));
  return n;
end $$;

-- ---------------------------------------------------------------- grants

revoke all on function public.track_name(uuid, uuid, text) from public;
revoke all on function public.analytics_players(int, text) from public;
grant execute on function public.track_name(uuid, uuid, text) to anon, authenticated;
grant execute on function public.analytics_players(int, text) to authenticated;
