# Usage analytics and diagnostics

The game sends a few anonymous events to Supabase. The owner reads them on a
private dashboard at **`/zillion/admin.html`** (preview it with sample data at
`/zillion/admin.html?demo`, no sign-in needed).

## One-time setup in Supabase (about 5 minutes)

1. **Create the tables and functions.** Supabase dashboard → SQL Editor → New
   query → paste all of `supabase/migrations/002_analytics.sql` → Run. It is
   safe to run again later.
2. **Make your dashboard login.** Authentication → Users → Add user → Create new
   user. Enter your email and a strong password, tick *Auto Confirm User*, and
   save. (Nothing in the game uses accounts; this one exists only for the
   dashboard.)
3. **Allow that login to read the dashboard.** SQL Editor, replacing the email:

   ```sql
   insert into public.analytics_admins (user_id)
   select id from auth.users where email = 'you@example.com';
   ```

4. **Recommended: turn off public sign-ups.** Authentication → Sign In / Providers
   → turn off *Allow new users to sign up*. Even with sign-ups on, a stranger's
   account can't read anything, because only users in `analytics_admins` can,
   but there is no reason to leave it open.

Then open `https://qz-kaiz.github.io/zillion/admin.html` and sign in. Opening the
dashboard also stops counting your own visits on that browser. On another
device, visit the game once with `?notrack` added to the address to do the same
(`?track` turns counting back on).

## What is collected

| Event | When | Extra facts |
| --- | --- | --- |
| `visit` | page load | device type, browser family, OS family, language (e.g. `en`), referring site (host only), new or returning, load time |
| `ping` | every minute while the tab is visible (max 2 h) | current mode, for "playing now" |
| `round_start` / `round_end` / `round_quit` | solo rounds | score, valid and blank answers, seconds; answers given before quitting |
| `party_create` / `party_join` / `party_start` / `party_end` | Rocket Party | room code, player count, party mode (games are reported by the host only) |
| `error` | uncaught JS errors, failed promises, files that fail to load | message with URLs, emails, ids and long numbers removed; file name and line |
| `backend_error` | rarity backend or party connection failures | short message |

Each device gets a random visitor id (separate from the player id used for
answers) and a session id that resets after 30 quiet minutes. **Not stored:**
IP address, user agent string, emails, typed answers, exact location.
Visitors with Global Privacy Control or Do Not Track turned on, bots and
automated browsers are not tracked at all.

## Player names (Pilots)

The dashboard's **Pilots** list shows the names players type on the entrance
screen, who is playing right now and in which mode, and each named player's
rounds, party games and visits. It needs
`supabase/migrations/006_player_names.sql` (run it once in the SQL editor);
names are kept from then on. A name is stored with the same random visitor and
session ids as the events above (table `analytics_names`), sent through
`track_name`, which is write-only and rate limited. Only `analytics_players`
reads it, for admins only. Visitors who aren't tracked never send a name.
`analytics_purge` clears old names along with old events.

## Answers that didn't count

The dashboard also lists the answers players typed that matched nothing, with buttons to accept them. It needs `supabase/migrations/004_answer_review.sql`; see `docs/answer-review.md`.

## How it is protected

- The browser can only call `track_events`. It can't read anything back: both
  tables have row level security on, no policies, and no grants to `anon`.
- `track_events` accepts at most 25 events per call, only known event names,
  props up to 2 KB, ignores a visitor sending more than 300 events in 10
  minutes, and ignores everyone once 5000 events arrive in one minute.
  Someone could still send made-up events with made-up ids; the caps keep
  that from flooding the database, and the numbers would show it.
- `analytics_dashboard` and `analytics_purge` check `auth.uid()` against
  `analytics_admins` and refuse everyone else, including other signed-in users.
- The dashboard puts all text in the page with `textContent`, so a junk event
  can't inject markup.

## Housekeeping

Events are kept until you delete them. To drop events older than about 13
months, run this in the Supabase SQL editor:
`delete from public.analytics_events where created_at < now() - interval '400 days';`.
