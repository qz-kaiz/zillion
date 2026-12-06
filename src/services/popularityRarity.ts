import type { Question, QuestionId, RarityStats } from '../core/model';
import { estimatedStats, hasPopularity } from '../core/popularity';
import { POPULARITY_ALPHA } from '../config';
import { fakeStatsFor } from './fakeRarity';
import type { RarityProvider } from './rarity';

export interface PopularityRarityOptions {
  alpha?: number;
}

/**
 * Estimated rarity from each answer's popularity score. Questions with no
 * scores yet fall back to the seeded fake estimate, so old and new questions
 * can live side by side while the bank is rebuilt.
 */
export function createPopularityRarityProvider(
  questions: readonly Question[],
  opts: PopularityRarityOptions = {},
): RarityProvider {
  const alpha = opts.alpha ?? POPULARITY_ALPHA;
  const byId = new Map<QuestionId, Question>(questions.map((q) => [q.id, q]));
  const cache = new Map<QuestionId, RarityStats>();

  return {
    async getStats(questionId) {
      let stats = cache.get(questionId);
      if (!stats) {
        const q = byId.get(questionId);
        if (!q) stats = { questionId, counts: {}, total: 0 };
        else stats = hasPopularity(q) ? estimatedStats(q, alpha) : fakeStatsFor(q);
        cache.set(questionId, stats);
      }
      return stats;
    },
  };
}
