# Autocorrect: generous guessing with a "james → jasmine" pop-up

Date: 2026-12-07 · Status: draft for approval · Size: small change

## Intent

Players who don't know an answer type something random, hoping it autocorrects
into a real answer. Make that work fairly often, as long as the guess resembles
a real answer, and celebrate it with a pop-up in the game's pixel style. It
applies to Solo and every Rocket Party mode.

## Goals / non-goals / anti-goals

- Goal: guesses with real resemblance land on an answer ("james" → "jasmine" for flowers).
- Goal: a pop-up `james → jasmine` whenever a guess is autocorrected into a different word.
- Non-goal: "always lands". Gibberish with no resemblance ("xqzt") stays "Not a valid answer".
- Anti-goal: random mashing landing on jackpot-rare answers more often than common ones.
- Anti-goal: autocorrecting onto an answer already said in party (that would just be a "repeat").
- Typing on other players' turns: already shipped on `main` (not yet pushed). No change needed.

## Approaches

| | Approach | Trade-off |
|---|---|---|
| A | Loosen the typo rule to about half the word | Simple, but allows odd jumps and many ties |
| B | New autocorrect tier: about half, same first letter, ties → common answer | Feels like phone autocorrect, but strict about the first letter |
| C | Letter-pair overlap | Misses "james" → "jasmine". Ruled out |

**Chosen: a mix of A and B** (the user's pick).

## Design

### Matching (`src/core/match.ts`)

The tiers run in order, and the first hit wins:

1. **Exact** (unchanged): `kind: 'exact'`.
2. **Typo** (unchanged allowance and unique-closest rule): `kind: 'fuzzy'`. No pop-up.
3. **Autocorrect** (new): `kind: 'autocorrect'`. The input key must be at least 3 characters.
   For each spelling, with `len = max(inputLen, spellingLen)`:
   - same first letter → allowed edits `ceil(len × 0.5)` (B's rule, rounded up so "james" → "jasmine", 4 edits of 7, counts)
   - different first letter → allowed edits `floor(len × 0.34)` (A's looser rule, kept tighter)

   The candidate with the fewest edits wins. Ties go to the higher `popularity`
   (missing counts as 0), then to the first answer in the list.
   `match(raw, { exclude })` skips answer ids in `exclude` for this tier only.

`MatchResult` gains nothing else: the caller already has `raw` and the canonical name.

### Solo (`session.ts`, `app.ts`)

The `Answer`/judgement carries `autocorrected: boolean`. When it's true, the
question screen shows the pop-up for about 1.3 s, then launches as normal.
Scoring is unchanged: the answer scores like any other.

### Party (`partyController.ts`, `party.ts`, `partyApp.ts`, `liveBox.ts`)

The host passes the ids already said as `exclude`. The `answer` event gains an optional
`typed?: string` (what the player typed) when the match kind was autocorrect.
Everyone's screen shows the pop-up above that player's rocket, before the
normal success burst.

### The pop-up

```
  ┌──────────────────────────────┐
  │  AUTOCORRECT!                │   pixel font, cyan label
  │  j̶a̶m̶e̶s̶  ➜  JASMINE          │   typed text struck through in dim ink,
  └──────────────────────────────┘   corrected word in gold, glowing
```

It pops in with the same scale-bounce as the countdown. Letters of the typed word
scramble into the corrected word, about 40 ms per letter. It holds, then floats
up and fades. With reduced motion it shows still and fades. The sound is the
existing `repeat` blip at a higher pitch, so no new ElevenLabs credits are spent.

## Left to the builder

- Exact animation timings and colors, within the theme variables (`--gold`, `--cyan`, `--font-pixel`).
- Tests: tier order; "james" → "jasmine"; gibberish rejected; exclude works; ties go to popularity.
