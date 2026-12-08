# Answers that didn't count

Every answer a player types is stored in `public.answers` (from
`001_answers.sql`), including the ones that match no valid answer
(`answer_id` is null). Rocket Party answers to 18+ prompts are never sent.
The owner dashboard (`/zillion/admin.html`, section **Answers that didn't
count**) lists those unmatched answers per prompt, most players first, and lets
you act on each one:

- **Add as valid**: makes it a new answer to that prompt. Pick its name and a
  starting planet (Moon to Neptune; real answer counts take over as players
  give it).
- **Same as…**: counts it as another spelling of an existing answer.
- **Dismiss**: hides it from the list. Nothing else changes.

Accepting an answer (either way) takes effect **right away**: the game reads
the accepted list when it loads (`get_answer_additions`) and adds it on top of
the question files. Earlier answers with the same text are re-credited, so its
rarity reflects everyone who already gave it. **Undo** reverses all of that,
as long as it hasn't been marked as in the sheet.

The filter chips show answers given by **2+ players** (the default) or by
**Everyone**. The dashboard's time range (Today, 7, 30, 90 days) applies.
Answers that now count, because of an alias or answer added since, drop off the
list on their own.

Preview with sample data at `/zillion/admin.html?demo` (nothing is saved).

## Getting accepted answers into the sheet

The Google Sheet stays the source of truth. Accepted answers wait in the
**Accepted, waiting for the sheet** box until the next sync:

1. **New answers**: *Copy new rows for the sheet* copies one row per new answer
   in the Answers tab's column order (Question ID, Prompt, Answer, Aliases,
   Rarity, Popularity, Est. planet, Status, Notes, Answer ID). Paste them at the
   bottom of the Answers tab. The Answer ID is filled in so that the player
   counts already collected stay attached.
2. **Other spellings**: the box lists them as `typed → Answer`. Add each to the
   Aliases cell of that answer's row.
3. Sync the sheet into the game as usual (`docs/question-sheet.md`) and merge.
4. Once the updated game is live, press **Mark all as in the sheet**. Marking
   early is harmless only if the deploy is already out; before that, players
   would stop getting credit for those answers until it is.

Claude can do steps 1 to 4 when asked to "sync accepted answers into the sheet".

## Database

`supabase/migrations/004_answer_review.sql` (run once in the Supabase SQL
editor; safe to run again). It adds the `answer_reviews` table and these
functions:

| Function | Who | What |
| --- | --- | --- |
| `review_unmatched(days, limit)` | admins | unmatched answers grouped by prompt and typed text, leaving out decided ones |
| `review_decisions()` | admins | every decision |
| `review_decide(...)` / `review_undo(...)` | admins | accept, alias or dismiss; take it back |
| `review_mark_synced(keys)` | admins | mark accepted answers as carried by the sheet |
| `get_answer_additions()` | everyone | accepted answers not yet in the sheet (only text you approved) |

Admins are the users in `analytics_admins` (see `docs/analytics.md`).
Typed text is grouped by `review_key()`: lowercase, punctuation removed, one
space between words, a leading "the/a/an" dropped. No personal data is added:
the table holds the prompt id, the typed text and your decision.
