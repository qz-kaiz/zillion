import { describe, expect, it } from 'vitest';
import type { Question } from '../src/core/model';
import { bandedPlanets } from '../src/core/bands';
import { planetTargetShare } from '../src/core/popularity';
import { destinationFor } from '../src/core/scoring';
import { fromSheet, refreshComputed, similarPrompts, toSheet, type AnswerRow, type QuestionRow } from '../scripts/questions/sheet';
import { fromCsv, toCsv } from '../scripts/questions/sheet-io';

const qRow = (r: Partial<QuestionRow>): Partial<QuestionRow> => ({ Genre: 'World', Status: 'Live', ...r });
const aRow = (id: string, answer: string, r: Partial<AnswerRow> = {}): Partial<AnswerRow> => ({ 'Question ID': id, Answer: answer, ...r });

describe('planetTargetShare', () => {
  it('lands in the middle of every planet band', () => {
    for (const p of ['Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto']) {
      expect(destinationFor(planetTargetShare(p)!)!.name).toBe(p);
    }
    expect(planetTargetShare('pluto')).toBe(planetTargetShare('Pluto'));
    expect(planetTargetShare('Sun')).toBeNull();
  });
});

describe('fromSheet', () => {
  const questions = [
    qRow({ ID: 'world-q', Prompt: 'Name a thing.', Source: 'pageviews' }),
    qRow({ ID: 'world-off', Prompt: 'Name a retired thing.', Status: 'Off' }),
    qRow({ Prompt: 'Name a new thing', Genre: 'science & math' }),
  ];
  const answers = [
    aRow('world-q', 'Alpha', { 'Popularity (data)': '1000', Aliases: 'A, Alfa', 'Answer ID': 'alpha-old' }),
    aRow('world-q', 'Beta', { 'Popularity (data)': '100' }),
    aRow('world-q', 'Gamma', { 'Popularity (data)': '10', Status: 'Off' }),
    aRow('world-off', 'Zed'),
    aRow('science-math-new-thing', 'One', { Rarity: 'Moon' }),
    aRow('science-math-new-thing', 'Two', { Rarity: 'Pluto', Aliases: 'One' }),
  ];
  const { genres, warnings, errors } = fromSheet(questions, answers);

  it('keeps live rows, answer ids, aliases and data scores', () => {
    expect(errors).toEqual([]);
    const [q] = genres.get('world')!;
    expect(genres.get('world')).toHaveLength(1);
    expect(q!.tags).toEqual(['genre:world', 'source:pageviews']);
    expect(q!.validAnswers.map((a) => [a.id, a.canonical, a.aliases, a.popularity])).toEqual([
      ['alpha-old', 'Alpha', ['A', 'Alfa'], 1000],
      ['beta', 'Beta', [], 100],
    ]);
  });

  it('gives a new question an id from its prompt and keeps picked planets', () => {
    const [q] = genres.get('science-math')!;
    expect(q!.id).toBe('science-math-new-thing');
    expect(q!.validAnswers.map((a) => a.planet)).toEqual(['moon', 'pluto']);
    expect(bandedPlanets(q!)).toEqual({ one: 'moon', two: 'pluto' });
  });

  it('reads a template family from the Family column', () => {
    const r = fromSheet(
      [qRow({ ID: 'wordplay-poly', Prompt: 'Name a word that starts with POLY-.', Genre: 'Wordplay', Family: 'Wordplay prefix' })],
      [aRow('wordplay-poly', 'Polygon')],
    );
    expect(r.genres.get('wordplay')![0]!.family).toBe('wordplay-prefix');
    expect(genres.get('world')![0]!.family).toBeUndefined();
  });

  it('turns off autocorrect when Match is "strict"', () => {
    const r = fromSheet(
      [qRow({ ID: 'local-players', Prompt: 'Name a player.', Genre: 'Local', Match: 'Strict' })],
      [aRow('local-players', 'Kai Smith')],
    );
    expect(r.genres.get('local')![0]!.strictMatch).toBe(true);
    expect(genres.get('world')![0]!.strictMatch).toBeUndefined();
  });

  it('names one Pluto answer: the picked one, else the rarest', () => {
    expect(genres.get('science-math')![0]!.plutoAnswerId).toBe('two');
    expect(genres.get('world')![0]!.plutoAnswerId).toBe('beta');
    const two = fromSheet([qRow({ ID: 'world-p', Prompt: 'p' })], [
      aRow('world-p', 'X', { Rarity: 'Pluto' }),
      aRow('world-p', 'Y', { Rarity: 'Pluto' }),
    ]);
    expect(two.genres.get('world')![0]!.plutoAnswerId).toBe('x');
    expect(two.warnings.some((w) => w.includes('second Pluto'))).toBe(true);
  });

  it('drops an alias that belongs to another answer, with a warning', () => {
    expect(genres.get('science-math')![0]!.validAnswers[1]!.aliases).toEqual([]);
    expect(warnings.some((w) => w.includes('"One"'))).toBe(true);
  });

  it('refuses an unknown genre or a repeated id', () => {
    expect(fromSheet([qRow({ Prompt: 'x', Genre: 'Sports' })], []).errors).toHaveLength(1);
    expect(fromSheet([qRow({ ID: 'a', Prompt: 'x' }), qRow({ ID: 'a', Prompt: 'y' })], []).errors).toHaveLength(1);
  });

  it('fills estimates back into the rows', () => {
    const qs = questions.map((r) => ({ ...r }));
    const as = answers.map((r) => ({ ...r }));
    refreshComputed(qs, as, [...genres.values()].flat());
    expect(qs[2]!.ID).toBe('science-math-new-thing');
    expect(as[5]!['Est. planet']).toBe('Pluto');
    expect(as[1]!['Answer ID']).toBe('beta');
  });
});

describe('toSheet', () => {
  const q: Question = {
    id: 'world-x',
    prompt: 'Name a thing.',
    tags: ['genre:world', 'source:hand'],
    timeLimitSec: 20,
    validAnswers: [
      { id: 'a', canonical: 'A', aliases: ['Ay, Eh'], popularity: 50 },
      { id: 'b', canonical: 'B', aliases: [] },
    ],
  };

  it('round-trips through CSV and back into the same question', () => {
    const sheet = toSheet([q]);
    const qs = fromCsv(toCsv(Object.keys(sheet.questions[0]!), sheet.questions)) as Partial<QuestionRow>[];
    const as = fromCsv(toCsv(Object.keys(sheet.answers[0]!), sheet.answers)) as Partial<AnswerRow>[];
    const [back] = fromSheet(qs, as).genres.get('world')!;
    expect(back).toEqual({ ...q, validAnswers: [{ ...q.validAnswers[0]!, aliases: ['Ay Eh'] }, q.validAnswers[1]], plutoAnswerId: 'a' });
  });
});

describe('similarPrompts', () => {
  const mk = (id: string, prompt: string) => ({ id, prompt, tags: [], timeLimitSec: 25, validAnswers: [] });
  it('pairs templated prompts and leaves unrelated ones alone', () => {
    const s = similarPrompts([
      mk('drake', 'Name a song by Drake.'),
      mk('swift', 'Name a song by Taylor Swift.'),
      mk('nfl', 'Name a current NFL team.'),
      mk('nba', 'Name a current NBA team.'),
      mk('gas', 'Name a gas.'),
    ]);
    expect(s.get('drake')).toEqual(['swift']);
    expect(s.get('nfl')).toEqual(['nba']);
    expect(s.get('gas')).toEqual([]);
  });
});
