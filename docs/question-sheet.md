# Question sheet

The question bank lives in a Google Sheet, [Zillion question bank](https://docs.google.com/spreadsheets/d/15hiNCCIUVamThOKT9_ZQgqWpvewH0TG_osNrsPVOk1Q/edit). The game's `src/content/genres/*.json` files are built from it.

## Tabs

- **Questions**: ID, Genre, Prompt, Status (Live/Off), Time (sec), Source, then columns filled in for you: answer counts, the top answer's estimated share, the Pluto answer, how many answers land on Neptune, Flags and Similar prompts.
- **Answers**: one row per valid answer. Question ID, Answer, Aliases (comma separated), Rarity (a planet you pick), Popularity (data), Est. planet, Status (Off removes it), Notes, Answer ID (keeps player counts attached; leave blank on new rows).
- **Planets**: the share band and points for each planet.

## Rarity

An answer's rarity comes from, in order: the planet picked in **Rarity** (the answer gets the share in the middle of that planet's band), then **Popularity (data)** (raw score; only ratios within a question matter), else it counts as a deep cut. A question with any picked planet is tagged `rarity:fixed`: its shares are worked out at import and used as they are (alpha 1, not scaled up to 100%).

**One Pluto per prompt.** Each question has exactly one Pluto answer (`plutoAnswerId`): the answer picked as Pluto in Rarity, otherwise the answer with the lowest popularity (first on a tie). It always lands on Pluto; every other answer stops at Neptune, however rare. A second Pluto pick in one question is treated as Neptune, with a warning. The rule is applied in the game by `createOnePlutoRarityProvider`.

## Syncing

1. Download both tabs to `scripts/questions/sheet-data/questions.csv` and `answers.csv` (Claude can do this with the Google Sheets connector), or run `npm run sheet:import -- --google` when the sheet is shared as "Anyone with the link can view".
2. `npm run sheet:import` rebuilds the genre JSON and refreshes the estimate and flag columns in the CSVs. `-- --check` only reports problems.
3. Paste the refreshed computed columns back into the sheet (Questions I:M, Answers G and J).

The **Question sheet** GitHub Action (Actions tab, Run workflow) does steps 1 and 2 with `--google` and commits to the chosen branch.

`npm run sheet:export` writes the CSVs from the current genre JSON. It was used to seed the sheet; running it again would lose planet picks, so import from the sheet instead.

The older pipeline (`questions:build` from specs and cache, `build:hand` from hand CSVs) still works for fetching data for new questions, but its output overwrites the genre JSON: copy new questions into the sheet rather than committing that output.

## Flags

- **Pluto picked automatically**: other answers are exactly as rare as the automatic Pluto answer, so pick one in Rarity.
- **Pile-up**: over half the answers land on one planet (usually Neptune, now that only one answer can reach Pluto).
- **Narrow spread**: answers use five or fewer of the nine planets.
- The tier rules from `TIER_RULES` (too few answers, top answer too flat or too big, no common answers, too few deep cuts).
