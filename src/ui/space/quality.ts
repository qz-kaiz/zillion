/**
 * Adaptive canvas resolution. The scenes draw at up to 2 device pixels per CSS
 * pixel. On a phone that can't keep up, the typical frame stays long, so we
 * drop to 1 device pixel per CSS pixel. The art is pixel art at 3-4 CSS px
 * per art pixel, so it looks the same; only the soft glows get a touch softer.
 */

const WINDOW_MS = 2000;
const WARMUP_MS = 1500;
/** A typical frame longer than this (about 45 fps) means the device is struggling. */
const SLOW_FRAME_MS = 22;

let cap = 2;

/** The highest device-pixel ratio the canvases should use right now. */
export function dprCap() {
  return cap;
}

/** Watches frame times for one scene and lowers the shared cap when they stay slow. */
export class FrameBudget {
  private seen = 0;
  private windowStart = 0;
  private samples: number[] = [];

  constructor(private onDowngrade: () => void) {}

  /** Call once per frame with the real time since the last frame. */
  tick(dt: number) {
    if (cap <= 1) return;
    this.seen += dt;
    if (this.seen < WARMUP_MS) return;
    // A long gap means the tab was hidden or the page was busy loading: start over.
    if (dt > 250) {
      this.samples = [];
      this.windowStart = this.seen;
      return;
    }
    this.samples.push(dt);
    if (this.seen - this.windowStart < WINDOW_MS) return;
    const sorted = [...this.samples].sort((a, b) => a - b);
    const median = sorted[sorted.length >> 1] ?? 0;
    this.samples = [];
    this.windowStart = this.seen;
    if (median > SLOW_FRAME_MS && (window.devicePixelRatio || 1) > 1) {
      cap = 1;
      this.onDowngrade();
    }
  }
}
