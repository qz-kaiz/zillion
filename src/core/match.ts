import type { AnswerId, Question } from './model';
import { compactKey, editDistance, keyVariants, typoAllowance } from './normalize';

export type MatchKind = 'exact' | 'fuzzy' | 'none';

export interface MatchResult {
  answerId: AnswerId | null;
  kind: MatchKind;
}

const NO_MATCH: MatchResult = { answerId: null, kind: 'none' };

/** Precomputed lookup for one question. Build once, match many times. */
export interface Matcher {
  match(raw: string): MatchResult;
}

export function createMatcher(question: Question): Matcher {
  const exact = new Map<string, AnswerId>();
  for (const a of question.validAnswers) {
    for (const spelling of [a.canonical, ...a.aliases]) {
      const key = compactKey(spelling);
      if (key) exact.set(key, a.id);
    }
  }
  const entries = [...exact.entries()];

  return {
    match(raw: string): MatchResult {
      const key = compactKey(raw);
      if (!key) return NO_MATCH;
      const variants = keyVariants(key);

      for (const v of variants) {
        const id = exact.get(v);
        if (id) return { answerId: id, kind: 'exact' };
      }

      // Fuzzy: find the closest spelling within the typo allowance. If the
      // closest spellings belong to different answers it's ambiguous, so reject.
      let best = Infinity;
      let bestIds = new Set<AnswerId>();
      for (const v of variants) {
        for (const [spelling, id] of entries) {
          const allowed = typoAllowance(Math.min(v.length, spelling.length));
          if (allowed === 0) continue;
          const d = editDistance(v, spelling, allowed);
          if (d > allowed) continue;
          if (d < best) {
            best = d;
            bestIds = new Set([id]);
          } else if (d === best) {
            bestIds.add(id);
          }
        }
      }
      if (bestIds.size === 1) return { answerId: [...bestIds][0]!, kind: 'fuzzy' };
      return NO_MATCH;
    },
  };
}
