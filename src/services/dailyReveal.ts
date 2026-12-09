// Answer counts for a past Daily, for the home screen's "Yesterday's rarest".
// Asks daily_answer_counts (supabase/migrations/005_daily_reveal.sql) for the
// counts from that day only. If that function isn't in the database yet, it
// falls back to all-time counts from get_stats, and says so.

import type { QuestionId } from '../core/model';
import type { AnswerCounts } from '../core/reveal';
import type { RarityProvider } from './rarity';

export interface DayCounts {
  /** 'day': only that day's Daily players. 'all': every play ever (fallback). */
  source: 'day' | 'all';
  counts: AnswerCounts;
  /** Players who finished that day's Daily (source 'day' only). */
  players?: number;
}

export interface RevealConfig {
  url: string;
  key: string;
  /** For the fallback. */
  stats: Pick<RarityProvider, 'getStats'>;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

export function createDailyReveal(config: RevealConfig) {
  const { url, key, stats, timeoutMs = 5000 } = config;
  const fetchFn = config.fetchFn ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const cache = new Map<string, Promise<DayCounts>>();

  async function fromDay(day: string, ids: readonly QuestionId[]): Promise<DayCounts | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchFn(`${url}/rest/v1/rpc/daily_answer_counts`, {
        method: 'POST',
        headers: { apikey: key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_play_date: day, p_question_ids: ids }),
        signal: controller.signal,
      });
      // 404: the migration hasn't been run yet. Anything else is a real failure.
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`daily_answer_counts failed: ${res.status}`);
      const data = (await res.json()) as { players?: number; questions?: AnswerCounts } | null;
      return { source: 'day', counts: data?.questions ?? {}, players: Number(data?.players) || 0 };
    } finally {
      clearTimeout(timer);
    }
  }

  async function fromAllTime(ids: readonly QuestionId[]): Promise<DayCounts> {
    const all = await Promise.all(ids.map((id) => stats.getStats(id)));
    const counts: AnswerCounts = {};
    for (const s of all) counts[s.questionId] = s.counts;
    return { source: 'all', counts };
  }

  return {
    /** Counts for a past day's prompts. Cached per day for this visit. */
    counts(day: string, ids: readonly QuestionId[]): Promise<DayCounts> {
      let p = cache.get(day);
      if (!p) {
        p = fromDay(day, ids).then((d) => d ?? fromAllTime(ids));
        p.catch(() => cache.delete(day));
        cache.set(day, p);
      }
      return p;
    },
  };
}

export type DailyReveal = ReturnType<typeof createDailyReveal>;
