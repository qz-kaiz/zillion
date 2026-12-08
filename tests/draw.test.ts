import { describe, expect, it } from 'vitest';
import { drawPrompt, slotCount, slotsOf } from '../src/core/draw';
import { clampSettings, DEFAULT_SETTINGS } from '../src/core/party';
import { GENRES, SAFE_GENRES } from '../src/core/genre';
import type { Question } from '../src/core/model';
import { pickQuestions } from '../src/core/round';
import { seededRandom } from '../src/core/random';
import { partyPrompts, promptsAvailable } from '../src/services/partyController';

const q = (id: string, genre: string, family?: string, answers = 20): Question => ({
  id,
  prompt: id,
  tags: [`genre:${genre}`],
  timeLimitSec: 25,
  validAnswers: Array.from({ length: answers }, (_, i) => ({ id: `${id}-${i}`, canonical: `${i}`, aliases: [] })),
  ...(family ? { family } : {}),
});

// 10 normal wordplay prompts and a 10-variant prefix family.
const wordplay = [
  ...Array.from({ length: 10 }, (_, i) => q(`w${i}`, 'wordplay')),
  ...Array.from({ length: 10 }, (_, i) => q(`prefix-${i}`, 'wordplay', 'wordplay-prefix')),
];

describe('prompt families', () => {
  it('count as one slot', () => {
    expect(slotsOf(wordplay)).toHaveLength(11);
    expect(slotCount(wordplay)).toBe(11);
  });

  it('a 10-variant family is drawn about as often as one normal prompt', () => {
    const rand = seededRandom('fair');
    let family = 0;
    let w0 = 0;
    const N = 22_000;
    for (let i = 0; i < N; i++) {
      const p = drawPrompt(wordplay, [], rand);
      if (p.family) family++;
      if (p.id === 'w0') w0++;
    }
    // Each of 11 slots ~ 2000 draws.
    expect(family / N).toBeCloseTo(1 / 11, 1);
    expect(Math.abs(family - w0)).toBeLessThan(N * 0.02);
  });

  it('uses each family once per game before repeating it', () => {
    const rand = seededRandom('once');
    const used: string[] = [];
    for (let i = 0; i < 11; i++) used.push(drawPrompt(wordplay, used, rand).id);
    expect(used.filter((id) => id.startsWith('prefix')).length).toBe(1);
  });

  it('a solo round holds at most one variant of a family', () => {
    const bank = [...wordplay, ...GENRES.filter((g) => g.id !== 'wordplay').map((g) => q(`${g.id}-1`, g.id))];
    for (let s = 0; s < 300; s++) {
      const ids = pickQuestions(bank, `seed-${s}`);
      expect(ids.filter((id) => id.startsWith('prefix')).length).toBeLessThanOrEqual(1);
    }
  });
});

describe('party genres', () => {
  const bank = [q('f1', 'food'), q('f2', 'food'), q('w1', 'world'), q('e1', 'entertainment')];

  it('defaults to every genre except 18+', () => {
    expect(DEFAULT_SETTINGS.genres).toEqual(SAFE_GENRES.map((g) => g.id));
    expect(DEFAULT_SETTINGS.adult).toBe(false);
  });

  it('drops unknown genres and refuses an empty list', () => {
    expect(clampSettings({ genres: ['food', 'nope' as never, 'food'] }).genres).toEqual(['food']);
    expect(clampSettings({ genres: [] }).genres).toEqual(DEFAULT_SETTINGS.genres);
  });

  it('draws only from the chosen genres', () => {
    const src = partyPrompts(bank, seededRandom('g'));
    for (let i = 0; i < 50; i++) expect(src.next([], ['food']).id).toMatch(/^f/);
  });

  it('falls back to everything when the chosen genres have no prompts', () => {
    const src = partyPrompts(bank, seededRandom('g'));
    expect(src.next([], ['landmarks']).id).toBeTruthy();
  });

  it('counts prompts available for a genre choice', () => {
    expect(promptsAvailable(bank, ['food', 'world'])).toBe(3);
  });
});

describe('18+ genre', () => {
  const adult = Array.from({ length: 10 }, (_, i) => q(`x${i}`, 'nsfw'));
  const safe = SAFE_GENRES.flatMap((g) => [1, 2].map((n) => q(`${g.id}-${n}`, g.id)));
  const bank = [...safe, ...adult];

  it('never appears in Solo or Daily rounds', () => {
    for (let s = 0; s < 500; s++) {
      expect(pickQuestions(bank, `day-${s}`).some((id) => id.startsWith('x'))).toBe(false);
    }
  });

  it('needs the host opt-in before it can be chosen', () => {
    expect(clampSettings({ genres: ['nsfw'] }).genres).toEqual(DEFAULT_SETTINGS.genres);
    expect(clampSettings({ genres: ['food', 'nsfw'] }).genres).toEqual(['food']);
    expect(clampSettings({ adult: true, genres: ['nsfw'] }).genres).toEqual(['nsfw']);
    // Turning the opt-in off drops it again.
    const on = clampSettings({ adult: true, genres: ['food', 'nsfw'] });
    expect(clampSettings({ adult: false }, on).genres).toEqual(['food']);
  });

  it('is not drawn in a party unless chosen', () => {
    const src = partyPrompts(bank, seededRandom('p'));
    for (let i = 0; i < 300; i++) expect(src.next([]).id.startsWith('x')).toBe(false);
    for (let i = 0; i < 300; i++) expect(src.next([], DEFAULT_SETTINGS.genres).id.startsWith('x')).toBe(false);
    expect(src.next([], ['nsfw']).id.startsWith('x')).toBe(true);
  });
});
