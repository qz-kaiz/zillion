import type { AnswerId, PlayerId, QuestionId, RarityStats } from '../core/model';

export type PlayMode = 'solo' | 'daily' | 'party';

/** One answer as stored by a backend. */
export interface AnswerSubmission {
  playerId: PlayerId;
  questionId: QuestionId;
  /** The matched valid answer, or null when it matched nothing. */
  answerId: AnswerId | null;
  raw: string;
  mode: PlayMode;
}

/**
 * Where answer counts come from, and where answers go. Core logic depends
 * only on this interface, so the fake provider, Supabase, or a blend of the
 * two can be swapped without touching game logic or UI.
 */
export interface RarityProvider {
  getStats(questionId: QuestionId): Promise<RarityStats>;
  /** Store an answer. Providers without storage leave this out. */
  recordAnswer?(submission: AnswerSubmission): Promise<void>;
}
