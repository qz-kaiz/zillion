import type { AnswerId, Question } from './model';
import { compactKey, editDistance, keyVariants, normalize, typoAllowance } from './normalize';

// Category words players add or leave off a name ("Gobi Desert" for Gobi,
// "Qing" for Qing dynasty, "Volcanoes National Park" for Volcanoes). Dropped
// from the player's text, these let an exact spelling match.
const INPUT_GENERIC = /\b(national park|national monument|desert|lake|dynasty|empire|mount|mt|mountain|volcano|beach|island|islands|river|zoo|aquarium|museum|city|state)\b/g;
// Dropped from an answer's own spellings too, only where the rest can't mean
// anything else: "Qing dynasty" also matches "qing", "Lake Zurich" "zurich".
const ANSWER_GENERIC = /\b(desert|lake|dynasty|empire|national park|mount|mt)\b/g;

/** Compact keys for `text` with the category words in `pattern` removed (none if nothing changes). */
function withoutGeneric(text: string, pattern: RegExp): string[] {
  const base = normalize(text);
  const stripped = base.replace(pattern, ' ').replace(/\s+/g, ' ').trim();
  if (stripped === base || stripped.replace(/ /g, '').length < 3) return [];
  return [stripped.replace(/ /g, '')];
}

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
  // Short forms without category words, unless the genre is wordplay (where
  // "lake" or "mount" is the point) or the short form is another answer's.
  if (!question.tags.includes('genre:wordplay')) {
    const shortForms = new Map<string, AnswerId | null>();
    for (const a of question.validAnswers) {
      for (const spelling of [a.canonical, ...a.aliases]) {
        for (const k of withoutGeneric(spelling, ANSWER_GENERIC)) {
          if (exact.has(k)) continue;
          const seen = shortForms.get(k);
          shortForms.set(k, seen === undefined || seen === a.id ? a.id : null);
        }
      }
    }
    for (const [k, id] of shortForms) if (id) exact.set(k, id);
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
      if (!question.tags.includes('genre:wordplay')) {
        for (const k of withoutGeneric(raw, INPUT_GENERIC)) {
          for (const v of keyVariants(k)) {
            const id = exact.get(v);
            if (id) return { answerId: id, kind: 'exact' };
          }
        }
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
