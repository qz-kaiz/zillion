// Settings: a gear button pinned to the corner of every screen that opens a
// panel for sound volume. It lives on <body>, outside the screens, so it
// survives screen changes in both Solo and Rocket Party.

import { h } from './dom';
import { getSoundSettings, playSound, setSoundSettings, type SoundId, type SoundSettings } from './sound';

const ROWS: { key: 'master' | SoundId; label: string; test?: SoundId }[] = [
  { key: 'master', label: 'Master volume' },
  { key: 'submit', label: 'Answer sent', test: 'submit' },
  { key: 'transition', label: 'Rocket hand-off', test: 'transition' },
  { key: 'ufo', label: 'UFO prompt', test: 'ufo' },
];

export function mountSettings() {
  const gear = h('button', { class: 'settings-gear', type: 'button', 'aria-label': 'Settings', title: 'Settings' }, '⚙');
  const dialog = h('dialog', { class: 'panel settings-dialog', 'aria-labelledby': 'settings-title' });
  document.body.append(gear, dialog);

  const build = () => {
    const s = getSoundSettings();
    const pct = (v: number) => `${Math.round(v * 100)}%`;

    const mute = h('input', { type: 'checkbox', id: 'set-mute', checked: s.muted || undefined });
    mute.addEventListener('change', () => {
      setSoundSettings({ muted: mute.checked });
      dialog.classList.toggle('muted', mute.checked);
    });
    dialog.classList.toggle('muted', s.muted);

    const rows = ROWS.map(({ key, label, test }) => {
      const out = h('output', { class: 'vol-val' }, pct(s[key]));
      const range = h('input', {
        type: 'range',
        min: 0,
        max: 100,
        step: 5,
        value: Math.round(s[key] * 100),
        'aria-label': label,
      });
      const update = () => {
        const v = Number(range.value) / 100;
        out.textContent = pct(v);
        range.style.setProperty('--fill', `${range.value}%`);
        setSoundSettings({ [key]: v } as Partial<SoundSettings>);
      };
      range.style.setProperty('--fill', `${range.value}%`);
      range.addEventListener('input', update);
      // Hear the result when you let go of the slider.
      range.addEventListener('change', () => playSound(test ?? 'submit'));
      return h(
        'div',
        { class: `vol-row${key === 'master' ? ' master' : ''}` },
        h('span', { class: 'vol-label' }, label),
        range,
        out,
        test
          ? h('button', { class: 'vol-test', type: 'button', 'aria-label': `Play ${label}`, onclick: () => playSound(test) }, '▶')
          : h('span'),
      );
    });

    dialog.replaceChildren(
      h(
        'form',
        { method: 'dialog', class: 'settings-form' },
        h('h2', { id: 'settings-title' }, 'Settings'),
        h('p', { class: 'eyebrow' }, 'Sound'),
        ...rows,
        h('label', { class: 'mute-row', for: 'set-mute' }, mute, h('span', {}, 'Mute all sounds')),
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
