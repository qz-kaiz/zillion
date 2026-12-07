// Animated typing for answer boxes: each new letter pops in, like the live
// boxes over the rockets. The real <input> keeps focus, caret, selection and
// keyboard behaviour; a mirror layer on top draws the animated letters.

import { h } from './dom';
import { sfx } from './sound/sfx';

export interface FancyInput {
  wrap: HTMLElement;
  /** Call after setting input.value from code. */
  sync: () => void;
}

export function fancyInput(input: HTMLInputElement): FancyInput {
  const text = h('span', { class: 'type-mirror-text' });
  const mirror = h('div', { class: 'type-mirror', 'aria-hidden': 'true' }, text);
  input.classList.add('type-fx-input');
  const wrap = h('div', { class: 'type-fx' }, input, mirror);
  let shown = '';

  const scroll = () => {
    text.style.transform = `translateX(${-input.scrollLeft}px)`;
  };
  let fromUser = false;
  const sync = () => {
    const v = input.value;
    if (v !== shown) {
      // Typing pops: only for keystrokes, not when code clears the box.
      if (fromUser) {
        if (v.length > shown.length) sfx.key(v.length);
        else if (v.length < shown.length) sfx.erase();
      }
      if (v.startsWith(shown)) {
        for (const ch of v.slice(shown.length)) text.append(h('span', { class: 'tch new' }, ch));
      } else {
        text.replaceChildren(...[...v].map((ch) => h('span', { class: 'tch' }, ch)));
      }
      shown = v;
    }
    requestAnimationFrame(scroll);
  };
  input.addEventListener('input', () => {
    fromUser = true;
    sync();
    fromUser = false;
  });
  for (const ev of ['keyup', 'click', 'select', 'scroll', 'focus']) input.addEventListener(ev, () => requestAnimationFrame(scroll));
  sync();
  return { wrap, sync };
}
