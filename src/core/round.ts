// Round state machine. Pure: every function takes the current Round and the
// current time and returns a new Round. No timers, no DOM, no network, so
// the same rules can later run on a server or be driven by a shared clock.

import { genreOf, safeQuestions, SAFE_GENRES } from './genre';
import type { Answer, AnswerId, PlayerId, Question, QuestionId, Round, RoundId } from './model';
import { QUESTIONS_PER_ROUND } from './model';
import { memberOf, slotsOf, type Slot } from './draw';
import { seededRandom, shuffled } from './random';

export class RoundError extends Error {}

/**
 * Picks `count` distinct questions, deterministically for a given seed: one
 * from each genre first (so a 7-question round covers all 7 genres), then any
 * others to make up the count, in shuffled order. At most one variant of a
 * template family (see core/draw.ts) per round.
 */
export function pickQuestions(
  questions: readonly Question[],
  seed: string | number,
  count = QUESTIONS_PER_ROUND,
): QuestionId[] {
  // Solo and Daily rounds never include adult prompts.
  const slots = slotsOf(safeQuestions(questions));
  if (slots.length < count) {
    throw new RoundError(`Need ${count} questions, bank has ${slots.length}`);
  }
  const rand = seededRandom(seed);
  // A template family is one slot, so it is no likelier than a single prompt.
  const pool = shuffled(slots, rand);
  const picked: Slot[] = [];
  for (const genre of shuffled(SAFE_GENRES, rand)) {
    if (picked.length >= count) break;
    const s = pool.find((x) => genreOf(x.members[0]!) === genre.id);
    if (s) picked.push(s);
  }
  for (const s of pool) {
    if (picked.length >= count) break;
    if (!picked.includes(s)) picked.push(s);
  }
  return shuffled(picked, rand).map((s) => memberOf(s, rand).id);
}

export function createRound(id: RoundId, playerId: PlayerId, questionIds: QuestionId[]): Round {
  if (questionIds.length === 0) throw new RoundError('A round needs at least one question');
  return {
    id,
    playerId,
    questionIds: [...questionIds],
    currentIndex: 0,
    answers: [],
    status: 'ready',
    startedAt: null,
    questionStartedAt: null,
  };
}

export function startRound(round: Round, now: number): Round {
  assertStatus(round, 'ready');
  return { ...round, status: 'in-question', startedAt: now, questionStartedAt: now };
}

export function currentQuestionId(round: Round): QuestionId | null {
  if (round.status === 'finished') return null;
  return round.questionIds[round.currentIndex] ?? null;
}

/** Milliseconds left on the current question (0 when expired or not answering). */
export function timeRemainingMs(round: Round, timeLimitSec: number, now: number): number {
  if (round.status !== 'in-question' || round.questionStartedAt === null) return 0;
  return Math.max(0, timeLimitSec * 1000 - (now - round.questionStartedAt));
}

export function isExpired(round: Round, timeLimitSec: number, now: number): boolean {
  return round.status === 'in-question' && timeRemainingMs(round, timeLimitSec, now) === 0;
}

/** The judged result of one submission, worked out by the caller (see session.ts). */
export interface Judgement {
  raw: string;
  matchedAnswerId: AnswerId | null;
  share: number | null;
  points: number;
  /** Set only when the answer was matched by autocorrect. */
  autocorrected?: true;
}

/** Records the answer for the current question and closes it. */
export function recordAnswer(
  round: Round,
  judgement: Judgement,
  timeLimitSec: number,
  now: number,
): Round {
  assertStatus(round, 'in-question');
  const questionId = currentQuestionId(round)!;
  const elapsedMs = Math.min(now - round.questionStartedAt!, timeLimitSec * 1000);
  const answer: Answer = { questionId, playerId: round.playerId, elapsedMs, ...judgement };
  const isLast = round.currentIndex === round.questionIds.length - 1;
  return {
    ...round,
    answers: [...round.answers, answer],
    status: isLast ? 'finished' : 'between-questions',
    questionStartedAt: null,
  };
}

export function nextQuestion(round: Round, now: number): Round {
  assertStatus(round, 'between-questions');
  return {
    ...round,
    currentIndex: round.currentIndex + 1,
    status: 'in-question',
    questionStartedAt: now,
  };
}

function assertStatus(round: Round, expected: Round['status']): void {
  if (round.status !== expected) {
    throw new RoundError(`Expected round to be "${expected}" but it is "${round.status}"`);
  }
}
