# Game Audio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ElevenLabs-generated sound effects on every button, keystroke and game moment, plus three crossfading mood music loops (off by default), controlled by Sound effects / Music sliders.

**Architecture:** Pure, unit-tested modules for settings and trigger rules; one Web Audio engine (`src/ui/sound.ts`) with `sfx` and `music` buses; global listeners cover buttons and typing; screens call `setMood()` and events call `playSound()`.

**Tech Stack:** TypeScript, Vite 8 (base `/zillion/`), Vitest 5 (node environment, `tests/**/*.test.ts`), Web Audio API, ElevenLabs connector for generation.

**Spec:** `docs/superpowers/specs/2026-12-07-game-audio-design.md`

## Global Constraints

- Work on branch `audio` (not `main`). Commit locally, never push without asking.
- MP3 files only, in `src/assets/audio/`, imported so Vite hashes them (`import url from '../assets/audio/x.mp3'`).
- SFX mono, 64–96 kbps, mostly < 1 s; total SFX ≤ 600 KB. Music 60–90 s loops, 96–128 kbps, each ≤ 1.5 MB.
- Music default 0 (= off). At music 0, no music file is fetched.
- Settings key `zillion:audio:v2`; migrate `master` from old key `zillion:sound:v1` into `sfx`.
- Credit line in settings, exact copy: `Sounds & music generated with ElevenLabs`.
- Must work in Safari and Chrome on macOS: unlock audio on first gesture; fall back to `webkitAudioContext`.

## Review Focus

1. Typing fast (10+ keys/s) — taps must not lag, stack into distortion, or throw; each tap ≤ 80 ms.
2. Old or corrupted localStorage values — settings must fall back to defaults, never crash startup (test in Task 2).
3. Music slider moved 0 → >0 → 0 rapidly — exactly one track playing or none, no orphaned loops (manual check in Task 6).
4. Pasting text or using autocomplete into an input — at most one tick per input event, no burst (test in Task 3).
5. Audio files failing to load (offline) — game still fully playable and silent, no uncaught errors (`playSound` skips unloaded buffers; checked in Task 4).

---

### Task 1: Generate audio with ElevenLabs + catalog

**Files:**
- Create: `src/assets/audio/{click,key,submit,handoff,ufo,countdown,liftoff,wrong,repeat,land,fail,heart,explode,win}.mp3`
- Create: `src/assets/audio/{calm,play,victory}.mp3`
- Create: `src/ui/audio/catalog.ts`
- Create: `src/assets/audio.d.ts` only if `vite/client` types don't already cover `*.mp3` (they do; skip if typecheck passes).

**Interfaces:**
- Produces: `type SfxId = 'click'|'key'|'submit'|'handoff'|'ufo'|'countdown'|'liftoff'|'wrong'|'repeat'|'land'|'fail'|'heart'|'explode'|'win'`; `type Mood = 'calm'|'play'|'victory'`; `SFX_URLS: Record<SfxId,string>`; `MUSIC_URLS: Record<Mood,string>`.

- [ ] **Step 1:** Generate each SFX with the ElevenLabs sound-effect tool, using the spec's "Character" column as the prompt core plus "retro arcade, space theme, clean, no reverb tail". Durations: `key` 0.1 s, `click` 0.15 s, `submit`/`wrong`/`repeat`/`heart` ≈ 0.4 s, `countdown` 0.3 s, `land`/`fail` ≈ 1 s, `handoff`/`liftoff`/`ufo`/`explode` ≈ 1.5 s, `win` ≈ 2.5 s.
- [ ] **Step 2:** Generate the three music tracks with the ElevenLabs music tool, instrumental, loopable, spacey retro-synth: calm (slow, dreamy, ~80 bpm), play (driving, light tension, ~120 bpm), victory (triumphant, warm, ~100 bpm).
- [ ] **Step 3:** Convert / re-encode to the bitrate limits if needed (`afconvert` is built into macOS; ffmpeg only if present). Trim leading silence on SFX.
- [ ] **Step 4:** Verify sizes: `ls -l src/assets/audio` — SFX total ≤ 600 KB, each music ≤ 1.5 MB.
- [ ] **Step 5:** Write `catalog.ts` with the types and URL maps via static imports.
- [ ] **Step 6:** `npm run typecheck` → no errors. Commit `feat(audio): ElevenLabs sound effects and music`.

### Task 2: Audio settings (pure, TDD)

**Files:**
- Create: `src/ui/audio/audioSettings.ts`
- Test: `tests/audioSettings.test.ts`

**Interfaces:**
- Produces: `interface AudioSettings { sfx: number; music: number; muted: boolean }`; `DEFAULT_AUDIO: AudioSettings = { sfx: 0.7, music: 0, muted: false }`; `parseAudioSettings(v2: string | null, v1: string | null): AudioSettings`.

- [ ] **Step 1: Write failing tests**

```ts
it('defaults with nothing stored', () => expect(parseAudioSettings(null, null)).toEqual({ sfx: 0.7, music: 0, muted: false }));
it('reads v2', () => expect(parseAudioSettings('{"sfx":0.4,"music":0.5,"muted":true}', null)).toEqual({ sfx: 0.4, music: 0.5, muted: true }));
it('migrates v1 master to sfx, music stays off', () => expect(parseAudioSettings(null, '{"master":0.3,"muted":false}')).toEqual({ sfx: 0.3, music: 0, muted: false }));
it('v2 wins over v1', () => expect(parseAudioSettings('{"sfx":0.9}', '{"master":0.1}').sfx).toBe(0.9));
it('survives garbage', () => expect(parseAudioSettings('{not json', '[]')).toEqual(DEFAULT_AUDIO));
it('clamps and rejects non-numbers', () => expect(parseAudioSettings('{"sfx":7,"music":"loud","muted":"yes"}', null)).toEqual({ sfx: 1, music: 0, muted: false }));
```

- [ ] **Step 2:** `npx vitest run tests/audioSettings.test.ts` → FAIL (module missing).
- [ ] **Step 3:** Implement `parseAudioSettings` (clamp to 0..1; `muted` only `true` when literally `true`).
- [ ] **Step 4:** Run again → PASS.
- [ ] **Step 5:** Commit `feat(audio): settings parsing with v1 migration`.

### Task 3: Trigger rules (pure, TDD)

**Files:**
- Create: `src/ui/audio/triggers.ts`
- Test: `tests/audioTriggers.test.ts`

**Interfaces:**
- Produces: `shouldTick(prevLen: number, nextLen: number): boolean`; `keyPitch(r: number): number` (maps `r∈[0,1)` to playback rate in `[0.92, 1.08)`); `moodFor(screen: Screen): Mood` where `type Screen = 'solo-start'|'solo-question'|'solo-launch'|'solo-reveal'|'solo-end'|'party-menu'|'party-lobby'|'party-game'|'party-results'`.

- [ ] **Step 1: Write failing tests**

```ts
it('ticks when text grows', () => expect(shouldTick(3, 4)).toBe(true));
it('silent on delete or no change', () => { expect(shouldTick(4, 3)).toBe(false); expect(shouldTick(4, 4)).toBe(false); });
it('one tick for a paste', () => expect(shouldTick(0, 12)).toBe(true)); // a single call → a single tick
it('pitch range', () => { expect(keyPitch(0)).toBeCloseTo(0.92); expect(keyPitch(0.999)).toBeLessThan(1.08); });
it('moods', () => {
  expect(moodFor('solo-start')).toBe('calm'); expect(moodFor('party-lobby')).toBe('calm'); expect(moodFor('party-menu')).toBe('calm');
  expect(moodFor('solo-question')).toBe('play'); expect(moodFor('solo-reveal')).toBe('play'); expect(moodFor('party-game')).toBe('play');
  expect(moodFor('solo-end')).toBe('victory'); expect(moodFor('party-results')).toBe('victory');
});
```

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(audio): typing and mood trigger rules`.

### Task 4: Engine rewrite (`src/ui/sound.ts`)

**Files:**
- Modify (rewrite): `src/ui/sound.ts`

**Interfaces:**
- Consumes: Task 1 `SfxId`, `Mood`, `SFX_URLS`, `MUSIC_URLS`; Task 2 `AudioSettings`, `parseAudioSettings`; Task 3 `moodFor`, `Screen`.
- Produces: `playSound(id: SfxId, opts?: { rate?: number; gain?: number }): void`; `setScreen(screen: Screen | null): void`; `getAudioSettings(): AudioSettings`; `setAudioSettings(c: Partial<AudioSettings>): void`; `onAudioSettings(cb: (s: AudioSettings) => void): void`; `unlockAudioOnGesture(): void` (kept name).

- [ ] **Step 1:** Graph: per-sound source → `sfxBus` / `musicBus` → `master` → `DynamicsCompressor` → destination. Volumes squared (perceptual). `muted` sets master to 0.
- [ ] **Step 2:** On first gesture: resume context, then fetch+`decodeAudioData` all SFX in parallel (errors caught per file → that id stays unloaded). `playSound` returns silently if muted, `sfx === 0`, or buffer unloaded.
- [ ] **Step 3:** `key` limiter: drop a `key` play if the previous started < 30 ms ago (prevents stacking at autorepeat).
- [ ] **Step 4:** Music: `setScreen` stores the current mood; if `music > 0` and context running, load that track on demand (cache decoded buffers), start a looping source, crossfade 1.2 s from the old one, stop the old one after the fade. Changing `music` from 0 to >0 starts the current mood; back to 0 fades out and stops. Same mood twice = no-op.
- [ ] **Step 5:** Remove the old synthesized effects and `SoundId`; update imports (`playSound('transition')` → `'handoff'`).
- [ ] **Step 6:** `npm run typecheck && npm test` → all pass. Commit `feat(audio): sample-based engine with sfx and music buses`.

### Task 5: Settings panel

**Files:**
- Modify (rewrite rows): `src/ui/settingsPanel.ts`, `src/ui/styles.css` (reuse existing `.vol-row` styles)

**Interfaces:**
- Consumes: Task 4 settings API, `playSound`.

- [ ] **Step 1:** Rows: `Sound effects` (slider + ▶ playing `submit`), `Music` (slider; value text `Off` at 0 else `NN%`), `Mute all sounds` checkbox, credit line `Sounds & music generated with ElevenLabs` in `.settings-credit` (small, `--ink-dim`).
- [ ] **Step 2:** Sliders call `setAudioSettings` on `input`; SFX slider plays `click` on `change`.
- [ ] **Step 3:** Typecheck; commit `feat(audio): sfx and music sliders`.

### Task 6: Hooks — buttons, typing, screens, events

**Files:**
- Modify: `src/main.ts`, `src/ui/app.ts`, `src/ui/party/partyApp.ts`, `src/ui/party/liveBox.ts` (none if verdict hook lives in partyApp)

**Interfaces:**
- Consumes: Task 3 `shouldTick`, `keyPitch`; Task 4 `playSound`, `setScreen`.

- [ ] **Step 1 (main.ts):** Document `click` listener (capture) → if target closest `button, .btn` and not disabled → `playSound('click')`. Document `input` listener → for `input[type=text]`, `input:not([type])`, textarea: track last length in a `WeakMap<HTMLElement, number>`; `shouldTick` → `playSound('key', { rate: keyPitch(Math.random()) })`.
- [ ] **Step 2 (app.ts):** `setScreen` at start/question/launch/reveal/end. Reveal: `land` if a destination, else `fail`. End screen: `win`. Keep `submit` and `handoff` calls. Invalid attempt → `wrong`.
- [ ] **Step 3 (partyApp.ts):** `setScreen('party-menu' | 'party-lobby' | 'party-game' | 'party-results')` in `menu`/`lobby`/`game`/`finale`+`results`; `setScreen('solo-start')` path is covered by app.ts on exit. Countdown loop → `countdown` per number, `liftoff` on LIFTOFF. Events: `answer` → `handoff` (existing guard), `heart-lost` → `heart` at rate 0.8, `heart-gained` → `heart` at rate 1.2, `eliminated` → `explode`, `finished` → `win`. `onVerdict` → `wrong` / `repeat`. Keep `ufo` with prompt delivery and `submit` on my submit.
- [ ] **Step 4:** `npm run typecheck && npm test && npm run build` → all pass.
- [ ] **Step 5 (browser check, headless Chrome with `--disable-gpu`, solo flow):** count `AudioBufferSourceNode.start` calls per action — click button → 1, type 5 letters → 5, backspace → 0, submit → `submit`+`handoff`; with Music 0 no request for calm/play/victory MP3s in the network log; set Music 50% → exactly one music request and one looping source; 0→50→0→50 quickly → one source playing.
- [ ] **Step 6:** Commit `feat(audio): sounds on every button, key, screen and game event`.
