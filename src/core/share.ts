// The spoiler-free share text for a Daily Zillion result: one planet emoji
// per answer, the score, and the streak. Pure: no DOM, no clipboard.

import { DESTINATIONS, type DestinationId } from './scoring';

/** One emoji per landing spot, nearest (Moon) to farthest (Pluto). */
export const PLANET_EMOJI: Record<DestinationId, string> = {
  moon: '🌕',
  mercury: '🟤',
  venus: '🟡',
  mars: '🔴',
  jupiter: '🟠',
  saturn: '🪐',
  uranus: '🟢',
  neptune: '🔵',
  pluto: '🌟',
};
/** No launch: invalid answer or out of time. */
export const MISS_EMOJI = '⬛';

export const SHARE_URL = 'https://qz-kaiz.github.io/zillion/';

export interface ShareInput {
  /** 'YYYY-MM-DD' */
  key: string;
  score: number;
  /** Landing spot per answer, in order; '' for no launch. */
  planets: readonly string[];
  streak?: number;
  rank?: { rank: number; players: number } | null;
  url?: string;
}

const isPlanet = (p: string): p is DestinationId => DESTINATIONS.some((d) => d.id === p);

/** 'Dec 9' for a key. */
export function shortDay(key: string): string {
  return new Date(`${key}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function emojiRow(planets: readonly string[]): string {
  return planets.map((p) => (isPlanet(p) ? PLANET_EMOJI[p] : MISS_EMOJI)).join('');
}

export function shareText(r: ShareInput): string {
  const max = r.planets.length * 100;
  const plutos = r.planets.filter((p) => p === 'pluto').length;
  const stats = [`${r.score}/${max}`];
  if (plutos) stats.push(`${plutos} Pluto${plutos > 1 ? 's' : ''}`);
  if (r.rank && r.rank.rank > 0 && r.rank.players > 1) stats.push(`#${r.rank.rank} of ${r.rank.players}`);
  const lines = [`ZILLION Daily · ${shortDay(r.key)}`, emojiRow(r.planets), stats.join(' · ')];
  if (r.streak && r.streak > 1) lines.push(`🔥 ${r.streak}-day streak`);
  lines.push(r.url ?? SHARE_URL);
  return lines.join('\n');
}
