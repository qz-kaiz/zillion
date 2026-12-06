import { describe, expect, it } from 'vitest';
import type { Question } from '../src/core/model';
import legacy from './fixtures/legacyQuestions.json';

// Fixed questions from the first bank, so these tests don't change with content.
const questionBank = legacy as { questions: Question[] };
import { createFakeRarityProvider, fakeStatsFor } from '../src/services/fakeRarity';
import { shareOf } from '../src/core/scoring';

const africa = questionBank.questions.find((q) => q.id === 'q001')!;

describe('fakeStatsFor', () => {
  it('is deterministic for the same seed', () => {
    expect(fakeStatsFor(africa)).toEqual(fakeStatsFor(africa));
  });

  it('totals the counts', () => {
    const s = fakeStatsFor(africa);
    const sum = Object.values(s.counts).reduce((a, b) => a + b, 0);
    expect(s.total).toBe(sum);
    expect(s.total).toBeGreaterThan(900);
  });

  it('has a long tail: popular answers are common, some are never given', () => {
    const s = fakeStatsFor(africa);
    expect(shareOf(s, africa.validAnswers[0]!.id)).toBeGreaterThan(0.05);
    const never = africa.validAnswers.filter((a) => !s.counts[a.id]);
    expect(never.length).toBeGreaterThan(0);
  });
});

describe('createFakeRarityProvider', () => {
  it('serves stats by question id and empty stats for unknown ids', async () => {
    const p = createFakeRarityProvider(questionBank.questions);
    expect((await p.getStats('q001')).total).toBeGreaterThan(0);
    expect(await p.getStats('nope')).toEqual({ questionId: 'nope', counts: {}, total: 0 });
  });
});
