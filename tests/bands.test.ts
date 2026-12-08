import { describe, expect, it } from 'vitest';
import { bandedPlanets, bandedStats, PLANET_BANDS, rankScore } from '../src/core/bands';
import type { Question } from '../src/core/model';
import { destinationFor, shareOf } from '../src/core/scoring';

const q = (pops: (number | undefined)[], genre = 'world', extra: Partial<Question> = {}): Question => ({
  id: 'q',
  prompt: 'Name a thing.',
  tags: [`genre:${genre}`],
  timeLimitSec: 25,
  validAnswers: pops.map((p, i) => ({ id: `a${i}`, canonical: `A${i}`, aliases: [], ...(p === undefined ? {} : { popularity: p }) })),
  ...extra,
});

const tally = (planets: Record<string, string>) => {
  const t: Record<string, number> = {};
  for (const p of Object.values(planets)) t[p] = (t[p] ?? 0) + 1;
  return t;
};

describe('bandedPlanets', () => {
  it('bands sum to the whole list', () => {
    expect(PLANET_BANDS.reduce((a, b) => a + b.fraction, 0)).toBeCloseTo(1);
  });

  it('deals 101 distinct scores 30/10/10/10/10/10/10/10 plus one Pluto', () => {
    const question = q(Array.from({ length: 101 }, (_, i) => 1000 - i));
    expect(tally(bandedPlanets(question))).toEqual({
      moon: 30, mercury: 10, venus: 10, mars: 10, jupiter: 10, saturn: 10, uranus: 10, neptune: 10, pluto: 1,
    });
    expect(bandedPlanets(question).a100).toBe('pluto');
  });

  it('gives a small bank one Pluto and a spread across the bands', () => {
    const planets = bandedPlanets(q([50, 40, 30, 20, 10, 5]));
    expect(planets).toEqual({ a0: 'moon', a1: 'mercury', a2: 'mars', a3: 'saturn', a4: 'neptune', a5: 'pluto' });
  });

  it('spreads tied answers across the bands (shorter first) and ranks unscored answers last', () => {
    const question = q(Array.from({ length: 41 }, (_, i) => (i === 40 ? 0.5 : 10)));
    question.validAnswers[39]!.canonical = 'Z';
    const planets = bandedPlanets(question);
    expect(planets.a39).toBe('moon');
    expect(tally(planets)).toEqual({ moon: 12, mercury: 4, venus: 4, mars: 4, jupiter: 4, saturn: 4, uranus: 4, neptune: 4, pluto: 1 });
    const unscored = bandedPlanets(q([100, 10, undefined, 1]));
    expect(unscored).toEqual({ a0: 'moon', a1: 'mars', a2: 'uranus', a3: 'pluto' });
  });

  it('keeps picked planets, and a stray Pluto pick becomes Neptune', () => {
    const question = q([1000, 100, 10, 1], 'world', { plutoAnswerId: 'a1' });
    question.validAnswers[3]!.planet = 'moon';
    question.validAnswers[2]!.planet = 'pluto';
    expect(bandedPlanets(question)).toEqual({ a0: 'moon', a1: 'pluto', a2: 'neptune', a3: 'moon' });
  });
});

describe('rankScore', () => {
  it('ranks short words above long ones of the same popularity on word games only', () => {
    const word = (canonical: string) => ({ id: canonical, canonical, aliases: [], popularity: 10 });
    const wordplay = { tags: ['genre:wordplay'] };
    expect(rankScore(wordplay, word('glad'))).toBeGreaterThan(rankScore(wordplay, word('enthusiastic')));
    expect(rankScore({ tags: ['genre:world'] }, word('glad'))).toBe(rankScore({ tags: ['genre:world'] }, word('enthusiastic')));
  });
});

describe('bandedStats', () => {
  it('gives each answer the share in the middle of its planet', () => {
    const question = q(Array.from({ length: 20 }, (_, i) => 100 - i));
    const stats = bandedStats(question);
    const planets = bandedPlanets(question);
    for (const a of question.validAnswers) expect(destinationFor(shareOf(stats, a.id))!.id).toBe(planets[a.id]);
  });
});
