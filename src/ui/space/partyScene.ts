// The Rocket Party scene: rockets parked on launch pads while people join,
// a liftoff into space, then everyone cruising through the stars together.
// Rockets shake when they lose a heart and blow up when eliminated.

import { DESTINATIONS } from '../../core/scoring';
import { bodySprite, type BodyId } from './pixels';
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
  /** Column center in art pixels (eased toward target). */
  x: number;
  targetX: number;
  /** Extra height from boosts, in art pixels. */
  lift: number;
  /** Drop-in animation for new joiners: 1 → 0. */
  drop: number;
  shakeUntil: number;
  boostAt: number;
  explodedAt: number | null;
  phase: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  kind: 'spark' | 'smoke' | 'debris' | 'trail';
  spin?: number;
}

interface Star {
  x: number;
  y: number;
  z: number;
  c: string;
}

interface Drifter {
  id: BodyId;
  x: number;
  y: number;
  r: number;
  speed: number;
}

const FIRE = ['#fff6c2', '#ffe066', '#ffb02e', '#ff6a2a', '#ff2e5b'];

const easeInCubic = (t: number) => t * t * t;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

export class PartyScene {
  private ctx: CanvasRenderingContext2D;
  private W = 0;
  private H = 0;
  private scale = 3;
  private t = 0;
  private last = 0;
  private raf = 0;
  private mode: Mode = 'ground';
  private rockets = new Map<string, RocketView>();
  private order: string[] = [];
  private particles: Particle[] = [];
  private stars: Star[] = [];
  private drifters: Drifter[] = [];
  /** 0 on the ground, 1 in space. */
  private altitude = 0;
  private speed = 0;
  private scroll = 0;
  private liftStart = 0;
  private liftResolve: (() => void) | null = null;
  private quake = 0;
  private flash = 0;
  /** Rockets' bottom edge, in CSS px from the top of the screen. */
  private baseCss = 0;
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private nextDrifter = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.resize();
    window.addEventListener('resize', this.onResize);
    this.raf = requestAnimationFrame((ts) => this.frame(ts));
  }

  private onResize = () => this.resize();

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

  /** Column centers in CSS px, in rocket order, for aligning name tags. */
  columnsCss(): { id: string; x: number }[] {
    return this.order.map((id) => ({ id, x: this.columnX(id) * this.scale }));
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
          lift: 0,
          drop: this.mode === 'ground' && !this.reduced ? 1 : 0,
          shakeUntil: 0,
          boostAt: -1e9,
          explodedAt: null,
          phase: Math.random() * Math.PI * 2,
        });
      }
    });
  }

  setGround() {
    this.mode = 'ground';
    this.altitude = 0;
    this.speed = 0;
    this.scroll = 0;
    this.particles = [];
  }

  setCruise() {
    this.mode = 'cruise';
    this.altitude = 1;
    this.speed = 1;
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
    const { x, y } = this.nozzle(r);
    for (let i = 0; i < 26; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 4,
        y,
        vx: (Math.random() - 0.5) * 0.04,
        vy: 0.03 + Math.random() * 0.06,
        life: 0,
        max: 500 + Math.random() * 400,
        size: 1 + Math.round(Math.random()),
        color: FIRE[Math.floor(Math.random() * FIRE.length)]!,
        kind: 'spark',
      });
    }
  }

  /** Lost a heart: a sharp shake and a red flicker. */
  hit(id: string) {
    const r = this.rockets.get(id);
    if (!r) return;
    r.shakeUntil = this.t + 700;
    this.quake = Math.max(this.quake, 0.35);
  }

  /** Eliminated: overheat, flash, shockwave, fireball and flying debris. */
  explode(id: string) {
    const r = this.rockets.get(id);
    if (!r || r.explodedAt !== null) return;
    r.shakeUntil = this.t + 650;
    r.explodedAt = this.t + 650;
    r.out = true;
  }

  // ---------- Layout ----------

  private resize() {
    this.scale = window.innerWidth >= 720 ? 4 : 3;
    this.W = Math.ceil(window.innerWidth / this.scale);
    this.H = Math.ceil(window.innerHeight / this.scale);
    this.canvas.width = this.W;
    this.canvas.height = this.H;
    this.ctx.imageSmoothingEnabled = false;
    const colors = ['#ffffff', '#cfe3ff', '#ffe9c7', '#ffc2e6', '#b7fff3'];
    this.stars = Array.from({ length: Math.round((this.W * this.H) / 45) }, () => ({
      x: Math.random() * this.W,
      y: Math.random() * this.H,
      z: 1 + Math.floor(Math.random() * 3),
      c: colors[Math.floor(Math.random() * colors.length)]!,
    }));
    this.order.forEach((id, i) => {
      const r = this.rockets.get(id);
      if (r) r.x = r.targetX = this.slotX(i, this.order.length);
    });
  }

  private slotX(i: number, n: number) {
    return (this.W * (i + 0.5)) / Math.max(1, n);
  }

  private columnX(id: string) {
    return this.rockets.get(id)?.x ?? this.W / 2;
  }

  private groundY() {
    return Math.round(this.baseCss / this.scale) || Math.round(this.H * 0.78);
  }

  /** Rocket top-left in art pixels, plus its scale. */
  private rocketBox(r: RocketView) {
    const s = this.rocketScale();
    const n = this.order.length;
    const stagger = n > 8 && this.order.indexOf(r.id) % 2 === 1 ? -Math.round(ROCKET_H * 0.6) : 0;
    let y = this.groundY() - ROCKET_H * s + stagger;

    if (this.mode === 'liftoff') {
      const p = (this.t - this.liftStart) / 3600;
      const rise = easeInCubic(clamp01((p - 0.18) / 0.6));
      y -= rise * this.H * 0.18;
    }
    if (this.mode !== 'ground') {
      // Cruising: everyone bobs a little; the active rocket rides higher.
      y = this.groundY() - ROCKET_H * s + stagger - Math.round(this.H * 0.18 * this.altitudeLift());
      y += Math.round(Math.sin(this.t * 0.0022 + r.phase) * 1.6);
      if (r.active) y -= 4;
    }
    const since = this.t - r.boostAt;
    if (since < 900) y -= Math.round(Math.sin((since / 900) * Math.PI) * 14);
    y -= Math.round(r.drop * this.H * 0.7);

    let x = Math.round(r.x - (ROCKET_W * s) / 2);
    if (this.t < r.shakeUntil) {
      const k = (r.shakeUntil - this.t) / 700;
      x += Math.round((Math.random() - 0.5) * 4 * k * s);
      y += Math.round((Math.random() - 0.5) * 2 * k * s);
    }
    return { x, y, s };
  }

  private altitudeLift() {
    if (this.mode === 'liftoff') {
      const p = (this.t - this.liftStart) / 3600;
      return easeInCubic(clamp01((p - 0.18) / 0.6));
    }
    return 1;
  }

  private nozzle(r: RocketView) {
    const { x, y, s } = this.rocketBox(r);
    return { x: x + (ROCKET_W * s) / 2, y: y + ROCKET_H * s };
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
    for (const r of this.rockets.values()) {
      r.x += (r.targetX - r.x) * Math.min(1, dt * 0.01);
      if (r.drop > 0) r.drop = Math.max(0, r.drop - dt * 0.0022);
      if (r.explodedAt !== null && this.t >= r.explodedAt && this.t - dt < r.explodedAt) this.burst(r);
    }

    if (this.mode === 'liftoff') {
      const p = (this.t - this.liftStart) / 3600;
      this.altitude = easeInOut(clamp01((p - 0.25) / 0.75));
      this.speed = easeInCubic(clamp01((p - 0.15) / 0.85));
      if (p < 0.5) this.quake = Math.max(this.quake, 0.25);
      if (p >= 1) {
        this.mode = 'cruise';
        this.altitude = 1;
        this.speed = 1;
        const done = this.liftResolve;
        this.liftResolve = null;
        done?.();
      }
    }

    // Exhaust: smoke on the pad during liftoff, a fine trail while cruising.
    if (this.mode !== 'ground') {
      for (const r of this.rockets.values()) {
        if (r.out) continue;
        const { x, y } = this.nozzle(r);
        const onPad = this.mode === 'liftoff' && this.altitude < 0.35;
        if (onPad && Math.random() < 0.9) {
          this.particles.push({
            x: x + (Math.random() - 0.5) * 6,
            y: this.groundY() - 2,
            vx: (Math.random() - 0.5) * 0.09,
            vy: -0.005 - Math.random() * 0.01,
            life: 0,
            max: 1200 + Math.random() * 900,
            size: 3 + Math.floor(Math.random() * 4),
            color: Math.random() < 0.5 ? '#d9d6e6' : '#a9a5bf',
            kind: 'smoke',
          });
        }
        if (Math.random() < 0.55) {
          this.particles.push({
            x: x + (Math.random() - 0.5) * 2,
            y: y + 2,
            vx: 0,
            vy: 0.05 + this.speed * 0.08,
            life: 0,
            max: 350,
            size: 1,
            color: FIRE[1 + Math.floor(Math.random() * 3)]!,
            kind: 'trail',
          });
        }
      }
    }

    // Particles.
    this.particles = this.particles.filter((p) => {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'debris') p.vy += 0.00005 * dt;
      if (p.kind === 'spark') {
        p.vx *= 0.985;
        p.vy *= 0.985;
      }
      return p.life < p.max;
    });

    // Background motion.
    this.scroll += dt * (0.004 + this.speed * 0.06);
    if (this.mode === 'cruise' && this.t > this.nextDrifter) {
      const ids = DESTINATIONS.map((d) => d.id);
      const id = ids[Math.floor(Math.random() * ids.length)]!;
      this.drifters.push({
        id,
        x: Math.random() < 0.5 ? this.W * (0.1 + Math.random() * 0.2) : this.W * (0.7 + Math.random() * 0.2),
        y: -40,
        r: 6 + Math.floor(Math.random() * 10),
        speed: 0.006 + Math.random() * 0.01,
      });
      this.nextDrifter = this.t + 7000 + Math.random() * 7000;
    }
    this.drifters = this.drifters.filter((d) => {
      d.y += d.speed * dt;
      return d.y < this.H + 60;
    });

    this.quake = Math.max(0, this.quake - dt * 0.0012);
    this.flash = Math.max(0, this.flash - dt * 0.004);
  }

  private burst(r: RocketView) {
    const { x, y, s } = this.rocketBox(r);
    const cx = x + (ROCKET_W * s) / 2;
    const cy = y + (ROCKET_H * s) / 2;
    this.flash = 1;
    this.quake = 1;
    // Fireball.
    for (let i = 0; i < 140; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.02 + Math.random() * 0.11;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0,
        max: 500 + Math.random() * 900,
        size: 1 + Math.floor(Math.random() * 3),
        color: FIRE[Math.floor(Math.random() * FIRE.length)]!,
        kind: 'spark',
      });
    }
    // Debris in the rocket's own colors.
    const pal = rocketColor(r.color);
    const chunk = ['#f4f6ff', '#b9c2dd', pal.main, pal.dark, '#3fd0ff'];
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.03 + Math.random() * 0.07;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 0.03,
        life: 0,
        max: 1400 + Math.random() * 900,
        size: 2 + Math.floor(Math.random() * 2) * s,
        color: chunk[i % chunk.length]!,
        kind: 'debris',
        spin: Math.random(),
      });
    }
    // Lingering smoke.
    for (let i = 0; i < 26; i++) {
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 10,
        y: cy + (Math.random() - 0.5) * 10,
        vx: (Math.random() - 0.5) * 0.02,
        vy: 0.01 + Math.random() * 0.02,
        life: 0,
        max: 1800 + Math.random() * 1200,
        size: 3 + Math.floor(Math.random() * 5),
        color: Math.random() < 0.5 ? '#4a4560' : '#6e6888',
        kind: 'smoke',
      });
    }
    this.shockwaves.push({ x: cx, y: cy, at: this.t });
  }

  private shockwaves: { x: number; y: number; at: number }[] = [];

  // ---------- Drawing ----------

  private draw() {
    const { ctx, W, H } = this;
    ctx.save();
    if (this.quake > 0) {
      ctx.translate(Math.round((Math.random() - 0.5) * 6 * this.quake), Math.round((Math.random() - 0.5) * 6 * this.quake));
    }
    this.drawSky();
    this.drawStars();
    for (const d of this.drifters) {
      const sp = bodySprite(d.id, d.r);
      ctx.globalAlpha = 0.85;
      ctx.drawImage(sp, Math.round(d.x - sp.width / 2), Math.round(d.y - sp.height / 2));
      ctx.globalAlpha = 1;
    }
    this.drawGround();

    // Smoke behind rockets.
    for (const p of this.particles) if (p.kind === 'smoke') this.drawParticle(p);

    // Rockets, with glow and flames.
    for (const id of this.order) {
      const r = this.rockets.get(id);
      if (!r) continue;
      const exploded = r.explodedAt !== null && this.t >= r.explodedAt;
      if (exploded || (r.out && r.explodedAt === null)) continue;
      const { x, y, s } = this.rocketBox(r);
      const cx = x + (ROCKET_W * s) / 2;
      const flameOn = this.mode !== 'ground' || r.active;
      if (r.active && this.mode !== 'liftoff') this.drawActiveRing(cx, y + ROCKET_H * s, s, r);
      if (flameOn) this.drawFlame(cx, y + ROCKET_H * s - s, s, r);
      // Overheating glow before an explosion.
      if (r.explodedAt !== null) {
        const k = 1 - (r.explodedAt - this.t) / 650;
        this.glow(cx, y + (ROCKET_H * s) / 2, 10 + k * 26, `rgba(255,${Math.round(200 - k * 150)},80,${0.35 + k * 0.5})`);
      }
      ctx.drawImage(playerRocket(r.color), x, y, ROCKET_W * s, ROCKET_H * s);
      if (this.t < r.shakeUntil && r.explodedAt === null) {
        ctx.globalAlpha = 0.45 * ((r.shakeUntil - this.t) / 700);
        ctx.fillStyle = '#ff2e5b';
        ctx.fillRect(x, y, ROCKET_W * s, ROCKET_H * s);
        ctx.globalAlpha = 1;
      }
    }

    // Shockwaves.
    this.shockwaves = this.shockwaves.filter((w) => this.t - w.at < 900);
    for (const w of this.shockwaves) {
      const k = (this.t - w.at) / 900;
      const rad = 4 + k * Math.max(W, H) * 0.5;
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = k < 0.3 ? '#ffffff' : '#ffb02e';
      const n = Math.round(rad * 2.2);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        ctx.fillRect(Math.round(w.x + Math.cos(a) * rad), Math.round(w.y + Math.sin(a) * rad), 2, 2);
      }
      ctx.globalAlpha = 1;
    }

    for (const p of this.particles) if (p.kind !== 'smoke') this.drawParticle(p);
    ctx.restore();

    if (this.flash > 0) {
      ctx.globalAlpha = this.flash * 0.85;
      ctx.fillStyle = '#fff3e0';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }

  private drawSky() {
    const { ctx, W, H } = this;
    ctx.clearRect(-10, -10, W + 20, H + 20);
    // Atmosphere fades out as we climb; the CSS galaxy shows through above.
    const a = 1 - this.altitude;
    if (a <= 0) return;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, `rgba(40, 30, 110, ${a * 0.9})`);
    g.addColorStop(0.55, `rgba(120, 70, 170, ${a * 0.95})`);
    g.addColorStop(0.8, `rgba(255, 130, 140, ${a})`);
    g.addColorStop(1, `rgba(255, 190, 140, ${a})`);
    ctx.fillStyle = g;
    ctx.fillRect(-10, -10, W + 20, H + 20);
  }

  private drawStars() {
    const { ctx, H } = this;
    const vis = 0.25 + this.altitude * 0.75;
    for (const s of this.stars) {
      let y = (s.y + this.scroll / s.z) % H;
      if (y < 0) y += H;
      const tw = 0.6 + 0.4 * Math.sin(this.t * 0.003 + s.x);
      ctx.globalAlpha = vis * tw * (0.4 + 0.6 / s.z);
      ctx.fillStyle = s.c;
      const streak = Math.min(14, (this.speed * 8) / s.z);
      if (streak > 1.5) ctx.fillRect(Math.round(s.x), Math.round(y - streak), 1, Math.ceil(streak));
      else ctx.fillRect(Math.round(s.x), Math.round(y), 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  private drawGround() {
    if (this.altitude >= 1 && this.mode === 'cruise') return;
    const { ctx, W, H } = this;
    // The ground falls away as the camera follows the rockets up.
    const drop = this.mode === 'liftoff' ? easeInCubic(clamp01(((this.t - this.liftStart) / 3600 - 0.2) / 0.7)) * H * 1.2 : 0;
    const gy = this.groundY() + Math.round(drop);
    if (gy > H + 40) return;

    // Distant hills.
    ctx.fillStyle = '#2a1f5c';
    for (let x = 0; x < W; x++) {
      const h = 10 + Math.round(6 * Math.sin(x * 0.07) + 4 * Math.sin(x * 0.19 + 1.3));
      ctx.fillRect(x, gy - h, 1, h);
    }
    ctx.fillStyle = '#3b2a78';
    for (let x = 0; x < W; x++) {
      const h = 5 + Math.round(3 * Math.sin(x * 0.11 + 2) + 2 * Math.sin(x * 0.31));
      ctx.fillRect(x, gy - h, 1, h);
    }
    // Ground.
    ctx.fillStyle = '#1b1440';
    ctx.fillRect(0, gy, W, H - gy + 40);
    ctx.fillStyle = '#4b3a99';
    ctx.fillRect(0, gy, W, 1);
    ctx.fillStyle = '#2a2060';
    for (let x = 0; x < W; x += 6) ctx.fillRect(x + ((Math.floor(gy) % 2) * 3), gy + 3, 3, 1);

    // Launch pads under each rocket.
    const s = this.rocketScale();
    for (const id of this.order) {
      const r = this.rockets.get(id);
      if (!r) continue;
      const w = Math.round(ROCKET_W * s * 1.3);
      const x = Math.round(r.x - w / 2);
      ctx.fillStyle = '#6e6a8f';
      ctx.fillRect(x, gy - 2, w, 2);
      ctx.fillStyle = '#9a96ba';
      ctx.fillRect(x, gy - 2, w, 1);
      ctx.fillStyle = '#4a4669';
      ctx.fillRect(x + 1, gy, 2, 3);
      ctx.fillRect(x + w - 3, gy, 2, 3);
      // Pad light.
      const blink = Math.sin(this.t * 0.005 + r.phase) > 0;
      ctx.fillStyle = blink ? rocketColor(r.color).main : '#2a2550';
      ctx.fillRect(x + Math.round(w / 2) - 1, gy - 3, 2, 1);
    }
  }

  private drawFlame(cx: number, top: number, s: number, r: RocketView) {
    const { ctx } = this;
    const boosting = this.t - r.boostAt < 600;
    const power = this.mode === 'ground' ? 0.35 : boosting ? 1.6 : 0.7 + this.speed * 0.4;
    const len = Math.round((4 + power * 9) * s * (0.85 + 0.3 * Math.abs(Math.sin(this.t * 0.04 + r.phase))));
    this.glow(cx, top + len * 0.45, 6 + len * 0.7, 'rgba(255,170,60,0.35)');
    for (let i = 0; i < len; i++) {
      const k = i / len;
      const w = Math.max(1, Math.round((3 - k * 2.4) * s * (0.85 + 0.3 * Math.sin(this.t * 0.08 + i))));
      ctx.fillStyle = FIRE[Math.min(FIRE.length - 1, Math.floor(k * FIRE.length))]!;
      ctx.fillRect(Math.round(cx - w / 2), Math.round(top + i), w, 1);
    }
  }

  private drawActiveRing(cx: number, bottom: number, s: number, r: RocketView) {
    const { ctx } = this;
    const pal = rocketColor(r.color);
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 0.008);
    this.glow(cx, bottom - (ROCKET_H * s) / 2, 18 * s, `${hexA(pal.main, 0.18 + pulse * 0.15)}`);
    ctx.fillStyle = pal.main;
    const n = 18;
    const rx = 9 * s + pulse * 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + this.t * 0.002;
      ctx.globalAlpha = 0.6 + 0.4 * pulse;
      ctx.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(bottom + 3 + Math.sin(a) * rx * 0.25), 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  private glow(x: number, y: number, r: number, color: string) {
    const { ctx } = this;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawParticle(p: Particle) {
    const { ctx } = this;
    const k = p.life / p.max;
    ctx.globalAlpha = p.kind === 'smoke' ? (1 - k) * 0.7 : 1 - k * k;
    const size = p.kind === 'smoke' ? Math.round(p.size * (1 + k * 1.5)) : p.size;
    if (p.kind === 'spark' && k < 0.5) {
      ctx.globalCompositeOperation = 'lighter';
    }
    ctx.fillStyle = p.kind === 'spark' && k > 0.6 ? '#8a3a3a' : p.color;
    if (p.kind === 'debris') {
      const flip = Math.sin(p.life * 0.02 * (p.spin ?? 1)) > 0;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), flip ? size : Math.max(1, size - 1), flip ? Math.max(1, size - 1) : size);
    } else {
      ctx.fillRect(Math.round(p.x - size / 2), Math.round(p.y - size / 2), size, size);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
}

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
