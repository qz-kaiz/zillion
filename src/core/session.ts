// A single-player game session: glues the pure pieces (matching, scoring,
// round state) to a RarityProvider and a clock. The UI talks only to this.
// Both dependencies are injected, so tests use a fake clock and fake data,
// and Phase 2 swaps in Supabase without changing this file.

import type { RarityProvider } from '../services/rarity';
import { createMatcher, type Matcher } from './match';
import type { Answer, Player, Question, QuestionId, Round } from './model';
import {
  createRound,
  currentQuestionId,
  isExpired,
  nextQuestion,
  recordAnswer,
  startRound,
  timeRemainingMs,
  type Judgement,
} from './round';
import { pointsFor, shareOf, totalScore } from './scoring';

export type Clock = () => number;

export interface SessionDeps {
  questions: readonly Question[];
  rarity: RarityProvider;
  clock?: Clock;
}

export interface GameSession {
  readonly round: Round;
  currentQuestion(): Question | null;
  timeRemainingMs(): number;
  start(): void;
  /** Judge and record the player's answer. Late submissions count as blank. */
  submit(raw: string): Promise<Answer>;
  /** Close the current question with a blank answer (timer ran out). */
  timeout(): Promise<Answer>;
  next(): void;
  totalScore(): number;
}

export function createGameSession(
  player: Player,
  questionIds: QuestionId[],
  deps: SessionDeps,
  roundId = `round-${Date.now()}`,
): GameSession {
  const clock = deps.clock ?? (() => Date.now());
  const byId = new Map(deps.questions.map((q) => [q.id, q]));
  const matchers = new Map<QuestionId, Matcher>();
  for (const id of questionIds) {
    const q = byId.get(id);
    if (!q) throw new Error(`Unknown question id: ${id}`);
    matchers.set(id, createMatcher(q));
  }

  let round = createRound(roundId, player.id, questionIds);
  // Guards against a double submit (e.g. Enter pressed while the timer fires).
  let pending: Promise<Answer> | null = null;

  const question = (): Question | null => {
    const id = currentQuestionId(round);
    return id ? byId.get(id)! : null;
  };

  async function judge(raw: string): Promise<Judgement> {
    const q = question()!;
    const { answerId } = matchers.get(q.id)!.match(raw);
    if (!answerId) return { raw, matchedAnswerId: null, share: null, points: 0 };
    const share = shareOf(await deps.rarity.getStats(q.id), answerId);
    return { raw, matchedAnswerId: answerId, share, points: pointsFor(share) };
  }

  function close(raw: string): Promise<Answer> {
    if (pending) return pending;
    const q = question();
    if (!q || round.status !== 'in-question') {
      return Promise.reject(new Error('No question is open'));
    }
    const submittedAt = clock();
    const late = isExpired(round, q.timeLimitSec, submittedAt);
    pending = judge(late ? '' : raw)
      .then((j) => {
        // Elapsed time is measured at submission, not after the async lookup.
        round = recordAnswer(round, j, q.timeLimitSec, submittedAt);
        return round.answers[round.answers.length - 1]!;
      })
      .finally(() => {
        pending = null;
      });
    return pending;
  }

  return {
    get round() {
      return round;
    },
    currentQuestion: question,
    timeRemainingMs() {
      const q = question();
      return q ? timeRemainingMs(round, q.timeLimitSec, clock()) : 0;
    },
    start() {
      round = startRound(round, clock());
    },
    submit: (raw) => close(raw),
    timeout: () => close(''),
    next() {
      round = nextQuestion(round, clock());
    },
    totalScore: () => totalScore(round.answers),
  };
}
