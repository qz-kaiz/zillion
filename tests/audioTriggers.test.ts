import { describe, expect, it } from 'vitest';
import { keyPitch, moodFor, shouldTick } from '../src/ui/audio/triggers';

describe('audio triggers', () => {
  it('ticks when text grows', () => expect(shouldTick(3, 4)).toBe(true));
  it('silent on delete or no change', () => {
    expect(shouldTick(4, 3)).toBe(false);
    expect(shouldTick(4, 4)).toBe(false);
  });
  it('one tick for a paste', () => expect(shouldTick(0, 12)).toBe(true)); // a single call → a single tick
  it('pitch range', () => {
    expect(keyPitch(0)).toBeCloseTo(0.92);
    expect(keyPitch(0.999)).toBeLessThan(1.08);
  });
  it('moods', () => {
    expect(moodFor('solo-start')).toBe('calm');
    expect(moodFor('party-lobby')).toBe('calm');
    expect(moodFor('party-menu')).toBe('calm');
    expect(moodFor('solo-question')).toBe('play');
    expect(moodFor('solo-launch')).toBe('play');
    expect(moodFor('solo-reveal')).toBe('play');
    expect(moodFor('party-game')).toBe('play');
    expect(moodFor('solo-end')).toBe('victory');
    expect(moodFor('party-results')).toBe('victory');
  });
});
