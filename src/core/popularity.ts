// Turns popularity scores into estimated answer shares. Pure functions, no I/O.
//
// share_i = p_i^alpha / sum_j p_j^alpha
//
// alpha sets how steeply popularity falls off: 1 keeps the raw ratios, above 1
// lets the favourites take more of the share, below 1 flattens it. It is tuned
// per source against real "name a member of this category" data
// (see docs in the prompt plan).

import type { AnswerId, Question, RarityStats } from './model';
import { DESTINATIONS, destinationIndex } from './scoring';

/**
 * Weight for each step of a hand rating: 1-5, each step about 3x likelier,
 * plus 6 for the two or three answers nearly everyone gives first. Without a
 * few clear favourites, a long list has no common answers at all.
 */
export const HAND_RATING_WEIGHTS = [1, 3, 10, 30, 100, 2000] as const;

/** Maps a 1-6 hand rating to a popularity score. Out-of-range ratings are clamped. */
export function handRatingToPopularity(rating: number): number {
  const i = Math.min(HAND_RATING_WEIGHTS.length, Math.max(1, Math.round(rating))) - 1;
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

/** What a question's estimated answers look like across the planet tiers. */
export interface TierSpread {
  answers: number;
  /** Estimated share of the most popular answer (0..1). */
  topShare: number;
  /** Answers per destination, Moon first, Pluto last. */
  perTier: number[];
  /** Why the question can't spread players across the tiers; empty when it can. */
  problems: string[];
}

export const TIER_RULES = {
  minAnswers: 15,
  minTopShare: 0.15,
  maxTopShare: 0.6,
  /** At least this many answers on the Moon or Mercury. */
  minCommon: 1,
  /** At least this many answers on Neptune or Pluto. */
  minDeepCuts: 5,
} as const;

/** Checks a question's estimated shares against TIER_RULES. */
export function tierSpread(question: Question, alpha = 1): TierSpread {
  const shares = Object.values(estimatedShares(question, alpha));
  const perTier = DESTINATIONS.map(() => 0);
  for (const s of shares) perTier[destinationIndex(s)]! += 1;
  const topShare = shares.length ? Math.max(...shares) : 0;
  const common = perTier[0]! + perTier[1]!;
  const deep = perTier[perTier.length - 1]! + perTier[perTier.length - 2]!;
  const r = TIER_RULES;
  const problems: string[] = [];
  if (shares.length === 0) problems.push('no popularity scores');
  if (question.validAnswers.length < r.minAnswers)
    problems.push(`only ${question.validAnswers.length} answers (need ${r.minAnswers})`);
  if (shares.length && topShare < r.minTopShare)
    problems.push(`top answer only ${pct(topShare)} (too flat, need ${pct(r.minTopShare)})`);
  if (topShare > r.maxTopShare)
    problems.push(`top answer ${pct(topShare)} (swamps the rest, max ${pct(r.maxTopShare)})`);
  if (shares.length && common < r.minCommon) problems.push('no answer lands on the Moon or Mercury');
  if (shares.length && deep < r.minDeepCuts)
    problems.push(`only ${deep} answers reach Neptune or Pluto (need ${r.minDeepCuts})`);
  return { answers: question.validAnswers.length, topShare, perTier, problems };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
