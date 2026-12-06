import { describe, expect, it } from 'vitest';
import type { Question } from '../src/core/model';
import {
  estimatedShares,
  estimatedStats,
  handRatingToPopularity,
  hasPopularity,
} from '../src/core/popularity';
import { shareOf } from '../src/core/scoring';
import { createPopularityRarityProvider } from '../src/services/popularityRarity';

const q = (pops: (number | undefined)[]): Question => ({
  id: 'q',
  prompt: 'Name a thing.',
  tags: ['genre:world'],
  timeLimitSec: 25,
  validAnswers: pops.map((p, i) => ({
    id: `a${i}`,
    canonical: `A${i}`,
    aliases: [],
    ...(p === undefined ? {} : { popularity: p }),
  })),
});

describe('handRatingToPopularity', () => {
  it('maps 1-5 to roughly 3x steps, 6 to a clear favourite, and clamps', () => {
    expect([1, 2, 3, 4, 5, 6].map(handRatingToPopularity)).toEqual([1, 3, 10, 30, 100, 2000]);
    expect(handRatingToPopularity(0)).toBe(1);
    expect(handRatingToPopularity(9)).toBe(2000);
  });
});

describe('estimatedShares', () => {
  it('keeps raw ratios with alpha 1 and sums to 1', () => {
    const s = estimatedShares(q([60, 30, 10]));
    expect(s.a0).toBeCloseTo(0.6);
    expect(s.a2).toBeCloseTo(0.1);
    expect(Object.values(s).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });

  it('gets steeper as alpha rises', () => {
    expect(estimatedShares(q([60, 30, 10]), 2).a0!).toBeGreaterThan(0.6);
    expect(estimatedShares(q([60, 30, 10]), 0.5).a0!).toBeLessThan(0.6);
  });

  it('treats unscored answers as the rarest scored one', () => {
    const s = estimatedShares(q([90, 10, undefined]));
    expect(s.a2).toBeCloseTo(s.a1!);
  });

  it('is empty when nothing is scored', () => {
    const none = q([undefined, undefined]);
    expect(hasPopularity(none)).toBe(false);
    expect(estimatedShares(none)).toEqual({});
    expect(estimatedStats(none).total).toBe(0);
  });
});

describe('createPopularityRarityProvider', () => {
  it('serves estimated stats whose shares match the estimate', async () => {
    const question = q([60, 30, 10]);
    const stats = await createPopularityRarityProvider([question], { alpha: 1 }).getStats('q');
    expect(shareOf(stats, 'a0')).toBeCloseTo(0.6);
  });

  it('falls back to the seeded estimate for unscored questions', async () => {
    const stats = await createPopularityRarityProvider([q([undefined, undefined, undefined])]).getStats('q');
    expect(stats.total).toBeGreaterThan(0);
  });

  it('returns empty stats for unknown ids', async () => {
    expect(await createPopularityRarityProvider([]).getStats('nope')).toEqual({
      questionId: 'nope', counts: {}, total: 0,
    });
  });
});
