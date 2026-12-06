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
] as const;

export type GenreId = (typeof GENRES)[number]['id'];

const GENRE_IDS = new Set<string>(GENRES.map((g) => g.id));
const PREFIX = 'genre:';

export function isGenreId(value: string): value is GenreId {
  return GENRE_IDS.has(value);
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
