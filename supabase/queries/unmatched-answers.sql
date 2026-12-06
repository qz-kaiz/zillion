-- Answers players typed that matched no valid answer, most common first.
-- Run in the Supabase SQL editor (Dashboard > SQL Editor) after a game night.
-- Each row is a candidate for a new valid answer or alias: add it to the
-- question's spec (scripts/questions/specs/) or hand sheet
-- (scripts/questions/hand/), then rebuild the question files.
--
-- Set the window by changing the interval; add a question_id filter to focus.
select
  question_id,
  lower(trim(raw))           as typed,
  count(*)                   as times,
  count(distinct player_id)  as players,
  max(created_at)            as last_seen
from public.answers
where answer_id is null
  and trim(raw) <> ''
  and created_at > now() - interval '30 days'
group by question_id, lower(trim(raw))
order by times desc, question_id
limit 200;
