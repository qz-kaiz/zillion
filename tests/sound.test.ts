import { describe, expect, it, vi } from 'vitest';
import { clampGain, keyNote, midiHz, pentatonic, planetNote, rewardArpeggio, throttle } from '../src/ui/sound/notes';
import { MASTER_GAIN, VOICE_MAX } from '../src/ui/sound/synth';
import { Sfx } from '../src/ui/sound/sfx';

describe('notes', () => {
  it('maps MIDI notes to frequencies', () => {
    expect(midiHz(69)).toBeCloseTo(440);
    expect(midiHz(81)).toBeCloseTo(880);
  });

  it('walks a pentatonic scale across octaves', () => {
    expect([0, 1, 2, 3, 4, 5].map((n) => pentatonic(60, n))).toEqual([60, 62, 64, 67, 69, 72]);
  });

  it('keeps typing pops in a comfortable range however long the word', () => {
    const notes = Array.from({ length: 60 }, (_, i) => keyNote(i + 1));
    expect(Math.min(...notes)).toBe(72);
    expect(Math.max(...notes)).toBeLessThanOrEqual(72 + 24);
    // It climbs at first.
    expect(notes[1]).toBeGreaterThan(notes[0]!);
  });

  it('gives rarer answers higher, longer arpeggios', () => {
    const common = rewardArpeggio(0);
    const rare = rewardArpeggio(8);
    expect(rare.length).toBeGreaterThan(common.length);
    expect(Math.max(...rare)).toBeGreaterThan(Math.max(...common));
    expect(rewardArpeggio(99)).toEqual(rewardArpeggio(8));
    expect(planetNote(8)).toBeGreaterThan(planetNote(0));
  });

  it('clamps gains', () => {
    expect(clampGain(2, 0.6)).toBe(0.6);
    expect(clampGain(-1, 0.6)).toBe(0);
    expect(clampGain(Number.NaN, 0.6)).toBe(0);
  });

  it('throttles repeats per key', () => {
    let t = 0;
    const ok = throttle(30, () => t);
    expect(ok('a')).toBe(true);
    expect(ok('a')).toBe(false);
    expect(ok('b')).toBe(true);
    t = 31;
    expect(ok('a')).toBe(true);
  });
});

// A stand-in AudioContext that records every gain level the synth schedules.
function fakeContext() {
  const levels: number[] = [];
  const param = (v = 0, track = false) => {
    const p = {
      value: v,
      setValueAtTime: (x: number) => (track && levels.push(x), p),
      linearRampToValueAtTime: (x: number) => (track && levels.push(x), p),
      exponentialRampToValueAtTime: (x: number) => {
        if (x <= 0) throw new Error('exponential ramp to zero');
        if (track) levels.push(x);
        return p;
      },
      cancelScheduledValues: () => p,
    };
    return p;
  };
  const node = () => ({ connect: vi.fn(), disconnect: vi.fn() });
  const started: number[] = [];
  const ctx = {
    state: 'running',
    currentTime: 0,
    sampleRate: 8000,
    destination: node(),
    resume: () => Promise.resolve(),
    suspend: () => Promise.resolve(),
    createGain: () => ({ ...node(), gain: param(1, true) }),
    createOscillator: () => ({
      ...node(),
      type: 'square',
      frequency: param(440),
      detune: param(0),
      setPeriodicWave: vi.fn(),
      start: (t: number) => started.push(t),
      stop: vi.fn(),
    }),
    createBiquadFilter: () => ({ ...node(), type: 'lowpass', frequency: param(1000), Q: param(1) }),
    createDelay: () => ({ ...node(), delayTime: param(0) }),
    createDynamicsCompressor: () => ({
      ...node(),
      threshold: param(),
      knee: param(),
      ratio: param(),
      attack: param(),
      release: param(),
    }),
    createPeriodicWave: () => ({}),
    createBuffer: (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) }),
    createBufferSource: () => ({ ...node(), buffer: null, loop: false, start: (t: number) => started.push(t), stop: vi.fn() }),
  };
  return { ctx: ctx as unknown as AudioContext, levels, started };
}

function memoryStore() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

const ALL = (s: Sfx) => [
  () => s.tap(),
  () => s.tap(true),
  () => s.key(3),
  () => s.key(5, true),
  () => s.erase(),
  () => s.tick(),
  () => s.correct(0),
  () => s.correct(8),
  () => s.invalid(),
  () => s.repeat(),
  () => s.timeout(),
  () => s.flyby(4),
  () => s.zillion(),
  () => s.countdown(3),
  () => s.countdown(0),
  () => s.rumble(3.6)(),
  () => s.sputter(),
  () => s.arrive(2),
  () => s.touchdown(),
  () => s.hit(),
  () => s.explode(),
  () => s.heart(),
  () => s.join(),
  () => s.ufo(),
  () => s.nextUp(true),
  () => s.yourTurn(),
  () => s.newPrompt(),
  () => s.roundCard(true),
  () => s.blackHole()(),
  () => s.fall(2),
  () => s.escape(),
  () => s.fanfare(true),
];

describe('sound effects', () => {
  it('plays every effect without errors and never schedules a voice above the cap', () => {
    const { ctx, levels, started } = fakeContext();
    vi.useFakeTimers();
    const s = new Sfx(() => ctx, memoryStore());
    s.unlock();
    for (const play of ALL(s)) {
      play();
      // Let finished voices free up, as they would in real time.
      vi.advanceTimersByTime(10_000);
    }
    vi.useRealTimers();
    expect(started.length).toBeGreaterThan(60);
    // Voice envelopes stay under the cap; the master stays at its low level.
    expect(Math.max(...levels)).toBeLessThanOrEqual(Math.max(VOICE_MAX, MASTER_GAIN, 1));
    expect(levels.filter((v) => v > VOICE_MAX && v !== 1)).toEqual([]);
    expect(MASTER_GAIN).toBeLessThanOrEqual(0.25);
  });

  it('stays silent while muted and remembers the choice', () => {
    const store = memoryStore();
    const { ctx, started } = fakeContext();
    const s = new Sfx(() => ctx, store);
    s.unlock();
    s.setMuted(true);
    const before = started.length;
    for (const play of ALL(s)) play();
    expect(started.length).toBe(before);
    expect(new Sfx(() => ctx, store).isMuted).toBe(true);
  });

  it('makes no sound before the first tap unlocks audio', () => {
    const make = vi.fn(() => fakeContext().ctx);
    const s = new Sfx(make, memoryStore());
    s.correct(3);
    expect(make).not.toHaveBeenCalled();
  });

  it('copes with browsers that have no Web Audio', () => {
    const s = new Sfx(() => null, memoryStore());
    s.unlock();
    expect(() => ALL(s).forEach((p) => p())).not.toThrow();
  });
});
