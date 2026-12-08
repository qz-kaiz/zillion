// Turns popularity scores into estimated answer shares. Pure functions, no I/O.
//
// share_i = p_i^alpha / sum_j p_j^alpha
//
// alpha sets how steeply popularity falls off: 1 keeps the raw ratios, above 1
// lets the favourites take more of the share, below 1 flattens it. Popularity
// scales differ wildly (pageviews span 10,000x, hand ratings 2,000x), so alpha
// is fitted per question: the favourite answer gets TARGET_TOP_SHARE, the
// share a typical favourite gets when people name members of a category
// (see scripts/questions/calibrate-norms.ts). The score only decides the order
// and the gaps between answers.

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

/**
 * Share the favourite answer should get: the geometric mean of the median top
 * share among people's first answers (45%) and among everything they listed
 * (12%) in Banks & Connell's 117-category norms. Players in this game also
 * steer away from obvious answers, so the truth sits between those two.
 */
export const TARGET_TOP_SHARE = 0.234;

/** Fitting never pushes the favourite above this share just to deepen the tail. */
const MAX_FITTED_TOP_SHARE = 0.45;

/**
 * Tag for a question whose popularity scores are already answer shares, in
 * millionths (an editor picked planets in the question sheet). Its alpha stays
 * at 1 and its shares aren't scaled up to fill 100%, so each answer keeps the
 * share it was given and the rest stands for answers nobody listed.
 */
export const FIXED_RARITY_TAG = 'rarity:fixed';
/** Popularity of a rarity:fixed answer is its share times this. */
export const FIXED_RARITY_SCALE = 1_000_000;

/** Top of the Moon band and bottom of the Pluto band, as planetTargetShare uses them. */
const MOON_CEILING = 0.4;
const PLUTO_FLOOR = 0.0001;

/**
 * The share that puts an answer in the middle of a planet's band (the
 * geometric mean of the band's edges), so an editor's pick survives small
 * shifts. Null for an unknown planet name.
 */
export function planetTargetShare(planet: string): number | null {
  const i = DESTINATIONS.findIndex((d) => d.id === planet.trim().toLowerCase() || d.name.toLowerCase() === planet.trim().toLowerCase());
  if (i < 0) return null;
  const upper = i === 0 ? MOON_CEILING : DESTINATIONS[i - 1]!.minShare;
  const lower = DESTINATIONS[i]!.minShare || PLUTO_FLOOR;
  return Math.sqrt(upper * lower);
}

/** True when at least one valid answer carries a popularity score. */
export function hasPopularity(question: Question): boolean {
  return question.validAnswers.some((a) => isUsable(a.popularity));
}

/**
 * Estimated share (0..1) for each valid answer. Answers without a score get
 * unscoredFloor(), so they count as deep cuts rather than impossible. Returns an empty map when no answer has a score.
 */
export function estimatedShares(question: Question, alpha = fitAlpha(question)): Record<AnswerId, number> {
  const known = question.validAnswers.map((a) => a.popularity).filter(isUsable);
  if (known.length === 0) return {};
  const floor = unscoredFloor(known);
  const weights = question.validAnswers.map((a) =>
    Math.pow(isUsable(a.popularity) ? a.popularity : floor, alpha),
  );
  let sum = weights.reduce((x, y) => x + y, 0);
  if (question.tags.includes(FIXED_RARITY_TAG)) sum = Math.max(sum, FIXED_RARITY_SCALE);
  const shares: Record<AnswerId, number> = {};
  question.validAnswers.forEach((a, i) => {
    shares[a.id] = weights[i]! / sum;
  });
  return shares;
}

/**
 * Score for an answer with no data (no Wikipedia page found, say): the 10th
 * percentile of the scored answers. A missing page is more often a naming
 * mismatch than a sign that nobody would say it, so it shouldn't land on Pluto
 * by default, but it still counts as a deep cut.
 */
export function unscoredFloor(known: number[]): number {
  const sorted = [...known].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) * 0.1)]!;
}

/**
 * The estimate as RarityStats, as if `players` people had answered, so it can
 * be blended with real counts. Counts may be fractional.
 */
export function estimatedStats(question: Question, alpha = fitAlpha(question), players = 1000): RarityStats {
  const shares = estimatedShares(question, alpha);
  const counts: Record<AnswerId, number> = {};
  for (const [id, share] of Object.entries(shares)) counts[id] = share * players;
  return { questionId: question.id, counts, total: Object.keys(shares).length ? players : 0 };
}

const topShare = (q: Question, alpha: number) => Math.max(0, ...Object.values(estimatedShares(q, alpha)));
const deepCuts = (q: Question, alpha: number) =>
  Object.values(estimatedShares(q, alpha)).filter((s) => destinationIndex(s) >= DEEP_TIER).length;

/**
 * The alpha that gives the favourite answer TARGET_TOP_SHARE, raised (up to a
 * favourite of MAX_FITTED_TOP_SHARE) when needed so at least
 * TIER_RULES.minDeepCuts answers reach Uranus or beyond. 1 when nothing is scored.
 */
export function fitAlpha(question: Question, target = TARGET_TOP_SHARE): number {
  if (!hasPopularity(question) || question.tags.includes(FIXED_RARITY_TAG)) return 1;
  let lo = 0.01;
  let hi = 10;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (topShare(question, mid) < target) lo = mid;
    else hi = mid;
  }
  let alpha = (lo + hi) / 2;
  while (deepCuts(question, alpha) < TIER_RULES.minDeepCuts && topShare(question, alpha * 1.05) < MAX_FITTED_TOP_SHARE) {
    alpha *= 1.05;
  }
  return alpha;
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
  /** At least this many answers on Uranus, Neptune or Pluto. */
  minDeepCuts: 4,
} as const;

/** Index of Uranus in DESTINATIONS: the first "deep cut" tier. */
const DEEP_TIER = DESTINATIONS.findIndex((d) => d.id === 'uranus');

/** Checks a question's estimated shares against TIER_RULES. */
export function tierSpread(question: Question, alpha = fitAlpha(question)): TierSpread {
  const shares = Object.values(estimatedShares(question, alpha));
  const perTier = DESTINATIONS.map(() => 0);
  for (const s of shares) perTier[destinationIndex(s)]! += 1;
  const topShare = shares.length ? Math.max(...shares) : 0;
  const common = perTier[0]! + perTier[1]!;
  const deep = perTier.slice(DEEP_TIER).reduce((a, b) => a + b, 0);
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
    problems.push(`only ${deep} answers reach Uranus or beyond (need ${r.minDeepCuts})`);
  return { answers: question.validAnswers.length, topShare, perTier, problems };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
