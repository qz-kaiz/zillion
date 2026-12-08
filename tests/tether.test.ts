import { describe, expect, it } from 'vitest';
import { Tether } from '../src/ui/space/tether';
import { LANDING_TEXT_COLOR } from '../src/ui/space/towBox';
import { DESTINATIONS } from '../src/core/scoring';

const run = (t: Tether, path: (ms: number) => { x: number; y: number }, ms: number, from = 0) => {
  for (let e = from; e < from + ms; e += 16) t.step(path(e + 16), 16);
};

describe('tether', () => {
  it('hangs straight down at rest, at full length', () => {
    const t = new Tether({ ropeLength: 20, boxHeight: 6 });
    run(t, () => ({ x: 50, y: 50 }), 3000);
    const { top, angle } = t.box({ x: 50, y: 50 });
    expect(top.x).toBeCloseTo(50, 1);
    expect(top.y).toBeCloseTo(70, 0);
    expect(Math.abs(angle)).toBeLessThan(0.01);
  });

  it('trails below the anchor on a fast climb', () => {
    const t = new Tether({ ropeLength: 20, boxHeight: 6 });
    const climb = (e: number) => ({ x: 0, y: -0.0004 * e * e });
    run(t, climb, 2000);
    const a = climb(2000);
    const { top } = t.box(a);
    expect(top.y - a.y).toBeGreaterThan(18);
    expect(Math.abs(top.x - a.x)).toBeLessThan(1);
  });

  it('swings out to the side on a sharp turn, then settles back', () => {
    const t = new Tether({ ropeLength: 20, boxHeight: 6 });
    let x = 0;
    for (let e = 0; e < 500; e += 16) t.step({ x: (x += 3), y: 0 }, 16);
    const swung = t.box({ x, y: 0 });
    expect(swung.top.x).toBeLessThan(x - 4);
    expect(Math.abs(swung.angle)).toBeGreaterThan(0.05);
    for (let e = 0; e < 8000; e += 16) t.step({ x, y: 0 }, 16);
    const calm = t.box({ x, y: 0 });
    expect(Math.abs(calm.top.x - x)).toBeLessThan(0.5);
  });

  it('survives a teleport of the anchor without blowing up', () => {
    const t = new Tether({ ropeLength: 20, boxHeight: 6 });
    run(t, () => ({ x: 0, y: 0 }), 500);
    t.step({ x: 400, y: -900 }, 16);
    run(t, () => ({ x: 400, y: -900 }), 6000);
    const { top } = t.box({ x: 400, y: -900 });
    expect(Number.isFinite(top.x)).toBe(true);
    expect(Math.hypot(top.x - 400, top.y + 900)).toBeLessThanOrEqual(20.5);
  });
});

describe('landing text colours', () => {
  it('gives every destination its own colour', () => {
    const colors = DESTINATIONS.map((d) => LANDING_TEXT_COLOR[d.id]);
    expect(colors.every((c) => /^#[0-9a-f]{6}$/i.test(c))).toBe(true);
    expect(new Set(colors).size).toBe(DESTINATIONS.length);
    expect(colors).not.toContain('#ffffff');
  });
});

describe('tether reel', () => {
  it('pulls the box in when the string is shortened', () => {
    const t = new Tether({ ropeLength: 30, boxHeight: 6 });
    t.setRopeLength(12);
    for (let e = 0; e < 3000; e += 16) t.step({ x: 0, y: 0 }, 16);
    expect(t.ropeLength).toBeCloseTo(12, 5);
    expect(t.box({ x: 0, y: 0 }).top.y).toBeCloseTo(12, 0);
  });
});

describe('tether calm', () => {
  it('swings less after a sideways jolt when calmed', () => {
    const peak = (calm: number) => {
      const t = new Tether({ ropeLength: 20, boxHeight: 6 });
      let x = 0;
      let max = 0;
      for (let e = 0; e < 3000; e += 16) {
        if (e < 300) x += 3;
        t.step({ x, y: 0 }, 16, 0, calm);
        max = Math.max(max, Math.abs(t.box({ x, y: 0 }).angle));
      }
      return max;
    };
    expect(peak(1)).toBeLessThan(peak(0));
  });
});
