// Every sound effect in the game, by name. Synthesized live (no audio files),
// in an 8-bit style: pulse and triangle voices, filtered noise, a little echo.
//
// Browsers only allow sound after the player touches the page, so the audio
// starts on the first tap or key press. Sound can be muted with the speaker
// button; the choice is remembered on this device.

import { keyNote, midiHz, planetNote, rewardArpeggio, throttle } from './notes';
import { Synth, type Stop } from './synth';

const KEY = 'zillion.sound';
const NOOP: Stop = () => {};

type Ctor = new () => AudioContext;

export class Sfx {
  private synth: Synth | null = null;
  private muted: boolean;
  private listeners: ((muted: boolean) => void)[] = [];
  private gate = throttle(30, () => performance.now());

  constructor(
    private makeContext: (() => AudioContext | null) | null = defaultContext,
    private store: Pick<Storage, 'getItem' | 'setItem'> | null = safeStorage(),
  ) {
    this.muted = this.store?.getItem(KEY) === 'off';
  }

  get isMuted() {
    return this.muted;
  }

  onMuteChange(cb: (muted: boolean) => void) {
    this.listeners.push(cb);
  }

  setMuted(m: boolean) {
    this.muted = m;
    this.store?.setItem(KEY, m ? 'off' : 'on');
    this.synth?.setLevel(!m);
    this.listeners.forEach((cb) => cb(m));
    if (!m) {
      this.unlock();
      this.tap(true);
    }
  }

  toggle() {
    this.setMuted(!this.muted);
  }

  /** Call from a user gesture: creates or resumes the audio context. */
  unlock() {
    if (!this.synth && this.makeContext) {
      const ctx = this.makeContext();
      if (!ctx) {
        this.makeContext = null;
        return;
      }
      this.synth = new Synth(ctx);
      this.synth.setLevel(!this.muted);
    }
    if (this.synth && this.synth.ctx.state === 'suspended') void this.synth.ctx.resume().catch(() => {});
  }

  /** Pause the audio clock while the tab is hidden. */
  sleep(hidden: boolean) {
    const ctx = this.synth?.ctx;
    if (!ctx) return;
    if (hidden && ctx.state === 'running') void ctx.suspend().catch(() => {});
    else if (!hidden && ctx.state === 'suspended') void ctx.resume().catch(() => {});
  }

  /** The synth, if sound is on and allowed; null means stay quiet. */
  private s(key?: string, gap?: number): Synth | null {
    if (this.muted || !this.synth || this.synth.ctx.state !== 'running') return null;
    if (key && !this.gate(key, gap)) return null;
    return this.synth;
  }

  /** A little random pitch wobble so repeats never sound identical. */
  private wob(cents = 18) {
    return (Math.random() * 2 - 1) * cents;
  }

  // ---------- UI ----------

  /** Button tap: a short two-step blip. */
  tap(primary = false) {
    const s = this.s('tap', 40);
    if (!s) return;
    const base = primary ? 76 : 72;
    s.tone({ f: midiHz(base), to: midiHz(base + 7), wave: 'pulse25', dur: 0.025, vol: 0.22, release: 0.05, detune: this.wob() });
  }

  /** A letter typed in an answer box: a soft pop that walks up the scale. */
  key(length: number, remote = false) {
    const s = this.s(remote ? 'rkey' : 'key', 28);
    if (!s) return;
    const n = keyNote(length, remote ? 67 : 72);
    const f = midiHz(n);
    s.tone({ f: f * 1.5, to: f, wave: 'triangle', dur: 0.012, vol: remote ? 0.2 : 0.32, attack: 0.002, release: 0.05, detune: this.wob(10) });
    s.tone({ f, wave: 'pulse12', dur: 0.008, vol: remote ? 0.05 : 0.08, attack: 0.002, release: 0.03, lowpass: 3000 });
  }

  /** Backspace: a lower, duller pop. */
  erase() {
    const s = this.s('key', 28);
    if (!s) return;
    s.tone({ f: midiHz(60), to: midiHz(55), wave: 'triangle', dur: 0.01, vol: 0.22, attack: 0.002, release: 0.05 });
  }

  /** Soft countdown tick in the last seconds of a turn. */
  tick(last = false) {
    const s = this.s('tick', 300);
    if (!s) return;
    s.tone({ f: midiHz(last ? 84 : 79), wave: 'pulse12', dur: 0.015, vol: 0.12, attack: 0.002, release: 0.04 });
    s.noise({ f: 6000, type: 'highpass', dur: 0.01, vol: 0.06, release: 0.02 });
  }

  // ---------- Answers ----------

  /** A good answer. Rarer tiers climb higher with more notes. */
  correct(tier: number) {
    const s = this.s('correct', 80);
    if (!s) return;
    const notes = rewardArpeggio(tier);
    s.seq(
      notes.map((n) => ({ f: midiHz(n) })),
      { wave: 'pulse25', step: 0.055, dur: 0.05, vol: 0.26, release: 0.12, echo: 0.5, detune: this.wob(6) },
    );
    // A triangle "bass" under the first note for body.
    s.tone({ f: midiHz(notes[0]! - 12), wave: 'triangle', dur: 0.12, vol: 0.32, release: 0.15 });
  }

  /** Not a valid answer: a short low "bu-bup". */
  invalid() {
    const s = this.s('bad', 120);
    if (!s) return;
    s.tone({ f: midiHz(50), to: midiHz(48), wave: 'square', dur: 0.07, vol: 0.18, release: 0.05, lowpass: 1800 });
    s.tone({ f: midiHz(45), to: midiHz(42), wave: 'square', at: 0.1, dur: 0.12, vol: 0.18, release: 0.1, lowpass: 1500 });
  }

  /** Already said: a wobbly "uh-uh". */
  repeat() {
    const s = this.s('bad', 120);
    if (!s) return;
    s.tone({ f: midiHz(62), wave: 'pulse25', dur: 0.08, vol: 0.16, release: 0.06, vib: 40, vibRate: 14 });
    s.tone({ f: midiHz(59), wave: 'pulse25', at: 0.12, dur: 0.12, vol: 0.16, release: 0.1, vib: 40, vibRate: 14 });
  }

  /** Out of time: a sad "wah-wah" slide down. */
  timeout() {
    const s = this.s('timeout', 300);
    if (!s) return;
    s.tone({ f: midiHz(64), to: midiHz(62), wave: 'pulse25', dur: 0.18, vol: 0.18, release: 0.06, vib: 25, vibRate: 7, lowpass: 2400 });
    s.tone({ f: midiHz(60), to: midiHz(48), wave: 'pulse25', at: 0.24, dur: 0.38, vol: 0.18, release: 0.2, vib: 30, vibRate: 6, lowpass: 2000 });
  }

  // ---------- Space ----------

  /** A planet sweeps past: filtered whoosh plus a chime at the planet's pitch. */
  flyby(tier: number) {
    const s = this.s('flyby', 200);
    if (!s) return;
    const pan = 0.5 + tier * 0.05;
    s.noise({ type: 'bandpass', f: 500, to: 2600, q: 1.4, dur: 0.35, vol: 0.2 * pan, attack: 0.18, release: 0.45, swell: true });
    const n = planetNote(tier);
    s.tone({ f: midiHz(n), wave: 'triangle', at: 0.18, dur: 0.12, vol: 0.28, release: 0.35, echo: 0.6 });
    s.tone({ f: midiHz(n + 7), wave: 'pulse12', at: 0.26, dur: 0.06, vol: 0.1, release: 0.3, echo: 0.6 });
  }

  /** "ONE IN A ZILLION!": a quick fanfare with a sparkle trill. */
  zillion() {
    const s = this.s('zillion', 1000);
    if (!s) return;
    const run = [72, 76, 79, 84, 88, 91, 96];
    s.seq(run.map((n) => ({ f: midiHz(n) })), { wave: 'pulse25', step: 0.045, dur: 0.04, vol: 0.22, release: 0.08, echo: 0.6 });
    for (let i = 0; i < 6; i++) {
      s.tone({ f: midiHz(i % 2 ? 96 : 100), wave: 'pulse12', at: 0.34 + i * 0.05, dur: 0.035, vol: 0.12, release: 0.06, echo: 0.7 });
    }
    s.tone({ f: midiHz(60), wave: 'triangle', dur: 0.45, vol: 0.3, release: 0.3 });
    s.noise({ type: 'highpass', f: 7000, at: 0.3, dur: 0.25, vol: 0.06, release: 0.3 });
  }

  /** 3, 2, 1 beeps before a liftoff. */
  countdown(n: number) {
    const s = this.s();
    if (!s) return;
    s.tone({ f: midiHz(n > 0 ? 69 : 81), wave: 'pulse25', dur: n > 0 ? 0.1 : 0.32, vol: 0.2, release: n > 0 ? 0.08 : 0.25, echo: 0.3 });
  }

  /**
   * Engines roaring for `seconds`: a rising rumble with a low engine hum.
   * Returns a function that fades it out early (when a flight is skipped).
   */
  rumble(seconds: number): Stop {
    const s = this.s('rumble', 300);
    if (!s) return NOOP;
    const d = Math.max(0.4, seconds);
    const a = s.noise({ type: 'lowpass', f: 140, to: 900, q: 0.8, dur: d * 0.55, vol: 0.32, attack: Math.min(0.6, d * 0.25), release: d * 0.45, swell: true });
    const b = s.tone({ f: 46, to: 70, wave: 'triangle', dur: d * 0.6, vol: 0.34, attack: 0.3, release: d * 0.4, vib: 30, vibRate: 9 });
    const c = s.noise({ type: 'bandpass', f: 1200, to: 3200, q: 0.9, at: d * 0.15, dur: d * 0.4, vol: 0.06, attack: 0.4, release: d * 0.35, swell: true });
    return (fade = 0.25) => {
      a(fade);
      b(fade);
      c(fade);
    };
  }

  /** Solo: the engine sputters and the rocket thumps back onto the pad. */
  sputter() {
    const s = this.s('rumble', 300);
    if (!s) return;
    for (let i = 0; i < 4; i++) s.noise({ type: 'lowpass', f: 500, to: 200, at: i * 0.13 + Math.random() * 0.03, dur: 0.05, vol: 0.2, release: 0.08 });
    s.tone({ f: 70, to: 40, wave: 'triangle', at: 0.95, dur: 0.06, vol: 0.4, release: 0.2 });
    s.noise({ type: 'lowpass', f: 300, at: 0.95, dur: 0.05, vol: 0.18, release: 0.25 });
  }

  /** Solo: settled into orbit at a destination. */
  arrive(tier: number) {
    const s = this.s('arrive', 400);
    if (!s) return;
    const n = planetNote(tier);
    s.seq([{ f: midiHz(n) }, { f: midiHz(n + 4) }, { f: midiHz(n + 7) }, { f: midiHz(n + 12), dur: 0.18 }], {
      wave: 'triangle',
      step: 0.08,
      dur: 0.07,
      vol: 0.3,
      release: 0.2,
      echo: 0.5,
    });
  }

  /** Solo: a gentle touchdown back on Earth. */
  touchdown() {
    const s = this.s('touch', 400);
    if (!s) return;
    s.noise({ type: 'lowpass', f: 600, to: 150, dur: 0.08, vol: 0.12, release: 0.3 });
    s.tone({ f: 80, to: 50, wave: 'triangle', dur: 0.05, vol: 0.25, release: 0.15 });
  }

  /** Lost a heart: a crunchy hit. */
  hit() {
    const s = this.s('hit', 150);
    if (!s) return;
    s.noise({ type: 'bandpass', f: 1800, to: 500, q: 1.2, dur: 0.06, vol: 0.24, release: 0.12 });
    s.tone({ f: midiHz(52), to: midiHz(40), wave: 'square', dur: 0.08, vol: 0.14, release: 0.1, lowpass: 1600 });
  }

  /** Rising whine while a rocket overheats, then the blast. */
  explode(delay = 0.65) {
    const s = this.s('boom', 300);
    if (!s) return;
    s.tone({ f: midiHz(60), to: midiHz(84), wave: 'pulse25', dur: delay, vol: 0.1, attack: 0.1, release: 0.03, vib: 60, vibRate: 18, lowpass: 3000 });
    s.noise({ type: 'lowpass', f: 3200, to: 90, q: 0.7, at: delay, dur: 0.15, vol: 0.5, release: 1.1 });
    s.tone({ f: 120, to: 32, wave: 'triangle', at: delay, dur: 0.1, vol: 0.5, release: 0.6 });
    for (let i = 0; i < 5; i++) s.noise({ type: 'highpass', f: 2500, at: delay + 0.25 + i * 0.09 + Math.random() * 0.05, dur: 0.02, vol: 0.07, release: 0.05 });
  }

  /** Earned a heart back: a sparkly climb. */
  heart() {
    const s = this.s('heart', 300);
    if (!s) return;
    s.seq([79, 83, 86, 91].map((n) => ({ f: midiHz(n) })), { wave: 'triangle', step: 0.06, dur: 0.05, vol: 0.28, release: 0.15, echo: 0.6 });
  }

  // ---------- Party flow ----------

  /** A player lands on the launch pad in the lobby. */
  join() {
    const s = this.s('join', 120);
    if (!s) return;
    s.tone({ f: midiHz(60), to: midiHz(72), wave: 'triangle', dur: 0.08, vol: 0.28, release: 0.1, detune: this.wob(30) });
    s.tone({ f: 90, to: 55, wave: 'triangle', at: 0.12, dur: 0.04, vol: 0.25, release: 0.12 });
  }

  /** The UFO swoops in with a new prompt: a wobbly theremin. */
  ufo() {
    const s = this.s('ufo', 500);
    if (!s) return;
    s.tone({ f: midiHz(79), to: midiHz(86), wave: 'sine', dur: 0.4, vol: 0.12, attack: 0.08, release: 0.3, vib: 70, vibRate: 9, echo: 0.4 });
    s.tone({ f: midiHz(67), to: midiHz(74), wave: 'triangle', dur: 0.4, vol: 0.08, attack: 0.08, release: 0.3, vib: 50, vibRate: 9 });
  }

  /** "Next up": a soft ding-dong. Brighter when it is your turn. */
  nextUp(mine: boolean) {
    const s = this.s('next', 300);
    if (!s) return;
    const a = mine ? 79 : 72;
    s.tone({ f: midiHz(a), wave: 'triangle', dur: 0.08, vol: 0.24, release: 0.25, echo: 0.4 });
    s.tone({ f: midiHz(a + (mine ? 5 : -5)), wave: 'triangle', at: 0.13, dur: 0.1, vol: 0.24, release: 0.3, echo: 0.4 });
  }

  /** It's your turn now: a bright three-note call. */
  yourTurn() {
    const s = this.s('turn', 300);
    if (!s) return;
    s.seq([76, 79, 84].map((n) => ({ f: midiHz(n) })), { wave: 'pulse25', step: 0.07, dur: 0.06, vol: 0.2, release: 0.12, echo: 0.4 });
  }

  /** A new prompt after everyone has answered. */
  newPrompt() {
    const s = this.s('prompt', 400);
    if (!s) return;
    s.tone({ f: midiHz(72), to: midiHz(84), wave: 'pulse12', dur: 0.12, vol: 0.14, release: 0.1, echo: 0.4 });
  }

  /** Round card sweeps in: a whoosh and a stinger. The final round is grander. */
  roundCard(final: boolean) {
    const s = this.s('round', 600);
    if (!s) return;
    s.noise({ type: 'bandpass', f: 300, to: 3000, q: 1.2, dur: 0.18, vol: 0.14, attack: 0.12, release: 0.25, swell: true });
    const notes = final ? [69, 72, 76, 81] : [72, 79];
    s.seq(notes.map((n) => ({ f: midiHz(n) })), { wave: 'pulse25', at: 0.18, step: final ? 0.1 : 0.09, dur: 0.08, vol: 0.2, release: 0.2, echo: 0.5 });
    s.tone({ f: midiHz(notes[0]! - 24), wave: 'triangle', at: 0.18, dur: final ? 0.4 : 0.2, vol: 0.3, release: 0.25 });
  }

  /** The black hole opens: a deep drone that swells, then collapses (~6 s). */
  blackHole(): Stop {
    const s = this.s('hole', 2000);
    if (!s) return NOOP;
    const a = s.tone({ f: 62, to: 34, wave: 'triangle', dur: 4.6, vol: 0.4, attack: 1.2, release: 1.2, vib: 25, vibRate: 3 });
    const b = s.noise({ type: 'lowpass', f: 180, to: 700, q: 2, dur: 4.4, vol: 0.22, attack: 1.6, release: 1.0, swell: true });
    const c = s.tone({ f: midiHz(43), to: midiHz(31), wave: 'pulse25', dur: 4.2, vol: 0.05, attack: 1.5, release: 1.0, lowpass: 600, vib: 40, vibRate: 2.5 });
    // The final collapse thump.
    s.noise({ type: 'lowpass', f: 900, to: 60, at: 5.9, dur: 0.1, vol: 0.35, release: 0.9 });
    s.tone({ f: 90, to: 30, wave: 'triangle', at: 5.9, dur: 0.1, vol: 0.4, release: 0.8 });
    return (fade = 0.4) => {
      a(fade);
      b(fade);
      c(fade);
    };
  }

  /** A losing rocket tumbles down into the hole: a falling "peeew". */
  fall(i = 0) {
    const s = this.s();
    if (!s) return;
    const top = 84 - (i % 4) * 2;
    s.tone({ f: midiHz(top), to: midiHz(top - 30), wave: 'pulse25', dur: 0.9, vol: 0.09, attack: 0.02, release: 0.3, vib: 20, vibRate: 10, lowpass: 2600, echo: 0.3 });
  }

  /** The winner fires everything and escapes upward: a rising zip and sparkle. */
  escape() {
    const s = this.s('escape', 1000);
    if (!s) return;
    s.tone({ f: midiHz(48), to: midiHz(96), wave: 'pulse25', dur: 0.9, vol: 0.16, attack: 0.05, release: 0.2, echo: 0.4 });
    s.noise({ type: 'bandpass', f: 400, to: 5000, q: 1, dur: 0.9, vol: 0.14, attack: 0.3, release: 0.3, swell: true });
    s.seq([84, 88, 91, 96].map((n) => ({ f: midiHz(n) })), { wave: 'triangle', at: 0.9, step: 0.06, dur: 0.05, vol: 0.24, release: 0.2, echo: 0.6 });
  }

  /** Results: a short victory jingle (bigger when you won). */
  fanfare(big: boolean) {
    const s = this.s('fanfare', 2000);
    if (!s) return;
    const mel = big ? [72, 72, 72, 76, 79, 76, 79, 84] : [72, 76, 79, 84];
    const step = big ? 0.11 : 0.1;
    mel.forEach((n, i) => {
      const last = i === mel.length - 1;
      s.tone({ f: midiHz(n), wave: 'pulse25', at: i * step, dur: last ? 0.4 : step * 0.7, vol: 0.2, release: last ? 0.35 : 0.06, echo: 0.4, vib: last ? 15 : 0 });
    });
    const bass = big ? [48, 48, 53, 55, 48] : [48, 55, 48];
    bass.forEach((n, i) => s.tone({ f: midiHz(n), wave: 'triangle', at: (i * mel.length * step) / bass.length, dur: 0.15, vol: 0.32, release: 0.12 }));
  }
}

function defaultContext(): AudioContext | null {
  const C = (window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext) as Ctor | undefined;
  if (!C) return null;
  try {
    return new C();
  } catch {
    return null;
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** The game's one sound player. */
export const sfx = new Sfx();

/**
 * Wire up autoplay unlock, tab-hide pausing and button taps for the whole
 * page. Call once at startup.
 */
export function installSound(doc: Document = document) {
  const unlock = () => sfx.unlock();
  // Any of these counts as a user gesture; iOS is pickiest and wants touchend.
  for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) doc.addEventListener(ev, unlock, { capture: true });
  doc.addEventListener('visibilitychange', () => sfx.sleep(doc.hidden));
  // Taps on any button. Buttons that make their own sound opt out.
  doc.addEventListener(
    'click',
    (e) => {
      const el = (e.target as Element | null)?.closest?.('button, summary');
      if (!el || (el as HTMLButtonElement).disabled || el.hasAttribute('data-quiet')) return;
      sfx.tap(el.classList.contains('btn-primary'));
    },
    { capture: true },
  );
}
