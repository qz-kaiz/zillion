// Small hand-made SVG charts with hover tooltips. All text goes through
// textContent, so nothing stored in the database can inject markup.

import { h } from '../ui/dom';

const SVG = 'http://www.w3.org/2000/svg';

function s<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

export interface Series {
  name: string;
  /** CSS colour, ideally a var(--series-n). */
  color: string;
  values: number[];
}

/** A tidy upper bound for the y axis: 1, 2, 5 × 10^n. */
export function niceMax(max: number): number {
  if (max <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 2, 5, 10]) if (m * p >= max) return m * p;
  return 10 * p;
}

/**
 * Columns per day, one or two series side by side, with a hover tooltip
 * showing every series for that day.
 */
export function columnChart(labels: string[], series: Series[], opts: { height?: number; width?: number } = {}): HTMLElement {
  // Drawn at about the size it is shown, so tick text stays readable on phones.
  const W = opts.width ?? 640;
  const H = opts.height ?? 180;
  const pad = { t: 10, r: 8, b: 22, l: 34 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const max = niceMax(Math.max(0, ...series.flatMap((x) => x.values)));
  const n = Math.max(labels.length, 1);
  const slot = iw / n;
  const gap = 2;
  const groupW = Math.max(2, slot - Math.min(8, slot * 0.25));
  const barW = Math.max(1, (groupW - gap * (series.length - 1)) / series.length);

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img' });
  const y = (v: number) => pad.t + ih - (v / max) * ih;

  // Recessive grid: 0, half, max.
  for (const v of [0, max / 2, max]) {
    svg.append(s('line', { x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v), class: v === 0 ? 'axis' : 'grid' }));
    const t = s('text', { x: pad.l - 6, y: y(v) + 4, class: 'tick', 'text-anchor': 'end' });
    t.textContent = Number.isInteger(v) ? String(v) : v.toFixed(1);
    svg.append(t);
  }

  // A handful of date ticks so labels never collide.
  const every = Math.max(1, Math.ceil(n / 6));
  labels.forEach((lab, i) => {
    if (i % every !== 0 && i !== n - 1) return;
    if (i !== n - 1 && n - 1 - i < every / 2) return;
    const t = s('text', { x: pad.l + slot * i + slot / 2, y: H - 6, class: 'tick', 'text-anchor': 'middle' });
    t.textContent = lab;
    svg.append(t);
  });

  const hover = s('rect', { class: 'hover-band', y: pad.t, height: ih, width: slot, x: -1000 });
  svg.append(hover);

  series.forEach((ser, si) => {
    ser.values.forEach((v, i) => {
      if (v <= 0) return;
      const x = pad.l + slot * i + (slot - groupW) / 2 + si * (barW + gap);
      const top = y(v);
      const hgt = Math.max(1, pad.t + ih - top);
      const r = Math.min(4, barW / 2, hgt);
      // Rounded top, square base anchored on the axis.
      const d = `M${x},${top + hgt} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${top + hgt} Z`;
      svg.append(s('path', { d, fill: ser.color }));
    });
  });

  const wrap = h('div', { class: 'chart-wrap' });
  const tip = h('div', { class: 'tip', role: 'status' });
  tip.hidden = true;
  wrap.append(svg, tip);

  // Hit targets are the full day column, much bigger than the bars.
  labels.forEach((lab, i) => {
    const hit = s('rect', { x: pad.l + slot * i, y: pad.t, width: slot, height: ih, class: 'hit', tabindex: 0 });
    const show = () => {
      hover.setAttribute('x', String(pad.l + slot * i));
      tip.replaceChildren(
        h('strong', {}, lab),
        ...series.map((ser) =>
          h('div', { class: 'tip-row' }, h('span', { class: 'swatch', style: `background:${ser.color}` }), `${ser.name}: ${ser.values[i] ?? 0}`),
        ),
      );
      tip.hidden = false;
      const frac = (pad.l + slot * i + slot / 2) / W;
      tip.style.left = `${Math.min(Math.max(frac * 100, 12), 88)}%`;
    };
    const hide = () => {
      hover.setAttribute('x', '-1000');
      tip.hidden = true;
    };
    hit.addEventListener('pointerenter', show);
    hit.addEventListener('focus', show);
    hit.addEventListener('pointerleave', hide);
    hit.addEventListener('blur', hide);
    svg.append(hit);
  });

  svg.setAttribute(
    'aria-label',
    series.map((ser) => `${ser.name}: ${ser.values.reduce((a, b) => a + b, 0)} total`).join(', '),
  );
  return wrap;
}

/** Ranked horizontal bars with the label and count as text beside them. */
export function barList(items: { label: string; n: number }[], color: string, total?: number): HTMLElement {
  const max = Math.max(1, ...items.map((i) => i.n));
  const sum = total ?? items.reduce((a, b) => a + b.n, 0);
  if (!items.length) return h('p', { class: 'empty' }, 'No data yet');
  return h(
    'ul',
    { class: 'bar-list' },
    ...items.map((it) =>
      h(
        'li',
        { title: `${it.label}: ${it.n}` },
        h('span', { class: 'bar-label' }, it.label),
        h('span', { class: 'bar-track' }, h('span', { class: 'bar-fill', style: `width:${(it.n / max) * 100}%;background:${color}` })),
        h('span', { class: 'bar-value' }, `${it.n}${sum ? ` · ${Math.round((it.n / sum) * 100)}%` : ''}`),
      ),
    ),
  );
}
