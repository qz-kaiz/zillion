// Owner dashboard: sign in with a Supabase account that is listed in
// analytics_admins, then read analytics_dashboard. Nothing here is usable
// without that account; the database refuses everyone else.

import { SUPABASE_KEY, SUPABASE_URL } from '../config';
import { optOut } from '../services/analytics/install';
import { h } from '../ui/dom';
import { barList, columnChart } from './charts';
import { sampleDashboard, samplePlayers, sampleReviewBackend } from './demo';
import { createReviewPanel, supabaseReviewBackend, type ReviewPanel } from './reviewPanel';
import {
  agoLabel,
  compact,
  dayLabel,
  msLabel,
  normalizeDashboard,
  normalizePlayers,
  percent,
  percentLabel,
  roundFunnel,
  weekOverWeek,
  type Dashboard,
  type PlayerRow,
} from './summary';
import './admin.css';

type Client = Awaited<ReturnType<typeof loadClient>>;

const root = document.querySelector<HTMLElement>('#admin')!;
const params = new URLSearchParams(location.search);
const demo = params.has('demo');
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const RANGES = [
  { days: 1, label: 'Today' },
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
];
let days = Number(localStorage.getItem('zillion.admin.days')) || 30;
let refreshTimer: number | undefined;
let review: ReviewPanel | null = null;
// The question bank (with prompt text) loads only for the review panel.
const loadQuestions = () => import('../content').then((m) => m.questionBank.questions);

/** The review panel keeps its own state across the dashboard's refreshes. */
function reviewPanel(sb: Client | null, sample: boolean): HTMLElement {
  if (!review) {
    review = createReviewPanel(sample || !sb ? sampleReviewBackend(loadQuestions) : supabaseReviewBackend(sb), loadQuestions, sample);
    void review.load(days);
  }
  return review.el;
}

// The owner's own visits shouldn't count.
optOut();

async function loadClient() {
  const { createClient } = await import('@supabase/supabase-js');
  return createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, storageKey: 'zillion-admin-auth', autoRefreshToken: true },
  });
}

function shell(...children: (Node | null)[]) {
  root.replaceChildren(
    h('header', { class: 'top' }, h('h1', {}, 'ZILLION ', h('span', {}, 'mission control'))),
    ...children.filter((c): c is Node => c !== null),
  );
}

// ---------------------------------------------------------------- sign in

function loginScreen(sb: Client, message = '') {
  const email = h('input', { type: 'email', name: 'email', autocomplete: 'username', required: true, placeholder: 'email' });
  const password = h('input', {
    type: 'password',
    name: 'password',
    autocomplete: 'current-password',
    required: true,
    placeholder: 'password',
  });
  const status = h('p', { class: 'form-status', role: 'status' }, message);
  const button = h('button', { type: 'submit', class: 'btn' }, 'Sign in');
  const form = h('form', { class: 'card login' }, h('h2', {}, 'Sign in'), email, password, button, status);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    button.disabled = true;
    status.textContent = 'Signing in…';
    const { error } = await sb.auth.signInWithPassword({ email: email.value.trim(), password: password.value });
    button.disabled = false;
    if (error) {
      status.textContent = 'That email and password did not work.';
      return;
    }
    void load(sb);
  });
  shell(form, h('p', { class: 'foot' }, 'Owner only. Preview with sample data: ', h('a', { href: '?demo' }, 'admin.html?demo')));
  email.focus();
}

// ---------------------------------------------------------------- data

async function load(sb: Client | null) {
  window.clearTimeout(refreshTimer);
  if (demo || !sb) {
    render(sampleDashboard(days === 1 ? 1 : days), sb, true, samplePlayers());
    return;
  }
  const { data: session } = await sb.auth.getSession();
  if (!session.session) {
    loginScreen(sb);
    return;
  }
  const [{ data, error }, named] = await Promise.all([
    sb.rpc('analytics_dashboard', { p_days: days, p_tz: tz }),
    sb.rpc('analytics_players', { p_days: days, p_tz: tz }),
  ]);
  if (error) {
    if (error.code === '42501' || /not authorized/i.test(error.message)) {
      shell(
        h(
          'div',
          { class: 'card' },
          h('h2', {}, 'Not on the list'),
          h('p', {}, 'You are signed in, but this account is not in analytics_admins. See docs/analytics.md, step 3.'),
          h('button', { class: 'btn', onclick: () => void sb.auth.signOut().then(() => loginScreen(sb)) }, 'Sign out'),
        ),
      );
    } else if (error.code === 'PGRST202' || /analytics_dashboard/.test(error.message)) {
      shell(
        h(
          'div',
          { class: 'card' },
          h('h2', {}, 'Database not set up yet'),
          h('p', {}, 'Run supabase/migrations/002_analytics.sql in the Supabase SQL editor, then reload.'),
        ),
      );
    } else {
      shell(h('div', { class: 'card' }, h('h2', {}, 'Could not load'), h('p', {}, error.message)));
    }
    return;
  }
  // null: 006_player_names.sql isn't installed yet.
  const players = named.error ? null : normalizePlayers(named.data);
  if (named.error && named.error.code !== 'PGRST202') console.warn('[admin] analytics_players', named.error.message);
  render(normalizeDashboard(data), sb, false, players);
  refreshTimer = window.setTimeout(() => void load(sb), 60_000);
}

// ---------------------------------------------------------------- render

function tile(label: string, value: string, note?: string, cls = '') {
  return h('div', { class: `tile ${cls}` }, h('div', { class: 'tile-label' }, label), h('div', { class: 'tile-value' }, value), note ? h('div', { class: 'tile-note' }, note) : null);
}

function trend(p: number | null) {
  if (p === null) return undefined;
  return `${p > 0 ? '▲' : p < 0 ? '▼' : '•'} ${Math.abs(p)}% vs prior week`;
}

function section(title: string, ...children: (Node | null)[]) {
  return h('section', { class: 'card' }, h('h2', {}, title), ...children);
}

function table(head: string[], rows: (string | Node)[][], cls = '') {
  return h(
    'div',
    { class: 'table-wrap' },
    h(
      'table',
      { class: cls },
      h('thead', {}, h('tr', {}, ...head.map((x) => h('th', {}, x)))),
      h('tbody', {}, ...rows.map((r) => h('tr', {}, ...r.map((c) => h('td', {}, c))))),
    ),
  );
}

const MODE_LABEL: Record<string, string> = { solo: 'Solo', daily: 'Daily', party: 'Rocket Party' };
const PILOTS_SHOWN = 25;

/** Who typed a name on the entrance screen, playing-now first. */
function pilotsSection(players: PlayerRow[] | null): HTMLElement {
  if (players === null) {
    return section(
      'Pilots',
      h('p', { class: 'empty' }, 'Player names aren’t being collected yet. Run supabase/migrations/006_player_names.sql in the Supabase SQL editor, then reload.'),
    );
  }
  const live = players.filter((p) => p.active);
  const nameCell = (p: PlayerRow) =>
    h(
      'span',
      { class: 'pilot-name' },
      p.active ? h('i', { class: 'live-dot', 'aria-hidden': 'true' }) : null,
      h('b', {}, p.name),
      p.other_names.length ? h('small', {}, ` also ${p.other_names.join(', ')}`) : null,
    );
  const status = (p: PlayerRow) =>
    p.active ? `Playing now${p.mode_now ? ` · ${MODE_LABEL[p.mode_now] ?? p.mode_now}` : ''}` : agoLabel(p.last_seen);
  const rows = (list: PlayerRow[]) =>
    list.map((p) => [
      nameCell(p),
      status(p),
      p.first_seen ? agoLabel(p.first_seen) : '–',
      p.rounds_started ? `${compact(p.rounds_finished)} / ${compact(p.rounds_started)}` : '–',
      p.party_games ? compact(p.party_games) : '–',
      compact(p.visits),
    ]);
  const head = ['Name', 'Last seen', 'First seen', 'Rounds finished', 'Party games', 'Visits'];
  const rest = players.slice(PILOTS_SHOWN);
  return section(
    'Pilots',
    live.length
      ? h('p', { class: 'pilots-now' }, `${live.length} playing now: `, ...live.flatMap((p, i) => [i ? ', ' : '', h('b', {}, p.name)]))
      : h('p', { class: 'pilots-now empty' }, 'Nobody with a name is playing right now.'),
    players.length
      ? table(head, rows(players.slice(0, PILOTS_SHOWN)), 'pilots')
      : h('p', { class: 'empty' }, 'No names in this range yet. Names are kept from the day 006_player_names.sql was run.'),
    rest.length
      ? h('details', { class: 'table-view' }, h('summary', {}, `Show ${rest.length} more`), table(head, rows(rest), 'pilots'))
      : null,
    h('p', { class: 'tile-note' }, `${compact(players.length)} named ${players.length === 1 ? 'player' : 'players'} in this range. Visitors with tracking turned off aren’t listed.`),
  );
}

function render(d: Dashboard, sb: Client | null, sample: boolean, players: PlayerRow[] | null) {
  const width = Math.round(Math.min(640, Math.max(300, root.clientWidth - 30)));
  const labels = d.daily.map((r) => dayLabel(r.day));
  const funnel = roundFunnel(d.modes);
  const t = d.totals;
  const invalidRate = d.answers ? percent(d.answers.invalid_range, d.answers.stored_range) : null;

  const rangeButtons = h(
    'div',
    { class: 'ranges', role: 'group', 'aria-label': 'Time range' },
    ...RANGES.map((r) =>
      h(
        'button',
        {
          class: `chip${r.days === days ? ' on' : ''}`,
          'aria-pressed': r.days === days ? 'true' : 'false',
          onclick: () => {
            days = r.days;
            localStorage.setItem('zillion.admin.days', String(days));
            void load(sb);
            void review?.load(days);
          },
        },
        r.label,
      ),
    ),
    h('button', { class: 'chip', onclick: () => (void load(sb), void review?.load(days)) }, 'Refresh'),
    sb && !sample ? h('button', { class: 'chip', onclick: () => void sb.auth.signOut().then(() => loginScreen(sb)) }, 'Sign out') : null,
  );

  const tableView = h('details', { class: 'table-view' }, h('summary', {}, 'Show daily numbers as a table'),
    table(
      ['Day', 'Visitors', 'Sessions', 'Rounds started', 'Rounds finished', 'Party games', 'Errors'],
      [...d.daily].reverse().map((r) => [r.day, ...[r.visitors, r.sessions, r.rounds_started, r.rounds_completed, r.party_games, r.errors].map(String)]),
    ),
  );

  shell(
    sample ? h('div', { class: 'banner' }, 'Sample data: these numbers are made up, for previewing the layout.') : null,
    rangeButtons,
    h(
      'div',
      { class: 'tiles' },
      tile('Playing now', compact(d.now.active), `${d.now.in_party} in Rocket Party · last 5 min`, 'live'),
      tile('Visitors today', compact(t.visitors_today)),
      tile('Visitors, 7 days', compact(t.visitors_7d), trend(weekOverWeek(d.daily, 'visitors'))),
      tile(`Visitors, ${days === 1 ? 'today' : `${days} days`}`, compact(t.visitors_range), `${compact(t.new_visitors_range)} new · ${compact(t.sessions_range)} sessions`),
      tile('Rounds finished', compact(funnel.completed), `of ${compact(funnel.started)} started · ${percentLabel(funnel.rate)}`),
      tile('Errors', compact(t.errors), t.errors ? 'see Diagnostics below' : 'all clear', t.errors ? 'warn' : ''),
    ),
    pilotsSection(players),
    section(
      'Visitors per day',
      columnChart(labels, [{ name: 'Visitors', color: 'var(--series-1)', values: d.daily.map((r) => r.visitors) }], { width }),
    ),
    section(
      'Rounds per day',
      h('div', { class: 'legend' },
        h('span', {}, h('i', { class: 'swatch', style: 'background:var(--series-1)' }), 'Started'),
        h('span', {}, h('i', { class: 'swatch', style: 'background:var(--series-2)' }), 'Finished')),
      columnChart(labels, [
        { name: 'Started', color: 'var(--series-1)', values: d.daily.map((r) => r.rounds_started) },
        { name: 'Finished', color: 'var(--series-2)', values: d.daily.map((r) => r.rounds_completed) },
      ], { width }),
      tableView,
    ),
    h(
      'div',
      { class: 'grid2' },
      section(
        'Game modes',
        table(
          ['Mode', 'Started', 'Finished', 'Quit early', 'Finish rate', 'Avg score', 'Avg valid'],
          d.modes.length
            ? d.modes.map((m) => [
                m.mode,
                compact(m.started),
                compact(m.completed),
                `${compact(m.quit)}${m.avg_answered_before_quit !== null ? ` (after ${m.avg_answered_before_quit})` : ''}`,
                percentLabel(percent(m.completed, m.started)),
                compact(m.avg_score),
                m.avg_valid === null ? '–' : `${m.avg_valid} / 7`,
              ])
            : [['No rounds yet', '', '', '', '', '', '']],
        ),
        h('h3', {}, 'Rocket Party'),
        h(
          'div',
          { class: 'mini-tiles' },
          tile('Rooms made', compact(d.party.rooms_created)),
          tile('Joins', compact(d.party.joins)),
          tile('Games', `${compact(d.party.games_finished)} / ${compact(d.party.games_started)}`, 'finished / started'),
          tile('Avg players', d.party.avg_players === null ? '–' : String(d.party.avg_players)),
        ),
      ),
      section(
        'Answers and speed',
        h(
          'div',
          { class: 'mini-tiles' },
          d.answers
            ? tile('Answers stored', compact(d.answers.stored_range), `${compact(d.answers.stored_all)} all time`)
            : tile('Answers stored', '–', 'answers table not set up (001_answers.sql)'),
          tile('Not accepted', percentLabel(invalidRate), 'typed answers that matched nothing'),
          h('a', { class: 'tile tile-link', href: '#review' }, h('div', { class: 'tile-label' }, 'Review them'), h('div', { class: 'tile-note' }, 'Answers that didn’t count ↓')),
          tile('Load time, typical', msLabel(d.perf.load_ms_p50), 'median page load'),
          tile('Load time, slow', msLabel(d.perf.load_ms_p90), '1 in 10 visits is slower'),
        ),
      ),
    ),
    reviewPanel(sb, sample),
    h(
      'div',
      { class: 'grid3' },
      section('Devices', barList(d.breakdown.device ?? [], 'var(--series-1)')),
      section('Browsers', barList(d.breakdown.browser ?? [], 'var(--series-1)')),
      section('Systems', barList(d.breakdown.os ?? [], 'var(--series-1)')),
      section('Came from', barList(d.breakdown.ref ?? [], 'var(--series-1)')),
      section('Languages', barList(d.breakdown.lang ?? [], 'var(--series-1)')),
    ),
    section(
      'Diagnostics',
      columnChart(labels, [{ name: 'Errors', color: 'var(--status-critical)', values: d.daily.map((r) => r.errors) }], { height: 120, width }),
      d.errors.length
        ? table(
            ['Type', 'Message', 'Where', 'Times', 'Visitors', 'Last seen'],
            d.errors.map((e) => [
              e.kind === 'backend_error' ? `backend · ${e.sub}` : e.sub || 'error',
              h('code', {}, e.msg || '(no message)'),
              e.src ?? '',
              String(e.n),
              String(e.visitors),
              agoLabel(e.last_seen),
            ]),
            'errors',
          )
        : h('p', { class: 'empty' }, 'No errors in this range.'),
    ),
    h(
      'p',
      { class: 'foot' },
      `Updated ${new Date(d.generated_at).toLocaleTimeString()} · days in ${d.tz} · ${compact(t.all_time_visitors)} visitors all time. `,
      'Visitors are counted by a random id on each device. The only name stored is the one a player types on the entrance screen; no emails or IP addresses are stored. Visitors with Do Not Track or Global Privacy Control on are not counted.',
    ),
  );
}

// ---------------------------------------------------------------- start

if (demo) {
  void load(null);
} else {
  shell(h('p', { class: 'loading' }, 'Loading…'));
  loadClient()
    .then((sb) => {
      sb.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_OUT') loginScreen(sb);
      });
      return load(sb);
    })
    .catch((err) => shell(h('div', { class: 'card' }, h('h2', {}, 'Could not start'), h('p', {}, String(err)))));
}
