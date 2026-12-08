// All score math lives here. Pure functions, no I/O.

import type { Answer, AnswerId, Question, RarityStats } from './model';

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

/** Smallest share that still lands on Neptune: every answer but the designated Pluto is held at or above it. */
const NEPTUNE_FLOOR = DESTINATIONS.find((d) => d.id === 'neptune')!.minShare;
/** Largest share the designated Pluto answer is shown with, safely inside Pluto's band. */
const PLUTO_CEILING = NEPTUNE_FLOOR / 2;

/**
 * Each prompt has exactly one Pluto answer: question.plutoAnswerId when it
 * names a valid answer, otherwise the answer with the lowest popularity
 * (the first one, on a tie; unscored answers only when nothing is scored, the
 * last answer then). Null for a question with no answers.
 */
export function designatedPluto(question: Pick<Question, 'validAnswers' | 'plutoAnswerId'>): AnswerId | null {
  const answers = question.validAnswers;
  if (question.plutoAnswerId && answers.some((a) => a.id === question.plutoAnswerId)) return question.plutoAnswerId;
  let best: AnswerId | null = null;
  let lowest = Infinity;
  for (const a of answers) {
    const p = a.popularity;
    if (typeof p === 'number' && Number.isFinite(p) && p > 0 && p < lowest) {
      lowest = p;
      best = a.id;
    }
  }
  return best ?? answers[answers.length - 1]?.id ?? null;
}

/**
 * The share an answer is played with, given that only the designated answer
 * may land on Pluto: that one is held inside Pluto's band, every other answer
 * at Neptune or commoner.
 */
export function playedShare(share: number, isPluto: boolean): number {
  return isPluto ? Math.min(share, PLUTO_CEILING) : Math.max(share, NEPTUNE_FLOOR);
}

/**
 * RarityStats rewritten so shareOf() follows the one-Pluto rule for every
 * answer id in `answerIds` (ids missing from the stats count as 0).
 */
export function withOnePluto(stats: RarityStats, answerIds: readonly AnswerId[], plutoId: AnswerId | null): RarityStats {
  const total = stats.total > 0 ? stats.total : 1;
  const counts: Record<AnswerId, number> = {};
  for (const id of new Set([...Object.keys(stats.counts), ...answerIds])) {
    counts[id] = playedShare(shareOf({ ...stats, total }, id), id === plutoId) * total;
  }
  return { ...stats, counts, total };
}
