import { describe, expect, it } from 'vitest';
import type { Answer, RarityStats } from '../src/core/model';
import {
  destinationFor,
  destinationIndex,
  MIN_VALID_POINTS,
  pointsFor,
  shareOf,
  totalScore,
} from '../src/core/scoring';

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

describe('destinationFor', () => {
  it('sends common answers to the Moon and rare ones out to Pluto', () => {
    expect(destinationFor(null)).toBeNull();
    expect(destinationFor(0.6)!.id).toBe('moon');
    expect(destinationFor(0.25)!.id).toBe('moon');
    expect(destinationFor(0.2)!.id).toBe('mercury');
    expect(destinationFor(0.1)!.id).toBe('venus');
    expect(destinationFor(0.06)!.id).toBe('mars');
    expect(destinationFor(0.03)!.id).toBe('jupiter');
    expect(destinationFor(0.015)!.id).toBe('saturn');
    expect(destinationFor(0.008)!.id).toBe('uranus');
    expect(destinationFor(0.003)!.id).toBe('neptune');
    expect(destinationFor(0.001)!.id).toBe('pluto');
    expect(destinationFor(0)!.id).toBe('pluto');
  });

  it('never sends a rarer answer to a closer destination', () => {
    let last = Infinity;
    for (let s = 0; s <= 1; s += 0.001) {
      const i = destinationIndex(s);
      expect(i).toBeLessThanOrEqual(last);
      last = i;
    }
    expect(destinationIndex(null)).toBe(-1);
  });
});
