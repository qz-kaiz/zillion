// Screen flow: start → question → launch → reveal → … → results.
// The UI only reads and drives a GameSession; it never touches scoring
// rules, matching or data sources directly.

import { fancyInput } from './typeFx';
import type { Answer, Question } from '../core/model';
import { DESTINATIONS, destinationFor, destinationIndex } from '../core/scoring';
import { oneInAZillion } from './zillionFx';
import type { GameSession } from '../core/session';
import { h } from './dom';
import { oddsText, percentText } from './format';
import { BODY_COLOR, bodyDataUrl, type BodyId } from './space/pixels';
import { SpaceScene } from './space/scene';
import { playSound, setScreen } from './sound';
import { typedLabel } from './autocorrectPop';
import { correctionFor } from '../core/match';
import { NAME_MAX } from '../core/name';
import { countdownText } from '../core/daily';
import type { BoardRow, DailyResult, LeaderboardService, SubmitOutcome, UnlimitedOutcome, UnlimitedResult } from '../services/leaderboard';
import { retro3d } from './retro';
import type { Streak } from '../core/streak';
import type { ShareInput } from '../core/share';
import { shareButton, shareCard, streakBadge, streakLine, yesterdayPanel, type YesterdayData } from './dailyExtras';

export type SessionFactory = () => GameSession | Promise<GameSession>;

const TICK_MS = 100;

/** 'Tue, Dec 8' for a daily key. */
const dayLabel = (key: string) =>
  new Date(`${key}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

export interface NameStore {
  get(): string | null;
  /** Save the name on this device; returns the cleaned name or null when blank. */
  set(raw: string): string | null;
}

/** Daily Zillion: one fixed set a day, one play, and a leaderboard. */
export interface DailyHooks {
  /** Today's key ('YYYY-MM-DD', Hawaii time). */
  key(): string;
  msUntilNext(): number;
  newSession(key: string): Promise<GameSession>;
  /** This device's saved result for the day, if it already played. */
  saved(key: string): DailyResult | null;
  /** Save the result on this device and send the score. Null when the board is unreachable. */
  finish(result: DailyResult): Promise<SubmitOutcome | null>;
  /** Bank a finished Unlimited flight toward the all-time board. Null when the board is unreachable. */
  finishUnlimited?(result: Omit<UnlimitedResult, 'flightId'>): Promise<UnlimitedOutcome | null>;
  board: LeaderboardService;
  playerId: string;
  /** This device's play streak as of today. */
  streak?(): Streak;
  /** Yesterday's one in a zillion (Pluto) answer per prompt, for the home screen. */
  yesterday?(): Promise<YesterdayData | null>;
}

export interface AppOptions {
  onParty?: () => void;
  /** The ZILLION logo in the corner was clicked: head back to the home screen. */
  onHome?: () => void;
  daily?: DailyHooks;
  /** The player's saved name. With it, the first screen asks for a name. */
  name?: NameStore;
}

/** Where the player is: the home screen, mid-flight (leaving loses the round), or a results page. */
export type SoloPlace = 'home' | 'flight' | 'results';

export interface SoloApp {
  stop(): void;
  place(): SoloPlace;
}

export function mountApp(root: HTMLElement, newSession: SessionFactory, opts: AppOptions = {}): SoloApp {
  const canvas = h('canvas', { class: 'space', 'aria-hidden': 'true' });
  const layer = h('div', { class: 'layer' });
  root.replaceChildren(canvas, layer);
  const scene = new SpaceScene(canvas);

  let session!: GameSession;
  let place: SoloPlace = 'home';
  // False once unmounted: late timers and animations must not touch the screen or music.
  let alive = true;
  let pending: Promise<GameSession> | null = Promise.resolve(newSession());
  let timer: number | undefined;

  const stopTimer = () => {
    if (timer !== undefined) window.clearInterval(timer);
    timer = undefined;
  };

  const show = (screen: HTMLElement) => {
    stopTimer();
    layer.replaceChildren(screen);
    screen.querySelector<HTMLElement>('[autofocus]')?.focus({ preventScroll: true });
  };

  /** Each finished Unlimited flight is banked once, however often its results show. */
  const banked = new WeakMap<GameSession, Promise<UnlimitedOutcome | null>>();

  /** What the current round is: a normal Solo flight or today's Daily. */
  let run: { kind: 'solo' } | { kind: 'daily'; key: string; outcome?: Promise<SubmitOutcome | null> } = { kind: 'solo' };

  const planetImg = (id: BodyId, r = 10, cls = 'planet-icon') =>
    h('img', { class: cls, src: bodyDataUrl(id, r), alt: '' });

  // ---------- Entrance ----------
  // Pick a name once per device (or after "change"). Solo, Daily and Rocket Party all use it.
  function entranceScreen(): HTMLElement {
    place = 'home';
    scene.setDrift();
    setScreen('solo-start');
    const names = opts.name!;
    const input = h('input', {
      class: 'answer-input name-input',
      type: 'text',
      placeholder: 'Your name',
      maxlength: NAME_MAX,
      value: names.get() ?? '',
      autocomplete: 'off',
      autocapitalize: 'words',
      spellcheck: 'false',
      enterkeyhint: 'go',
      'aria-label': 'Your name',
      autofocus: true,
    });
    const err = h('p', { class: 'form-error', role: 'alert' });
    const enter = (e: Event) => {
      e.preventDefault();
      if (!names.set(input.value)) {
        err.textContent = 'Pick a name to fly with.';
        playSound('wrong');
        input.focus();
        return;
      }
      show(startScreen());
    };
    return h(
      'main',
      { class: 'screen start entrance' },
      h(
        'div',
        { class: 'start-hero' },
        h('h1', { class: 'logo' }, 'ZILLION'),
        h(
          'form',
          { class: 'entrance-card panel', onsubmit: enter },
          h('label', { class: 'eyebrow', for: 'entrance-name' }, 'Who’s flying today?'),
          Object.assign(input, { id: 'entrance-name' }),
          err,
          h('button', { class: 'btn btn-primary', type: 'submit' }, 'Enter'),
          h('p', { class: 'entrance-note' }, 'Only your name is saved: no email, no sign-in.'),
        ),
      ),
      h('p', { class: 'start-foot' }, '★ one in a zillion ★'),
    );
  }

  // ---------- Start ----------
  async function startSolo(): Promise<void> {
    if (pending) {
      session = await pending;
      pending = null;
    } else if (run.kind === 'daily') {
      session = await newSession();
    }
    if (!alive) return;
    run = { kind: 'solo' };
    session.start();
    questionScreen();
  }

  function startScreen(): HTMLElement {
    if (opts.name && !opts.name.get()) return entranceScreen();
    place = 'home';
    scene.setDrift();
    setScreen('solo-start');
    const daily = opts.daily;
    const dailyDone = daily ? !!daily.saved(daily.key()) : true;
    const status = h('p', { class: 'form-error', role: 'status' });
    const blast = h('button', { class: `btn btn-primary btn-blast${dailyDone ? '' : ' btn-daily'}`, autofocus: true }, dailyDone ? 'Blast off' : 'Blast off (Daily)');
    let starting = false;
    // Everyone's first flight of the day is today's Daily Zillion; after
    // that, Blast off goes to Unlimited (endless Solo flights).
    blast.addEventListener('click', async () => {
      if (starting) return;
      starting = true;
      blast.disabled = true;
      if (daily && !daily.saved(daily.key())) {
        const key = daily.key();
        status.textContent = 'Loading today’s prompts…';
        try {
          session = await daily.newSession(key);
        } catch {
          // Daily couldn't load: don't block play, fly Unlimited instead.
          status.textContent = '';
          await startSolo();
          return;
        }
        if (!alive) return;
        run = { kind: 'daily', key };
        session.start();
        questionScreen();
        return;
      }
      await startSolo();
    });
    // Played today's Daily already on another browser with this device id?
    // Count it, so Blast off goes straight to Unlimited.
    if (daily && !dailyDone) {
      const key = daily.key();
      void daily.board
        .played(daily.playerId, key)
        .then((p) => {
          if (!p || starting || !layer.contains(blast)) return;
          void daily.finish({ key, name: opts.name?.get() ?? 'Pilot', ...p });
          show(startScreen());
        })
        .catch(() => {});
    }
    const orbit = h(
      'div',
      { class: 'orbit-strip', 'aria-hidden': 'true' },
      ...DESTINATIONS.map((d) => planetImg(d.id, 7)),
    );
    return h(
      'main',
      { class: daily ? 'screen start has-board' : 'screen start' },
      h(
        'div',
        { class: 'start-hero' },
        h('h1', { class: 'logo' }, 'ZILLION'),
        orbit,
        blast,
        status,
        opts.onParty
          ? h('button', { class: 'btn btn-party', onclick: () => opts.onParty?.() }, 'Rocket Party')
          : null,
        // Streak and share sit under both buttons, so Blast off and Rocket
        // Party stay stacked together.
        homeDaily(daily),
        opts.name
          ? h(
              'p',
              { class: 'flying-as' },
              'Flying as ',
              h('b', {}, opts.name.get() ?? ''),
              ' · ',
              h('button', { class: 'link-btn inline', type: 'button', onclick: () => show(entranceScreen()) }, 'change'),
            )
          : null,
        daily?.yesterday ? yesterdayPanel(daily.yesterday()) : null,
      ),
      daily ? homeBoard(daily) : null,
      h('p', { class: 'start-foot' }, '★ one in a zillion ★'),
    );
  }

  // ---------- Question ----------
  function questionScreen(): void {
    place = 'flight';
    scene.setPad();
    setScreen('solo-question');
    const q = session.currentQuestion()!;
    const index = session.round.currentIndex;
    const limitMs = q.timeLimitSec * 1000;

    const input = h('input', {
      class: 'answer-input',
      type: 'text',
      placeholder: 'Type one answer…',
      autocomplete: 'off',
      autocapitalize: 'off',
      spellcheck: 'false',
      enterkeyhint: 'send',
      maxlength: 60,
      'aria-label': 'Your answer',
      autofocus: true,
    });
    const submitBtn = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Launch');
    const secs = h('span', { class: 'timer-secs' }, String(q.timeLimitSec));
    const bar = h('div', { class: 'timer-fill' });

    const fancy = fancyInput(input);
    const notice = h('p', { class: 'notice', role: 'status', 'aria-live': 'assertive' });
    let noticeTimer: number | undefined;
    const showNotice = (text: string) => {
      notice.textContent = text;
      notice.classList.remove('show');
      void notice.offsetWidth;
      notice.classList.add('show');
      input.classList.remove('shake');
      void input.offsetWidth;
      input.classList.add('shake');
      window.clearTimeout(noticeTimer);
      noticeTimer = window.setTimeout(() => notice.classList.remove('show'), 1600);
    };

    // Enter on a misspelling: rewrite the box to the real answer and show a
    // plain "typo → fix" line above it. The player presses Enter again to launch.
    const correction = h('p', { class: 'correction', role: 'status', 'aria-live': 'polite' });
    const showCorrection = (typed: string, fixed: string) => {
      correction.textContent = `${typedLabel(typed)} → ${fixed}`;
      correction.classList.add('show');
      input.value = fixed;
      fancy.sync();
      input.classList.remove('corrected');
      void input.offsetWidth;
      input.classList.add('corrected');
      playSound('repeat', { rate: 1.5 });
    };
    // Editing the box again makes the line stale.
    input.addEventListener('input', () => correction.classList.remove('show'));

    let done = false;
    let busy = false;
    const land = async (answer: Answer) => {
      done = true;
      stopTimer();
      input.disabled = true;
      submitBtn.disabled = true;
      input.blur();
      const canonical = q.validAnswers.find((v) => v.id === answer.matchedAnswerId)?.canonical;
      const fixed = canonical ? correctionFor(answer.raw, canonical) : null;
      const shown = fixed ?? answer.raw.trim();
      if (fixed) {
        // Only reached when the timer closed the question on a typo.
        showCorrection(answer.raw, fixed);
        await new Promise<void>((r) => window.setTimeout(r, 1200));
      }
      if (!alive) return;
      window.setTimeout(() => alive && playSound('handoff'), 180);
      await launchSequence(answer, shown);
      if (!alive) return;
      revealScreen(q, answer, shown);
    };
    const finish = async (raw: string | null) => {
      if (done || busy) return;
      if (raw === null) {
        done = true;
        const answer = await session.timeout();
        if (alive) await land(answer);
        return;
      }
      const fixed = session.timeRemainingMs() > 0 ? session.correction(raw) : null;
      if (fixed) {
        showCorrection(raw, fixed);
        return;
      }
      if (raw.trim()) playSound('submit');
      busy = true;
      const result = await session.attempt(raw);
      busy = false;
      if (done || !alive) return;
      if (result.kind === 'done') {
        await land(result.answer);
        return;
      }
      if (result.reason === 'invalid') playSound('wrong');
      showNotice(result.reason === 'invalid' ? 'Not a valid answer. Try again!' : 'Type an answer first');
      input.select();
    };

    const form = h(
      'form',
      {
        class: 'answer-bar',
        onsubmit: (e: Event) => {
          e.preventDefault();
          void finish(input.value);
        },
      },
      h('div', { class: 'timer' }, secs, h('div', { class: 'timer-track' }, bar)),
      notice,
      correction,
      h('div', { class: 'answer-row' }, fancy.wrap, submitBtn),
    );

    const promptCard = h(
      'section',
      { class: 'panel prompt-card', 'aria-live': 'polite' },
      h('p', { class: 'eyebrow' }, `Question ${index + 1} of ${session.round.questionIds.length}`),
      h('h2', { class: 'prompt' }, q.prompt),
      h('p', { class: 'hint' }, 'Rarer answers fly farther'),
    );

    show(
      h(
        'main',
        { class: 'screen question' },
        hud(index),
        promptCard,
        h('div', { class: 'spacer' }),
        form,
      ),
    );

    const tick = () => {
      const left = session.timeRemainingMs();
      secs.textContent = String(Math.ceil(left / 1000));
      bar.style.transform = `scaleX(${left / limitMs})`;
      form.classList.toggle('urgent', left <= 5000);
      if (left <= 0) void finish(null);
    };
    tick();
    timer = window.setInterval(tick, TICK_MS);
  }

  // ---------- Launch ----------
  async function launchSequence(answer: Answer, cargo: string): Promise<void> {
    setScreen('solo-launch');
    const dest = destinationIndex(answer.share);
    const label = h('p', { class: 'ticker-main' }, dest < 0 ? 'Ignition…' : 'Liftoff!');
    const sub = h('p', { class: 'ticker-sub' }, 'Tap to skip');
    show(
      h(
        'main',
        { class: 'screen launching', onclick: () => scene.skip() },
        hud(session.round.currentIndex, true),
        h('div', { class: 'ticker' }, label, sub),
      ),
    );
    await scene.launch({
      destination: dest,
      cargo,
      onPass: (id) => {
        const d = DESTINATIONS.find((x) => x.id === id)!;
        label.textContent = `Passing ${d.name}`;
        label.style.color = BODY_COLOR[id];
        label.classList.remove('pop');
        void label.offsetWidth;
        label.classList.add('pop');
        if (id === 'pluto') oneInAZillion();
      },
    });
  }

  // ---------- Reveal ----------
  function revealScreen(q: Question, answer: Answer, shown: string): void {
    const dest = destinationFor(answer.share);
    setScreen('solo-reveal');
    playSound(dest ? 'land' : 'fail');
    const odds = oddsText(answer.share);
    const isLast = session.round.status === 'finished';
    const blank = answer.raw.trim() === '';

    const next = () => {
      if (isLast) endScreen();
      else {
        session.next();
        questionScreen();
      }
    };

    const popular = h('ul', { class: 'popular' });
    void session.topAnswers(q.id, 3).then((top) => {
      popular.replaceChildren(
        ...top.map((t) => {
          const td = destinationFor(t.share)!;
          return h(
            'li',
            { class: t.answerId === answer.matchedAnswerId ? 'mine' : '' },
            planetImg(td.id, 5, 'planet-dot'),
            h('span', { class: 'name' }, t.canonical),
            h('span', { class: 'pct' }, percentText(t.share)),
          );
        }),
      );
    });

    const title = dest
      ? h('p', { class: 'landed', style: `--body:${BODY_COLOR[dest.id]}` }, 'Landed on ', h('b', {}, dest.name))
      : h('p', { class: 'landed failed' }, blank ? 'Out of time' : 'Failed to launch');

    let detail: string;
    if (dest) detail = odds === 'Nobody else' ? 'Nobody else said this' : `${odds} players said this`;
    else detail = blank ? 'No answer given' : 'Not a valid answer';

    show(
      h(
        'main',
        { class: 'screen reveal' },
        hud(session.round.currentIndex, true),
        h('div', { class: 'spacer' }),
        h(
          'section',
          { class: 'panel ticket' },
          title,
          h(
            'div',
            { class: 'answer-line' },
            h('p', { class: 'your-answer' }, blank ? '—' : `“${shown}”`),
            h('p', { class: 'points' }, `+${answer.points}`),
          ),
          h('p', { class: 'detail' }, detail),
          h('div', { class: 'popular-wrap' }, h('p', { class: 'eyebrow' }, 'Most said'), popular),
        ),
        h(
          'div',
          { class: 'bottom-bar' },
          h(
            'button',
            { class: 'btn btn-primary', onclick: next, autofocus: true },
            isLast ? 'Mission report' : 'Next question',
          ),
        ),
      ),
    );
  }

  // ---------- Results ----------
  function endScreen(): void {
    place = 'results';
    scene.setDrift();
    setScreen('solo-end');
    playSound('win');
    const total = session.totalScore();
    const answers = session.round.answers;
    const farthest = answers.reduce((m, a) => Math.max(m, destinationIndex(a.share)), -1);

    const rows = answers.map((a, i) => {
      const q = session.questionById(a.questionId);
      const d = destinationFor(a.share);
      return h(
        'li',
        { class: 'result' },
        d ? planetImg(d.id, 12, 'result-planet') : h('span', { class: 'result-planet none' }, '×'),
        h(
          'div',
          { class: 'result-body' },
          h('p', { class: 'result-prompt' }, `${i + 1}. ${q?.prompt ?? ''}`),
          h('p', { class: 'result-answer' }, a.raw.trim() || '—'),
          h(
            'p',
            { class: 'result-meta', style: d ? `color:${BODY_COLOR[d.id]}` : '' },
            d ? `${d.name} · ${oddsText(a.share)}` : 'No launch',
          ),
        ),
        h('span', { class: 'result-pts' }, String(a.points)),
      );
    });

    const again = () => {
      pending = Promise.resolve(newSession());
      show(startScreen());
    };

    let bottom: HTMLElement;
    let rankLine: HTMLElement | null = null;
    let extra: HTMLElement | null = null;
    let badge: HTMLElement | null = null;
    if (run.kind === 'daily' && opts.daily) {
      const daily = opts.daily;
      const r = run;
      if (!r.outcome) {
        const result: DailyResult = {
          key: r.key,
          name: opts.name?.get() ?? 'Pilot',
          score: total,
          plutos: answers.filter((a) => destinationFor(a.share)?.id === 'pluto').length,
          answers: answers.map((a) => ({
            prompt: session.questionById(a.questionId)?.prompt ?? '',
            answer: a.raw.trim(),
            planet: destinationFor(a.share)?.id ?? '',
            points: a.points,
          })),
        };
        r.outcome = daily.finish(result);
      }
      // The next Solo flight gets a fresh session.
      if (!pending) pending = Promise.resolve(newSession());
      const line = h('p', { class: 'daily-rank' }, 'Sending your score…');
      rankLine = line;
      let rank: ShareInput['rank'] = null;
      void r.outcome.then((o) => {
        if (o) rank = { rank: o.rank, players: o.players };
        line.textContent = o ? `#${o.rank} of ${o.players} today` : 'Leaderboard offline: your score is saved on this device.';
      });
      extra = shareCard(() => ({
        key: r.key,
        score: total,
        planets: answers.map((a) => destinationFor(a.share)?.id ?? ''),
        streak: daily.streak?.().current,
        rank,
      }));
      badge = daily.streak ? streakBadge(daily.streak()) : null;
      bottom = h(
        'div',
        { class: 'bottom-bar two' },
        h('button', { class: 'btn btn-daily', onclick: () => show(dailyBoard(r.key)) }, 'Leaderboard'),
        h('button', { class: 'btn btn-primary', onclick: () => void startSolo(), autofocus: true }, 'Unlimited →'),
      );
    } else if (opts.daily?.finishUnlimited) {
      // Unlimited: every finished flight adds to the all-time leaderboard.
      const daily = opts.daily;
      const finishUnlimited = daily.finishUnlimited!;
      let out = banked.get(session);
      if (!out) {
        out = finishUnlimited({
          name: opts.name?.get() ?? 'Pilot',
          score: total,
          plutos: answers.filter((a) => destinationFor(a.share)?.id === 'pluto').length,
        });
        banked.set(session, out);
      }
      // Leaderboard → Unlimited must start a fresh flight, not this one.
      if (!pending) pending = Promise.resolve(newSession());
      const line = h('p', { class: 'daily-rank' }, 'Adding to your all-time score…');
      rankLine = line;
      void out.then((o) => {
        line.textContent = !o
          ? 'Leaderboard offline: this flight didn’t count toward all-time.'
          : o.accepted
            ? `+${total} all-time · total ${o.total.toLocaleString('en-US')}`
            : `All-time total ${o.total.toLocaleString('en-US')}`;
      });
      bottom = h(
        'div',
        { class: 'bottom-bar two' },
        h('button', { class: 'btn btn-daily', onclick: () => show(dailyBoard(daily.key(), 'all')) }, 'Leaderboard'),
        h('button', { class: 'btn btn-primary', onclick: again, autofocus: true }, 'Fly again'),
      );
    } else {
      bottom = h(
        'div',
        { class: 'bottom-bar' },
        h('button', { class: 'btn btn-primary', onclick: again, autofocus: true }, 'Fly again'),
      );
    }

    show(
      h(
        'main',
        { class: 'screen end' },
        h(
          'section',
          { class: 'panel total-card' },
          h('p', { class: 'eyebrow' }, run.kind === 'daily' ? `Daily Zillion · ${dayLabel(run.key)}` : 'Mission report'),
          h('p', { class: 'total' }, String(total)),
          h('p', { class: 'total-sub' }, `points out of ${answers.length * 100}`),
          farthest >= 0
            ? h(
                'p',
                { class: 'farthest' },
                planetImg(DESTINATIONS[farthest]!.id, 8, 'planet-dot'),
                ` Farthest reach: ${DESTINATIONS[farthest]!.name}`,
              )
            : null,
          rankLine,
          badge,
        ),
        extra,
        h('ol', { class: 'results' }, ...rows),
        bottom,
      ),
    );
  }

  // ---------- Daily Zillion ----------
  /** Leaderboard rows into an <ol>. */
  function fillBoard(list: HTMLElement, rows: BoardRow[], empty = 'No scores yet. Be the first!'): void {
    if (!rows.length) {
      list.replaceChildren(h('li', { class: 'board-empty' }, empty));
      return;
    }
    let prev = 0;
    list.replaceChildren(
      ...rows.map((r) => {
        const gap = prev && r.rank > prev + 1 && r.me;
        prev = r.rank;
        return h(
          'li',
          { class: `board-row${r.me ? ' me' : ''}${r.rank <= 3 ? ` top${r.rank}` : ''}${gap ? ' gap' : ''}` },
          h('span', { class: 'board-rank' }, `#${r.rank}`),
          h('span', { class: 'board-name' }, r.name, r.me ? h('small', {}, ' (you)') : null),
          h(
            'span',
            { class: 'board-plutos', title: 'Plutos' },
            r.plutos ? h('img', { src: bodyDataUrl('pluto', 5), alt: 'Pluto', class: 'planet-dot' }) : null,
            r.plutos ? `×${r.plutos}` : '',
          ),
          h('span', { class: 'board-score' }, String(r.score), r.days !== undefined ? h('small', {}, ` · ${r.days}d`) : null),
        );
      }),
    );
  }

  /** What a saved Daily result shares as. */
  function shareInputFor(r: DailyResult): ShareInput {
    return {
      key: r.key,
      score: r.score,
      planets: r.answers.map((a) => a.planet),
      streak: opts.daily?.streak?.().current,
      rank: r.rank ?? null,
    };
  }

  /** The home screen's streak line and share link, grouped; null when neither shows. */
  function homeDaily(daily: DailyHooks | undefined): HTMLElement | null {
    const parts = [daily?.streak ? streakLine(daily.streak()) : null, homeShare(daily)].filter((x): x is HTMLElement => !!x);
    return parts.length ? h('div', { class: 'home-daily' }, ...parts) : null;
  }

  /** "Share today's result" on the home screen, once today's Daily is played. */
  function homeShare(daily: DailyHooks | undefined): HTMLElement | null {
    const mine = daily?.saved(daily.key());
    if (!mine || !mine.answers.length) return null;
    return shareButton(() => shareInputFor(daily!.saved(daily!.key()) ?? mine), 'link-btn inline home-share', 'Share today’s result');
  }

  /** Home screen leaderboard: always visible, Today / All time. */
  function homeBoard(daily: DailyHooks): HTMLElement {
    const key = daily.key();
    const list = h('ol', { class: 'board' }, h('li', { class: 'board-empty' }, 'Loading…'));
    const tabs = h('nav', { class: 'mc-tabs board-tabs', role: 'tablist' });
    const load = (tab: 'today' | 'all') => {
      tabs.replaceChildren(
        ...(['today', 'all'] as const).map((id) =>
          h(
            'button',
            { class: `mc-tab${tab === id ? ' on' : ''}`, role: 'tab', type: 'button', 'aria-selected': tab === id ? 'true' : 'false', onclick: () => load(id) },
            id === 'today' ? 'Today' : 'All time',
          ),
        ),
      );
      list.replaceChildren(h('li', { class: 'board-empty' }, 'Loading…'));
      const rows = tab === 'today' ? daily.board.today(key, daily.playerId) : daily.board.allTime(daily.playerId);
      void rows
        .then((r) => fillBoard(list, r.slice(0, 10).concat(r.slice(10).filter((x) => x.me)), tab === 'today' ? 'No scores yet today. Be the first!' : 'No scores yet.'))
        .catch(() => list.replaceChildren(h('li', { class: 'board-empty' }, 'Leaderboard offline right now.')));
    };
    load('today');
    return h(
      'aside',
      { class: 'home-board', 'aria-label': 'Daily leaderboard' },
      h('h2', { class: 'home-board-title' }, retro3d('LEADER', 'small'), retro3d('BOARD', 'small alt')),
      h('p', { class: 'home-board-day' }, dayLabel(key)),
      tabs,
      list,
      h('p', { class: 'board-next' }, `Next Daily in ${countdownText(daily.msUntilNext())}`),
    );
  }

  function dailyBoard(key: string, tab: 'today' | 'all' = 'today'): HTMLElement {
    const daily = opts.daily!;
    place = 'results';
    scene.setDrift();
    setScreen('solo-end');
    const mine = daily.saved(key);
    const list = h('ol', { class: 'board' }, h('li', { class: 'board-empty' }, 'Loading…'));
    const fill = (rows: BoardRow[]) => fillBoard(list, rows);
    const load = tab === 'today' ? daily.board.today(key, daily.playerId) : daily.board.allTime(daily.playerId);
    void load.then(fill).catch(() => {
      list.replaceChildren(h('li', { class: 'board-empty' }, 'Leaderboard offline right now. Your score is saved and will count once it’s back.'));
      // Retry sending a score that didn't get through.
      if (mine) void daily.finish(mine);
    });
    const tabBtn = (id: 'today' | 'all', label: string) =>
      h('button', { class: `mc-tab${tab === id ? ' on' : ''}`, role: 'tab', 'aria-selected': tab === id ? 'true' : 'false', onclick: () => show(dailyBoard(key, id)) }, label);
    return h(
      'main',
      { class: 'screen end daily-board' },
      h(
        'section',
        { class: 'panel total-card' },
        h('h1', { class: 'board-title' }, retro3d('LEADERBOARD', 'small')),
        h('p', { class: 'eyebrow' }, `Daily Zillion · ${dayLabel(key)}`),
        mine ? h('p', { class: 'total' }, String(mine.score)) : null,
        mine ? h('p', { class: 'total-sub' }, `your score today${mine.plutos ? ` · ${mine.plutos} Pluto${mine.plutos > 1 ? 's' : ''}` : ''}`) : null,
      ),
      h('nav', { class: 'mc-tabs board-tabs', role: 'tablist' }, tabBtn('today', 'Today'), tabBtn('all', 'All time')),
      list,
      h('p', { class: 'board-next' }, `Next Daily in ${countdownText(daily.msUntilNext())}`),
      h(
        'div',
        { class: mine ? 'bottom-bar two' : 'bottom-bar' },
        h('button', { class: mine ? 'btn' : 'btn btn-primary', onclick: () => show(startScreen()), autofocus: !mine }, 'Home'),
        mine ? h('button', { class: 'btn btn-primary', onclick: () => void startSolo(), autofocus: true }, 'Unlimited →') : null,
      ),
    );
  }

  // ---------- Shared ----------
  function hud(index: number, answered = false): HTMLElement {
    const total = session.round.questionIds.length;
    const pips = Array.from({ length: total }, (_, i) => {
      const a = session.round.answers[i];
      if (a) {
        const d = destinationFor(a.share);
        return h('span', { class: 'pip done', style: `--c:${d ? BODY_COLOR[d.id] : '#4a4f6b'}` });
      }
      return h('span', { class: `pip ${i === index && !answered ? 'now' : ''}` });
    });
    return h(
      'header',
      { class: 'hud' },
      opts.onHome
        ? h('button', { class: 'hud-logo', type: 'button', title: 'Home', 'aria-label': 'Zillion: go to the home screen', onclick: (e: Event) => {
              // Don't also count as a tap-to-skip on the launch screen.
              e.stopPropagation();
              opts.onHome?.();
            } }, 'ZILLION')
        : h('span', { class: 'hud-logo' }, 'ZILLION'),
      h('div', { class: 'pips', 'aria-label': `Question ${index + 1} of ${total}` }, ...pips),
      h('span', { class: 'hud-score' }, String(session.totalScore()), h('small', {}, ' PTS')),
    );
  }

  show(startScreen());
  return {
    stop: () => {
      alive = false;
      stopTimer();
      scene.destroy();
    },
    place: () => place,
  };
}
