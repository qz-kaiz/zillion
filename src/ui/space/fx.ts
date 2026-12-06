// Shared effects for the space scenes: smooth rocket plumes, soft glows,
// particles, tinted sprites and easing curves. Everything draws in the
// scene's art units at sub-pixel precision so motion stays smooth.

import { hexA } from './cosmos';
import { dprCap } from './quality';

export const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const easeInCubic = (t: number) => t * t * t;
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
/** Smootherstep: zero velocity and acceleration at both ends. */
export const smoother = (t: number) => {
  const x = clamp01(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
};
/** Ease out with a gentle overshoot that settles back. */
export const easeOutBack = (t: number, s = 1.4) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);

/** Cubic Hermite from 0 to 1 with start slope v0 and end slope v1. */
export const hermite = (s: number, v0: number, v1: number) => {
  const s2 = s * s;
  const s3 = s2 * s;
  return -2 * s3 + 3 * s2 + v0 * (s3 - 2 * s2 + s) + v1 * (s3 - s2);
};

export function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha = 1) {
  if (r <= 0 || alpha <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, hexA(color, alpha));
  g.addColorStop(0.35, hexA(color, alpha * 0.4));
  g.addColorStop(1, hexA(color, 0));
  const prev = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.globalCompositeOperation = prev;
}

/**
 * A rocket exhaust plume pointing away from the nozzle. (x, y) is the nozzle,
 * angle the direction the rocket faces (0 = up), width the nozzle width.
 * power 0..2 sets the length and brightness.
 */
export function plume(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  width: number,
  power: number,
  t: number,
  seed = 0,
  tint = '#ff8a3c',
) {
  if (power <= 0.01) return;
  const flick = 0.88 + 0.08 * Math.sin(t * 0.045 + seed) + 0.06 * Math.sin(t * 0.13 + seed * 3);
  const len = width * (1.2 + power * 3.2) * flick;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalCompositeOperation = 'lighter';

  // Halo.
  const hr = len * 0.75 + width;
  const hg = ctx.createRadialGradient(0, len * 0.3, 0, 0, len * 0.3, hr);
  hg.addColorStop(0, hexA(tint, 0.26 * Math.min(1, power)));
  hg.addColorStop(0.5, hexA(tint, 0.08 * Math.min(1, power)));
  hg.addColorStop(1, hexA(tint, 0));
  ctx.fillStyle = hg;
  ctx.fillRect(-hr, len * 0.3 - hr, hr * 2, hr * 2);

  const tongue = (l: number, w: number, stops: [number, string][]) => {
    const g = ctx.createLinearGradient(0, 0, 0, l);
    for (const [o, c] of stops) g.addColorStop(o, c);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-w / 2, 0);
    ctx.bezierCurveTo(-w * 0.62, l * 0.3, -w * 0.18, l * 0.75, 0, l);
    ctx.bezierCurveTo(w * 0.18, l * 0.75, w * 0.62, l * 0.3, w / 2, 0);
    ctx.closePath();
    ctx.fill();
  };
  const a = Math.min(1, 0.5 + power * 0.5);
  tongue(len, width * 1.15, [
    [0, `rgba(255,200,90,${a})`],
    [0.35, hexA(tint, 0.8 * a)],
    [0.75, `rgba(255,50,110,${0.35 * a})`],
    [1, 'rgba(255,40,120,0)'],
  ]);
  tongue(len * 0.62, width * 0.72, [
    [0, `rgba(255,255,245,${a})`],
    [0.4, `rgba(255,236,160,${0.85 * a})`],
    [1, 'rgba(255,190,80,0)'],
  ]);
  tongue(len * 0.3, width * 0.38, [
    [0, `rgba(210,250,255,${a})`],
    [1, 'rgba(160,230,255,0)'],
  ]);
  ctx.restore();
}

/** A soft round puff sprite in a given color, cached. */
const puffCache = new Map<string, HTMLCanvasElement>();
export function puff(color: string, hard = 0.0): HTMLCanvasElement {
  const key = `${color}:${hard}`;
  const hit = puffCache.get(key);
  if (hit) return hit;
  const S = 48;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, hexA(color, 1));
  gr.addColorStop(Math.max(0.05, hard), hexA(color, 0.85));
  gr.addColorStop(0.6, hexA(color, 0.3));
  gr.addColorStop(1, hexA(color, 0));
  g.fillStyle = gr;
  g.fillRect(0, 0, S, S);
  puffCache.set(key, c);
  return c;
}

/** A sprite washed with a color (for hit flashes and overheating), cached. */
const tintCache = new Map<string, HTMLCanvasElement>();
export function tinted(src: HTMLCanvasElement, key: string, color: string): HTMLCanvasElement {
  const k = `${key}:${color}`;
  const hit = tintCache.get(k);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const g = c.getContext('2d')!;
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  tintCache.set(k, c);
  return c;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  grow: number;
  color: string;
  kind: 'fire' | 'smoke' | 'spark' | 'debris' | 'ember';
  drag: number;
  gravity: number;
  spin: number;
  rot: number;
}

export function particle(p: Partial<Particle> & Pick<Particle, 'x' | 'y' | 'kind'>): Particle {
  return {
    vx: 0,
    vy: 0,
    life: 0,
    max: 800,
    size: 2,
    grow: 1,
    color: '#ffffff',
    drag: 0,
    gravity: 0,
    spin: 0,
    rot: Math.random() * Math.PI * 2,
    ...p,
  };
}

export function stepParticles(list: Particle[], dt: number): Particle[] {
  return list.filter((p) => {
    p.life += dt;
    if (p.drag) {
      const f = Math.pow(1 - p.drag, dt / 16);
      p.vx *= f;
      p.vy *= f;
    }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.spin * dt;
    return p.life < p.max;
  });
}

const FIRE_RAMP = ['#ffffff', '#fff2b0', '#ffc24a', '#ff7a2a', '#e8304f', '#5a2a4a'];

export function drawParticle(ctx: CanvasRenderingContext2D, p: Particle) {
  const k = p.life / p.max;
  const base = ctx.globalAlpha;
  switch (p.kind) {
    case 'smoke': {
      const s = p.size * (1 + k * p.grow);
      ctx.globalAlpha = base * (Math.sin(Math.PI * Math.min(1, k * 1.4 + 0.08)) * 0.5);
      ctx.drawImage(puff(p.color), p.x - s, p.y - s, s * 2, s * 2);
      break;
    }
    case 'fire': {
      const s = p.size * (1 + k * p.grow);
      const ci = Math.min(FIRE_RAMP.length - 1, Math.floor(k * FIRE_RAMP.length));
      ctx.globalCompositeOperation = k < 0.7 ? 'lighter' : 'source-over';
      ctx.globalAlpha = base * ((1 - k) * 0.9);
      ctx.drawImage(puff(FIRE_RAMP[ci]!), p.x - s, p.y - s, s * 2, s * 2);
      break;
    }
    case 'spark': {
      const sp = Math.hypot(p.vx, p.vy);
      const len = Math.min(10, sp * 40) + 0.4;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = base * (1 - k * k);
      ctx.strokeStyle = k < 0.4 ? '#fff6d0' : p.color;
      ctx.lineWidth = p.size;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x - (p.vx / (sp || 1)) * len, p.y - (p.vy / (sp || 1)) * len);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      break;
    }
    case 'ember': {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = base * ((1 - k) * (0.6 + 0.4 * Math.sin(p.life * 0.03 + p.rot)));
      const s = p.size;
      ctx.drawImage(puff(p.color, 0.3), p.x - s, p.y - s, s * 2, s * 2);
      break;
    }
    case 'debris': {
      ctx.globalAlpha = base * (k > 0.75 ? (1 - k) / 0.25 : 1);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 3, p.size, (p.size * 2) / 3);
      // Hot edge while it is fresh.
      if (k < 0.5) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = base * (0.6 * (1 - k * 2));
        ctx.fillStyle = '#ff9a3c';
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, (p.size * 2) / 3);
      }
      ctx.restore();
      break;
    }
  }
  ctx.globalAlpha = base;
  ctx.globalCompositeOperation = 'source-over';
}

/**
 * Size the canvas to the device and return the scale: one art unit covers
 * `scale` CSS px and `scale * dpr` device px.
 */
export function fitCanvas(canvas: HTMLCanvasElement) {
  const dpr = Math.min(dprCap(), window.devicePixelRatio || 1);
  const cssW = window.innerWidth;
  const cssH = window.innerHeight;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  const scale = cssW >= 720 ? 4 : 3;
  return { dpr, cssW, cssH, scale, W: cssW / scale, H: cssH / scale };
}
