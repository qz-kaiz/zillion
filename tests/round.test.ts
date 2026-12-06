import { describe, expect, it } from 'vitest';
import { questionBank } from '../src/content';
import { GENRES } from '../src/core/genre';
import type { Question } from '../src/core/model';
import {
  createRound,
  currentQuestionId,
  isExpired,
  nextQuestion,
  pickQuestions,
  recordAnswer,
  RoundError,
  startRound,
  timeRemainingMs,
} from '../src/core/round';

const blank = { raw: '', matchedAnswerId: null, share: null, points: 0 };

describe('pickQuestions', () => {
  it('picks 7 distinct questions, the same ones for the same seed', () => {
    const a = pickQuestions(questionBank.questions, '2026-12-06');
    expect(a).toHaveLength(7);
    expect(new Set(a).size).toBe(7);
    expect(pickQuestions(questionBank.questions, '2026-12-06')).toEqual(a);
    expect(pickQuestions(questionBank.questions, '2026-12-07')).not.toEqual(a);
  });
  it('deals one question from each genre when every genre has one', () => {
    const bank: Question[] = GENRES.flatMap((g) =>
      [1, 2, 3].map((n) => ({ id: `${g.id}-${n}`, prompt: 'p', tags: [`genre:${g.id}`], timeLimitSec: 25, validAnswers: [] })),
    );
    for (const seed of ['a', 'b', 'c', 'd']) {
      const genres = pickQuestions(bank, seed).map((id) => id.replace(/-\d$/, ''));
      expect(new Set(genres).size).toBe(7);
    }
  });

  it('fills from other genres when one is missing', () => {
    const bank: Question[] = ['food', 'world'].flatMap((g) =>
      [1, 2, 3, 4].map((n) => ({ id: `${g}-${n}`, prompt: 'p', tags: [`genre:${g}`], timeLimitSec: 25, validAnswers: [] })),
    );
    const ids = pickQuestions(bank, 'x');
    expect(ids).toHaveLength(7);
    expect(ids.some((id) => id.startsWith('food'))).toBe(true);
    expect(ids.some((id) => id.startsWith('world'))).toBe(true);
  });

  it('fails when the bank is too small', () => {
    expect(() => pickQuestions(questionBank.questions.slice(0, 3), 1)).toThrow(RoundError);
  });
});

describe('round state machine', () => {
  const ids = ['q1', 'q2'];

  it('walks ready → in-question → between → in-question → finished', () => {
    let r = createRound('r', 'p', ids);
    expect(r.status).toBe('ready');

    r = startRound(r, 1000);
    expect(r.status).toBe('in-question');
    expect(currentQuestionId(r)).toBe('q1');

    r = recordAnswer(r, { ...blank, raw: 'x' }, 25, 4000);
    expect(r.status).toBe('between-questions');
    expect(r.answers[0]).toMatchObject({ questionId: 'q1', playerId: 'p', raw: 'x', elapsedMs: 3000 });

    r = nextQuestion(r, 10_000);
    expect(currentQuestionId(r)).toBe('q2');

    r = recordAnswer(r, blank, 25, 12_000);
    expect(r.status).toBe('finished');
    expect(currentQuestionId(r)).toBeNull();
    expect(r.answers).toHaveLength(2);
  });

  it('tracks the timer', () => {
    const r = startRound(createRound('r', 'p', ids), 0);
    expect(timeRemainingMs(r, 25, 0)).toBe(25_000);
    expect(timeRemainingMs(r, 25, 24_000)).toBe(1_000);
    expect(isExpired(r, 25, 24_999)).toBe(false);
    expect(isExpired(r, 25, 25_000)).toBe(true);
    expect(timeRemainingMs(r, 25, 99_000)).toBe(0);
  });

  it('caps elapsed time at the limit', () => {
    const r = recordAnswer(startRound(createRound('r', 'p', ids), 0), blank, 25, 60_000);
    expect(r.answers[0]!.elapsedMs).toBe(25_000);
  });

  it('rejects out-of-order moves', () => {
    const r = createRound('r', 'p', ids);
    expect(() => recordAnswer(r, blank, 25, 0)).toThrow(RoundError);
    expect(() => nextQuestion(r, 0)).toThrow(RoundError);
    expect(() => startRound(startRound(r, 0), 0)).toThrow(RoundError);
  });

  it('does not mutate the previous round', () => {
    const r = createRound('r', 'p', ids);
    startRound(r, 0);
    expect(r.status).toBe('ready');
  });
});
