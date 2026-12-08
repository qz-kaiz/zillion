import { describe, expect, it } from 'vitest';
import { fleetLayout, inBackRow } from '../src/ui/space/fleet';

describe('fleet layout', () => {
  // A 390 px phone draws at 3x, so it is 130 art px wide.
  it('keeps small rooms in one row on a phone', () => {
    expect(fleetLayout(2, 130).twoRows).toBe(false);
    expect(fleetLayout(8, 130).twoRows).toBe(false);
  });

  it('splits a full room of 12 into two rows on a phone', () => {
    const l = fleetLayout(12, 130);
    expect(l.twoRows).toBe(true);
    // Front-row rockets are two slots apart, which clears a 13 px rocket.
    expect(l.slot * 2).toBeGreaterThan(13);
  });

  it('keeps 12 rockets in one row on a wide screen', () => {
    expect(fleetLayout(12, 1280 / 4).twoRows).toBe(false);
  });

  it('puts every other rocket in the back row', () => {
    expect([0, 1, 2, 3].map((i) => inBackRow(i, true))).toEqual([false, true, false, true]);
    expect(inBackRow(1, false)).toBe(false);
  });
});
