// Fleet layout for Rocket Party, kept pure so it can be tested.

/** Rocket sprite width in art pixels (see rockets.ts). */
const ROCKET_W = 13;

/**
 * One row when there is room, otherwise two staggered rows, with every other
 * rocket set back, smaller and higher. `widthArt` is the screen width in art
 * pixels; `slot` is the space each rocket gets across the screen.
 */
export function fleetLayout(n: number, widthArt: number, rocketW = ROCKET_W): { twoRows: boolean; slot: number } {
  const slot = widthArt / Math.max(1, n);
  return { twoRows: n > 1 && slot < rocketW * 1.25, slot };
}

/** Whether the rocket at `index` sits in the back row. */
export const inBackRow = (index: number, twoRows: boolean): boolean => twoRows && index % 2 === 1;
