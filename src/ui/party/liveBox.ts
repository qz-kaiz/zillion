// Live answer boxes: a little card floating in front of the active rocket
// that shows what the player is typing, letter by letter, then reacts to
// the referee: a red shake for an invalid answer, an amber wobble for one
// already said, a green burst for a good one, and a fizzle on time-out.

import { h } from '../dom';
import { showAutocorrect } from '../autocorrectPop';

type Anchor = (playerId: string) => { x: number; y: number } | null;

class Box {
  readonly wrap: HTMLElement;
  private card: HTMLElement;
  private inner: HTMLElement;
  private textEl: HTMLElement;
  private tag: HTMLElement;
  private text = '';
  private flashTimer: number | undefined;
  finished = false;
  private popping = false;
  private retireTimer: number | undefined;

  constructor(
    host: HTMLElement,
    readonly playerId: string,
    readonly turnSeq: number,
    color: string,
  ) {
    this.textEl = h('span', { class: 'live-text' });
    this.inner = h(
      'div',
      { class: 'live-inner' },
      this.textEl,
      h('span', { class: 'live-caret' }),
      h('span', { class: 'live-dots' }, h('i'), h('i'), h('i')),
    );
    this.tag = h('div', { class: 'live-tag' });
    this.card = h('div', { class: 'live-card empty' }, this.inner, this.tag, h('span', { class: 'live-tail' }));
    this.wrap = h('div', { class: 'live-box', style: `--c:${color}`, 'aria-hidden': 'true' }, this.card);
    host.append(this.wrap);
    this.fit();
  }

  type(text: string) {
    if (this.finished) return;
    text = text.slice(0, 60);
    if (text === this.text) return;
    if (text.startsWith(this.text)) {
      for (const ch of text.slice(this.text.length)) this.textEl.append(h('span', { class: 'ch new' }, ch));
    } else {
      this.textEl.replaceChildren(...[...text].map((ch) => h('span', { class: 'ch' }, ch)));
    }
    this.text = text;
    this.card.classList.toggle('empty', text.length === 0);
    this.fit();
  }

  /** Invalid or already-said: a quick reaction, then back to typing. */
  flash(kind: 'wrong' | 'repeat', label: string) {
    if (this.finished) return;
    window.clearTimeout(this.flashTimer);
    this.card.classList.remove('wrong', 'repeat');
    void this.card.offsetWidth;
    this.card.classList.add(kind);
    this.tag.textContent = label;
    this.fit();
    this.flashTimer = window.setTimeout(() => {
      this.card.classList.remove(kind);
      this.tag.textContent = '';
      this.fit();
    }, 1500);
  }

  /** End of this box: a success burst or a time-out fizzle, then it goes. */
  finish(kind: 'success' | 'timeout' | 'fade', label = '', canonical?: string, accent?: string, icon?: string) {
    if (this.finished) return;
    this.finished = true;
    window.clearTimeout(this.flashTimer);
    window.clearTimeout(this.retireTimer);
    this.card.classList.remove('wrong', 'repeat', 'empty');
    if (canonical) {
      this.textEl.replaceChildren(...[...canonical].map((ch) => h('span', { class: 'ch' }, ch)));
      this.text = canonical;
    }
    if (accent) this.card.style.setProperty('--accent', accent);
    this.tag.textContent = label;
    if (icon) this.tag.prepend(h('img', { class: 'live-planet', src: icon, alt: '' }));
    this.fit();
    void this.card.offsetWidth;
    this.card.classList.add(kind);
    if (kind === 'success') {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const d = 34 + (i % 3) * 12;
        this.card.append(
          h('i', {
            class: 'spark',
            style: `--dx:${(Math.cos(a) * d).toFixed(1)}px;--dy:${(Math.sin(a) * d * 0.7).toFixed(1)}px;--delay:${(i % 4) * 25}ms`,
          }),
        );
      }
    }
    const life = kind === 'success' ? 1500 : kind === 'timeout' ? 1100 : 350;
    window.setTimeout(() => {
      if (!this.popping) this.wrap.remove();
    }, life);
  }

  /** The pop-up floats above the card; the box stays until it is done. */
  autocorrect(typed: string, canonical: string) {
    this.popping = true;
    void showAutocorrect(this.wrap, typed, canonical, { className: 'ac-live' }).then(() => {
      this.popping = false;
      if (this.finished) this.wrap.remove();
    });
  }

  /** The turn moved on; fade out unless a result arrives shortly. */
  retire() {
    if (this.finished) return;
    this.retireTimer = window.setTimeout(() => this.finish('fade'), 400);
  }

  remove() {
    window.clearTimeout(this.flashTimer);
    window.clearTimeout(this.retireTimer);
    this.wrap.remove();
  }

  /** The card sizes itself to its text; this just keeps it on screen. */
  private fit() {
    this.card.style.maxWidth = `${Math.min(window.innerWidth * 0.78, 360)}px`;
  }

  place(anchor: Anchor) {
    const p = anchor(this.playerId);
    if (!p) return;
    const w = this.card.offsetWidth;
    const margin = 8;
    const x = Math.max(margin + w / 2, Math.min(window.innerWidth - margin - w / 2, p.x));
    this.wrap.style.transform = `translate3d(${x.toFixed(1)}px, ${(p.y - 14).toFixed(1)}px, 0)`;
    // Keep the tail pointing at the rocket even when the card is pushed in from an edge.
    this.card.style.setProperty('--tail', `${(p.x - x).toFixed(1)}px`);
  }
}

export class LiveBoxes {
  private current: Box | null = null;
  private retiring: Box[] = [];

  constructor(
    private host: HTMLElement,
    private anchor: Anchor,
  ) {}

  /** A turn is under way: make sure the active player has a box. */
  turn(playerId: string, turnSeq: number, color: string) {
    if (this.current && this.current.turnSeq === turnSeq && this.current.playerId === playerId) return;
    if (this.current) {
      this.current.retire();
      this.retiring.push(this.current);
    }
    this.current = new Box(this.host, playerId, turnSeq, color);
    this.current.place(this.anchor);
  }

  type(playerId: string, text: string, turnSeq: number) {
    const b = this.current;
    if (b && b.playerId === playerId && b.turnSeq === turnSeq) b.type(text);
  }

  verdict(playerId: string, kind: 'invalid' | 'repeat', by?: string) {
    const b = this.current;
    if (!b || b.playerId !== playerId) return;
    if (kind === 'invalid') b.flash('wrong', '✕ Not a valid answer');
    else b.flash('repeat', by ? `↺ Already said by ${by}` : '↺ Already said');
  }

  success(playerId: string, canonical: string, label: string, accent: string, icon?: string) {
    this.find(playerId)?.finish('success', label, canonical, accent, icon);
  }

  /** Call before `success`, while the box is still open. */
  autocorrect(playerId: string, typed: string, canonical: string) {
    this.find(playerId)?.autocorrect(typed, canonical);
  }

  timeout(playerId: string) {
    this.find(playerId)?.finish('timeout', '⏱ Out of time');
  }

  /** No turn showing (launching, between games). */
  hide() {
    this.current?.finish('fade');
    this.current = null;
  }

  clear() {
    this.current?.remove();
    this.retiring.forEach((b) => b.remove());
    this.current = null;
    this.retiring = [];
  }

  place() {
    this.retiring = this.retiring.filter((b) => b.wrap.isConnected);
    this.current?.place(this.anchor);
    this.retiring.forEach((b) => b.place(this.anchor));
  }

  private find(playerId: string): Box | undefined {
    const pool = [...this.retiring].reverse();
    if (this.current) pool.unshift(this.current);
    return pool.find((b) => b.playerId === playerId && !b.finished);
  }
}
