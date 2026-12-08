import { describe, expect, it } from 'vitest';
import { countdownText, dailyKey, dailyPool, dailyQuestions, msUntilNextDaily, shiftKey } from '../src/core/daily';
import { questionBank } from '../src/content';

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
    expect(dailyPool([...qs, ...added], '2026-12-09')).toHaveLength(qs.length + 30);
  });
});
