// Settings: a gear button pinned to the corner of every screen that opens a
// panel for sound and a way back to the home screen. It lives on <body>,
// outside the screens, so it survives screen changes in both Solo and Rocket Party.

import { h } from './dom';
import { getAudioSettings, playSound, setAudioSettings } from './sound';

/** How to get back to the home screen from wherever the player is. */
export interface HomeNav {
  /** Go to the home screen now. */
  go(): void;
  /** True when the home screen is already showing. */
  atHome(): boolean;
  /** Why leaving now would lose something (a round in flight, a party room), or null when it's safe. */
  leaveWarning(): string | null;
}

/** Mounts the gear and its panel. Returns goHome, which asks first when leaving would lose progress. */
export function mountSettings(nav?: HomeNav): { goHome: () => void } {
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
        nav && !nav.atHome()
          ? h('button', { class: 'btn settings-home', type: 'button', onclick: () => goHome() }, '⌂\uFE0E Home screen')
          : null,
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Done'),
      ),
    );
  };

  /** "Leave this game?" with Stay / Leave, in the same panel. */
  const confirmLeave = (warning: string) => {
    dialog.classList.remove('muted');
    dialog.replaceChildren(
      h(
        'form',
        { method: 'dialog', class: 'settings-form leave-form' },
        h('h2', { id: 'settings-title' }, 'Go home?'),
        h('p', { class: 'leave-warning' }, warning),
        h(
          'div',
          { class: 'leave-actions' },
          h('button', { class: 'btn', type: 'submit', autofocus: true }, 'Stay'),
          h(
            'button',
            {
              class: 'btn btn-primary',
              type: 'button',
              onclick: () => {
                dialog.close();
                nav?.go();
              },
            },
            'Leave',
          ),
        ),
      ),
    );
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLElement>('[autofocus]')?.focus();
  };

  const goHome = () => {
    if (!nav) return;
    const warning = nav.atHome() ? null : nav.leaveWarning();
    if (warning) {
      confirmLeave(warning);
      return;
    }
    if (dialog.open) dialog.close();
    if (!nav.atHome()) nav.go();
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

  return { goHome };
}
