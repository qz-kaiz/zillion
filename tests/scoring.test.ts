import { describe, expect, it } from 'vitest';
import type { Answer, RarityStats } from '../src/core/model';
import { MIN_VALID_POINTS, pointsFor, rarityTier, shareOf, totalScore } from '../src/core/scoring';

const stats: RarityStats = { questionId: 'q', counts: { a: 50, b: 10, c: 1 }, total: 100 };

describe('shareOf', () => {
  it('is count / total', () => {
    expect(shareOf(stats, 'a')).toBe(0.5);
    expect(shareOf(stats, 'c')).toBe(0.01);
  });
  it('is 0 for an answer nobody gave yet', () => {
    expect(shareOf(stats, 'zzz')).toBe(0);
  });
  it('is 0 when there is no data at all', () => {
    expect(shareOf({ questionId: 'q', counts: {}, total: 0 }, 'a')).toBe(0);
  });
});

describe('pointsFor', () => {
  it('follows the steep curve', () => {
    expect(pointsFor(0)).toBe(100);
    expect(pointsFor(0.01)).toBe(97);
    expect(pointsFor(0.1)).toBe(73);
    expect(pointsFor(0.5)).toBe(13);
  });
  it('gives every valid answer at least the minimum', () => {
    expect(pointsFor(0.9)).toBe(MIN_VALID_POINTS);
    expect(pointsFor(1)).toBe(MIN_VALID_POINTS);
  });
  it('gives invalid answers zero', () => {
    expect(pointsFor(null)).toBe(0);
  });
  it('never rewards a more common answer more', () => {
    let last = Infinity;
    for (let s = 0; s <= 1; s += 0.01) {
      const p = pointsFor(s);
      expect(p).toBeLessThanOrEqual(last);
      last = p;
    }
  });
});

describe('totalScore', () => {
  it('sums points', () => {
    const a = (points: number) => ({ points }) as Answer;
    expect(totalScore([a(97), a(0), a(13)])).toBe(110);
    expect(totalScore([])).toBe(0);
  });
});

describe('rarityTier', () => {
  it('labels shares', () => {
    expect(rarityTier(null)).toBe('invalid');
    expect(rarityTier(0)).toBe('unique');
    expect(rarityTier(0.005)).toBe('ultra-rare');
    expect(rarityTier(0.03)).toBe('rare');
    expect(rarityTier(0.1)).toBe('uncommon');
    expect(rarityTier(0.5)).toBe('common');
  });
});
