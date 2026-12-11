-- One-off: reopen the Dec 11 2026 Daily for everyone (Kaiz, Dec 11).
-- Some players got the Daily without the soccer prompt, so every Dec 11
-- score is moved into daily_scores_reset and players can play again; the
-- game (DAILY_RESETS in src/core/daily.ts) forgets the earlier local play.
-- Nothing is lost: to undo, insert the rows back from daily_scores_reset.
-- Run once in the Supabase SQL editor.

create table if not exists public.daily_scores_reset (
  like public.daily_scores,
  reset_at timestamptz not null default now()
);
alter table public.daily_scores_reset enable row level security;
revoke all on public.daily_scores_reset from anon, authenticated;

with moved as (
  delete from public.daily_scores where play_date = date '2026-12-11' returning *
)
insert into public.daily_scores_reset (play_date, player_id, name, score, plutos, answers, created_at)
select play_date, player_id, name, score, plutos, answers, created_at from moved;

select count(*) as moved from public.daily_scores_reset where play_date = date '2026-12-11';
