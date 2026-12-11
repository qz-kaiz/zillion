import { describe, expect, it } from 'vitest';
import { createSupabaseLeaderboard, saveDaily, savedDaily, type DailyResult } from '../src/services/leaderboard';

const store = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

const result: DailyResult = { key: '2026-12-08', name: 'Kaiz', score: 420, plutos: 1, answers: [] };

describe('daily record on this device', () => {
  it('is kept for its own day only', () => {
    const s = store();
    expect(savedDaily('2026-12-08', s)).toBeNull();
    saveDaily(result, s);
    expect(savedDaily('2026-12-08', s)?.score).toBe(420);
    expect(savedDaily('2026-12-09', s)).toBeNull();
  });

  it('forgets a play from before the day was reset', () => {
    const s = store();
    const before = { ...result, key: '2026-12-11' };
    s.setItem('zillion.daily', JSON.stringify(before));
    expect(savedDaily('2026-12-11', s)).toBeNull();
    saveDaily(before, s);
    expect(savedDaily('2026-12-11', s)?.score).toBe(420);
  });
});

describe('supabase leaderboard', () => {
  it('calls the database functions and reads their rows', async () => {
    const calls: [string, unknown][] = [];
    const fetchFn = (async (url: string, init: RequestInit) => {
      const fn = url.split('/rpc/')[1]!;
      calls.push([fn, JSON.parse(String(init.body))]);
      const body =
        fn === 'submit_daily_score'
          ? { rank: 2, players: 5, accepted: true }
          : [{ rank: 1, name: 'Ana', score: 600, plutos: 3, me: false }, { rank: 2, name: 'Kaiz', score: 420, plutos: 1, me: true }];
      return new Response(JSON.stringify(body), { status: 200 });
    }) as unknown as typeof fetch;
    const lb = createSupabaseLeaderboard({ url: 'https://x', key: 'k', fetchFn });
    expect(await lb.submit('p1', result)).toEqual({ rank: 2, players: 5, accepted: true });
    const rows = await lb.today('2026-12-08', 'p1');
    expect(rows.map((r) => [r.name, r.me])).toEqual([['Ana', false], ['Kaiz', true]]);
    expect(calls[0]).toEqual(['submit_daily_score', { p_player_id: 'p1', p_play_date: '2026-12-08', p_name: 'Kaiz', p_score: 420, p_plutos: 1, p_answers: [] }]);
    expect(calls[1]![0]).toBe('daily_leaderboard');
  });

  it('fails loudly when the backend is down, so the UI can say so', async () => {
    const fetchFn = (async () => new Response('', { status: 404 })) as unknown as typeof fetch;
    const lb = createSupabaseLeaderboard({ url: 'https://x', key: 'k', fetchFn });
    await expect(lb.allTime('p1')).rejects.toThrow();
  });
});

describe('unlimited flights', () => {
  it('bank a flight through submit_unlimited_score and read back the total', async () => {
    const calls: [string, unknown][] = [];
    const fetchFn = (async (url: string, init: RequestInit) => {
      calls.push([url.split('/rpc/')[1]!, JSON.parse(String(init.body))]);
      return new Response(JSON.stringify({ accepted: true, total: 1234 }), { status: 200 });
    }) as unknown as typeof fetch;
    const lb = createSupabaseLeaderboard({ url: 'https://x', key: 'k', fetchFn });
    const out = await lb.submitUnlimited('p1', { flightId: 'f1', name: 'Kaiz', score: 310, plutos: 1 });
    expect(out).toEqual({ accepted: true, total: 1234 });
    expect(calls[0]).toEqual(['submit_unlimited_score', { p_player_id: 'p1', p_flight_id: 'f1', p_name: 'Kaiz', p_score: 310, p_plutos: 1 }]);
  });

  it('read a refused flight as not accepted', async () => {
    const fetchFn = (async () => new Response(JSON.stringify({ accepted: false, total: 900 }), { status: 200 })) as unknown as typeof fetch;
    const lb = createSupabaseLeaderboard({ url: 'https://x', key: 'k', fetchFn });
    expect(await lb.submitUnlimited('p1', { flightId: 'f1', name: 'Kaiz', score: 310, plutos: 0 })).toEqual({ accepted: false, total: 900 });
  });
});
