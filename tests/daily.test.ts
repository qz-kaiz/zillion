import { describe, expect, it } from 'vitest';
import { DAILY_PINS, countdownText, pinsFor, dailyKey, dailyPool, dailyQuestions, msUntilNextDaily, shiftKey } from '../src/core/daily';
import { questionBank } from '../src/content';
import { genreOf } from '../src/core/genre';

describe('daily key', () => {
  it('turns over at midnight Hawaii time (10:00 UTC)', () => {
    expect(dailyKey(Date.parse('2026-12-08T09:59:00Z'))).toBe('2026-12-07');
    expect(dailyKey(Date.parse('2026-12-08T10:00:00Z'))).toBe('2026-12-08');
  });
  it('counts down to the next set', () => {
    expect(msUntilNextDaily(Date.parse('2026-12-08T09:00:00Z'))).toBe(3_600_000);
    expect(countdownText(3_600_000 + 12 * 60_000)).toBe('1h 12m');
    expect(countdownText(30_000)).toBe('<1m');
  });
  it('shifts keys across months', () => {
    expect(shiftKey('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('daily questions', () => {
  const qs = questionBank.questions;
  it('are the same 7 for everyone on a day and change the next day', () => {
    const a = dailyQuestions(qs, '2026-12-08');
    expect(a).toHaveLength(7);
    expect(dailyQuestions([...qs].reverse(), '2026-12-08')).toEqual(a);
    expect(dailyQuestions(qs, '2026-12-09')).not.toEqual(a);
  });
  it('are not changed by prompts added for later days', () => {
    const before = dailyQuestions(qs, '2026-12-08');
    const added = qs.slice(0, 30).map((q) => ({ ...q, id: `${q.id}-new`, dailyFrom: '2026-12-09' }));
    expect(dailyQuestions([...qs, ...added], '2026-12-08')).toEqual(before);
    expect(dailyPool([...qs, ...added], '2026-12-09')).toHaveLength(dailyPool(qs, '2026-12-09').length + 30);
  });
});

describe('daily pins', () => {
  const qs = questionBank.questions;
  const pinId = qs[5]!.id;
  const pins = { '2026-12-20': pinId };
  it('open the day with the pinned prompt and draw 6 others', () => {
    const day = dailyQuestions(qs, '2026-12-20', pins);
    expect(day).toHaveLength(7);
    expect(day[0]).toBe(pinId);
    expect(day.filter((id) => id === pinId)).toHaveLength(1);
    expect(dailyQuestions([...qs].reverse(), '2026-12-20', pins)).toEqual(day);
    const pinGenre = genreOf(qs[5]!);
    expect(day.slice(1).map((id) => genreOf(qs.find((q) => q.id === id)!))).not.toContain(pinGenre);
  });
  it('leave other days alone', () => {
    expect(dailyQuestions(qs, '2026-12-21', pins)).toEqual(dailyQuestions(qs, '2026-12-21', {}));
  });
  it('are ignored until the pinned prompt is eligible', () => {
    const later = qs.map((q) => (q.id === pinId ? { ...q, dailyFrom: '2026-12-25' } : q));
    expect(dailyQuestions(later, '2026-12-20', pins)).not.toContain(pinId);
  });
  it('can pin several prompts to one day, in order', () => {
    const ids = [qs[5]!.id, qs[40]!.id];
    const day = dailyQuestions(qs, '2026-12-20', { '2026-12-20': ids });
    expect(day).toHaveLength(7);
    expect(day.slice(0, 2)).toEqual(ids);
    expect(new Set(day).size).toBe(7);
    expect(dailyQuestions([...qs].reverse(), '2026-12-20', { '2026-12-20': ids })).toEqual(day);
  });
  it('point at prompts that exist and can be played that day', () => {
    for (const key of Object.keys(DAILY_PINS)) {
      const ids = pinsFor(DAILY_PINS, key);
      expect(dailyQuestions(qs, key).slice(0, ids.length), `${key} pins ${ids.join(', ')}`).toEqual(ids);
    }
  });
  it('put the kendama and campus prompts in the Dec 10 Daily', () => {
    const day = dailyQuestions(qs, '2026-12-10');
    expect(day).toContain('local-kendama-trick');
    expect(day).toContain('local-building-on-campus');
  });
});

