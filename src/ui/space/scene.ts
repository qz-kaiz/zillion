// The solo space scene. A high-detail cosmos backdrop with Earth and the
// rocket on its pad; launching lifts off with a smooth ignition and climb,
// flies past each planet and eases into orbit around the destination.
// Starting the next question flies the rocket home for a powered landing.
//
// Everything is drawn at device resolution. The rocket stays pixel art but
// moves and rotates at sub-pixel precision.

import { DESTINATIONS, type DestinationId } from '../../core/scoring';
import { Cosmos } from './cosmos';
import { FrameBudget } from './quality';
import {
  clamp01,
  drawParticle,
  easeInCubic,
  easeInOutSine,
  easeOutCubic,
  fitCanvas,
  glow,
  hermite,
  lerp,
  particle,
  plume,
  smoother,
  stepParticles,
  type Particle,
} from './fx';
import { BODY_COLOR, rocketSprite, type BodyId } from './pixels';
import { drawEarth, prepareEarth } from './earth';
import { drawPlanet } from './planets';
import { TowBox } from './towBox';

type Mode = 'drift' | 'pad' | 'launch' | 'orbit' | 'abort' | 'return';

export interface LaunchOptions {
  /** Index into DESTINATIONS, or -1 for an invalid answer (failed launch). */
  destination: number;
  /** Called as the rocket passes each body, with its id. */
  onPass?: (id: DestinationId) => void;
  /** The answer to tow on a string behind the rocket (valid answers only). */
  cargo?: string;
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

/** Ignition before the rocket leaves the pad. */
const IGNITION = 800;
/** Final stretch: the curve from the climb into orbit. */
const INSERTION = 1000;
/** One lap of the parking orbit. */
const ORBIT_MS = 6500;
const RETURN_MS = 1500;
const ABORT_MS = 1900;
const FADE_MS = 700;

export class SpaceScene {
  private ctx: CanvasRenderingContext2D;
  private cosmos = new Cosmos();
  private W = 0;
  private H = 0;
  private scale = 3;
  private dpr = 1;
  private mode: Mode = 'drift';
  private t = 0;
  private last = 0;
  private raf = 0;
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Camera (art px, world space: up is negative y, so camY grows negative… we
  // keep camY positive-up for readability and subtract it when drawing).
  private camY = 0;
  private camFrom = 0;
  private camTarget = 0;
  private idle = 0;
  private speed = 0;
  private particles: Particle[] = [];
  private quake = 0;

  // Rocket pose in screen space (art px).
  private rx = 0;
  private ry = 0;
  private angle = 0;
  private size = 1;
  private power = 0;
  private behind = false;

  // Launch / orbit state.
  private modeStart = 0;
  private launchDur = 0;
  private dest = -1;
  private passed = -1;
  private theta = Math.PI;
  private insertFrom = { x: 0, y: 0 };
  private resolveLaunch: (() => void) | null = null;
  private onPass?: (id: DestinationId) => void;
  private ghost: Mode | null = null;
  private ghostAt = 0;
  private landedAt = -1e9;
  private lastNozzle: { x: number; y: number } | null = null;
  private tow: TowBox | null = null;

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

  /** Deep space only (start and results screens). The world fades away. */
  setDrift() {
    if (this.mode !== 'drift') {
      this.ghost = this.mode;
      this.ghostAt = this.t;
    } else this.tow = null;
    this.finishLaunch();
    this.mode = 'drift';
  }

  /** Earth at the bottom with the rocket ready on the pad. */
  setPad() {
    const from = this.mode;
    this.finishLaunch();
    this.ghost = null;
    this.particles = [];
    if ((from === 'orbit' || from === 'launch') && !this.reduced) {
      // Fly home and land.
      this.mode = 'return';
      this.lastNozzle = null;
      this.modeStart = this.t;
      this.camFrom = this.camY;
      this.insertFrom = { x: this.rx, y: this.ry };
      this.returnAngle = this.angle;
      this.returnSize = this.size;
      return;
    }
    this.tow = null;
    this.mode = 'pad';
    this.modeStart = this.t;
    // Coming from deep space, Earth rises into view from below.
    this.camFrom = from === 'drift' && !this.reduced ? this.H * 0.9 : 0;
    this.camY = this.camFrom;
    this.placeOnPad();
  }

  private returnAngle = 0;
  private returnSize = 1;

  /** Fly to a destination; resolves when the rocket settles into orbit. */
  launch(opts: LaunchOptions): Promise<void> {
    this.finishLaunch();
    this.dest = opts.destination;
    this.onPass = opts.onPass;
    this.passed = -1;
    this.lastNozzle = null;
    this.modeStart = this.t;
    this.camFrom = 0;
    this.camY = 0;
    this.placeOnPad();
    this.tow = null;
    if (opts.destination >= 0 && opts.cargo?.trim()) {
      const a = this.towAnchor();
      this.tow = new TowBox(
        opts.cargo,
        this.scale,
        {
          floor: (x) => this.groundAt(x),
          anchor: { x: a.x, y: a.y - this.camY },
          padHalf: 10,
          minX: 3,
        },
        DESTINATIONS[opts.destination]?.id,
      );
    }
    if (opts.destination < 0) {
      this.mode = 'abort';
      this.launchDur = ABORT_MS;
    } else {
      this.mode = 'launch';
      // 5 s to the Moon up to 8 s to Pluto.
      const far = opts.destination / (DESTINATIONS.length - 1);
      this.launchDur = 5000 + 3000 * far;
      this.camTarget = this.H * 0.34 - this.bodyWorldY(opts.destination);
    }
    if (this.reduced) this.launchDur = 1;
    return new Promise((resolve) => {
      this.resolveLaunch = resolve;
    });
  }

  /** Jump to the end of the current launch (tap to skip). */
  skip() {
    if (this.mode === 'launch' || this.mode === 'abort') this.modeStart = this.t - this.launchDur;
  }

  // ---------- Layout ----------

  private resize() {
    const fit = fitCanvas(this.canvas);
    this.W = fit.W;
    this.H = fit.H;
    this.scale = fit.scale;
    this.dpr = fit.dpr;
    this.cosmos.resize(fit.cssW, fit.cssH, fit.dpr);
    prepareEarth(this.earthR());
    if (this.mode === 'pad') this.placeOnPad();
    this.tow?.rescale(this.scale);
  }

  private earthR() {
    return Math.max(this.W * 0.9, 90);
  }
  /** Screen y of Earth's horizon when the camera is at rest. */
  private groundOffset() {
    return this.H * 0.74;
  }
  /** World y (camera at 0) of a body's centre; negative is up. */
  private bodyWorldY(i: number) {
    const spacing = Math.max(this.H * 0.75, 150);
    return this.groundOffset() - this.H * 0.32 - spacing * (i + 1);
  }
  private bodyX(i: number) {
    if (i === this.dest && this.mode !== 'abort') return this.W / 2;
    return i % 2 === 0 ? this.W * 0.22 : this.W * 0.78;
  }
  private bodyR(id: BodyId, isDest: boolean) {
    const base = isDest ? Math.min(this.W * 0.2, 30) : Math.min(this.W * 0.1, 14);
    return Math.max(4, base * BODY_SCALE[id]);
  }
  /** World y of the ground (Earth's curved surface, or the pad) at x. */
  private groundAt(x: number) {
    const top = this.groundOffset();
    const dx = x - this.W / 2;
    if (Math.abs(dx) <= 10) return top - 1.5;
    const R = this.earthR();
    return top + R - Math.sqrt(Math.max(0, R * R - dx * dx));
  }
  private rocketH() {
    return rocketSprite().height;
  }
  /** Screen y of the rocket's centre when it stands on the pad. */
  private padY() {
    return this.groundOffset() + this.camY - this.rocketH() / 2 + 0.5;
  }
  private placeOnPad() {
    this.rx = this.W / 2;
    this.ry = this.padY();
    this.angle = 0;
    this.size = 1;
    this.power = 0;
    this.behind = false;
  }
  private orbitShape() {
    const id = DESTINATIONS[this.dest]!.id;
    const R = this.bodyR(id, true);
    return {
      R,
      rx: Math.min(R * 1.75, this.W * 0.42),
      ry: Math.max(R * 0.42, 6),
      cx: this.W / 2,
      cy: this.bodyWorldY(this.dest) + this.camY,
    };
  }

  // ---------- Frame ----------

  private frame(ts: number) {
    if (this.last) this.budget.tick(ts - this.last);
    const dt = this.last ? Math.min(50, ts - this.last) : 16;
    this.last = ts;
    this.t += dt;
    const prevCam = this.camY;
    this.update(dt);
    this.stepTow(dt);
    this.idle += dt * 0.012;
    this.speed = ((this.camY - prevCam) * this.scale) / dt;
    const view = { travel: this.camY * this.scale + this.idle, speed: this.speed };
    this.cosmos.update(dt, view);
    this.draw(view);
    this.raf = requestAnimationFrame((n) => this.frame(n));
  }

  private update(dt: number) {
    const e = this.t - this.modeStart;
    this.quake = Math.max(0, this.quake - dt * 0.002);
    this.particles = stepParticles(this.particles, dt);

    switch (this.mode) {
      case 'pad': {
        // Settle the camera (rising out of deep space on the first question).
        this.camY = this.camFrom * (1 - smoother(e / 1100));
        this.placeOnPad();
        // Vent steam now and then.
        if (Math.random() < dt * 0.004) this.vent();
        break;
      }
      case 'launch':
        this.updateLaunch(e, dt);
        break;
      case 'orbit':
        this.updateOrbit(dt);
        break;
      case 'abort':
        this.updateAbort(e, dt);
        break;
      case 'return':
        this.updateReturn(e, dt);
        break;
      case 'drift':
        if (this.ghost === 'orbit') this.updateOrbit(dt);
        if (this.t - this.ghostAt > FADE_MS) this.ghost = null;
        break;
    }
  }

  private updateLaunch(e: number, dt: number) {
    const T = this.launchDur;
    const camStart = IGNITION + 80;
    const camEnd = T - INSERTION * 0.35;
    this.camY = this.camTarget * cruiseCurve((e - camStart) / (camEnd - camStart));

    // Ignition rumble, then the climb.
    const ign = clamp01(e / IGNITION);
    this.power = easeInCubic(ign) * 1.1 + 0.15 * clamp01((e - IGNITION) / 400);
    this.quake = Math.max(this.quake, e < IGNITION + 500 ? 0.35 * Math.sin(Math.PI * clamp01(e / (IGNITION + 500))) : 0);
    const riseStart = IGNITION * 0.75;
    const riseEnd = IGNITION + 1700;
    const cruiseY = this.H * 0.58;
    const pad = this.padY();
    const tIns = T - INSERTION;

    if (e < tIns) {
      const w = easeInOutSine(clamp01((e - riseStart) / (riseEnd - riseStart)));
      this.rx = this.W / 2 + Math.sin(e * 0.011) * 0.25 * ign * (1 - w);
      this.ry = lerp(pad, cruiseY, easeInCubic(Math.min(1, w * 1.4)) * 0.35 + w * 0.65);
      this.angle = Math.sin(e * 0.004) * 0.025 * w;
      this.size = 1;
      this.insertFrom = { x: this.rx, y: this.ry };
    } else {
      // Curve into orbit, matching the orbit's speed at the entry point.
      const s = clamp01((e - tIns) / INSERTION);
      const o = this.orbitShape();
      const p0 = this.insertFrom;
      const p3 = { x: o.cx - o.rx, y: o.cy };
      const a = Math.max(6, (p0.y - p3.y) * 0.45);
      const b = Math.max(4, (p0.y - p3.y) * 0.3);
      const p1 = { x: p0.x, y: p0.y - a };
      const p2 = { x: p3.x, y: p3.y + b };
      const omega = (Math.PI * 2) / ORBIT_MS;
      const v1 = (o.ry * omega * INSERTION) / (3 * b);
      const u = hermite(s, 0.4, v1);
      const pt = bez(p0, p1, p2, p3, u);
      const d = bezD(p0, p1, p2, p3, u);
      this.rx = pt.x;
      this.ry = pt.y;
      this.angle = Math.atan2(d.x, -d.y);
      this.size = lerp(1, 0.78, easeInOutSine(s));
      this.power = lerp(1.1, 0.45, s);
    }

    // Which body is the rocket passing?
    for (let i = this.passed + 1; i <= this.dest; i++) {
      if (this.bodyWorldY(i) + this.camY > this.ry - 4) {
        this.passed = i;
        this.onPass?.(DESTINATIONS[i]!.id);
      } else break;
    }

    this.exhaust(dt, e < IGNITION + 900);

    // Shortly before orbit, let go of the answer box so it lands on the planet.
    if (this.tow?.towed && e >= T - INSERTION - 600) this.dropTow();

    if (e >= T) {
      this.mode = 'orbit';
      this.theta = Math.PI;
      this.modeStart = this.t;
      this.updateOrbit(0);
      this.finishLaunch();
    }
  }

  private updateOrbit(dt: number) {
    const o = this.orbitShape();
    this.theta += ((Math.PI * 2) / ORBIT_MS) * dt;
    const th = this.theta;
    this.rx = o.cx + Math.cos(th) * o.rx;
    this.ry = o.cy + Math.sin(th) * o.ry;
    const vx = -Math.sin(th) * o.rx;
    const vy = Math.cos(th) * o.ry;
    this.angle = Math.atan2(vx, -vy);
    this.behind = Math.sin(th) < 0;
    this.size = 0.78 * (0.9 + 0.1 * Math.sin(th));
    this.power = 0.32;
    if (Math.random() < dt * 0.02) {
      const n = this.nozzle();
      this.particles.push(
        particle({
          kind: 'ember',
          x: n.x,
          y: n.y - this.camY,
          vx: (n.x - this.rx) * 0.004,
          vy: (n.y - this.ry) * 0.004,
          size: 1.2,
          max: 500,
          color: '#ffb35c',
        }),
      );
    }
  }

  private updateAbort(e: number, dt: number) {
    const pad = this.padY();
    const top = pad - Math.min(26, this.H * 0.1);
    const sputter = 0.55 + 0.45 * Math.sin(e * 0.05) * Math.sin(e * 0.021 + 1);
    if (e < 300) {
      this.power = easeInCubic(e / 300) * 0.7 * sputter;
      this.ry = pad;
      this.quake = Math.max(this.quake, 0.25);
    } else if (e < 900) {
      const s = (e - 300) / 600;
      this.ry = lerp(pad, top, easeOutCubic(s));
      this.power = (0.7 - s * 0.4) * sputter;
      this.angle = Math.sin(e * 0.012) * 0.12 * s;
      if (e > 700 && Math.random() < 0.3) this.puffAtNozzle('#8e88a8');
    } else if (e < 1500) {
      const s = (e - 900) / 600;
      this.ry = lerp(top, pad, easeInCubic(s));
      this.power = 0;
      this.angle = Math.sin(e * 0.012) * 0.12 * (1 - s);
      if (e - dt < 900) for (let i = 0; i < 6; i++) this.puffAtNozzle('#6e6888');
    } else {
      const s = clamp01((e - 1500) / 400);
      if (this.landedAt < this.modeStart) this.touchdown();
      this.ry = pad - Math.abs(Math.sin(s * Math.PI * 2)) * 3 * (1 - s);
      this.angle = 0;
    }
    this.rx = this.W / 2;
    if (e >= ABORT_MS) {
      this.mode = 'pad';
      this.modeStart = this.t;
      this.camFrom = 0;
      this.placeOnPad();
      this.finishLaunch();
    }
  }

  private updateReturn(e: number, dt: number) {
    const s = clamp01(e / RETURN_MS);
    this.camY = this.camFrom * (1 - smoother(e / (RETURN_MS * 0.78)));
    const hoverY = this.H * 0.4;
    const padFinal = this.groundOffset() - this.rocketH() / 2 + 0.5;
    // Swing upright and drop to a hover, then a powered landing.
    const turn = easeInOutSine(clamp01(e / 500));
    this.angle = lerp(this.returnAngle, 0, turn);
    this.size = lerp(this.returnSize, 1, turn);
    this.rx = lerp(this.insertFrom.x, this.W / 2, turn);
    const toHover = lerp(this.insertFrom.y, hoverY, turn);
    const land = easeOutCubic(clamp01((e - 450) / (RETURN_MS - 450)));
    this.ry = lerp(toHover, padFinal, land);
    this.behind = false;
    this.power = s < 0.92 ? lerp(0.9, 0.35, land) : 0;
    if (s > 0.6 && s < 0.95) this.exhaust(dt, true);
    if (e >= RETURN_MS) {
      this.touchdown();
      this.mode = 'pad';
      this.modeStart = this.t;
      this.camFrom = 0;
      this.camY = 0;
      this.placeOnPad();
    }
  }

  /** Swing the towed answer box along behind the rocket. */
  private stepTow(dt: number) {
    const tow = this.tow;
    if (!tow) return;
    if (this.mode === 'pad' || (this.mode === 'drift' && !this.ghost)) {
      this.tow = null;
      return;
    }
    const n = this.towAnchor();
    // Buffeting grows with speed through space (css px per ms).
    const turbulence = clamp01(Math.abs(this.speed) / 2.5);
    // Calm for the first seconds after liftoff so the yank off the pad stays gentle.
    const e = this.t - this.modeStart;
    const calm = this.mode === 'launch' ? 1 - clamp01((e - IGNITION - 1400) / 1800) : 0;
    tow.step({ x: n.x, y: n.y - this.camY }, dt, turbulence, calm);
  }

  private dropTow() {
    const i = this.dest;
    const id = DESTINATIONS[i]!.id;
    const target = () => ({
      x: this.bodyX(i),
      y: this.bodyWorldY(i) + this.camY - this.bodyR(id, true),
    });
    this.tow?.drop(this.towAnchor(), target, id, this.t, this.reduced ? 0 : undefined);
  }

  /** Where the string ties on: just under the nozzle, in screen art px. */
  private towAnchor() {
    const n = this.nozzle();
    return { x: n.x, y: n.y - 0.5 * this.size };
  }

  private drawTow() {
    if (!this.tow) return;
    this.tow.draw(this.ctx, this.towAnchor(), this.t, this.scale * this.dpr);
  }

  private finishLaunch() {
    const r = this.resolveLaunch;
    this.resolveLaunch = null;
    r?.();
  }

  // ---------- Particles ----------

  private nozzle() {
    const h = (this.rocketH() / 2) * this.size;
    return { x: this.rx - Math.sin(this.angle) * h, y: this.ry + Math.cos(this.angle) * h };
  }

  /** Exhaust: billowing smoke near the ground, a fiery trail higher up. */
  private exhaust(dt: number, nearGround: boolean) {
    const n = this.nozzle();
    const groundScreen = this.groundOffset() + this.camY;
    if (nearGround && n.y > groundScreen - 30) {
      const count = Math.random() < dt * 0.25 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const side = Math.random() < 0.5 ? -1 : 1;
        this.particles.push(
          particle({
            kind: 'smoke',
            x: this.W / 2 + (Math.random() - 0.5) * 6,
            y: groundScreen - 2 - this.camY,
            vx: side * (0.02 + Math.random() * 0.05),
            vy: -0.004 - Math.random() * 0.01,
            drag: 0.01,
            size: 3 + Math.random() * 4,
            grow: 2.4,
            max: 1600 + Math.random() * 1200,
            color: Math.random() < 0.5 ? '#d8d4ea' : '#a8a2c6',
          }),
        );
      }
    }
    // Fill the gap since last frame so the trail stays continuous at speed.
    const wy = n.y - this.camY;
    const prev = this.lastNozzle ?? { x: n.x, y: wy };
    const gap = Math.hypot(n.x - prev.x, wy - prev.y);
    const steps = Math.min(10, Math.max(1, Math.round(gap / 1.6)));
    if (this.power > 0.2) {
      for (let i = 0; i < steps; i++) {
        const f = (i + Math.random()) / steps;
        this.particles.push(
          particle({
            kind: 'fire',
            x: lerp(prev.x, n.x, f) + (Math.random() - 0.5) * 1.6,
            y: lerp(prev.y, wy, f),
            vx: -Math.sin(this.angle) * 0.04 + (Math.random() - 0.5) * 0.02,
            vy: Math.cos(this.angle) * 0.04,
            size: 1.2 + Math.random() * 1.1,
            grow: 1.5,
            max: (320 + Math.random() * 260) * (steps > 3 ? 1.6 : 1),
          }),
        );
      }
    }
    this.lastNozzle = { x: n.x, y: wy };
  }

  private vent() {
    const side = Math.random() < 0.5 ? -1 : 1;
    this.particles.push(
      particle({
        kind: 'smoke',
        x: this.W / 2 + side * 4,
        y: this.groundOffset() - this.rocketH() * 0.35,
        vx: side * 0.012,
        vy: -0.006,
        size: 1.5,
        grow: 3,
        max: 1800,
        color: '#e8e6f4',
      }),
    );
  }

  private puffAtNozzle(color: string) {
    const n = this.nozzle();
    this.particles.push(
      particle({
        kind: 'smoke',
        x: n.x,
        y: n.y - this.camY,
        vx: (Math.random() - 0.5) * 0.03,
        vy: 0.01,
        size: 2 + Math.random() * 2,
        grow: 2,
        max: 1000,
        color,
      }),
    );
  }

  private touchdown() {
    this.landedAt = this.t;
    const gy = this.groundOffset() - 1;
    for (let i = 0; i < 16; i++) {
      const side = i % 2 ? 1 : -1;
      this.particles.push(
        particle({
          kind: 'smoke',
          x: this.W / 2 + side * (2 + Math.random() * 3),
          y: gy,
          vx: side * (0.03 + Math.random() * 0.06),
          vy: -0.005 - Math.random() * 0.01,
          drag: 0.02,
          size: 2 + Math.random() * 3,
          grow: 2,
          max: 900 + Math.random() * 600,
          color: '#bdb8d4',
        }),
      );
    }
  }

  // ---------- Drawing ----------

  private draw(view: { travel: number; speed: number }) {
    const { ctx } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.cosmos.draw(ctx, view);

    const k = this.scale * this.dpr;
    let qx = 0;
    let qy = 0;
    if (this.quake > 0) {
      qx = Math.sin(this.t * 0.09) * this.quake * 0.8 + Math.sin(this.t * 0.23) * this.quake * 0.4;
      qy = Math.cos(this.t * 0.11) * this.quake * 0.6;
    }
    ctx.setTransform(k, 0, 0, k, qx * k, qy * k);
    ctx.imageSmoothingEnabled = false;

    let alpha = 1;
    let mode = this.mode;
    if (mode === 'drift') {
      if (!this.ghost) return;
      mode = this.ghost;
      alpha = 1 - clamp01((this.t - this.ghostAt) / FADE_MS);
    }
    ctx.globalAlpha = alpha;
    this.drawWorld(mode, alpha);
    ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  private drawWorld(mode: Mode, alpha: number) {
    const { ctx, W, H } = this;
    const pxPerUnit = this.scale * this.dpr;
    const showPlanets = mode === 'launch' || mode === 'orbit' || mode === 'return';
    const inOrbit = mode === 'orbit';

    if (showPlanets && this.dest >= 0) {
      for (let i = 0; i <= this.dest; i++) {
        const id = DESTINATIONS[i]!.id;
        const isDest = i === this.dest;
        const sy = this.bodyWorldY(i) + this.camY;
        const r = this.bodyR(id, isDest);
        if (sy < -r * 3 || sy > H + r * 3) continue;
        const x = this.bodyX(i);
        if (isDest) {
          const arrive = inOrbit ? clamp01((this.t - this.modeStart) / 900) : 0;
          const pulse = 0.5 + 0.5 * Math.sin(this.t * 0.003);
          glow(ctx, x, sy, r * (2.1 + pulse * 0.3), BODY_COLOR[id], 0.12 + 0.22 * arrive * alpha);
          if (inOrbit) this.drawOrbitPath(false, arrive * alpha);
          const planted = this.tow?.planted ?? false;
          if (inOrbit && this.behind) {
            if (!planted) this.drawTow();
            this.drawRocket();
          }
          drawPlanet(ctx, id, x, sy, r, pxPerUnit);
          if (planted) this.drawTow();
          if (inOrbit) this.drawOrbitPath(true, arrive * alpha);
        } else {
          drawPlanet(ctx, id, x, sy, r, pxPerUnit);
        }
      }
    }

    // Earth and the launch pad.
    const er = this.earthR();
    const top = this.groundOffset() + this.camY;
    if (top - er * 0.25 < H) {
      drawEarth(ctx, W / 2, top + er, er);
      this.drawPad(top, alpha);
    }

    for (const p of this.particles) if (p.kind === 'smoke') this.drawWorldParticle(p, alpha);
    if (!(inOrbit && this.behind)) this.drawRocket();
    for (const p of this.particles) if (p.kind !== 'smoke') this.drawWorldParticle(p, alpha);
    if (showPlanets && !this.tow?.planted && !(inOrbit && this.behind)) this.drawTow();
  }

  private drawWorldParticle(p: Particle, alpha: number) {
    const y = p.y;
    p.y = y + this.camY;
    drawParticle(this.ctx, p);
    p.y = y;
    void alpha;
  }

  private drawPad(top: number, alpha: number) {
    const { ctx } = this;
    const cx = this.W / 2;
    const rh = this.rocketH();
    ctx.globalAlpha = alpha;
    // Platform.
    ctx.fillStyle = '#5d5980';
    ctx.fillRect(cx - 10, top - 1.5, 20, 1.5);
    ctx.fillStyle = '#9894bd';
    ctx.fillRect(cx - 10, top - 1.5, 20, 0.5);
    // Service tower with a lattice.
    const tx = cx + 9;
    ctx.fillStyle = '#4a4670';
    ctx.fillRect(tx, top - rh - 3, 2.2, rh + 2);
    ctx.strokeStyle = '#6e6a96';
    ctx.lineWidth = 0.35;
    ctx.beginPath();
    for (let y = top - rh - 3; y < top - 2; y += 2.2) {
      ctx.moveTo(tx, y);
      ctx.lineTo(tx + 2.2, y + 2.2);
    }
    ctx.stroke();
    // Beacon.
    const on = 0.5 + 0.5 * Math.sin(this.t * 0.004);
    ctx.fillStyle = '#ff4f7b';
    ctx.fillRect(tx + 0.6, top - rh - 4, 1, 1);
    glow(ctx, tx + 1.1, top - rh - 3.5, 5, '#ff4f7b', 0.5 * on * alpha);
    ctx.globalAlpha = alpha;
  }

  private drawRocket() {
    const { ctx } = this;
    const sprite = rocketSprite();
    const n = this.nozzle();
    plume(ctx, n.x, n.y - 0.5 * this.size, this.angle, 4 * this.size, this.power, this.t);
    ctx.save();
    ctx.translate(this.rx, this.ry);
    ctx.rotate(this.angle);
    ctx.scale(this.size, this.size);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
    ctx.restore();
  }

  private drawOrbitPath(front: boolean, alpha: number) {
    if (alpha <= 0.01) return;
    const { ctx } = this;
    const o = this.orbitShape();
    ctx.save();
    ctx.strokeStyle = `rgba(160,230,255,${0.32 * alpha})`;
    ctx.lineWidth = 0.4;
    ctx.setLineDash([1.5, 2]);
    ctx.lineDashOffset = -this.t * 0.004;
    ctx.beginPath();
    if (front) ctx.ellipse(o.cx, o.cy, o.rx, o.ry, 0, 0, Math.PI);
    else ctx.ellipse(o.cx, o.cy, o.rx, o.ry, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

type Pt = { x: number; y: number };
function bez(a: Pt, b: Pt, c: Pt, d: Pt, u: number): Pt {
  const m = 1 - u;
  return {
    x: m * m * m * a.x + 3 * m * m * u * b.x + 3 * m * u * u * c.x + u * u * u * d.x,
    y: m * m * m * a.y + 3 * m * m * u * b.y + 3 * m * u * u * c.y + u * u * u * d.y,
  };
}
function bezD(a: Pt, b: Pt, c: Pt, d: Pt, u: number): Pt {
  const m = 1 - u;
  return {
    x: 3 * m * m * (b.x - a.x) + 6 * m * u * (c.x - b.x) + 3 * u * u * (d.x - c.x),
    y: 3 * m * m * (b.y - a.y) + 6 * m * u * (c.y - b.y) + 3 * u * u * (d.y - c.y),
  };
}

/**
 * Flight progress 0..1 over time 0..1: a slow start that keeps speeding up
 * the farther the rocket goes, then a short braking burn before orbit.
 */
const CURVE: number[] = (() => {
  const N = 400;
  const brakeAt = 0.84;
  const speed = (u: number) => {
    const v = Math.pow(0.05 + Math.min(u, brakeAt), 1.9);
    if (u <= brakeAt) return v;
    return v * (0.5 + 0.5 * Math.cos((Math.PI * (u - brakeAt)) / (1 - brakeAt)));
  };
  const out = [0];
  let sum = 0;
  for (let i = 1; i <= N; i++) {
    sum += speed((i - 0.5) / N);
    out.push(sum);
  }
  return out.map((v) => v / sum);
})();

function cruiseCurve(t: number) {
  const x = clamp01(t) * (CURVE.length - 1);
  const i = Math.floor(x);
  const a = CURVE[i]!;
  const b = CURVE[Math.min(CURVE.length - 1, i + 1)]!;
  return a + (b - a) * (x - i);
}
