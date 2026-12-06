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

  it('does not forgive typos on short words', () => {
    expect(body.match('arn').answerId).toBeNull();
    expect(africa.match('Chda').answerId).toBeNull();
  });

  it('rejects invalid and blank answers', () => {
    expect(africa.match('France')).toEqual({ answerId: null, kind: 'none' });
    expect(africa.match('')).toEqual({ answerId: null, kind: 'none' });
    expect(africa.match('   !!! ')).toEqual({ answerId: null, kind: 'none' });
  });

  it('rejects a typo that is equally close to two different answers', () => {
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
    expect(m.match('Austrlia').answerId).toBeNull();
  });
});
