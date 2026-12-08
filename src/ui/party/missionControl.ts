// Mission Control: the Rocket Party create-game / settings console. The host
// edits it; everyone else sees the same panel read-only. It is rebuilt from
// the room state on every change, so it holds no state of its own beyond the
// open tab, which the caller keeps.

import { checkAdultCode } from '../../core/adultCode';
import { GENRES, type GenreId } from '../../core/genre';
import { HEARTS_PROMPT_ROUNDS, SETTING_LIMITS, type NumericSetting, type PartyMode, type PartySettings } from '../../core/party';
import { h } from '../dom';
import { genreIconUrl } from './genreIcons';
import { retro3d } from '../retro';

export type MissionTab = 'mode' | 'genres' | 'crew' | 'clock';

export const MISSION_TABS: { id: MissionTab; label: string }[] = [
  { id: 'mode', label: 'Mode' },
  { id: 'genres', label: 'Genres' },
  { id: 'crew', label: 'Crew' },
  { id: 'clock', label: 'Clock' },
];

export interface MissionDeps {
  settings: PartySettings;
  isHost: boolean;
  hostName: string;
  seated: number;
  tab: MissionTab;
  onTab: (tab: MissionTab) => void;
  set: (changes: Partial<PartySettings>) => void;
  /** Distinct prompts a game with these genres can draw. */
  promptsFor: (genres: readonly GenreId[]) => number;
  onClose: () => void;
  /**
   * True only on the render right after the panel opens. The panel is rebuilt
   * on every room change, so an entrance animation on every build would make
   * it shrink and grow each time the host touches a setting.
   */
  entering?: boolean;
}

const MODES: { id: PartyMode; title: string; blurb: (s: PartySettings) => string }[] = [
  { id: 'hearts', title: '♥ HEARTS', blurb: () => `Last rocket flying. Miss a turn and lose a heart; rare answers win hearts back. New prompt every ${HEARTS_PROMPT_ROUNDS} rounds.` },
  { id: 'points', title: '★ POINTS', blurb: (s) => `${s.rounds} rounds, no hearts. Everyone answers each round. Highest score wins.` },
];

const SETTINGS: Record<'crew' | 'clock', { key: NumericSetting; label: string; unit?: string; mode?: PartyMode }[]> = {
  crew: [
    { key: 'maxPlayers', label: 'Max players' },
    { key: 'rounds', label: 'Rounds', mode: 'points' },
    { key: 'startingHearts', label: 'Starting hearts', unit: '♥', mode: 'hearts' },
    { key: 'maxHearts', label: 'Max hearts', unit: '♥', mode: 'hearts' },
    { key: 'pointsPerHeart', label: 'Points per bonus heart', unit: 'pts', mode: 'hearts' },
  ],
  clock: [
    { key: 'turnSeconds', label: 'Turn timer', unit: 's' },
    { key: 'shrinkPerLap', label: 'Shrinks each lap by', unit: 's', mode: 'hearts' },
    { key: 'minSeconds', label: 'Shortest turn', unit: 's', mode: 'hearts' },
  ],
};

export { retro3d };

const fmt = (v: number, unit?: string) => (unit === '♥' ? `${v} ♥` : `${v}${unit ? ` ${unit}` : ''}`);

/** How many prompts a game needs so none repeat. */
export function promptsNeeded(s: PartySettings): number {
  return s.mode === 'points' ? s.rounds : 10;
}

export function genreSummary(s: PartySettings): string {
  const all = GENRES.filter((g) => !('adult' in g && g.adult));
  const on = s.genres;
  if (all.every((g) => on.includes(g.id))) return on.length === all.length ? 'All genres' : 'All genres + 18+';
  const names = GENRES.filter((g) => on.includes(g.id)).map((g) => g.name);
  return names.length <= 2 ? names.join(' + ') : `${names.length} genres`;
}

/**
 * The 18+ code entry. Kept outside the panel because Mission Control is
 * rebuilt on every room change, which would otherwise wipe what's typed.
 */
const adultEntry = { open: false, typed: '', wrong: false, checking: false };

export function missionControl(d: MissionDeps): HTMLElement {
  const s = d.settings;
  const ro = !d.isHost;

  const stepper = ({ key, label, unit }: { key: NumericSetting; label: string; unit?: string }) => {
    const v = s[key];
    const lim = SETTING_LIMITS[key];
    const change = (dir: number) => d.set({ [key]: v + dir * lim.step });
    const pct = ((v - lim.min) / (lim.max - lim.min)) * 100;
    return h(
      'div',
      { class: 'mc-setting' },
      h('span', { class: 'mc-label' }, label),
      h(
        'div',
        { class: 'mc-stepper' },
        ro ? null : h('button', { class: 'mc-step', type: 'button', onclick: () => change(-1), disabled: v <= lim.min, 'aria-label': `Less: ${label}` }, '−'),
        h('output', { class: 'mc-readout' }, fmt(v, unit)),
        ro ? null : h('button', { class: 'mc-step', type: 'button', onclick: () => change(1), disabled: v >= lim.max, 'aria-label': `More: ${label}` }, '+'),
      ),
      h('div', { class: 'mc-meter', 'aria-hidden': 'true' }, h('i', { style: `width:${pct}%` })),
    );
  };

  const section = (id: MissionTab, title: string, ...body: (Node | null)[]) =>
    h('section', { class: `mc-section mcs-${id}${d.tab === id ? ' on' : ''}`, 'aria-label': title }, h('h3', { class: 'mc-head' }, retro3d(title, 'small')), ...body);

  // ----- Mode -----
  const mode = section(
    'mode',
    'MODE',
    h(
      'div',
      { class: 'mc-modes', role: 'radiogroup', 'aria-label': 'Game mode' },
      ...MODES.map((m) =>
        h(
          'button',
          {
            type: 'button',
            class: `mc-mode${s.mode === m.id ? ' on' : ''}`,
            role: 'radio',
            'aria-checked': s.mode === m.id ? 'true' : 'false',
            disabled: ro && s.mode !== m.id,
            onclick: () => !ro && d.set({ mode: m.id }),
          },
          h('b', {}, m.title),
          h('span', {}, m.blurb(s)),
        ),
      ),
    ),
  );

  // ----- Genres -----
  const safe = GENRES.filter((g) => !('adult' in g && g.adult));
  const toggle = (id: GenreId) => {
    if (ro) return;
    const on = new Set(s.genres);
    if (on.has(id)) {
      if (on.size === 1) return; // always at least one genre
      on.delete(id);
    } else on.add(id);
    d.set({ genres: GENRES.map((g) => g.id).filter((g) => on.has(g)) });
  };
  const available = d.promptsFor(s.genres);
  const need = promptsNeeded(s);
  const tile = (g: (typeof GENRES)[number]) => {
    const on = s.genres.includes(g.id);
    const count = d.promptsFor([g.id]);
    return h(
      'button',
      {
        type: 'button',
        class: `mc-genre${on ? ' on' : ''}${count === 0 ? ' empty' : ''}`,
        'aria-pressed': on ? 'true' : 'false',
        disabled: ro || (count === 0 && !on),
        onclick: () => toggle(g.id),
      },
      h('img', { class: 'mc-genre-icon', src: genreIconUrl(g.id), alt: '' }),
      h('span', { class: 'mc-genre-name' }, g.name),
      h('span', { class: 'mc-genre-count' }, count === 0 ? 'soon' : `${count}`),
    );
  };
  const adultGenres = GENRES.filter((g) => 'adult' in g && g.adult);
  // 18+ slot: off by default, the host unlocks it with a code.
  const unlockAdult = () => {
    Object.assign(adultEntry, { open: false, typed: '', wrong: false, checking: false });
    d.set({ adult: true, genres: [...s.genres, ...adultGenres.map((g) => g.id)] });
  };
  const unlockButton = () =>
    h(
      'button',
      {
        type: 'button',
        class: 'mc-unlock',
        onclick: () => {
          adultEntry.open = true;
          d.onTab(d.tab); // redraw with the code form
        },
      },
      h('img', { class: 'mc-genre-icon', src: genreIconUrl('nsfw'), alt: '' }),
      h('span', {}, 'Unlock 18+ prompts (needs a code)'),
    );
  const codeForm = () => {
    const input = h('input', {
      class: 'mc-code-input',
      type: 'password',
      autocomplete: 'off',
      autocapitalize: 'off',
      spellcheck: 'false',
      placeholder: '18+ code',
      'aria-label': '18+ code',
      oninput: (e: Event) => {
        adultEntry.typed = (e.target as HTMLInputElement).value;
        adultEntry.wrong = false;
      },
    }) as HTMLInputElement;
    input.value = adultEntry.typed;
    const submit = async (e: Event) => {
      e.preventDefault();
      if (adultEntry.checking) return;
      adultEntry.checking = true;
      const ok = await checkAdultCode(adultEntry.typed);
      adultEntry.checking = false;
      if (ok) unlockAdult();
      else {
        adultEntry.wrong = true;
        adultEntry.typed = '';
        d.onTab(d.tab);
      }
    };
    const form = h(
      'form',
      { class: `mc-unlock mc-code${adultEntry.wrong ? ' wrong' : ''}`, onsubmit: submit },
      h('img', { class: 'mc-genre-icon', src: genreIconUrl('nsfw'), alt: '' }),
      input,
      h('button', { type: 'submit', class: 'mc-chip' }, 'Unlock'),
    );
    window.setTimeout(() => input.focus(), 0);
    return h(
      'div',
      { class: 'mc-code-wrap' },
      form,
      h('p', { class: 'mc-code-note' }, adultEntry.wrong ? 'Wrong code. Ask whoever runs the game.' : 'Everyone playing should be 18+ and OK with it.'),
    );
  };
  const adultBlock = !adultGenres.length
    ? null
    : s.adult
      ? h(
          'div',
          { class: 'mc-adult on' },
          h('p', { class: 'mc-adult-head' }, h('b', {}, '18+ prompts unlocked'), ro ? null : h('button', { type: 'button', class: 'mc-chip', onclick: () => d.set({ adult: false }) }, 'Lock')),
          h('div', { class: 'mc-genres' }, ...adultGenres.map(tile)),
        )
      : ro
        ? null
        : h('div', { class: 'mc-adult' }, adultEntry.open ? codeForm() : unlockButton());

  const genres = section(
    'genres',
    'GENRES',
    ro
      ? null
      : h(
          'div',
          { class: 'mc-genre-tools' },
          h('button', { type: 'button', class: 'mc-chip', onclick: () => d.set({ genres: safe.filter((g) => d.promptsFor([g.id]) > 0).map((g) => g.id) }) }, 'All'),
          h(
            'button',
            {
              type: 'button',
              class: 'mc-chip',
              onclick: () => {
                const pick = safe.filter((g) => d.promptsFor([g.id]) > 0);
                const one = pick[Math.floor(Math.random() * pick.length)];
                if (one) d.set({ genres: [one.id] });
              },
            },
            'Surprise me',
          ),
        ),
    h('div', { class: 'mc-genres' }, ...safe.map(tile)),
    adultBlock,
    h(
      'p',
      { class: `mc-note${available < need ? ' warn' : ''}` },
      available < need
        ? `Only ${available} prompt${available === 1 ? '' : 's'} in these genres. Some may repeat.`
        : `${available} prompts in play.`,
    ),
  );

  const crew = section('crew', 'CREW', ...SETTINGS.crew.filter((x) => !x.mode || x.mode === s.mode).map(stepper));
  const clock = section('clock', 'CLOCK', ...SETTINGS.clock.filter((x) => !x.mode || x.mode === s.mode).map(stepper));

  const tabs = h(
    'nav',
    { class: 'mc-tabs', role: 'tablist' },
    ...MISSION_TABS.map((t) =>
      h(
        'button',
        {
          type: 'button',
          role: 'tab',
          class: `mc-tab${d.tab === t.id ? ' on' : ''}`,
          'aria-selected': d.tab === t.id ? 'true' : 'false',
          onclick: () => d.onTab(t.id),
        },
        t.label,
      ),
    ),
  );

  return h(
    'div',
    { class: `mission${d.entering ? ' mc-enter' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Mission Control' },
    h(
      'div',
      { class: 'mc-panel' },
      h(
        'header',
        { class: 'mc-top' },
        h('h2', { class: 'mc-title' }, retro3d('MISSION'), retro3d('CONTROL', 'alt')),
        h('p', { class: 'mc-sub' }, ro ? `Set by ${d.hostName}` : 'Set up your party, then close to wait for your crew.'),
        s.adult ? h('p', { class: 'badge-18' }, '18+ prompts on') : null,
      ),
      tabs,
      h('div', { class: 'mc-body' }, mode, genres, crew, clock),
      h(
        'footer',
        { class: 'mc-foot' },
        h('span', { class: 'mc-summary' }, `${s.mode === 'points' ? `★ ${s.rounds} rounds` : `♥ ${s.startingHearts} hearts`} · ${s.turnSeconds}s · ${genreSummary(s)}`),
        h('button', { type: 'button', class: 'btn btn-primary mc-done', onclick: d.onClose }, ro ? 'Close' : 'Done'),
      ),
    ),
  );
}
