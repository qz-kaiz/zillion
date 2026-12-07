// Pure music helpers for the sound effects: pitches, scales and a small
// throttle. No WebAudio here, so it is easy to test.

/** Frequency of a MIDI note number (69 = A4 = 440 Hz). */
export const midiHz = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);

/** Major pentatonic steps: every pair of notes sounds good together. */
export const PENTATONIC = [0, 2, 4, 7, 9] as const;

/** The n-th note (0-based, wrapping into higher octaves) of a pentatonic scale on `root`. */
export function pentatonic(root: number, n: number): number {
  const i = ((n % PENTATONIC.length) + PENTATONIC.length) % PENTATONIC.length;
  const octave = Math.floor(n / PENTATONIC.length);
  return root + PENTATONIC[i]! + 12 * octave;
}

/**
 * Typing pops walk gently up the scale as the word grows, then fold back
 * down, so a long answer never climbs out of a comfortable range.
 */
export function keyNote(length: number, root = 72): number {
  const span = 8;
  const k = Math.max(0, length - 1) % (span * 2);
  const step = k < span ? k : span * 2 - k;
  return pentatonic(root, step);
}

/**
 * A rising arpeggio for a good answer. Rarer tiers (0 = most common) climb
 * higher and play more notes. Returns MIDI notes.
 */
export function rewardArpeggio(tier: number, tiers = 9): number[] {
  const t = Math.max(0, Math.min(tiers - 1, Math.round(tier)));
  const root = 67 + t; // G4 up to C#5 as answers get rarer
  const chord = [0, 4, 7, 12, 16, 19, 24];
  return chord.slice(0, 3 + Math.min(4, Math.floor(t / 1.5))).map((x) => root + x);
}

/** Planet chime pitch for a destination tier: farther planets ring higher. */
export const planetNote = (tier: number): number => 64 + Math.max(0, tier) * 3;

/** Keep a gain inside [0, max]. NaN and negatives become 0. */
export function clampGain(v: number, max: number): number {
  if (!Number.isFinite(v) || v <= 0) return 0;
  return Math.min(v, max);
}

/** Returns true at most once every `ms` per key (by the supplied clock). */
export function throttle(ms: number, now: () => number) {
  const last = new Map<string, number>();
  return (key: string, gap = ms): boolean => {
    const t = now();
    const prev = last.get(key);
    if (prev !== undefined && t - prev < gap) return false;
    last.set(key, t);
    return true;
  };
}
