// Core data model. Pure types only: no DOM, no network, no framework.
// Everything else in the app (UI, services, future multiplayer) speaks these types.

import type { DestinationId } from './scoring';

export type QuestionId = string;
export type AnswerId = string;
export type PlayerId = string;
export type RoundId = string;

/** One accepted answer to a question, with the alternative spellings/names that also count. */
export interface ValidAnswer {
  id: AnswerId;
  canonical: string;
  aliases: string[];
  /**
   * How likely a typical player is to give this answer, on any positive scale
   * (Wikipedia pageviews, word frequency, or a 1-5 hand rating mapped by
   * handRatingToPopularity). Only ratios within one question matter.
   * Leave out when unknown.
   */
  popularity?: number;
  /**
   * The planet an editor picked for this answer in the question sheet, such
   * as 'moon' or 'saturn'. Beats the popularity ranking (see core/bands.ts).
   */
  planet?: DestinationId;
}

export interface Question {
  id: QuestionId;
  prompt: string;
  /** Free-form labels. Exactly one is `genre:<GenreId>` (see core/genre.ts). */
  tags: string[];
  timeLimitSec: number;
  validAnswers: ValidAnswer[];
  /**
   * The one answer that lands on Pluto. Every other answer stops at Neptune at
   * most. When unset (or not a valid answer id), the rarest answer by
   * popularity is used (see designatedPluto in core/scoring.ts).
   */
  plutoAnswerId?: AnswerId;
  /**
   * Template prompts share a family (e.g. 'wordplay-prefix' for "starts with
   * POLY-", "MICRO-", ...). A family counts as one prompt when drawing, so it
   * appears no more often than any single prompt (see core/draw.ts).
   */
  family?: string;
  /**
   * First Daily Zillion day ('YYYY-MM-DD', Hawaii time) this prompt may appear
   * on. Set by the sheet import for new prompts so that adding prompts never
   * changes a day that has already started. Unset = always eligible.
   */
  dailyFrom?: string;
  /**
   * Turns off the autocorrect tier, so only exact spellings, aliases and small
   * typos count. For prompts with a long list of real names (e.g. current
   * football players), where autocorrect would accept almost any made-up name.
   */
  strictMatch?: true;
  /**
   * 'deep' spreads the answers toward the far planets: only answers an editor
   * picked for the Moon land there, and most of the rest go to Mars through
   * Neptune (see DEEP_PLANET_BANDS in core/bands.ts). For prompts where nearly
   * every answer is a real feat, such as naming a current high school player.
   */
  spread?: 'deep';
}

export interface QuestionBank {
  version: number;
  questions: Question[];
}

export interface Player {
  id: PlayerId;
  displayName: string;
}

/** What a player submitted for one question, and how it was judged. */
export interface Answer {
  questionId: QuestionId;
  playerId: PlayerId;
  /** Exactly what the player typed ('' if the timer ran out). */
  raw: string;
  /** The ValidAnswer it matched, or null when invalid or blank. */
  matchedAnswerId: AnswerId | null;
  /** Time from question shown to submit, in milliseconds. */
  elapsedMs: number;
  /** Fraction of players who gave the same answer (0..1), or null when invalid. */
  share: number | null;
  points: number;
  /** Set only when the answer was matched by autocorrect. */
  autocorrected?: true;
}

/** How often each valid answer to a question has been given. */
export interface RarityStats {
  questionId: QuestionId;
  counts: Record<AnswerId, number>;
  total: number;
}

export type RoundStatus = 'ready' | 'in-question' | 'between-questions' | 'finished';

export interface Round {
  id: RoundId;
  playerId: PlayerId;
  questionIds: QuestionId[];
  /** Index into questionIds of the current (or next) question. */
  currentIndex: number;
  answers: Answer[];
  status: RoundStatus;
  /** Epoch ms; set when the round starts. */
  startedAt: number | null;
  /** Epoch ms when the current question was shown. */
  questionStartedAt: number | null;
}

export const QUESTIONS_PER_ROUND = 7;
