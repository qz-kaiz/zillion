// Settings: a gear button pinned to the corner of every screen that opens a
// panel for sound. It lives on <body>, outside the screens, so it survives
// screen changes in both Solo and Rocket Party.

import { h } from './dom';
import { getAudioSettings, playSound, setAudioSettings } from './sound';

export function mountSettings() {
  const gear = h('button', { class: 'settings-gear', type: 'button', 'aria-label': 'Settings', title: 'Settings' }, '⚙\uFE0E');
  const dialog = h('dialog', { class: 'panel settings-dialog', 'aria-labelledby': 'settings-title' });
  document.body.append(gear, dialog);

  const slider = (label: string, value: number, show: (v: number) => string, onInput: (v: number) => void) => {
    const out = h('output', { class: 'vol-val' }, show(value));
    const range = h('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round(value * 100), 'aria-label': label });
    const paint = () => range.style.setProperty('--fill', `${range.value}%`);
    paint();
    range.addEventListener('input', () => {
      const v = Number(range.value) / 100;
      out.textContent = show(v);
      paint();
      onInput(v);
    });
    return { range, out };
  };

  const build = () => {
    const s = getAudioSettings();
    const pct = (v: number) => `${Math.round(v * 100)}%`;

    const sfx = slider('Sound effects', s.sfx, pct, (v) => setAudioSettings({ sfx: v }));
    // Hear the new level when you let go of the slider.
    sfx.range.addEventListener('change', () => playSound('submit'));
    const music = slider('Music', s.music, (v) => (v === 0 ? 'Off' : pct(v)), (v) => setAudioSettings({ music: v }));

    const mute = h('input', { type: 'checkbox', id: 'set-mute', checked: s.muted || undefined });
    mute.addEventListener('change', () => {
      setAudioSettings({ muted: mute.checked });
      dialog.classList.toggle('muted', mute.checked);
    });
    dialog.classList.toggle('muted', s.muted);

    dialog.replaceChildren(
      h(
        'form',
        { method: 'dialog', class: 'settings-form' },
        h('h2', { id: 'settings-title' }, 'Settings'),
        h('p', { class: 'eyebrow' }, 'Sound'),
        h(
          'div',
          { class: 'vol-row' },
          h('span', { class: 'vol-label' }, 'Sound effects'),
          sfx.range,
          sfx.out,
          h('button', { class: 'vol-test', type: 'button', 'aria-label': 'Play a test sound', onclick: () => playSound('submit') }, '▶'),
        ),
        h('div', { class: 'vol-row' }, h('span', { class: 'vol-label' }, 'Music'), music.range, music.out, h('span')),
        h('label', { class: 'mute-row', for: 'set-mute' }, mute, h('span', {}, 'Mute all sounds')),
        h('p', { class: 'settings-credit' }, 'Sounds & music generated with ElevenLabs'),
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Done'),
      ),
    );
  };

  gear.addEventListener('click', () => {
    build();
    dialog.showModal();
  });
  // Click outside the panel closes it.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  // Don't let keys typed in settings leak into the game behind it.
  dialog.addEventListener('keydown', (e) => e.stopPropagation());
}
