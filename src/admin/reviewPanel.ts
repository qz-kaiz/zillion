// Dashboard panel: answers players typed that didn't count, with buttons to
// accept them (new answer or another spelling) or dismiss them. It keeps its
// own state, so the dashboard's minute-by-minute refresh doesn't close a form.

import type { Question } from '../core/model';
import type { DestinationId } from '../core/scoring';
import { h } from '../ui/dom';
import {
  aliasNotes,
  groupReview,
  liveQuestions,
  newAnswerId,
  PICKABLE_PLANETS,
  planetName,
  sheetRows,
  suggestLabel,
  type Decision,
  type ReviewBackend,
  type ReviewItem,
  type Unmatched,
} from './review';
import { agoLabel, compact } from './summary';

type SupabaseLike = {
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
};

export function supabaseReviewBackend(sb: SupabaseLike): ReviewBackend {
  async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    return data as T;
  }
  return {
    unmatched: async (days) => (await call<Unmatched[]>('review_unmatched', { p_days: days })) ?? [],
    decisions: async () => (await call<Decision[]>('review_decisions')) ?? [],
    decide: (d) =>
      call<Decision>('review_decide', {
        p_question_id: d.question_id,
        p_typed: d.typed,
        p_decision: d.decision,
        p_answer_id: d.answer_id ?? null,
        p_label: d.label ?? null,
        p_planet: d.planet ?? null,
      }),
    undo: (q, typed) => call<void>('review_undo', { p_question_id: q, p_typed: typed }),
    markSynced: (keys) => call<number>('review_mark_synced', { p_keys: keys }),
  };
}

const INITIAL_OPEN = 8;
const SHOW_MORE = 25;

export interface ReviewPanel {
  el: HTMLElement;
  load(days: number): Promise<void>;
}

export function createReviewPanel(backend: ReviewBackend, loadQuestions: () => Promise<readonly Question[]>, sample = false): ReviewPanel {
  const el = h('section', { class: 'card review', id: 'review' });
  let days = 30;
  let minPlayers = Number(localStorage.getItem('zillion.admin.minPlayers') ?? 2) || 1;
  let shownGroups = SHOW_MORE;
  let shipped: readonly Question[] = [];
  let unmatched: Unmatched[] = [];
  let decisions: Decision[] = [];
  let status = '';
  let failed: string | null = null;
  let loaded = false;
  let showDismissed = false;
  // Which row has a form open: `${question_id}\u0000${typed}` plus the form kind.
  let open: { key: string; kind: 'valid' | 'alias' } | null = null;
  const openGroups = new Set<string>();
  let touchedGroups = false;

  const keyOf = (q: string, typed: string) => `${q}\u0000${typed}`;

  async function load(d: number) {
    days = d;
    try {
      if (!shipped.length) shipped = await loadQuestions();
      [unmatched, decisions] = await Promise.all([backend.unmatched(days), backend.decisions()]);
      failed = null;
    } catch (err) {
      const e = err as { code?: string; message?: string };
      failed =
        e.code === 'PGRST202' || /review_(unmatched|decisions)/.test(e.message ?? '')
          ? 'Run supabase/migrations/004_answer_review.sql in the Supabase SQL editor, then reload.'
          : `Could not load: ${e.message ?? String(err)}`;
    }
    loaded = true;
    paint();
  }

  async function act(label: string, fn: () => Promise<unknown>) {
    status = `${label}…`;
    paint();
    try {
      await fn();
      status = '';
      open = null;
      [unmatched, decisions] = await Promise.all([backend.unmatched(days), backend.decisions()]);
    } catch (err) {
      status = `That didn't work: ${(err as Error).message}`;
    }
    paint();
  }

  function planetSelect(value: DestinationId) {
    const s = h('select', { 'aria-label': 'Planet' });
    for (const p of PICKABLE_PLANETS) {
      const o = h('option', { value: p.id }, `${p.name} · ${p.points} pts`);
      if (p.id === value) o.selected = true;
      s.append(o);
    }
    return s;
  }

  function validForm(q: Question, item: ReviewItem) {
    const name = h('input', { type: 'text', value: suggestLabel(item.sample), maxlength: 80, 'aria-label': 'Answer name' });
    const planet = planetSelect('neptune');
    const save = h('button', { class: 'btn small', type: 'submit' }, 'Add answer');
    const form = h(
      'form',
      { class: 'review-form' },
      h('label', {}, 'Name ', name),
      h('label', {}, 'Lands on ', planet),
      save,
      h('button', { class: 'chip', type: 'button', onclick: () => ((open = null), paint()) }, 'Cancel'),
      h('p', { class: 'hint' }, 'The planet is a starting point; real answer counts take over as players give it.'),
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const label = name.value.trim();
      if (!label) return name.focus();
      void act('Adding', () =>
        backend.decide({
          question_id: item.question_id,
          typed: item.typed,
          decision: 'valid',
          answer_id: newAnswerId(q, label),
          label,
          planet: planet.value as DestinationId,
        }),
      );
    });
    queueMicrotask(() => name.focus());
    return form;
  }

  function aliasForm(q: Question, item: ReviewItem) {
    const pick = h('select', { 'aria-label': 'Existing answer' });
    const answers = [...q.validAnswers].sort((a, b) => a.canonical.localeCompare(b.canonical));
    for (const a of answers) {
      const o = h('option', { value: a.id }, a.canonical);
      if (item.closest?.id === a.id) o.selected = true;
      pick.append(o);
    }
    const form = h(
      'form',
      { class: 'review-form' },
      h('label', {}, `Count “${item.sample}” as `, pick),
      h('button', { class: 'btn small', type: 'submit' }, 'Save'),
      h('button', { class: 'chip', type: 'button', onclick: () => ((open = null), paint()) }, 'Cancel'),
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void act('Saving', () =>
        backend.decide({ question_id: item.question_id, typed: item.typed, decision: 'alias', answer_id: pick.value }),
      );
    });
    queueMicrotask(() => pick.focus());
    return form;
  }

  function itemRow(q: Question | null, item: ReviewItem): Node[] {
    const key = keyOf(item.question_id, item.typed);
    const toggle = (kind: 'valid' | 'alias') => () => {
      open = open?.key === key && open.kind === kind ? null : { key, kind };
      paint();
    };
    const row = h(
      'tr',
      {},
      h('td', { class: 'typed' }, h('span', {}, item.sample), item.closest ? h('span', { class: 'hint' }, ` close to ${item.closest.canonical}`) : null),
      h('td', { class: 'num', 'data-label': 'players' }, compact(item.players)),
      h('td', { class: 'num', 'data-label': 'times' }, compact(item.times)),
      h('td', { class: 'when' }, agoLabel(item.last_seen)),
      h(
        'td',
        { class: 'actions' },
        q ? h('button', { class: 'chip ok', onclick: toggle('valid') }, 'Add as valid') : null,
        q ? h('button', { class: 'chip', onclick: toggle('alias') }, 'Same as…') : null,
        h(
          'button',
          {
            class: 'chip quiet',
            title: 'Hide it from this list',
            onclick: () => void act('Dismissing', () => backend.decide({ question_id: item.question_id, typed: item.typed, decision: 'dismissed' })),
          },
          'Dismiss',
        ),
      ),
    );
    if (!q || open?.key !== key) return [row];
    const form = open.kind === 'valid' ? validForm(q, item) : aliasForm(q, item);
    return [row, h('tr', { class: 'form-row' }, h('td', { colspan: 5 }, form))];
  }

  function pendingBox(live: readonly Question[]) {
    const pending = decisions.filter((d) => d.decision !== 'dismissed' && !d.synced_at);
    if (!pending.length) return null;
    const byId = new Map(live.map((q) => [q.id, q]));
    const rows = sheetRows(decisions, live, new Date().toISOString().slice(0, 10));
    const aliases = aliasNotes(decisions, live);
    const copy = h('button', { class: 'chip', disabled: !rows }, 'Copy new rows for the sheet');
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(rows);
        copy.textContent = 'Copied: paste at the bottom of the Answers tab';
      } catch {
        copy.textContent = 'Copy failed';
      }
    });
    return h(
      'div',
      { class: 'pending' },
      h('h3', {}, `Accepted, waiting for the sheet (${pending.length})`),
      h('p', { class: 'hint' }, 'These already count in the game. At the next sheet sync they are added to the question bank, then marked as in the sheet.'),
      h(
        'ul',
        { class: 'pending-list' },
        ...pending.map((d) => {
          const q = byId.get(d.question_id);
          const what =
            d.decision === 'valid'
              ? `new answer “${d.label}” on ${planetName(d.planet)}`
              : `counts as “${q?.validAnswers.find((a) => a.id === d.answer_id)?.canonical ?? d.answer_id}”`;
          return h(
            'li',
            {},
            h('span', { class: 'prompt' }, q?.prompt ?? d.question_id),
            ' ',
            h('strong', {}, `“${d.typed}”`),
            ` → ${what}`,
            d.backfilled ? h('span', { class: 'hint' }, ` · ${d.backfilled} earlier ${d.backfilled === 1 ? 'answer' : 'answers'} now count`) : null,
            ' ',
            h('button', { class: 'chip quiet', onclick: () => void act('Undoing', () => backend.undo(d.question_id, d.typed)) }, 'Undo'),
          );
        }),
      ),
      aliases.length
        ? h('p', { class: 'hint' }, 'Other spellings go in the Aliases cell of the existing row: ', aliases.map((a) => `${a.alias} → ${a.answer}`).join(' · '))
        : null,
      h(
        'div',
        { class: 'ranges' },
        copy,
        h(
          'button',
          {
            class: 'chip',
            title: 'Only once the sheet has them and the updated game is live',
            onclick: () => void act('Marking', () => backend.markSynced(null)),
          },
          'Mark all as in the sheet',
        ),
      ),
    );
  }

  function dismissedBox() {
    const dismissed = decisions.filter((d) => d.decision === 'dismissed');
    if (!dismissed.length) return null;
    return h(
      'details',
      { class: 'table-view', open: showDismissed, ontoggle: (e: Event) => (showDismissed = (e.target as HTMLDetailsElement).open) },
      h('summary', {}, `Dismissed (${dismissed.length})`),
      h(
        'ul',
        { class: 'pending-list' },
        ...dismissed.slice(0, 200).map((d) =>
          h(
            'li',
            {},
            h('span', { class: 'prompt' }, shipped.find((q) => q.id === d.question_id)?.prompt ?? d.question_id),
            ' ',
            h('strong', {}, `“${d.typed}”`),
            ' ',
            h('button', { class: 'chip quiet', onclick: () => void act('Undoing', () => backend.undo(d.question_id, d.typed)) }, 'Undo'),
          ),
        ),
      ),
    );
  }

  function paint() {
    const head = h('h2', {}, 'Answers that didn’t count');
    const intro = h(
      'p',
      { class: 'hint' },
      `What players typed in the last ${days === 1 ? 'day' : `${days} days`} that matched no answer, most players first. `,
      'Add as valid makes it a new answer; Same as… counts it as another spelling of an answer. Both count in the game right away and re-credit players who already gave it.',
    );
    if (!loaded) return el.replaceChildren(head, h('p', { class: 'loading' }, 'Loading…'));
    if (failed) return el.replaceChildren(head, h('p', { class: 'empty' }, failed));

    const live = liveQuestions(shipped, decisions);
    const groups = groupReview(unmatched, live, minPlayers);
    if (!touchedGroups) {
      openGroups.clear();
      for (const g of groups.slice(0, INITIAL_OPEN)) openGroups.add(g.questionId);
    }
    const filter = h(
      'div',
      { class: 'ranges', role: 'group', 'aria-label': 'Who gave it' },
      ...[
        { n: 2, label: '2+ players' },
        { n: 1, label: 'Everyone' },
      ].map((f) =>
        h(
          'button',
          {
            class: `chip${minPlayers === f.n ? ' on' : ''}`,
            'aria-pressed': minPlayers === f.n ? 'true' : 'false',
            onclick: () => {
              minPlayers = f.n;
              localStorage.setItem('zillion.admin.minPlayers', String(f.n));
              paint();
            },
          },
          f.label,
        ),
      ),
      status ? h('span', { class: 'form-status', role: 'status' }, status) : null,
    );

    const list = groups.slice(0, shownGroups).map((g) => {
      const details = h(
        'details',
        { class: 'review-group', open: openGroups.has(g.questionId) },
        h(
          'summary',
          {},
          h('span', { class: 'prompt' }, g.question?.prompt ?? `${g.questionId} (no longer in the game)`),
          h('span', { class: 'hint' }, ` · ${g.items.length} ${g.items.length === 1 ? 'answer' : 'answers'} · ${compact(g.players)} players`),
        ),
        h(
          'div',
          { class: 'table-wrap' },
          h(
            'table',
            { class: 'review-table' },
            h('thead', {}, h('tr', {}, ...['They typed', 'Players', 'Times', 'Last', ''].map((x) => h('th', {}, x)))),
            h('tbody', {}, ...g.items.flatMap((item) => itemRow(g.question, item))),
          ),
        ),
      );
      details.addEventListener('toggle', () => {
        touchedGroups = true;
        if (details.open) openGroups.add(g.questionId);
        else openGroups.delete(g.questionId);
      });
      return details;
    });

    const parts: (Node | null)[] = [
      head,
      sample ? h('p', { class: 'hint' }, 'Sample answers: buttons work but nothing is saved.') : null,
      intro,
      filter,
      pendingBox(live),
      groups.length
        ? h('div', { class: 'review-groups' }, ...list)
        : h('p', { class: 'empty' }, minPlayers > 1 ? 'Nothing typed by 2 or more players. Try Everyone.' : 'Every typed answer in this range counted, or has been dealt with.'),
      groups.length > shownGroups
        ? h('button', { class: 'chip', onclick: () => ((shownGroups += SHOW_MORE), paint()) }, `Show more prompts (${groups.length - shownGroups} left)`)
        : null,
      dismissedBox(),
    ];
    el.replaceChildren(...parts.filter((p): p is Node => p !== null));
  }

  paint();
  return { el, load };
}
