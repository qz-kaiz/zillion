-- Zillion: anonymous usage analytics and diagnostics.
-- Run once in the Supabase SQL editor after 001_answers.sql. Safe to re-run.
--
-- Privacy: events carry a random visitor id made on the device, a session id,
-- and coarse facts (device type, browser family, OS family, language, referrer
-- site, scores, error messages with URLs and ids stripped). No IP address,
-- name, email, user agent string or typed answer is stored here.
--
-- Access: the browser can only call track_events (write-only, rate limited).
-- Reading is through analytics_dashboard, which works only for a signed-in
-- Supabase user listed in analytics_admins.

-- ---------------------------------------------------------------- tables

create table if not exists public.analytics_events (
  id          bigint generated always as identity primary key,
  visitor_id  uuid        not null,
  session_id  uuid        not null,
  name        text        not null check (name in (
                'visit', 'ping', 'round_start', 'round_end', 'round_quit',
                'party_create', 'party_join', 'party_start', 'party_end',
                'error', 'backend_error')),
  mode        text        check (mode in ('solo', 'daily', 'party')),
  props       jsonb       not null default '{}'::jsonb
                          check (jsonb_typeof(props) = 'object' and pg_column_size(props) <= 2048),
  created_at  timestamptz not null default now()
);

create index if not exists analytics_events_time_idx on public.analytics_events (created_at);
create index if not exists analytics_events_name_time_idx on public.analytics_events (name, created_at);
create index if not exists analytics_events_visitor_time_idx on public.analytics_events (visitor_id, created_at);

-- Who may read the dashboard. Add yourself by hand (see docs/analytics.md).
create table if not exists public.analytics_admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

alter table public.analytics_events enable row level security;
alter table public.analytics_admins enable row level security;
revoke all on public.analytics_events, public.analytics_admins from anon, authenticated;

-- ---------------------------------------------------------------- write

-- Store up to 25 events for one visitor. Unknown event names and oversized
-- props are dropped. A visitor sending more than 300 events in 10 minutes, or
-- everyone together sending more than 5000 in a minute, is quietly ignored.
create or replace function public.track_events(
  p_visitor_id uuid,
  p_session_id uuid,
  p_events jsonb
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_visitor_id is null or p_session_id is null or jsonb_typeof(p_events) <> 'array' then
    return;
  end if;

  if (select count(*) from public.analytics_events
      where visitor_id = p_visitor_id and created_at > now() - interval '10 minutes') > 300 then
    return;
  end if;
  if (select count(*) from public.analytics_events
      where created_at > now() - interval '1 minute') > 5000 then
    return;
  end if;

  insert into public.analytics_events (visitor_id, session_id, name, mode, props)
  select p_visitor_id, p_session_id, e->>'name',
         case when e->>'mode' in ('solo', 'daily', 'party') then e->>'mode' end,
         case when jsonb_typeof(e->'props') = 'object' then e->'props' else '{}'::jsonb end
  from (select value as e from jsonb_array_elements(p_events) limit 25) batch
  where jsonb_typeof(e) = 'object'
    and e->>'name' in ('visit', 'ping', 'round_start', 'round_end', 'round_quit',
                       'party_create', 'party_join', 'party_start', 'party_end',
                       'error', 'backend_error')
    and (jsonb_typeof(e->'props') is distinct from 'object' or pg_column_size(e->'props') <= 2048);
end $$;

-- ---------------------------------------------------------------- read

create or replace function public.is_analytics_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.analytics_admins where user_id = auth.uid());
$$;

-- Everything the dashboard shows, in one call. p_days: 1..365.
-- p_tz: an IANA time zone name for day boundaries, e.g. 'America/New_York'.
create or replace function public.analytics_dashboard(p_days int default 30, p_tz text default 'UTC')
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  tz    text := 'UTC';
  days  int  := least(greatest(coalesce(p_days, 30), 1), 365);
  today date;
  since timestamptz;
  result jsonb;
  answers jsonb;
begin
  if not public.is_analytics_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  if exists (select 1 from pg_timezone_names where name = p_tz) then
    tz := p_tz;
  end if;
  today := (now() at time zone tz)::date;
  since := ((today - (days - 1))::timestamp at time zone tz);

  -- Answer counts come from 001_answers.sql; leave them out if it isn't installed.
  if to_regclass('public.answers') is not null then
    execute $q$
      select jsonb_build_object(
        'stored_range',  count(*) filter (where created_at >= $1),
        'invalid_range', count(*) filter (where created_at >= $1 and answer_id is null),
        'stored_all',    count(*))
      from public.answers
    $q$ into answers using since;
  end if;

  with ev as (
    select e.*, (e.created_at at time zone tz)::date as day
    from public.analytics_events e
    where e.created_at >= since
  ),
  visits as (select * from ev where name = 'visit'),
  daily as (
    select d::date as day,
           count(distinct ev.visitor_id)                                   as visitors,
           count(distinct ev.session_id)                                   as sessions,
           count(*) filter (where ev.name = 'round_start')                 as rounds_started,
           count(*) filter (where ev.name = 'round_end')                   as rounds_completed,
           count(*) filter (where ev.name = 'party_start')                 as party_games,
           count(*) filter (where ev.name in ('error', 'backend_error'))   as errors
    from generate_series(today - (days - 1), today, interval '1 day') d
    left join ev on ev.day = d::date
    group by d
    order by d
  ),
  modes as (
    select coalesce(mode, 'solo') as mode,
           count(*) filter (where name = 'round_start') as started,
           count(*) filter (where name = 'round_end')   as completed,
           count(*) filter (where name = 'round_quit')  as quit,
           round(avg((props->>'score')::numeric) filter (where name = 'round_end'
                 and props->>'score' ~ '^-?[0-9]+(\.[0-9]+)?$'), 1) as avg_score,
           round(avg((props->>'valid')::numeric) filter (where name = 'round_end'
                 and props->>'valid' ~ '^[0-9]+$'), 2) as avg_valid,
           round(avg((props->>'answered')::numeric) filter (where name = 'round_quit'
                 and props->>'answered' ~ '^[0-9]+$'), 2) as avg_answered_before_quit
    from ev
    where name in ('round_start', 'round_end', 'round_quit')
    group by 1
  ),
  breakdown as (
    select k, coalesce(nullif(props->>k, ''), 'unknown') as label, count(distinct visitor_id) as n
    from visits, unnest(array['device', 'browser', 'os', 'lang', 'ref']) k
    group by 1, 2
  ),
  errs as (
    select name as kind,
           coalesce(props->>'kind', props->>'op', '') as sub,
           left(coalesce(props->>'msg', ''), 200) as msg,
           nullif(props->>'src', '') as src,
           count(*) as n,
           count(distinct visitor_id) as visitors,
           max(created_at) as last_seen
    from ev
    where name in ('error', 'backend_error')
    group by 1, 2, 3, 4
    order by n desc, last_seen desc
    limit 25
  )
  select jsonb_build_object(
    'generated_at', now(),
    'tz', tz,
    'days', days,
    'now', jsonb_build_object(
      'active', (select count(distinct visitor_id) from public.analytics_events
                 where created_at > now() - interval '5 minutes'),
      'in_party', (select count(distinct visitor_id) from public.analytics_events
                   where created_at > now() - interval '5 minutes' and mode = 'party')
    ),
    'totals', jsonb_build_object(
      'visitors_today', (select count(distinct visitor_id) from ev where day = today),
      'visitors_7d',    (select count(distinct visitor_id) from ev where day > today - 7),
      'visitors_range', (select count(distinct visitor_id) from ev),
      'sessions_range', (select count(distinct session_id) from ev),
      'new_visitors_range', (select count(distinct visitor_id) from visits where props->>'returning' = 'false'),
      'rounds_started', (select count(*) from ev where name = 'round_start'),
      'rounds_completed', (select count(*) from ev where name = 'round_end'),
      'errors', (select count(*) from ev where name in ('error', 'backend_error')),
      'all_time_visitors', (select count(distinct visitor_id) from public.analytics_events)
    ),
    'daily', (select coalesce(jsonb_agg(daily), '[]'::jsonb) from daily),
    'modes', (select coalesce(jsonb_agg(modes), '[]'::jsonb) from modes),
    'breakdown', (select coalesce(jsonb_object_agg(k, items), '{}'::jsonb) from (
        select k, jsonb_agg(jsonb_build_object('label', label, 'n', n) order by n desc) as items
        from (select *, row_number() over (partition by k order by n desc) as r from breakdown) b
        where r <= 10
        group by k) x),
    'party', jsonb_build_object(
      'rooms_created', (select count(distinct props->>'room') from ev where name = 'party_create'),
      'joins',         (select count(*) from ev where name = 'party_join'),
      'games_started', (select count(*) from ev where name = 'party_start'),
      'games_finished',(select count(*) from ev where name = 'party_end'),
      'avg_players',   (select round(avg((props->>'players')::numeric), 1) from ev
                        where name = 'party_start' and props->>'players' ~ '^[0-9]+$')
    ),
    'perf', jsonb_build_object(
      'load_ms_p50', (select percentile_cont(0.5) within group (order by (props->>'load_ms')::numeric)
                      from visits where props->>'load_ms' ~ '^[0-9]+$'),
      'load_ms_p90', (select percentile_cont(0.9) within group (order by (props->>'load_ms')::numeric)
                      from visits where props->>'load_ms' ~ '^[0-9]+$')
    ),
    'errors', (select coalesce(jsonb_agg(errs), '[]'::jsonb) from errs),
    'answers', answers
  ) into result;

  return result;
end $$;

-- Delete events older than p_days (default about 13 months). Admins only.
create or replace function public.analytics_purge(p_days int default 400) returns bigint
language plpgsql security definer set search_path = public as $$
declare n bigint;
begin
  if not public.is_analytics_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  delete from public.analytics_events where created_at < now() - make_interval(days => greatest(p_days, 30));
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------- grants

revoke all on function public.track_events(uuid, uuid, jsonb) from public;
revoke all on function public.is_analytics_admin() from public;
revoke all on function public.analytics_dashboard(int, text) from public;
revoke all on function public.analytics_purge(int) from public;

grant execute on function public.track_events(uuid, uuid, jsonb) to anon, authenticated;
grant execute on function public.is_analytics_admin() to authenticated;
grant execute on function public.analytics_dashboard(int, text) to authenticated;
grant execute on function public.analytics_purge(int) to authenticated;
