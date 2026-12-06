// Turns popularity scores into estimated answer shares. Pure functions, no I/O.
//
// share_i = p_i^alpha / sum_j p_j^alpha
//
// alpha sets how steeply popularity falls off: 1 keeps the raw ratios, above 1
// lets the favourites take more of the share, below 1 flattens it. It is tuned
// per source against real "name a member of this category" data
// (see docs in the prompt plan).

import type { AnswerId, Question, RarityStats } from './model';

/** Weight for each step of a 1-5 hand rating: each step is about 3x likelier. */
export const HAND_RATING_WEIGHTS = [1, 3, 10, 30, 100] as const;

/** Maps a 1-5 hand rating to a popularity score. Out-of-range ratings are clamped. */
export function handRatingToPopularity(rating: number): number {
  const i = Math.min(5, Math.max(1, Math.round(rating))) - 1;
  return HAND_RATING_WEIGHTS[i]!;
}

/** True when at least one valid answer carries a popularity score. */
export function hasPopularity(question: Question): boolean {
  return question.validAnswers.some((a) => isUsable(a.popularity));
}

/**
 * Estimated share (0..1) for each valid answer. Answers without a score get the
 * smallest score in the question, so they count as deep cuts rather than
 * impossible. Returns an empty map when no answer has a score.
 */
export function estimatedShares(question: Question, alpha = 1): Record<AnswerId, number> {
  const known = question.validAnswers.map((a) => a.popularity).filter(isUsable);
  if (known.length === 0) return {};
  const floor = Math.min(...known);
  const weights = question.validAnswers.map((a) =>
    Math.pow(isUsable(a.popularity) ? a.popularity : floor, alpha),
  );
  const sum = weights.reduce((x, y) => x + y, 0);
  const shares: Record<AnswerId, number> = {};
  question.validAnswers.forEach((a, i) => {
    shares[a.id] = weights[i]! / sum;
  });
  return shares;
}

/**
 * The estimate as RarityStats, as if `players` people had answered, so it can
 * be blended with real counts. Counts may be fractional.
 */
export function estimatedStats(question: Question, alpha = 1, players = 1000): RarityStats {
  const shares = estimatedShares(question, alpha);
  const counts: Record<AnswerId, number> = {};
  for (const [id, share] of Object.entries(shares)) counts[id] = share * players;
  return { questionId: question.id, counts, total: Object.keys(shares).length ? players : 0 };
}

function isUsable(p: number | undefined): p is number {
  return typeof p === 'number' && Number.isFinite(p) && p > 0;
}
