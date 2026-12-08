import type { AnswerAddition } from '../core/additions';

/**
 * Reads the answers the owner accepted on the dashboard that the question
 * files don't carry yet (get_answer_additions in 004_answer_review.sql).
 * Never throws: on any failure, or before the migration is run, it returns [].
 */
export async function fetchAnswerAdditions(
  config: { url: string; key: string; timeoutMs?: number; fetchFn?: typeof fetch },
): Promise<AnswerAddition[]> {
  const fetchFn = config.fetchFn ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs ?? 2500);
  try {
    const res = await fetchFn(`${config.url}/rest/v1/rpc/get_answer_additions`, {
      method: 'POST',
      headers: { apikey: config.key, 'Content-Type': 'application/json' },
      body: '{}',
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data: unknown = await res.json();
    if (!Array.isArray(data)) return [];
    return data.filter(
      (a): a is AnswerAddition =>
        !!a && typeof a === 'object' && typeof a.q === 'string' && typeof a.typed === 'string' &&
        typeof a.id === 'string' && (a.kind === 'valid' || a.kind === 'alias'),
    );
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}
