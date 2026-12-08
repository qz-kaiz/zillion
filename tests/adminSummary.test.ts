import { describe, expect, it } from 'vitest';
import { niceMax } from '../src/admin/charts';
import { sampleDashboard } from '../src/admin/demo';
import {
  agoLabel,
  compact,
  dayLabel,
  msLabel,
  normalizeDashboard,
  percent,
  roundFunnel,
  weekOverWeek,
  type DailyRow,
} from '../src/admin/summary';

describe('dashboard numbers', () => {
  it('formats', () => {
    expect(percent(1, 3)).toBe(33);
    expect(percent(1, 0)).toBeNull();
    expect(compact(1234)).toBe('1,234');
    expect(compact(25_400)).toBe('25k');
    expect(compact(2_000_000)).toBe('2M');
    expect(compact(null)).toBe('–');
    expect(msLabel(840)).toBe('840 ms');
    expect(msLabel(2310)).toBe('2.3 s');
    expect(dayLabel('2026-12-08')).toBe('Dec 8');
    expect(agoLabel(new Date(1_000_000 - 5 * 60_000).toISOString(), 1_000_000)).toBe('5 min ago');
  });

  it('adds up the round funnel', () => {
    expect(
      roundFunnel([
        { mode: 'solo', started: 10, completed: 6, quit: 3, avg_score: 1, avg_valid: 1, avg_answered_before_quit: 2 },
        { mode: 'daily', started: 10, completed: 9, quit: 1, avg_score: 1, avg_valid: 1, avg_answered_before_quit: 2 },
      ]),
    ).toEqual({ started: 20, completed: 15, rate: 75 });
  });

  it('compares this week with last week', () => {
    const rows: DailyRow[] = Array.from({ length: 14 }, (_, i) => ({
      day: `2026-12-${String(i + 1).padStart(2, '0')}`,
      visitors: i < 7 ? 10 : 15,
      sessions: 0,
      rounds_started: 0,
      rounds_completed: 0,
      party_games: 0,
      errors: 0,
    }));
    expect(weekOverWeek(rows, 'visitors')).toBe(50);
    expect(weekOverWeek(rows.slice(0, 10), 'visitors')).toBeNull();
  });

  it('fills a sparse answer with zeros', () => {
    const d = normalizeDashboard({ daily: [{ day: '2026-12-08T00:00:00', visitors: '3' }], totals: { errors: 2 } });
    expect(d.daily[0]).toMatchObject({ day: '2026-12-08', visitors: 3, errors: 0 });
    expect(d.totals.errors).toBe(2);
    expect(d.now.active).toBe(0);
    expect(d.perf.load_ms_p50).toBeNull();
    expect(d.answers).toBeNull();
  });

  it('keeps sample data in shape', () => {
    const d = normalizeDashboard(sampleDashboard(30));
    expect(d.daily).toHaveLength(30);
  });

  it('picks tidy axis maxima', () => {
    expect(niceMax(0)).toBe(1);
    expect(niceMax(7)).toBe(10);
    expect(niceMax(13)).toBe(20);
    expect(niceMax(42)).toBe(50);
  });
});
