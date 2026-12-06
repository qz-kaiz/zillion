// The deep-space backdrop shared by every scene: painted nebulae, layered
// twinkling stars, a black hole with a glowing accretion disk, a far-off
// spiral galaxy and the odd shooting star. It is drawn in CSS pixels at
// full device resolution, behind the pixel-art rockets.

export interface CosmosView {
  /** How far the camera has climbed, in CSS px. Things drift down as it rises. */
  travel: number;
  /** Climb speed in CSS px per ms, used for star streaks. */
  speed: number;
  /** 0..1: how much of deep space shows (dimmed under a daytime sky). */
  visibility?: number;
}

interface Star {
  x: number;
  y: number;
  size: number;
  color: string;
  phase: number;
  rate: number;
  alpha: number;
  sparkle: boolean;
}

interface Meteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  age: number;
  life: number;
}

/** How fast each layer drifts relative to the camera. */
const LAYER_DEPTH = [0.05, 0.11, 0.22];
const NEBULA_DEPTH = 0.035;
const FEATURE_DEPTH = 0.06;

const STAR_COLORS = ['#ffffff', '#ffffff', '#e4ecff', '#cfe0ff', '#fff1d8', '#ffd9ef', '#c9fff6'];

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

export class Cosmos {
  private w = 0;
  private h = 0;
  private dpr = 1;
  private t = 0;
  private layers: Star[][] = [[], [], []];
  private nebula: HTMLCanvasElement | null = null;
  private nebulaH = 0;
  private holeBack: HTMLCanvasElement | null = null;
  private holeFront: HTMLCanvasElement | null = null;
  private holeR = 0;
  private galaxy: HTMLCanvasElement | null = null;
  private galaxyR = 0;
  private sparkleCache = new Map<string, HTMLCanvasElement>();
  private meteors: Meteor[] = [];
  private nextMeteor = 2500;
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  resize(w: number, h: number, dpr: number) {
    const changed = Math.abs(w - this.w) > 40 || Math.abs(h - this.h) > 120 || dpr !== this.dpr || !this.nebula;
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    if (!changed) return;
    this.buildStars();
    this.buildNebula();
    this.buildBlackHole();
    this.buildGalaxy();
  }

  update(dt: number, view: CosmosView) {
    this.t += dt;
    if (this.reduced) return;
    if (this.t > this.nextMeteor && (view.visibility ?? 1) > 0.6 && view.speed < 0.25) {
      const fromRight = Math.random() < 0.7;
      const ang = 0.62 + (Math.random() - 0.5) * 0.3;
      const sp = 0.7 + Math.random() * 0.5;
      this.meteors.push({
        x: fromRight ? this.w * (0.45 + Math.random() * 0.55) : this.w * Math.random() * 0.5,
        y: this.h * Math.random() * 0.4,
        vx: (fromRight ? -1 : 1) * Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        len: 70 + Math.random() * 90,
        age: 0,
        life: 650 + Math.random() * 450,
      });
      this.nextMeteor = this.t + 5000 + Math.random() * 9000;
    }
    this.meteors = this.meteors.filter((m) => {
      m.age += dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      return m.age < m.life;
    });
  }

  /** Paint the backdrop. Expects an identity transform; leaves one behind. */
  draw(ctx: CanvasRenderingContext2D, view: CosmosView) {
    const { w, h, dpr } = this;
    const vis = view.visibility ?? 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;

    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0b0828');
    sky.addColorStop(0.55, '#07061a');
    sky.addColorStop(1, '#03020c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Nebulae: one tall tile that repeats as the camera climbs.
    if (this.nebula) {
      const off = mod(view.travel * NEBULA_DEPTH, this.nebulaH);
      ctx.globalAlpha = 0.35 + 0.65 * vis;
      ctx.drawImage(this.nebula, 0, off - this.nebulaH, w, this.nebulaH);
      ctx.drawImage(this.nebula, 0, off, w, this.nebulaH);
      ctx.globalAlpha = 1;
    }

    // Far features: a spiral galaxy and a black hole.
    const featureOff = view.travel * FEATURE_DEPTH;
    const period = h * 2.6;
    if (this.galaxy) {
      const gy = mod(h * 0.64 + featureOff, period) - h * 0.3;
      if (gy > -this.galaxyR * 2 && gy < h + this.galaxyR * 2) this.drawGalaxy(ctx, w * 0.17, gy, vis);
    }
    if (this.holeBack && this.holeFront) {
      const by = mod(h * 0.2 + featureOff + h * 0.3, period) - h * 0.3;
      if (by > -this.holeR * 4 && by < h + this.holeR * 4) this.drawBlackHole(ctx, w * 0.8, by, vis);
    }

    // Stars, nearest layer last. They stretch into streaks at speed.
    for (let li = 0; li < this.layers.length; li++) {
      const depth = LAYER_DEPTH[li]!;
      const off = view.travel * depth;
      const streak = Math.min(h * 0.35, Math.abs(view.speed) * depth * 110);
      const dir = view.speed >= 0 ? 1 : -1;
      for (const s of this.layers[li]!) {
        const y = mod(s.y + off, h + 40) - 20;
        const tw = this.reduced ? 1 : 0.62 + 0.38 * Math.sin(this.t * s.rate + s.phase);
        const a = s.alpha * tw * (0.25 + 0.75 * vis);
        if (a < 0.02) continue;
        if (streak > 2) {
          ctx.globalAlpha = Math.min(1, a * 1.1);
          ctx.strokeStyle = s.color;
          ctx.lineWidth = s.size;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(s.x, y - streak * dir);
          ctx.lineTo(s.x, y);
          ctx.stroke();
          continue;
        }
        ctx.globalAlpha = a;
        if (s.sparkle) {
          const sp = this.sparkle(s.color);
          const k = s.size * 7 * (0.85 + 0.15 * tw);
          ctx.drawImage(sp, s.x - k, y - k, k * 2, k * 2);
        } else if (s.size < 1.2) {
          ctx.fillStyle = s.color;
          ctx.fillRect(s.x - s.size / 2, y - s.size / 2, s.size, s.size);
        } else {
          ctx.fillStyle = s.color;
          ctx.beginPath();
          ctx.arc(s.x, y, s.size / 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1;

    // Shooting stars.
    for (const m of this.meteors) {
      const k = m.age / m.life;
      const fade = Math.sin(Math.PI * Math.min(1, k * 1.15));
      const sp = Math.hypot(m.vx, m.vy);
      const tx = m.x - (m.vx / sp) * m.len;
      const ty = m.y - (m.vy / sp) * m.len;
      const g = ctx.createLinearGradient(m.x, m.y, tx, ty);
      g.addColorStop(0, `rgba(255,255,255,${0.95 * fade * vis})`);
      g.addColorStop(0.3, `rgba(190,220,255,${0.45 * fade * vis})`);
      g.addColorStop(1, 'rgba(160,120,255,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();
      ctx.globalAlpha = fade * vis;
      const sp2 = this.sparkle('#ffffff');
      ctx.drawImage(sp2, m.x - 6, m.y - 6, 12, 12);
      ctx.globalAlpha = 1;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ---------- Builders ----------

  private buildStars() {
    const { w, h } = this;
    const rand = rng(1337);
    const total = Math.round((w * h) / 950);
    const share = [0.62, 0.29, 0.09];
    this.layers = share.map((f, li) =>
      Array.from({ length: Math.max(8, Math.round(total * f)) }, () => {
        const sparkle = li === 2 && rand() < 0.16;
        const size = li === 0 ? 0.5 + rand() * 0.5 : li === 1 ? 0.8 + rand() * 0.6 : 1.2 + rand() * 0.9;
        return {
          x: rand() * w,
          y: rand() * (h + 40),
          size,
          color: STAR_COLORS[Math.floor(rand() * STAR_COLORS.length)]!,
          phase: rand() * Math.PI * 2,
          rate: 0.0008 + rand() * 0.0026,
          alpha: li === 0 ? 0.35 + rand() * 0.35 : li === 1 ? 0.55 + rand() * 0.35 : 0.8 + rand() * 0.2,
          sparkle,
        };
      }),
    );
  }

  /** Soft glow with four diffraction spikes, for the brightest stars. */
  private sparkle(color: string): HTMLCanvasElement {
    const hit = this.sparkleCache.get(color);
    if (hit) return hit;
    const S = 64;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d')!;
    const m = S / 2;
    const glow = g.createRadialGradient(m, m, 0, m, m, m);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(0.08, color);
    glow.addColorStop(0.25, hexA(color, 0.25));
    glow.addColorStop(1, hexA(color, 0));
    g.fillStyle = glow;
    g.fillRect(0, 0, S, S);
    g.globalCompositeOperation = 'lighter';
    for (const dx of [1, 0]) {
      const lg = dx ? g.createLinearGradient(0, m, S, m) : g.createLinearGradient(m, 0, m, S);
      lg.addColorStop(0, hexA(color, 0));
      lg.addColorStop(0.5, hexA('#ffffff', 0.9));
      lg.addColorStop(1, hexA(color, 0));
      g.fillStyle = lg;
      if (dx) g.fillRect(0, m - 0.6, S, 1.2);
      else g.fillRect(m - 0.6, 0, 1.2, S);
    }
    this.sparkleCache.set(color, c);
    return c;
  }

  private buildNebula() {
    const { w, h } = this;
    const H = Math.round(h * 1.7);
    this.nebulaH = H;
    // Painted at up to CSS resolution; it is soft, so scaling up is fine.
    const k = Math.min(1, 1400 / Math.max(w, H));
    const cw = Math.max(1, Math.round(w * k));
    const ch = Math.max(1, Math.round(H * k));
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const g = c.getContext('2d')!;
    const rand = rng(424242);
    const unit = Math.min(cw, ch * 0.6);

    // Draw a blob, repeated above and below so the tile wraps seamlessly.
    const blob = (x: number, y: number, r: number, color: string, a: number) => {
      for (const oy of [-ch, 0, ch]) {
        const gr = g.createRadialGradient(x, y + oy, 0, x, y + oy, r);
        gr.addColorStop(0, hexA(color, a));
        gr.addColorStop(0.45, hexA(color, a * 0.45));
        gr.addColorStop(1, hexA(color, 0));
        g.fillStyle = gr;
        g.fillRect(x - r, y + oy - r, r * 2, r * 2);
      }
    };

    const clouds: { x: number; y: number; cols: string[]; spread: number; n: number }[] = [
      { x: 0.86, y: 0.08, cols: ['#ff4f9a', '#c03cff', '#ff8ac4'], spread: 0.5, n: 70 },
      { x: 0.1, y: 0.32, cols: ['#8a5cff', '#4a3cff', '#b98cff'], spread: 0.55, n: 80 },
      { x: 0.55, y: 0.6, cols: ['#2f6bff', '#3ee7ff', '#8a5cff'], spread: 0.45, n: 60 },
      { x: 0.25, y: 0.86, cols: ['#ff4f9a', '#8a5cff', '#ffb36b'], spread: 0.4, n: 50 },
    ];
    g.globalCompositeOperation = 'lighter';
    for (const cl of clouds) {
      let x = cl.x * cw;
      let y = cl.y * ch;
      let ang = rand() * Math.PI * 2;
      for (let i = 0; i < cl.n; i++) {
        ang += (rand() - 0.5) * 1.4;
        const step = unit * 0.05 * (0.5 + rand());
        x += Math.cos(ang) * step;
        y += Math.sin(ang) * step * 0.7;
        const r = unit * (0.08 + rand() * 0.22) * cl.spread * 2;
        blob(x, y, r, cl.cols[Math.floor(rand() * cl.cols.length)]!, 0.035 + rand() * 0.065);
        if (rand() < 0.18) blob(x, y, r * 0.3, '#ffffff', 0.025);
      }
    }
    // Dark dust lanes carve the clouds.
    g.globalCompositeOperation = 'destination-out';
    for (let lane = 0; lane < 4; lane++) {
      let x = rand() * cw;
      let y = rand() * ch;
      let ang = rand() * Math.PI * 2;
      for (let i = 0; i < 40; i++) {
        ang += (rand() - 0.5) * 0.6;
        x += Math.cos(ang) * unit * 0.025;
        y += Math.sin(ang) * unit * 0.025;
        blob(x, y, unit * (0.03 + rand() * 0.06), '#000000', 0.12 + rand() * 0.12);
      }
    }
    // Star dust: faint grains clustered in the bright regions.
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < Math.round((cw * ch) / 260); i++) {
      const cl = clouds[Math.floor(rand() * clouds.length)]!;
      const rr = Math.pow(rand(), 0.6) * unit * 0.7;
      const a = rand() * Math.PI * 2;
      const x = cl.x * cw + Math.cos(a) * rr;
      const y = mod(cl.y * ch + Math.sin(a) * rr * 0.8, ch);
      g.fillStyle = `rgba(255,255,255,${0.08 + rand() * 0.3})`;
      const s = rand() < 0.9 ? 0.7 : 1.3;
      g.fillRect(x, y, s, s);
    }
    this.nebula = c;
  }

  private buildBlackHole() {
    const R = Math.round(Math.max(9, Math.min(26, Math.min(this.w, this.h) * 0.034)));
    this.holeR = R;
    const k = this.dpr;
    const S = Math.ceil(R * 7 * k);
    const make = () => {
      const c = document.createElement('canvas');
      c.width = c.height = S;
      const g = c.getContext('2d')!;
      g.setTransform(k, 0, 0, k, (S / 2), (S / 2));
      return { c, g };
    };
    const tilt = 0.27;
    const disk = (g: CanvasRenderingContext2D, half: 'top' | 'bottom', alpha: number) => {
      g.save();
      g.beginPath();
      if (half === 'top') g.rect(-R * 4, -R * 4, R * 8, R * 4);
      else g.rect(-R * 4, 0, R * 8, R * 4);
      g.clip();
      g.scale(1, tilt);
      const inner = R * 1.32;
      const outer = R * 3.1;
      const gr = g.createRadialGradient(0, 0, inner, 0, 0, outer);
      gr.addColorStop(0, `rgba(255,252,235,${alpha})`);
      gr.addColorStop(0.1, `rgba(255,214,130,${alpha * 0.95})`);
      gr.addColorStop(0.35, `rgba(255,128,70,${alpha * 0.7})`);
      gr.addColorStop(0.7, `rgba(214,60,140,${alpha * 0.32})`);
      gr.addColorStop(1, 'rgba(120,40,170,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(0, 0, outer, 0, Math.PI * 2);
      g.arc(0, 0, inner, 0, Math.PI * 2, true);
      g.fill('evenodd');
      // Doppler beaming: the side spinning toward us is brighter.
      const lg = g.createLinearGradient(-outer, 0, outer, 0);
      lg.addColorStop(0, `rgba(255,240,210,${alpha * 0.35})`);
      lg.addColorStop(0.5, 'rgba(255,240,210,0)');
      lg.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = lg;
      g.beginPath();
      g.arc(0, 0, outer * 0.8, 0, Math.PI * 2);
      g.arc(0, 0, inner, 0, Math.PI * 2, true);
      g.fill('evenodd');
      g.restore();
    };

    // Back: halo, far half of the disk and its lensed image arching over the top.
    const back = make();
    {
      const g = back.g;
      const halo = g.createRadialGradient(0, 0, R, 0, 0, R * 3.4);
      halo.addColorStop(0, 'rgba(255,150,90,0.28)');
      halo.addColorStop(0.5, 'rgba(200,70,160,0.1)');
      halo.addColorStop(1, 'rgba(90,40,160,0)');
      g.fillStyle = halo;
      g.fillRect(-R * 3.5, -R * 3.5, R * 7, R * 7);
      disk(g, 'top', 0.9);
      const lens = g.createRadialGradient(0, 0, R * 1.0, 0, 0, R * 1.75);
      lens.addColorStop(0, 'rgba(255,246,220,0.95)');
      lens.addColorStop(0.18, 'rgba(255,190,110,0.7)');
      lens.addColorStop(0.55, 'rgba(240,90,110,0.25)');
      lens.addColorStop(1, 'rgba(160,50,170,0)');
      g.fillStyle = lens;
      g.beginPath();
      g.arc(0, 0, R * 1.75, 0, Math.PI * 2);
      g.fill();
    }
    // Front: the shadow, photon ring and near half of the disk.
    const front = make();
    {
      const g = front.g;
      const shade = g.createRadialGradient(0, 0, R * 0.7, 0, 0, R * 1.02);
      shade.addColorStop(0, '#000000');
      shade.addColorStop(0.92, '#000000');
      shade.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = shade;
      g.beginPath();
      g.arc(0, 0, R * 1.02, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(255,236,200,0.9)';
      g.lineWidth = Math.max(0.6, R * 0.05);
      g.shadowColor = 'rgba(255,190,120,0.9)';
      g.shadowBlur = R * 0.5 * k;
      g.beginPath();
      g.arc(0, 0, R * 1.04, 0, Math.PI * 2);
      g.stroke();
      g.shadowBlur = 0;
      disk(g, 'bottom', 1);
    }
    this.holeBack = back.c;
    this.holeFront = front.c;
  }

  private drawBlackHole(ctx: CanvasRenderingContext2D, x: number, y: number, vis: number) {
    const R = this.holeR;
    const size = (this.holeBack!.width / this.dpr);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.22);
    ctx.globalAlpha = 0.55 + 0.45 * vis;
    ctx.drawImage(this.holeBack!, -size / 2, -size / 2, size, size);
    // Hot clumps orbiting in the disk; inner ones whip around faster.
    ctx.globalCompositeOperation = 'lighter';
    const spots = 26;
    for (let i = 0; i < spots; i++) {
      const rr = R * (1.4 + ((i * 37) % 17) / 17 * 1.4);
      const speed = 0.0011 * Math.pow(R * 1.4 / rr, 1.5);
      const a = i * 2.39996 + this.t * speed;
      if (Math.sin(a) > 0) continue;
      this.diskSpot(ctx, rr, a, i);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.holeFront!, -size / 2, -size / 2, size, size);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < spots; i++) {
      const rr = R * (1.4 + ((i * 37) % 17) / 17 * 1.4);
      const speed = 0.0011 * Math.pow(R * 1.4 / rr, 1.5);
      const a = i * 2.39996 + this.t * speed;
      if (Math.sin(a) <= 0) continue;
      this.diskSpot(ctx, rr, a, i);
    }
    ctx.restore();
  }

  private diskSpot(ctx: CanvasRenderingContext2D, rr: number, a: number, i: number) {
    const R = this.holeR;
    const near = 1 - (rr - R * 1.4) / (R * 1.4);
    const a0 = (0.18 + 0.3 * near) * (0.6 + 0.4 * Math.sin(this.t * 0.002 + i));
    const len = R * (0.35 + 0.4 * near);
    // A short arc along the orbit.
    ctx.strokeStyle = near > 0.5 ? `rgba(255,236,190,${a0})` : `rgba(255,140,90,${a0})`;
    ctx.lineWidth = Math.max(0.6, R * 0.08);
    ctx.lineCap = 'round';
    ctx.beginPath();
    const da = len / rr;
    for (let s = 0; s <= 4; s++) {
      const aa = a - da / 2 + (da * s) / 4;
      const px = Math.cos(aa) * rr;
      const py = Math.sin(aa) * rr * 0.27;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  private buildGalaxy() {
    const G = Math.round(Math.max(22, Math.min(64, Math.min(this.w, this.h) * 0.085)));
    this.galaxyR = G;
    const k = this.dpr;
    const S = Math.ceil(G * 2 * k);
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d')!;
    g.setTransform(k, 0, 0, k, S / 2, S / 2);
    const rand = rng(99);
    const core = g.createRadialGradient(0, 0, 0, 0, 0, G);
    core.addColorStop(0, 'rgba(255,244,220,0.9)');
    core.addColorStop(0.12, 'rgba(255,214,170,0.45)');
    core.addColorStop(0.4, 'rgba(170,140,255,0.12)');
    core.addColorStop(1, 'rgba(90,80,200,0)');
    g.fillStyle = core;
    g.fillRect(-G, -G, G * 2, G * 2);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 900; i++) {
      const arm = i % 2;
      const t = Math.pow(rand(), 0.8);
      const theta = arm * Math.PI + t * Math.PI * 2.6;
      const r = G * (0.08 + t * 0.85);
      const scatter = G * 0.09 * (0.4 + t) * (rand() - 0.5) * 2;
      const x = Math.cos(theta) * r + Math.cos(theta + Math.PI / 2) * scatter;
      const y = Math.sin(theta) * r + Math.sin(theta + Math.PI / 2) * scatter;
      const warm = t < 0.3;
      g.fillStyle = warm
        ? `rgba(255,220,180,${0.25 + rand() * 0.35})`
        : rand() < 0.15
          ? `rgba(255,120,200,${0.2 + rand() * 0.3})`
          : `rgba(170,200,255,${0.18 + rand() * 0.35})`;
      const s = rand() < 0.85 ? 0.6 : 1.1;
      g.fillRect(x, y, s, s);
    }
    this.galaxy = c;
  }

  private drawGalaxy(ctx: CanvasRenderingContext2D, x: number, y: number, vis: number) {
    const G = this.galaxyR;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.5);
    ctx.scale(1, 0.42);
    ctx.rotate(this.reduced ? 0 : this.t * 0.000025);
    ctx.globalAlpha = 0.5 + 0.35 * vis;
    ctx.drawImage(this.galaxy!, -G, -G, G * 2, G * 2);
    ctx.restore();
  }
}

export function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
