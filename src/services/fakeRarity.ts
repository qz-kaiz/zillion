import type { Question, QuestionId, RarityStats } from '../core/model';
import { seededRandom } from '../core/random';
import type { RarityProvider } from './rarity';

export interface FakeRarityOptions {
  /** Pretend this many players answered each question. */
  players?: number;
  /** Fraction of valid answers nobody has given yet, so "unique" can happen. */
  untouchedFraction?: number;
  seed?: string;
}

/**
 * Builds believable counts with a long tail: answers listed earlier in the
 * question bank are treated as more popular (Zipf-like), with seeded jitter.
 */
export function fakeStatsFor(question: Question, opts: FakeRarityOptions = {}): RarityStats {
  const { players = 1000, untouchedFraction = 0.15, seed = 'zillion' } = opts;
  const rand = seededRandom(`${seed}:${question.id}`);

  const weights = question.validAnswers.map((_, rank) => {
    if (rank > 2 && rand() < untouchedFraction) return 0;
    const jitter = 0.6 + rand() * 0.8;
    return jitter / Math.pow(rank + 1, 1.2);
  });
  const sum = weights.reduce((a, b) => a + b, 0) || 1;

  const counts: Record<string, number> = {};
  let total = 0;
  question.validAnswers.forEach((a, i) => {
    const c = Math.round((weights[i]! / sum) * players);
    if (c > 0) {
      counts[a.id] = c;
      total += c;
    }
  });
  return { questionId: question.id, counts, total };
}

/** In-memory RarityProvider for Phase 1. Swap for a Supabase one in Phase 2. */
export function createFakeRarityProvider(
  questions: readonly Question[],
  opts: FakeRarityOptions = {},
): RarityProvider {
  const byId = new Map<QuestionId, Question>(questions.map((q) => [q.id, q]));
  const cache = new Map<QuestionId, RarityStats>();

  return {
    async getStats(questionId) {
      let stats = cache.get(questionId);
      if (!stats) {
        const q = byId.get(questionId);
        stats = q ? fakeStatsFor(q, opts) : { questionId, counts: {}, total: 0 };
        cache.set(questionId, stats);
      }
      return stats;
    },
  };
}
