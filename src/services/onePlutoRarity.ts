import type { Question } from '../core/model';
import { designatedPluto, withOnePluto } from '../core/scoring';
import type { RarityProvider } from './rarity';

/**
 * Applies the one-Pluto rule on top of any provider: each prompt's designated
 * answer always lands on Pluto, and no other answer gets past Neptune.
 * Questions it doesn't know pass through unchanged.
 */
export function createOnePlutoRarityProvider(inner: RarityProvider, questions: readonly Question[]): RarityProvider {
  const byId = new Map(questions.map((q) => [q.id, q]));
  return {
    async getStats(questionId) {
      const stats = await inner.getStats(questionId);
      const q = byId.get(questionId);
      if (!q) return stats;
      return withOnePluto(stats, q.validAnswers.map((a) => a.id), designatedPluto(q));
    },
    ...(inner.recordAnswer ? { recordAnswer: (s) => inner.recordAnswer!(s) } : {}),
  };
}
