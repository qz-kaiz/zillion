// The name a player picks on the entrance screen. It lasts for this visit
// only: kept in sessionStorage so a reload in the same tab keeps it, gone
// once the tab closes. For tracked visitors, main.ts also sends it to the
// owner's dashboard (analytics/names.ts); the anonymous device id in
// player.ts is separate and only counts answers.

import { cleanName } from '../core/name';

const KEY = 'zillion.sessionName';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const defaultStore = (): Store | null => {
  try {
    return sessionStorage;
  } catch {
    return null;
  }
};

let memory: string | null = null;

export function sessionName(store: Store | null = defaultStore()): string | null {
  const stored = store ? store.getItem(KEY) : memory;
  const n = stored ? cleanName(stored) : '';
  return n || null;
}

/** Save the name for this visit. Returns the cleaned name, or null if it was empty. */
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
