# Daily Zillion

One fixed set of 7 prompts a day, the same for everyone, one play per day, and a leaderboard.

- **The day** turns over at midnight Hawaii time (UTC-10). Change `DAILY_UTC_OFFSET_HOURS` in `src/core/daily.ts` and `daily_today()` in the migration together if that ever moves.
- **Same prompts for everyone** with no server: every phone picks today's 7 from the date (`dailyQuestions`). 18+ prompts are never used.
- **Adding prompts doesn't reshuffle a day already started**: `npm run sheet:import` gives every new prompt `dailyFrom` = tomorrow. Merge an import PR the day it is made, or the date can pass before it goes live. Turning a prompt Off, or deleting it, does change future days' sets (not a problem, just expect it). The 200 prompts in the launch PR have no `dailyFrom`, since Daily launches with them.
- **Pinning a prompt**: `DAILY_PINS` in `src/core/daily.ts` maps a day to a prompt ID. That prompt is played first and the other 6 are drawn from the other genres as usual. A pin is ignored until its prompt is in the bank and eligible that day, and a test checks every pin.
- **One play per day**: this device remembers today's result (localStorage `zillion.daily`), and the server keeps only the first score per device id per day.
- **Scores are computed on the phone**, so a determined cheater could send a fake one. Fine for friends; a server-side re-score is possible later.
- **Leaderboard**: Today (top 20, your row always shown) and All time (total of daily scores, with days played). Names are the name picked on the entrance screen that day.

## One-time Supabase setup

Run `supabase/migrations/003_daily.sql` in the Supabase SQL editor (Dashboard → SQL Editor → New query → paste → Run). It is safe to run again. Until it is run, Daily still plays and saves your score on the device, and the leaderboard says it is offline.
