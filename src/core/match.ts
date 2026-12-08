import type { AnswerId, Question } from './model';
import { compactKey, editDistance, keyVariants, normalize, typoAllowance } from './normalize';

export type MatchKind = 'exact' | 'fuzzy' | 'autocorrect' | 'none';

export interface MatchResult {
  answerId: AnswerId | null;
  kind: MatchKind;
}

const NO_MATCH: MatchResult = { answerId: null, kind: 'none' };

/**
 * The answer's proper name when the player's text should be rewritten to it
 * (a typo, an autocorrect or an alias), or null when they already typed it
 * (ignoring case, spacing and punctuation).
 */
export function correctionFor(raw: string, canonical: string): string | null {
  if (!raw.trim()) return null;
  return normalize(raw) === normalize(canonical) ? null : canonical;
}

/** Precomputed lookup for one question. Build once, match many times. */
export interface Matcher {
  /** `exclude` only affects the autocorrect tier; exact and fuzzy matches ignore it. */
  match(raw: string, opts?: { exclude?: ReadonlySet<AnswerId> }): MatchResult;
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

  // Autocorrect candidates: every compact spelling with its answer's order and popularity.
  const candidates = question.validAnswers.flatMap((a, order) =>
    [a.canonical, ...a.aliases].flatMap((spelling) => {
      const key = compactKey(spelling);
      return key ? [{ key, id: a.id, order, popularity: a.popularity ?? 0 }] : [];
    }),
  );

  return {
    match(raw: string, opts?: { exclude?: ReadonlySet<AnswerId> }): MatchResult {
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

      // Autocorrect: a generous last resort for guesses that merely resemble an
      // answer. Fewest edits wins, then higher popularity, then earlier in the list.
      if (question.strictMatch || key.length < AUTOCORRECT_MIN_LENGTH) return NO_MATCH;
      const exclude = opts?.exclude;
      let pick: { id: AnswerId; d: number; popularity: number; order: number } | null = null;
      for (const v of variants) {
        for (const c of candidates) {
          if (exclude?.has(c.id)) continue;
          const allowed = autocorrectAllowance(v, c.key);
          const d = editDistance(v, c.key, allowed);
          if (d > allowed) continue;
          if (
            !pick ||
            d < pick.d ||
            (d === pick.d &&
              (c.popularity > pick.popularity ||
                (c.popularity === pick.popularity && c.order < pick.order)))
          ) {
            pick = { id: c.id, d, popularity: c.popularity, order: c.order };
          }
        }
      }
      return pick ? { answerId: pick.id, kind: 'autocorrect' } : NO_MATCH;
    },
  };
}

const AUTOCORRECT_MIN_LENGTH = 3;

/** Edits the autocorrect tier forgives: half the length if the first letter agrees, about a third if not. */
function autocorrectAllowance(input: string, spelling: string): number {
  const len = Math.max(input.length, spelling.length);
  return input[0] === spelling[0] ? Math.ceil(len * 0.5) : Math.floor(len * 0.34);
}
