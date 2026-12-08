// The answer box the solo rocket tows on a string after a valid answer: a
// small galaxy-gradient card with a thin border and the answer in the pixel
// font. The text starts white and takes on the colour of the planet the
// rocket lands on. Physics live in ./tether; this file only draws.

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

const FONT_STACK = "'Pixelify Sans', 'Press Start 2P', ui-monospace, monospace";
const COLOR_MS = 650;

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
  private landColor: string | null = null;
  private landAt = 0;
  private fadeFrom = -1;
  private textCss: string;
  /** Box size in art px; set on first draw once the font can be measured. */
  private w = 0;
  private hgt = 0;
  private fontPx = 0;

  constructor(
    readonly text: string,
    private artPx: number,
    ground?: TowGround,
  ) {
    this.textCss = text.trim().slice(0, 40);
    this.measure();
    if (!ground) {
      this.tether = new Tether({ ropeLength: 22, boxHeight: this.hgt, segments: 9 });
      return;
    }
    // Sit left of the pad (the service tower is on the right), on screen.
    const want = -(ground.padHalf + this.w / 2 + 2);
    const dx = Math.max(want, ground.minX + this.w / 2 - ground.anchor.x);
    const ropeLength = Math.min(44, Math.max(22, Math.hypot(dx, this.hgt) + 5));
    this.tether = new Tether({ ropeLength, boxHeight: this.hgt, segments: 10, floor: ground.floor });
    this.tether.layOnFloor(ground.anchor, dx);
  }

  /** Recompute size for a new art scale (on resize). */
  rescale(artPx: number) {
    this.artPx = artPx;
    this.measure();
  }

  private measure() {
    const ctx = document.createElement('canvas').getContext('2d')!;
    // ~15 CSS px text, smaller for long answers so the box stays on screen.
    const len = this.textCss.length;
    const cssFont = len > 22 ? 11 : len > 14 ? 13 : 15;
    ctx.font = `600 ${cssFont}px ${FONT_STACK}`;
    const tw = ctx.measureText(this.textCss).width;
    this.fontPx = cssFont / this.artPx;
    this.w = tw / this.artPx + 8;
    this.hgt = cssFont / this.artPx + 6;
  }

  step(anchor: Vec, dt: number, turbulence: number) {
    // Once landed, reel the box in close so it stays clear of the results card.
    if (this.landColor) {
      const L = this.tether.ropeLength;
      const target = 11;
      if (L > target + 0.05) this.tether.setRopeLength(L + (target - L) * Math.min(1, dt * 0.003));
    }
    this.tether.step(anchor, dt, turbulence);
  }

  /** Snap the string back to hanging (e.g. after a teleport). */
  settle() {
    this.tether.reset();
  }

  land(id: DestinationId, now: number) {
    if (this.landColor) return;
    this.landColor = LANDING_TEXT_COLOR[id];
    this.landAt = now;
  }

  release(now: number) {
    if (this.fadeFrom < 0) this.fadeFrom = now;
  }

  /** Fully faded after a release. */
  gone(now: number) {
    return this.fadeFrom >= 0 && now - this.fadeFrom > 450;
  }

  /**
   * Draw in art-px space (the scene's transform). `k` is device px per art
   * px, used to keep the text crisp.
   */
  draw(ctx: CanvasRenderingContext2D, anchor: Vec, now: number, k: number) {
    const fade = this.fadeFrom < 0 ? 1 : Math.max(0, 1 - (now - this.fadeFrom) / 450);
    if (fade <= 0) return;
    const pts = this.tether.rope(anchor);
    const { top, angle } = this.tether.box(anchor);
    const base = ctx.globalAlpha;
    ctx.save();
    ctx.globalAlpha = base * fade;

    // The string: a smooth curve through the rope nodes.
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

    // The box hangs from its top-centre.
    const s = this.landColor ? Math.min(1, (now - this.landAt) / COLOR_MS) : 0;
    const pop = this.landColor ? 1 + 0.14 * Math.sin(Math.PI * Math.min(1, s * 1.4)) : 1;
    ctx.translate(top.x, top.y);
    ctx.rotate(angle);
    ctx.scale(pop, pop);
    const w = this.w;
    const hh = this.hgt;
    const x = -w / 2;

    // Landing glow in the planet's colour.
    if (this.landColor && s > 0) {
      ctx.shadowColor = mix('#000000', this.landColor, 1);
      ctx.shadowBlur = (6 + 10 * (1 - s)) * k;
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
      const sx = x + ((i * 37 + 11) % 100) / 100 * w;
      const sy = (((i * 53 + 29) % 100) / 100) * hh;
      ctx.fillRect(sx, sy, 0.35, 0.35);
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
    const border = this.landColor ? mix('#cfc8ff', this.landColor, s * 0.8) : '#cfc8ff';
    ctx.strokeStyle = border;
    ctx.globalAlpha = base * fade * 0.85;
    ctx.lineWidth = 0.4;
    ctx.strokeRect(x + 0.2, 0.2, w - 0.4, hh - 0.4);
    ctx.globalAlpha = base * fade;
    ctx.fillStyle = border;
    ctx.fillRect(-0.5, -0.6, 1, 0.8);

    // The answer: white, then the planet's colour.
    ctx.fillStyle = this.landColor ? mix('#ffffff', this.landColor, s) : '#ffffff';
    ctx.font = `600 ${this.fontPx}px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowOffsetY = 0.6 * k;
    ctx.fillText(this.textCss, 0, hh / 2 + 0.3);
    ctx.restore();
  }
}
