import { describe, expect, it } from 'vitest';
import type { Answer, RarityStats } from '../src/core/model';
import {
  destinationFor,
  destinationIndex,
  DESTINATIONS,
  MAX_POINTS,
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
  it('gives each planet a fixed value, Moon 10 up to Pluto 100', () => {
    expect(DESTINATIONS.map((d) => d.points)).toEqual([10, 20, 30, 40, 50, 60, 70, 85, 100]);
    expect(pointsFor(0.6)).toBe(10);
    expect(pointsFor(0.1)).toBe(20);
    expect(pointsFor(0.01)).toBe(60);
    expect(pointsFor(0.0005)).toBe(100);
    expect(pointsFor(0)).toBe(MAX_POINTS);
  });
  it('steps by 10 or 15 between planets', () => {
    for (let i = 1; i < DESTINATIONS.length; i++) {
      expect([10, 15]).toContain(DESTINATIONS[i]!.points - DESTINATIONS[i - 1]!.points);
    }
  });
  it('gives invalid answers zero', () => {
    expect(pointsFor(null)).toBe(0);
  });
  it('never rewards a more common answer more', () => {
    let last = Infinity;
    for (let s = 0; s <= 1; s += 0.001) {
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
    expect(destinationFor(0.12)!.id).toBe('moon');
    expect(destinationFor(0.08)!.id).toBe('mercury');
    expect(destinationFor(0.04)!.id).toBe('venus');
    expect(destinationFor(0.025)!.id).toBe('mars');
    expect(destinationFor(0.015)!.id).toBe('jupiter');
    expect(destinationFor(0.01)!.id).toBe('saturn');
    expect(destinationFor(0.005)!.id).toBe('uranus');
    expect(destinationFor(0.001)!.id).toBe('neptune');
    expect(destinationFor(0.0005)!.id).toBe('pluto');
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
