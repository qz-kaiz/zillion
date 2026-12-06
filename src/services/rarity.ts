import type { QuestionId, RarityStats } from '../core/model';

/**
 * Where answer counts come from. Core logic depends only on this interface,
 * so the fake provider (Phase 1) can be swapped for Supabase (Phase 2)
 * without touching game logic or UI.
 */
export interface RarityProvider {
  getStats(questionId: QuestionId): Promise<RarityStats>;
}
