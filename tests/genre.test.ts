import { describe, expect, it } from 'vitest';
import { GENRES, genreOf, isAdultGenre, isGenreId, SAFE_GENRES } from '../src/core/genre';

describe('genres', () => {
  it('has the seven genres for everyone, plus the 18+ slot', () => {
    expect(SAFE_GENRES.map((g) => g.name)).toEqual([
      'Food', 'Entertainment', 'Local', 'World', 'Wordplay', 'Landmarks', 'Science & Math',
    ]);
    expect(GENRES.filter((g) => isAdultGenre(g.id)).map((g) => g.id)).toEqual(['nsfw']);
  });

  it('reads the genre tag', () => {
    expect(genreOf({ tags: ['x', 'genre:local'] })).toBe('local');
    expect(genreOf({ tags: ['genre:science-math'] })).toBe('science-math');
  });

  it('ignores unknown or missing genres', () => {
    expect(genreOf({ tags: ['genre:sports'] })).toBeNull();
    expect(genreOf({ tags: [] })).toBeNull();
    expect(isGenreId('wordplay')).toBe(true);
    expect(isGenreId('Wordplay')).toBe(false);
  });
});
