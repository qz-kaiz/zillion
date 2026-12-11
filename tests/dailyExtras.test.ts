import { describe, expect, it } from 'vitest';
import { cleanDays, streakOn, withDay } from '../src/core/streak';
import { emojiRow, shareText } from '../src/core/share';
import { zillionAnswers } from '../src/core/reveal';
import { createDailyReveal } from '../src/services/dailyReveal';
import { currentStreak, recordPlayedDay } from '../src/services/streak';
import type { Question } from '../src/core/model';

const store = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('streak', () => {
  it('counts days in a row ending today', () => {
    expect(streakOn(['2026-12-07', '2026-12-08', '2026-12-09'], '2026-12-09')).toEqual({ current: 3, best: 3, playedToday: true, atRisk: false });
  });
  it('stays alive until today is over, and says it is at risk', () => {
    expect(streakOn(['2026-12-07', '2026-12-08'], '2026-12-09')).toEqual({ current: 2, best: 2, playedToday: false, atRisk: true });
  });
  it('resets after a missed day but remembers the best run', () => {
    const s = streakOn(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-08'], '2026-12-10');
    expect(s.current).toBe(0);
    expect(s.best).toBe(4);
    expect(s.atRisk).toBe(false);
  });
  it('crosses month and year ends', () => {
    expect(streakOn(['2026-12-31', '2027-01-01'], '2027-01-01').current).toBe(2);
  });
  it('cleans and caps the stored list', () => {
    expect(cleanDays(['2026-12-09', 'junk', 4, '2026-12-08', '2026-12-09'])).toEqual(['2026-12-08', '2026-12-09']);
    expect(withDay(['2026-12-01', '2026-12-02'], '2026-12-03', 2)).toEqual(['2026-12-02', '2026-12-03']);
  });
  it('is kept on the device', () => {
    const s = store();
    recordPlayedDay('2026-12-08', s);
    recordPlayedDay('2026-12-09', s);
    recordPlayedDay('2026-12-09', s);
    expect(currentStreak('2026-12-09', s).current).toBe(2);
  });
});

describe('share text', () => {
  it('shows planets, score, rank and streak, never answers', () => {
    const text = shareText({
      key: '2026-12-09',
      score: 365,
      planets: ['moon', 'saturn', '', 'neptune', 'pluto', 'mars', 'venus'],
      streak: 4,
      rank: { rank: 3, players: 18 },
    });
    expect(text).toBe(
      ['ZILLION Daily · Dec 9', '🌕🪐⬛🔵🌟🔴🟡', '365/700 · 1 Pluto · #3 of 18', '🔥 4-day streak', 'https://qz-kaiz.github.io/zillion/'].join('\n'),
    );
  });
  it('leaves out a one-day streak and a rank with no one else', () => {
    const text = shareText({ key: '2026-12-09', score: 10, planets: ['moon'], streak: 1, rank: { rank: 1, players: 1 } });
    expect(text).not.toContain('streak');
    expect(text).not.toContain('#1');
  });
  it('treats unknown planets as a miss', () => {
    expect(emojiRow(['', 'nope', 'pluto'])).toBe('⬛⬛🌟');
  });
});

const q = (id: string, answers: [string, number?][]): Question => ({
  id,
  prompt: `Prompt ${id}`,
  tags: [],
  timeLimitSec: 25,
  validAnswers: answers.map(([a, popularity]) => ({ id: a, canonical: a.toUpperCase(), aliases: [], popularity })),
});

describe('yesterday’s one in a zillions', () => {
  const qs = [q('a', [['x', 9], ['y', 5], ['z', 1]]), { ...q('b', [['m', 3], ['n', 2]]), plutoAnswerId: 'm' }, q('c', [['p', 4]])];
  it('lists each prompt’s Pluto answer, in order, with how often it was found', () => {
    const rows = zillionAnswers(qs, ['b', 'a', 'c'], { a: { x: 5, y: 1, z: 2 }, b: { m: 2, n: 3 } });
    expect(rows.map((r) => [r.questionId, r.answerId, r.canonical, r.found, r.answered])).toEqual([
      ['b', 'm', 'M', 2, 5],
      ['a', 'z', 'Z', 2, 8],
      ['c', 'p', 'P', 0, 0],
    ]);
  });
  it('still lists the Pluto answers with no counts at all', () => {
    expect(zillionAnswers(qs, ['a'], {}).map((r) => [r.answerId, r.found])).toEqual([['z', 0]]);
  });
  it('skips prompts that are in today’s set', () => {
    expect(zillionAnswers(qs, ['a', 'b'], {}, ['a']).map((r) => r.questionId)).toEqual(['b']);
  });
});

describe('daily reveal service', () => {
  const stats = { getStats: async (id: string) => ({ questionId: id, counts: { x: 7 }, total: 7 }) };
  it('asks for one day’s counts', async () => {
    let body: unknown;
    const fetchFn = (async (_url: string, init: RequestInit) => {
      body = JSON.parse(String(init.body));
      return new Response(JSON.stringify({ players: 4, questions: { a: { x: 1 } } }), { status: 200 });
    }) as typeof fetch;
    const r = createDailyReveal({ url: 'https://x', key: 'k', stats, fetchFn });
    expect(await r.counts('2026-12-08', ['a'])).toEqual({ source: 'day', counts: { a: { x: 1 } }, players: 4 });
    expect(body).toEqual({ p_play_date: '2026-12-08', p_question_ids: ['a'] });
  });
  it('falls back to all-time counts before the migration is run', async () => {
    const fetchFn = (async () => new Response('{}', { status: 404 })) as typeof fetch;
    const r = createDailyReveal({ url: 'https://x', key: 'k', stats, fetchFn });
    expect(await r.counts('2026-12-08', ['a'])).toEqual({ source: 'all', counts: { a: { x: 7 } } });
  });
});
