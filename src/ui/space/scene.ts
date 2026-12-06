// The background space scene: one low-resolution canvas, scaled up with
// crisp pixels, that shows a parallax starfield, Earth with the rocket on
// its pad, and the launch out to a destination planet.

import { DESTINATIONS, type DestinationId } from '../../core/scoring';
import { BODY_COLOR, bodySprite, drawFlame, rocketSprite, type BodyId } from './pixels';

type Mode = 'drift' | 'pad' | 'launch' | 'parked' | 'abort';

interface Star {
  x: number;
  y: number;
  z: number;
  phase: number;
  color: string;
  bright: boolean;
}

export interface LaunchOptions {
  /** Index into DESTINATIONS, or -1 for an invalid answer (failed launch). */
  destination: number;
  /** Called as the rocket passes each body, with its id. */
  onPass?: (id: DestinationId) => void;
}

const BODY_SCALE: Record<BodyId, number> = {
  earth: 1,
  moon: 0.7,
  mercury: 0.55,
  venus: 0.85,
  mars: 0.7,
  jupiter: 1.35,
  saturn: 1.1,
  uranus: 0.95,
  neptune: 0.95,
  pluto: 0.5,
};

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

export class SpaceScene {
  private ctx: CanvasRenderingContext2D;
  private W = 0;
  private H = 0;
  private stars: Star[] = [];
  private mode: Mode = 'drift';
  private camY = 0;
  private lastCamY = 0;
  private drift = 0;
  private t = 0;
  private last = 0;
  private raf = 0;
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Launch state
  private launchStart = 0;
  private launchDur = 0;
  private dest = -1;
  private camTarget = 0;
  private rocketY = 0;
  private rocketPower = 0;
  private passed = -1;
  private resolveLaunch: (() => void) | null = null;
  private onPass?: (id: DestinationId) => void;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.raf = requestAnimationFrame((ts) => this.frame(ts));
  }

  destroy() {
    cancelAnimationFrame(this.raf);
  }

  /** Free-floating stars (start and results screens). */
  setDrift() {
    this.mode = 'drift';
    this.camY = 0;
  }

  /** Earth at the bottom with the rocket ready on the pad. */
  setPad() {
    this.mode = 'pad';
    this.camY = 0;
    this.rocketY = this.padY();
    this.rocketPower = 0;
  }

  /** Fly to a destination; resolves when the rocket arrives (or falls back). */
  launch(opts: LaunchOptions): Promise<void> {
    this.finishLaunch();
    this.dest = opts.destination;
    this.onPass = opts.onPass;
    this.passed = -1;
    this.launchStart = this.t;
    this.rocketY = this.padY();
    if (opts.destination < 0) {
      this.mode = 'abort';
      this.launchDur = 1800;
    } else {
      this.mode = 'launch';
      this.launchDur = 1300 + 420 * (opts.destination + 1);
      this.camTarget = this.bodyWorldY(opts.destination) - this.H * 0.22;
    }
    if (this.reduced) this.launchDur = 1;
    return new Promise((resolve) => {
      this.resolveLaunch = resolve;
    });
  }

  /** Jump to the end of the current launch (tap to skip). */
  skip() {
    if (this.mode === 'launch' || this.mode === 'abort') this.launchStart = this.t - this.launchDur;
  }

  // ---------- Layout ----------

  private resize() {
    const scale = window.innerWidth >= 720 ? 4 : 3;
    this.W = Math.ceil(window.innerWidth / scale);
    this.H = Math.ceil(window.innerHeight / scale);
    this.canvas.width = this.W;
    this.canvas.height = this.H;
    this.ctx.imageSmoothingEnabled = false;
    const count = Math.round((this.W * this.H) / 55);
    const colors = ['#ffffff', '#cfe3ff', '#ffe9c7', '#ffc2e6', '#b7fff3'];
    this.stars = Array.from({ length: count }, () => {
      const z = 1 + Math.floor(Math.random() * 3);
      return {
        x: Math.random(),
        y: Math.random(),
        z,
        phase: Math.random() * Math.PI * 2,
        color: colors[Math.floor(Math.random() * colors.length)]!,
        bright: Math.random() < 0.05,
      };
    });
    if (this.mode === 'pad') this.rocketY = this.padY();
  }

  private earthR() {
    return Math.round(Math.max(this.W * 0.9, 90));
  }
  /** Earth's center in world space (below the bottom edge). */
  private earthY() {
    // Earth's horizon sits about 72% of the way down the screen.
    return Math.round(this.H * 0.72) + this.earthR();
  }
  private padY() {
    return this.earthY() - this.earthR() - rocketSprite().height + 1;
  }
  private bodyWorldY(i: number) {
    const spacing = Math.max(this.H * 0.75, 150);
    return this.earthY() - this.earthR() - spacing * (i + 1);
  }
  private bodyX(i: number) {
    if (i === this.dest && this.mode !== 'abort') return this.W / 2;
    return i % 2 === 0 ? this.W * 0.24 : this.W * 0.76;
  }
  private bodyR(id: BodyId, isDest: boolean) {
    const base = isDest ? Math.min(this.W * 0.2, 30) : Math.min(this.W * 0.1, 14);
    return Math.max(4, Math.round(base * BODY_SCALE[id]));
  }

  // ---------- Frame ----------

  private frame(ts: number) {
    const dt = this.last ? Math.min(50, ts - this.last) : 16;
    this.last = ts;
    this.t += dt;
    this.update(dt);
    this.draw();
    this.raf = requestAnimationFrame((n) => this.frame(n));
  }

  private update(dt: number) {
    this.lastCamY = this.camY;
    this.drift += dt * 0.004;
    const p = Math.min(1, (this.t - this.launchStart) / this.launchDur);

    if (this.mode === 'launch') {
      const lift = easeOut(Math.min(1, p / 0.3));
      const targetRocket = this.H * 0.41;
      this.rocketY = this.padY() + (targetRocket - this.padY()) * lift;
      this.camY = this.camTarget * easeInOut(p);
      this.rocketPower = p < 0.85 ? 1 : 1 - (p - 0.85) / 0.15 * 0.7;
      // Which body is the rocket passing?
      for (let i = this.passed + 1; i <= this.dest; i++) {
        if (this.bodyWorldY(i) - this.camY > this.rocketY - 4) {
          this.passed = i;
          this.onPass?.(DESTINATIONS[i]!.id);
        } else break;
      }
      if (p >= 1) {
        this.mode = 'parked';
        this.finishLaunch();
      }
    } else if (this.mode === 'abort') {
      const up = this.H * 0.14;
      if (p < 0.4) {
        this.rocketY = this.padY() - up * easeOut(p / 0.4);
        this.rocketPower = 0.8 * (Math.sin(this.t * 0.06) > -0.3 ? 1 : 0);
      } else {
        const q = (p - 0.4) / 0.6;
        this.rocketY = this.padY() - up * (1 - q * q);
        this.rocketPower = 0;
      }
      if (p >= 1) {
        this.rocketY = this.padY();
        this.mode = 'pad';
        this.finishLaunch();
      }
    } else if (this.mode === 'parked') {
      this.rocketPower = 0.25;
    }
  }

  private finishLaunch() {
    const r = this.resolveLaunch;
    this.resolveLaunch = null;
    r?.();
  }

  private draw() {
    const { ctx, W, H } = this;
    ctx.clearRect(0, 0, W, H);

    // Stars with parallax and speed streaks.
    const vel = this.camY - this.lastCamY;
    for (const s of this.stars) {
      const yOff = (this.camY / (s.z * 2) - this.drift / s.z) % H;
      let y = (s.y * H - yOff) % H;
      if (y < 0) y += H;
      const x = Math.floor(s.x * W);
      const tw = 0.55 + 0.45 * Math.sin(this.t * 0.003 * (4 - s.z) + s.phase);
      ctx.globalAlpha = (0.35 + 0.65 / s.z) * tw;
      ctx.fillStyle = s.color;
      const streak = Math.min(16, Math.abs(vel) / s.z);
      if (streak > 1.2) {
        ctx.fillRect(x, Math.floor(y), 1, Math.ceil(streak));
      } else {
        ctx.fillRect(x, Math.floor(y), 1, 1);
        if (s.bright && s.z === 1) {
          ctx.globalAlpha *= 0.6;
          ctx.fillRect(x - 1, Math.floor(y), 3, 1);
          ctx.fillRect(x, Math.floor(y) - 1, 1, 3);
        }
      }
    }
    ctx.globalAlpha = 1;

    if (this.mode === 'drift') return;

    // Planets on the way (only during/after a launch).
    if (this.mode === 'launch' || this.mode === 'parked') {
      for (let i = 0; i <= this.dest; i++) {
        const id = DESTINATIONS[i]!.id;
        const isDest = i === this.dest;
        const sy = this.bodyWorldY(i) - this.camY;
        const r = this.bodyR(id, isDest);
        if (sy < -r * 3 || sy > H + r * 3) continue;
        this.drawBody(id, this.bodyX(i), sy, r);
        if (isDest && this.mode === 'parked') {
          this.drawHalo(this.bodyX(i), sy, bodySprite(id, r).width / 2, BODY_COLOR[id]);
        }
      }
    }

    // Earth.
    const ey = this.earthY() - this.camY;
    const er = this.earthR();
    if (ey - er * 1.2 < H) this.drawBody('earth', W / 2, ey, er);

    // Rocket.
    const rocket = rocketSprite();
    const bob = this.mode === 'parked' ? Math.round(Math.sin(this.t * 0.004)) : 0;
    const shake = this.mode === 'launch' && this.t - this.launchStart < 500 ? Math.round(Math.random() - 0.5) : 0;
    const rx = Math.round(W / 2 - rocket.width / 2) + shake;
    const ry = Math.round(this.rocketY) + bob;
    drawFlame(ctx, W / 2 + shake, ry + rocket.height, this.rocketPower, this.t);
    ctx.drawImage(rocket, rx, ry);

    // Smoke puff on a failed launch landing.
    if (this.mode === 'pad' && this.t - this.launchStart < 2600 && this.t - this.launchStart > 1800) {
      const k = (this.t - this.launchStart - 1800) / 800;
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = '#c9c6d6';
      for (let i = -3; i <= 3; i++) {
        ctx.fillRect(Math.round(W / 2 + i * (3 + k * 6)), Math.round(this.padY() + rocket.height - k * 4), 2, 2);
      }
      ctx.globalAlpha = 1;
    }
  }

  private drawBody(id: BodyId, x: number, y: number, r: number) {
    const s = bodySprite(id, r);
    this.ctx.drawImage(s, Math.round(x - s.width / 2), Math.round(y - s.height / 2));
  }

  private drawHalo(x: number, y: number, r: number, color: string) {
    const { ctx } = this;
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 0.004);
    ctx.fillStyle = color;
    const n = 20;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + this.t * 0.0006;
      const rr = r + 2 + pulse * 2;
      ctx.globalAlpha = 0.5 + 0.5 * pulse;
      ctx.fillRect(Math.round(x + Math.cos(a) * rr), Math.round(y + Math.sin(a) * rr * 0.98), 1, 1);
    }
    ctx.globalAlpha = 1;
  }
}
