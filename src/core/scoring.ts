// All score math lives here. Pure functions, no I/O.

import type { Answer, AnswerId, RarityStats } from './model';

export const MAX_POINTS = 100;

/**
 * Fraction of other players who gave this answer (0..1).
 * With no data yet, every answer counts as unique (share 0).
 */
export function shareOf(stats: RarityStats, answerId: AnswerId): number {
  if (stats.total <= 0) return 0;
  const count = stats.counts[answerId] ?? 0;
  return Math.min(1, Math.max(0, count / stats.total));
}

/**
 * Points for one answer: the fixed value of the planet it lands on
 * (Moon 10 … Pluto 100). Invalid answers (share null) score 0.
 */
export function pointsFor(share: number | null): number {
  return destinationFor(share)?.points ?? 0;
}

export function totalScore(answers: readonly Answer[]): number {
  return answers.reduce((sum, a) => sum + a.points, 0);
}

/**
 * Where an answer "lands" in the solar system. The rarer the answer, the
 * farther from the Sun it travels. Ordered from most common to rarest.
 */
export const DESTINATIONS = [
  { id: 'moon', name: 'Moon', minShare: 0.12, points: 10 },
  { id: 'mercury', name: 'Mercury', minShare: 0.055, points: 20 },
  { id: 'venus', name: 'Venus', minShare: 0.033, points: 30 },
  { id: 'mars', name: 'Mars', minShare: 0.02, points: 40 },
  { id: 'jupiter', name: 'Jupiter', minShare: 0.013, points: 50 },
  { id: 'saturn', name: 'Saturn', minShare: 0.008, points: 60 },
  { id: 'uranus', name: 'Uranus', minShare: 0.0045, points: 70 },
  { id: 'neptune', name: 'Neptune', minShare: 0.0008, points: 85 },
  { id: 'pluto', name: 'Pluto', minShare: 0, points: 100 },
] as const;

export type DestinationId = (typeof DESTINATIONS)[number]['id'];
export type Destination = (typeof DESTINATIONS)[number];

/** The destination for a share, or null for an invalid answer (no launch). */
export function destinationFor(share: number | null): Destination | null {
  if (share === null) return null;
  return DESTINATIONS.find((d) => share >= d.minShare) ?? DESTINATIONS[DESTINATIONS.length - 1]!;
}

/** 0 for the Moon up to 8 for Pluto; -1 for invalid. */
export function destinationIndex(share: number | null): number {
  const d = destinationFor(share);
  return d ? DESTINATIONS.indexOf(d) : -1;
}
