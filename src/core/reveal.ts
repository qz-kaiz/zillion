// "Yesterday's rarest answers": for each prompt of a past Daily, the valid
// answer the fewest players gave. Pure: takes counts, returns rows.

import type { AnswerId, Question, QuestionId } from './model';

export type AnswerCounts = Record<QuestionId, Record<AnswerId, number>>;

export interface RarestRow {
  questionId: QuestionId;
  prompt: string;
  answerId: AnswerId;
  canonical: string;
  /** Players who gave this answer. */
  count: number;
  /** Players who gave any valid answer to this prompt. */
  answered: number;
}

/**
 * The rarest answer per prompt, in the order given. A tie goes to the answer
 * the bank rates least popular, then to the first listed. Prompts nobody
 * answered are left out, and so are prompts in `skip` (today's set: no spoilers).
 */
export function rarestAnswers(
  questions: readonly Question[],
  ids: readonly QuestionId[],
  counts: AnswerCounts,
  skip: readonly QuestionId[] = [],
): RarestRow[] {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const rows: RarestRow[] = [];
  for (const id of ids) {
    const q = byId.get(id);
    const c = counts[id];
    if (!q || !c || skip.includes(id)) continue;
    let best: { a: Question['validAnswers'][number]; n: number } | null = null;
    let answered = 0;
    for (const a of q.validAnswers) {
      const n = Math.floor(Number(c[a.id]) || 0);
      if (n <= 0) continue;
      answered += n;
      const rarer =
        !best ||
        n < best.n ||
        (n === best.n && (a.popularity ?? Infinity) < (best.a.popularity ?? Infinity));
      if (rarer) best = { a, n };
    }
    if (best) rows.push({ questionId: id, prompt: q.prompt, answerId: best.a.id, canonical: best.a.canonical, count: best.n, answered });
  }
  return rows;
}
