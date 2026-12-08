-- Zillion: Daily Zillion scores and leaderboard.
-- Run once in the Supabase SQL editor (Dashboard > SQL Editor > New query),
-- after 001_answers.sql. Safe to run again.
-- Same pattern as 001: row level security on with no policies; players only
-- reach the table through the functions below.
--
-- A "day" is a Hawaii-time date (UTC-10), the same key the game computes.

create table if not exists public.daily_scores (
  play_date   date        not null,
  player_id   uuid        not null,
  name        text        not null check (char_length(name) between 1 and 14),
  score       int         not null check (score between 0 and 700),
  plutos      int         not null default 0 check (plutos between 0 and 7),
  answers     jsonb       not null default '[]'::jsonb,
  created_at  timestamptz not null default now(),
  primary key (play_date, player_id)
);

create index if not exists daily_scores_rank_idx on public.daily_scores (play_date, score desc, created_at);

alter table public.daily_scores enable row level security;
revoke all on public.daily_scores from anon, authenticated;

-- Today's date in Hawaii.
create or replace function public.daily_today() returns date
language sql stable as $$
  select (now() at time zone 'Pacific/Honolulu')::date;
$$;

-- Store a player's one score for a day. A second score for the same day is
-- ignored (first play counts). Only today or yesterday are accepted, to allow
-- a game that started just before midnight. Returns {"rank": n, "players": m,
-- "accepted": true|false}.
create or replace function public.submit_daily_score(
  p_player_id uuid,
  p_play_date date,
  p_name text,
  p_score int,
  p_plutos int,
  p_answers jsonb default '[]'::jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_name text := left(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'), 14);
  v_accepted boolean := false;
  v_rank int;
  v_players int;
  v_mine int;
begin
  if p_play_date not in (daily_today(), daily_today() - 1) then
    raise exception 'Daily scores are only taken for today';
  end if;
  if v_name = '' then v_name := 'Pilot'; end if;
  if jsonb_typeof(p_answers) <> 'array' or pg_column_size(p_answers) > 8000 then
    p_answers := '[]'::jsonb;
  end if;

  insert into daily_scores (play_date, player_id, name, score, plutos, answers)
  values (p_play_date, p_player_id, v_name, greatest(0, least(700, p_score)), greatest(0, least(7, p_plutos)), p_answers)
  on conflict (play_date, player_id) do nothing;
  v_accepted := found;

  select score into v_mine from daily_scores where play_date = p_play_date and player_id = p_player_id;
  select count(*) + 1 into v_rank from daily_scores where play_date = p_play_date and score > v_mine;
  select count(*) into v_players from daily_scores where play_date = p_play_date;
  return jsonb_build_object('rank', v_rank, 'players', v_players, 'accepted', v_accepted);
end $$;

-- Has this player already played this day? Lets a new browser on the same
-- device id see its result instead of a fresh game.
create or replace function public.daily_played(p_player_id uuid, p_play_date date) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select jsonb_build_object('score', score, 'plutos', plutos, 'answers', answers)
       from daily_scores where play_date = p_play_date and player_id = p_player_id),
    'null'::jsonb);
$$;

-- Top players for a day: [{"rank":1,"name":"Kaiz","score":512,"plutos":2,"me":true}, ...]
-- p_player_id only marks the caller's own row; ids are never returned.
create or replace function public.daily_leaderboard(p_play_date date, p_player_id uuid default null, p_limit int default 20)
returns jsonb
language sql stable security definer set search_path = public as $$
  with ranked as (
    select name, score, plutos, player_id,
           rank() over (order by score desc) as rnk,
           row_number() over (order by score desc, created_at) as pos
    from daily_scores
    where play_date = p_play_date
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'rank', rnk, 'name', name, 'score', score, 'plutos', plutos,
           'me', (p_player_id is not null and player_id = p_player_id))
         order by pos), '[]'::jsonb)
  from ranked
  where pos <= least(greatest(p_limit, 1), 100)
     or (p_player_id is not null and player_id = p_player_id);
$$;

-- All-time board: total of every daily score, with days played and the
-- player's most recent name.
create or replace function public.daily_leaderboard_all_time(p_player_id uuid default null, p_limit int default 20)
returns jsonb
language sql stable security definer set search_path = public as $$
  with totals as (
    select player_id,
           sum(score)::int as score,
           sum(plutos)::int as plutos,
           count(*)::int as days,
           (array_agg(name order by play_date desc))[1] as name
    from daily_scores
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

revoke all on function public.submit_daily_score(uuid, date, text, int, int, jsonb) from public;
revoke all on function public.daily_played(uuid, date) from public;
revoke all on function public.daily_leaderboard(date, uuid, int) from public;
revoke all on function public.daily_leaderboard_all_time(uuid, int) from public;
grant execute on function public.daily_today() to anon, authenticated;
grant execute on function public.submit_daily_score(uuid, date, text, int, int, jsonb) to anon, authenticated;
grant execute on function public.daily_played(uuid, date) to anon, authenticated;
grant execute on function public.daily_leaderboard(date, uuid, int) to anon, authenticated;
grant execute on function public.daily_leaderboard_all_time(uuid, int) to anon, authenticated;
