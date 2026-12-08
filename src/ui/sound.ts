// Game audio engine (Web Audio). Every sound is an ElevenLabs-generated file,
// decoded once into a buffer so it plays instantly. Two volume buses, sound
// effects and music, feed a master gain and a compressor that keeps overlapping
// sounds from clipping. Music crossfades between three mood loops and is only
// downloaded when the Music slider is above zero.

import { AUDIO_KEY, OLD_SOUND_KEY, parseAudioSettings, type AudioSettings } from './audio/audioSettings';
import { MUSIC_URLS, SFX, type Mood, type SfxId } from './audio/catalog';
import { moodFor, type Screen } from './audio/triggers';

// ---------- settings ----------

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

let settings: AudioSettings = parseAudioSettings(read(AUDIO_KEY), read(OLD_SOUND_KEY));
const listeners: ((s: AudioSettings) => void)[] = [];

export function getAudioSettings(): AudioSettings {
  return { ...settings };
}

export function setAudioSettings(changes: Partial<AudioSettings>) {
  settings = { ...settings, ...changes };
  try {
    localStorage.setItem(AUDIO_KEY, JSON.stringify(settings));
  } catch {
    /* private mode: settings just won't persist */
  }
  applyVolumes();
  listeners.forEach((cb) => cb(getAudioSettings()));
}

export function onAudioSettings(cb: (s: AudioSettings) => void) {
  listeners.push(cb);
}

// ---------- audio graph ----------

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let sfxBus: GainNode | null = null;
let musicBus: GainNode | null = null;
const buffers = new Map<SfxId, AudioBuffer>();
let preloading = false;

/** Perceived loudness is roughly logarithmic, so square the slider value. */
const curve = (v: number) => v * v;

function audio(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  sfxBus = ctx.createGain();
  musicBus = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -12;
  comp.ratio.value = 4;
  sfxBus.connect(master);
  musicBus.connect(master);
  master.connect(comp).connect(ctx.destination);
  ctx.addEventListener('statechange', syncMusic);
  applyVolumes();
  return ctx;
}

function applyVolumes() {
  if (ctx && master && sfxBus && musicBus) {
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(settings.muted ? 0 : 1, t, 0.02);
    sfxBus.gain.setTargetAtTime(curve(settings.sfx), t, 0.02);
    musicBus.gain.setTargetAtTime(curve(settings.music), t, 0.05);
  }
  syncMusic();
}

async function decode(c: AudioContext, url: string): Promise<AudioBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return c.decodeAudioData(await res.arrayBuffer());
}

/** Load every sound effect in the background; any that fail just stay silent. */
function preloadSfx(c: AudioContext) {
  if (preloading) return;
  preloading = true;
  for (const id of Object.keys(SFX) as SfxId[]) {
    decode(c, SFX[id].url)
      .then((buf) => buffers.set(id, buf))
      .catch(() => {});
  }
}

/**
 * Browsers only allow audio after the player interacts with the page. Call once
 * at startup: the first click, tap or key press wakes audio and loads the sounds.
 */
export function unlockAudioOnGesture() {
  const events = ['pointerdown', 'keydown', 'touchend'];
  const wake = () => {
    const c = audio();
    if (!c) return;
    preloadSfx(c);
    if (c.state === 'running') {
      events.forEach((ev) => window.removeEventListener(ev, wake, true));
      syncMusic();
    } else {
      void c.resume().then(syncMusic).catch(() => {});
    }
  };
  events.forEach((ev) => window.addEventListener(ev, wake, true));
}

// ---------- sound effects ----------

let lastKeyAt = -1;

export function playSound(id: SfxId, opts: { rate?: number; gain?: number } = {}) {
  if (settings.muted || settings.sfx === 0) return;
  const c = ctx;
  const buf = buffers.get(id);
  if (!c || c.state !== 'running' || !buf || !sfxBus) return;
  const t = c.currentTime;
  // Key auto-repeat can fire every few ms; don't let ticks pile up.
  if (id === 'key') {
    if (t - lastKeyAt < 0.03) return;
    lastKeyAt = t;
  }
  const info = SFX[id];
  const rate = opts.rate ?? 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const g = c.createGain();
  const level = info.gain * (opts.gain ?? 1);
  const dur = buf.duration / rate;
  const fade = Math.min(info.fadeOut, dur / 2);
  g.gain.setValueAtTime(level, t);
  g.gain.setValueAtTime(level, t + dur - fade);
  g.gain.linearRampToValueAtTime(0, t + dur);
  src.connect(g).connect(sfxBus);
  src.start(t);
  src.onended = () => g.disconnect();
}

// ---------- music ----------

const FADE = 1.2; // seconds, between moods and on/off
const LOOP_XF = 2; // seconds of overlap where a loop restarts

interface Track {
  mood: Mood;
  out: GainNode;
  sources: Set<AudioBufferSourceNode>;
  timer: number | undefined;
  stopped: boolean;
}

let screenMood: Mood | null = null;
let track: Track | null = null;
const musicCache = new Map<Mood, Promise<AudioBuffer>>();

function loadMusic(c: AudioContext, mood: Mood): Promise<AudioBuffer> {
  let p = musicCache.get(mood);
  if (!p) {
    p = decode(c, MUSIC_URLS[mood]);
    p.catch(() => musicCache.delete(mood)); // allow a retry later
    musicCache.set(mood, p);
  }
  return p;
}

/** Tell the engine which screen is showing; music follows its mood. */
export function setScreen(screen: Screen | null) {
  screenMood = screen ? moodFor(screen) : null;
  syncMusic();
}

function syncMusic() {
  const c = ctx;
  const want = c && c.state === 'running' && !settings.muted && settings.music > 0 ? screenMood : null;
  if ((track?.mood ?? null) === want) return;
  if (track) stopTrack(track);
  track = want && c ? startTrack(c, want) : null;
}

function startTrack(c: AudioContext, mood: Mood): Track {
  const out = c.createGain();
  out.gain.value = 0;
  out.connect(musicBus!);
  const t: Track = { mood, out, sources: new Set(), timer: undefined, stopped: false };
  loadMusic(c, mood)
    .then((buf) => {
      if (t.stopped) return;
      out.gain.setValueAtTime(0, c.currentTime);
      out.gain.linearRampToValueAtTime(1, c.currentTime + FADE);
      playSegment(c, t, buf, c.currentTime + 0.05, false);
    })
    .catch(() => {});
  return t;
}

/** One pass through the loop; schedules the next pass to overlap its end. */
function playSegment(c: AudioContext, t: Track, buf: AudioBuffer, at: number, fadeIn: boolean) {
  if (t.stopped) return;
  const src = c.createBufferSource();
  src.buffer = buf;
  const g = c.createGain();
  const end = at + buf.duration;
  g.gain.setValueAtTime(fadeIn ? 0 : 1, at);
  if (fadeIn) g.gain.linearRampToValueAtTime(1, at + LOOP_XF);
  g.gain.setValueAtTime(1, end - LOOP_XF);
  g.gain.linearRampToValueAtTime(0, end);
  src.connect(g).connect(t.out);
  src.start(at);
  t.sources.add(src);
  src.onended = () => {
    t.sources.delete(src);
    g.disconnect();
  };
  const next = end - LOOP_XF;
  // Schedule the next pass a second early so timer jitter never leaves a gap.
  t.timer = window.setTimeout(() => playSegment(c, t, buf, next, true), Math.max(0, (next - c.currentTime - 1) * 1000));
}

function stopTrack(t: Track) {
  t.stopped = true;
  window.clearTimeout(t.timer);
  if (!ctx) return;
  const now = ctx.currentTime;
  t.out.gain.cancelScheduledValues(now);
  t.out.gain.setValueAtTime(t.out.gain.value, now);
  t.out.gain.linearRampToValueAtTime(0, now + FADE);
  t.sources.forEach((s) => {
    try {
      s.stop(now + FADE + 0.05);
    } catch {
      /* already stopped */
    }
  });
  window.setTimeout(() => t.out.disconnect(), (FADE + 0.2) * 1000);
}
