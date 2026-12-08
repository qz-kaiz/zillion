// Answers the owner accepted on the dashboard that the question files don't
// carry yet (see supabase/migrations/004_answer_review.sql). Pure: no network.

import type { AnswerId, Question, QuestionId, ValidAnswer } from './model';
import { compactKey, normalize } from './normalize';
import type { DestinationId } from './scoring';

export interface AnswerAddition {
  /** Question id. */
  q: QuestionId;
  /** The typed text, as grouped by the database (lowercase, no punctuation). */
  typed: string;
  /** 'valid': a new answer. 'alias': another spelling of answer `id`. */
  kind: 'valid' | 'alias';
  id: AnswerId;
  /** Display name of a new answer. */
  label?: string | null;
  planet?: DestinationId | null;
}

/** An answer id in the sheet's style: "Jalapeño & Ham" -> "jalapeno-and-ham". */
export function answerSlug(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** A new answer id for `label` that no answer in `taken` already uses. */
export function freshAnswerId(label: string, taken: Iterable<AnswerId>): AnswerId {
  const used = new Set(taken);
  const base = answerSlug(label) || 'answer';
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
  return id;
}

function spells(a: ValidAnswer, text: string): boolean {
  const k = compactKey(text);
  return !!k && [a.canonical, ...a.aliases].some((s) => compactKey(s) === k);
}

/**
 * Adds accepted answers to the questions, in place, and returns how many were
 * applied. Safe to run twice, and skips anything the files already have, so a
 * sheet sync that lands before the addition is marked synced changes nothing.
 */
export function applyAdditions(questions: readonly Question[], additions: readonly AnswerAddition[]): number {
  const byId = new Map(questions.map((q) => [q.id, q]));
  let applied = 0;
  for (const add of additions) {
    const q = byId.get(add.q);
    const typed = normalize(add.typed ?? '');
    if (!q || !typed || !add.id) continue;
    if (add.kind === 'alias') {
      const target = q.validAnswers.find((a) => a.id === add.id);
      if (!target || spells(target, typed)) continue;
      target.aliases.push(typed);
      applied++;
    } else if (add.kind === 'valid') {
      const label = (add.label ?? '').trim() || typed;
      if (q.validAnswers.some((a) => a.id === add.id || spells(a, label) || spells(a, typed))) continue;
      q.validAnswers.push({
        id: add.id,
        canonical: label,
        aliases: compactKey(label) === compactKey(typed) ? [] : [typed],
        ...(add.planet && add.planet !== ('pluto' as DestinationId) ? { planet: add.planet } : {}),
      });
      applied++;
    }
  }
  return applied;
}
