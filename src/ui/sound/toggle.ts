// The speaker button in the top-right corner: tap to mute or unmute.

import { sfx } from './sfx';

const NS = 'http://www.w3.org/2000/svg';

// 11x9 pixel speaker; the sound waves or a cross are drawn separately.
const SPEAKER = ['...X', '..XX', 'XXXX', 'XXXX', 'XXXX', 'XXXX', 'XXXX', '..XX', '...X'];
const WAVES = [
  [6, 3], [6, 4], [6, 5],
  [8, 1], [8, 2], [8, 6], [8, 7], [9, 3], [9, 4], [9, 5],
];
const CROSS = [
  [6, 2], [7, 3], [8, 4], [9, 5], [10, 6],
  [10, 2], [9, 3], [7, 5], [6, 6],
];

function px(svg: SVGSVGElement, x: number, y: number, cls: string) {
  const r = document.createElementNS(NS, 'rect');
  r.setAttribute('x', String(x));
  r.setAttribute('y', String(y));
  r.setAttribute('width', '1');
  r.setAttribute('height', '1');
  r.setAttribute('class', cls);
  svg.append(r);
}

export function mountSoundToggle(host: HTMLElement = document.body): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.className = 'sound-toggle';
  btn.type = 'button';
  btn.setAttribute('data-quiet', '');
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 11 9');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('shape-rendering', 'crispEdges');
  SPEAKER.forEach((row, y) => [...row].forEach((c, x) => c === 'X' && px(svg, x, y, 'spk')));
  WAVES.forEach(([x, y]) => px(svg, x!, y!, 'wave'));
  CROSS.forEach(([x, y]) => px(svg, x!, y!, 'cross'));
  btn.append(svg);

  const sync = (muted: boolean) => {
    btn.classList.toggle('muted', muted);
    btn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    btn.setAttribute('aria-label', muted ? 'Sound off. Tap to turn sound on' : 'Sound on. Tap to mute');
    btn.title = muted ? 'Sound off' : 'Sound on';
  };
  sync(sfx.isMuted);
  sfx.onMuteChange(sync);
  btn.addEventListener('click', () => sfx.toggle());
  host.append(btn);
  return btn;
}
