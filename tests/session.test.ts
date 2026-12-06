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
    expect(a1).toMatchObject({ matchedAnswerId: 'yellow', share: 0.01, points: 97, elapsedMs: 5_000 });

    s.next();
    const a2 = await s.submit('Pluto'); // invalid
    expect(a2).toMatchObject({ matchedAnswerId: null, share: null, points: 0 });

    expect(s.round.status).toBe('finished');
    expect(s.totalScore()).toBe(97);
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

  it('rejects unknown question ids up front', () => {
    expect(() =>
      createGameSession({ id: 'p', displayName: 'P' }, ['nope'], { questions, rarity }),
    ).toThrow(/Unknown question/);
  });
});
