import { describe, expect, it } from 'vitest';
import { cleanName, NAME_MAX } from '../src/core/name';
import { clearSessionName, sessionName, setSessionName } from '../src/services/identity';

const store = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};

describe('cleanName', () => {
  it('trims and collapses spaces', () => {
    expect(cleanName('  Kai   Z  ')).toBe('Kai Z');
  });
  it('caps the length', () => {
    expect(cleanName('a'.repeat(40))).toHaveLength(NAME_MAX);
  });
  it('drops control characters and returns empty for blank input', () => {
    expect(cleanName('\u0007\t  ')).toBe('');
  });
});

describe('session name', () => {
  it('is empty until set, then kept for the visit', () => {
    const s = store();
    expect(sessionName(s, () => null)).toBeNull();
    expect(setSessionName('  Kaiz ', s)).toBe('Kaiz');
    expect(sessionName(s)).toBe('Kaiz');
  });
  it('refuses a blank name', () => {
    const s = store();
    expect(setSessionName('   ', s)).toBeNull();
    expect(sessionName(s, () => null)).toBeNull();
  });
  it('picks up a name from the old per-visit storage', () => {
    const s = store();
    expect(sessionName(s, () => ' Kaiz ')).toBe('Kaiz');
    expect(s.getItem('zillion.sessionName')).toBe('Kaiz');
  });
  it('can be cleared', () => {
    const s = store();
    setSessionName('Kaiz', s);
    clearSessionName(s);
    expect(sessionName(s, () => null)).toBeNull();
  });
});
