-- Zillion: Unlimited flights count toward the all-time leaderboard.
-- Run once in the Supabase SQL editor (Dashboard > SQL Editor > New query),
-- after 003_daily.sql. Safe to run again.
--
-- Every finished Unlimited (Solo) flight adds its score to the player's
-- all-time total, next to their Daily scores, so playing more climbs the
-- board. Today's board stays Daily-only.
--
-- Same trust model as Daily: players reach the table only through the
-- functions below. A flight scores at most 700 (7 prompts x 100), and a
-- player can bank one flight every 45 seconds, about as fast as a real
-- flight can be played, so spamming the function can't run up a total.

create table if not exists public.unlimited_flights (
  flight_id   uuid        primary key,
  player_id   uuid        not null,
  name        text        not null check (char_length(name) between 1 and 14),
  score       int         not null check (score between 0 and 700),
  plutos      int         not null default 0 check (plutos between 0 and 7),
  created_at  timestamptz not null default now()
);

create index if not exists unlimited_flights_player_idx on public.unlimited_flights (player_id, created_at desc);

alter table public.unlimited_flights enable row level security;
revoke all on public.unlimited_flights from anon, authenticated;

-- Bank one finished Unlimited flight. p_flight_id is made by the browser, so a
-- retried send never counts twice. Returns {"accepted": true|false,
-- "total": <all-time score after this flight>}.
create or replace function public.submit_unlimited_score(
  p_player_id uuid,
  p_flight_id uuid,
  p_name text,
  p_score int,
  p_plutos int
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_name text := left(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'), 14);
  v_accepted boolean := false;
  v_total int;
begin
  if v_name = '' then v_name := 'Pilot'; end if;
  -- One flight at a time per player, so two sends can't both slip past the gap check.
  perform pg_advisory_xact_lock(hashtext('unlimited:' || p_player_id::text));

  if not exists (select 1 from unlimited_flights where flight_id = p_flight_id)
     and not exists (
       select 1 from unlimited_flights
       where player_id = p_player_id and created_at > now() - interval '45 seconds'
     ) then
    insert into unlimited_flights (flight_id, player_id, name, score, plutos)
    values (p_flight_id, p_player_id, v_name, greatest(0, least(700, p_score)), greatest(0, least(7, p_plutos)));
    v_accepted := true;
  end if;

  select coalesce((select sum(score) from daily_scores where player_id = p_player_id), 0)
       + coalesce((select sum(score) from unlimited_flights where player_id = p_player_id), 0)
    into v_total;
  return jsonb_build_object('accepted', v_accepted, 'total', v_total);
end $$;

-- All-time board: every Daily score plus every Unlimited flight. "days" is
-- the number of days the player played either; the name is their latest.
create or replace function public.daily_leaderboard_all_time(p_player_id uuid default null, p_limit int default 20)
returns jsonb
language sql stable security definer set search_path = public as $$
  with plays as (
    select player_id, score, plutos, name, created_at, play_date as day
    from daily_scores
    union all
    select player_id, score, plutos, name, created_at, (created_at at time zone 'Pacific/Honolulu')::date
    from unlimited_flights
  ),
  totals as (
    select player_id,
           sum(score)::int as score,
           sum(plutos)::int as plutos,
           count(distinct day)::int as days,
           (array_agg(name order by created_at desc))[1] as name
    from plays
    group by player_id
  ),
  ranked as (
    select *, rank() over (order by score desc) as rnk,
              row_number() over (order by score desc, days, name) as pos
    from totals
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'rank', rnk, 'name', name, 'score', score, 'plutos', plutos, 'days', days,
           'me', (p_player_id is not null and player_id = p_player_id))
         order by pos), '[]'::jsonb)
  from ranked
  where pos <= least(greatest(p_limit, 1), 100)
     or (p_player_id is not null and player_id = p_player_id);
$$;

revoke all on function public.submit_unlimited_score(uuid, uuid, text, int, int) from public;
revoke all on function public.daily_leaderboard_all_time(uuid, int) from public;
grant execute on function public.submit_unlimited_score(uuid, uuid, text, int, int) to anon, authenticated;
grant execute on function public.daily_leaderboard_all_time(uuid, int) to anon, authenticated;
