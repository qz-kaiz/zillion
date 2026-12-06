import { describe, expect, it } from 'vitest';
import { GENRES, genreOf, isGenreId } from '../src/core/genre';

describe('genres', () => {
  it('has the seven genres', () => {
    expect(GENRES.map((g) => g.name)).toEqual([
      'Food', 'Entertainment', 'Local', 'World', 'Wordplay', 'Landmarks', 'Science & Math',
    ]);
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
