// A towed load on a string: a light verlet rope hanging from a moving anchor
// with a heavier rigid box on the end. Pure math (no DOM, no canvas), so it
// can be tested and reused by any scene.
//
// The rope is simulated relative to the anchor: the anchor's own motion
// enters as a fictitious force, and drag acts on true (world) velocity. That
// keeps the numbers small and stable even when the rocket covers hundreds of
// pixels a second, and makes the box trail behind on a hard climb, swing out
// on a turn and settle back when things calm down.

export interface Vec {
  x: number;
  y: number;
}

export interface TetherOptions {
  /** Rope length from anchor to the top of the box. */
  ropeLength: number;
  /** Box height: the distance between the box's top and bottom nodes. */
  boxHeight: number;
  /** Rope segments (more is smoother). */
  segments?: number;
  /** Constant pull, in units per ms² (positive y is down). */
  gravity?: number;
  /** Drag on world velocity, per ms. Higher trails harder and settles faster. */
  drag?: number;
  /** How much heavier each box node is than a rope node. */
  boxMass?: number;
  /** Ground height (world y, down is positive) at a world x; nothing passes below it. */
  floor?: (x: number) => number;
}

const ITERATIONS = 12;
/** Farthest the box may tilt from hanging straight, so the text stays readable. */
const MAX_TILT = 1.05;
/** Largest anchor jump per step treated as motion; anything bigger is a teleport. */
const MAX_KICK = 4;

export class Tether {
  /** Positions relative to the anchor. Last two nodes are the box (top, bottom). */
  private p: Vec[] = [];
  private prev: Vec[] = [];
  private len: number[] = [];
  private inv: number[] = [];
  private a0: Vec | null = null;
  private a1: Vec | null = null;
  private gravity: number;
  private drag: number;
  private gust = 0;
  private grounded = false;

  constructor(readonly opts: TetherOptions) {
    const n = Math.max(2, opts.segments ?? 8);
    this.gravity = opts.gravity ?? 0.00011;
    this.drag = opts.drag ?? 0.0026;
    const seg = opts.ropeLength / n;
    const mass = opts.boxMass ?? 6;
    for (let i = 0; i <= n + 1; i++) {
      const y = i <= n ? seg * i : opts.ropeLength + opts.boxHeight;
      this.p.push({ x: 0, y });
      this.prev.push({ x: 0, y });
      this.inv.push(i === 0 ? 0 : i >= n ? 1 / mass : 1);
      if (i > 0) this.len.push(i <= n ? seg : opts.boxHeight);
    }
  }

  /** Put the rope back to hanging straight down, at rest. */
  reset() {
    const n = this.p.length - 2;
    const seg = this.opts.ropeLength / n;
    this.p.forEach((pt, i) => {
      pt.x = 0;
      pt.y = i <= n ? seg * i : this.opts.ropeLength + this.opts.boxHeight;
      this.prev[i] = { ...pt };
    });
    this.a0 = this.a1 = null;
  }

  /**
   * Lay the load on the ground, `dx` to the side of the anchor, standing on
   * its bottom edge, with the string draped between. Needs a floor.
   */
  layOnFloor(anchor: Vec, dx: number) {
    const floor = this.opts.floor;
    if (!floor) return;
    const n = this.p.length;
    const bx = anchor.x + dx;
    const bottom = { x: dx, y: floor(bx) - anchor.y };
    const top = { x: dx, y: bottom.y - this.opts.boxHeight };
    for (let i = 0; i < n - 1; i++) {
      const f = i / (n - 2);
      this.p[i] = { x: top.x * f, y: top.y * f };
    }
    this.p[n - 1] = bottom;
    this.p.forEach((q, i) => (this.prev[i] = { ...q }));
    this.a0 = this.a1 = { ...anchor };
    this.collide(anchor);
  }

  /**
   * Advance by dt ms with the anchor now at `anchor` (world units).
   * `turbulence` 0..1 adds a buffeting side force, e.g. at high speed.
   * `calm` 0..1 damps swinging relative to the anchor (e.g. right after liftoff).
   */
  step(anchor: Vec, dt: number, turbulence = 0, calm = 0) {
    if (dt <= 0) return;
    const steps = Math.ceil(dt / 12);
    const h = dt / steps;
    const from = this.a1 ?? anchor;
    for (let s = 1; s <= steps; s++) {
      const f = s / steps;
      this.sub({ x: from.x + (anchor.x - from.x) * f, y: from.y + (anchor.y - from.y) * f }, h, turbulence, calm);
    }
  }

  private sub(anchor: Vec, h: number, turbulence: number, calm: number) {
    const a1 = this.a1 ?? anchor;
    const a0 = this.a0 ?? a1;
    // Anchor velocity over the last step, and how much it changed (−accel·h²).
    let kx = -(anchor.x - 2 * a1.x + a0.x);
    let ky = -(anchor.y - 2 * a1.y + a0.y);
    const kick = Math.hypot(kx, ky);
    if (kick > MAX_KICK) {
      kx *= MAX_KICK / kick;
      ky *= MAX_KICK / kick;
    }
    const avx = (anchor.x - a1.x) / h;
    const avy = (anchor.y - a1.y) / h;
    const h2 = h * h;
    this.gust += h;
    const n = this.p.length;
    // Calm: bleed off motion relative to the anchor, so the load follows
    // the rocket instead of whipping around it.
    if (calm > 0) {
      const keep = Math.max(0, 1 - calm * 0.004 * h);
      for (let i = 1; i < n; i++) {
        const pt = this.p[i]!;
        const pv = this.prev[i]!;
        pv.x = pt.x - (pt.x - pv.x) * keep;
        pv.y = pt.y - (pt.y - pv.y) * keep;
      }
    }
    for (let i = 1; i < n; i++) {
      const pt = this.p[i]!;
      const pv = this.prev[i]!;
      const vx = (pt.x - pv.x) / h + avx;
      const vy = (pt.y - pv.y) / h + avy;
      // Buffeting: a slow side-to-side push that grows down the rope.
      const sway = turbulence * 0.0006 * (i / n) * (Math.sin(this.gust * 0.0047 + i * 0.6) + 0.6 * Math.sin(this.gust * 0.0113 + i));
      const ax = -this.drag * vx + sway;
      const ay = this.gravity - this.drag * vy;
      const nx = pt.x + (pt.x - pv.x) + kx + ax * h2;
      const ny = pt.y + (pt.y - pv.y) + ky + ay * h2;
      pv.x = pt.x;
      pv.y = pt.y;
      pt.x = nx;
      pt.y = ny;
    }
    this.steadyBox(h, calm);
    this.solve(anchor);
    this.a0 = a1;
    this.a1 = { ...anchor };
  }

  /**
   * The box is a stiff card, not a pair of loose beads: damp its spin and
   * never let it flip over on a hard yank.
   */
  private steadyBox(h: number, calm: number) {
    const n = this.p.length;
    const t = this.p[n - 2]!;
    const b = this.p[n - 1]!;
    const tv = this.prev[n - 2]!;
    const bv = this.prev[n - 1]!;
    // Pull the bottom's velocity toward the top's (angular damping).
    const k = Math.min(1, (0.012 + 0.03 * calm) * h);
    const rvx = b.x - bv.x - (t.x - tv.x);
    const rvy = b.y - bv.y - (t.y - tv.y);
    bv.x += rvx * k;
    bv.y += rvy * k;
    // Clamp the tilt.
    const L = this.opts.boxHeight;
    const ang = Math.atan2(b.x - t.x, b.y - t.y);
    const maxTilt = MAX_TILT * (1 - 0.45 * calm);
    if (Math.abs(ang) > maxTilt) {
      const c = Math.sign(ang) * maxTilt;
      const nx = t.x + Math.sin(c) * L;
      const ny = t.y + Math.cos(c) * L;
      bv.x += nx - b.x;
      bv.y += ny - b.y;
      b.x = nx;
      b.y = ny;
    }
  }

  /** Keep every node above the ground; nodes touching it drag to a stop. */
  private collide(anchor: Vec) {
    const floor = this.opts.floor;
    this.grounded = false;
    if (!floor) return;
    const n = this.p.length;
    for (let i = 1; i < n; i++) {
      const pt = this.p[i]!;
      const fy = floor(anchor.x + pt.x) - anchor.y;
      if (pt.y < fy) continue;
      pt.y = fy;
      const pv = this.prev[i]!;
      pv.x += (pt.x - pv.x) * 0.6;
      if (pv.y < fy) pv.y = fy;
      if (i === n - 1) this.grounded = true;
    }
    // A box standing on the ground rests on its flat bottom edge.
    if (this.grounded) {
      const t = this.p[n - 2]!;
      const b = this.p[n - 1]!;
      t.x += (b.x - t.x) * 0.35;
    }
  }

  private solve(anchor: Vec) {
    const { p, len, inv } = this;
    for (let k = 0; k < ITERATIONS; k++) {
      p[0]!.x = 0;
      p[0]!.y = 0;
      for (let i = 0; i < len.length; i++) {
        const a = p[i]!;
        const b = p[i + 1]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1e-6;
        const L = len[i]!;
        // A string goes slack when compressed; only the box itself is rigid.
        if (d < L && i < len.length - 1) continue;
        const w = inv[i]! + inv[i + 1]!;
        if (w === 0) continue;
        const diff = (d - L) / d / w;
        a.x += dx * diff * inv[i]!;
        a.y += dy * diff * inv[i]!;
        b.x -= dx * diff * inv[i + 1]!;
        b.y -= dy * diff * inv[i + 1]!;
      }
      if (this.opts.floor && (k & 3) === 3) this.collide(anchor);
    }
    this.collide(anchor);
  }

  /** Reel the string in or out (box size stays the same). */
  setRopeLength(L: number) {
    const n = this.len.length - 1;
    for (let i = 0; i < n; i++) this.len[i] = L / n;
  }

  get ropeLength() {
    return this.len.slice(0, -1).reduce((a, b) => a + b, 0);
  }

  /** The box is resting on the ground. */
  get onGround() {
    return this.grounded;
  }

  /** Rope points in world units, anchor first, ending at the box's top. */
  rope(anchor: Vec): Vec[] {
    return this.p.slice(0, -1).map((q) => ({ x: anchor.x + q.x, y: anchor.y + q.y }));
  }

  /** The box: its top-centre in world units and its tilt (0 = hanging straight down). */
  box(anchor: Vec): { top: Vec; angle: number } {
    const n = this.p.length;
    const t = this.p[n - 2]!;
    const b = this.p[n - 1]!;
    return { top: { x: anchor.x + t.x, y: anchor.y + t.y }, angle: Math.atan2(-(b.x - t.x), b.y - t.y) };
  }
}
