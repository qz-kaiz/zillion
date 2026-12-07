// A tiny chiptune synth on WebAudio: pulse/triangle voices and filtered
// noise, every one with a soft attack and release so nothing clicks.
//
//   voices ──► tone filter ──► master ──► limiter ──► speakers
//          └─► echo (short slapback, low mix) ─┘
//
// The master level is low on purpose: effects should sit under the music of
// the visuals, never blast. Every voice's level is capped, and a compressor
// at the end catches any pile-up.

import { clampGain } from './notes';

/** Overall loudness. Kept well below 1 so stacked sounds never clip. */
export const MASTER_GAIN = 0.2;
/** No single voice may go above this (before the master gain). */
export const VOICE_MAX = 0.6;
/** Most voices allowed at once; extra sounds are skipped, not stacked. */
const MAX_VOICES = 28;

export type Wave = 'square' | 'triangle' | 'sawtooth' | 'sine' | 'pulse25' | 'pulse12';

export interface ToneOpts {
  /** Start frequency in Hz. */
  f: number;
  /** End frequency in Hz (slides there over the note). */
  to?: number;
  wave?: Wave;
  /** Seconds from now. */
  at?: number;
  /** Seconds the note holds before releasing. */
  dur: number;
  vol?: number;
  attack?: number;
  release?: number;
  /** Vibrato depth in cents and rate in Hz. */
  vib?: number;
  vibRate?: number;
  /** 0..1 amount sent to the echo. */
  echo?: number;
  /** Optional lowpass on this voice. */
  lowpass?: number;
  /** Exponential (default, sounds natural) or linear slide. */
  slide?: 'exp' | 'lin';
  detune?: number;
}

export interface NoiseOpts {
  at?: number;
  dur: number;
  vol?: number;
  attack?: number;
  release?: number;
  type?: BiquadFilterType;
  /** Filter frequency at the start and end. */
  f: number;
  to?: number;
  q?: number;
  echo?: number;
  /** Swell: gain rises over the note instead of starting at full. */
  swell?: boolean;
}

/** Fades a still-playing sound out early (for skipped scenes). */
export type Stop = (fade?: number) => void;
const NOOP: Stop = () => {};

export class Synth {
  readonly ctx: AudioContext;
  private master: GainNode;
  private bus: BiquadFilterNode;
  private echoIn: GainNode;
  private noiseBuf: AudioBuffer;
  private waves = new Map<Wave, PeriodicWave>();
  private live = 0;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -16;
    limiter.knee.value = 8;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.2;
    limiter.connect(ctx.destination);

    this.master = ctx.createGain();
    this.master.gain.value = MASTER_GAIN;
    this.master.connect(limiter);

    // Rounds off the harsh top of square waves: retro, but easy on the ears.
    this.bus = ctx.createBiquadFilter();
    this.bus.type = 'lowpass';
    this.bus.frequency.value = 7200;
    this.bus.Q.value = 0.5;
    this.bus.connect(this.master);

    // A short slapback echo gives the 8-bit voices a bit of room.
    this.echoIn = ctx.createGain();
    this.echoIn.gain.value = 0.22;
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.12;
    const fb = ctx.createGain();
    fb.gain.value = 0.28;
    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 2400;
    this.echoIn.connect(delay);
    delay.connect(damp);
    damp.connect(fb);
    fb.connect(delay);
    damp.connect(this.master);

    // One second of white noise, reused by every noise voice.
    const len = Math.floor(ctx.sampleRate);
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }

  /** Fade the whole mix in or out (mute) without a click. */
  setLevel(on: boolean) {
    const g = this.master.gain;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(on ? MASTER_GAIN : 0, t + 0.08);
  }

  private wave(w: Wave): PeriodicWave | null {
    if (w !== 'pulse25' && w !== 'pulse12') return null;
    const hit = this.waves.get(w);
    if (hit) return hit;
    // Classic narrow pulse waves from Fourier terms.
    const duty = w === 'pulse25' ? 0.25 : 0.125;
    const n = 48;
    const re = new Float32Array(n);
    const im = new Float32Array(n);
    for (let k = 1; k < n; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
    const pw = this.ctx.createPeriodicWave(re, im);
    this.waves.set(w, pw);
    return pw;
  }

  private envelope(g: AudioParam, t0: number, vol: number, attack: number, hold: number, release: number, swell = false) {
    const peak = Math.max(0.0002, clampGain(vol, VOICE_MAX));
    g.setValueAtTime(0.0001, t0);
    if (swell) g.linearRampToValueAtTime(peak, t0 + Math.max(attack, hold));
    else g.linearRampToValueAtTime(peak, t0 + attack);
    g.setValueAtTime(peak, t0 + Math.max(attack, hold));
    g.exponentialRampToValueAtTime(0.0001, t0 + Math.max(attack, hold) + release);
    return t0 + Math.max(attack, hold) + release + 0.02;
  }

  private route(node: AudioNode, echo = 0) {
    node.connect(this.bus);
    if (echo > 0) {
      const send = this.ctx.createGain();
      send.gain.value = Math.min(1, echo);
      node.connect(send);
      send.connect(this.echoIn);
    }
  }

  private claim(end: number): boolean {
    if (this.live >= MAX_VOICES) return false;
    this.live++;
    const ms = Math.max(0, (end - this.ctx.currentTime) * 1000);
    setTimeout(() => (this.live = Math.max(0, this.live - 1)), ms + 50);
    return true;
  }

  private stopper(g: GainNode, src: AudioScheduledSourceNode, extra: AudioScheduledSourceNode | null): Stop {
    let done = false;
    return (fade = 0.12) => {
      if (done) return;
      done = true;
      const t = this.ctx.currentTime;
      try {
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(Math.max(0.0002, g.gain.value), t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + fade);
        src.stop(t + fade + 0.02);
        extra?.stop(t + fade + 0.02);
      } catch {
        /* already stopped */
      }
    };
  }

  tone(o: ToneOpts): Stop {
    const { ctx } = this;
    const t0 = ctx.currentTime + (o.at ?? 0) + 0.005;
    const attack = o.attack ?? 0.005;
    const release = o.release ?? 0.08;
    const end = t0 + Math.max(attack, o.dur) + release + 0.03;
    if (!this.claim(end)) return NOOP;

    const osc = ctx.createOscillator();
    const pw = this.wave(o.wave ?? 'square');
    if (pw) osc.setPeriodicWave(pw);
    else osc.type = (o.wave ?? 'square') as OscillatorType;
    osc.frequency.setValueAtTime(o.f, t0);
    if (o.to && o.to !== o.f) {
      const tEnd = t0 + Math.max(attack, o.dur) + release * 0.6;
      if (o.slide === 'lin') osc.frequency.linearRampToValueAtTime(o.to, tEnd);
      else osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), tEnd);
    }
    if (o.detune) osc.detune.value = o.detune;

    let lfo: OscillatorNode | null = null;
    if (o.vib) {
      lfo = ctx.createOscillator();
      lfo.frequency.value = o.vibRate ?? 6;
      const depth = ctx.createGain();
      depth.gain.value = o.vib;
      lfo.connect(depth);
      depth.connect(osc.detune);
      lfo.start(t0);
      lfo.stop(end);
    }

    const g = ctx.createGain();
    this.envelope(g.gain, t0, o.vol ?? 0.3, attack, o.dur, release);
    osc.connect(g);
    let out: AudioNode = g;
    if (o.lowpass) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = o.lowpass;
      g.connect(lp);
      out = lp;
    }
    this.route(out, o.echo);
    osc.start(t0);
    osc.stop(end);
    return this.stopper(g, osc, lfo);
  }

  noise(o: NoiseOpts): Stop {
    const { ctx } = this;
    const t0 = ctx.currentTime + (o.at ?? 0) + 0.005;
    const attack = o.attack ?? 0.005;
    const release = o.release ?? 0.12;
    const end = t0 + Math.max(attack, o.dur) + release + 0.03;
    if (!this.claim(end)) return NOOP;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = o.type ?? 'lowpass';
    filt.Q.value = o.q ?? 1;
    filt.frequency.setValueAtTime(o.f, t0);
    if (o.to && o.to !== o.f) filt.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + Math.max(attack, o.dur) + release * 0.7);
    const g = ctx.createGain();
    this.envelope(g.gain, t0, o.vol ?? 0.3, attack, o.dur, release, o.swell);
    src.connect(filt);
    filt.connect(g);
    this.route(g, o.echo);
    src.start(t0, Math.random() * 0.5);
    src.stop(end);
    return this.stopper(g, src, null);
  }

  /** A run of notes, one after another. */
  seq(notes: { f: number; dur?: number; gap?: number }[], base: Omit<ToneOpts, 'f' | 'dur'> & { dur?: number; step: number }) {
    let at = base.at ?? 0;
    for (const n of notes) {
      this.tone({ ...base, f: n.f, at, dur: n.dur ?? base.dur ?? base.step * 0.8 });
      at += n.gap ?? base.step;
    }
  }
}
