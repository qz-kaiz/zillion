// Draws the Zillion browser icon: a pixel-art rocket flying up and to the
// right on a dark space tile, in the game's palette. No image libraries:
// every pixel is sampled from simple shapes on a 32×32 grid, then written
// as PNG by hand.
//
//   npm run favicon                 → public/favicon.png (32px), public/apple-touch-icon.png (192px)
//   npm run favicon -- out.png 10   → also a preview at 10× scale

import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const N = 32;
type RGBA = [number, number, number, number];

const hex = (s: string, a = 255): RGBA => [
  parseInt(s.slice(1, 3), 16),
  parseInt(s.slice(3, 5), 16),
  parseInt(s.slice(5, 7), 16),
  a,
];

const C = {
  clear: hex('#000000', 0),
  tileTop: hex('#241a63'),
  tileBottom: hex('#0b0922'),
  tileEdge: hex('#3a2c8f'),
  outline: hex('#05040f'),
  hull: hex('#f1efff'),
  hullMid: hex('#c4bfee'),
  hullDark: hex('#8f7bff'),
  shine: hex('#ffffff'),
  nose: hex('#ff4f9a'),
  noseDark: hex('#b8306e'),
  band: hex('#ff4f9a'),
  fin: hex('#8a5cff'),
  finDark: hex('#5a3cc0'),
  rim: hex('#ffd23f'),
  rimDark: hex('#c9961a'),
  glass: hex('#3ee7ff'),
  glassDark: hex('#1d8fb8'),
  nozzle: hex('#4a4f6b'),
  flameCore: hex('#fff6c8'),
  flameMid: hex('#ffd23f'),
  flameOut: hex('#ff8a3d'),
  flameTip: hex('#ff4f9a'),
  star: hex('#ffd23f'),
  starHi: hex('#ffffff'),
  starDim: hex('#8f7bff'),
};

// Rocket frame: u runs along the body toward the nose, v across it.
// The rocket points up-right at 45°; light comes from the top left (v < 0).
const CX = 17.4;
const CY = 14.6;
const toRocket = (x: number, y: number) => {
  const dx = x + 0.5 - CX;
  const dy = CY - (y + 0.5);
  return { u: (dx + dy) / Math.SQRT2, v: (dx - dy) / Math.SQRT2 };
};

const BODY_W = 3.2;
const NOSE_START = 3.4;
const NOSE_TIP = 11.2;
/** The nose cone is painted from here to the tip. */
const CAP = 7.6;
const TAIL = -6.6;

/** Half-width of the hull at u, or -1 off the hull. */
function hullWidth(u: number): number {
  if (u > NOSE_TIP || u < TAIL) return -1;
  if (u >= NOSE_START) {
    const t = (u - NOSE_START) / (NOSE_TIP - NOSE_START);
    return BODY_W * Math.sqrt(Math.max(0, 1 - t * t));
  }
  // A slight taper toward the tail.
  return BODY_W - Math.max(0, -2.5 - u) * 0.1;
}

type Part = 'hull' | 'nose' | 'band' | 'fin' | 'rim' | 'glass' | 'nozzle' | 'flame' | null;

function partAt(u: number, v: number): { part: Part; shade: number } {
  const av = Math.abs(v);
  const w = hullWidth(u);
  // Shade: -1 lit edge … +1 shadow edge.
  const shade = w > 0 ? v / w : v / BODY_W;

  // Porthole.
  const pu = u - 0.4;
  const pr = Math.hypot(pu, v + 0.3);
  if (pr < 1.6) return { part: 'glass', shade: (pu * -0.6 + v + 0.3) / 1.6 };
  if (pr < 2.45) return { part: 'rim', shade: (v + 0.3 - pu) / 2.45 };

  if (w > 0 && av <= w) {
    if (u >= CAP) return { part: 'nose', shade };
    if (u >= 2.9 && u < 3.9) return { part: 'band', shade };
    if (u < -4.2 && u > -5.2) return { part: 'band', shade };
    return { part: 'hull', shade };
  }

  // Fins: swept back from the lower hull, one each side.
  if (u < -2.4 && u > -9.4) {
    const reach = BODY_W + (-2.4 - u) * 0.6;
    if (av < Math.min(reach, BODY_W + 3.3) && av > BODY_W - 0.4) return { part: 'fin', shade: Math.sign(v) * 0.7 };
  }

  // Nozzle bell.
  if (u <= TAIL && u > TAIL - 1.2 && av < 1.9) return { part: 'nozzle', shade };

  // Exhaust plume.
  const fu = TAIL - 1.2 - u;
  if (fu >= 0 && fu < 9) {
    const fw = 2.3 * Math.sqrt(1 - fu / 9);
    if (av < fw) return { part: 'flame', shade: av / Math.max(fw, 0.01) * 0.8 + fu / 11 };
  }
  return { part: null, shade: 0 };
}

function colorFor(part: Part, shade: number, u: number, v: number): RGBA {
  switch (part) {
    case 'hull':
      // A bright stripe running along the lit side.
      if (v < -1.2 && v > -2.2) return C.shine;
      return shade > 0.55 ? C.hullDark : shade > 0.1 ? C.hullMid : C.hull;
    case 'nose':
      if (v < -0.7 && v > -1.8 && u < NOSE_TIP - 1.4) return hex('#ff9cc6');
      return shade > 0.25 ? C.noseDark : C.nose;
    case 'band':
      return shade > 0.25 ? C.noseDark : C.band;
    case 'fin':
      return shade > 0 ? C.finDark : C.fin;
    case 'rim':
      return shade > 0.2 ? C.rimDark : C.rim;
    case 'glass':
      return shade < -0.45 ? C.shine : shade > 0.35 ? C.glassDark : C.glass;
    case 'nozzle':
      return C.nozzle;
    case 'flame':
      return shade < 0.35 ? C.flameCore : shade < 0.7 ? C.flameMid : shade < 1.0 ? C.flameOut : C.flameTip;
    default:
      return C.clear;
  }
}

function render(): RGBA[][] {
  const img: RGBA[][] = [];
  const parts: Part[][] = [];

  // Background tile: a rounded square with a vertical gradient.
  const R = 6;
  for (let y = 0; y < N; y++) {
    img.push([]);
    parts.push([]);
    for (let x = 0; x < N; x++) {
      const qx = Math.max(R - x - 0.5, x + 0.5 - (N - R), 0);
      const qy = Math.max(R - y - 0.5, y + 0.5 - (N - R), 0);
      const d = Math.hypot(qx, qy);
      let c: RGBA = C.clear;
      if (d <= R) {
        const t = y / (N - 1);
        const mix = (a: number, b: number) => Math.round(a + (b - a) * t);
        c = [mix(C.tileTop[0], C.tileBottom[0]), mix(C.tileTop[1], C.tileBottom[1]), mix(C.tileTop[2], C.tileBottom[2]), 255];
        if (d > R - 1 || x === 0 || y === 0 || x === N - 1 || y === N - 1) c = C.tileEdge;
      }
      img[y]!.push(c);
      const { u, v } = toRocket(x, y);
      parts[y]!.push(partAt(u, v).part);
    }
  }

  // Stars before the rocket so it can pass in front of them.
  const plus = (x: number, y: number, arm: number, core: RGBA, tip: RGBA) => {
    img[y]![x] = core;
    for (let i = 1; i <= arm; i++) {
      const c = i === arm ? tip : core;
      img[y]![x + i] = c;
      img[y]![x - i] = c;
      img[y + i]![x] = c;
      img[y - i]![x] = c;
    }
  };
  plus(7, 6, 2, C.starHi, C.star);
  plus(25, 24, 1, C.star, C.starDim);
  img[4]![19] = C.starDim;
  img[11]![28] = C.star;
  img[27]![9] = C.starDim;
  img[21]![4] = C.starHi;
  img[15]![26] = C.starDim;

  // Rocket and flame.
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const { u, v } = toRocket(x, y);
      const { part, shade } = partAt(u, v);
      if (part) img[y]![x] = colorFor(part, shade, u, v);
    }
  }

  // A one-pixel ink outline around the ship (not the flame), the classic sprite look.
  const solid = (x: number, y: number) => {
    const p = parts[y]?.[x];
    return !!p && p !== 'flame';
  };
  for (let y = 1; y < N - 1; y++) {
    for (let x = 1; x < N - 1; x++) {
      if (parts[y]![x]) continue;
      if (solid(x + 1, y) || solid(x - 1, y) || solid(x, y + 1) || solid(x, y - 1)) img[y]![x] = C.outline;
    }
  }
  return img;
}

// ---------- PNG ----------

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (buf: Buffer) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type: string, data: Buffer) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

function png(img: RGBA[][], scale: number): Buffer {
  const size = N * scale;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  let o = 0;
  for (let y = 0; y < size; y++) {
    raw[o++] = 0; // no filter
    for (let x = 0; x < size; x++) {
      const p = img[Math.floor(y / scale)]![Math.floor(x / scale)]!;
      raw[o++] = p[0];
      raw[o++] = p[1];
      raw[o++] = p[2];
      raw[o++] = p[3];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const art = render();
writeFileSync('public/favicon.png', png(art, 1));
writeFileSync('public/apple-touch-icon.png', png(art, 6));
const [preview, scale] = process.argv.slice(2);
if (preview) writeFileSync(preview, png(art, Number(scale) || 10));
console.log('wrote public/favicon.png (32px) and public/apple-touch-icon.png (192px)');
