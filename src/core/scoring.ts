// All score math lives here. Pure functions, no I/O.

import type { Answer, AnswerId, RarityStats } from './model';

export const MAX_POINTS = 100;
/** Any valid answer earns at least this much, even the most common one. */
export const MIN_VALID_POINTS = 5;
/** Curve steepness: higher rewards rare answers more sharply. */
export const CURVE_EXPONENT = 3;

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
 * Points for one answer: 100 × (1 − share)³, floored at MIN_VALID_POINTS.
 * share 0.5 → 13, 0.1 → 73, 0.01 → 97. Invalid answers (share null) score 0.
 */
export function pointsFor(share: number | null): number {
  if (share === null) return 0;
  const raw = MAX_POINTS * Math.pow(1 - share, CURVE_EXPONENT);
  return Math.max(MIN_VALID_POINTS, Math.round(raw));
}

export function totalScore(answers: readonly Answer[]): number {
  return answers.reduce((sum, a) => sum + a.points, 0);
}

export type RarityTier = 'invalid' | 'common' | 'uncommon' | 'rare' | 'ultra-rare' | 'unique';

/** Label for the end screen, based on how many players shared the answer. */
export function rarityTier(share: number | null): RarityTier {
  if (share === null) return 'invalid';
  if (share === 0) return 'unique';
  if (share < 0.01) return 'ultra-rare';
  if (share < 0.05) return 'rare';
  if (share < 0.2) return 'uncommon';
  return 'common';
}
