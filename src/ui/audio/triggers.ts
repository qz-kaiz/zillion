// Rules for when sounds play, kept pure so they can be tested without a browser.

import type { Mood } from './catalog';

export type Screen =
  | 'solo-start'
  | 'solo-question'
  | 'solo-launch'
  | 'solo-reveal'
  | 'solo-end'
  | 'party-menu'
  | 'party-lobby'
  | 'party-game'
  | 'party-results';

/** A key tick when the text got longer (typing or pasting); deleting is silent. One call, one tick. */
export function shouldTick(prevLen: number, nextLen: number): boolean {
  return nextLen > prevLen;
}

/** Playback rate for a key tick, so repeated taps don't sound machine-gunned. `r` in [0, 1). */
export function keyPitch(r: number): number {
  return 0.92 + r * 0.16;
}

const MOODS: Record<Screen, Mood> = {
  'solo-start': 'calm',
  'party-menu': 'calm',
  'party-lobby': 'calm',
  'solo-question': 'play',
  'solo-launch': 'play',
  'solo-reveal': 'play',
  'party-game': 'play',
  'solo-end': 'victory',
  'party-results': 'victory',
};

export function moodFor(screen: Screen): Mood {
  return MOODS[screen];
}
