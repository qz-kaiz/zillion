# Daily Zillion

One fixed set of 7 prompts a day, the same for everyone, one play per day, and a leaderboard.

- **The day** turns over at midnight Hawaii time (UTC-10). Change `DAILY_UTC_OFFSET_HOURS` in `src/core/daily.ts` and `daily_today()` in the migration together if that ever moves.
- **Same prompts for everyone** with no server: every phone picks today's 7 from the date (`dailyQuestions`). 18+ prompts are never used.
- **Adding prompts doesn't reshuffle a day already started**: `npm run sheet:import` gives every new prompt `dailyFrom` = tomorrow. Merge an import PR the day it is made, or the date can pass before it goes live. Turning a prompt Off, or deleting it, does change future days' sets (not a problem, just expect it). The 200 prompts in the launch PR have no `dailyFrom`, since Daily launches with them.
- **Pinning a prompt**: `DAILY_PINS` in `src/core/daily.ts` maps a day to a prompt ID. That prompt is played first and the other 6 are drawn from the other genres as usual. A pin is ignored until its prompt is in the bank and eligible that day, and a test checks every pin.
- **One play per day**: this device remembers today's result (localStorage `zillion.daily`), and the server keeps only the first score per device id per day.
- **Scores are computed on the phone**, so a determined cheater could send a fake one. Fine for friends; a server-side re-score is possible later.
- **Leaderboard**: Today (Daily scores only; top 20, your row always shown) and All time (every Daily score plus every finished Unlimited flight, with days played). Names are the name picked on the entrance screen that day.
- **Unlimited counts toward All time**: each finished Unlimited (Solo) flight is banked once (`submit_unlimited_score`, with a flight id from the browser so a retried send never counts twice). A flight scores at most 700, and the server banks at most one flight per player every 45 seconds, so spamming the function can't run up a total. The results screen shows "+N all-time · total T" and a Leaderboard button that opens All time. Rocket Party doesn't count.

## One-time Supabase setup

Run `supabase/migrations/003_daily.sql` in the Supabase SQL editor (Dashboard → SQL Editor → New query → paste → Run). It is safe to run again. Until it is run, Daily still plays and saves your score on the device, and the leaderboard says it is offline.

## Streaks, sharing and yesterday's rarest

- **Streak**: days in a row this device played the Daily (localStorage `zillion.dailyDays`, no accounts). It stays alive until the end of today (Hawaii time), and the home screen nudges "Play today for a 4-day streak". The Daily results screen shows a streak badge. Logic: `src/core/streak.ts`.
- **Share card**: after the Daily, and on the home screen once it is played, "Share" opens the phone's share sheet or copies text to the clipboard on a computer. One planet emoji per answer (🌕 Moon … 🔵 Neptune, 🌟 Pluto, ⬛ no launch), score, Plutos, rank and streak. No answers, so no spoilers. Text: `src/core/share.ts`.
- **Yesterday's rarest answers**: a closed panel on the home screen (left sidebar on wide screens) that reveals, per prompt of yesterday's Daily, the valid answer the fewest Daily players gave. A prompt that is also in today's set is left out. Counts come from `daily_answer_counts` in `supabase/migrations/005_daily_reveal.sql`, which only answers for days before today, so today's answers can't leak. Until that migration is run, the panel falls back to all-time counts ("Said once, ever").

### One-time Supabase setup for the reveal

Run `supabase/migrations/005_daily_reveal.sql` in the Supabase SQL editor (Dashboard → SQL Editor → New query → paste → Run). Safe to run again.

### One-time Supabase setup for Unlimited on the all-time board

Run `supabase/migrations/006_unlimited_scores.sql` in the Supabase SQL editor (Dashboard → SQL Editor → New query → paste → Run). Safe to run again. Until it is run, Unlimited flights don't count, the results screen says the leaderboard is offline, and All time stays Daily-only. Run it before merging the code that sends Unlimited scores.
