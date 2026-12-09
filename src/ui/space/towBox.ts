// The answer box the solo rocket tows on a string after a valid answer: a
// small galaxy-gradient card with a thin border and the answer in the pixel
// font. Just before the rocket settles into orbit it lets go, and the box
// glides onto the top of the planet and stays there. The box wears the
// colour of the planet it will land on from the start (border, text and
// glow), so nothing changes colour on landing. Rope physics live in ./tether.

import type { DestinationId } from '../../core/scoring';
import { Tether, type Vec } from './tether';

/** Text colour for each landing, all distinct and readable on the dark box. */
export const LANDING_TEXT_COLOR: Record<DestinationId, string> = {
  moon: '#b9c4ff', // moonlight periwinkle
  mercury: '#ff9f43', // molten copper
  venus: '#ffe14d', // sulphur yellow
  mars: '#ff4f4f', // rust red
  jupiter: '#ff8fb3', // storm-spot salmon pink
  saturn: '#b6f25a', // ring-dust lime
  uranus: '#4ff0e0', // icy cyan
  neptune: '#4d7dff', // deep azure
  pluto: '#ff5fd7', // heart-of-Pluto magenta
};

const FONT_STACK = "'Pixelify Sans', 'Pixel Symbols', ui-monospace, monospace";
/** Release to touchdown on the planet. */
export const DROP_MS = 2000;
const ROPE_FADE_MS = 450;
const SETTLE_MS = 520;

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a: string, b: string, t: number) {
  const x = rgb(a);
  const y = rgb(b);
  const c = x.map((v, i) => Math.round(v + (y[i]! - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/** Where the box waits before liftoff: on the ground beside the launch pad. */
export interface TowGround {
  /** Ground height (world y) at a world x. */
  floor: (x: number) => number;
  /** The string's anchor at liftoff, in world units. */
  anchor: Vec;
  /** Half-width of the pad to keep clear of. */
  padHalf: number;
  /** Leftmost world x the box may sit at. */
  minX: number;
}

export class TowBox {
  private tether: Tether;
  private state: 'towed' | 'dropping' | 'planted' = 'towed';
  private landColor: string | null = null;
  private dropAt = 0;
  private dropMs = DROP_MS;
  private plantAt = 0;
  private from = { x: 0, y: 0, angle: 0 };
  private target: () => Vec = () => ({ x: 0, y: 0 });
  private destId: DestinationId | null = null;
  private textCss: string;
  /** Box size in art px. */
  private w = 0;
  private hgt = 0;
  private cssFont = 15;
  /** Per-character advances, keyed by device font size. */
  private advances = new Map<number, number[]>();

  constructor(
    readonly text: string,
    private artPx: number,
    ground?: TowGround,
    /** The planet this box will land on: its colour from the first frame. */
    landing?: DestinationId,
  ) {
    this.textCss = text.trim().slice(0, 40);
    if (landing) this.landColor = LANDING_TEXT_COLOR[landing];
    this.measure();
    if (!ground) {
      this.tether = new Tether({ ropeLength: 22, boxHeight: this.hgt, segments: 9 });
      return;
    }
    // Sit left of the pad (the service tower is on the right), on screen.
    const want = -(ground.padHalf + this.w / 2 + 2);
    const dx = Math.max(want, ground.minX + this.w / 2 - ground.anchor.x);
    // Start with the string just taut, so liftoff lifts the box instead of
    // snapping a slack line; it pays out to full length in the climb.
    const taut = Math.hypot(dx, ground.anchor.y - (ground.floor(ground.anchor.x + dx) - this.hgt));
    this.fullRope = Math.min(44, Math.max(24, taut + 2));
    this.tether = new Tether({ ropeLength: taut + 0.5, boxHeight: this.hgt, segments: 10, floor: ground.floor });
    this.tether.layOnFloor(ground.anchor, dx);
  }

  /** Recompute size for a new art scale (on resize). */
  rescale(artPx: number) {
    this.artPx = artPx;
    this.measure();
  }

  private measure() {
    // ~15 CSS px text, smaller for long answers so the box stays on screen.
    const len = this.textCss.length;
    this.cssFont = len > 22 ? 11 : len > 14 ? 13 : 15;
    const tw = this.charAdvances(this.cssFont).reduce((a, b) => a + b, 0);
    this.w = tw / this.artPx + 8;
    this.hgt = this.cssFont / this.artPx + 6;
  }

  /**
   * Width of each character on its own at a whole-pixel font size. Laying
   * the text out glyph by glyph keeps the spacing exact at any scale and
   * rotation (no ligatures, no sub-pixel rounding drift).
   */
  private charAdvances(px: number): number[] {
    let adv = this.advances.get(px);
    if (adv) return adv;
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.font = `600 ${px}px ${FONT_STACK}`;
    adv = [...this.textCss].map((ch) => ctx.measureText(ch).width);
    // Fonts may still be loading; only cache once the pixel font is in.
    if (document.fonts?.check?.(`600 ${px}px 'Pixelify Sans'`)) this.advances.set(px, adv);
    return adv;
  }

  get towed() {
    return this.state === 'towed';
  }
  get planted() {
    return this.state === 'planted';
  }

  step(anchor: Vec, dt: number, turbulence: number, calm = 0) {
    if (this.state === 'towed') {
      const L = this.tether.ropeLength;
      if (L < this.fullRope && !this.tether.onGround) this.tether.setRopeLength(Math.min(this.fullRope, L + dt * 0.009));
      this.tether.step(anchor, dt, turbulence, calm);
    }
    if (this.state === 'dropping' && this.clock - this.dropAt >= this.dropMs) this.plant(this.dropAt + this.dropMs);
  }
  private clock = 0;
  private fullRope = 22;

  /**
   * Let go of the string. The box glides from where it hangs onto `target`,
   * the top-centre of the planet in screen art px (read every frame, since
   * the camera may still be moving), and lands there.
   */
  drop(anchor: Vec, target: () => Vec, id: DestinationId, now: number, ms = DROP_MS) {
    if (this.state !== 'towed') return;
    const { top, angle } = this.tether.box(anchor);
    this.from = { x: top.x, y: top.y, angle };
    this.target = target;
    this.destId = id;
    this.dropAt = now;
    this.dropMs = ms;
    this.state = 'dropping';
    if (ms <= 0) this.plant(now);
  }

  private plant(now: number) {
    this.state = 'planted';
    this.plantAt = now;
    // A box made without its planet takes the colour where it lands.
    if (!this.landColor && this.destId) this.landColor = LANDING_TEXT_COLOR[this.destId];
  }

  /**
   * Draw in art-px space (the scene's transform). `anchor` is where the
   * string ties onto the rocket, in screen art px; `k` is device px per art px.
   */
  draw(ctx: CanvasRenderingContext2D, anchor: Vec, now: number, k: number) {
    this.clock = now;
    if (this.state === 'dropping' && now - this.dropAt >= this.dropMs) this.plant(this.dropAt + this.dropMs);
    const base = ctx.globalAlpha;

    if (this.state === 'towed') {
      this.drawRope(ctx, this.tether.rope(anchor), 1, base);
      const { top, angle } = this.tether.box(anchor);
      this.drawCard(ctx, top.x, top.y, angle, false, 1, 1, k, base);
      return;
    }

    const dest = this.target();
    // Box top when resting on the planet: bottom edge just sinks into the surface.
    const restX = dest.x;
    const restY = dest.y - this.hgt + 0.6;

    if (this.state === 'dropping') {
      const s = Math.min(1, (now - this.dropAt) / this.dropMs);
      const e = smooth(s);
      // Arc out to the right (the rocket swings left into orbit) and up.
      const arc = Math.sin(Math.PI * e);
      const x = this.from.x + (restX - this.from.x) * e + arc * 14;
      const y = this.from.y + (restY - this.from.y) * e - arc * 6;
      const angle = this.from.angle * (1 - e) + Math.sin(Math.PI * 2 * e) * 0.12 * (1 - e);
      // The cut string falls away.
      const ropeA = 1 - Math.min(1, (now - this.dropAt) / ROPE_FADE_MS);
      if (ropeA > 0) {
        const mx = (anchor.x + x) / 2;
        const my = (anchor.y + y) / 2 + 5;
        this.drawRope(ctx, [anchor, { x: mx, y: my }, { x, y }], ropeA, base);
      }
      this.drawCard(ctx, x, y, angle, false, 1, 1, k, base);
      return;
    }

    // Planted: a soft squash-and-settle on touchdown, anchored at the bottom.
    const t = Math.min(1, (now - this.plantAt) / SETTLE_MS);
    const wob = Math.sin(t * Math.PI * 2.5) * Math.pow(1 - t, 2);
    const sy = 1 - 0.16 * wob;
    const sx = 1 + 0.1 * wob;
    this.drawCard(ctx, restX, restY + this.hgt, 0, true, sx, sy, k, base);
  }

  private drawRope(ctx: CanvasRenderingContext2D, pts: Vec[], alpha: number, base: number) {
    ctx.save();
    ctx.globalAlpha = base * alpha;
    ctx.strokeStyle = 'rgba(230,226,255,0.85)';
    ctx.lineWidth = 0.45;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0]!.x, pts[0]!.y);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i]!.x + pts[i + 1]!.x) / 2;
      const my = (pts[i]!.y + pts[i + 1]!.y) / 2;
      ctx.quadraticCurveTo(pts[i]!.x, pts[i]!.y, mx, my);
    }
    const last = pts[pts.length - 1]!;
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
    ctx.restore();
  }

  /** The card, pivoting on its top-centre (or bottom-centre when `fromBottom`). */
  private drawCard(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    angle: number,
    fromBottom: boolean,
    sx: number,
    sy: number,
    k: number,
    base: number,
  ) {
    const w = this.w;
    const hh = this.hgt;
    const x = -w / 2;
    ctx.save();
    ctx.globalAlpha = base;
    ctx.translate(px, py);
    ctx.rotate(angle);
    ctx.scale(sx, sy);
    if (fromBottom) ctx.translate(0, -hh);

    // A soft glow in the planet's colour.
    if (this.landColor) {
      ctx.shadowColor = this.landColor;
      ctx.shadowBlur = 4 * k;
    } else {
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 3 * k;
    }
    const g = ctx.createLinearGradient(x, 0, x + w, hh);
    g.addColorStop(0, '#24104f');
    g.addColorStop(0.4, '#3b1a72');
    g.addColorStop(0.72, '#18306e');
    g.addColorStop(1, '#0a0b2a');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, w, hh);
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';

    // A few fixed specks of starlight inside the box.
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 6; i++) {
      const fx = x + (((i * 37 + 11) % 100) / 100) * w;
      const fy = (((i * 53 + 29) % 100) / 100) * hh;
      ctx.fillRect(fx, fy, 0.35, 0.35);
    }
    // Soft nebula wash.
    const neb = ctx.createRadialGradient(x + w * 0.7, hh * 0.3, 0, x + w * 0.7, hh * 0.3, w * 0.5);
    neb.addColorStop(0, 'rgba(214,92,255,0.3)');
    neb.addColorStop(1, 'rgba(214,92,255,0)');
    ctx.fillStyle = neb;
    ctx.fillRect(x, 0, w, hh);
    const neb2 = ctx.createRadialGradient(x + w * 0.2, hh, 0, x + w * 0.2, hh, w * 0.4);
    neb2.addColorStop(0, 'rgba(70,170,255,0.22)');
    neb2.addColorStop(1, 'rgba(70,170,255,0)');
    ctx.fillStyle = neb2;
    ctx.fillRect(x, 0, w, hh);

    // Thin border, and the eyelet where the string ties on.
    const border = this.landColor ? mix('#cfc8ff', this.landColor, 0.8) : '#cfc8ff';
    ctx.strokeStyle = border;
    ctx.globalAlpha = base * 0.85;
    ctx.lineWidth = 0.4;
    ctx.strokeRect(x + 0.2, 0.2, w - 0.4, hh - 0.4);
    ctx.globalAlpha = base;
    if (this.state !== 'planted') {
      ctx.fillStyle = border;
      ctx.fillRect(-0.5, -0.6, 1, 0.8);
    }

    // The answer, in the planet's colour. Drawn in device pixels,
    // glyph by glyph, at a whole-pixel size so the spacing never drifts.
    ctx.translate(0, hh / 2 + 0.3);
    ctx.scale(1 / k, 1 / k);
    const fontDev = Math.max(6, Math.round((this.cssFont / this.artPx) * k));
    const adv = this.charAdvances(fontDev);
    const total = adv.reduce((a, b) => a + b, 0);
    ctx.fillStyle = this.landColor ?? '#ffffff';
    ctx.font = `600 ${fontDev}px ${FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowOffsetY = Math.max(1, Math.round(0.6 * k));
    let cx = Math.round(-total / 2);
    const chars = [...this.textCss];
    for (let i = 0; i < chars.length; i++) {
      if (chars[i] !== ' ') ctx.fillText(chars[i]!, cx, 0);
      cx += adv[i]!;
    }
    ctx.restore();
  }
}

/** Smootherstep: starts and ends at rest. */
function smooth(t: number) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
}
