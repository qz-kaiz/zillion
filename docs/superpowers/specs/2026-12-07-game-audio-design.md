# Zillion game audio: sound effects everywhere + mood music

Date: 2026-12-07 · Status: draft for approval

## Intent

Make Zillion feel alive. Every screen, button, and keystroke gets a sound, and background
music sets the mood. The sounds should be natural and polished rather than raw chiptune, and
they have to play reliably in Safari and Chrome on a MacBook. The player controls the loudness,
and music starts **off**.

## Goals

- Sound effects for every button click, every typed letter, and the key game moments in Solo
  and Rocket Party (Hearts and Points modes).
- Three looping music tracks, one per mood, that crossfade as the screen changes.
- Settings has a **Sound effects** slider, a **Music** slider (default 0%, which means off),
  and **Mute all**. Choices persist.
- All audio is generated with ElevenLabs and bundled with the game.

## Non-goals

- No voice lines or announcer.
- No per-sound volume sliders. They're replaced by the two category sliders.
- No changes to game rules or visuals.

## Anti-goals (a failure even if it technically works)

- Key-tap sounds that lag behind typing, or that are so loud or long they're irritating.
- Music that plays or downloads before the player turns it on.
- Audio that blocks or slows the start screen.
- A loop seam you can hear as a click or gap.

## Constraints

- Browsers block audio until the first user gesture. The existing `unlockAudioOnGesture` handles this.
- Vite `base` is `/zillion/`, so asset URLs must respect it. Import the files so Vite hashes them.
- ElevenLabs free plan: non-commercial use, with a credit to ElevenLabs. Add a credit line
  in the settings panel ("Sounds & music generated with ElevenLabs").
- Format: MP3 (works in Safari and Chrome). Sound effects mono, about 64–96 kbps, mostly under
  1 s. Music about 60–90 s loops at about 96–128 kbps.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Everything from ElevenLabs, preloaded and decoded into Web Audio buffers | Most natural and consistent; about 1–3 MB more to download |
| B | ElevenLabs music, keep synthesized 8-bit effects | Tiny and instant, but the effects sound chiptune-y next to real music |
| C | ElevenLabs music and big moments, synth for taps and clicks | Middle ground, with two clashing styles |

The user picked A.

## Design

### Sound list (generated with ElevenLabs)

| id | When | Character |
|---|---|---|
| `click` | Any button press | Soft, short UI click, slightly retro |
| `key` | Each letter typed in an answer or name field | Very short, quiet tick. Pitch varies a little per press so it doesn't sound machine-gunned |
| `submit` | Answer sent | Bright upward blip |
| `handoff` | After an answer (party) / launch screen (solo) | Rising whoosh, rocket taking off |
| `ufo` | New prompt delivered by the UFO (party) | Flying-saucer warble, about 1.5 s |
| `countdown` | 3-2-1 beeps before liftoff (party) | Retro beep |
| `liftoff` | "LIFTOFF!" | Big rocket ignition, about 1.5 s |
| `wrong` | Invalid answer | Soft low "bonk" |
| `repeat` | Answer already said | Short double-blip, neutral |
| `land` | Reveal screen, answer landed on a planet (solo) | Pleasant chime |
| `fail` | Out of time or failed launch | Deflating "womp" |
| `heart` | Heart lost / gained (party) | Down / up variants, or one sound pitch-shifted |
| `explode` | Rocket eliminated | Muffled retro explosion |
| `win` | Results / finale | Short victory fanfare |

### Music (three loops, crossfading over about 1.2 s)

| Track | Screens |
|---|---|
| `calm` | Solo start, party menu, party lobby |
| `play` | Solo question / launch / reveal, party game |
| `victory` | Solo end screen, party finale / results |

All three are spacey, retro-synth flavored, and instrumental. Music files are fetched only when
the Music slider is above 0, and only the track that's needed.

### Engine (`src/ui/sound.ts`, rewritten)

- One `AudioContext`. Two buses, `sfx` and `music`, then `master`, then a compressor, then
  the speakers.
- Sound effects: fetch and decode all buffers on the first user gesture, so they're instant
  after that. `playSound(id, {pitch?})` plays a buffer through `sfx`. If a buffer isn't
  loaded yet, skip it silently.
- Music: `setMood('calm' | 'play' | 'victory' | null)`. It loads that track on demand, loops
  it, and crossfades from the previous one. With music at 0 it does nothing and downloads nothing.
- Settings `{ sfx, music, muted }` are stored in localStorage under a new key. The old key's
  `master` value carries over to `sfx`.

### Hooks

- **Buttons:** one document-level listener plays `click` for any `button`/`.btn` press,
  so every screen is covered without editing each button.
- **Typing:** one document-level `input` listener on text inputs (not the range sliders).
  It plays `key` when text gets longer, so deleting is silent.
- **Screens and events:** each screen function calls `setMood(...)`. The game events listed
  in the sound table call `playSound(...)` where they already trigger animations
  (`play()` in partyApp, `launchSequence`, `revealScreen`, verdicts in `onVerdict`/`onNotice`).
- The rejoin-burst guard stays for party sounds.

### Settings panel

**Sound effects** slider with a ▶ preview, **Music** slider (0% by default, label shows
"Off" at 0), **Mute all**, and the credit line. When the music slider moves above 0, the
current screen's track starts.

## Left to the builder

- Exact ElevenLabs prompts and durations. Generate, listen, and regenerate any that sound harsh.
- Loudness balance between sounds (normalize so none jump out).
- Making the music loop seamlessly: ask for loopable music, trim to a bar boundary, and
  crossfade the loop point if needed.
