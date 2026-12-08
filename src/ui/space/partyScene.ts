// The Rocket Party scene: rockets on launch pads at dusk while people join,
// a smooth liftoff into space, then everyone cruising through the cosmos
// together. Rockets shudder when they lose a heart and blow up in a
// fireball when eliminated.
//
// Drawn at device resolution over the shared cosmos backdrop. Rockets stay
// pixel art but move, tilt and shake at sub-pixel precision.

import { DESTINATIONS } from '../../core/scoring';
import { Cosmos } from './cosmos';
import { FrameBudget } from './quality';
import {
  clamp01,
  drawParticle,
  easeInCubic,
  easeOutBack,
  easeOutCubic,
  fitCanvas,
  glow,
  lerp,
  particle,
  plume,
  smoother,
  stepParticles,
  tinted,
  type Particle,
} from './fx';
import type { BodyId } from './pixels';
import { drawPlanet } from './planets';
import { fleetLayout, inBackRow } from './fleet';
import { playerRocket, rocketColor, ROCKET_H, ROCKET_W } from './rockets';

export interface SceneRocket {
  id: string;
  color: number;
  active: boolean;
  out: boolean;
}

type Mode = 'ground' | 'liftoff' | 'cruise';

interface RocketView {
  id: string;
  color: number;
  active: boolean;
  out: boolean;
  /** Column centre in art px (eased toward target). */
  x: number;
  targetX: number;
  /** Eased 0..1 for the active rocket riding higher. */
  activeK: number;
  /** Drop-in animation for new joiners: 1 → 0. */
  drop: number;
  hitAt: number;
  boostAt: number;
  explodedAt: number | null;
  phase: number;
}

interface Drifter {
  alpha?: number;
  id: BodyId;
  x: number;
  y: number;
  r: number;
  speed: number;
}

interface Rock {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  rot: number;
  spin: number;
  shade: number;
}

const LIFTOFF_MS = 3600;
const IGNITE_MS = 900;
const CRUISE_SPEED = 0.55;
const OVERHEAT_MS = 650;
const FIRE = ['#fff6c2', '#ffe066', '#ffb02e', '#ff6a2a', '#ff2e5b'];
/** Back-row rockets in a crowded room draw at 2/3 size (2 screen px per art px on phones). */
const BACK_SCALE = 2 / 3;
/** How far the back row sits above the front row, in rocket heights. */
const BACK_LIFT = 0.55;
/** The finale lasts this long before the results come up. */
const FINALE_MS = 6600;

export interface FinaleHooks {
  /** A losing rocket starts to fall (i counts up from 0). */
  onFall?: (id: string, i: number) => void;
  /** The winner fires its engines and breaks away. */
  onEscape?: () => void;
}

export class PartyScene {
  private ctx: CanvasRenderingContext2D;
  private cosmos = new Cosmos();
  private W = 0;
  private H = 0;
  private scale = 3;
  private dpr = 1;
  private t = 0;
  private last = 0;
  private raf = 0;
  private mode: Mode = 'ground';
  private rockets = new Map<string, RocketView>();
  private order: string[] = [];
  /** Particles in screen space. */
  private particles: Particle[] = [];
  /** Particles attached to the ground (they fall away with it). */
  private groundFx: Particle[] = [];
  private drifters: Drifter[] = [];
  private rocks: Rock[] = [];
  private shockwaves: { x: number; y: number; at: number; s: number }[] = [];
  /** 0 on the ground, 1 in space. */
  private altitude = 0;
  /** How far the ground has dropped below the screen (art px). */
  private groundDrop = 0;
  /** Rockets' climb above their pads (art px). */
  private climb = 0;
  /** Engine power for everyone (0..1.5). */
  private thrust = 0;
  /** Cosmos speed in CSS px/ms and accumulated travel. */
  private speed = 0;
  private travel = 0;
  private liftStart = 0;
  private liftResolve: (() => void) | null = null;
  private quake = 0;
  private flash = 0;
  private baseCss = 0;
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private nextDrifter = 0;
  private nextRock = 0;
  private hills: number[][] = [];

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.resize();
    window.addEventListener('resize', this.onResize);
    this.raf = requestAnimationFrame((ts) => this.frame(ts));
  }

  private onResize = () => this.resize();
  private budget = new FrameBudget(() => this.resize());

  destroy() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
  }

  /** Where the rockets stand, as the CSS y of their bottom edge. */
  setBaseline(cssY: number) {
    this.baseCss = cssY;
  }

  /** Rocket scale in the current layout (2 for small rooms, 1 for big ones). */
  rocketScale(): number {
    const n = this.order.length || 1;
    return n <= 4 && this.W / n > ROCKET_W * 2.4 ? 2 : 1;
  }

  /** True when the fleet is split into a front and a back row. */
  twoRows(): boolean {
    return fleetLayout(this.order.length, this.W).twoRows;
  }

  private isBack(id: string) {
    return inBackRow(this.order.indexOf(id), this.twoRows());
  }

  /** Column centres in CSS px, in rocket order, for aligning name tags. */
  columnsCss(): { id: string; x: number; back: boolean }[] {
    return this.order.map((id) => ({ id, x: (this.rockets.get(id)?.targetX ?? this.W / 2) * this.scale, back: this.isBack(id) }));
  }

  /** A rocket's centre x and top/bottom edges in CSS px this frame. */
  rocketBoxCss(id: string): { x: number; top: number; bottom: number } | null {
    const r = this.rockets.get(id);
    if (!r) return null;
    const p = this.pose(r);
    const h = (ROCKET_H * p.s * p.sy) / 2;
    return { x: p.cx * this.scale, top: (p.cy - h) * this.scale, bottom: (p.cy + h) * this.scale };
  }

  /** Screen position (CSS px) of a rocket's nose this frame, for overlays. */
  rocketNoseCss(id: string): { x: number; y: number } | null {
    const r = this.rockets.get(id);
    if (!r) return null;
    const p = this.pose(r);
    const h = (ROCKET_H * p.s) / 2;
    return { x: (p.cx + Math.sin(p.angle) * h) * this.scale, y: (p.cy - Math.cos(p.angle) * h) * this.scale };
  }

  setRockets(list: SceneRocket[]) {
    const ids = list.map((r) => r.id);
    for (const id of [...this.rockets.keys()]) if (!ids.includes(id)) this.rockets.delete(id);
    this.order = ids;
    list.forEach((r) => {
      const cur = this.rockets.get(r.id);
      const targetX = this.slotX(ids.indexOf(r.id), ids.length);
      if (cur) {
        cur.color = r.color;
        cur.active = r.active;
        cur.targetX = targetX;
        if (!r.out) cur.explodedAt = null;
        cur.out = r.out;
      } else {
        this.rockets.set(r.id, {
          id: r.id,
          color: r.color,
          active: r.active,
          out: r.out,
          x: targetX,
          targetX,
          activeK: r.active ? 1 : 0,
          drop: this.mode === 'ground' && !this.reduced ? 1 : 0,
          hitAt: -1e9,
          boostAt: -1e9,
          explodedAt: null,
          phase: Math.random() * Math.PI * 2,
        });
      }
    });
  }

  setGround() {
    this.finaleAt = -1;
    this.escaped = false;
    this.finaleResolve = null;
    this.mode = 'ground';
    this.altitude = 0;
    this.groundDrop = 0;
    this.climb = 0;
    this.thrust = 0;
    this.speed = 0;
    this.particles = [];
    this.groundFx = [];
    this.drifters = [];
    this.rocks = [];
  }

  setCruise() {
    this.mode = 'cruise';
    this.altitude = 1;
    this.groundDrop = this.H * 2;
    this.climb = this.cruiseClimb();
    this.thrust = 0.75;
    this.speed = CRUISE_SPEED;
  }

  /** Blast off from the pads into space. Resolves when cruising. */
  liftoff(): Promise<void> {
    if (this.reduced) {
      this.setCruise();
      return Promise.resolve();
    }
    this.mode = 'liftoff';
    this.liftStart = this.t;
    return new Promise((resolve) => {
      this.liftResolve = resolve;
    });
  }

  /** A good answer: the rocket surges ahead with a burst of exhaust. */
  boost(id: string) {
    const r = this.rockets.get(id);
    if (!r) return;
    r.boostAt = this.t;
    const n = this.nozzle(r);
    for (let i = 0; i < 22; i++) {
      this.particles.push(
        particle({
          kind: 'fire',
          x: n.x + (Math.random() - 0.5) * 3,
          y: n.y,
          vx: (Math.random() - 0.5) * 0.05,
          vy: 0.04 + Math.random() * 0.08,
          drag: 0.02,
          size: 1.5 + Math.random() * 2,
          grow: 1.8,
          max: 450 + Math.random() * 350,
        }),
      );
    }
    this.shockwaves.push({ x: n.x, y: n.y, at: this.t, s: 0.25 });
  }

  /** Lost a heart: a sharp shudder, a red flash and a few sparks. */
  hit(id: string) {
    const r = this.rockets.get(id);
    if (!r) return;
    r.hitAt = this.t;
    this.quake = Math.max(this.quake, 0.35);
    const p = this.pose(r);
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.04 + Math.random() * 0.08;
      this.particles.push(
        particle({
          kind: 'spark',
          x: p.cx + Math.cos(a) * 3,
          y: p.cy + Math.sin(a) * 3,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          drag: 0.04,
          size: 0.6,
          max: 380 + Math.random() * 250,
          color: '#ff5a6e',
        }),
      );
    }
    for (let i = 0; i < 3; i++) {
      this.particles.push(
        particle({
          kind: 'smoke',
          x: p.cx + (Math.random() - 0.5) * 4,
          y: p.cy,
          vx: (Math.random() - 0.5) * 0.01,
          vy: 0.02,
          size: 2,
          grow: 2,
          max: 900,
          color: '#6e6888',
        }),
      );
    }
  }

  /** Eliminated: overheat, then a flash, shockwave, fireball and debris. */
  explode(id: string) {
    const r = this.rockets.get(id);
    if (!r || r.explodedAt !== null) return;
    r.explodedAt = this.t + OVERHEAT_MS;
    r.out = true;
  }


  /** Points mode: a good answer's planet sweeps past the rocket. */
  flyby(id: string, planet: BodyId, tier: number) {
    const r = this.rockets.get(id);
    if (!r) return;
    const left = r.x > this.W / 2;
    const radius = 10 + tier * 2.6;
    this.drifters.push({
      id: planet,
      x: left ? Math.max(radius * 0.6, r.x - this.W * 0.32) : Math.min(this.W - radius * 0.6, r.x + this.W * 0.32),
      y: -radius - 10,
      r: radius,
      speed: 1.6,
      alpha: 1,
    });
    this.boostK = Math.min(1, 0.55 + tier * 0.06);
  }

  /**
   * The race is over: a black hole opens behind the fleet and swallows every
   * rocket but the winner, who fires everything and escapes. ~7 s.
   */
  finale(winnerId: string | null, hooks: FinaleHooks = {}): Promise<void> {
    this.finaleAt = this.t;
    this.finaleWinner = winnerId ?? '';
    this.finaleHooks = hooks;
    this.swallowed.clear();
    this.falling.clear();
    return new Promise((resolve) => {
      this.finaleResolve = resolve;
    });
  }

  private finaleAt = -1;
  private finaleWinner = '';
  private finaleResolve: (() => void) | null = null;
  private swallowed = new Set<string>();
  private falling = new Set<string>();
  private finaleHooks: FinaleHooks = {};
  private escaped = false;
  private boostK = 0;

  private finaleOrder(id: string) {
    return this.order.filter((x) => x !== this.finaleWinner).indexOf(id);
  }

  /** Time between losers starting to fall, so even 11 of them are gone in ~2 s. */
  private fallGap() {
    const losers = Math.max(1, this.order.length - (this.finaleWinner ? 1 : 0));
    return Math.min(260, 2100 / losers);
  }

  private fallStart(id: string) {
    return 700 + this.finaleOrder(id) * this.fallGap();
  }

  private holePos() {
    return { x: this.W / 2, y: this.H * 1.0 };
  }

  private holeR() {
    const e = this.t - this.finaleAt;
    const max = Math.min(this.W * 0.24, this.H * 0.14);
    const grow = smoother(e / 1600);
    const collapse = 1 - smoother((e - 5300) / 900);
    return max * grow * collapse + Math.sin(this.t * 0.01) * 0.6 * grow * collapse;
  }

  private updateFinale(dt: number) {
    const e = this.t - this.finaleAt;
    const hole = this.holePos();
    // Everything slows as the hole takes hold, then calms after.
    this.speed = lerp(CRUISE_SPEED, 0.08, smoother(e / 1500));
    if (e > 900 && e < 5200) this.quake = Math.max(this.quake, 0.25 + 0.35 * Math.sin(Math.PI * clamp01((e - 900) / 4300)));
    // Debris and light streaming into the hole.
    const R = this.holeR();
    if (R > 2 && e < 5200 && Math.random() < dt * 0.06) {
      const a = Math.PI + Math.random() * Math.PI;
      const d = R * (3 + Math.random() * 2);
      this.particles.push(
        particle({
          kind: 'ember',
          x: hole.x + Math.cos(a) * d,
          y: hole.y + Math.sin(a) * d * 0.6,
          vx: -Math.cos(a) * 0.05 + Math.sin(a) * 0.03,
          vy: -Math.sin(a) * 0.03,
          size: 0.8 + Math.random(),
          max: 1100,
          color: Math.random() < 0.5 ? '#ff9a4a' : '#b98cff',
        }),
      );
    }
    for (const r of this.rockets.values()) {
      if (r.id === this.finaleWinner || this.swallowed.has(r.id)) continue;
      if (!this.falling.has(r.id) && e >= this.fallStart(r.id) && !r.out) {
        this.falling.add(r.id);
        this.finaleHooks.onFall?.(r.id, this.falling.size - 1);
      }
      if (this.pose(r).gone) {
        this.swallowed.add(r.id);
        this.flash = Math.max(this.flash, 0.35);
        this.shockwaves.push({ x: hole.x, y: hole.y - R * 0.3, at: this.t, s: 0.35 });
      }
    }
    const winner = this.rockets.get(this.finaleWinner);
    if (winner && !this.escaped && e > 4200) {
      this.escaped = true;
      this.flash = 0.5;
      const p = this.pose(winner);
      this.shockwaves.push({ x: p.cx, y: p.cy + (ROCKET_H * p.s) / 2, at: this.t, s: 0.5 });
      this.finaleHooks.onEscape?.();
    }
    // Three big engine bursts as the winner pulls free.
    if (winner) for (const at of [3700, 4050, 4400]) if (e >= at && e - dt < at) this.boost(winner.id);
    if (e > 5900 && e - dt <= 5900) {
      this.flash = 0.6;
      this.shockwaves.push({ x: hole.x, y: hole.y, at: this.t, s: 1 });
    }
    if (e >= FINALE_MS && this.finaleResolve) {
      const done = this.finaleResolve;
      this.finaleResolve = null;
      done();
    }
  }

  private drawHole() {
    const { ctx } = this;
    const R = this.holeR();
    if (R < 0.5) return;
    const { x, y } = this.holePos();
    const e = this.t - this.finaleAt;
    glow(ctx, x, y, R * 4.5, '#8a5cff', 0.35);
    glow(ctx, x, y, R * 3, '#ff6a3c', 0.4);
    const disk = (half: 'back' | 'front') => {
      ctx.save();
      ctx.translate(x, y);
      ctx.beginPath();
      if (half === 'back') ctx.rect(-R * 5, -R * 5, R * 10, R * 5);
      else ctx.rect(-R * 5, 0, R * 10, R * 5);
      ctx.clip();
      ctx.scale(1, 0.32);
      const g = ctx.createRadialGradient(0, 0, R * 1.25, 0, 0, R * 3.4);
      g.addColorStop(0, 'rgba(255,250,230,0.95)');
      g.addColorStop(0.15, 'rgba(255,200,110,0.9)');
      g.addColorStop(0.45, 'rgba(255,110,70,0.6)');
      g.addColorStop(0.8, 'rgba(160,60,200,0.25)');
      g.addColorStop(1, 'rgba(100,40,180,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, R * 3.4, 0, Math.PI * 2);
      ctx.arc(0, 0, R * 1.25, 0, Math.PI * 2, true);
      ctx.fill('evenodd');
      // Swirling streaks.
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let i = 0; i < 22; i++) {
        const rr = R * (1.4 + ((i * 0.37) % 1) * 1.9);
        const a = i * 2.4 + (e * 0.004 * R * 1.6) / rr;
        const inBack = Math.sin(a) < 0;
        if ((half === 'back') !== inBack) continue;
        ctx.strokeStyle = `rgba(255,${180 + (i % 3) * 25},140,${0.35 + (i % 4) * 0.12})`;
        ctx.lineWidth = Math.max(0.5, R * 0.07);
        ctx.beginPath();
        ctx.arc(0, 0, rr, a, a + 0.5);
        ctx.stroke();
      }
      ctx.restore();
    };
    disk('back');
    // Lensed ring and the shadow.
    const lens = ctx.createRadialGradient(x, y, R, x, y, R * 1.7);
    lens.addColorStop(0, 'rgba(255,240,210,0.9)');
    lens.addColorStop(0.3, 'rgba(255,170,100,0.45)');
    lens.addColorStop(1, 'rgba(160,60,200,0)');
    ctx.fillStyle = lens;
    ctx.beginPath();
    ctx.arc(x, y, R * 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(x, y, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,230,190,0.9)';
    ctx.lineWidth = Math.max(0.4, R * 0.05);
    ctx.beginPath();
    ctx.arc(x, y, R * 1.03, 0, Math.PI * 2);
    ctx.stroke();
    disk('front');
  }

  // ---------- Layout ----------

  private resize() {
    const fit = fitCanvas(this.canvas);
    this.W = fit.W;
    this.H = fit.H;
    this.scale = fit.scale;
    this.dpr = fit.dpr;
    this.cosmos.resize(fit.cssW, fit.cssH, fit.dpr);
    this.order.forEach((id, i) => {
      const r = this.rockets.get(id);
      if (r) r.x = r.targetX = this.slotX(i, this.order.length);
    });
    // Three hill silhouettes, far to near: [amplitude, base, f1, f2, phase].
    this.hills = [
      [9, 16, 0.045, 0.13, 0.4],
      [6, 9, 0.07, 0.19, 2.1],
      [3, 4, 0.11, 0.31, 4.2],
    ];
    if (this.mode === 'cruise') this.climb = this.cruiseClimb();
  }

  private slotX(i: number, n: number) {
    return (this.W * (i + 0.5)) / Math.max(1, n);
  }

  private groundY() {
    return this.baseCss ? this.baseCss / this.scale : this.H * 0.78;
  }

  private cruiseClimb() {
    return this.H * 0.18;
  }

  /** Rocket centre, tilt and scale for this frame. */
  private pose(r: RocketView) {
    const back = this.isBack(r.id);
    // A back-row rocket steps forward to full size while it is its turn.
    const depth = back ? lerp(BACK_SCALE, 1, smoother(r.activeK)) : 1;
    const s = this.rocketScale() * depth;
    const stagger = back ? ROCKET_H * BACK_LIFT : 0;
    let cy = this.groundY() - (ROCKET_H * s) / 2 - stagger - this.climb;
    let cx = r.x;
    let angle = 0;

    if (this.mode !== 'ground') {
      const sway = this.mode === 'cruise' ? 1 : clamp01((this.t - this.liftStart - 2200) / 1200);
      cy += Math.sin(this.t * 0.0018 + r.phase) * 1.4 * sway;
      cx += Math.sin(this.t * 0.0011 + r.phase * 1.7) * 0.7 * sway;
      angle = Math.sin(this.t * 0.0013 + r.phase) * 0.035 * sway;
      cy -= 5 * smoother(r.activeK);
    }
    // Liftoff rumble while the engines spool up.
    if (this.mode === 'liftoff') {
      const e = this.t - this.liftStart;
      const rumble = Math.sin(Math.PI * clamp01(e / (IGNITE_MS + 600))) * 0.5;
      cx += Math.sin(this.t * 0.07 + r.phase) * rumble * 0.5;
    }
    // Boost surge.
    const since = this.t - r.boostAt;
    if (since < 1000) cy -= Math.sin((since / 1000) * Math.PI) * 12 * (1 - since / 2000);
    // New joiners drop onto their pad.
    if (r.drop > 0) cy -= easeInCubic(r.drop) * this.H * 0.7;
    // Lost a heart: a damped shudder.
    const hs = this.t - r.hitAt;
    if (hs < 800) {
      const k = Math.exp(-hs / 220);
      cx += Math.sin(hs * 0.075) * 2.4 * k * s;
      angle += Math.sin(hs * 0.055) * 0.16 * k;
    }
    // Overheating before an explosion: a growing tremble.
    if (r.explodedAt !== null && this.t < r.explodedAt) {
      const k = 1 - (r.explodedAt - this.t) / OVERHEAT_MS;
      cx += Math.sin(this.t * 0.11) * (0.6 + k * 2.2) * s;
      cy += Math.cos(this.t * 0.13) * k * 1.2 * s;
      angle += Math.sin(this.t * 0.09) * 0.1 * k;
    }
    // Finale: losers spiral into the black hole; the winner breaks free.
    let sx = 1;
    let sy = 1;
    let gone = false;
    let pull = 0;
    if (this.finaleAt >= 0) {
      const e = this.t - this.finaleAt;
      const hole = this.holePos();
      if (r.id === this.finaleWinner) {
        // Glide to centre stage, a little bigger, and hold there against the
        // pull so everyone sees who won; then fire everything and break away.
        const c = smoother((e - 200) / 1500);
        cx = lerp(cx, this.W / 2, c);
        cy = lerp(cy, this.H * 0.46, c);
        angle *= 1 - c;
        const tug = smoother((e - 1200) / 1000) * (1 - smoother((e - 3900) / 300));
        cy += tug * 3 + Math.sin(this.t * 0.09) * tug * 0.8;
        cx += Math.sin(this.t * 0.13) * tug * 0.9;
        sx = sy = 1 + 0.5 * c;
        const go = easeInCubic(clamp01((e - 4200) / 1200));
        cy -= go * (this.H * 0.46 + ROCKET_H * s * 3);
        sy *= 1 + go * 1.6;
        sx *= 1 - go * 0.3;
        gone = e > 5400;
      } else {
        // Everyone else drops out of formation and tumbles into the hole.
        const u = clamp01((e - this.fallStart(r.id)) / 1700);
        pull = u;
        if (u > 0) {
          const k = easeInCubic(u);
          const lurch = Math.sin(Math.min(1, u * 4) * Math.PI) * 3 * (1 - u);
          cx = lerp(cx, hole.x + (cx - hole.x) * 0.12, k) + Math.sin(u * 8 + r.phase) * 1.5 * (1 - u);
          cy = lerp(cy - lurch, hole.y, k);
          angle += (r.phase > Math.PI ? 1 : -1) * k * 6.5;
          const shrink = 1 - smoother((u - 0.5) / 0.5) * 0.92;
          sx = shrink;
          sy = shrink;
        }
        gone = u >= 1;
      }
    }
    return { cx, cy, angle, s, sx, sy, gone, pull };
  }

  private nozzle(r: RocketView) {
    const p = this.pose(r);
    const h = (ROCKET_H * p.s) / 2;
    return { x: p.cx - Math.sin(p.angle) * h, y: p.cy + Math.cos(p.angle) * h, angle: p.angle, s: p.s };
  }

  // ---------- Frame ----------

  private frame(ts: number) {
    if (this.last) this.budget.tick(ts - this.last);
    const dt = this.last ? Math.min(50, ts - this.last) : 16;
    this.last = ts;
    this.t += dt;
    this.update(dt);
    this.travel += (this.speed + this.boostK * 1.1) * dt + dt * 0.01;
    const view = { travel: this.travel, speed: this.speed + this.boostK * 1.1, visibility: 0.45 + 0.55 * this.altitude };
    this.cosmos.update(dt, view);
    this.draw(view);
    this.raf = requestAnimationFrame((n) => this.frame(n));
  }

  private update(dt: number) {
    if (this.finaleAt >= 0) this.updateFinale(dt);
    this.boostK = Math.max(0, this.boostK - dt * 0.0006);
    for (const r of this.rockets.values()) {
      r.x += (r.targetX - r.x) * (1 - Math.pow(0.99, dt));
      r.activeK += ((r.active ? 1 : 0) - r.activeK) * (1 - Math.pow(0.994, dt));
      if (r.drop > 0) r.drop = Math.max(0, r.drop - dt * 0.0018);
      if (r.explodedAt !== null && this.t >= r.explodedAt && this.t - dt < r.explodedAt) this.burst(r);
    }

    if (this.mode === 'liftoff') this.updateLiftoff(dt);
    else if (this.mode === 'ground') {
      this.thrust = 0;
      this.speed = 0;
    }

    this.emitExhaust(dt);
    this.particles = stepParticles(this.particles, dt);
    this.groundFx = stepParticles(this.groundFx, dt);

    // Distant planets and the odd asteroid drift past while cruising.
    const flow = (this.speed / this.scale) * 0.6;
    if (this.mode === 'cruise' && this.t > this.nextDrifter) {
      const ids = DESTINATIONS.map((d) => d.id);
      const id = ids[Math.floor(Math.random() * ids.length)]!;
      const left = Math.random() < 0.5;
      this.drifters.push({
        id,
        x: left ? this.W * (0.08 + Math.random() * 0.18) : this.W * (0.74 + Math.random() * 0.18),
        y: -40,
        r: 4 + Math.random() * 6,
        speed: 0.25 + Math.random() * 0.3,
      });
      this.nextDrifter = this.t + 8000 + Math.random() * 8000;
    }
    this.drifters = this.drifters.filter((d) => {
      d.y += d.speed * flow * dt;
      return d.y < this.H + 60;
    });
    if (this.mode === 'cruise' && this.t > this.nextRock) {
      const count = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < count; i++) {
        this.rocks.push({
          x: Math.random() * this.W,
          y: -10 - Math.random() * 30,
          r: 1 + Math.random() * 2.5,
          vy: flow * (1.6 + Math.random()),
          vx: (Math.random() - 0.5) * 0.01,
          rot: Math.random() * 6,
          spin: (Math.random() - 0.5) * 0.004,
          shade: Math.random(),
        });
      }
      this.nextRock = this.t + 3500 + Math.random() * 6000;
    }
    this.rocks = this.rocks.filter((k) => {
      k.y += k.vy * dt;
      k.x += k.vx * dt;
      k.rot += k.spin * dt;
      return k.y < this.H + 10;
    });

    this.quake = Math.max(0, this.quake - dt * 0.0016);
    this.flash = Math.max(0, this.flash - dt * 0.0045);
  }

  private updateLiftoff(dt: number) {
    const e = this.t - this.liftStart;
    // Engines spool up, then the stack climbs and the ground falls away.
    this.thrust = lerp(0, 1.25, easeInCubic(clamp01(e / IGNITE_MS)));
    if (e > 2400) this.thrust = lerp(1.25, 0.75, smoother((e - 2400) / 1200));
    const rise = easeOutBack(smoother((e - 650) / 2700), 1.1);
    this.climb = rise * this.cruiseClimb();
    this.groundDrop = easeInCubic(clamp01((e - 800) / 1700)) * this.H * 1.4;
    this.altitude = smoother((e - 900) / 2000);
    const peak = 1.7;
    if (e < 2300) this.speed = peak * easeInCubic(clamp01((e - 700) / 1600));
    else this.speed = lerp(peak, CRUISE_SPEED, easeOutCubic(clamp01((e - 2300) / 1300)));
    if (e < IGNITE_MS + 700) this.quake = Math.max(this.quake, 0.5 * Math.sin(Math.PI * clamp01(e / (IGNITE_MS + 700))));
    void dt;
    if (e >= LIFTOFF_MS) {
      this.mode = 'cruise';
      this.altitude = 1;
      this.climb = this.cruiseClimb();
      this.speed = CRUISE_SPEED;
      this.thrust = 0.75;
      const done = this.liftResolve;
      this.liftResolve = null;
      done?.();
    }
  }

  private emitExhaust(dt: number) {
    if (this.mode === 'ground') return;
    const e = this.t - this.liftStart;
    const flow = this.speed / this.scale;
    for (const r of this.rockets.values()) {
      if (r.out && (r.explodedAt === null || this.t >= r.explodedAt)) continue;
      if (this.finaleAt >= 0 && this.pose(r).gone) continue;
      const n = this.nozzle(r);
      // Billowing smoke from the pad during ignition and the first climb.
      if (this.mode === 'liftoff' && e < 1900) {
        const rate = dt * 0.05 * Math.min(1, e / 400);
        for (let i = 0; i < rate; i++) {
          if (Math.random() > rate - i) break;
          const side = Math.random() < 0.5 ? -1 : 1;
          this.groundFx.push(
            particle({
              kind: 'smoke',
              x: r.x + side * Math.random() * 4,
              y: this.groundY() - 1.5,
              vx: side * (0.015 + Math.random() * 0.05),
              vy: -0.004 - Math.random() * 0.012,
              drag: 0.012,
              size: 3 + Math.random() * 4,
              grow: 2.6,
              max: 1800 + Math.random() * 1400,
              color: Math.random() < 0.5 ? '#ddd8ee' : '#aaa4c8',
            }),
          );
        }
      }
      // Fiery trail streaming behind.
      const boosting = this.t - r.boostAt < 700;
      if (Math.random() < (boosting ? 1 : 0.7)) {
        this.particles.push(
          particle({
            kind: 'fire',
            x: n.x + (Math.random() - 0.5) * 1.5 * n.s,
            y: n.y + 1,
            vx: -Math.sin(n.angle) * 0.03,
            vy: 0.035 + flow * 0.9,
            size: (0.9 + Math.random() * 0.8) * n.s,
            grow: 1.4,
            max: 260 + Math.random() * 220,
          }),
        );
      }
      // Overheating rockets leak embers.
      if (r.explodedAt !== null && this.t < r.explodedAt && Math.random() < 0.6) {
        const p = this.pose(r);
        this.particles.push(
          particle({
            kind: 'ember',
            x: p.cx + (Math.random() - 0.5) * ROCKET_W * p.s * 0.6,
            y: p.cy + (Math.random() - 0.5) * ROCKET_H * p.s * 0.6,
            vx: (Math.random() - 0.5) * 0.03,
            vy: 0.02 + flow * 0.5,
            size: 1 + Math.random(),
            max: 500,
            color: FIRE[Math.floor(Math.random() * 3) + 1]!,
          }),
        );
      }
    }
  }

  private burst(r: RocketView) {
    const p = this.pose(r);
    const { cx, cy, s } = p;
    this.flash = 0.9;
    this.quake = 1.2;
    const add = (o: Parameters<typeof particle>[0]) => this.particles.push(particle(o));
    // Fireball.
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.01 + Math.random() * 0.06;
      add({
        kind: 'fire',
        x: cx,
        y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        drag: 0.03,
        size: (2.5 + Math.random() * 3) * s,
        grow: 1.8,
        max: 600 + Math.random() * 700,
      });
    }
    // Sparks.
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.05 + Math.random() * 0.17;
      add({
        kind: 'spark',
        x: cx,
        y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        drag: 0.025,
        gravity: 0.00004,
        size: 0.5 + Math.random() * 0.6,
        max: 500 + Math.random() * 800,
        color: FIRE[Math.floor(Math.random() * FIRE.length)]!,
      });
    }
    // Debris in the rocket's own colours.
    const pal = rocketColor(r.color);
    const chunk = ['#f4f6ff', '#b9c2dd', pal.main, pal.dark, '#3fd0ff', pal.main];
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.03 + Math.random() * 0.08;
      add({
        kind: 'debris',
        x: cx + Math.cos(a) * 2,
        y: cy + Math.sin(a) * 2,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 0.02,
        drag: 0.006,
        gravity: 0.00005,
        size: (1.2 + Math.random() * 1.8) * s,
        spin: (Math.random() - 0.5) * 0.03,
        max: 1500 + Math.random() * 900,
        color: chunk[i % chunk.length]!,
      });
    }
    // Lingering smoke.
    for (let i = 0; i < 22; i++) {
      add({
        kind: 'smoke',
        x: cx + (Math.random() - 0.5) * 10 * s,
        y: cy + (Math.random() - 0.5) * 10 * s,
        vx: (Math.random() - 0.5) * 0.015,
        vy: 0.008 + Math.random() * 0.02,
        size: (3 + Math.random() * 4) * s,
        grow: 1.6,
        max: 2200 + Math.random() * 1400,
        color: Math.random() < 0.5 ? '#3e3954' : '#5f5978',
      });
    }
    this.shockwaves.push({ x: cx, y: cy, at: this.t, s: 1 });
    this.shockwaves.push({ x: cx, y: cy, at: this.t + 130, s: 0.6 });
    this.fireballs.push({ x: cx, y: cy, at: this.t, s });
  }

  private fireballs: { x: number; y: number; at: number; s: number }[] = [];

  // ---------- Drawing ----------

  private draw(view: { travel: number; speed: number; visibility: number }) {
    const { ctx, W, H } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.cosmos.draw(ctx, view);

    const k = this.scale * this.dpr;
    const qx = this.quake ? (Math.sin(this.t * 0.083) + Math.sin(this.t * 0.21) * 0.5) * this.quake * 1.4 : 0;
    const qy = this.quake ? Math.cos(this.t * 0.097) * this.quake * 1.1 : 0;
    ctx.setTransform(k, 0, 0, k, qx * k, qy * k);
    ctx.imageSmoothingEnabled = false;

    this.drawSky();
    for (const d of this.drifters) drawPlanet(ctx, d.id, d.x, d.y, d.r, k, d.alpha ?? 0.7);
    if (this.finaleAt >= 0) this.drawHole();
    this.drawRocks();
    this.drawGround();
    this.drawSpeedLines();

    for (const p of this.particles) if (p.kind === 'smoke') drawParticle(ctx, p);
    for (const p of this.particles) if (p.kind === 'fire') drawParticle(ctx, p);

    for (const id of this.drawOrder()) {
      const r = this.rockets.get(id);
      if (!r) continue;
      const exploded = r.explodedAt !== null && this.t >= r.explodedAt;
      if (exploded || (r.out && r.explodedAt === null)) continue;
      if (this.finaleAt >= 0 && this.pose(r).gone) continue;
      this.drawRocket(r);
    }

    this.drawFireballs();
    this.drawShockwaves();
    for (const p of this.particles) if (p.kind !== 'smoke' && p.kind !== 'fire') drawParticle(ctx, p);

    ctx.setTransform(k, 0, 0, k, 0, 0);
    if (this.flash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = this.flash * this.flash * 0.7;
      ctx.fillStyle = '#ffe8d0';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** Back row first, then the front row, and whoever's turn it is on top. */
  private drawOrder(): string[] {
    const rank = (id: string) => {
      const r = this.rockets.get(id);
      if (this.finaleAt >= 0 && id === this.finaleWinner) return 3;
      if (r && r.activeK > 0.5) return 2;
      return this.isBack(id) ? 0 : 1;
    };
    return [...this.order].sort((a, b) => rank(a) - rank(b));
  }

  private drawRocket(r: RocketView) {
    const { ctx } = this;
    const p = this.pose(r);
    const n = this.nozzle(r);
    const pal = rocketColor(r.color);
    const flameOn = this.mode !== 'ground' || r.active;
    const boosting = this.t - r.boostAt < 700;

    if (r.activeK > 0.02 && this.mode !== 'liftoff' && this.finaleAt < 0) this.drawActiveRing(p.cx, n.y, p.s, pal.main, r.activeK);
    if (flameOn) {
      const power = this.mode === 'ground' ? 0.3 : boosting ? 1.8 : this.thrust + 0.25 * r.activeK;
      plume(ctx, n.x, n.y - 0.6 * p.s, n.angle, 4.2 * p.s, power, this.t, r.phase);
    }
    if (r.explodedAt !== null) {
      const k = 1 - Math.max(0, r.explodedAt - this.t) / OVERHEAT_MS;
      glow(ctx, p.cx, p.cy, (8 + k * 20) * p.s, '#ff7a3c', 0.25 + k * 0.5);
    }

    const sprite = playerRocket(r.color);
    ctx.save();
    ctx.translate(p.cx, p.cy);
    ctx.rotate(p.angle);
    ctx.scale(p.sx, p.sy);
    const w = ROCKET_W * p.s;
    const h = ROCKET_H * p.s;
    ctx.drawImage(sprite, -w / 2, -h / 2, w, h);
    // Back-row rockets sit in a little haze, like they are further away.
    if (this.isBack(r.id) && r.activeK < 0.98 && this.finaleAt < 0) {
      ctx.globalAlpha = 0.32 * (1 - r.activeK);
      ctx.drawImage(tinted(sprite, `r${r.color}`, '#1b1446'), -w / 2, -h / 2, w, h);
      ctx.globalAlpha = 1;
    }
    if (p.pull > 0) {
      ctx.globalAlpha = Math.min(0.85, p.pull * 1.4);
      ctx.drawImage(tinted(sprite, `r${r.color}`, '#9b5cff'), -w / 2, -h / 2, w, h);
      ctx.globalAlpha = 1;
    }
    // Red flash after losing a heart.
    const hs = this.t - r.hitAt;
    if (hs < 700) {
      ctx.globalAlpha = 0.7 * Math.exp(-hs / 200);
      ctx.drawImage(tinted(sprite, `r${r.color}`, '#ff2e5b'), -w / 2, -h / 2, w, h);
    }
    // Glowing hot before blowing up.
    if (r.explodedAt !== null && this.t < r.explodedAt) {
      const k = 1 - (r.explodedAt - this.t) / OVERHEAT_MS;
      ctx.globalAlpha = 0.15 + 0.75 * k * k;
      ctx.drawImage(tinted(sprite, `r${r.color}`, k > 0.7 ? '#fff1c8' : '#ff8a3c'), -w / 2, -h / 2, w, h);
    }
    ctx.restore();
  }

  private drawSky() {
    const { ctx, W, H } = this;
    // A dusk sky over the cosmos that fades out as we climb.
    const a = 1 - this.altitude;
    if (a <= 0.001) return;
    const shift = this.groundDrop;
    const g = ctx.createLinearGradient(0, shift - H * 0.1, 0, H + shift);
    g.addColorStop(0, `rgba(18, 12, 54, ${a * 0.35})`);
    g.addColorStop(0.45, `rgba(70, 38, 130, ${a * 0.7})`);
    g.addColorStop(0.68, `rgba(170, 70, 150, ${a * 0.85})`);
    g.addColorStop(0.8, `rgba(255, 128, 140, ${a * 0.95})`);
    g.addColorStop(0.9, `rgba(255, 188, 140, ${a})`);
    ctx.fillStyle = g;
    ctx.fillRect(-10, -10, W + 20, H + 20);
    // Low sun glow on the horizon.
    glow(ctx, W * 0.5, this.groundY() + shift, W * 0.7, '#ffb38a', 0.45 * a);
  }

  private drawGround() {
    const { ctx, W, H } = this;
    const gy = this.groundY() + this.groundDrop;
    if (gy - 30 > H) return;

    // Hills, far to near, with a soft rim of dusk light.
    const cols = ['#4b2f7e', '#31205f', '#20153f'];
    this.hills.forEach(([amp, base, f1, f2, ph], li) => {
      ctx.fillStyle = cols[li]!;
      ctx.beginPath();
      ctx.moveTo(-2, gy + 1);
      for (let x = -2; x <= W + 2; x += 1.5) {
        const y = gy - base! - amp! * (Math.sin(x * f1! + ph!) * 0.6 + Math.sin(x * f2! + ph! * 2) * 0.4);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W + 2, gy + 1);
      ctx.closePath();
      ctx.fill();
      if (li === 1) {
        // Twinkling base lights on the middle ridge.
        for (let i = 0; i < 7; i++) {
          const x = ((i * 53.7 + 17) % 1) * 0 + (W * (i + 0.5)) / 7 + Math.sin(i * 9) * 6;
          const y = gy - base! * 0.55 - amp! * 0.2 * Math.sin(x * f1! + ph!);
          const on = 0.55 + 0.45 * Math.sin(this.t * 0.003 + i * 2.1);
          glow(ctx, x, y, 2.4, i % 3 ? '#ffd28a' : '#7fe8ff', 0.7 * on);
        }
      }
    });

    // Ground plane.
    const gg = ctx.createLinearGradient(0, gy, 0, gy + 60);
    gg.addColorStop(0, '#2a1d5c');
    gg.addColorStop(1, '#0b0820');
    ctx.fillStyle = gg;
    ctx.fillRect(-2, gy, W + 4, H - gy + 80);
    ctx.fillStyle = 'rgba(255,170,150,0.35)';
    ctx.fillRect(-2, gy, W + 4, 0.5);

    // Ground-level smoke sits behind the pads.
    ctx.save();
    ctx.translate(0, this.groundDrop);
    for (const p of this.groundFx) drawParticle(ctx, p);
    ctx.restore();

    // Launch pads.
    for (const id of this.drawOrder()) {
      const r = this.rockets.get(id);
      if (!r) continue;
      const back = this.isBack(id);
      const s = this.rocketScale() * (back ? BACK_SCALE : 1);
      const py = gy - (back ? ROCKET_H * BACK_LIFT : 0);
      const w = ROCKET_W * s * 1.35;
      const x = r.x - w / 2;
      const pal = rocketColor(r.color);
      // Gantry tower beside the rocket.
      const tx = r.x + (ROCKET_W * s) / 2 + 1.2;
      const th = ROCKET_H * s * 0.85;
      ctx.fillStyle = '#3f3a66';
      ctx.fillRect(tx, py - th, 1.4 * s, th);
      ctx.strokeStyle = '#5d588c';
      ctx.lineWidth = 0.3;
      ctx.beginPath();
      for (let y = py - th; y < py - 1; y += 1.6 * s) {
        ctx.moveTo(tx, y);
        ctx.lineTo(tx + 1.4 * s, y + 1.6 * s);
      }
      ctx.stroke();
      // Platform.
      const pg = ctx.createLinearGradient(0, py - 2, 0, py);
      pg.addColorStop(0, '#b4b0d4');
      pg.addColorStop(1, '#5d5982');
      ctx.fillStyle = pg;
      ctx.fillRect(x, py - 2, w, 2);
      ctx.fillStyle = '#3f3b60';
      ctx.fillRect(x + 1, py, 1.5, 2.5);
      ctx.fillRect(x + w - 2.5, py, 1.5, 2.5);
      // Beacon in the player's colour.
      const on = 0.5 + 0.5 * Math.sin(this.t * 0.005 + r.phase);
      ctx.fillStyle = pal.main;
      ctx.fillRect(tx + 0.2, py - th - 1, 1, 1);
      glow(ctx, tx + 0.7, py - th - 0.5, 5, pal.main, 0.6 * on);
      glow(ctx, r.x, py - 1, w * 0.6, pal.main, 0.12 + 0.1 * on);
    }
  }

  private drawRocks() {
    const { ctx } = this;
    for (const k of this.rocks) {
      ctx.save();
      ctx.translate(k.x, k.y);
      ctx.rotate(k.rot);
      const g = ctx.createRadialGradient(-k.r * 0.4, -k.r * 0.4, 0, 0, 0, k.r);
      const base = 70 + Math.round(k.shade * 50);
      g.addColorStop(0, `rgb(${base + 70},${base + 60},${base + 80})`);
      g.addColorStop(1, `rgb(${base * 0.4},${base * 0.35},${base * 0.5})`);
      ctx.fillStyle = g;
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const rr = k.r * (0.75 + 0.25 * Math.sin(i * 2.7 + k.shade * 9));
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  /** Light streaks rushing past during the climb. */
  private drawSpeedLines() {
    if (this.speed < 0.9) return;
    const { ctx, W, H } = this;
    const k = clamp01((this.speed - 0.9) / 0.8);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const x = ((i * 0.6180339 + 0.13) % 1) * W;
      const cyc = (this.t * 0.0016 * (1 + (i % 5) * 0.25) + i * 0.37) % 1;
      const y = cyc * (H + 60) - 30;
      const len = 10 + 30 * k;
      const g = ctx.createLinearGradient(x, y - len, x, y);
      g.addColorStop(0, 'rgba(160,220,255,0)');
      g.addColorStop(1, `rgba(200,240,255,${0.35 * k})`);
      ctx.strokeStyle = g;
      ctx.lineWidth = 0.35 + (i % 3) * 0.2;
      ctx.beginPath();
      ctx.moveTo(x, y - len);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawActiveRing(cx: number, bottom: number, s: number, color: string, k: number) {
    const { ctx } = this;
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 0.006);
    const a = smoother(k);
    glow(ctx, cx, bottom - (ROCKET_H * s) / 2, 16 * s, color, (0.14 + pulse * 0.12) * a);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.6;
    const rx = 8 * s + pulse * 1.5;
    for (let ring = 0; ring < 2; ring++) {
      ctx.globalAlpha = (ring ? 0.25 : 0.7) * a * (0.6 + 0.4 * pulse);
      ctx.beginPath();
      ctx.ellipse(cx, bottom + 3, rx + ring * 3, (rx + ring * 3) * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawFireballs() {
    const { ctx } = this;
    this.fireballs = this.fireballs.filter((f) => this.t - f.at < 900);
    for (const f of this.fireballs) {
      const k = (this.t - f.at) / 900;
      const r = (6 + easeOutCubic(Math.min(1, k * 2.2)) * 22) * f.s;
      glow(ctx, f.x, f.y, r * 1.6, '#ff5a2a', 0.55 * (1 - k));
      glow(ctx, f.x, f.y, r, '#ffc24a', 0.8 * (1 - k) * (1 - k));
      glow(ctx, f.x, f.y, r * 0.5, '#ffffff', Math.max(0, 1 - k * 2.5));
    }
  }

  private drawShockwaves() {
    const { ctx, W, H } = this;
    this.shockwaves = this.shockwaves.filter((w) => this.t - w.at < 950);
    for (const w of this.shockwaves) {
      const e = this.t - w.at;
      if (e < 0) continue;
      const k = e / 950;
      const rad = 3 + easeOutCubic(k) * Math.max(W, H) * 0.55 * w.s;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (1 - k) * (1 - k) * Math.min(1, w.s + 0.3);
      ctx.strokeStyle = k < 0.25 ? '#ffffff' : '#ffc070';
      ctx.lineWidth = Math.max(0.3, (1 - k) * 3 * w.s);
      ctx.shadowColor = '#ff9a4a';
      ctx.shadowBlur = 12 * this.dpr;
      ctx.beginPath();
      ctx.ellipse(w.x, w.y, rad, rad * 0.92, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}
