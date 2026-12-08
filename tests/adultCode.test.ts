import { describe, expect, it } from 'vitest';
import { checkAdultCode, normalizeAdultCode } from '../src/core/adultCode';

// sha256('letmein')
const HASH = '1c8bfe8f801d79745c4631d09fff36c82aa37fc4cce4fc946683d7b336b63032';

describe('18+ unlock code', () => {
  it('accepts the code whatever the case, spaces or dashes', async () => {
    expect(await checkAdultCode('letmein', HASH)).toBe(true);
    expect(await checkAdultCode('  Let-Me In ', HASH)).toBe(true);
  });

  it('rejects wrong or empty codes', async () => {
    expect(await checkAdultCode('letmeout', HASH)).toBe(false);
    expect(await checkAdultCode('', HASH)).toBe(false);
    expect(await checkAdultCode('   ', HASH)).toBe(false);
  });

  it('normalizes input', () => {
    expect(normalizeAdultCode(' A b-C ')).toBe('abc');
  });
});
