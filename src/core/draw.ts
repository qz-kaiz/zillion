// Fair drawing of prompts. Pure: no DOM, no network.
//
// A prompt "family" is a template with many variants, such as "Name a word
// that starts with POLY-" / "MICRO-" / "TRANS-". Each variant is a full
// question with its own answers, but the whole family counts as ONE slot
// when drawing, so a family of 12 variants shows up exactly as often as a
// single normal prompt. Only one variant of a family is used per round/game.

import type { Question, QuestionId } from './model';

export interface Slot {
  /** The family name, or the question id for a normal prompt. */
  key: string;
  members: Question[];
}

export const slotKey = (q: Pick<Question, 'id' | 'family'>): string => (q.family ? `family:${q.family}` : q.id);

/** Group questions into slots, keeping the bank's order. */
export function slotsOf(questions: readonly Question[]): Slot[] {
  const byKey = new Map<string, Slot>();
  for (const q of questions) {
    const key = slotKey(q);
    let slot = byKey.get(key);
    if (!slot) {
      slot = { key, members: [] };
      byKey.set(key, slot);
    }
    slot.members.push(q);
  }
  return [...byKey.values()];
}

/** How many distinct prompts a game could draw: families count once. */
export const slotCount = (questions: readonly Question[]): number => slotsOf(questions).length;

/** One member of a slot, preferring ones not in `used`. */
export function memberOf(slot: Slot, rand: () => number, used: ReadonlySet<QuestionId> = new Set()): Question {
  const fresh = slot.members.filter((q) => !used.has(q.id));
  const from = fresh.length ? fresh : slot.members;
  return from[Math.floor(rand() * from.length)]!;
}

/**
 * Draw one prompt: every slot is equally likely. Slots with any used member
 * are skipped while fresh ones remain, so a game uses each family once
 * before repeating it.
 */
export function drawPrompt(
  questions: readonly Question[],
  used: readonly QuestionId[],
  rand: () => number,
): Question {
  if (!questions.length) throw new Error('No prompts to draw from');
  const usedSet = new Set(used);
  const slots = slotsOf(questions);
  const fresh = slots.filter((s) => !s.members.some((q) => usedSet.has(q.id)));
  const from = fresh.length ? fresh : slots;
  const slot = from[Math.floor(rand() * from.length)]!;
  return memberOf(slot, rand, usedSet);
}
