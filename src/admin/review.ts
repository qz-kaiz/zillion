// Answers that didn't count: the data side of the dashboard's review panel.
// Pure functions plus the backend interface; the DOM lives in reviewPanel.ts.

import { applyAdditions, freshAnswerId, type AnswerAddition } from '../core/additions';
import { createMatcher } from '../core/match';
import type { Question, ValidAnswer } from '../core/model';
import { compactKey, editDistance } from '../core/normalize';
import { DESTINATIONS, type DestinationId } from '../core/scoring';

/** One group of unmatched answers, as review_unmatched returns it. */
export interface Unmatched {
  question_id: string;
  /** Grouping key (lowercase, no punctuation). */
  typed: string;
  /** The most common way players actually wrote it. */
  sample: string;
  times: number;
  players: number;
  last_seen: string;
}

export type DecisionKind = 'valid' | 'alias' | 'dismissed';

export interface Decision {
  question_id: string;
  typed: string;
  decision: DecisionKind;
  answer_id: string | null;
  label: string | null;
  planet: DestinationId | null;
  backfilled: number;
  decided_at: string;
  synced_at: string | null;
}

export interface DecideInput {
  question_id: string;
  typed: string;
  decision: DecisionKind;
  answer_id?: string;
  label?: string;
  planet?: DestinationId;
}

export interface ReviewBackend {
  unmatched(days: number): Promise<Unmatched[]>;
  decisions(): Promise<Decision[]>;
  decide(input: DecideInput): Promise<Decision>;
  undo(questionId: string, typed: string): Promise<void>;
  /** null marks every accepted answer that isn't synced yet. */
  markSynced(keys: { question_id: string; typed: string }[] | null): Promise<number>;
}

/** Planets an editor can pick for a new answer (Pluto is one designated answer per prompt). */
export const PICKABLE_PLANETS = DESTINATIONS.filter((d) => d.id !== 'pluto');

export const planetName = (id: DestinationId | null | undefined) =>
  DESTINATIONS.find((d) => d.id === id)?.name ?? '';

/** Accepted answers the sheet doesn't carry yet, in the shape the game reads. */
export function pendingAdditions(decisions: readonly Decision[]): AnswerAddition[] {
  return decisions
    .filter((d) => d.decision !== 'dismissed' && !d.synced_at && d.answer_id)
    .map((d) => ({ q: d.question_id, typed: d.typed, kind: d.decision as 'valid' | 'alias', id: d.answer_id!, label: d.label, planet: d.planet }));
}

/**
 * The question bank as players see it right now: the shipped files plus
 * accepted answers not yet synced. Deep-copied, so the input is untouched.
 */
export function liveQuestions(questions: readonly Question[], decisions: readonly Decision[]): Question[] {
  const copy = questions.map((q) => ({ ...q, validAnswers: q.validAnswers.map((a) => ({ ...a, aliases: [...a.aliases] })) }));
  applyAdditions(copy, pendingAdditions(decisions));
  return copy;
}

export interface ReviewItem extends Unmatched {
  /** Closest existing answer, as a starting pick for "Same as". */
  closest: ValidAnswer | null;
}

export interface ReviewGroup {
  question: Question | null;
  questionId: string;
  items: ReviewItem[];
  times: number;
  players: number;
}

function closestAnswer(q: Question, typed: string): ValidAnswer | null {
  const k = compactKey(typed);
  let best: ValidAnswer | null = null;
  let bestD = Infinity;
  for (const a of q.validAnswers) {
    for (const s of [a.canonical, ...a.aliases]) {
      const d = editDistance(k, compactKey(s), bestD);
      if (d < bestD) {
        bestD = d;
        best = a;
      }
    }
  }
  // Only suggest when it's plausibly the same thing.
  return best && bestD <= Math.max(2, Math.floor(k.length / 3)) ? best : null;
}

/**
 * Groups unmatched answers by prompt, most-given first. Leaves out answers
 * that already count (an alias or answer added since), answers given by fewer
 * than `minPlayers` players, and prompts that are no longer in the game.
 */
export function groupReview(
  unmatched: readonly Unmatched[],
  questions: readonly Question[],
  minPlayers = 1,
): ReviewGroup[] {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const matchers = new Map<string, ReturnType<typeof createMatcher>>();
  const groups = new Map<string, ReviewGroup>();
  for (const u of unmatched) {
    if (u.players < minPlayers) continue;
    const q = byId.get(u.question_id) ?? null;
    if (q) {
      let m = matchers.get(q.id);
      if (!m) matchers.set(q.id, (m = createMatcher(q)));
      if (m.match(u.sample).answerId || m.match(u.typed).answerId) continue;
    }
    let g = groups.get(u.question_id);
    if (!g) groups.set(u.question_id, (g = { question: q, questionId: u.question_id, items: [], times: 0, players: 0 }));
    g.items.push({ ...u, closest: q ? closestAnswer(q, u.typed) : null });
    g.times += u.times;
    g.players += u.players;
  }
  const out = [...groups.values()];
  for (const g of out) g.items.sort((a, b) => b.players - a.players || b.times - a.times || a.typed.localeCompare(b.typed));
  return out.sort((a, b) => (b.items[0]?.players ?? 0) - (a.items[0]?.players ?? 0) || b.players - a.players || a.questionId.localeCompare(b.questionId));
}

/** "pineapple chunks" -> "Pineapple chunks": a starting name for a new answer. */
export function suggestLabel(sample: string): string {
  const t = sample.trim().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
  if (!t) return '';
  return t === t.toLowerCase() || t === t.toUpperCase() ? t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() : t;
}

/** An id for a new answer that no answer to this prompt (shipped or pending) uses. */
export function newAnswerId(q: Question, label: string): string {
  return freshAnswerId(label, q.validAnswers.map((a) => a.id));
}

const tsvCell = (s: string) => s.replace(/[\t\r\n]+/g, ' ');

/**
 * Rows to paste at the bottom of the sheet's Answers tab, one per new answer,
 * in its column order: Question ID, Prompt, Answer, Aliases, Rarity,
 * Popularity (data), Est. planet, Status, Notes, Answer ID.
 */
export function sheetRows(decisions: readonly Decision[], questions: readonly Question[], today: string): string {
  const byId = new Map(questions.map((q) => [q.id, q]));
  return decisions
    .filter((d) => d.decision === 'valid' && !d.synced_at && d.answer_id && d.label)
    .map((d) => {
      const alias = compactKey(d.typed) === compactKey(d.label!) ? '' : d.typed;
      return [d.question_id, byId.get(d.question_id)?.prompt ?? '', d.label!, alias, planetName(d.planet), '', '', '', `Player answer, added ${today}`, d.answer_id!]
        .map(tsvCell)
        .join('\t');
    })
    .join('\n');
}

/** Aliases to add to existing rows of the Answers tab (the sheet can't take these as pasted rows). */
export function aliasNotes(decisions: readonly Decision[], questions: readonly Question[]): { questionId: string; answer: string; alias: string }[] {
  const byId = new Map(questions.map((q) => [q.id, q]));
  return decisions
    .filter((d) => d.decision === 'alias' && !d.synced_at && d.answer_id)
    .map((d) => ({
      questionId: d.question_id,
      answer: byId.get(d.question_id)?.validAnswers.find((a) => a.id === d.answer_id)?.canonical ?? d.answer_id!,
      alias: d.typed,
    }));
}
