// Daily Zillion play streaks. Pure: works only on daily keys ('YYYY-MM-DD',
// Hawaii time) and never reads the clock or storage.

import { shiftKey } from './daily';

export interface Streak {
  /** Days in a row, ending today or (if today isn't played yet) yesterday. */
  current: number;
  /** Longest run ever recorded on this device. */
  best: number;
  playedToday: boolean;
  /** Played yesterday but not today yet: today's play keeps the streak going. */
  atRisk: boolean;
}

/** The longest run of consecutive days in a sorted, de-duplicated list. */
function longestRun(days: readonly string[]): number {
  let best = 0;
  let run = 0;
  for (let i = 0; i < days.length; i++) {
    run = i > 0 && shiftKey(days[i - 1]!, 1) === days[i] ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}

/** Sorted, unique, well-formed keys. */
export function cleanDays(days: readonly unknown[]): string[] {
  const ok = days.filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d));
  return [...new Set(ok)].sort();
}

/** The streak on day `today`, given every day this device played. */
export function streakOn(days: readonly string[], today: string): Streak {
  const set = new Set(days);
  const playedToday = set.has(today);
  let current = 0;
  let day = playedToday ? today : shiftKey(today, -1);
  while (set.has(day)) {
    current++;
    day = shiftKey(day, -1);
  }
  const past = cleanDays(days).filter((d) => d <= today);
  return {
    current,
    best: Math.max(current, longestRun(past)),
    playedToday,
    atRisk: !playedToday && current > 0,
  };
}

/** Add a day to the list, keeping it sorted and at most `keep` days long. */
export function withDay(days: readonly string[], key: string, keep = 400): string[] {
  return cleanDays([...days, key]).slice(-keep);
}
