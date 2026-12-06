// Earth for the solo launch pad: real continent outlines (North America,
// Greenland, the North Pacific with Hawaiʻi, eastern Asia), shallow seas,
// biomes by latitude, drifting cloud bands, sun glint, city lights on the
// night side and a thin blue atmosphere. It keeps a retro finish: chunky
// pixels and an ordered-dither colour palette.

import { fbm, noise3 } from './planets';

type RGB = [number, number, number];

// Simplified coastlines as [longitude, latitude] pairs.
const NORTH_AMERICA: number[][] = [
  [-166, 68.5], [-163, 70.2], [-156, 71.3], [-148, 70.3], [-141, 69.7], [-135, 69.3], [-128, 70.1],
  [-120, 69], [-110, 68], [-100, 67.8], [-95, 68.5], [-90, 68.8], [-85, 69.8], [-82, 66], [-87, 64],
  [-93, 61], [-94, 58.8], [-92, 57], [-85, 55.2], [-82, 52.8], [-79.5, 51.5], [-79, 54.5], [-77, 59],
  [-78, 62.3], [-73, 62], [-69, 59], [-65, 60], [-61.5, 56], [-57, 52], [-59, 48], [-65, 49], [-66, 45],
  [-70, 43.5], [-70, 41.5], [-74, 40.5], [-76, 38], [-75.5, 35.5], [-78, 34], [-81, 31.5], [-80.5, 28],
  [-80, 25.5], [-81.5, 25.5], [-82.7, 28], [-84, 30], [-89, 30.2], [-90, 29], [-94, 29.6], [-97.3, 27.5],
  [-97.5, 24], [-97.8, 22], [-96, 19], [-94, 18.2], [-91, 18.8], [-90.5, 21], [-87, 21.5], [-88, 18],
  [-88.5, 16], [-84, 15.8], [-83.3, 14.5], [-83.5, 11], [-81.5, 9], [-79.5, 9.5], [-77.5, 8.5], [-78, 7],
  [-80, 7.5], [-81.5, 8], [-83.5, 8.5], [-85.7, 10], [-87.5, 13], [-91, 13.9], [-94, 16], [-97, 15.8],
  [-101, 17.3], [-105, 19.5], [-105.6, 21.5], [-108, 25], [-112, 29], [-114.5, 31.5], [-114, 30],
  [-112, 27], [-110, 24], [-109.5, 23], [-112, 24.8], [-114.5, 27.8], [-116, 30.5], [-117.2, 32.6],
  [-118.5, 34], [-120.6, 34.6], [-122.5, 37.5], [-124, 40.5], [-124.5, 43], [-124, 46], [-124.7, 48.4],
  [-123, 49], [-127, 50.5], [-130, 54], [-133, 57.5], [-137, 58.5], [-140, 59.8], [-146, 60.5],
  [-151, 59.2], [-154, 57.5], [-158, 56], [-162, 55], [-164.5, 54.5], [-160, 56.5], [-157.5, 58.7],
  [-162, 59.8], [-165, 61], [-165, 63], [-161, 64.5], [-166, 65.5],
];
const ISLANDS: number[][][] = [
  // Baffin, Victoria, Ellesmere, Devon, Banks.
  [[-80, 73.5], [-72, 71.5], [-67, 69.5], [-62, 67], [-64, 65], [-66, 62], [-71, 62.8], [-74, 64.5], [-78, 64.5], [-73, 67], [-77, 69], [-85, 70], [-89, 71.5], [-85, 73.5]],
  [[-118, 73], [-104, 73.2], [-101, 70], [-108, 68.8], [-118, 70.5]],
  [[-90, 76.5], [-80, 76], [-75, 78.5], [-68, 80.5], [-62, 82], [-75, 83], [-90, 81.5], [-95, 79]],
  [[-95, 77], [-81, 76.5], [-80, 74.5], [-92, 74.5]],
  [[-125, 72], [-117, 72.5], [-116, 71], [-123, 71]],
  // Greenland.
  [[-73, 78], [-67, 76], [-58, 75.7], [-55, 72], [-54, 69], [-52, 66], [-50, 63], [-44, 60], [-42, 61], [-40, 64.5], [-35, 66], [-22, 70.5], [-20, 74], [-18, 77], [-19, 80], [-12, 81.5], [-30, 83.5], [-45, 82.5], [-60, 82], [-65, 81], [-72, 79.5]],
  // Iceland, Cuba, Hispaniola.
  [[-24, 65.5], [-18, 66.5], [-13.5, 65], [-18.5, 63.4], [-22.5, 63.8]],
  [[-85, 21.8], [-82, 23.1], [-77, 22.2], [-74.2, 20.2], [-77.7, 19.9], [-80, 21.8]],
  [[-74.5, 19.8], [-68.4, 18.6], [-71, 17.6], [-74.4, 18.4]],
  // Northern South America.
  [[-77.4, 8.6], [-75.5, 10.5], [-72, 12], [-71, 11], [-68, 10.5], [-62, 10.7], [-60.5, 8.5], [-57, 6], [-52, 5], [-50, 1], [-48, -3], [-81, -3], [-80, 1], [-78.8, 1.8], [-77.3, 4], [-77.4, 7]],
  // Eastern Asia (closed far to the west, out of view).
  [[100, 76], [113, 74], [130, 72], [140, 72.5], [150, 71.5], [160, 69.5], [170, 70], [180, 69], [190, 66], [186, 64.5], [181, 62.5], [178, 62.5], [174, 61.8], [170, 60], [164, 59.8], [163, 57.5], [162, 56], [160, 53], [156.5, 51], [156, 57], [160, 61], [155, 59.2], [151, 59.2], [143, 59.3], [141, 58.5], [137, 54], [141, 53], [141, 48.5], [138, 46], [135, 43.5], [131, 42.5], [129.5, 41], [129, 38], [127, 35], [126, 37], [124.5, 40], [121.5, 39], [119, 39.5], [122, 37], [120, 33], [122, 30], [118, 24.5], [110, 21], [106, 10], [100, 10]],
  // Japan and Sakhalin.
  [[141, 45.5], [145.5, 43.3], [142, 42], [141.5, 40], [140, 35], [136, 33.5], [131, 31], [130, 33.5], [132.5, 35.5], [136, 36], [139.5, 38], [140, 41]],
  [[142, 54], [143.5, 53], [143, 47], [142, 46], [141.8, 50]],
];
// Small islands as [lon, lat, radius in degrees]. Hawaiʻi is drawn a touch large.
const DOTS: number[][] = [
  [-155.5, 19.6, 0.85], [-156.3, 20.8, 0.45], [-157.0, 21.13, 0.28], [-158.0, 21.45, 0.38], [-159.5, 22.05, 0.32], [-160.2, 21.9, 0.15],
  [-166.5, 53.8, 0.5], [-170, 52.8, 0.35], [-174, 52, 0.35], [-177.5, 51.8, 0.35], [178, 51.8, 0.3], [173, 52.8, 0.3],
  [-153, 57.5, 0.7], [-135.5, 57.5, 0.6], [-132.5, 53.5, 0.6], [-125.5, 49.6, 0.9],
];

let maskCache: { data: Uint8ClampedArray; w: number; h: number } | null = null;
const MW = 1440;
const MH = 720;

function landMask() {
  if (maskCache) return maskCache;
  const c = document.createElement('canvas');
  c.width = MW;
  c.height = MH;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  const px = (lon: number) => ((lon + 180) / 360) * MW;
  const py = (lat: number) => ((90 - lat) / 180) * MH;
  for (const shift of [-360, 0, 360]) {
    for (const poly of [NORTH_AMERICA, ...ISLANDS]) {
      g.beginPath();
      poly.forEach(([lon, lat], i) => (i ? g.lineTo(px(lon! + shift), py(lat!)) : g.moveTo(px(lon! + shift), py(lat!))));
      g.closePath();
      g.fill();
    }
    for (const [lon, lat, r] of DOTS) {
      g.beginPath();
      g.ellipse(px(lon! + shift), py(lat!), (r! / 360) * MW / Math.cos((lat! * Math.PI) / 180), (r! / 180) * MH, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  maskCache = { data: g.getImageData(0, 0, MW, MH).data, w: MW, h: MH };
  return maskCache;
}

function landAt(lon: number, lat: number) {
  const m = landMask();
  const x = ((((lon + 180) / 360) * MW) % MW + MW) % MW;
  const y = Math.max(0, Math.min(MH - 1, ((90 - lat) / 180) * MH));
  // Bilinear sample so coasts stay smooth.
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const at = (xx: number, yy: number) => m.data[((Math.min(MH - 1, yy) * MW + (xx % MW)) << 2) + 3]! / 255;
  const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
  const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
  return a + (b - a) * fy;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];
const sm = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

const C = {
  deep: hex('#0a1f4d'),
  ocean: hex('#123f86'),
  shallow: hex('#1f78a8'),
  reef: hex('#35a7b8'),
  ice: hex('#eef4fb'),
  tundra: hex('#8d927c'),
  boreal: hex('#2c4d2c'),
  forest: hex('#3b6b31'),
  grass: hex('#748c40'),
  dry: hex('#a99258'),
  desert: hex('#cfa96c'),
  rock: hex('#7a6656'),
  jungle: hex('#2a6a2f'),
  cloud: hex('#f6f9ff'),
  air: hex('#78c4ff'),
  dusk: hex('#ff9a6a'),
  city: hex('#ffd27a'),
};

// The view: looking at the North Pacific and North America.
const VIEW_LAT = (-12 * Math.PI) / 180;
const VIEW_LON = -125;
const DEG = 180 / Math.PI;

const cache = new Map<string, HTMLCanvasElement>();

/** Earth rendered at radius r sprite pixels (only the top part, which is all we ever see). */
export function earthSprite(r: number): HTMLCanvasElement {
  const key = String(r);
  const hit = cache.get(key);
  if (hit) return hit;
  const pad = Math.ceil(r * 0.09) + 2;
  const size = (r + pad) * 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const c = size / 2;
  const L = { x: -0.62, y: -0.55, z: 0.56 };
  const Ln = Math.hypot(L.x, L.y, L.z);
  L.x /= Ln;
  L.y /= Ln;
  L.z /= Ln;
  // Half vector between the light and the viewer, for sun glint on water.
  const Hv = { x: L.x, y: L.y, z: L.z + 1 };
  const Hn = Math.hypot(Hv.x, Hv.y, Hv.z);
  const sinV = Math.sin(VIEW_LAT);
  const cosV = Math.cos(VIEW_LAT);
  const yMax = Math.min(size, Math.ceil(c + r * 0.15));

  const put = (x: number, y: number, col: RGB, a: number) => {
    const i = (y * size + x) * 4;
    const d = BAYER[(y & 3) * 4 + (x & 3)]!;
    // Retro palette: 5 bits per channel with ordered dithering.
    const q = 255 / 31;
    data[i] = Math.max(0, Math.min(255, Math.round(col[0] / q + d) * q));
    data[i + 1] = Math.max(0, Math.min(255, Math.round(col[1] / q + d) * q));
    data[i + 2] = Math.max(0, Math.min(255, Math.round(col[2] / q + d) * q));
    data[i + 3] = a >= 1 ? 255 : Math.round(Math.max(0, Math.min(1, a + d * 0.5)) * 4) * 63.75;
  };

  for (let y = 0; y < yMax; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5 - c) / r;
      const ny = (y + 0.5 - c) / r;
      const d2 = nx * nx + ny * ny;
      const d = Math.sqrt(d2);

      // Beyond the limb: the glow is drawn live (smooth) in drawEarth.
      if (d2 > 1) {
        continue;
      }

      const nz = Math.sqrt(1 - d2);
      // View space → latitude / longitude (inverse orthographic projection).
      const up = -ny;
      const lat = Math.asin(nz * sinV + up * cosV) * DEG;
      const lon = VIEW_LON + Math.atan2(nx, nz * cosV - up * sinV) * DEG;
      // Unit vector on the globe for 3D noise (so there are no seams).
      const la = lat / DEG;
      const lo = lon / DEG;
      const gx = Math.cos(la) * Math.cos(lo);
      const gy = Math.sin(la);
      const gz = Math.cos(la) * Math.sin(lo);

      // Ragged coastlines: warp the lookup a little.
      const wx = (noise3(gx * 9, gy * 9, gz * 9, 41) - 0.5) * 1.6;
      const wy = (noise3(gx * 9 + 5, gy * 9, gz * 9, 43) - 0.5) * 1.2;
      const land = sm(0.42, 0.58, landAt(lon + wx, lat + wy));
      let near = 0;
      if (land < 0.5) {
        near = Math.max(landAt(lon + 1.6, lat), landAt(lon - 1.6, lat), landAt(lon, lat + 1.2), landAt(lon, lat - 1.2));
        near = Math.max(near * 0.6, Math.max(landAt(lon + 0.7, lat), landAt(lon - 0.7, lat), landAt(lon, lat + 0.55), landAt(lon, lat - 0.55)));
      }

      const tex = fbm(gx * 6, gy * 6, gz * 6, 7, 4);
      const diffuse = nx * L.x + ny * L.y + nz * L.z;
      const day = sm(-0.12, 0.25, diffuse);
      const light = 0.1 + Math.max(0, diffuse) * 0.95;

      // Ocean.
      let col: RGB = mix(C.deep, C.ocean, sm(0.25, 0.75, tex));
      col = mix(col, C.shallow, near * 0.8);
      col = mix(col, C.reef, Math.max(0, near - 0.7) * 1.6);

      // Land biomes by latitude, moisture and height.
      if (land > 0.01) {
        const absLat = Math.abs(lat);
        const temp = 1 - absLat / 75 + (tex - 0.5) * 0.25;
        const moist = fbm(gx * 4 + 9, gy * 4, gz * 4, 19, 4);
        const height = fbm(gx * 11, gy * 11, gz * 11, 29, 4);
        // Dry belt of the American Southwest and northern Mexico.
        const sw = sm(5, 0, Math.abs(lon + 110) - 9) * sm(6, 0, Math.abs(lat - 30) - 7);
        let g: RGB;
        if (temp < 0.08) g = C.ice;
        else if (temp < 0.22) g = mix(C.tundra, C.ice, sm(0.18, 0.1, temp));
        else if (temp < 0.42) g = mix(C.boreal, C.tundra, sm(0.3, 0.22, temp));
        else if (temp < 0.62) g = mix(C.forest, C.grass, sm(0.45, 0.62, moist));
        else if (temp < 0.78) g = mix(C.grass, C.dry, sm(0.45, 0.65, moist));
        else g = mix(C.jungle, C.forest, sm(0.4, 0.6, moist));
        g = mix(g, mix(C.desert, C.dry, tex), sw * 0.9);
        // Greenland's ice sheet.
        if (lon > -60 && lon < -15 && lat > 61) g = mix(g, C.ice, sm(61, 64, lat) * 0.95);
        // Mountain ridges (the Rockies get extra).
        const rockies = sm(10, 0, Math.abs(lon + 115 + (lat - 45) * 0.45) - 4) * sm(0, 4, lat - 30) * sm(70, 62, lat);
        const ridge = 1 - Math.abs(height * 2 - 1);
        g = mix(g, C.rock, sm(0.72, 0.9, ridge) * (0.25 + rockies * 0.6));
        if (rockies > 0.3 && ridge > 0.85 && lat > 42) g = mix(g, C.ice, 0.5);
        g = mul(g, 0.9 + tex * 0.2);
        col = mix(col, g, land);
      }

      // Clouds: swirling bands, with shadows cast toward the night side.
      const cw = fbm(gx * 3 + 1, gy * 3, gz * 3, 51, 3);
      const cloudAt = (ox: number, oy: number, oz: number) => {
        const v = fbm((gx + ox) * 5 + cw * 2.2, (gy + oy) * 9 + cw * 1.5, (gz + oz) * 5, 61, 5);
        const band = 0.55 + 0.45 * Math.cos((lat + cw * 18) / 9);
        return sm(0.5, 0.7, v * (0.75 + band * 0.35));
      };
      const cloud = cloudAt(0, 0, 0);
      const shadow = cloudAt(-0.012, 0.012, 0.0);
      col = mul(col, 1 - shadow * 0.35);

      // Lighting, with a warm band along the terminator.
      col = mul(col, light);
      const dusk = sm(0.25, 0.0, Math.abs(diffuse - 0.04)) * 0.5;
      col = mix(col, C.dusk, dusk * 0.35);

      // Sun glint on open water.
      if (land < 0.5) {
        const nh = Math.max(0, (nx * Hv.x + ny * Hv.y + nz * Hv.z) / Hn);
        const glint = Math.pow(nh, 70) * 0.9 * (1 - land) * (1 - cloud);
        col = mix(col, [255, 248, 225], glint);
      }

      // Cloud layer on top.
      const cl = mix(C.cloud, [150, 165, 200], 1 - Math.max(0, Math.min(1, diffuse * 1.3 + 0.15)));
      col = mix(col, mul(cl, 0.25 + 0.8 * Math.max(0, diffuse + 0.1)), cloud * 0.92);

      // City lights glow on the night side.
      if (land > 0.5 && day < 0.6 && Math.abs(lat) < 62) {
        const cities = noise3(gx * 60, gy * 60, gz * 60, 77) * noise3(gx * 14, gy * 14, gz * 14, 78);
        const lit = sm(0.32, 0.5, cities) * (1 - day) * (1 - cloud);
        col = mix(col, C.city, lit * 0.9);
      }

      // Thin blue atmosphere toward the limb.
      const rim = Math.pow(1 - nz, 2.2);
      col = mix(col, mul(C.air, 0.35 + 0.75 * Math.max(0, diffuse + 0.25)), rim * 0.75);

      const edge = Math.min(1, (1 - d) * r * 1.5);
      put(x, y, col, edge);
    }
  }
  ctx.putImageData(img, 0, 0);
  cache.set(key, canvas);
  return canvas;
}

/** Sprite pixels per art pixel for an Earth of radius r art px. */
function density(r: number) {
  return Math.max(1, Math.min(2, 520 / r));
}

/** Warm the cache in idle time so the first frame with Earth is quick. */
export function prepareEarth(r: number) {
  const run = () => earthSprite(Math.round(r * density(r)));
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback;
  if (ric) ric(run);
  else setTimeout(run, 50);
}

/** Draw Earth centred at (x, y) with radius r, in art units, with crisp pixels. */
export function drawEarth(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const k = density(r);
  const sprite = earthSprite(Math.round(r * k));
  const w = sprite.width / k;
  const prev = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, x - w / 2, y - w / 2, w, w);
  ctx.imageSmoothingEnabled = prev;
  // Atmosphere: a thin blue halo, brighter on the sunlit side.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const halo = ctx.createRadialGradient(x, y, r * 0.985, x, y, r * 1.075);
  halo.addColorStop(0, 'rgba(150,215,255,0.55)');
  halo.addColorStop(0.35, 'rgba(90,170,255,0.25)');
  halo.addColorStop(1, 'rgba(60,120,255,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.08, 0, Math.PI * 2);
  ctx.arc(x, y, r * 0.98, 0, Math.PI * 2, true);
  ctx.fill('evenodd');
  const sun = ctx.createRadialGradient(x - r * 0.45, y - r * 0.75, 0, x - r * 0.45, y - r * 0.75, r * 0.9);
  sun.addColorStop(0, 'rgba(170,225,255,0.22)');
  sun.addColorStop(1, 'rgba(170,225,255,0)');
  ctx.fillStyle = sun;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.08, 0, Math.PI * 2);
  ctx.arc(x, y, r * 0.99, 0, Math.PI * 2, true);
  ctx.fill('evenodd');
  ctx.restore();
}
