# Question sheet

The question bank lives in a Google Sheet, [Zillion question bank](https://docs.google.com/spreadsheets/d/15hiNCCIUVamThOKT9_ZQgqWpvewH0TG_osNrsPVOk1Q/edit). The game's `src/content/genres/*.json` files are built from it.

## Tabs

- **Questions**: ID, Genre, Prompt, Status (Live/Off), Time (sec), Source, then columns filled in for you: answer counts, the top answer's estimated share, the Pluto answer, how many answers land on Neptune, Flags and Similar prompts. Last comes **Family** (column O): give template prompts the same family name (e.g. `Wordplay prefix` for POLY-, MICRO-, TRANS-...). A whole family counts as one prompt when rounds are drawn, so it shows up no more often than any single prompt, and a round or party game uses at most one variant. Leave it blank for normal prompts. Then **Match** (column P): `strict` turns off autocorrect for the prompt, so only exact spellings, aliases and 1-2 letter typos count. Use it for long lists of real names (e.g. current football players), where autocorrect would accept made-up names.
- **Answers**: one row per valid answer. Question ID, Answer, Aliases (comma separated), Rarity (a planet you pick), Popularity (data), Est. planet, Status (Off removes it), Notes, Answer ID (keeps player counts attached; leave blank on new rows).
- **Planets**: the share band and points for each planet.

## Rarity

Before real answers come in, each prompt's answers are ranked by **Popularity (data)** and dealt into planet bands by share of the answer list (`src/core/bands.ts`): the most popular 30% land on the Moon, the next 10% on Mercury, the next 40% on Venus, Mars, Jupiter and Saturn (10% each), and the rarest 20% on Uranus and Neptune (10% each). Ties go to the shorter answer, then to sheet order. On word games, each letter past five costs a little rank, so short everyday words sit near the Moon and long, unusual words are rewarded. The most popular answer is always on the Moon. A planet picked in **Rarity** beats the ranking. Real answer counts take over as they come in (they outweigh the estimate after about 50 answers to a question).

**One Pluto per prompt.** Each question has exactly one Pluto answer (`plutoAnswerId`): the answer picked as Pluto in Rarity, otherwise the answer with the lowest popularity (first on a tie). It always lands on Pluto; every other answer stops at Neptune, however rare. A second Pluto pick in one question is treated as Neptune, with a warning. The rule is applied in the game by `createOnePlutoRarityProvider`.

## Syncing

1. Download both tabs to `scripts/questions/sheet-data/questions.csv` and `answers.csv` (Claude can do this with the Google Sheets connector), or run `npm run sheet:import -- --google` when the sheet is shared as "Anyone with the link can view".
2. `npm run sheet:import` rebuilds the genre JSON and refreshes the estimate and flag columns in the CSVs. `-- --check` only reports problems.
3. Paste the refreshed computed columns back into the sheet (Questions I:M, Answers G and J).

Answers accepted on the dashboard (**Answers that didn't count**) wait there until a sync: copy them into the Answers tab before step 1, and mark them as in the sheet once the update is live. See `docs/answer-review.md`.

The **Question sheet** GitHub Action (Actions tab, Run workflow) does steps 1 and 2 with `--google` and commits to the chosen branch.

`npm run sheet:export` writes the CSVs from the current genre JSON. It was used to seed the sheet; running it again would lose planet picks, so import from the sheet instead.

The older pipeline (`questions:build` from specs and cache, `build:hand` from hand CSVs) still works for fetching data for new questions, but its output overwrites the genre JSON: copy new questions into the sheet rather than committing that output.

## Fixes from player data

`scripts/questions/fixes/apply.py <fixes>.json` applies a batch of aliases, planet picks and new answers (from the "Answers that didn't count" data) to `sheet-data/answers.csv` and writes the matching sheet edits. Run `npm run sheet:import` after it, then copy the edits into the sheet. `2026-12-09-player-data.json` is the first batch.

The matcher also ignores category words: "Gobi Desert" matches Gobi, "Volcanoes National Park" matches Volcanoes, and "Qing" matches Qing dynasty (see `src/core/match.ts`). Word games are left out, since there the word is the answer.

## Flags

- **Pluto picked automatically**: other answers are exactly as rare as the automatic Pluto answer, so pick one in Rarity.
- **Pile-up**: over half the answers land on one planet (usually Neptune, now that only one answer can reach Pluto).
- **Narrow spread**: answers use five or fewer of the nine planets.
- The tier rules from `TIER_RULES` (too few answers, top answer too flat or too big, no common answers, too few deep cuts).

## 18+ prompts (Rocket Party only)

Rows with Genre `18+` (or `nsfw`) build into `src/content/genres/nsfw.json`. They never appear in Solo or Daily, and in Rocket Party only after the host taps "Unlock 18+ prompts" twice in Mission Control. Answers to them are never sent to the server. Note that the site is public and prompts ship in the page code, so anyone who digs through it could read them.
