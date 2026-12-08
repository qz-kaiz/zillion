import { describe, expect, it } from 'vitest';
import { correctionFor } from '../src/core/match';

describe('correctionFor', () => {
  it('rewrites a misspelling to the proper answer', () => {
    expect(correctionFor('eifel towr', 'Eiffel Tower')).toBe('Eiffel Tower');
    expect(correctionFor('mozzarella', 'Cheese')).toBe('Cheese');
  });
  it('leaves an answer typed right, ignoring case, spacing and punctuation', () => {
    expect(correctionFor('eiffel tower', 'Eiffel Tower')).toBeNull();
    expect(correctionFor('  McDonalds ', "McDonald's")).toBeNull();
  });
  it('ignores a blank answer', () => {
    expect(correctionFor('   ', 'Anything')).toBeNull();
  });
});
