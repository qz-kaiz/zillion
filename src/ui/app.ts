// Screen flow: start → question → reveal → … → end.
// The UI only reads and drives a GameSession; it never touches scoring,
// matching or data sources directly.

import type { Answer, Question } from '../core/model';
import type { GameSession } from '../core/session';
import { rarityTier } from '../core/scoring';
import { h } from './dom';
import { oddsText, percentText, TIER_LABEL } from './format';

export type SessionFactory = () => GameSession;

const TICK_MS = 100;

export function mountApp(root: HTMLElement, newSession: SessionFactory): void {
  let session: GameSession = newSession();
  let timer: number | undefined;

  const stopTimer = () => {
    if (timer !== undefined) window.clearInterval(timer);
    timer = undefined;
  };

  const show = (screen: HTMLElement) => {
    stopTimer();
    root.replaceChildren(screen);
    screen.querySelector<HTMLElement>('[autofocus]')?.focus();
  };

  // ---------- Start ----------
  function startScreen(): HTMLElement {
    const go = () => {
      session.start();
      questionScreen();
    };
    return h(
      'main',
      { class: 'screen start' },
      h(
        'div',
        { class: 'start-card' },
        h('p', { class: 'eyebrow' }, 'Today’s round'),
        h('h1', { class: 'logo' }, 'Zillion'),
        h('p', { class: 'tagline' }, 'Give the answer nobody else thinks of.'),
        h(
          'ol',
          { class: 'rules' },
          h('li', {}, h('b', {}, '7 questions,'), ' 25 seconds each.'),
          h('li', {}, h('b', {}, 'Any valid answer counts.'), ' Typos are forgiven.'),
          h('li', {}, h('b', {}, 'The rarer it is,'), ' the more it pays.'),
        ),
        h('button', { class: 'btn btn-primary', onclick: go, autofocus: true }, 'Start round'),
      ),
    );
  }

  // ---------- Question ----------
  function questionScreen(): void {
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
    const submitBtn = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Lock in');
    const secs = h('span', { class: 'timer-secs', 'aria-live': 'off' }, String(q.timeLimitSec));
    const bar = h('div', { class: 'timer-fill' });

    let done = false;
    const finish = async (raw: string | null) => {
      if (done) return;
      done = true;
      stopTimer();
      input.disabled = true;
      submitBtn.disabled = true;
      const answer = raw === null ? await session.timeout() : await session.submit(raw);
      revealScreen(q, answer);
    };

    const form = h(
      'form',
      {
        class: 'answer-bar',
        onsubmit: (e: Event) => {
          e.preventDefault();
          if (input.value.trim()) void finish(input.value);
          else input.focus();
        },
      },
      h('div', { class: 'timer' }, secs, h('div', { class: 'timer-track' }, bar)),
      h('div', { class: 'answer-row' }, input, submitBtn),
    );

    show(
      h(
        'main',
        { class: 'screen question' },
        hud(index),
        h(
          'section',
          { class: 'prompt-card', 'aria-live': 'polite' },
          h('p', { class: 'eyebrow' }, `Question ${index + 1} of ${session.round.questionIds.length}`),
          h('h2', { class: 'prompt' }, q.prompt),
          h('p', { class: 'hint' }, 'Rarer answers score more'),
        ),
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

  // ---------- Reveal (after each answer) ----------
  function revealScreen(q: Question, answer: Answer): void {
    const tier = rarityTier(answer.share);
    const odds = oddsText(answer.share);
    const matched = q.validAnswers.find((a) => a.id === answer.matchedAnswerId);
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
        ...top.map((t) =>
          h(
            'li',
            { class: t.answerId === answer.matchedAnswerId ? 'mine' : '' },
            h('span', {}, t.canonical),
            h('span', { class: 'pct' }, percentText(t.share)),
          ),
        ),
      );
    });

    show(
      h(
        'main',
        { class: 'screen reveal' },
        hud(session.round.currentIndex, true),
        h(
          'section',
          { class: `ticket tier-${tier}` },
          h('p', { class: 'eyebrow' }, q.prompt),
          h('p', { class: 'your-answer' }, blank ? 'Time’s up' : `“${answer.raw.trim()}”`),
          matched && matched.canonical.toLowerCase() !== answer.raw.trim().toLowerCase()
            ? h('p', { class: 'matched' }, `Counted as ${matched.canonical}`)
            : null,
          h(
            'div',
            { class: 'stamp', 'aria-label': TIER_LABEL[tier] },
            h('span', { class: 'stamp-tier' }, TIER_LABEL[tier]),
            odds ? h('span', { class: 'stamp-odds' }, odds) : null,
          ),
          h('div', { class: 'perf', 'aria-hidden': 'true' }),
          h('p', { class: 'points' }, `+${answer.points}`, h('small', {}, ' pts')),
          h(
            'div',
            { class: 'popular-wrap' },
            h('p', { class: 'eyebrow' }, 'Most said'),
            popular,
          ),
        ),
        h(
          'div',
          { class: 'bottom-bar' },
          h(
            'button',
            { class: 'btn btn-primary', onclick: next, autofocus: true },
            isLast ? 'See results' : 'Next question',
          ),
        ),
      ),
    );
  }

  // ---------- End ----------
  function endScreen(): void {
    const total = session.totalScore();
    const answers = session.round.answers;
    const rows = answers.map((a, i) => {
      const q = session.questionById(a.questionId);
      const tier = rarityTier(a.share);
      return h(
        'li',
        { class: `result tier-${tier}` },
        h('span', { class: 'result-num' }, String(i + 1)),
        h(
          'div',
          { class: 'result-body' },
          h('p', { class: 'result-prompt' }, q?.prompt ?? ''),
          h('p', { class: 'result-answer' }, a.raw.trim() || '—'),
          h(
            'p',
            { class: 'result-meta' },
            h('span', { class: 'chip' }, TIER_LABEL[tier]),
            a.share !== null ? ` ${oddsText(a.share)}` : '',
          ),
        ),
        h('span', { class: 'result-pts' }, String(a.points)),
      );
    });

    const again = () => {
      session = newSession();
      show(startScreen());
    };

    show(
      h(
        'main',
        { class: 'screen end' },
        h(
          'section',
          { class: 'total-card' },
          h('p', { class: 'eyebrow' }, 'Final score'),
          h('p', { class: 'total' }, String(total)),
          h('p', { class: 'total-sub' }, `out of ${answers.length * 100}`),
        ),
        h('ol', { class: 'results' }, ...rows),
        h(
          'div',
          { class: 'bottom-bar' },
          h('button', { class: 'btn btn-primary', onclick: again, autofocus: true }, 'Play again'),
        ),
      ),
    );
  }

  // ---------- Shared ----------
  function hud(index: number, answered = false): HTMLElement {
    const total = session.round.questionIds.length;
    const pips = Array.from({ length: total }, (_, i) => {
      const a = session.round.answers[i];
      const state = a ? `done tier-${rarityTier(a.share)}` : i === index && !answered ? 'now' : '';
      return h('span', { class: `pip ${state}` });
    });
    return h(
      'header',
      { class: 'hud' },
      h('span', { class: 'hud-logo' }, 'Zillion'),
      h('div', { class: 'pips', 'aria-label': `Question ${index + 1} of ${total}` }, ...pips),
      h('span', { class: 'hud-score' }, String(session.totalScore()), h('small', {}, ' pts')),
    );
  }

  show(startScreen());
}
