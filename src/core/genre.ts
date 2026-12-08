// Question genres. Pure: no DOM, no network.

import type { Question } from './model';

export const GENRES = [
  { id: 'food', name: 'Food' },
  { id: 'entertainment', name: 'Entertainment' },
  { id: 'local', name: 'Local' },
  { id: 'world', name: 'World' },
  { id: 'wordplay', name: 'Wordplay' },
  { id: 'landmarks', name: 'Landmarks' },
  { id: 'science-math', name: 'Science & Math' },
  // Kaiz's own adult prompts for friend games. Rocket Party only, off unless
  // the host opts in; never in Solo or Daily. Content is written by Kaiz.
  { id: 'nsfw', name: '18+', adult: true },
] as const satisfies readonly { id: string; name: string; adult?: boolean }[];

export type GenreId = (typeof GENRES)[number]['id'];

const GENRE_IDS = new Set<string>(GENRES.map((g) => g.id));
const PREFIX = 'genre:';

export function isGenreId(value: string): value is GenreId {
  return GENRE_IDS.has(value);
}

export const isAdultGenre = (id: string): boolean => GENRES.some((g) => g.id === id && 'adult' in g && g.adult);

/** Genres for everyone: what Solo and Daily draw from, and Rocket Party's default. */
export const SAFE_GENRES = GENRES.filter((g) => !isAdultGenre(g.id));

/** Every genre that may be offered in Rocket Party by default (never adult ones). */
export const DEFAULT_PARTY_GENRES: GenreId[] = SAFE_GENRES.map((g) => g.id);

export function isAdultQuestion(q: Pick<Question, 'tags'>): boolean {
  const g = genreOf(q);
  return g !== null && isAdultGenre(g);
}

/** Drop adult questions: everything outside an opted-in Rocket Party uses this. */
export const safeQuestions = <Q extends Pick<Question, 'tags'>>(questions: readonly Q[]): Q[] =>
  questions.filter((q) => !isAdultQuestion(q));

/** Keep known genre ids, once each, in GENRES order. */
export function cleanGenreList(ids: readonly unknown[]): GenreId[] {
  const want = new Set(ids.filter((x): x is string => typeof x === 'string'));
  return GENRES.map((g) => g.id).filter((id) => want.has(id));
}

/** Questions in any of the given genres. */
export function inGenres<Q extends Pick<Question, 'tags'>>(questions: readonly Q[], genres: readonly GenreId[]): Q[] {
  const set = new Set<string>(genres);
  return questions.filter((q) => {
    const g = genreOf(q);
    return g !== null && set.has(g);
  });
}

/** The question's genre, read from its `genre:<id>` tag, or null if it has none. */
export function genreOf(question: Pick<Question, 'tags'>): GenreId | null {
  for (const tag of question.tags) {
    if (tag.startsWith(PREFIX)) {
      const id = tag.slice(PREFIX.length);
      if (isGenreId(id)) return id;
    }
  }
  return null;
}
