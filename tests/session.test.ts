import { describe, expect, it } from 'vitest';
import type { Question, RarityStats } from '../src/core/model';
import { createGameSession } from '../src/core/session';
import type { RarityProvider } from '../src/services/rarity';

const questions: Question[] = [
  {
    id: 'q1',
    prompt: 'Name a primary color',
    tags: [],
    timeLimitSec: 25,
    validAnswers: [
      { id: 'red', canonical: 'Red', aliases: [] },
      { id: 'blue', canonical: 'Blue', aliases: [] },
      { id: 'yellow', canonical: 'Yellow', aliases: [] },
    ],
  },
  {
    id: 'q2',
    prompt: 'Name a planet',
    tags: [],
    timeLimitSec: 25,
    validAnswers: [
      { id: 'mars', canonical: 'Mars', aliases: [] },
      { id: 'neptune', canonical: 'Neptune', aliases: [] },
    ],
  },
];

const stats: Record<string, RarityStats> = {
  q1: { questionId: 'q1', counts: { red: 50, blue: 49, yellow: 1 }, total: 100 },
  q2: { questionId: 'q2', counts: { mars: 90, neptune: 10 }, total: 100 },
};
const rarity: RarityProvider = { getStats: async (id) => stats[id]! };

function setup() {
  let now = 0;
  const clock = { advance: (ms: number) => (now += ms) };
  const s = createGameSession({ id: 'p', displayName: 'Pat' }, ['q1', 'q2'], {
    questions,
    rarity,
    clock: () => now,
  });
  return { s, clock };
}

describe('game session', () => {
  it('plays a full round and scores by rarity', async () => {
    const { s, clock } = setup();
    s.start();
    expect(s.currentQuestion()!.id).toBe('q1');

    clock.advance(5_000);
    expect(s.timeRemainingMs()).toBe(20_000);
    const a1 = await s.submit('yelow'); // typo, 1% share
    expect(a1).toMatchObject({ matchedAnswerId: 'yellow', share: 0.01, points: 60, elapsedMs: 5_000 });

    s.next();
    const a2 = await s.submit('Pluto'); // invalid
    expect(a2).toMatchObject({ matchedAnswerId: null, share: null, points: 0 });

    expect(s.round.status).toBe('finished');
    expect(s.totalScore()).toBe(60);
  });

  it('records a blank answer on timeout', async () => {
    const { s, clock } = setup();
    s.start();
    clock.advance(25_000);
    const a = await s.timeout();
    expect(a).toMatchObject({ raw: '', points: 0, elapsedMs: 25_000 });
  });

  it('treats a late submission as blank', async () => {
    const { s, clock } = setup();
    s.start();
    clock.advance(26_000);
    const a = await s.submit('Red');
    expect(a).toMatchObject({ raw: '', matchedAnswerId: null, points: 0 });
  });

  it('ignores a double submit for the same question', async () => {
    const { s } = setup();
    s.start();
    const [a, b] = await Promise.all([s.submit('Red'), s.timeout()]);
    expect(a).toBe(b);
    expect(s.round.answers).toHaveLength(1);
  });

  it('lists the most common answers', async () => {
    const { s } = setup();
    const top = await s.topAnswers('q1', 2);
    expect(top.map((t) => t.answerId)).toEqual(['red', 'blue']);
    expect(top[0]!.share).toBe(0.5);
  });

  it('stores each answer after reading counts, so players are not compared with themselves', async () => {
    const order: string[] = [];
    const recorded: unknown[] = [];
    let now = 0;
    const s = createGameSession({ id: 'p', displayName: 'P' }, ['q1', 'q2'], {
      questions,
      clock: () => now,
      mode: 'daily',
      rarity: {
        getStats: async (id) => (order.push('read'), stats[id]!),
        recordAnswer: async (sub) => void (order.push('write'), recorded.push(sub)),
      },
    });
    s.start();
    await s.submit('Blue');
    s.next();
    await s.submit('Pluto');
    expect(order.slice(0, 2)).toEqual(['read', 'write']);
    expect(recorded).toEqual([
      { playerId: 'p', questionId: 'q1', answerId: 'blue', raw: 'Blue', mode: 'daily' },
      { playerId: 'p', questionId: 'q2', answerId: null, raw: 'Pluto', mode: 'daily' },
    ]);
  });

  it('lets the player retry after an invalid answer, logging the miss', async () => {
    const recorded: { answerId: string | null; raw: string }[] = [];
    let now = 0;
    const s = createGameSession({ id: 'p', displayName: 'P' }, ['q1', 'q2'], {
      questions,
      clock: () => now,
      rarity: { getStats: async (id) => stats[id]!, recordAnswer: async (x) => void recorded.push(x) },
    });
    s.start();
    expect(await s.attempt('Green')).toEqual({ kind: 'retry', reason: 'invalid' });
    expect(await s.attempt('   ')).toEqual({ kind: 'retry', reason: 'empty' });
    expect(s.round.status).toBe('in-question');
    now = 3000;
    const r = await s.attempt('Yellow');
    expect(r.kind).toBe('done');
    expect(r.kind === 'done' && r.answer).toMatchObject({ matchedAnswerId: 'yellow', points: 60, elapsedMs: 3000 });
    expect(recorded.map((x) => x.answerId)).toEqual([null, 'yellow']);
  });

  it('suggests a correction without recording or closing the question', async () => {
    const recorded: unknown[] = [];
    const s = createGameSession({ id: 'p', displayName: 'P' }, ['q1', 'q2'], {
      questions,
      clock: () => 0,
      rarity: { getStats: async (id) => stats[id]!, recordAnswer: async (x) => void recorded.push(x) },
    });
    s.start();
    expect(s.correction('yelow')).toBe('Yellow');
    expect(s.correction('  yellow ')).toBeNull();
    expect(s.correction('Green')).toBeNull();
    expect(s.correction('')).toBeNull();
    expect(recorded).toEqual([]);
    expect(s.round.status).toBe('in-question');
  });

  it('closes the question as blank when an attempt arrives too late', async () => {
    let now = 0;
    const s = createGameSession({ id: 'p', displayName: 'P' }, ['q1', 'q2'], { questions, rarity, clock: () => now });
    s.start();
    now = 30_000;
    const r = await s.attempt('Red');
    expect(r.kind === 'done' && r.answer).toMatchObject({ raw: '', points: 0 });
  });

  it('rejects unknown question ids up front', () => {
    expect(() =>
      createGameSession({ id: 'p', displayName: 'P' }, ['nope'], { questions, rarity }),
    ).toThrow(/Unknown question/);
  });

  describe('autocorrect', () => {
    const flower: Question = {
      id: 'q3',
      prompt: 'Name a flower',
      tags: [],
      timeLimitSec: 25,
      validAnswers: [
        { id: 'jasmine', canonical: 'Jasmine', aliases: [] },
        { id: 'rose', canonical: 'Rose', aliases: [] },
      ],
    };
    const flowerRarity: RarityProvider = {
      getStats: async () => ({ questionId: 'q3', counts: { jasmine: 5, rose: 5 }, total: 10 }),
    };
    const open = () => {
      const s = createGameSession({ id: 'p', displayName: 'P' }, ['q3'], {
        questions: [flower],
        rarity: flowerRarity,
        clock: () => 0,
      });
      s.start();
      return s;
    };

    it('flags an autocorrected answer', async () => {
      expect(await open().attempt('james')).toEqual({
        kind: 'done',
        answer: expect.objectContaining({ matchedAnswerId: 'jasmine', autocorrected: true }),
      });
    });

    it('leaves the flag off an exact answer', async () => {
      const r = await open().attempt('Jasmine');
      expect(r.kind === 'done' && r.answer).not.toHaveProperty('autocorrected');
    });
  });
});
