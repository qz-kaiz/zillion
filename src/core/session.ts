// A single-player game session: glues the pure pieces (matching, scoring,
// round state) to a RarityProvider and a clock. The UI talks only to this.
// Both dependencies are injected, so tests use a fake clock and fake data,
// and Phase 2 swaps in Supabase without changing this file.

import type { PlayMode, RarityProvider } from '../services/rarity';
import { correctionFor, createMatcher, type Matcher } from './match';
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
  mode?: PlayMode;
}

export interface GameSession {
  readonly round: Round;
  currentQuestion(): Question | null;
  questionById(id: QuestionId): Question | undefined;
  timeRemainingMs(): number;
  start(): void;
  /** Judge and record the player's answer. Late submissions count as blank. */
  submit(raw: string): Promise<Answer>;
  /**
   * Try an answer. An invalid one leaves the question open so the player can
   * type again; a valid one (or a late one, as blank) closes it.
   */
  attempt(raw: string): Promise<AttemptResult>;
  /**
   * The answer's proper spelling when `raw` would be accepted only after a
   * rewrite (typo, autocorrect or alias), else null. Records nothing and
   * leaves the question open, so the UI can fix the box before submitting.
   */
  correction(raw: string): string | null;
  /** Close the current question with a blank answer (timer ran out). */
  timeout(): Promise<Answer>;
  next(): void;
  totalScore(): number;
  /** Most common valid answers for a question, for the reveal and end screens. */
  topAnswers(questionId: QuestionId, n?: number): Promise<RankedAnswer[]>;
}

export type AttemptResult =
  | { kind: 'retry'; reason: 'invalid' | 'empty' }
  | { kind: 'done'; answer: Answer };

export interface RankedAnswer {
  answerId: string;
  canonical: string;
  share: number;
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
    const { answerId, kind } = matchers.get(q.id)!.match(raw);
    // Read counts first, then store the answer without waiting on it, so a
    // player is compared against everyone else and not themselves.
    const share = answerId ? shareOf(await deps.rarity.getStats(q.id), answerId) : null;
    if (raw.trim()) {
      void deps.rarity
        .recordAnswer?.({ playerId: player.id, questionId: q.id, answerId, raw, mode: deps.mode ?? 'solo' })
        ?.catch(() => {});
    }
    if (!answerId) return { raw, matchedAnswerId: null, share: null, points: 0 };
    return {
      raw,
      matchedAnswerId: answerId,
      share,
      points: pointsFor(share),
      ...(kind === 'autocorrect' ? { autocorrected: true as const } : {}),
    };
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
    questionById: (id) => byId.get(id),
    timeRemainingMs() {
      const q = question();
      return q ? timeRemainingMs(round, q.timeLimitSec, clock()) : 0;
    },
    start() {
      round = startRound(round, clock());
    },
    submit: (raw) => close(raw),
    async attempt(raw) {
      const q = question();
      if (!q || round.status !== 'in-question') throw new Error('No question is open');
      if (isExpired(round, q.timeLimitSec, clock())) return { kind: 'done', answer: await close('') };
      if (!raw.trim()) return { kind: 'retry', reason: 'empty' };
      if (!matchers.get(q.id)!.match(raw).answerId) {
        void deps.rarity
          .recordAnswer?.({ playerId: player.id, questionId: q.id, answerId: null, raw, mode: deps.mode ?? 'solo' })
          ?.catch(() => {});
        return { kind: 'retry', reason: 'invalid' };
      }
      return { kind: 'done', answer: await close(raw) };
    },
    correction(raw) {
      const q = question();
      if (!q || round.status !== 'in-question') return null;
      const { answerId } = matchers.get(q.id)!.match(raw);
      const canonical = answerId ? q.validAnswers.find((a) => a.id === answerId)?.canonical : undefined;
      return canonical ? correctionFor(raw, canonical) : null;
    },
    timeout: () => close(''),
    next() {
      round = nextQuestion(round, clock());
    },
    totalScore: () => totalScore(round.answers),
    async topAnswers(questionId, n = 3) {
      const q = byId.get(questionId);
      if (!q) return [];
      const stats = await deps.rarity.getStats(questionId);
      return q.validAnswers
        .map((a) => ({ answerId: a.id, canonical: a.canonical, share: shareOf(stats, a.id) }))
        .filter((a) => a.share > 0)
        .sort((a, b) => b.share - a.share)
        .slice(0, n);
    },
  };
}
