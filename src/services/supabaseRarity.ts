import type { QuestionId, RarityStats } from '../core/model';
import type { AnswerSubmission, RarityProvider } from './rarity';

export interface SupabaseConfig {
  /** e.g. https://abcd.supabase.co */
  url: string;
  /** Publishable key (safe to ship in the browser). */
  key: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

/**
 * Talks to the two database functions in supabase/migrations/001_answers.sql
 * over plain HTTP, so no SDK is needed.
 */
export function createSupabaseRarityProvider(config: SupabaseConfig): RarityProvider {
  const { url, key, timeoutMs = 4000 } = config;
  const fetchFn = config.fetchFn ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  async function rpc<T>(fn: string, body: Record<string, unknown>): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchFn(`${url}/rest/v1/rpc/${fn}`, {
        method: 'POST',
        headers: { apikey: key, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`${fn} failed: ${res.status}`);
      const text = await res.text();
      return (text ? JSON.parse(text) : null) as T;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async getStats(questionId: QuestionId): Promise<RarityStats> {
      const data = await rpc<{ counts: Record<string, number>; total: number }>('get_stats', {
        p_question_id: questionId,
      });
      return { questionId, counts: data?.counts ?? {}, total: Number(data?.total ?? 0) };
    },
    async recordAnswer(s: AnswerSubmission): Promise<void> {
      await rpc('submit_answer', {
        p_player_id: s.playerId,
        p_question_id: s.questionId,
        p_answer_id: s.answerId,
        p_raw: s.raw,
        p_mode: s.mode,
      });
    },
  };
}
