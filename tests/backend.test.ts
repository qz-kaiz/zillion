import { describe, expect, it, vi } from 'vitest';
import type { RarityStats } from '../src/core/model';
import { createBlendedRarityProvider } from '../src/services/blendedRarity';
import type { RarityProvider } from '../src/services/rarity';
import { createSupabaseRarityProvider } from '../src/services/supabaseRarity';
import { localPlayer } from '../src/services/player';
import { destinationFor, shareOf } from '../src/core/scoring';

const stats = (counts: Record<string, number>): RarityStats => ({
  questionId: 'q',
  counts,
  total: Object.values(counts).reduce((a, b) => a + b, 0),
});
const fixed = (s: RarityStats): RarityProvider => ({ getStats: async () => s });

describe('createBlendedRarityProvider', () => {
  const prior = fixed(stats({ a: 90, b: 10 })); // a 90%, b 10%

  it('uses the prior alone when there are no real answers', async () => {
    const p = createBlendedRarityProvider(fixed(stats({})), prior, { priorWeight: 200, selfWeight: 0 });
    const s = await p.getStats('q');
    expect(shareOf(s, 'a')).toBeCloseTo(0.9);
    expect(shareOf(s, 'b')).toBeCloseTo(0.1);
  });

  it('lets real counts take over as they grow', async () => {
    const p = createBlendedRarityProvider(fixed(stats({ b: 1800, a: 200 })), prior, { priorWeight: 200, selfWeight: 0 });
    const s = await p.getStats('q');
    // (1800 + 20) / 2200 ≈ 0.83
    expect(shareOf(s, 'b')).toBeCloseTo(1820 / 2200);
  });

  it('counts the asking player in, so a never-given answer is not rarer than the evidence allows', async () => {
    const deepCut = fixed(stats({ a: 999_700, b: 300 })); // b: 0.03%, Pluto on its own
    const share = async (real: Record<string, number>) =>
      shareOf(await createBlendedRarityProvider(fixed(stats(real)), deepCut).getStats('q'), 'b');
    // No real answers yet: (0.5 + 50 × 0.0003) / 50.5 ≈ 1% (Saturn), not Pluto.
    expect(destinationFor(await share({}))!.id).toBe('saturn');
    // 30 real answers, none of them b: Uranus; 100: Neptune.
    expect(destinationFor(await share({ a: 30 }))!.id).toBe('uranus');
    expect(destinationFor(await share({ a: 100 }))!.id).toBe('neptune');
    // 1,000 real answers, none of them b: now it is one in a zillion.
    expect(destinationFor(await share({ a: 1000 }))!.id).toBe('pluto');
  });

  it('lets real counts outweigh the prior after about 50 answers', async () => {
    const p = createBlendedRarityProvider(fixed(stats({ b: 50 })), prior, { selfWeight: 0 });
    // (50 + 5) / 100: real data (b 100%) already pulls b from 10% past 50%.
    expect(shareOf(await p.getStats('q'), 'b')).toBeCloseTo(0.55);
  });

  it('falls back to the prior when the backend fails', async () => {
    const onError = vi.fn();
    const broken: RarityProvider = {
      getStats: async () => {
        throw new Error('offline');
      },
      recordAnswer: async () => {
        throw new Error('offline');
      },
    };
    const p = createBlendedRarityProvider(broken, prior, { onError });
    expect(shareOf(await p.getStats('q'), 'a')).toBeCloseTo(0.9);
    await expect(
      p.recordAnswer!({ playerId: 'x', questionId: 'q', answerId: 'a', raw: 'a', mode: 'solo' }),
    ).resolves.toBeUndefined();
    expect(onError).toHaveBeenCalledTimes(2);
  });
});

describe('createSupabaseRarityProvider', () => {
  it('calls the RPC endpoints with the publishable key in the apikey header', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchFn = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      const body = url.endsWith('get_stats') ? JSON.stringify({ counts: { kenya: 3 }, total: 3 }) : '';
      return new Response(body, { status: 200 });
    }) as unknown as typeof fetch;
    const p = createSupabaseRarityProvider({ url: 'https://x.supabase.co', key: 'sb_publishable_test', fetchFn });

    expect(await p.getStats('q001')).toEqual({ questionId: 'q001', counts: { kenya: 3 }, total: 3 });
    await p.recordAnswer!({ playerId: 'p', questionId: 'q001', answerId: null, raw: 'France', mode: 'solo' });

    expect(calls[0]!.url).toBe('https://x.supabase.co/rest/v1/rpc/get_stats');
    expect((calls[0]!.init.headers as Record<string, string>).apikey).toBe('sb_publishable_test');
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBeUndefined();
    expect(JSON.parse(calls[1]!.init.body as string)).toEqual({
      p_player_id: 'p',
      p_question_id: 'q001',
      p_answer_id: null,
      p_raw: 'France',
      p_mode: 'solo',
    });
  });

  it('throws on an HTTP error so the blend can fall back', async () => {
    const fetchFn = (async () => new Response('nope', { status: 404 })) as unknown as typeof fetch;
    const p = createSupabaseRarityProvider({ url: 'https://x', key: 'k', fetchFn });
    await expect(p.getStats('q')).rejects.toThrow(/404/);
  });
});

describe('localPlayer', () => {
  it('creates an id once and reuses it', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    const a = localPlayer(storage);
    expect(a.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(localPlayer(storage).id).toBe(a.id);
  });
});
