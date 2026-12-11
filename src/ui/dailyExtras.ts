// Daily Zillion extras: streak badge, share card, and the home screen's
// "Yesterday's one in a zillions". Only builds DOM from data it is given.

import { h } from './dom';
import { bodyDataUrl, type BodyId } from './space/pixels';
import { shareText, type ShareInput } from '../core/share';
import type { Streak } from '../core/streak';
import type { ZillionRow } from '../core/reveal';
import { DESTINATIONS } from '../core/scoring';
import { retro3d } from './retro';
import { playSound } from './sound';

// ---------- Pixel flame ----------
const FLAME = [
  '...o...',
  '..oo...',
  '..ooo..',
  '.ooyoo.',
  '.oyyyo.',
  'ooyyyoo',
  'oyywyyo',
  'oyywwyo',
  '.oyyyo.',
];
const FLAME_COLOR: Record<string, string> = { o: '#ff6a2a', y: '#ffd23f', w: '#fff6c0' };
const FLAME_URL = (() => {
  const rects = FLAME.flatMap((row, y) =>
    [...row].map((c, x) => (FLAME_COLOR[c] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${FLAME_COLOR[c]}"/>` : '')),
  ).join('');
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 7 9" shape-rendering="crispEdges">${rects}</svg>`)}`;
})();

export const flameIcon = (cls = 'flame') => h('img', { class: cls, src: FLAME_URL, alt: '', width: 14, height: 18 });

const days = (n: number) => `${n}-day`;

/** Home screen streak line, or null when there is nothing to say. */
export function streakLine(s: Streak): HTMLElement | null {
  if (s.playedToday) {
    return h(
      'p',
      { class: 'streak-line on' },
      flameIcon(),
      h('b', {}, `${days(s.current)} streak`),
      s.best > s.current ? h('span', { class: 'streak-best' }, ` · best ${s.best}`) : s.current === 1 ? h('span', { class: 'streak-best' }, ' · back tomorrow?') : null,
    );
  }
  if (s.atRisk) {
    return h('p', { class: 'streak-line risk' }, flameIcon(), 'Play today for a ', h('b', {}, `${days(s.current + 1)} streak`));
  }
  return null;
}

/** The streak badge on the Daily results screen. */
export function streakBadge(s: Streak): HTMLElement | null {
  if (!s.playedToday || s.current < 1) return null;
  const text = s.current === 1 ? 'Day 1 streak · come back tomorrow' : `${days(s.current)} streak!`;
  return h('p', { class: `streak-badge${s.current >= 3 ? ' hot' : ''}` }, flameIcon(), text);
}

// ---------- Share ----------
export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

/** Native share sheet on phones, clipboard elsewhere. */
export async function shareOrCopy(text: string): Promise<ShareOutcome> {
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  if (touch && typeof navigator.share === 'function') {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return 'cancelled';
      /* fall through to copying */
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    // Older browsers / blocked clipboard API: the select-and-copy trick.
    const area = h('textarea', { class: 'sr-only', readonly: true });
    area.value = text;
    document.body.append(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
    return ok ? 'copied' : 'failed';
  }
}

/** A share button that says what happened ("Copied!") for a moment. */
export function shareButton(input: () => ShareInput, cls = 'btn btn-share', label = 'Share result'): HTMLButtonElement {
  const btn = h('button', { class: cls, type: 'button' }, label);
  let reset: number | undefined;
  btn.addEventListener('click', async () => {
    const outcome = await shareOrCopy(shareText(input()));
    if (outcome === 'cancelled') return;
    if (outcome === 'failed') playSound('wrong');
    btn.textContent = outcome === 'copied' ? 'Copied! Paste it anywhere' : outcome === 'shared' ? 'Shared!' : 'Couldn’t copy';
    btn.classList.toggle('done', outcome !== 'failed');
    window.clearTimeout(reset);
    reset = window.setTimeout(() => {
      btn.textContent = label;
      btn.classList.remove('done');
    }, 2400);
  });
  return btn;
}

const isBody = (p: string): p is BodyId => DESTINATIONS.some((d) => d.id === p);

/** The results screen's share card: the planet row as it will be shared, plus the button. */
export function shareCard(input: () => ShareInput): HTMLElement {
  const planets = input().planets;
  return h(
    'section',
    { class: 'panel share-card' },
    h('p', { class: 'eyebrow' }, 'Share your flight'),
    h(
      'div',
      { class: 'share-row', 'aria-label': `${planets.length} answers` },
      ...planets.map((p) =>
        isBody(p)
          ? h('img', { class: 'share-planet', src: bodyDataUrl(p, 10), alt: p, title: p })
          : h('span', { class: 'share-planet miss', title: 'No launch' }, '×'),
      ),
    ),
    shareButton(input),
    h('p', { class: 'share-note' }, 'Planets and score only. No answers, no spoilers.'),
  );
}

// ---------- Yesterday's one in a zillions ----------
export interface YesterdayData {
  key: string;
  /** 'day': that day's players. 'all': every play ever. null: counts didn't load. */
  source: 'day' | 'all' | null;
  players?: number;
  rows: ZillionRow[];
}

/** 'Tue, Dec 8' */
const dayName = (key: string) =>
  new Date(`${key}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

function countText(r: ZillionRow, d: YesterdayData): string | null {
  if (d.source === 'all') return r.found === 0 ? 'Never found yet' : r.found === 1 ? 'Found once, ever' : `Found ${r.found} times, ever`;
  if (d.source !== 'day') return null;
  const of = Math.max(d.players ?? 0, r.answered);
  if (r.found === 0) return of > 0 ? `Nobody found it (${of} ${of === 1 ? 'player' : 'players'})` : 'Nobody found it';
  return `Found by ${r.found} of ${of} ${of === 1 ? 'player' : 'players'}`;
}

/**
 * A closed panel that reveals yesterday's one in a zillion (Pluto) answer per
 * prompt when tapped. Fills itself when `load` resolves; removes itself when
 * there is nothing to show.
 */
export function yesterdayPanel(load: Promise<YesterdayData | null>): HTMLElement {
  const list = h('ol', { class: 'rare-list' });
  const sub = h('span', { class: 'rare-sub' }, 'Loading…');
  const panel = h(
    'details',
    { class: 'rare-board loading' },
    h(
      'summary',
      { class: 'rare-summary' },
      h('span', { class: 'rare-title' }, retro3d('YESTERDAY’S', 'small'), retro3d('RAREST', 'small alt')),
      sub,
    ),
    list,
  );
  panel.addEventListener('toggle', () => {
    if ((panel as HTMLDetailsElement).open) playSound('click');
  });
  void load
    .then((d) => {
      if (!d || !d.rows.length) {
        panel.remove();
        return;
      }
      panel.classList.remove('loading');
      sub.textContent = `${dayName(d.key)} · tap to reveal`;
      list.replaceChildren(
        ...d.rows.map((r, i) =>
          h(
            'li',
            { class: `rare-row${r.found > 0 ? ' found' : ''}`, style: `--i:${i}` },
            h('p', { class: 'rare-prompt' }, r.prompt),
            h('p', { class: 'rare-answer' }, h('img', { class: 'planet-dot', src: bodyDataUrl('pluto', 5), alt: '' }), r.canonical),
            countText(r, d) ? h('p', { class: 'rare-count' }, countText(r, d)) : null,
          ),
        ),
      );
    })
    .catch(() => panel.remove());
  return panel;
}
