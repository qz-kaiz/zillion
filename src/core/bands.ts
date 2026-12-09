// Rarity by rank: each prompt's answers are sorted by popularity and dealt
// into planet bands by share of the answer list, so every prompt has the same
// spread whatever its scores look like. Pure functions, no I/O.
//
//   Moon    -> only the few most common answers: the top one, plus any in
//              the top 6% (at most MOON_MAX in all) that are nearly as
//              popular as the runner-up (see MOON_MIN_RATIO),
//   the rest -> Mercury 12%, Venus 14%, Mars 14%, then Jupiter, Saturn,
//              Uranus and Neptune 15% each,
//   and exactly one answer (see designatedPluto) -> Pluto.
//
// An editor's planet pick (ValidAnswer.planet) beats the ranking.

import type { AnswerId, Question, RarityStats, ValidAnswer } from './model';
import { genreOf } from './genre';
import { planetTargetShare } from './popularity';
import { DESTINATIONS, designatedPluto, type DestinationId } from './scoring';

/** The Moon holds at most this share of a prompt's ranked answers (rounded up)... */
export const MOON_SHARE = 0.06;
/** ...and never more than this many answers... */
export const MOON_MAX = 6;
/**
 * ...each at least this fraction as popular as the second-ranked answer, and
 * at least MOON_TOP_RATIO as popular as the top one, which is always on the
 * Moon. Measuring from the runner-up lets a hand-rated prompt's one
 * standout (rated 2000) share the Moon with its next tier (rated 100).
 */
export const MOON_MIN_RATIO = 0.35;
export const MOON_TOP_RATIO = 0.01;

/** Share of the answers past the Moon each planet gets, most popular first. Sums to 1. */
export const PLANET_BANDS: readonly { planet: DestinationId; fraction: number }[] = [
  { planet: 'mercury', fraction: 0.12 },
  { planet: 'venus', fraction: 0.14 },
  { planet: 'mars', fraction: 0.14 },
  { planet: 'jupiter', fraction: 0.15 },
  { planet: 'saturn', fraction: 0.15 },
  { planet: 'uranus', fraction: 0.15 },
  { planet: 'neptune', fraction: 0.15 },
];

/**
 * The 'deep' spread (Question.spread): no Moon except editor picks, a few
 * answers on Mercury and Venus, and three quarters on Mars through Neptune.
 */
export const DEEP_PLANET_BANDS: readonly { planet: DestinationId; fraction: number }[] = [
  { planet: 'mercury', fraction: 0.1 },
  { planet: 'venus', fraction: 0.15 },
  { planet: 'mars', fraction: 0.15 },
  { planet: 'jupiter', fraction: 0.15 },
  { planet: 'saturn', fraction: 0.15 },
  { planet: 'uranus', fraction: 0.15 },
  { planet: 'neptune', fraction: 0.15 },
];

/**
 * On word games, each letter past this many costs an answer some rank, so
 * short everyday words sit near the Moon and long, unusual ones are rewarded.
 */
export const WORDPLAY_FREE_LETTERS = 5;
/** Natural-log popularity lost per extra letter on word games (0.15 is about 15% per letter). */
export const WORDPLAY_LETTER_PENALTY = 0.15;

const letterCount = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, '').length;

const isDestination = (p: string | undefined): p is DestinationId => DESTINATIONS.some((d) => d.id === p);

/** Ranking score: log popularity, with the word-game length rule. Unscored answers rank last. */
export function rankScore(question: Pick<Question, 'tags'>, answer: ValidAnswer): number {
  const p = answer.popularity;
  if (typeof p !== 'number' || !Number.isFinite(p) || p <= 0) return -Infinity;
  let score = Math.log(p);
  if (genreOf(question) === 'wordplay') {
    score -= WORDPLAY_LETTER_PENALTY * Math.max(0, letterCount(answer.canonical) - WORDPLAY_FREE_LETTERS);
  }
  return score;
}

/** The band for a point in the ranked list, 0 = most popular, 1 = rarest. */
function bandAt(position: number, bands = PLANET_BANDS): DestinationId {
  let edge = 0;
  for (const b of bands) {
    edge += b.fraction;
    if (position < edge) return b.planet;
  }
  return bands[bands.length - 1]!.planet;
}

/**
 * The planet each answer lands on before any real answers come in. Picked
 * planets are kept (a Pluto pick that isn't the designated answer becomes
 * Neptune); the designated answer is Pluto; the rest are ranked. The few
 * most common go to the Moon (see MOON_SHARE), and each of the others takes
 * the band at the middle of its slot. On a 'deep' prompt only picked answers
 * are on the Moon.
 */
export function bandedPlanets(question: Question): Record<AnswerId, DestinationId> {
  const out: Record<AnswerId, DestinationId> = {};
  const pluto = designatedPluto(question);
  const ranked: { id: AnswerId; score: number; letters: number; order: number }[] = [];
  question.validAnswers.forEach((a, order) => {
    if (a.id === pluto) out[a.id] = 'pluto';
    else if (isDestination(a.planet)) out[a.id] = a.planet === 'pluto' ? 'neptune' : a.planet;
    else ranked.push({ id: a.id, score: rankScore(question, a), letters: letterCount(a.canonical), order });
  });
  // Ties (common with 1-6 hand ratings) go to the shorter answer, then to list order.
  ranked.sort((x, y) => y.score - x.score || x.letters - y.letters || x.order - y.order);
  const n = ranked.length;
  if (question.spread === 'deep') {
    ranked.forEach((r, i) => (out[r.id] = bandAt((i + 0.5) / n, DEEP_PLANET_BANDS)));
    return out;
  }
  const moonCap = Math.min(MOON_MAX, Math.max(1, Math.ceil(MOON_SHARE * n)));
  const moonFloor = Math.max(
    (ranked[0]?.score ?? 0) + Math.log(MOON_TOP_RATIO),
    (ranked[Math.min(1, n - 1)]?.score ?? 0) + Math.log(MOON_MIN_RATIO),
  );
  let moons = 0;
  while (moons < n && (moons === 0 || (moons < moonCap && Number.isFinite(ranked[moons]!.score) && ranked[moons]!.score >= moonFloor))) {
    moons++;
  }
  const rest = n - moons;
  ranked.forEach((r, i) => {
    out[r.id] = i < moons ? 'moon' : bandAt((i - moons + 0.5) / rest);
  });
  return out;
}

/**
 * bandedPlanets as RarityStats, as if `players` people had answered: each
 * answer gets the share in the middle of its planet's band. The shares don't
 * add up to 100% (30% of a long list on the Moon is many answers at ~22%
 * each); only each answer's own share matters for scoring.
 */
export function bandedStats(question: Question, players = 1000): RarityStats {
  const planets = bandedPlanets(question);
  const counts: Record<AnswerId, number> = {};
  for (const [id, planet] of Object.entries(planets)) counts[id] = planetTargetShare(planet)! * players;
  return { questionId: question.id, counts, total: question.validAnswers.length ? players : 0 };
}
