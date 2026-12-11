// The name a player picks on the entrance screen. Kept in localStorage, so
// a returning player skips the entrance screen; only a new player (or one
// who taps "change") is asked. For tracked visitors, main.ts also sends it to the
// owner's dashboard (analytics/names.ts); the anonymous device id in
// player.ts is separate and only counts answers.

import { cleanName } from '../core/name';

const KEY = 'zillion.sessionName';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const defaultStore = (): Store | null => {
  try {
    return localStorage;
  } catch {
    return null;
  }
};

let memory: string | null = null;

/** A name saved by the old per-visit version, in this tab's sessionStorage. */
const legacyName = (): string | null => {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
};

export function sessionName(store: Store | null = defaultStore(), legacy: () => string | null = legacyName): string | null {
  let stored = store ? store.getItem(KEY) : memory;
  if (!stored && store) {
    // Carry over a name picked in this tab before names were remembered.
    const old = legacy();
    if (old && cleanName(old)) {
      stored = old;
      store.setItem(KEY, cleanName(old));
    }
  }
  const n = stored ? cleanName(stored) : '';
  return n || null;
}

/** Save the name on this device. Returns the cleaned name, or null if it was empty. */
export function setSessionName(raw: string, store: Store | null = defaultStore()): string | null {
  const n = cleanName(raw);
  if (!n) return null;
  memory = n;
  store?.setItem(KEY, n);
  return n;
}

export function clearSessionName(store: Store | null = defaultStore()): void {
  memory = null;
  store?.removeItem(KEY);
}
