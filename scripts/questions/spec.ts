// Question specs: what each data-backed question asks and where its answers
// and popularity come from. `fetch.ts` (online, run by a GitHub Action) turns
// specs into cache files; `build.ts` (offline) turns the cache into the genre
// JSON the game loads.
//
// Answers are written compactly, one string each:
//   "Name|alias|alias@Wikipedia title#rating"
// Every part after the name is optional. The Wikipedia title defaults to the
// name (plus the spec's `wikiSuffix`, if set). `#rating` is a 1-6 hand rating
// (see core/popularity.ts) and is required when popularity is 'hand'.

import type { GenreId } from '../../src/core/genre';

export type PopularitySource =
  /** Wikipedia pageviews over the last 60 days. */
  | 'pageviews'
  /** Word frequency per million words, from Datamuse. */
  | 'frequency'
  /** A 1-6 hand rating on each answer. */
  | 'hand';

export interface QuestionSpec {
  id: string;
  genre: GenreId;
  prompt: string;
  popularity: PopularitySource;
  /** Hand-written answers in the compact format above. */
  answers?: string[];
  /** Answers from a Wikidata query. Must select ?item, ?itemLabel and optional ?article (enwiki URL). */
  wikidata?: string;
  /** Answers from a Datamuse word query, e.g. "sp=qu*". Popularity is word frequency. */
  datamuse?: { query: string; minFrequency: number; max?: number };
  /** Added to an answer's name to make its default Wikipedia title, e.g. " (constellation)". */
  wikiSuffix?: string;
  timeLimitSec?: number;
  notes?: string;
}

export interface ParsedAnswer {
  name: string;
  aliases: string[];
  wiki: string | null;
  rating: number | null;
}

export function parseAnswer(entry: string, wikiSuffix = ''): ParsedAnswer {
  let rest = entry.trim();
  let rating: number | null = null;
  const hash = rest.lastIndexOf('#');
  if (hash >= 0 && /^\d+$/.test(rest.slice(hash + 1).trim())) {
    rating = Number(rest.slice(hash + 1));
    rest = rest.slice(0, hash);
  }
  let wiki: string | null = null;
  const at = rest.indexOf('@');
  if (at >= 0) {
    wiki = rest.slice(at + 1).trim() || null;
    rest = rest.slice(0, at);
  }
  const [name, ...aliases] = rest.split('|').map((s) => s.trim()).filter(Boolean);
  if (!name) throw new Error(`Empty answer: "${entry}"`);
  return { name, aliases, wiki: wiki ?? `${name}${wikiSuffix}`, rating };
}

/** One answer as stored in the cache. */
export interface CachedAnswer {
  name: string;
  aliases: string[];
  /** The Wikipedia article the popularity came from, after redirects. */
  wiki: string | null;
  popularity: number | null;
  /** Why popularity is missing or suspect. */
  flag?: 'missing-page' | 'disambiguation' | 'no-views' | 'no-frequency';
}

export interface CacheFile {
  id: string;
  fetchedAt: string;
  popularity: PopularitySource;
  answers: CachedAnswer[];
}

/** Expands a template prompt into one spec per fill. */
export function template(
  base: Omit<QuestionSpec, 'id' | 'prompt' | 'answers'>,
  idPrefix: string,
  promptFor: (fill: string) => string,
  fills: Record<string, string[]>,
): QuestionSpec[] {
  return Object.entries(fills).map(([fill, answers]) => ({
    ...base,
    id: `${idPrefix}-${fill.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`,
    prompt: promptFor(fill),
    answers,
  }));
}
