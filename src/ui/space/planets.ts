// High-detail planets for the space scenes: smooth shading, noise-based
// surface texture, soft rings and glowing atmospheres. Rendered once per
// size into an offscreen canvas at device resolution, then cached.

import { BODY_STYLES, type BodyId } from './pixels';

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

export function hash3(x: number, y: number, z: number, seed: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function noise3(x: number, y: number, z: number, seed: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fy = y - yi;
  const fz = z - zi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const w = fz * fz * (3 - 2 * fz);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => hash3(xi + dx, yi + dy, zi + dz, seed);
  return l(
    l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v),
    l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v),
    w,
  );
}

export function fbm(x: number, y: number, z: number, seed: number, oct = 4) {
  let sum = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    sum += amp * noise3(x * f, y * f, z * f, seed + i * 17);
    f *= 2.03;
    amp *= 0.5;
  }
  return sum / (1 - Math.pow(0.5, oct));
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

function rampAt(ramp: RGB[], v: number): RGB {
  const f = Math.max(0, Math.min(0.9999, v)) * (ramp.length - 1);
  const i = Math.floor(f);
  const t = f - i;
  const a = ramp[i]!;
  const b = ramp[Math.min(ramp.length - 1, i + 1)]!;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const cache = new Map<string, HTMLCanvasElement>();
const MAX_R = 420;

/** Extra room around the disk (as a multiple of r) for rings and glow. */
export function hdPadding(id: BodyId) {
  const ring = BODY_STYLES[id].ring;
  return ring ? ring.outer + 0.08 : 1.22;
}

/**
 * A smooth planet of radius r device pixels (capped, so very large bodies
 * are drawn scaled up). Returns the canvas and the radius it was built at.
 */
export function hdBodySprite(id: BodyId, rWanted: number): { canvas: HTMLCanvasElement; r: number } {
  const r = Math.max(4, Math.min(MAX_R, Math.round(rWanted / 4) * 4 || 4));
  const key = `${id}:${r}`;
  const hit = cache.get(key);
  if (hit) return { canvas: hit, r };

  const style = BODY_STYLES[id];
  const pad = hdPadding(id);
  const size = Math.ceil(r * pad) * 2 + 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const c = size / 2;
  const ramp = style.ramp.map(hex);
  const alt = style.alt?.map(hex);
  const seed = id.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) >>> 0;
  const atm = style.atmosphere ? hex(style.atmosphere) : null;
  const ring = style.ring;
  const ringRamp = ring?.ramp.map(hex);

  // Craters: fixed spots on the sphere.
  const craterRand = (i: number) => hash3(i, 3, 7, seed);
  const craters = style.craters
    ? Array.from({ length: 14 }, (_, i) => ({
        x: craterRand(i) * 1.7 - 0.85,
        y: craterRand(i + 50) * 1.7 - 0.85,
        r: 0.05 + craterRand(i + 99) * 0.14,
      }))
    : [];

  const L = { x: -0.58, y: -0.48, z: 0.66 };
  const data = img.data;

  const blend = (i: number, col: RGB, a: number) => {
    // Composite col over what is already there.
    const da = data[i + 3]! / 255;
    const oa = a + da * (1 - a);
    if (oa <= 0) return;
    data[i] = (col[0] * a + data[i]! * da * (1 - a)) / oa;
    data[i + 1] = (col[1] * a + data[i + 1]! * da * (1 - a)) / oa;
    data[i + 2] = (col[2] * a + data[i + 2]! * da * (1 - a)) / oa;
    data[i + 3] = oa * 255;
  };

  const ringColor = (x: number, y: number, front: boolean): [RGB, number] | null => {
    if (!ring || !ringRamp) return null;
    const dx = (x + 0.5 - c) / r;
    const dy = (y + 0.5 - c) / r / ring.tilt;
    const d = Math.hypot(dx, dy);
    if (d < ring.inner || d > ring.outer) return null;
    if (dy > 0 !== front) return null;
    const t = (d - ring.inner) / (ring.outer - ring.inner);
    const stripes = 0.55 + 0.25 * Math.sin(t * 40) + 0.2 * Math.sin(t * 13 + 1);
    const gap = t > 0.62 && t < 0.68 ? 0.15 : 1;
    const edge = smooth(0, 0.06, t) * smooth(1, 0.94, t);
    // Brightness eases across the planet's midline so the two halves meet without a seam.
    const light = 0.62 + 0.38 * smooth(-0.35, 0.35, dy);
    return [rampAt(ringRamp, stripes * light), 0.85 * gap * edge];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const back = ringColor(x, y, false);
      if (back) blend(i, back[0], back[1]);

      const nx = (x + 0.5 - c) / r;
      const ny = (y + 0.5 - c) / r;
      const d2 = nx * nx + ny * ny;
      const d = Math.sqrt(d2);

      if (d2 > 1) {
        if (atm && d < 1.22) {
          const k = 1 - (d - 1) / 0.22;
          const lit = Math.max(0.15, (-nx * 0.6 - ny * 0.5) / d + 0.5);
          blend(i, atm, k * k * 0.55 * lit);
        }
        const front = ringColor(x, y, true);
        if (front) blend(i, front[0], front[1]);
        continue;
      }

      const nz = Math.sqrt(1 - d2);
      const diffuse = Math.max(0, nx * L.x + ny * L.y + nz * L.z);
      const light = 0.07 + Math.pow(diffuse, 0.85) * 0.98;
      const tex = fbm(nx * 3 + 11, ny * 3, nz * 3, seed);
      let col: RGB;

      if (style.earth && alt) {
        const land = smooth(0.5, 0.56, fbm(nx * 2.4, ny * 2.4, nz * 2.4, seed + 5, 5));
        const sea = rampAt(ramp, light * (0.85 + tex * 0.2));
        const ground = rampAt(alt, light * (0.75 + tex * 0.4));
        col = mix(sea, ground, land);
        const cloud = smooth(0.56, 0.72, fbm(nx * 4 + 3, ny * 6, nz * 4, seed + 9, 4));
        col = mix(col, [255, 255, 255], cloud * 0.75 * Math.min(1, light + 0.1));
      } else if (style.bands && alt) {
        const turb = (fbm(nx * 5, ny * 2, nz * 5, seed + 3) - 0.5) * 0.5;
        const band = Math.sin((ny + turb * 0.35) * style.bands * Math.PI + seed * 0.1);
        const k = smooth(-0.35, 0.35, band);
        col = mix(rampAt(ramp, Math.min(0.92, light * (0.84 + tex * 0.12))), rampAt(alt, Math.min(0.92, light * (0.84 + tex * 0.12))), k);
        if (id === 'jupiter') {
          const sx = (nx + 0.25) / 0.2;
          const sy = (ny - 0.32) / 0.11;
          const spot = 1 - smooth(0.6, 1, Math.hypot(sx, sy));
          col = mix(col, [204, 92, 60], spot * 0.85 * light);
        }
      } else {
        col = rampAt(ramp, light * (0.82 + tex * 0.3));
      }

      for (const cr of craters) {
        const cd = Math.hypot(nx - cr.x, ny - cr.y) / cr.r;
        if (cd < 1.15) {
          const rim = smooth(0.75, 0.95, cd) * smooth(1.15, 0.95, cd);
          const bowl = 1 - smooth(0.6, 0.9, cd);
          col = mix(col, [0, 0, 0], bowl * 0.28);
          col = mix(col, [255, 255, 255], rim * 0.12 * diffuse);
        }
      }

      if (style.heart && alt) {
        const hx = (nx - 0.15) / 0.42;
        const hy = -(ny - 0.15) / 0.42 + 0.25;
        const f = Math.pow(hx * hx + hy * hy - 1, 3) - hx * hx * hy * hy * hy;
        const k = smooth(0.02, -0.02, f);
        col = mix(col, rampAt(alt, Math.max(0.1, diffuse) * 0.95 + 0.05), k);
      }

      // Rim light from the atmosphere.
      if (atm) col = mix(col, atm, Math.pow(1 - nz, 3) * 0.45 * Math.max(0.2, diffuse + 0.3));

      const edge = Math.min(1, (1 - d) * r * 1.2);
      blend(i, col, edge);
      const front = ringColor(x, y, true);
      if (front) blend(i, front[0], front[1]);
    }
  }
  ctx.putImageData(img, 0, 0);
  cache.set(key, canvas);
  return { canvas, r };
}

/**
 * Draw a planet centred at (x, y) with radius r, in the context's current
 * units; pxPerUnit says how many device pixels one unit covers.
 */
export function drawPlanet(
  ctx: CanvasRenderingContext2D,
  id: BodyId,
  x: number,
  y: number,
  r: number,
  pxPerUnit: number,
  alpha = 1,
) {
  const { canvas, r: built } = hdBodySprite(id, r * pxPerUnit);
  const k = r / built;
  const w = canvas.width * k;
  const prev = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  const base = ctx.globalAlpha;
  ctx.globalAlpha = base * alpha;
  ctx.drawImage(canvas, x - w / 2, y - w / 2, w, w);
  ctx.globalAlpha = base;
  ctx.imageSmoothingEnabled = prev;
}
