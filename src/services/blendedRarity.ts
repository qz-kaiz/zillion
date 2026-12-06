import type { QuestionId, RarityStats } from '../core/model';
import { shareOf } from '../core/scoring';
import type { RarityProvider } from './rarity';

export interface BlendOptions {
  /**
   * How many real answers the prior is worth. With k = 200, a question needs
   * a few hundred real answers before real counts dominate.
   */
  priorWeight?: number;
  onError?: (err: unknown) => void;
}

/**
 * Blends real counts with a prior so rarity makes sense before many people
 * have played: share = (count + k × priorShare) / (total + k).
 * If the real backend fails, the prior alone is used and the game carries on.
 */
export function createBlendedRarityProvider(
  real: RarityProvider,
  prior: RarityProvider,
  opts: BlendOptions = {},
): RarityProvider {
  const k = opts.priorWeight ?? 200;
  const report = opts.onError ?? (() => {});

  return {
    async getStats(questionId: QuestionId): Promise<RarityStats> {
      const [p, r] = await Promise.all([
        prior.getStats(questionId),
        real.getStats(questionId).catch((err) => {
          report(err);
          return { questionId, counts: {}, total: 0 } as RarityStats;
        }),
      ]);
      const ids = new Set([...Object.keys(p.counts), ...Object.keys(r.counts)]);
      const counts: Record<string, number> = {};
      for (const id of ids) {
        counts[id] = (r.counts[id] ?? 0) + (p.total > 0 ? k * shareOf(p, id) : 0);
      }
      return { questionId, counts, total: r.total + (p.total > 0 ? k : 0) };
    },
    async recordAnswer(submission) {
      if (!real.recordAnswer) return;
      try {
        await real.recordAnswer(submission);
      } catch (err) {
        report(err);
      }
    },
  };
}
