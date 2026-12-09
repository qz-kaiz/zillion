import { describe, expect, it } from 'vitest';
import { bandedPlanets, bandedStats, DEEP_PLANET_BANDS, MOON_MAX, PLANET_BANDS, rankScore } from '../src/core/bands';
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

  it('puts only the top 6% (at most six) on the Moon and deals the rest out, plus one Pluto', () => {
    const question = q(Array.from({ length: 101 }, (_, i) => 1000 - i));
    expect(tally(bandedPlanets(question))).toEqual({
      moon: 6, mercury: 11, venus: 13, mars: 14, jupiter: 14, saturn: 14, uranus: 14, neptune: 14, pluto: 1,
    });
    expect(bandedPlanets(question).a100).toBe('pluto');
    const big = q(Array.from({ length: 400 }, (_, i) => 1000 - i));
    expect(tally(bandedPlanets(big)).moon).toBe(MOON_MAX);
  });

  it('keeps answers far less popular than the top one off the Moon', () => {
    // Two big hits, then a long tail at a twentieth of their popularity.
    const question = q([2000, 1990, ...Array.from({ length: 60 }, () => 100), 1]);
    const planets = bandedPlanets(question);
    expect(tally(planets).moon).toBe(2);
    expect([planets.a0, planets.a1]).toEqual(['moon', 'moon']);
  });

  it('gives a small bank one Moon, one Pluto and a spread across the bands', () => {
    const planets = bandedPlanets(q([50, 40, 30, 20, 10, 5]));
    expect(planets).toEqual({ a0: 'moon', a1: 'venus', a2: 'mars', a3: 'saturn', a4: 'neptune', a5: 'pluto' });
  });

  it('spreads tied answers across the bands (shorter first) and ranks unscored answers last', () => {
    const question = q(Array.from({ length: 41 }, (_, i) => (i === 40 ? 0.5 : 10)));
    question.validAnswers[39]!.canonical = 'Z';
    const planets = bandedPlanets(question);
    expect(planets.a39).toBe('moon');
    expect(tally(planets)).toEqual({ moon: 3, mercury: 4, venus: 6, mars: 5, jupiter: 5, saturn: 6, uranus: 5, neptune: 6, pluto: 1 });
    const unscored = bandedPlanets(q([100, 10, undefined, 1]));
    expect(unscored).toEqual({ a0: 'moon', a1: 'venus', a2: 'uranus', a3: 'pluto' });
  });

  it('keeps picked planets, and a stray Pluto pick becomes Neptune', () => {
    const question = q([1000, 100, 10, 1], 'world', { plutoAnswerId: 'a1' });
    question.validAnswers[3]!.planet = 'moon';
    question.validAnswers[2]!.planet = 'pluto';
    expect(bandedPlanets(question)).toEqual({ a0: 'moon', a1: 'pluto', a2: 'neptune', a3: 'moon' });
  });

  it("on a 'deep' prompt keeps the Moon for picks only and puts most answers on Mars to Neptune", () => {
    expect(DEEP_PLANET_BANDS.reduce((a, b) => a + b.fraction, 0)).toBeCloseTo(1);
    const question = q(Array.from({ length: 103 }, (_, i) => 1000 - i), 'local', { spread: 'deep' });
    question.validAnswers[50]!.planet = 'moon';
    question.validAnswers[51]!.planet = 'moon';
    const planets = bandedPlanets(question);
    expect(planets.a0).toBe('mercury');
    expect(tally(planets)).toEqual({
      moon: 2, mercury: 10, venus: 15, mars: 15, jupiter: 15, saturn: 15, uranus: 15, neptune: 15, pluto: 1,
    });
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
