// The "AUTOCORRECT!" pop-up: the typed word struck through, an arrow, and the
// corrected word scrambling into place. Shown by the Solo screen and Rocket Party.
import { h } from './dom';
import { playSound } from './sound';

const FRAME_MS = 40;
const OUT_MS = 1300;
const END_MS = 1600;
const MAX_LABEL = 18;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Frame i shows the first i letters of `to` settled and random letters after. */
export function scrambleFrames(_from: string, to: string, rand: () => number): string[] {
  const target = to.toUpperCase();
  const frames: string[] = [];
  for (let i = 0; i <= target.length; i++) {
    let s = target.slice(0, i);
    for (let j = i; j < target.length; j++) s += LETTERS[Math.floor(rand() * LETTERS.length)] ?? 'A';
    frames.push(s);
  }
  return frames;
}

/** What the player typed, tidied for display. */
export function typedLabel(raw: string): string {
  const t = raw.trim().toLowerCase();
  return t.length > MAX_LABEL ? t.slice(0, MAX_LABEL) + '…' : t;
}

export function showAutocorrect(
  host: HTMLElement,
  typed: string,
  corrected: string,
  opts: { className?: string } = {},
): Promise<void> {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const frames = scrambleFrames(typed, corrected, Math.random);
  const to = h('span', { class: 'ac-to' }, reduced ? frames[frames.length - 1] : frames[0]);
  const pop = h(
    'div',
    { class: ['ac-pop', opts.className].filter(Boolean).join(' ') },
    h('div', { class: 'ac-label' }, 'AUTOCORRECT!'),
    h('div', { class: 'ac-row' }, h('s', { class: 'ac-from' }, typedLabel(typed)), h('span', { class: 'ac-arrow' }, '➜'), to),
  );
  host.append(pop);
  playSound('repeat', { rate: 1.5 });

  return new Promise((resolve) => {
    if (!reduced) {
      let i = 0;
      const timer = window.setInterval(() => {
        i++;
        to.textContent = frames[i] ?? frames[frames.length - 1]!;
        if (i >= frames.length - 1) window.clearInterval(timer);
      }, FRAME_MS);
    }
    window.setTimeout(() => pop.classList.add('out'), OUT_MS);
    window.setTimeout(() => {
      pop.remove();
      resolve();
    }, END_MS);
  });
}
