// The days this device played the Daily, for streaks. Kept in localStorage
// next to the anonymous device id (player.ts); there are no accounts.

import { cleanDays, streakOn, withDay, type Streak } from '../core/streak';

const KEY = 'zillion.dailyDays';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

function safeLocal(): Store | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

export function playedDays(store: Store | null = safeLocal()): string[] {
  try {
    const raw = JSON.parse(store?.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(raw) ? cleanDays(raw) : [];
  } catch {
    return [];
  }
}

/** Remember that this device played the Daily on `key`. */
export function recordPlayedDay(key: string, store: Store | null = safeLocal()): void {
  try {
    store?.setItem(KEY, JSON.stringify(withDay(playedDays(store), key)));
  } catch {
    /* storage blocked: the streak just won't grow on this device */
  }
}

export function currentStreak(today: string, store: Store | null = safeLocal()): Streak {
  return streakOn(playedDays(store), today);
}
