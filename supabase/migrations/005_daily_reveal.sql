-- Zillion: "Yesterday's rarest answers" on the home screen.
-- Run once in the Supabase SQL editor (Dashboard > SQL Editor > New query),
-- after 001_answers.sql and 003_daily.sql. Safe to run again.
-- Until it is run, the game falls back to all-time answer counts.

-- Daily answers by time, for the lookup below.
create index if not exists answers_daily_time_idx on public.answers (created_at) where mode = 'daily';

-- How many players gave each valid answer to the given prompts in one past
-- day's Daily (Hawaii-time day). Only days before today are answered, so
-- today's answers are never revealed while people are still playing.
-- {"players": 12, "questions": {"q-id": {"answer-id": 3, ...}, ...}}
create or replace function public.daily_answer_counts(p_play_date date, p_question_ids text[])
returns jsonb
language sql stable security definer set search_path = public as $$
  with picked as (
    select a.question_id, a.answer_id, count(distinct a.player_id)::int as n
    from answers a
    where p_play_date < daily_today()
      and a.mode = 'daily'
      and a.answer_id is not null
      and a.question_id = any (p_question_ids[1:10])
      and a.created_at >= (p_play_date::timestamp at time zone 'Pacific/Honolulu')
      and a.created_at <  ((p_play_date + 1)::timestamp at time zone 'Pacific/Honolulu')
    group by a.question_id, a.answer_id
  ),
  per_question as (
    select question_id, jsonb_object_agg(answer_id, n) as counts
    from picked
    group by question_id
  )
  select jsonb_build_object(
    'players', (select count(*) from daily_scores where play_date = p_play_date and p_play_date < daily_today()),
    'questions', coalesce((select jsonb_object_agg(question_id, counts) from per_question), '{}'::jsonb)
  );
$$;

revoke all on function public.daily_answer_counts(date, text[]) from public;
grant execute on function public.daily_answer_counts(date, text[]) to anon, authenticated;
