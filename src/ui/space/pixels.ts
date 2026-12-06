// Procedural pixel art: planets, the rocket and Earth, drawn into small
// offscreen canvases and scaled up with nearest-neighbour for a 32-bit look.
// Shading uses a 4x4 Bayer dither across a short palette ramp.

import type { DestinationId } from '../../core/scoring';

export type BodyId = DestinationId | 'earth';

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

type RGB = [number, number, number];
const hex = (h: string): RGB => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];

interface BodyStyle {
  /** Dark → light ramp. */
  ramp: string[];
  /** Secondary ramp used by bands, spots, seas. */
  alt?: string[];
  bands?: number;
  craters?: boolean;
  ring?: { tilt: number; ramp: string[]; inner: number; outer: number };
  atmosphere?: string;
  heart?: boolean;
  earth?: boolean;
}

export const BODY_STYLES: Record<BodyId, BodyStyle> = {
  earth: {
    ramp: ['#0b1d4a', '#123a8a', '#1f63c9', '#4d9bf0'],
    alt: ['#123d1e', '#1f6b2e', '#3f9f3c', '#86d05a'],
    earth: true,
    atmosphere: '#7fd4ff',
  },
  moon: { ramp: ['#2c2b3a', '#57566b', '#8f8da3', '#cfcde0', '#f1f0fa'], craters: true },
  mercury: { ramp: ['#2b211e', '#5a4740', '#8f776b', '#bba497', '#e0d0c4'], craters: true },
  venus: {
    ramp: ['#4a2d0f', '#8f5b1e', '#d39a45', '#f2cf87', '#fff0c9'],
    alt: ['#6b4317', '#b77a32', '#e6b665', '#f9e0a8'],
    bands: 3,
    atmosphere: '#ffe2a0',
  },
  mars: {
    ramp: ['#3a0f0b', '#7a2214', '#c2442a', '#e8784e', '#ffb08a'],
    alt: ['#2a0a08', '#5c190f', '#94301d', '#c25236'],
    craters: true,
  },
  jupiter: {
    ramp: ['#3d2414', '#7a4b2a', '#c48a5a', '#e9c29a', '#fbe7cf'],
    alt: ['#5a2c18', '#9b4f2c', '#d07a4a', '#efa874'],
    bands: 7,
  },
  saturn: {
    ramp: ['#3e3220', '#7c6743', '#c3a873', '#ead39d', '#fff3cf'],
    alt: ['#5d4a2c', '#9a8152', '#d2b67e', '#f0dca8'],
    bands: 5,
    ring: { tilt: 0.32, ramp: ['#5b4d35', '#a08b62', '#d9c493', '#f5e7bf'], inner: 1.3, outer: 2.15 },
  },
  uranus: {
    ramp: ['#0f3a40', '#1f6f78', '#46b2b8', '#8ce3e3', '#d4fbf8'],
    ring: { tilt: 0.9, ramp: ['#1f4f55', '#4a8f95', '#8fd1d1', '#c9f2f0'], inner: 1.45, outer: 1.75 },
    atmosphere: '#a6fff6',
  },
  neptune: {
    ramp: ['#0a1450', '#1a2fa0', '#2f5ae6', '#5f8dff', '#a9c3ff'],
    alt: ['#081040', '#13237a', '#2442b8', '#3d6af0'],
    bands: 4,
    atmosphere: '#7ea4ff',
  },
  pluto: {
    ramp: ['#2d1f1a', '#5e4436', '#9b7a63', '#cdb197', '#f2e2cc'],
    alt: ['#6b5040', '#c8ad94', '#efdcc6', '#fff6ea'],
    craters: true,
    heart: true,
  },
};

/** Representative color for UI chips, pips and labels. */
export const BODY_COLOR: Record<BodyId, string> = {
  earth: '#4d9bf0',
  moon: '#cfcde0',
  mercury: '#bba497',
  venus: '#f2cf87',
  mars: '#e8784e',
  jupiter: '#e9c29a',
  saturn: '#ead39d',
  uranus: '#8ce3e3',
  neptune: '#5f8dff',
  pluto: '#cdb197',
};

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cache = new Map<string, HTMLCanvasElement>();

/**
 * A planet sprite with radius r (in art pixels). The canvas is larger than
 * 2r when the body has a ring; draw it centered.
 */
export function bodySprite(id: BodyId, r: number): HTMLCanvasElement {
  const key = `${id}:${r}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const style = BODY_STYLES[id];
  const pad = style.ring ? Math.ceil(r * (style.ring.outer - 1)) + 2 : 3;
  const size = (r + pad) * 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const c = size / 2;
  const ramp = style.ramp.map(hex);
  const alt = style.alt?.map(hex);
  const rand = seeded(id.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7));

  const craters = style.craters
    ? Array.from({ length: Math.max(4, Math.round(r / 3)) }, () => ({
        x: (rand() * 2 - 1) * 0.8,
        y: (rand() * 2 - 1) * 0.8,
        r: 0.08 + rand() * 0.16,
      }))
    : [];
  const continents = style.earth
    ? Array.from({ length: 14 }, () => ({ x: rand() * 1.8 - 0.9, y: -0.95 + rand() * 0.6, r: 0.06 + rand() * 0.14 }))
    : [];
  const bandOffsets = Array.from({ length: 16 }, () => rand());

  const put = (x: number, y: number, col: RGB, a = 255) => {
    const i = (y * size + x) * 4;
    img.data[i] = col[0];
    img.data[i + 1] = col[1];
    img.data[i + 2] = col[2];
    img.data[i + 3] = a;
  };
  const dith = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)]!;
  const shadeFrom = (rmp: RGB[], v: number, x: number, y: number): RGB => {
    const f = Math.max(0, Math.min(0.999, v)) * (rmp.length - 1);
    const lo = Math.floor(f);
    const idx = f - lo > dith(x, y) ? lo + 1 : lo;
    return rmp[Math.min(rmp.length - 1, idx)]!;
  };

  const ring = style.ring;
  const ringAt = (x: number, y: number, front: boolean) => {
    if (!ring) return;
    const dx = (x + 0.5 - c) / r;
    const dy = (y + 0.5 - c) / r / ring.tilt;
    const d = Math.hypot(dx, dy);
    if (d < ring.inner || d > ring.outer) return;
    const isFront = dy > 0;
    if (isFront !== front) return;
    const t = (d - ring.inner) / (ring.outer - ring.inner);
    const stripe = 0.55 + 0.45 * Math.sin(t * 18);
    const light = front ? 0.95 : 0.6;
    put(x, y, shadeFrom(ring.ramp.map(hex), stripe * light, x, y));
  };

  // Light comes from the upper left.
  const L = { x: -0.55, y: -0.5, z: 0.67 };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      ringAt(x, y, false);
      const nx = (x + 0.5 - c) / r;
      const ny = (y + 0.5 - c) / r;
      const d2 = nx * nx + ny * ny;
      if (d2 > 1) {
        if (style.atmosphere && d2 < 1.12 && dith(x, y) > 0.45) {
          put(x, y, hex(style.atmosphere), 110);
        }
        continue;
      }
      const nz = Math.sqrt(1 - d2);
      let light = Math.max(0, nx * L.x + ny * L.y + nz * L.z);
      light = 0.12 + light * 0.95;

      let rmp = ramp;
      if (style.bands && alt) {
        const k = Math.floor((ny + 1) * style.bands * 0.5 + bandOffsets[0]! * 0.8);
        const wobble = Math.sin(nx * 3 + bandOffsets[k % 16]! * 6) * 0.08;
        if ((k + Math.round(wobble * 10)) % 2 === 1) rmp = alt;
      }
      if (style.earth && alt) {
        if (continents.some((p) => Math.hypot(nx - p.x, (ny - p.y) * 1.3) < p.r)) rmp = alt;
      }
      for (const cr of craters) {
        const cd = Math.hypot(nx - cr.x, ny - cr.y);
        if (cd < cr.r) light *= cd > cr.r * 0.7 ? 1.15 : 0.72;
      }
      if (style.heart && alt) {
        const hx = (nx - 0.15) / 0.42;
        const hy = -(ny - 0.15) / 0.42 + 0.25;
        const heart = Math.pow(hx * hx + hy * hy - 1, 3) - hx * hx * hy * hy * hy < 0;
        if (heart) rmp = alt;
      }
      put(x, y, shadeFrom(rmp, light, x, y));
    }
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) ringAt(x, y, true);

  ctx.putImageData(img, 0, 0);
  cache.set(key, canvas);
  return canvas;
}

/** PNG data URL of a planet for use in <img> (chips, cards). */
export function bodyDataUrl(id: BodyId, r = 12): string {
  const key = `url:${id}:${r}`;
  const hit = cache.get(key);
  if (hit) return hit.dataset.url!;
  const c = bodySprite(id, r);
  const holder = document.createElement('canvas');
  holder.dataset.url = c.toDataURL();
  cache.set(key, holder);
  return holder.dataset.url;
}

// ---------- Rocket ----------

const ROCKET = [
  '.....r.....',
  '....rrr....',
  '....wWw....',
  '...wWWWw...',
  '...wbBbw...',
  '...wBcBw...',
  '...wbBbw...',
  '...wWWWw...',
  '...wWWWw...',
  '...wWrWw...',
  '..rwWrWwr..',
  '.rrwWWWwrr.',
  'rrrwWWWwrrr',
  'rr.gGGGg.rr',
  'r...ggg...r',
];
const ROCKET_COLORS: Record<string, string> = {
  w: '#a9b4d6',
  W: '#eef2ff',
  b: '#1d3b8f',
  B: '#3f8cff',
  c: '#b8f1ff',
  r: '#ff4f7b',
  g: '#4a4f6b',
  G: '#7a7f9e',
};

let rocketCanvas: HTMLCanvasElement | null = null;
export function rocketSprite(): HTMLCanvasElement {
  if (rocketCanvas) return rocketCanvas;
  const c = document.createElement('canvas');
  c.width = ROCKET[0]!.length;
  c.height = ROCKET.length;
  const ctx = c.getContext('2d')!;
  ROCKET.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const col = ROCKET_COLORS[ch];
      if (!col) return;
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }),
  );
  rocketCanvas = c;
  return c;
}

/** Flickering exhaust under the rocket, drawn directly in art pixels. */
export function drawFlame(ctx: CanvasRenderingContext2D, cx: number, top: number, power: number, t: number) {
  if (power <= 0) return;
  const cols = ['#fff6c2', '#ffd23f', '#ff8a2a', '#ff3d6b'];
  const len = Math.round((4 + power * 10) * (0.8 + 0.4 * Math.abs(Math.sin(t * 0.05))));
  for (let i = 0; i < len; i++) {
    const w = Math.max(1, Math.round((3 - (i / len) * 2.5) * (0.85 + 0.3 * Math.sin(t * 0.09 + i))));
    const col = cols[Math.min(cols.length - 1, Math.floor((i / len) * cols.length))]!;
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(cx - w / 2), top + i, w, 1);
  }
}
