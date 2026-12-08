// Daily Zillion: one fixed set of 7 prompts per day, the same for everyone.
// Pure: no DOM, no storage, no network. Every phone works out the same set
// from the date alone, so no server is needed to agree on it.

import type { Question, QuestionId } from './model';
import { QUESTIONS_PER_ROUND } from './model';
import { genreOf } from './genre';
import { pickQuestions } from './round';

const QUESTIONS_PER_DAY = QUESTIONS_PER_ROUND;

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

/**
 * A prompt chosen by hand to open a day's Daily, by day key. It is played
 * first and the other 6 are drawn as usual from the rest of the pool. A pin
 * whose prompt is missing or not yet eligible is ignored.
 */
export const DAILY_PINS: Readonly<Record<string, QuestionId>> = {
  '2026-12-09': 'local-highschool-football-player-hawaii',
};

/** The 7 prompts for a day. */
export function dailyQuestions(
  questions: readonly Question[],
  key: string,
  pins: Readonly<Record<string, QuestionId>> = DAILY_PINS,
): QuestionId[] {
  // Sorted by id so the bank's file order can't change the pick.
  const pool = dailyPool(questions, key).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const pinned = pool.find((q) => q.id === pins[key]);
  if (!pinned) return pickQuestions(pool, `daily:${key}`);
  // The pin fills its genre's slot, so the other 6 come from the other genres
  // (as on any other day), unless that leaves too few prompts to draw from.
  const others = pool.filter((q) => q !== pinned);
  const otherGenres = others.filter((q) => genreOf(q) !== genreOf(pinned));
  const from = otherGenres.length >= QUESTIONS_PER_DAY * 2 ? otherGenres : others;
  const rest = pickQuestions(from, `daily:${key}`, QUESTIONS_PER_DAY - 1);
  return [pinned.id, ...rest];
}
