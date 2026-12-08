import { describe, expect, it } from 'vitest';
import type { Question, RarityStats } from '../src/core/model';
import { designatedPluto, destinationFor, playedShare, shareOf, withOnePluto } from '../src/core/scoring';
import { createOnePlutoRarityProvider } from '../src/services/onePlutoRarity';

const q = (pops: (number | undefined)[], plutoAnswerId?: string): Question => ({
  id: 'q',
  prompt: 'Name a thing.',
  tags: ['genre:world'],
  timeLimitSec: 25,
  validAnswers: pops.map((p, i) => ({ id: `a${i}`, canonical: `A${i}`, aliases: [], ...(p === undefined ? {} : { popularity: p }) })),
  ...(plutoAnswerId ? { plutoAnswerId } : {}),
});

describe('designatedPluto', () => {
  it('uses the picked answer when it exists', () => {
    expect(designatedPluto(q([100, 10, 1], 'a0'))).toBe('a0');
    expect(designatedPluto(q([100, 10, 1], 'gone'))).toBe('a2');
  });

  it('otherwise takes the lowest popularity, first on a tie', () => {
    expect(designatedPluto(q([100, 1, 10, 1]))).toBe('a1');
    expect(designatedPluto(q([100, undefined, 10]))).toBe('a2');
    expect(designatedPluto(q([undefined, undefined]))).toBe('a1');
    expect(designatedPluto(q([]))).toBeNull();
  });
});

describe('the one-Pluto rule', () => {
  it('keeps every answer but the designated one at Neptune or commoner', () => {
    expect(destinationFor(playedShare(0, false))!.id).toBe('neptune');
    expect(destinationFor(playedShare(0.3, false))!.id).toBe('moon');
    expect(destinationFor(playedShare(0.3, true))!.id).toBe('pluto');
    expect(destinationFor(playedShare(0, true))!.id).toBe('pluto');
  });

  it('rewrites stats so shareOf follows it, for answers nobody has given too', () => {
    const stats: RarityStats = { questionId: 'q', counts: { a0: 900, a1: 100 }, total: 1000 };
    const s = withOnePluto(stats, ['a0', 'a1', 'a2', 'a3'], 'a1');
    expect(destinationFor(shareOf(s, 'a0'))!.id).toBe('moon');
    expect(destinationFor(shareOf(s, 'a1'))!.id).toBe('pluto');
    expect(destinationFor(shareOf(s, 'a2'))!.id).toBe('neptune');
    expect(destinationFor(shareOf(withOnePluto({ questionId: 'q', counts: {}, total: 0 }, ['a0'], null), 'a0'))!.id).toBe('neptune');
  });

  it('lands exactly one answer per question on Pluto through the provider', async () => {
    const question = q([1000, 100, 10, 1, 1]);
    const inner = { getStats: async (): Promise<RarityStats> => ({ questionId: 'q', counts: { a0: 1 }, total: 100000 }) };
    const stats = await createOnePlutoRarityProvider(inner, [question]).getStats('q');
    const plutos = question.validAnswers.filter((a) => destinationFor(shareOf(stats, a.id))!.id === 'pluto');
    expect(plutos.map((a) => a.id)).toEqual(['a3']);
  });
});
