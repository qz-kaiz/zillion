import { describe, expect, it } from 'vitest';
import { answerSlug, applyAdditions, freshAnswerId, type AnswerAddition } from '../src/core/additions';
import { createMatcher } from '../src/core/match';
import type { Question } from '../src/core/model';
import { aliasNotes, groupReview, liveQuestions, sheetRows, suggestLabel, type Decision, type Unmatched } from '../src/admin/review';
import { fetchAnswerAdditions } from '../src/services/answerAdditions';

const pizza = (): Question => ({
  id: 'food-pizza-topping',
  prompt: 'Name a pizza topping.',
  tags: ['genre:food'],
  timeLimitSec: 25,
  validAnswers: [
    { id: 'pepperoni', canonical: 'Pepperoni', aliases: [] },
    { id: 'jalapeno', canonical: 'Jalapeño', aliases: [] },
    { id: 'mushroom', canonical: 'Mushroom', aliases: ['mushrooms'] },
  ],
});

const decision = (d: Partial<Decision>): Decision => ({
  question_id: 'food-pizza-topping',
  typed: 'x',
  decision: 'valid',
  answer_id: null,
  label: null,
  planet: null,
  backfilled: 0,
  decided_at: '2026-12-08T00:00:00Z',
  synced_at: null,
  ...d,
});

const row = (typed: string, players: number, sample = typed): Unmatched => ({
  question_id: 'food-pizza-topping',
  typed,
  sample,
  times: players,
  players,
  last_seen: '2026-12-08T00:00:00Z',
});

describe('applyAdditions', () => {
  it('adds a new answer and an alias so the matcher accepts them', () => {
    const q = pizza();
    const adds: AnswerAddition[] = [
      { q: q.id, typed: 'pineapple chunks', kind: 'valid', id: 'pineapple', label: 'Pineapple', planet: 'mars' },
      { q: q.id, typed: 'jalepeno peppers', kind: 'alias', id: 'jalapeno' },
    ];
    expect(applyAdditions([q], adds)).toBe(2);
    const m = createMatcher(q);
    expect(m.match('Pineapple').answerId).toBe('pineapple');
    expect(m.match('pineapple chunks').answerId).toBe('pineapple');
    expect(m.match('Jalepeno Peppers!').answerId).toBe('jalapeno');
    expect(q.validAnswers.at(-1)).toMatchObject({ id: 'pineapple', canonical: 'Pineapple', planet: 'mars', aliases: ['pineapple chunks'] });
  });

  it('is idempotent and skips what the files already carry', () => {
    const q = pizza();
    const adds: AnswerAddition[] = [
      { q: q.id, typed: 'pineapple', kind: 'valid', id: 'pineapple', label: 'Pineapple', planet: 'neptune' },
      { q: q.id, typed: 'mushrooms', kind: 'alias', id: 'mushroom' },
      { q: q.id, typed: 'pepperoni', kind: 'valid', id: 'pepperoni-2', label: 'Pepperoni' },
      { q: 'gone', typed: 'x', kind: 'valid', id: 'x', label: 'X' },
      { q: q.id, typed: 'olive', kind: 'alias', id: 'no-such-answer' },
    ];
    expect(applyAdditions([q], adds)).toBe(1);
    expect(applyAdditions([q], adds)).toBe(0);
    expect(q.validAnswers).toHaveLength(4);
    expect(q.validAnswers[2]!.aliases).toEqual(['mushrooms']);
  });

  it('never designates Pluto through an addition', () => {
    const q = pizza();
    applyAdditions([q], [{ q: q.id, typed: 'ham', kind: 'valid', id: 'ham', label: 'Ham', planet: 'pluto' as never }]);
    expect(q.validAnswers.at(-1)!.planet).toBeUndefined();
  });
});

describe('answer ids', () => {
  it('match the sheet style and avoid collisions', () => {
    expect(answerSlug('Jalapeño & Ham')).toBe('jalapeno-and-ham');
    expect(freshAnswerId('Pepperoni', ['pepperoni', 'pepperoni-2'])).toBe('pepperoni-3');
    expect(freshAnswerId('!!!', [])).toBe('answer');
  });
});

describe('groupReview', () => {
  it('ranks by players, hides answers that already count and applies the player filter', () => {
    const q = pizza();
    const groups = groupReview(
      [row('pineapple', 3), row('mushrooms', 9), row('peperoni', 8), row('anchovy', 5), row('lol', 1)],
      [q],
      2,
    );
    expect(groups).toHaveLength(1);
    // "mushrooms" is an alias and "peperoni" is a forgiven typo, so both already count.
    expect(groups[0]!.items.map((i) => i.typed)).toEqual(['anchovy', 'pineapple']);
    expect(groupReview([row('lol', 1)], [q], 1)[0]!.items).toHaveLength(1);
  });

  it('suggests no "Same as" pick for an unrelated answer', () => {
    const [g2] = groupReview([row('anchovy', 2)], [pizza()]);
    expect(g2!.items[0]!.closest).toBeNull();
  });

  it('keeps prompts that left the game, without a question', () => {
    const [g] = groupReview([{ ...row('x', 2), question_id: 'old' }], [pizza()]);
    expect(g).toMatchObject({ question: null, questionId: 'old' });
  });
});

describe('liveQuestions and sheet output', () => {
  const decisions = [
    decision({ typed: 'pineapple chunks', answer_id: 'pineapple', label: 'Pineapple', planet: 'mars' }),
    decision({ typed: 'jalepeno', decision: 'alias', answer_id: 'jalapeno' }),
    decision({ typed: 'lol', decision: 'dismissed' }),
    decision({ typed: 'ham', answer_id: 'ham', label: 'Ham', synced_at: '2026-12-08T01:00:00Z' }),
  ];

  it('applies unsynced acceptances without touching the shipped bank', () => {
    const shipped = [pizza()];
    const live = liveQuestions(shipped, decisions);
    expect(shipped[0]!.validAnswers).toHaveLength(3);
    expect(live[0]!.validAnswers.map((a) => a.id)).toEqual(['pepperoni', 'jalapeno', 'mushroom', 'pineapple']);
    expect(groupReview([row('pineapple chunks', 4), row('jalepeno', 4)], live)).toHaveLength(0);
  });

  it('writes one Answers-tab row per new answer and lists aliases separately', () => {
    const live = liveQuestions([pizza()], decisions);
    expect(sheetRows(decisions, live, '2026-12-08').split('\t')).toEqual([
      'food-pizza-topping', 'Name a pizza topping.', 'Pineapple', 'pineapple chunks', 'Mars', '', '', '', 'Player answer, added 2026-12-08', 'pineapple',
    ]);
    expect(aliasNotes(decisions, live)).toEqual([{ questionId: 'food-pizza-topping', answer: 'Jalapeño', alias: 'jalepeno' }]);
  });

  it('suggests a tidy name', () => {
    expect(suggestLabel('  pineapple   CHUNKS!! ')).toBe('pineapple CHUNKS');
    expect(suggestLabel('bbq chicken')).toBe('Bbq chicken');
    expect(suggestLabel('BBQ')).toBe('Bbq');
  });
});

describe('fetchAnswerAdditions', () => {
  const ok = (body: unknown) => (async () => new Response(JSON.stringify(body), { status: 200 })) as unknown as typeof fetch;
  it('keeps well-formed rows only', async () => {
    const rows = await fetchAnswerAdditions({
      url: 'https://x',
      key: 'k',
      fetchFn: ok([{ q: 'a', typed: 'b', kind: 'alias', id: 'c' }, { q: 'a', kind: 'evil' }, null]),
    });
    expect(rows).toEqual([{ q: 'a', typed: 'b', kind: 'alias', id: 'c' }]);
  });
  it('returns [] on errors, missing migration or junk', async () => {
    const bad = (async () => new Response('nope', { status: 404 })) as unknown as typeof fetch;
    const boom = (async () => { throw new Error('offline'); }) as unknown as typeof fetch;
    expect(await fetchAnswerAdditions({ url: 'u', key: 'k', fetchFn: bad })).toEqual([]);
    expect(await fetchAnswerAdditions({ url: 'u', key: 'k', fetchFn: boom })).toEqual([]);
    expect(await fetchAnswerAdditions({ url: 'u', key: 'k', fetchFn: ok({ a: 1 }) })).toEqual([]);
  });
});
