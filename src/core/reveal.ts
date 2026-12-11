// "Yesterday's one in a zillions": for each prompt of a past Daily, the one
// answer that lands on Pluto, and how many players found it. Pure: takes
// counts, returns rows.

import type { AnswerId, Question, QuestionId } from './model';
import { designatedPluto } from './scoring';

export type AnswerCounts = Record<QuestionId, Record<AnswerId, number>>;

export interface ZillionRow {
  questionId: QuestionId;
  prompt: string;
  /** The prompt's Pluto answer (see designatedPluto). */
  answerId: AnswerId;
  canonical: string;
  /** Players who gave the Pluto answer. */
  found: number;
  /** Players who gave any valid answer to this prompt. */
  answered: number;
}

const n = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));

/**
 * The Pluto answer per prompt, in the order given, with how often it was
 * found. Every prompt with a Pluto answer is listed, even if nobody played it,
 * except prompts in `skip` (today's set: no spoilers).
 */
export function zillionAnswers(
  questions: readonly Question[],
  ids: readonly QuestionId[],
  counts: AnswerCounts,
  skip: readonly QuestionId[] = [],
): ZillionRow[] {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const rows: ZillionRow[] = [];
  for (const id of ids) {
    const q = byId.get(id);
    if (!q || skip.includes(id)) continue;
    const plutoId = designatedPluto(q);
    const pluto = q.validAnswers.find((a) => a.id === plutoId);
    if (!pluto) continue;
    const c = counts[id] ?? {};
    const answered = q.validAnswers.reduce((sum, a) => sum + n(c[a.id]), 0);
    rows.push({ questionId: id, prompt: q.prompt, answerId: pluto.id, canonical: pluto.canonical, found: n(c[pluto.id]), answered });
  }
  return rows;
}
