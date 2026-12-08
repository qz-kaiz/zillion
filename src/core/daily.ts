// Daily Zillion: one fixed set of 7 prompts per day, the same for everyone.
// Pure: no DOM, no storage, no network. Every phone works out the same set
// from the date alone, so no server is needed to agree on it.

import type { Question, QuestionId } from './model';
import { pickQuestions } from './round';

/**
 * The day turns over at midnight Hawaii time (UTC-10, no daylight saving),
 * since the players are in Hawaii.
 */
export const DAILY_UTC_OFFSET_HOURS = -10;
const OFFSET_MS = DAILY_UTC_OFFSET_HOURS * 3_600_000;
const DAY_MS = 86_400_000;

/** Today's daily key, 'YYYY-MM-DD' in Hawaii time. */
export function dailyKey(now: number): string {
  return new Date(now + OFFSET_MS).toISOString().slice(0, 10);
}

/** The key `days` days after `key`. */
export function shiftKey(key: string, days: number): string {
  return new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Milliseconds until the next daily set. */
export function msUntilNextDaily(now: number): number {
  const local = now + OFFSET_MS;
  return DAY_MS - (((local % DAY_MS) + DAY_MS) % DAY_MS);
}

/** "5h 12m" / "12m" / "<1m" */
export function countdownText(ms: number): string {
  const mins = Math.floor(ms / 60_000);
  if (mins < 1) return '<1m';
  const h = Math.floor(mins / 60);
  return h ? `${h}h ${mins % 60}m` : `${mins}m`;
}

/**
 * Questions that may appear on a given day. A question added later carries
 * `dailyFrom` (set by the sheet import), so adding prompts never reshuffles
 * a day that has already started.
 */
export function dailyPool(questions: readonly Question[], key: string): Question[] {
  return questions.filter((q) => !q.dailyFrom || q.dailyFrom <= key);
}

/** The 7 prompts for a day. */
export function dailyQuestions(questions: readonly Question[], key: string): QuestionId[] {
  // Sorted by id so the bank's file order can't change the pick.
  const pool = dailyPool(questions, key).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return pickQuestions(pool, `daily:${key}`);
}
