// Easter egg: tapping the QZ mark in the bottom-left corner opens a photo
// gallery in the middle of the screen. The photos are whatever image files
// sit in src/assets/qz-photos, shown in filename order.

import { h } from './dom';

const files = import.meta.glob('../assets/qz-photos/*.{jpg,jpeg,png,webp,gif,avif,JPG,JPEG,PNG,WEBP,GIF,AVIF}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

/** Photo URLs in filename order. */
export const QZ_PHOTOS: readonly string[] = Object.keys(files)
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  .map((k) => files[k]!);

/** Makes the QZ mark a button that opens the gallery. */
export function mountQzGallery(photos: readonly string[] = QZ_PHOTOS): void {
  const old = document.querySelector('.qz-mark');
  const mark = h('button', { class: 'qz-mark', type: 'button', 'aria-label': 'QZ photos', title: 'QZ' }, 'QZ');
  if (old) old.replaceWith(mark);
  else document.body.append(mark);

  const dialog = h('dialog', { class: 'panel qz-gallery', 'aria-label': 'QZ photos' });
  document.body.append(dialog);

  let at = 0;
  const img = h('img', { class: 'qz-photo', alt: '' });
  const count = h('p', { class: 'qz-count' });
  const prev = h('button', { class: 'qz-nav qz-prev', type: 'button', 'aria-label': 'Previous photo' }, '‹');
  const next = h('button', { class: 'qz-nav qz-next', type: 'button', 'aria-label': 'Next photo' }, '›');

  const showPhoto = (i: number) => {
    at = (i + photos.length) % photos.length;
    img.src = photos[at]!;
    img.alt = `Photo ${at + 1} of ${photos.length}`;
    count.textContent = `${at + 1} / ${photos.length}`;
    // Fetch the neighbours so flipping through is instant.
    for (const j of [at + 1, at - 1]) new Image().src = photos[(j + photos.length) % photos.length]!;
  };
  prev.addEventListener('click', () => showPhoto(at - 1));
  next.addEventListener('click', () => showPhoto(at + 1));

  const close = h('button', { class: 'qz-close', type: 'button', 'aria-label': 'Close' }, '✕');
  close.addEventListener('click', () => dialog.close());

  const many = photos.length > 1;
  dialog.append(
    close,
    photos.length
      ? h('div', { class: 'qz-stage' }, many ? prev : null, img, many ? next : null)
      : h('p', { class: 'qz-empty' }, 'Photos coming soon ✦'),
  );
  if (many) dialog.append(count);
  // Credit line, always at the bottom of the window.
  dialog.append(h('p', { class: 'qz-credit' }, '★ made by kaizen ★'));

  mark.addEventListener('click', () => {
    if (photos.length) showPhoto(at);
    dialog.showModal();
  });
  // Click outside the window closes it.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  // Arrow keys flip; keys never reach the game behind.
  dialog.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (!many) return;
    if (e.key === 'ArrowLeft') showPhoto(at - 1);
    if (e.key === 'ArrowRight') showPhoto(at + 1);
  });
  // Swipe left or right on a phone.
  let x0: number | null = null;
  dialog.addEventListener('touchstart', (e) => (x0 = e.touches[0]?.clientX ?? null), { passive: true });
  dialog.addEventListener('touchend', (e) => {
    const x1 = e.changedTouches[0]?.clientX;
    if (many && x0 !== null && x1 !== undefined && Math.abs(x1 - x0) > 40) showPhoto(at + (x1 < x0 ? 1 : -1));
    x0 = null;
  });
}
