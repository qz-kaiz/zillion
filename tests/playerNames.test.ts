import { describe, expect, it } from 'vitest';
import { normalizePlayers } from '../src/admin/summary';
import { createNameReporter, supabaseNameSender } from '../src/services/analytics/names';

const ids = { visitorId: '11111111-1111-4111-8111-111111111111', sessionId: '22222222-2222-4222-8222-222222222222' };

describe('createNameReporter', () => {
  it('sends a name once per session with the tracker ids', async () => {
    const sent: string[][] = [];
    const report = createNameReporter(ids, async (...a) => void sent.push(a));
    report('Kaiz');
    report('Kaiz');
    report('Mako');
    await Promise.resolve();
    expect(sent).toEqual([
      [ids.visitorId, ids.sessionId, 'Kaiz'],
      [ids.visitorId, ids.sessionId, 'Mako'],
    ]);
  });

  it('sends nothing for untracked visitors or blank names', () => {
    const sent: unknown[] = [];
    createNameReporter({ visitorId: '', sessionId: '' }, async (...a) => void sent.push(a))('Kaiz');
    const report = createNameReporter(ids, async (...a) => void sent.push(a));
    report(null);
    report('');
    expect(sent).toEqual([]);
  });

  it('retries a name whose send failed, and never throws', async () => {
    let calls = 0;
    const report = createNameReporter(ids, async () => {
      calls++;
      if (calls === 1) throw new Error('offline');
    });
    report('Kaiz');
    await new Promise((r) => setTimeout(r, 0));
    report('Kaiz');
    expect(calls).toBe(2);
  });
});

describe('supabaseNameSender', () => {
  it('posts to track_name', async () => {
    let url = '';
    let body = '';
    const send = supabaseNameSender('https://x.supabase.co', 'key', (async (u: string, init: RequestInit) => {
      url = u;
      body = String(init.body);
      return new Response(null, { status: 204 });
    }) as typeof fetch);
    await send(ids.visitorId, ids.sessionId, 'Kaiz');
    expect(url).toBe('https://x.supabase.co/rest/v1/rpc/track_name');
    expect(JSON.parse(body)).toEqual({ p_visitor_id: ids.visitorId, p_session_id: ids.sessionId, p_name: 'Kaiz' });
  });
});

describe('normalizePlayers', () => {
  it('puts players online now first, then the most recent, and fills gaps', () => {
    const rows = normalizePlayers([
      { name: 'Old', last_seen: '2026-12-01T00:00:00Z', first_seen: '2026-12-01T00:00:00Z' },
      { name: 'Live', active: true, mode_now: 'party', last_seen: '2026-12-09T00:00:00Z', rounds_started: '3' },
      { name: 'Recent', last_seen: '2026-12-09T12:00:00Z', other_names: ['Recent', 'R'] },
      { name: '' },
      null,
    ]);
    expect(rows.map((r) => r.name)).toEqual(['Live', 'Recent', 'Old']);
    expect(rows[0]).toMatchObject({ mode_now: 'party', rounds_started: 3, visits: 1 });
    expect(rows[1]!.other_names).toEqual(['R']);
  });

  it('reads anything that is not a list as no players', () => {
    expect(normalizePlayers(null)).toEqual([]);
    expect(normalizePlayers({})).toEqual([]);
  });
});
