import type { QuestionId, RarityStats } from '../core/model';
import { shareOf } from '../core/scoring';
import type { RarityProvider } from './rarity';

export interface BlendOptions {
  /**
   * How many real answers the prior is worth. With the default of 50, real
   * counts outweigh the estimate once a question has about 50 answers.
   */
  priorWeight?: number;
  /**
   * How much the asking player's own answer counts, added to every answer's
   * count (and once to the total). An answer nobody has given yet is then at
   * least selfWeight / (total + selfWeight + k) common. With the defaults, a
   * deep cut can reach Saturn at first, Uranus after about 15 real answers to
   * the question, Neptune after about 65 and Pluto after about 600. 0 turns this off.
   */
  selfWeight?: number;
  onError?: (err: unknown) => void;
}

export const DEFAULT_PRIOR_WEIGHT = 50;
export const DEFAULT_SELF_WEIGHT = 0.5;

/**
 * Blends real counts with a prior so rarity makes sense before many people
 * have played, and counts the asking player in:
 * share = (count + s + k × priorShare) / (total + s + k).
 * If the real backend fails, the prior alone is used and the game carries on.
 */
export function createBlendedRarityProvider(
  real: RarityProvider,
  prior: RarityProvider,
  opts: BlendOptions = {},
): RarityProvider {
  const k = opts.priorWeight ?? DEFAULT_PRIOR_WEIGHT;
  const self = opts.selfWeight ?? DEFAULT_SELF_WEIGHT;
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
        counts[id] = (r.counts[id] ?? 0) + (p.total > 0 ? k * shareOf(p, id) : 0) + self;
      }
      return { questionId, counts, total: r.total + (p.total > 0 ? k : 0) + self };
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
