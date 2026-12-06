// "ONE IN A ZILLION!" stamp for a Pluto answer: small arcade text that pops in,
// hovers with a jittery 8-bit shake for about a second, then blinks out.

const TEXT = 'ONE IN A ZILLION!';

export function oneInAZillion(host: HTMLElement = document.body, at?: { x: number; y: number }): void {
  const el = document.createElement('div');
  el.className = 'zillion-fx';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-label', 'One in a zillion!');
  if (at) {
    el.style.left = `${at.x}px`;
    el.style.top = `${at.y}px`;
  }
  const word = document.createElement('div');
  word.className = 'zillion-word';
  [...TEXT].forEach((c, i) => {
    const s = document.createElement('span');
    s.textContent = c === ' ' ? ' ' : c;
    s.style.setProperty('--i', String(i));
    word.append(s);
  });
  // A few pixel sparkles around the text.
  for (let i = 0; i < 6; i++) {
    const p = document.createElement('i');
    p.className = 'zillion-spark';
    p.style.setProperty('--a', `${i * 60 + 15}deg`);
    p.style.setProperty('--d', `${i * 40}ms`);
    el.append(p);
  }
  el.append(word);
  host.append(el);
  window.setTimeout(() => el.remove(), 1500);
}
