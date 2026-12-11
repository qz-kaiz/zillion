import { oneInAZillion } from '../zillionFx';
// Rocket Party screens: menu → lobby (rockets on the pads) → liftoff →
// cruising game → results. Draws whatever the PartyController reports;
// all rules live in core/party.ts.

import {
  currentPlayerId,
  playerById,
  seatedPlayers,
  standings,
  turnRemainingMs,
  type PartyEvent,
  type PartyState,
} from '../../core/party';
import { destinationFor, DESTINATIONS } from '../../core/scoring';
import type { PartyController, PartyView } from '../../services/partyController';
import { normalizeRoomCode } from '../../services/partyController';
import { h } from '../dom';
import { BODY_COLOR, bodyDataUrl } from '../space/pixels';
import { PartyScene } from '../space/partyScene';
import { rocketColor, rocketDataUrl } from '../space/rockets';
import { LiveBoxes } from './liveBox';
import { ufoDeliver } from './ufo';
import { fancyInput } from '../typeFx';
import { playSound, setScreen } from '../sound';
import type { GenreId } from '../../core/genre';
import { genreSummary, missionControl, retro3d, type MissionTab } from './missionControl';

export interface PartyAppDeps {
  controller: () => PartyController;
  onExit: () => void;
  /** The name picked on the entrance screen (remembered on this device). */
  name: () => string | null;
  /** Go back to the entrance screen to pick another name. */
  onChangeName?: () => void;
  /** Distinct prompts a game with these genres can draw. */
  promptsFor: (genres: readonly GenreId[]) => number;
}

/** The room this tab was last in, so a reload can get back in with one tap. */
const ROOM_KEY = 'zillion.room';
const lastRoom = (): string => {
  const [code, at] = (sessionStorage.getItem(ROOM_KEY) ?? '').split('|');
  return code && Date.now() - Number(at) < 30 * 60_000 ? code : '';
};
const rememberRoom = (code: string | null) =>
  code ? sessionStorage.setItem(ROOM_KEY, `${code}|${Date.now()}`) : sessionStorage.removeItem(ROOM_KEY);

/** Above this many rockets, name tags shrink to one line each. */
const COMPACT_TAGS = 6;


export interface PartyApp {
  /** Leave the room and go back to Solo. */
  exit(): void;
  /** What leaving now would cost, or null in the menu where nothing is lost. */
  leaveWarning(): string | null;
}

/** Identifies a control across rebuilds of the same panel (its label, else its text). */
function focusKey(el: HTMLElement): string {
  return `${el.tagName}|${el.getAttribute('aria-label') ?? el.textContent ?? ''}`;
}

export function mountParty(root: HTMLElement, deps: PartyAppDeps): PartyApp {
  const canvas = h('canvas', { class: 'space', 'aria-hidden': 'true' });
  const layer = h('div', { class: 'layer party' });
  const tags = h('div', { class: 'rocket-tags', 'aria-hidden': 'true' });
  const toasts = h('div', { class: 'toasts', 'aria-live': 'polite' });
  const liveLayer = h('div', { class: 'live-layer', 'aria-hidden': 'true' });
  root.replaceChildren(canvas, tags, liveLayer, layer, toasts);
  const scene = new PartyScene(canvas);
  const live = new LiveBoxes(liveLayer, (id) => scene.rocketNoseCss(id));
  let shownPrompt = '';
  let between = false;
  let inputTurn = -1;
  // Anyone can type at any time; only the player whose turn it is has their
  // text shown above their rocket and can launch it.
  let myTurnNow = false;
  let lastHandoffSound = 0;
  let quietEvents = false;
  let finaleRunning = false;
  const clearInput = () => {
    if (!gameEls) return;
    gameEls.input.value = '';
    gameEls.syncInput();
  };
  const lastPlanet = (p: { answers?: { points: number }[] }) => {
    const a = p.answers?.at(-1);
    const d = a ? destinationFor(pointsToShare(a.points)) : null;
    return d ? h('img', { class: 'tag-planet', src: bodyDataUrl(d.id, 8), alt: d.name }) : null;
  };
  /** Points mode: a card sweeps in for each new round. */
  const roundCard = (round: number, of: number) => {
    const last = round === of;
    const el = h(
      'div',
      { class: `round-card${last ? ' final' : ''}` },
      h('span', { class: 'eyebrow' }, last ? 'Final round' : `Round ${round} of ${of}`),
      h('b', {}, last ? 'Last chance!' : `Round ${round}`),
      h('span', { class: 'round-sub' }, 'New prompt incoming…'),
    );
    // Wait for the last answer's box to finish, then hold until the new prompt lands.
    window.setTimeout(() => {
      if (finaleRunning) return;
      layer.append(el);
      window.setTimeout(() => el.remove(), 2400);
    }, 1200);
  };
  /** Points mode: the planet a good answer reached, big in the middle. */
  const planetBurst = (id: (typeof DESTINATIONS)[number]['id'], points: number) => {
    const d = DESTINATIONS.find((x) => x.id === id)!;
    const el = h(
      'div',
      { class: 'planet-burst', style: `--c:${BODY_COLOR[id]}` },
      h('img', { src: bodyDataUrl(id, 22), alt: '' }),
      h('b', {}, d.name),
      h('span', {}, `+${points}`),
    );
    // Just above the name tags, clear of the live boxes over the rockets.
    el.style.top = `${baselineCss() - 12}px`;
    layer.append(el);
    window.setTimeout(() => el.remove(), 2400);
  };
  let toastedRound = 1;

  let ctl: PartyController | null = null;
  let view: PartyView | null = null;
  let lastSeq = 0;
  let shownPhase: PartyState['phase'] | 'menu' = 'menu';
  let raf = 0;
  let launching = false;
  let launchEndsAt = 0;
  let resultsTimer: number | undefined;

  // Elements of the game screen updated in place.
  let gameEls: {
    prompt: HTMLElement;
    promptNo: HTMLElement;
    chips: HTMLElement;
    banner: HTMLElement;
    secs: HTMLElement;
    bar: HTMLElement;
    answer: HTMLElement;
    input: HTMLInputElement;
    launch: HTMLButtonElement;
    notice: HTMLElement;
    status: HTMLElement;
    cardWrap: HTMLElement;
    syncInput: () => void;
    strike: HTMLElement;
  } | null = null;

  const show = (screen: HTMLElement) => {
    // Rebuilding the screen you're already on (the lobby redraws on every room
    // change) is a refresh, not a navigation: skip the entrance animation. Its
    // transform would also make the screen the containing block for the
    // fixed Mission Control overlay, squeezing it to the screen's width.
    const prev = layer.firstElementChild;
    if (prev && prev.className.replace(/\s*\brefresh\b/, '') === screen.className) screen.classList.add('refresh');
    layer.replaceChildren(screen);
    screen.querySelector<HTMLElement>('[autofocus]')?.focus({ preventScroll: true });
  };

  const toast = (text: string, color = '#ffd23f', big = false) => {
    if (finaleRunning) return;
    const el = h('div', { class: `toast${big ? ' big' : ''}`, style: `--c:${color}` }, text);
    toasts.append(el);
    window.setTimeout(() => el.remove(), big ? 2600 : 1900);
  };

  let gone = false;
  const exit = () => {
    if (gone) return;
    gone = true;
    rememberRoom(null);
    cancelAnimationFrame(raf);
    window.clearTimeout(resultsTimer);
    ctl?.leave();
    scene.destroy();
    live.clear();
    window.removeEventListener('resize', placeTags);
    deps.onExit();
  };

  // Mission Control (create game / settings) overlay in the lobby.
  let missionOpen = false;
  /** Set when Mission Control opens; the next lobby render plays its entrance once. */
  let missionEntering = false;
  let missionTab: MissionTab = 'mode';

  // ---------- Menu ----------

  function menu(error?: string) {
    shownPhase = 'menu';
    setScreen('party-menu');
    scene.setGround();
    scene.setRockets([]);
    scene.setBaseline(window.innerHeight * 0.78);
    tags.replaceChildren();
    live.clear();
    const code = h('input', {
      class: 'answer-input code-input',
      placeholder: 'CODE',
      maxlength: 4,
      value: lastRoom(),
      autocomplete: 'off',
      autocapitalize: 'characters',
      'aria-label': 'Room code',
      autofocus: true,
    });
    code.addEventListener('input', () => (code.value = normalizeRoomCode(code.value)));
    const err = h('p', { class: 'form-error', role: 'alert' }, error ?? '');
    const busy = (b: boolean) => layer.querySelectorAll('button').forEach((x) => (x.disabled = b));
    const getName = () => {
      const n = deps.name();
      if (!n) {
        err.textContent = 'Pick a name on the entrance screen first.';
        return null;
      }
      return n;
    };
    const create = async () => {
      const n = getName();
      if (!n) return;
      busy(true);
      err.textContent = 'Opening a room…';
      try {
        start();
        missionOpen = true;
        missionEntering = true;
        missionTab = 'mode';
        rememberRoom(await ctl!.host(n));
      } catch (e) {
        busy(false);
        err.textContent = e instanceof Error ? e.message : 'Could not open a room.';
      }
    };
    const join = async () => {
      const n = getName();
      if (!n) return;
      const c = normalizeRoomCode(code.value);
      if (c.length !== 4) {
        err.textContent = 'Room codes are 4 letters.';
        code.focus();
        return;
      }
      busy(true);
      err.textContent = `Looking for room ${c}…`;
      try {
        start();
        await ctl!.join(c, n);
        rememberRoom(c);
      } catch (e) {
        busy(false);
        err.textContent = e instanceof Error ? e.message : 'Could not join.';
      }
    };
    show(
      h(
        'main',
        { class: 'screen party-menu' },
        h('div', { class: 'spacer' }),
        h(
          'section',
          { class: 'panel menu-card' },
          h('p', { class: 'eyebrow' }, 'Multiplayer'),
          h('h1', { class: 'party-title' }, 'ROCKET PARTY'),
          h(
            'p',
            { class: 'flying-as' },
            'Flying as ',
            h('b', {}, deps.name() ?? '?'),
            deps.onChangeName ? ' · ' : null,
            deps.onChangeName
              ? h('button', {
                  class: 'link-btn inline',
                  type: 'button',
                  onclick: () => {
                    deps.onChangeName?.();
                    exit();
                  },
                }, 'change')
              : null,
          ),
          h('button', { class: 'btn btn-primary', onclick: create }, 'Create room'),
          h('div', { class: 'or' }, h('span', {}, 'or join one')),
          h(
            'form',
            {
              class: 'join-row',
              onsubmit: (e: Event) => {
                e.preventDefault();
                void join();
              },
            },
            code,
            h('button', { class: 'btn', type: 'submit' }, 'Join'),
          ),
          err,
        ),
        h('button', { class: 'link-btn', onclick: exit }, '← Back to solo'),
        h('div', { class: 'spacer' }),
      ),
    );
  }

  function start() {
    ctl?.leave();
    ctl = deps.controller();
    lastSeq = 0;
    ctl.onChange((v) => {
      view = v;
      render();
    });
    ctl.onTyping((pid, text, seq) => live.type(pid, text, seq));
    ctl.onVerdict((v) => {
      live.verdict(v.player, v.kind, v.by);
      playSound(v.kind === 'invalid' ? 'wrong' : 'repeat');
    });
    ctl.onNotice((text) => {
      if (gameEls) {
        const n = gameEls.notice;
        n.textContent = text;
        n.classList.remove('show');
        void n.offsetWidth;
        n.classList.add('show');
        gameEls.input.classList.remove('shake');
        void gameEls.input.offsetWidth;
        gameEls.input.classList.add('shake');
        gameEls.input.select();
        window.setTimeout(() => n.classList.remove('show'), 1600);
      } else {
        toast(text, '#ff4f7b');
      }
    });
  }

  // ---------- Rendering ----------

  function render() {
    const s = view?.state;
    if (!s) return;
    syncRockets(s);
    if (s.phase !== shownPhase) {
      const from = shownPhase;
      shownPhase = s.phase;
      if (s.phase === 'lobby') lobby(s);
      else if (s.phase === 'playing') {
        toastedRound = 1;
        game(s);
        if (from === 'lobby' || from === 'menu') void launchSequence(s);
      } else if (s.phase === 'finished') {
        updateGame(s);
        if (s.settings.mode === 'points') void finale(s);
        else resultsTimer = window.setTimeout(() => results(), 2600);
      }
    } else if (s.phase === 'lobby') {
      lobby(s);
    } else if (s.phase === 'playing') {
      updateGame(s);
    }
    playEvents(s);
    placeTags();
  }

  function syncRockets(s: PartyState) {
    const cur = currentPlayerId(s);
    scene.setRockets(
      seatedPlayers(s).map((p) => ({ id: p.id, color: p.color, active: p.id === cur && !launching, out: p.eliminated })),
    );
    // Name tags under each rocket. Big rooms get compact one-line tags
    // (name and a single number), staggered on two lines like the rockets.
    const seated = seatedPlayers(s);
    const compact = seated.length > COMPACT_TAGS;
    const nodes = seated.map((p) => {
      const pointsMode = s.settings.mode === 'points';
      const showHearts = s.phase !== 'lobby' && !pointsMode;
      const hearts = compact ? (p.hearts > 0 ? `♥${p.hearts}` : '') : '♥'.repeat(p.hearts);
      const rank = pointsMode ? standings(s).findIndex((q) => q.id === p.id) + 1 : 0;
      const score = compact ? String(p.score) : rank && p.score > 0 ? `#${rank} · ${p.score}` : String(p.score);
      return h(
        'div',
        {
          class: `tag${compact ? ' compact' : ''}${p.id === cur ? ' active' : ''}${p.eliminated ? ' out' : ''}${p.id === view?.me ? ' me' : ''}`,
          'data-id': p.id,
          style: `--c:${rocketColor(p.color).main}`,
          title: p.name,
        },
        h('span', { class: 'tag-name' }, p.name + (p.id === s.hostId ? ' ★' : '')),
        showHearts ? h('span', { class: 'tag-hearts' }, hearts || '×') : null,
        s.phase === 'lobby' || (compact && showHearts) ? null : h('span', { class: 'tag-score' }, compact ? null : lastPlanet(p), score),
      );
    });
    tags.replaceChildren(...nodes);
    tags.classList.toggle('two-rows', compact);
  }

  const placeTags = () => {
    const cols = scene.columnsCss();
    const baseline = baselineCss();
    scene.setBaseline(baseline);
    const n = cols.length;
    const twoRows = cols.some((c) => c.back);
    tags.style.top = `${baseline + 6}px`;
    // With two rows, each line of tags only holds every other rocket, so each tag gets twice the room.
    const room = window.innerWidth / Math.max(1, n) * (twoRows ? 2 : 1) - 4;
    tags.querySelectorAll<HTMLElement>('.tag').forEach((el) => {
      const c = cols.find((x) => x.id === el.dataset.id);
      if (!c) return;
      el.style.left = `${Math.min(window.innerWidth - room / 2 - 2, Math.max(room / 2 + 2, c.x))}px`;
      el.style.maxWidth = `${Math.max(44, room)}px`;
      el.classList.toggle('back', c.back);
    });
  };
  window.addEventListener('resize', placeTags);

  function baselineCss() {
    const H = window.innerHeight;
    if (shownPhase === 'lobby') {
      // Stand the rockets just above the mode picker, leaving room for the name tags.
      const panel = layer.querySelector('.lobby-bottom')?.getBoundingClientRect();
      const tagRoom = tags.classList.contains('two-rows') ? 72 : 54;
      return Math.round(panel ? Math.min(H * 0.62, panel.top - tagRoom) : H * 0.62);
    }
    if (shownPhase === 'playing' || shownPhase === 'finished') return Math.round(H - 190);
    return Math.round(H * 0.78);
  }

  // ---------- Lobby ----------

  function lobby(s: PartyState) {
    scene.setGround();
    setScreen('party-lobby');
    gameEls = null;
    live.clear();
    const isHost = view?.isHost ?? false;
    const seated = seatedPlayers(s);
    const watching = s.players.filter((p) => p.spectator);
    const me = playerById(s, view!.me);

    const action = isHost
      ? h(
          'button',
          { class: 'btn btn-primary liftoff-btn', onclick: () => ctl?.start(), disabled: seated.length < 2 },
          seated.length < 2 ? 'Waiting for players…' : 'Lift off!',
        )
      : h('p', { class: 'waiting' }, `Waiting for ${playerById(s, s.hostId)?.name ?? 'the leader'} to launch…`);

    const prevScroll = layer.querySelector('.mc-body')?.scrollTop ?? 0;
    // The rebuilt panel gets fresh buttons: remember which one had focus so a
    // host stepping a setting with the keyboard (or a guest tabbing around)
    // doesn't lose their place on every change.
    const focused = document.activeElement instanceof HTMLElement && document.activeElement.closest('.mission') ? focusKey(document.activeElement) : null;
    const st = s.settings;
    const entering = missionEntering;
    missionEntering = false;
    const mission = missionOpen
      ? missionControl({
          entering,
          settings: st,
          isHost,
          hostName: playerById(s, s.hostId)?.name ?? 'the leader',
          seated: seated.length,
          tab: missionTab,
          onTab: (t) => {
            missionTab = t;
            render();
          },
          set: (changes) => ctl?.setSettings(changes),
          promptsFor: deps.promptsFor,
          onClose: () => {
            missionOpen = false;
            render();
          },
        })
      : null;
    show(
      h(
        'main',
        { class: 'screen party-lobby' },
        h(
          'header',
          { class: 'lobby-head' },
          h('button', { class: 'link-btn', onclick: exit }, '← Leave'),
          h('div', { class: 'room-code' }, h('span', { class: 'eyebrow' }, 'Room'), h('b', {}, s.roomCode)),
          h('span', { class: 'count' }, `${seated.length}/${s.settings.maxPlayers}`),
        ),
        h('p', { class: 'lobby-hint' }, 'Friends open Zillion → Rocket Party → enter this code.'),
        me?.spectator ? h('p', { class: 'spectating' }, 'Room is full: you are spectating') : null,
        watching.length ? h('p', { class: 'watchers' }, `Watching: ${watching.map((p) => p.name).join(', ')}`) : null,
        h('div', { class: 'spacer' }),
        h(
          'div',
          { class: 'lobby-bottom' },
          h(
            'button',
            {
              type: 'button',
              class: 'panel mission-card',
              onclick: () => {
                missionOpen = true;
                missionEntering = true;
                render();
              },
            },
            h('span', { class: 'mission-card-title' }, retro3d('MISSION', 'tiny')),
            h(
              'span',
              { class: 'mission-card-chips' },
              h('span', { class: 'chip' }, st.mode === 'points' ? `★ ${st.rounds} rounds` : `♥ ${st.startingHearts} hearts`),
              h('span', { class: 'chip' }, `${st.turnSeconds}s turns`),
              h('span', { class: 'chip' }, genreSummary(st)),
              st.adult ? h('span', { class: 'chip chip-18' }, '18+') : null,
            ),
            h('span', { class: 'mission-card-go' }, isHost ? 'Edit ›' : 'View ›'),
          ),
          action,
        ),
        mission,
      ),
    );
    const body = layer.querySelector('.mc-body');
    if (body) body.scrollTop = prevScroll;
    if (focused) {
      const again = [...layer.querySelectorAll<HTMLElement>('.mission button, .mission input')].find((el) => focusKey(el) === focused);
      again?.focus({ preventScroll: true });
    }
  }

  // ---------- Game ----------

  function game(s: PartyState) {
    setScreen('party-game');
    const prompt = h('h2', { class: 'party-prompt' }, '');
    const promptNo = h('p', { class: 'eyebrow' }, '');
    const chips = h('div', { class: 'said' });
    const banner = h('p', { class: 'turn-banner', 'aria-live': 'polite' }, '');
    const secs = h('span', { class: 'timer-secs' }, '');
    const bar = h('div', { class: 'timer-fill' });
    const input = h('input', {
      class: 'answer-input',
      placeholder: 'Your answer…',
      autocomplete: 'off',
      autocapitalize: 'off',
      spellcheck: 'false',
      enterkeyhint: 'send',
      maxlength: 60,
      'aria-label': 'Your answer',
    });
    const fancy = fancyInput(input);
    const notice = h('p', { class: 'notice', role: 'status', 'aria-live': 'assertive' });
    const status = h('p', { class: 'party-status' }, '');
    const launch = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Launch');
    let hintTimer: number | undefined;
    const answer = h(
      'form',
      {
        class: 'answer-bar party-answer',
        onsubmit: (e: Event) => {
          e.preventDefault();
          if (!input.value.trim()) return;
          if (!myTurnNow) {
            // Typed ahead: keep the answer ready for when the turn comes round.
            notice.textContent = 'Not your turn yet. Your answer is saved!';
            notice.classList.remove('show');
            void notice.offsetWidth;
            notice.classList.add('show');
            window.clearTimeout(hintTimer);
            hintTimer = window.setTimeout(() => notice.classList.remove('show'), 1600);
            return;
          }
          playSound('submit');
          ctl?.submit(input.value);
        },
      },
      notice,
      h('div', { class: 'answer-row' }, fancy.wrap, launch),
    );
    // Only share live typing on your own turn; before that it stays private.
    input.addEventListener('input', () => {
      if (myTurnNow) ctl?.typing(input.value);
    });
    const strike = h('p', { class: 'strike-note' }, '');
    const cardWrap = h(
      'div',
      { class: 'party-card-wrap' },
      h(
        'section',
        { class: 'panel party-card' },
        h('div', { class: 'party-card-head' }, promptNo, h('span', { class: 'room-mini' }, s.roomCode)),
        prompt,
        chips,
      ),
    );
    shownPrompt = '';
    gameEls = { prompt, promptNo, chips, banner, secs, bar, answer, input, launch, notice, status, cardWrap, strike, syncInput: fancy.sync };
    show(
      h(
        'main',
        { class: 'screen party-game' },
        cardWrap,
        h('div', { class: 'turn' }, banner, h('div', { class: 'timer' }, secs, h('div', { class: 'timer-track' }, bar)), strike),
        h('div', { class: 'spacer' }),
        h('div', { class: 'party-bottom' }, status, answer),
      ),
    );
    updateGame(s);
    // On a laptop, put the cursor in the box straight away so you can type ahead.
    if (!input.disabled && window.matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true });
    cancelAnimationFrame(raf);
    const loop = () => {
      tick();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }

  function updateGame(s: PartyState) {
    if (!gameEls) return;
    const q = ctl?.question(s.promptId);
    const cur = currentPlayerId(s);
    const curP = cur ? playerById(s, cur) : undefined;
    const me = playerById(s, view!.me);
    between = s.phase === 'playing' && !launching && (ctl?.now() ?? 0) < s.turnStartedAt;
    const myTurn = cur === view!.me && !launching && !between && s.phase === 'playing';

    const promptText = launching ? '' : (q?.prompt ?? '');
    if (promptText !== shownPrompt) {
      shownPrompt = promptText;
      if (promptText) {
        // A new prompt makes any typed-ahead answer stale.
        clearInput();
        ufoDeliver(gameEls.cardWrap, gameEls.prompt, promptText);
        playSound('ufo');
      } else gameEls.prompt.textContent = '';
    }
    // During the breather between turns, leave the last box to finish its animation.
    if (s.phase === 'playing' && !launching && !between && cur && curP) live.turn(cur, s.turnStartedAt, rocketColor(curP.color).main);
    else if (!between) live.hide();
    const striker = s.strike ? playerById(s, s.strike.by) : undefined;
    gameEls.strike.textContent =
      striker && s.phase === 'playing' && !launching
        ? `${striker.id === view!.me ? 'You' : striker.name} missed · new prompt when it’s back to ${striker.id === view!.me ? 'you' : 'them'} or someone else misses`
        : '';
    gameEls.strike.hidden = !gameEls.strike.textContent;
    gameEls.promptNo.textContent =
      s.settings.mode === 'points'
        ? `Round ${Math.max(1, s.round)} of ${s.settings.rounds}`
        : `Prompt ${s.promptNumber}`;
    gameEls.chips.replaceChildren(
      ...s.said
        .slice()
        .reverse()
        .slice(0, 18)
        .map((a) => {
          const d = destinationFor(pointsToShare(a.points));
          return h('span', { class: 'chip-said', style: `--c:${d ? BODY_COLOR[d.id] : '#888'}` }, a.canonical);
        }),
    );
    if (curP) {
      const text = between
        ? `Next up: ${curP.id === view!.me ? 'you!' : curP.name}`
        : myTurn
          ? 'Your turn!'
          : `${curP.name}’s turn`;
      if (gameEls.banner.textContent !== text) {
        gameEls.banner.textContent = text;
        gameEls.banner.classList.remove('sweep');
        void gameEls.banner.offsetWidth;
        gameEls.banner.classList.add('sweep');
      }
      gameEls.banner.style.color = rocketColor(curP.color).main;
    }
    // Every player still in the game can type at any time (launch countdown,
    // other players' turns, the breather between turns). Only launching waits
    // for your turn.
    const canType = s.phase === 'playing' && !!me && !me.spectator && !me.eliminated;
    myTurnNow = myTurn;
    gameEls.answer.hidden = !canType;
    gameEls.input.disabled = !canType;
    // Looks disabled off-turn but stays clickable, so Enter still reaches the
    // form and can say "not your turn yet" (a truly disabled button blocks Enter).
    gameEls.launch.classList.toggle('off-turn', !myTurn);
    gameEls.launch.setAttribute('aria-disabled', String(!myTurn));
    gameEls.input.placeholder = myTurn ? 'Your answer…' : 'Type ahead for your turn…';
    // A fresh turn for me (even back-to-back across rounds): whatever I typed
    // ahead now appears above my rocket.
    if (myTurn && inputTurn !== s.turnStartedAt) {
      inputTurn = s.turnStartedAt;
      ctl?.typing(gameEls.input.value);
      gameEls.input.focus({ preventScroll: true });
      navigator.vibrate?.(60);
    }
    let status = '';
    if (launching) status = 'Launching…';
    else if (!me || me.spectator) status = 'Spectating';
    else if (me.eliminated) status = 'Your rocket is gone. Spectating';
    else if (between) status = '';
    else if (!myTurn && curP) status = `Get ready. Watch ${curP.name}…`;
    gameEls.status.textContent = status;
    gameEls.status.hidden = !status;
  }

  function tick() {
    live.place();
    const s = view?.state;
    if (!s || !gameEls || !ctl) return;
    const now = ctl.now();
    const left = Math.min(s.turnMs, turnRemainingMs(s, now));
    const waiting = s.phase === 'playing' && !launching && now < s.turnStartedAt;
    if (waiting !== between) updateGame(s);
    gameEls.secs.textContent = launching || waiting ? '' : String(Math.ceil(left / 1000));
    gameEls.bar.style.transform = `scaleX(${launching || waiting ? 1 : left / s.turnMs})`;
    gameEls.banner.parentElement!.classList.toggle('urgent', !launching && !waiting && left <= 3000);
    gameEls.banner.parentElement!.classList.toggle('between', waiting);
    if (launching && Date.now() >= launchEndsAt) {
      launching = false;
      updateGame(s);
      syncRockets(s);
      placeTags();
    }
  }

  async function launchSequence(s: PartyState) {
    launching = true;
    launchEndsAt = Date.now() + Math.max(0, s.turnStartedAt - (ctl?.now() ?? Date.now()));
    updateGame(s);
    const count = h('div', { class: 'countdown' }, '3');
    layer.append(count);
    for (const n of ['3', '2', '1']) {
      count.textContent = n;
      count.classList.remove('pop');
      void count.offsetWidth;
      count.classList.add('pop');
      playSound('countdown');
      await wait(800);
      if (gone) return;
    }
    count.textContent = 'LIFTOFF!';
    count.classList.add('go');
    playSound('liftoff');
    void scene.liftoff();
    await wait(1100);
    count.remove();
  }

  // ---------- Events → animations ----------

  function playEvents(s: PartyState) {
    const fresh = s.events.filter((e) => e.seq > lastSeq);
    // A burst of old events (joining or rejoining mid-game) replays silently.
    quietEvents = fresh.length > 4;
    lastSeq = Math.max(lastSeq, s.seq);
    if (shownPhase === 'lobby') return;
    for (const e of fresh) play(e, s);
  }

  function play(e: PartyEvent, s: PartyState) {
    const name = (id: string) => playerById(s, id)?.name ?? 'Someone';
    switch (e.type) {
      case 'answer': {
        scene.boost(e.playerId);
        const d = destinationFor(pointsToShare(e.points));
        // The answer shows on the player's live box, so no toast here.
        if (e.typed && !quietEvents) live.autocorrect(e.playerId, e.typed, e.canonical);
        live.success(e.playerId, e.canonical, `+${e.points}${d ? ` · ${d.name}` : ''}`, d ? BODY_COLOR[d.id] : '#8ef05a', d ? bodyDataUrl(d.id, 14) : undefined);
        if (e.playerId === view?.me) clearInput();
        // The hand-off: plays for everyone, just after the answerer's own "sent" blip.
        // Once per burst, so replayed events after a rejoin don't stack up.
        if (Date.now() - lastHandoffSound > 1000) {
          lastHandoffSound = Date.now();
          window.setTimeout(() => playSound('handoff'), 220);
        }
        // The last answer of the game goes straight into the finale: no pop-up text there.
        if (d?.id === 'pluto' && s.phase !== 'finished') oneInAZillion();
        if (d && s.settings.mode === 'points') {
          scene.flyby(e.playerId, d.id, DESTINATIONS.findIndex((x) => x.id === d.id));
          if (s.phase !== 'finished') planetBurst(d.id, e.points);
        }
        break;
      }
      case 'heart-lost':
        if (!quietEvents) playSound('heart', { rate: 0.8 });
        scene.hit(e.playerId);
        live.timeout(e.playerId);
        if (e.hearts > 0) toast(`${name(e.playerId)} ran out of time! −♥`, '#ff4f7b');
        navigator.vibrate?.(e.playerId === view?.me ? [80, 40, 80] : 0);
        break;
      case 'eliminated':
        if (!quietEvents) playSound('explode');
        scene.explode(e.playerId);
        toast(`${name(e.playerId)}’s rocket exploded!`, '#ff8a2a', true);
        if (e.playerId === view?.me) navigator.vibrate?.([200, 60, 300]);
        break;
      case 'heart-gained':
        if (!quietEvents) playSound('heart', { rate: 1.2 });
        toast(`${name(e.playerId)} earned a heart! +♥`, '#ff5fc8');
        break;
      case 'prompt':
        if (s.settings.mode === 'points') {
          if (s.round !== toastedRound && s.round > 1) roundCard(s.round, s.settings.rounds);
          else if (s.round === toastedRound) toast('All answers taken: new prompt!', '#3ee7ff');
          toastedRound = s.round;
        } else if (e.number > 1) toast('New prompt!', '#3ee7ff');
        break;
      case 'missed':
        if (!quietEvents) playSound('fail', { gain: 0.6 });
        scene.hit(e.playerId);
        live.timeout(e.playerId);
        toast(`${name(e.playerId)} ran out of time · 0 pts`, '#ff4f7b');
        break;
      case 'finished':
        if (!quietEvents) playSound('win');
        break;
      default:
        break;
    }
  }

  // ---------- Results ----------

  async function finale(s: PartyState) {
    if (finaleRunning) return;
    setScreen('party-results');
    finaleRunning = true;
    live.clear();
    toasts.replaceChildren();
    layer.querySelectorAll('.planet-burst, .round-card, .zillion-fx').forEach((el) => el.remove());
    tags.classList.add('hidden');
    layer.classList.add('finale');
    // No captions: just the winner, with their name riding under the rocket,
    // while everyone else falls into the black hole.
    const winner = s.winnerId ? playerById(s, s.winnerId) : undefined;
    const label = winner
      ? h('div', { class: 'finale-name', style: `--c:${rocketColor(winner.color).main}`, 'aria-live': 'polite' }, winner.name)
      : null;
    if (label) layer.append(label);
    const done = scene.finale(s.winnerId);
    let follow = 0;
    const track = () => {
      const box = winner && label ? scene.rocketBoxCss(winner.id) : null;
      if (box && label) {
        label.style.transform = `translate(${box.x}px, ${box.bottom + 10}px) translateX(-50%)`;
        label.classList.toggle('show', box.bottom > 0);
      }
      follow = requestAnimationFrame(track);
    };
    track();
    await done;
    cancelAnimationFrame(follow);
    label?.remove();
    layer.classList.remove('finale');
    tags.classList.remove('hidden');
    finaleRunning = false;
    results();
  }

  function winSub(s: PartyState, ranked: ReturnType<typeof standings>) {
    const you = s.winnerId === view?.me;
    if (s.settings.mode !== 'points') return you ? 'You win!' : 'wins the party';
    const [first, second] = ranked;
    const pts = `${first?.score ?? 0} points`;
    const tiebreak = first && second && first.score === second.score;
    return `${you ? 'You win' : 'wins'} with ${pts}${tiebreak ? ' (rarest answer breaks the tie)' : ''}`;
  }

  function results() {
    const s = view?.state;
    if (!s) return;
    setScreen('party-results');
    gameEls = null;
    cancelAnimationFrame(raf);
    const ranked = standings(s);
    const winner = s.winnerId ? playerById(s, s.winnerId) : undefined;
    const isHost = view?.isHost ?? false;
    tags.replaceChildren();
    live.clear();
    show(
      h(
        'main',
        { class: 'screen party-results' },
        h(
          'section',
          { class: 'panel total-card' },
          h('p', { class: 'eyebrow' }, s.settings.mode === 'points' ? `Top score after ${s.settings.rounds} rounds` : 'Last rocket flying'),
          winner ? h('img', { class: 'winner-rocket', src: rocketDataUrl(winner.color), alt: '' }) : null,
          h('p', { class: 'winner-name', style: winner ? `color:${rocketColor(winner.color).main}` : '' }, winner?.name ?? 'Nobody'),
          h('p', { class: 'total-sub' }, winSub(s, ranked)),
        ),
        h(
          'ol',
          { class: `results${ranked.length > COMPACT_TAGS ? ' compact' : ''}` },
          ...ranked.map((p, i) =>
            h(
              'li',
              { class: 'result' },
              h('span', { class: 'place' }, `${i + 1}`),
              h(
                'div',
                { class: 'result-body' },
                h('p', { class: 'result-answer', style: `color:${rocketColor(p.color).main}` }, p.name),
                h(
                  'p',
                  { class: 'result-meta' },
                  p.rarest ? `Rarest: ${p.rarest.canonical} (+${p.rarest.points})` : 'No answers',
                ),
                s.settings.mode === 'points' && p.answers?.length
                  ? h(
                      'div',
                      { class: 'planet-trail' },
                      ...p.answers.map((a) => {
                        const d = destinationFor(pointsToShare(a.points));
                        return d ? h('img', { src: bodyDataUrl(d.id, 10), alt: d.name, title: `${a.canonical}: ${d.name} +${a.points}` }) : null;
                      }),
                    )
                  : null,
              ),
              h('span', { class: 'result-pts' }, String(p.score)),
            ),
          ),
        ),
        h(
          'div',
          { class: 'bottom-bar results-actions' },
          isHost
            ? h('button', { class: 'btn btn-primary', onclick: () => ctl?.toLobby() }, 'Back to launch pad')
            : h('p', { class: 'waiting' }, 'Waiting for the leader to start a rematch…'),
          h('button', { class: 'btn', onclick: exit }, 'Leave'),
        ),
      ),
    );
  }

  menu();
  return {
    exit,
    leaveWarning: () => {
      if (shownPhase === 'menu' || !view?.state) return null;
      const code = view.state.roomCode;
      return shownPhase === 'lobby'
        ? `You'll leave room ${code}.`
        : `You'll leave room ${code} and drop out of the game in progress.`;
    },
  };
}

function wait(ms: number) {
  return new Promise((r) => window.setTimeout(r, ms));
}

/** Map planet points back to a representative share for coloring. */
function pointsToShare(points: number): number | null {
  if (points <= 0) return null;
  const d = DESTINATIONS.find((x) => x.points === points);
  return d ? d.minShare : 0.5;
}
