// Retro sound effects, synthesized live with the Web Audio API: no audio
// files to download, nothing to license, and it plays the same in Safari and
// Chrome. Each effect runs through its own volume, then a master volume, a
// gentle low-pass (so the square waves sound warm, not harsh) and a
// compressor that keeps overlapping effects from clipping.

export type SoundId = 'submit' | 'transition' | 'ufo';

export interface SoundSettings {
  master: number; // 0..1
  muted: boolean;
  submit: number;
  transition: number;
  ufo: number;
}

const KEY = 'zillion:sound:v1';
const DEFAULTS: SoundSettings = { master: 0.7, muted: false, submit: 0.8, transition: 0.7, ufo: 0.8 };

const clamp01 = (n: unknown, d: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : d);

function loadSettings(): SoundSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<SoundSettings>;
    return {
      master: clamp01(raw.master, DEFAULTS.master),
      muted: raw.muted === true,
      submit: clamp01(raw.submit, DEFAULTS.submit),
      transition: clamp01(raw.transition, DEFAULTS.transition),
      ufo: clamp01(raw.ufo, DEFAULTS.ufo),
    };
  } catch {
    return { ...DEFAULTS };
  }
}

let settings = loadSettings();
const listeners: ((s: SoundSettings) => void)[] = [];

export function getSoundSettings(): SoundSettings {
  return { ...settings };
}

export function setSoundSettings(changes: Partial<SoundSettings>) {
  settings = { ...settings, ...changes };
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* private mode: settings just won't persist */
  }
  applyMaster();
  listeners.forEach((cb) => cb(getSoundSettings()));
}

export function onSoundSettings(cb: (s: SoundSettings) => void) {
  listeners.push(cb);
}

// ---------- engine ----------

type Ctx = AudioContext;
let ctx: Ctx | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

function audio(): Ctx | null {
  if (ctx) return ctx;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 5200;
  tone.Q.value = 0.4;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  master.connect(tone).connect(comp).connect(ctx.destination);
  applyMaster();
  return ctx;
}

function applyMaster() {
  if (!ctx || !master) return;
  // Perceived loudness is roughly logarithmic, so square the slider value.
  const v = settings.muted ? 0 : settings.master * settings.master;
  master.gain.setTargetAtTime(v, ctx.currentTime, 0.02);
}

/**
 * Browsers only allow audio after the player interacts with the page. Call
 * once at startup: the first click, tap or key press wakes the audio up.
 */
export function unlockAudioOnGesture() {
  const wake = () => {
    const c = audio();
    if (c && c.state !== 'running') void c.resume();
    if (c?.state === 'running') {
      for (const ev of ['pointerdown', 'keydown', 'touchend']) window.removeEventListener(ev, wake, true);
    }
  };
  for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, wake, true);
}

function noise(c: Ctx): AudioBuffer {
  if (noiseBuf) return noiseBuf;
  const len = Math.floor(c.sampleRate * 1.5);
  noiseBuf = c.createBuffer(1, len, c.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

/** A per-effect output bus at that effect's volume; disconnects itself when done. */
function bus(c: Ctx, id: SoundId, lifeSec: number): GainNode {
  const g = c.createGain();
  g.gain.value = settings[id];
  g.connect(master!);
  window.setTimeout(() => g.disconnect(), (lifeSec + 0.3) * 1000);
  return g;
}

/** One enveloped oscillator note: quick attack, smooth exponential decay. */
function note(
  c: Ctx,
  out: AudioNode,
  type: OscillatorType,
  freq: number,
  start: number,
  dur: number,
  peak: number,
  glideTo?: number,
) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(peak, start + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(out);
  o.start(start);
  o.stop(start + dur + 0.02);
}

// ---------- effects ----------

/** Answer sent: a bright two-note 8-bit "bleep-bloop" going up. */
function submit(c: Ctx) {
  const t = c.currentTime + 0.01;
  const out = bus(c, 'submit', 0.3);
  note(c, out, 'square', 587.33, t, 0.075, 0.16, 640); // D5
  note(c, out, 'square', 880, t + 0.07, 0.16, 0.15, 900); // A5
  note(c, out, 'triangle', 1760, t + 0.07, 0.12, 0.05); // sparkle an octave up
}

/**
 * After an answer: a rising arpeggio over a soft rocket whoosh, the
 * hand-off while the rocket flies and the next turn lines up.
 */
function transition(c: Ctx) {
  const t = c.currentTime + 0.01;
  const len = 1.3;
  const out = bus(c, 'transition', len);

  // Whoosh: noise through a band-pass sweeping upward, swelling then fading.
  const src = c.createBufferSource();
  src.buffer = noise(c);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1.4;
  bp.frequency.setValueAtTime(320, t);
  bp.frequency.exponentialRampToValueAtTime(2600, t + len * 0.85);
  const ng = c.createGain();
  ng.gain.setValueAtTime(0.0001, t);
  ng.gain.exponentialRampToValueAtTime(0.11, t + 0.35);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(bp).connect(ng).connect(out);
  src.start(t);
  src.stop(t + len);

  // Arpeggio: C major climbing two octaves, square softened by quick decay.
  const steps = [261.63, 329.63, 392, 523.25, 659.25, 783.99, 1046.5];
  steps.forEach((f, i) => note(c, out, 'square', f, t + i * 0.075, 0.12, 0.07 - i * 0.005));
  // A soft landing chord.
  note(c, out, 'triangle', 523.25, t + 0.6, 0.6, 0.06);
  note(c, out, 'triangle', 783.99, t + 0.6, 0.6, 0.045);
}

/**
 * UFO arrival: the classic flying-saucer warble. A sine swoops down as the
 * saucer flies in, then hovers with a wobbling vibrato while the beam prints
 * the prompt; a detuned triangle underneath thickens it.
 */
function ufo(c: Ctx) {
  const t = c.currentTime + 0.01;
  const len = 1.9;
  const out = bus(c, 'ufo', len);

  const voice = (type: OscillatorType, detune: number, peak: number) => {
    const o = c.createOscillator();
    o.type = type;
    o.detune.value = detune;
    // Swoop in (matches the saucer's 0.7 s arrival), then a slow hover drift.
    o.frequency.setValueAtTime(1400, t);
    o.frequency.exponentialRampToValueAtTime(620, t + 0.7);
    o.frequency.linearRampToValueAtTime(700, t + 1.2);
    o.frequency.linearRampToValueAtTime(640, t + len);

    // Vibrato: an LFO wobbling the pitch, speeding up slightly on hover.
    const lfo = c.createOscillator();
    lfo.frequency.setValueAtTime(5, t);
    lfo.frequency.linearRampToValueAtTime(8, t + len);
    const depth = c.createGain();
    depth.gain.setValueAtTime(18, t);
    depth.gain.linearRampToValueAtTime(55, t + 0.8);
    lfo.connect(depth).connect(o.frequency);

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.15);
    g.gain.setValueAtTime(peak, t + len - 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(out);
    o.start(t);
    lfo.start(t);
    o.stop(t + len + 0.05);
    lfo.stop(t + len + 0.05);
  };
  voice('sine', 0, 0.14);
  voice('triangle', -1200 + 7, 0.07); // an octave down, slightly detuned

  // Tractor-beam shimmer: quiet high blips while the prompt prints.
  for (let i = 0; i < 6; i++) note(c, out, 'square', 1975.5 + (i % 2) * 220, t + 0.75 + i * 0.12, 0.05, 0.025);
}

const EFFECTS: Record<SoundId, (c: Ctx) => void> = { submit, transition, ufo };

export function playSound(id: SoundId) {
  if (settings.muted || settings.master === 0 || settings[id] === 0) return;
  const c = audio();
  if (!c) return;
  if (c.state !== 'running') {
    // Usually suspended only until the first gesture; try, and play if it wakes.
    void c.resume().then(() => c.state === 'running' && EFFECTS[id](c)).catch(() => {});
    return;
  }
  EFFECTS[id](c);
}
