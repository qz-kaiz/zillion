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

export type SessionFactory = () => GameSession | Promise<GameSession>;

const TICK_MS = 100;

export interface NameStore {
  get(): string | null;
  /** Save a name for this visit; returns the cleaned name or null when blank. */
  set(raw: string): string | null;
}

export interface AppOptions {
  onParty?: () => void;
  onDaily?: () => void;
  /** The player's name for this visit. With it, the first screen asks for a name. */
  name?: NameStore;
}

export function mountApp(root: HTMLElement, newSession: SessionFactory, opts: AppOptions = {}): () => void {
  const canvas = h('canvas', { class: 'space', 'aria-hidden': 'true' });
  const layer = h('div', { class: 'layer' });
  root.replaceChildren(canvas, layer);
  const scene = new SpaceScene(canvas);

  let session!: GameSession;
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

  const planetImg = (id: BodyId, r = 10, cls = 'planet-icon') =>
    h('img', { class: cls, src: bodyDataUrl(id, r), alt: '' });

  // ---------- Entrance ----------
  // Pick a name once per visit. Solo, Daily and Rocket Party all use it.
  function entranceScreen(): HTMLElement {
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
          h('p', { class: 'entrance-note' }, 'Just for this visit. Nothing is saved.'),
        ),
      ),
      h('p', { class: 'start-foot' }, '★ one in a zillion ★'),
    );
  }

  // ---------- Start ----------
  function startScreen(): HTMLElement {
    if (opts.name && !opts.name.get()) return entranceScreen();
    scene.setDrift();
    setScreen('solo-start');
    const go = async () => {
      if (pending) {
        session = await pending;
        pending = null;
      }
      session.start();
      questionScreen();
    };
    const orbit = h(
      'div',
      { class: 'orbit-strip', 'aria-hidden': 'true' },
      ...DESTINATIONS.map((d) => planetImg(d.id, 7)),
    );
    return h(
      'main',
      { class: 'screen start' },
      h(
        'div',
        { class: 'start-hero' },
        h('h1', { class: 'logo' }, 'ZILLION'),
        orbit,
        h('button', { class: 'btn btn-primary', onclick: go, autofocus: true }, 'Solo'),
        opts.onDaily
          ? h('button', { class: 'btn btn-daily', onclick: () => opts.onDaily?.() }, 'Daily Zillion')
          : null,
        opts.onParty
          ? h('button', { class: 'btn btn-party', onclick: () => opts.onParty?.() }, 'Rocket Party')
          : null,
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
      ),
      h('p', { class: 'start-foot' }, '★ one in a zillion ★'),
    );
  }

  // ---------- Question ----------
  function questionScreen(): void {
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

    // Enter on a misspelling: rewrite the box to the real answer and show
    // "typo -> fix" just above it, then launch.
    const correction = h('p', { class: 'correction', role: 'status', 'aria-live': 'polite' });
    const showCorrection = (typed: string, fixed: string) => {
      correction.replaceChildren(
        h('s', { class: 'cx-from' }, typedLabel(typed)),
        h('span', { class: 'cx-arrow' }, '->'),
        h('span', { class: 'cx-to' }, fixed),
      );
      correction.classList.add('show');
      input.value = fixed;
      fancy.sync();
      input.classList.remove('corrected');
      void input.offsetWidth;
      input.classList.add('corrected');
      playSound('repeat', { rate: 1.5 });
      return new Promise<void>((r) => window.setTimeout(r, 1200));
    };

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
      if (fixed) await showCorrection(answer.raw, fixed);
      window.setTimeout(() => playSound('handoff'), 180);
      await launchSequence(answer, shown);
      revealScreen(q, answer, shown);
    };
    const finish = async (raw: string | null) => {
      if (done || busy) return;
      if (raw === null) {
        done = true;
        await land(await session.timeout());
        return;
      }
      if (raw.trim()) playSound('submit');
      busy = true;
      const result = await session.attempt(raw);
      busy = false;
      if (done) return;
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

    show(
      h(
        'main',
        { class: 'screen end' },
        h(
          'section',
          { class: 'panel total-card' },
          h('p', { class: 'eyebrow' }, 'Mission report'),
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
        ),
        h('ol', { class: 'results' }, ...rows),
        h(
          'div',
          { class: 'bottom-bar' },
          h('button', { class: 'btn btn-primary', onclick: again, autofocus: true }, 'Fly again'),
        ),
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
      h('span', { class: 'hud-logo' }, 'ZILLION'),
      h('div', { class: 'pips', 'aria-label': `Question ${index + 1} of ${total}` }, ...pips),
      h('span', { class: 'hud-score' }, String(session.totalScore()), h('small', {}, ' PTS')),
    );
  }

  show(startScreen());
  return () => {
    stopTimer();
    scene.destroy();
  };
}
