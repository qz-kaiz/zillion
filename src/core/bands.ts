// Rarity by rank: each prompt's answers are sorted by popularity and dealt
// into planet bands by share of the answer list, so every prompt has the same
// spread whatever its scores look like. Pure functions, no I/O.
//
//   most popular 30% -> Moon, next 10% -> Mercury,
//   next 40%          -> Venus, Mars, Jupiter, Saturn (10% each),
//   rarest 20%        -> Uranus, Neptune (10% each),
//   and exactly one answer (see designatedPluto) -> Pluto.
//
// An editor's planet pick (ValidAnswer.planet) beats the ranking.

import type { AnswerId, Question, RarityStats, ValidAnswer } from './model';
import { genreOf } from './genre';
import { planetTargetShare } from './popularity';
import { DESTINATIONS, designatedPluto, type DestinationId } from './scoring';

/** Share of a prompt's answer list each planet gets, most popular first. Sums to 1. */
export const PLANET_BANDS: readonly { planet: DestinationId; fraction: number }[] = [
  { planet: 'moon', fraction: 0.3 },
  { planet: 'mercury', fraction: 0.1 },
  { planet: 'venus', fraction: 0.1 },
  { planet: 'mars', fraction: 0.1 },
  { planet: 'jupiter', fraction: 0.1 },
  { planet: 'saturn', fraction: 0.1 },
  { planet: 'uranus', fraction: 0.1 },
  { planet: 'neptune', fraction: 0.1 },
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
function bandAt(position: number): DestinationId {
  let edge = 0;
  for (const b of PLANET_BANDS) {
    edge += b.fraction;
    if (position < edge) return b.planet;
  }
  return PLANET_BANDS[PLANET_BANDS.length - 1]!.planet;
}

/**
 * The planet each answer lands on before any real answers come in. Picked
 * planets are kept (a Pluto pick that isn't the designated answer becomes
 * Neptune); the designated answer is Pluto; the rest are ranked, each taking
 * the band at the middle of its slot. The most popular answer is always on
 * the Moon.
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
  ranked.forEach((r, i) => {
    out[r.id] = i === 0 ? 'moon' : bandAt((i + 0.5) / n);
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
