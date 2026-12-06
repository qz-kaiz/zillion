import { describe, expect, it } from 'vitest';
import { questionBank } from '../src/content';
import type { Question } from '../src/core/model';
import { hasPopularity, tierSpread } from '../src/core/popularity';

const zipf = (n: number, s = 1.1): Question => ({
  id: 'z',
  prompt: 'Name a thing.',
  tags: ['genre:world'],
  timeLimitSec: 25,
  validAnswers: Array.from({ length: n }, (_, i) => ({
    id: `a${i}`, canonical: `A${i}`, aliases: [], popularity: 1000 / Math.pow(i + 1, s),
  })),
});

describe('tierSpread', () => {
  it('passes a long-tailed question with enough answers', () => {
    const t = tierSpread(zipf(120), 1);
    expect(t.problems).toEqual([]);
    expect(t.perTier.reduce((a, b) => a + b, 0)).toBe(120);
  });

  it('flags too few answers', () => {
    expect(tierSpread(zipf(8)).problems.join()).toMatch(/only 8 answers/);
  });

  it('flags a flat question where nothing is common', () => {
    const flat = zipf(200, 0);
    expect(tierSpread(flat, 1).problems.join()).toMatch(/too flat/);
  });

  it('flags one answer swamping the rest', () => {
    expect(tierSpread(zipf(40, 3), 1).problems.join()).toMatch(/swamps/);
  });
});

// Every question with popularity data must be able to reach all tiers.
// Questions without scores are the old bank, reported by `npm run rarity-report`.
describe('question bank tier spread', () => {
  const scored = questionBank.questions.filter(hasPopularity);
  for (const q of scored) {
    it(`${q.id} spreads across the tiers`, () => {
      expect(tierSpread(q).problems).toEqual([]);
    });
  }
  it('runs', () => expect(true).toBe(true));
});
