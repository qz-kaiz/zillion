# Autocorrect Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Guesses that resemble a real answer autocorrect to it, and a pixel-style `james → JASMINE` pop-up celebrates it, in Solo and every Rocket Party mode.

**Architecture:** The matcher (`src/core/match.ts`) gains a third tier, `kind: 'autocorrect'`, after exact and typo. Solo carries an `autocorrected` flag on the Answer. Party carries the typed text on the `answer` event. One UI module (`src/ui/autocorrectPop.ts`) draws the pop-up for both.

**Tech Stack:** TypeScript, Vite 8, Vitest 5 (node env, `tests/**/*.test.ts`), plain DOM via `h()` from `src/ui/dom.ts`.

**Spec:** `docs/superpowers/specs/2026-12-07-autocorrect-design.md`

## Global Constraints

- Tier order: exact → typo (unchanged, `kind: 'fuzzy'`, no pop-up) → autocorrect (`kind: 'autocorrect'`, pop-up).
- Autocorrect needs an input key of at least 3 characters. With `len = max(inputLen, spellingLen)`, the same first letter allows `ceil(len × 0.5)` edits. A different first letter allows `floor(len × 0.34)` edits.
- Fewest edits wins. Ties go to the higher `popularity` (missing counts as 0), then to the earlier answer in `validAnswers`.
- Party: answers already said are excluded from the autocorrect tier only.
- Scoring is unchanged.
- Pop-up: pixel font (`--font-pixel`), cyan "AUTOCORRECT!" label, typed word struck through in `--ink-dim`, corrected word in `--gold` with a glow. Scramble about 40 ms per letter. Honors `prefers-reduced-motion`. Sound: `playSound('repeat', { rate: 1.5 })`. No new ElevenLabs generations.

## Review Focus

1. Short real typos ("Chda", "arn") now autocorrect instead of being rejected. Expected under the spec; old tests pinning rejection are updated, not deleted.
2. A guess that equals an already-said answer in party must still be a "repeat". The exclusion applies only to the autocorrect tier, not to exact or typo. Test in Task 1.
3. Gibberish ("xqzt", "qwerty" for fruit) stays invalid. Test in Task 1.
4. Rejoining mid-game replays old `answer` events. Pop-ups must not stack up: honor the existing `quietEvents` flag. Covered in Task 4 Step 2.
5. An answer typed in a different case or with spaces ("JAMES ") shows what the player typed, trimmed, in the pop-up. Test in Task 2 (`typedLabel`).

---

### Task 1: Autocorrect tier in the matcher

**Files:**
- Modify: `src/core/match.ts`
- Test: `tests/match.test.ts`

**Interfaces:**
- Produces: `type MatchKind = 'exact' | 'fuzzy' | 'autocorrect' | 'none'`; `Matcher.match(raw: string, opts?: { exclude?: ReadonlySet<AnswerId> }): MatchResult`.

- [ ] **Step 1: Write failing tests** in a new `describe('autocorrect', …)` block, using an inline flower question (`jasmine` popularity 3, `daisy`, `dahlia`, `rose`, `tulip`) and an inline fruit question (`apple`, `banana`, `cherry`, `kiwi`, `blueberry`, `strawberry`):

```ts
expect(flowers.match('james')).toEqual({ answerId: 'jasmine', kind: 'autocorrect' });
expect(fruit.match('blubry')).toEqual({ answerId: 'blueberry', kind: 'autocorrect' });
expect(fruit.match('xqzt')).toEqual({ answerId: null, kind: 'none' });
expect(fruit.match('qwerty')).toEqual({ answerId: null, kind: 'none' });
expect(fruit.match('ab').answerId).toBeNull();                 // under 3 characters
expect(fruit.match('Banana').kind).toBe('exact');             // tier order
expect(fruit.match('bananna').kind).toBe('fuzzy');            // small typo stays silent
expect(flowers.match('james', { exclude: new Set(['jasmine']) }).answerId).not.toBe('jasmine');
expect(flowers.match('jasmine', { exclude: new Set(['jasmine']) }).answerId).toBe('jasmine'); // exact ignores exclude
// tie → popularity: 'mixx' is 2 edits from both 'mint' (popularity 1) and 'mild' (popularity 9);
// 4-letter words get no typo allowance, so only the autocorrect tier can match
expect(tieQ.match('mixx').answerId).toBe('mild');
expect(tieNoPop.match('mixx').answerId).toBe('mint');          // no popularity → first listed
```

Update the three existing assertions that pinned rejection: `body.match('arn')` → `kind: 'autocorrect'`, `africa.match('Chda')` → `answerId: 'chad'`, `m.match('Austrlia')` → `answerId: 'austria'` (tie, first listed). Rename the tests to say why.

- [ ] **Step 2: Run** `npx vitest run tests/match.test.ts`. Expected: FAIL (no autocorrect tier).
- [ ] **Step 3: Implement** the tier in `createMatcher`, after the typo tier returns nothing. Keep a per-answer list of compact spellings with the answer's index and popularity. Loop over the key variants and spellings, using `editDistance(v, spelling, allowed)` with the allowance from Global Constraints, and skip excluded ids.
- [ ] **Step 4: Run** `npx vitest run tests/match.test.ts`. Expected: PASS. Then `npm test > $W/t1.log`. Any other test whose "invalid" input now autocorrects gets a ruling: change its input to true gibberish if the test is about invalid handling.
- [ ] **Step 5: Commit** `feat(match): generous autocorrect tier`.

### Task 2: The pop-up

**Files:**
- Create: `src/ui/autocorrectPop.ts`, `tests/autocorrectPop.test.ts`
- Modify: `src/ui/styles.css` (append an `/* Autocorrect */` section)

**Interfaces:**
- Produces: `scrambleFrames(from: string, to: string, rand: () => number): string[]`; `typedLabel(raw: string): string`; `showAutocorrect(host: HTMLElement, typed: string, corrected: string, opts?: { className?: string }): Promise<void>`. The promise resolves when the pop-up is gone (about 1.6 s).

- [ ] **Step 1: Failing tests:**

```ts
const f = scrambleFrames('james', 'jasmine', () => 0.5);
expect(f.at(-1)).toBe('JASMINE');
expect(f.length).toBe('jasmine'.length + 1);   // one frame per settled letter, plus the start
expect(f[0]!.length).toBe(7);                  // always the target's length
expect(f[3]!.slice(0, 3)).toBe('JAS');         // letters settle left to right
expect(typedLabel('  JAMES ')).toBe('james');
expect(typedLabel('a'.repeat(40)).length).toBeLessThanOrEqual(19); // long input trimmed with …
```

- [ ] **Step 2: Run** `npx vitest run tests/autocorrectPop.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement.** In `scrambleFrames`, frame *i* has the first *i* letters of `to` (uppercased) and random A–Z for the rest. In `typedLabel`: trim, lowercase, and cap at 18 characters plus `…`. `showAutocorrect` builds `.ac-pop > .ac-label "AUTOCORRECT!" + .ac-row(.ac-from <s>, .ac-arrow "➜", .ac-to)`, appends it to `host`, steps the frames every 40 ms (or jumps straight to the last frame with reduced motion), plays the sound, adds `.out` at 1.3 s and removes the element at 1.6 s. CSS: panel look (`--panel`, 3px `--panel-edge` border like `.panel`), the `pop` bounce on entry, `.out` floats up 16px and fades, and `.ac-to` uses `text-shadow: 0 0 10px var(--gold)`.
- [ ] **Step 4: Run** the test again. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ui): autocorrect pop-up`.

### Task 3: Solo

**Files:**
- Modify: `src/core/round.ts` (Judgement), `src/core/model.ts` (Answer), `src/core/session.ts` (`judge`), `src/ui/app.ts` (`land`)
- Test: `tests/session.test.ts` (or the existing session test file)

**Interfaces:**
- Consumes: `Matcher.match` from Task 1, `showAutocorrect` and `typedLabel` from Task 2.
- Produces: `Judgement.autocorrected?: true` and `Answer.autocorrected?: true`, set only when the match kind is `'autocorrect'`, so existing `toEqual` checks still hold.

- [ ] **Step 1: Failing test:** a session over the flower question; `await s.attempt('james')` gives `{ kind: 'done', answer: expect.objectContaining({ matchedAnswerId: 'jasmine', autocorrected: true }) }`; an exact answer has no `autocorrected` key.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement.** `judge` spreads `{ autocorrected: true }` when `kind === 'autocorrect'`. In `app.ts` `land`, before `launchSequence`, when `answer.autocorrected` is set: `await showAutocorrect(<question panel>, typedLabel(answer.raw), <matched canonical>)`.
- [ ] **Step 4: Run** `npm test > $W/t3.log`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(solo): show autocorrections`.

### Task 4: Rocket Party

**Files:**
- Modify: `src/core/party.ts` (PartyJudgement, the `answer` event), `src/services/partyController.ts` (`handleAnswer`), `src/ui/party/liveBox.ts`, `src/ui/party/partyApp.ts`
- Test: `tests/party.test.ts` (the existing party core test file)

**Interfaces:**
- Consumes: Task 1 `exclude`, Task 2 `showAutocorrect` and `typedLabel`.
- Produces: `PartyJudgement.typed?: string`; event `{ type: 'answer'; …; typed?: string }` (the key is present only when autocorrected); `LiveBoxes.autocorrect(playerId: string, typed: string, canonical: string): void`.

- [ ] **Step 1: Failing test:** `submitPartyAnswer` with `typed: 'james'` emits an `answer` event whose `typed` is `'james'`. Without `typed`, the event has no `typed` key.
- [ ] **Step 2: Implement.** `handleAnswer` calls `m.match(raw, { exclude: new Set(s.said.map((a) => a.answerId)) })` and passes `typed: typedLabel(raw)` when the kind is `'autocorrect'`. `LiveBoxes.autocorrect` finds the player's box and calls `showAutocorrect(box.wrap, …, { className: 'ac-live' })`, sitting above the card. In `partyApp` `case 'answer'`: `if (e.typed && !quietEvents) live.autocorrect(e.playerId, e.typed, e.canonical);`.
- [ ] **Step 3: Run** `npm run typecheck && npm test > $W/t4.log && npm run build`. Expected: clean, all pass, build OK.
- [ ] **Step 4: Browser check** (headless Chrome via the puppeteer harness with `--disable-gpu`). In Solo, type a resembling guess for the current prompt: `.ac-pop` appears with `AUTOCORRECT!`, the typed word struck through, and the gold answer. It is removed by 2 s, then the launch continues. Take a screenshot.
- [ ] **Step 5: Commit** `feat(party): autocorrections over the rocket`.
