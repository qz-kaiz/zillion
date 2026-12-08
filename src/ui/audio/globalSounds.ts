// Sounds that apply everywhere: a click for every button, a tick for every
// letter typed. Document-level listeners, so every screen is covered without
// touching each button or input.

import { playSound } from '../sound';
import { keyPitch, shouldTick } from './triggers';

const lengths = new WeakMap<HTMLElement, number>();

const isTextField = (el: EventTarget | null): el is HTMLInputElement | HTMLTextAreaElement =>
  el instanceof HTMLTextAreaElement ||
  (el instanceof HTMLInputElement && ['text', 'search', ''].includes(el.getAttribute('type') ?? ''));

export function installGlobalSounds() {
  document.addEventListener(
    'click',
    (e) => {
      const btn = (e.target as Element | null)?.closest?.('button, .btn');
      if (btn && !(btn as HTMLButtonElement).disabled) playSound('click');
    },
    true,
  );

  // Remember the length when a field gets focus, so the first letter compares right.
  document.addEventListener(
    'focusin',
    (e) => {
      if (isTextField(e.target)) lengths.set(e.target, e.target.value.length);
    },
    true,
  );

  document.addEventListener(
    'input',
    (e) => {
      const el = e.target;
      if (!isTextField(el)) return;
      const next = el.value.length;
      if (shouldTick(lengths.get(el) ?? 0, next)) playSound('key', { rate: keyPitch(Math.random()) });
      lengths.set(el, next);
    },
    true,
  );
}
