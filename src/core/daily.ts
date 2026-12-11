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
 * Days whose Daily was reopened for everyone, by day key: the reset number.
 * A result this device saved before the reset no longer counts as played,
 * so Blast off starts the Daily again. The server side of a reset is a
 * one-off script in supabase/oneoff/ that moves that day's scores aside.
 */
export const DAILY_RESETS: Readonly<Record<string, number>> = {
  // Kaiz reopened Dec 11 so friends who missed the soccer prompt can play it.
  '2026-12-11': 1,
};

/** The reset number in force for a day (0 = never reset). */
export function dailyRound(key: string, resets: Readonly<Record<string, number>> = DAILY_RESETS): number {
  return resets[key] ?? 0;
}

/**
 * Prompts chosen by hand for a day's Daily, by day key: one id or a list.
 * They are played first, in the order listed, and the rest are drawn as
 * usual from the remaining pool. A pin whose prompt is missing or not yet
 * eligible is ignored.
 */
export const DAILY_PINS: Readonly<Record<string, QuestionId | readonly QuestionId[]>> = {
  '2026-12-09': 'local-highschool-football-player-hawaii',
  // Kaiz asked for the first two in the Dec 10 Daily; famous island was already in
  // that morning's Daily; the other four show off the Dec 10 prompt batch.
  '2026-12-10': [
    'local-kendama-trick',
    'local-building-on-campus',
    'food-starbucks-drink',
    'entertainment-roblox-game',
    'world-roman-god-or-goddess',
    'landmarks-famous-island',
    'science-math-snake',
  ],
  // Kaiz asked for the HS soccer prompt to open the Dec 11 Daily.
  '2026-12-11': 'local-highschool-soccer-player-hawaii',
};

/** The pinned ids for a day, as a list. */
export function pinsFor(
  pins: Readonly<Record<string, QuestionId | readonly QuestionId[]>>,
  key: string,
): QuestionId[] {
  const p = pins[key];
  return p === undefined ? [] : typeof p === 'string' ? [p] : [...p];
}

/** The 7 prompts for a day. */
export function dailyQuestions(
  questions: readonly Question[],
  key: string,
  pins: Readonly<Record<string, QuestionId | readonly QuestionId[]>> = DAILY_PINS,
): QuestionId[] {
  // Sorted by id so the bank's file order can't change the pick.
  const pool = dailyPool(questions, key).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const pinned: Question[] = [];
  for (const id of pinsFor(pins, key)) {
    const q = pool.find((x) => x.id === id);
    if (q && !pinned.includes(q) && pinned.length < QUESTIONS_PER_DAY) pinned.push(q);
  }
  if (pinned.length === 0) return pickQuestions(pool, `daily:${key}`);
  const left = QUESTIONS_PER_DAY - pinned.length;
  if (left === 0) return pinned.map((q) => q.id);
  // Pins fill their genres' slots, so the rest come from the other genres
  // (as on any other day), unless that leaves too few prompts to draw from.
  const pinnedGenres = new Set(pinned.map(genreOf));
  const others = pool.filter((q) => !pinned.includes(q));
  const otherGenres = others.filter((q) => !pinnedGenres.has(genreOf(q)));
  const from = otherGenres.length >= left * 2 ? otherGenres : others;
  const rest = pickQuestions(from, `daily:${key}`, left);
  return [...pinned.map((q) => q.id), ...rest];
}
