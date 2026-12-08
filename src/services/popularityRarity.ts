import type { Question, QuestionId, RarityStats } from '../core/model';
import { bandedStats } from '../core/bands';
import { hasPopularity } from '../core/popularity';
import { fakeStatsFor } from './fakeRarity';
import type { RarityProvider } from './rarity';

/**
 * Estimated rarity before real answers come in: each prompt's answers are
 * ranked by popularity and dealt into planet bands (see core/bands.ts).
 * Questions with no scores and no picked planets fall back to the seeded fake
 * estimate.
 */
export function createPopularityRarityProvider(questions: readonly Question[]): RarityProvider {
  const byId = new Map<QuestionId, Question>(questions.map((q) => [q.id, q]));
  const cache = new Map<QuestionId, RarityStats>();

  return {
    async getStats(questionId) {
      let stats = cache.get(questionId);
      if (!stats) {
        const q = byId.get(questionId);
        if (!q) stats = { questionId, counts: {}, total: 0 };
        else stats = hasPopularity(q) || q.validAnswers.some((a) => a.planet) ? bandedStats(q) : fakeStatsFor(q);
        cache.set(questionId, stats);
      }
      return stats;
    },
  };
}
