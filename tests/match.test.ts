import { describe, expect, it } from 'vitest';
import { createMatcher } from '../src/core/match';
import type { Question } from '../src/core/model';
import { editDistance, normalize } from '../src/core/normalize';
import legacy from './fixtures/legacyQuestions.json';

// Fixed questions from the first bank, so these tests don't change with content.
const questionBank = legacy as { questions: Question[] };

const q = (id: string): Question => questionBank.questions.find((x) => x.id === id)!;

describe('normalize', () => {
  it('handles case, accents, punctuation, spacing and articles', () => {
    expect(normalize("  The Côte-d'Ivoire! ")).toBe('cote divoire');
    expect(normalize('Rock & Roll')).toBe('rock and roll');
    expect(normalize('An apple')).toBe('apple');
  });
});

describe('editDistance', () => {
  it('counts edits and transpositions', () => {
    expect(editDistance('kitten', 'sitting')).toBe(3);
    expect(editDistance('ghana', 'ghnaa')).toBe(1);
    expect(editDistance('abc', 'abc')).toBe(0);
  });
  it('stops early past the max', () => {
    expect(editDistance('aaaaaaaa', 'bbbbbbbb', 2)).toBe(3);
  });
});

describe('createMatcher', () => {
  const africa = createMatcher(q('q001'));
  const fruit = createMatcher(q('q020'));
  const states = createMatcher(q('q007'));
  const greek = createMatcher(q('q004'));
  const body = createMatcher(q('q016'));

  it('matches canonical names regardless of case and spacing', () => {
    expect(africa.match('  KENYA ')).toEqual({ answerId: 'kenya', kind: 'exact' });
    expect(states.match('newyork')).toEqual({ answerId: 'new-york', kind: 'exact' });
  });

  it('matches aliases', () => {
    expect(africa.match('Swaziland').answerId).toBe('eswatini');
    expect(africa.match("Côte d'Ivoire").answerId).toBe('ivory-coast');
    expect(africa.match('DRC').answerId).toBe('democratic-republic-of-the-congo');
  });

  it('accepts plurals', () => {
    expect(fruit.match('cherries').answerId).toBe('cherry');
    expect(fruit.match('Strawberries').answerId).toBe('strawberry');
    expect(fruit.match('apples').answerId).toBe('apple');
  });

  it('forgives small typos on longer words', () => {
    expect(africa.match('Madagasgar')).toEqual({ answerId: 'madagascar', kind: 'fuzzy' });
    expect(africa.match('Zimbabew').answerId).toBe('zimbabwe');
    expect(greek.match('omgea').answerId).toBe('omega');
  });

  it('prefers an exact answer over a near one', () => {
    expect(africa.match('Niger').answerId).toBe('niger');
    expect(africa.match('Nigeria').answerId).toBe('nigeria');
    expect(africa.match('Sudan').answerId).toBe('sudan');
  });

  it('leaves short words to the autocorrect tier, not the typo tier', () => {
    expect(body.match('arn').kind).toBe('autocorrect');
    expect(africa.match('Chda').answerId).toBe('chad');
  });

  it('rejects invalid and blank answers', () => {
    expect(africa.match('France')).toEqual({ answerId: null, kind: 'none' });
    expect(africa.match('')).toEqual({ answerId: null, kind: 'none' });
    expect(africa.match('   !!! ')).toEqual({ answerId: null, kind: 'none' });
  });

  it('breaks a tie between equally close answers by list order', () => {
    const m = createMatcher({
      id: 't',
      prompt: 't',
      tags: [],
      timeLimitSec: 25,
      validAnswers: [
        { id: 'austria', canonical: 'Austria', aliases: [] },
        { id: 'australia', canonical: 'Australia', aliases: [] },
      ],
    });
    expect(m.match('Austalia').answerId).toBe('australia');
    expect(m.match('Austrlia').answerId).toBe('austria');
  });
});

describe('autocorrect', () => {
  const mk = (words: [string, number?][]) =>
    createMatcher({
      id: 't',
      prompt: 't',
      tags: [],
      timeLimitSec: 25,
      validAnswers: words.map(([w, popularity]) => ({
        id: w,
        canonical: w,
        aliases: [],
        ...(popularity === undefined ? {} : { popularity }),
      })),
    });
  const flowers = mk([['rose'], ['jasmine', 3], ['daisy'], ['dahlia'], ['tulip']]);
  const fruit = mk([['apple'], ['banana'], ['cherry'], ['kiwi'], ['blueberry'], ['strawberry']]);
  const tieQ = mk([['mint', 1], ['mild', 9]]);
  const tieNoPop = mk([['mint'], ['mild']]);

  it('corrects a guess that resembles an answer', () => {
    expect(flowers.match('james')).toEqual({ answerId: 'jasmine', kind: 'autocorrect' });
    expect(fruit.match('blubry')).toEqual({ answerId: 'blueberry', kind: 'autocorrect' });
  });

  it('rejects gibberish and very short input', () => {
    expect(fruit.match('xqzt')).toEqual({ answerId: null, kind: 'none' });
    expect(fruit.match('qwerty')).toEqual({ answerId: null, kind: 'none' });
    expect(fruit.match('ab').answerId).toBeNull();
  });

  it('keeps exact and fuzzy tiers ahead of autocorrect', () => {
    expect(fruit.match('Banana').kind).toBe('exact');
    expect(fruit.match('bananna').kind).toBe('fuzzy');
  });

  it('skips excluded answers, but exact matches ignore the exclusion', () => {
    expect(flowers.match('james', { exclude: new Set(['jasmine']) }).answerId).not.toBe('jasmine');
    expect(flowers.match('jasmine', { exclude: new Set(['jasmine']) }).answerId).toBe('jasmine');
  });

  it('breaks ties by popularity, then list order', () => {
    expect(tieQ.match('mixx').answerId).toBe('mild');
    expect(tieNoPop.match('mixx').answerId).toBe('mint');
  });
});

describe('strict match', () => {
  const players: Question = {
    id: 'local-players',
    prompt: 'Name a player.',
    tags: ['genre:local'],
    timeLimitSec: 25,
    validAnswers: [
      { id: 'jacob-rosemeyer', canonical: 'Jacob Rosemeyer', aliases: [] },
      { id: 'titan-teo', canonical: "Titan Te'o", aliases: ['Titan Teo'] },
    ],
  };
  it('still accepts exact names, aliases and small typos', () => {
    const m = createMatcher({ ...players, strictMatch: true });
    expect(m.match('titan teo').kind).toBe('exact');
    expect(m.match('Jacob Rosemayer')).toEqual({ answerId: 'jacob-rosemeyer', kind: 'fuzzy' });
  });
  it('does not autocorrect a made-up name to a real one', () => {
    expect(createMatcher(players).match('Jason Romero').kind).toBe('autocorrect');
    expect(createMatcher({ ...players, strictMatch: true }).match('Jason Romero').kind).toBe('none');
  });
});

describe('category words (desert, lake, dynasty, national park...)', () => {
  const make = (genre: string, answers: [string, string, string[]?][]): Question => ({
    id: 'g',
    prompt: 'Name one.',
    tags: [`genre:${genre}`],
    timeLimitSec: 25,
    validAnswers: answers.map(([id, canonical, aliases]) => ({ id, canonical, aliases: aliases ?? [] })),
  });
  const world = createMatcher(
    make('world', [
      ['gobi', 'Gobi'],
      ['qing-dynasty', 'Qing dynasty'],
      ['lake-zurich', 'Lake Zurich'],
      ['volcanoes', 'Hawaii Volcanoes', ['Volcanoes']],
    ]),
  );

  it('ignores a category word the player added', () => {
    expect(world.match('Gobi Desert')).toEqual({ answerId: 'gobi', kind: 'exact' });
    expect(world.match('Volcanoes National Park')).toEqual({ answerId: 'volcanoes', kind: 'exact' });
  });

  it('accepts a name without its category word', () => {
    expect(world.match('Qing')).toEqual({ answerId: 'qing-dynasty', kind: 'exact' });
    expect(world.match('zurich')).toEqual({ answerId: 'lake-zurich', kind: 'exact' });
  });

  it('leaves word games alone', () => {
    const words = createMatcher(make('wordplay', [['salt-lake', 'Salt Lake'], ['lake', 'Lake']]));
    expect(words.match('salt').kind).not.toBe('exact');
    expect(words.match('lake')).toEqual({ answerId: 'lake', kind: 'exact' });
  });

  it('does not let one short form stand for two answers', () => {
    const m = createMatcher(make('world', [['a', 'Lake Victoria'], ['b', 'Victoria Desert']]));
    expect(m.match('victoria').kind).not.toBe('exact');
  });
});
