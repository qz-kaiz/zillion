// A UFO delivers each new Rocket Party prompt: it swoops in, hovers over
// the prompt card, prints the question letter by letter through its tractor
// beam, then zips away.

import { h } from '../dom';

const SVG_NS = 'http://www.w3.org/2000/svg';

function ufoSvg(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 96 52');
  svg.setAttribute('class', 'ufo-art');
  // Built from static markup only (no player text), so innerHTML is safe here.
  svg.innerHTML = `
    <defs>
      <radialGradient id="ufoDome" cx="40%" cy="30%" r="75%">
        <stop offset="0" stop-color="#e9feff"/>
        <stop offset="0.35" stop-color="#8ff3ff" stop-opacity="0.95"/>
        <stop offset="1" stop-color="#2a6fb8" stop-opacity="0.85"/>
      </radialGradient>
      <linearGradient id="ufoHull" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#f4f6ff"/>
        <stop offset="0.45" stop-color="#b9bfdc"/>
        <stop offset="0.75" stop-color="#6d7299"/>
        <stop offset="1" stop-color="#3b3f63"/>
      </linearGradient>
      <radialGradient id="ufoGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0" stop-color="#7ff6ff" stop-opacity="0.9"/>
        <stop offset="1" stop-color="#7ff6ff" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <ellipse cx="48" cy="40" rx="30" ry="9" fill="url(#ufoGlow)"/>
    <path d="M30 24 C31 10 65 10 66 24 Z" fill="url(#ufoDome)"/>
    <path d="M37 15 C41 12 47 11.5 51 12.5" stroke="#ffffff" stroke-width="2" stroke-linecap="round" fill="none" opacity="0.85"/>
    <ellipse cx="48" cy="28" rx="44" ry="10" fill="url(#ufoHull)"/>
    <ellipse cx="48" cy="25.5" rx="38" ry="5.5" fill="#ffffff" opacity="0.35"/>
    <path d="M10 30 Q48 42 86 30" stroke="#2b2e4d" stroke-width="2" fill="none" opacity="0.6"/>
    <ellipse cx="48" cy="34.5" rx="14" ry="3.2" fill="#9ff8ff"/>
    <g class="ufo-lights">
      <circle cx="18" cy="30" r="2.6" fill="#ff5fc8"/>
      <circle cx="33" cy="33.5" r="2.6" fill="#ffd23f"/>
      <circle cx="48" cy="34.8" r="2.6" fill="#3ee7ff"/>
      <circle cx="63" cy="33.5" r="2.6" fill="#8ef05a"/>
      <circle cx="78" cy="30" r="2.6" fill="#ff8a2a"/>
    </g>`;
  return svg;
}

/** Fill `target` with the prompt, each letter hidden until printed. Returns the letter count. */
function setPrintable(target: HTMLElement, text: string, startMs: number, perChar: number): number {
  let i = 0;
  const parts: Node[] = [];
  text.split(/(\s+)/).forEach((chunk) => {
    if (!chunk) return;
    if (/^\s+$/.test(chunk)) {
      parts.push(document.createTextNode(chunk));
      i += 1;
      return;
    }
    const word = h('span', { class: 'pw' });
    for (const ch of chunk) {
      word.append(h('span', { class: 'pc', style: `animation-delay:${startMs + i * perChar}ms` }, ch));
      i += 1;
    }
    parts.push(word);
  });
  target.replaceChildren(...parts);
  return i;
}

let active: { stop: () => void } | null = null;

/**
 * Animate a new prompt. `wrap` is the positioned box around the prompt card;
 * `target` is the prompt heading inside it.
 */
export function ufoDeliver(wrap: HTMLElement, target: HTMLElement, text: string) {
  active?.stop();
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) {
    target.textContent = text;
    return;
  }
  const ARRIVE = 700;
  const PER_CHAR = 17;
  const count = setPrintable(target, text, ARRIVE - 120, PER_CHAR);
  const printEnd = ARRIVE - 120 + count * PER_CHAR + 200;

  const ufo = h('div', { class: 'ufo' }, h('div', { class: 'ufo-bob' }));
  ufo.firstElementChild!.append(ufoSvg());
  const beam = h('div', { class: 'ufo-beam' });
  wrap.append(beam, ufo);

  // Size the beam from the saucer down over the printed text.
  const wr = wrap.getBoundingClientRect();
  const tr = target.getBoundingClientRect();
  beam.style.top = '20px';
  beam.style.height = `${Math.max(40, tr.bottom - wr.top - 18)}px`;

  const arrive = ufo.animate(
    [
      { transform: 'translate(170px, -70px) rotate(16deg) scale(0.45)', opacity: 0 },
      { transform: 'translate(60px, -26px) rotate(10deg) scale(0.8)', opacity: 1, offset: 0.35 },
      { transform: 'translate(-10px, 4px) rotate(-5deg) scale(1.03)', offset: 0.78 },
      { transform: 'translate(0, 0) rotate(0deg) scale(1)' },
    ],
    { duration: ARRIVE, easing: 'cubic-bezier(0.22, 0.9, 0.3, 1)', fill: 'both' },
  );
  const beamIn = beam.animate(
    [
      { opacity: 0, transform: 'scaleY(0.1) scaleX(0.4)' },
      { opacity: 1, transform: 'scaleY(1) scaleX(1)' },
    ],
    { duration: 260, delay: ARRIVE - 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'both' },
  );

  const timers: number[] = [];
  timers.push(
    window.setTimeout(() => {
      beam.animate(
        [
          { opacity: 1, transform: 'scaleY(1) scaleX(1)' },
          { opacity: 0, transform: 'scaleY(0.2) scaleX(0.3)' },
        ],
        { duration: 240, easing: 'ease-in', fill: 'forwards' },
      );
      ufo.animate(
        [
          { transform: 'translate(0, 0) rotate(0deg) scale(1)', opacity: 1 },
          { transform: 'translate(8px, 6px) rotate(6deg) scale(1)', opacity: 1, offset: 0.2 },
          { transform: 'translate(-240px, -120px) rotate(-18deg) scale(0.4)', opacity: 0 },
        ],
        { duration: 720, delay: 120, easing: 'cubic-bezier(0.55, 0, 0.75, 0.2)', fill: 'forwards' },
      );
    }, printEnd),
  );
  timers.push(window.setTimeout(() => stop(), printEnd + 900));

  const stop = () => {
    timers.forEach((t) => window.clearTimeout(t));
    arrive.cancel();
    beamIn.cancel();
    ufo.remove();
    beam.remove();
    if (active?.stop === stop) active = null;
  };
  active = { stop };
}
