// Shape of analytics_dashboard's answer, and the numbers derived from it.
// Pure: no DOM, no network, so it is easy to test.

export interface DailyRow {
  day: string;
  visitors: number;
  sessions: number;
  rounds_started: number;
  rounds_completed: number;
  party_games: number;
  errors: number;
}

export interface ModeRow {
  mode: string;
  started: number;
  completed: number;
  quit: number;
  avg_score: number | null;
  avg_valid: number | null;
  avg_answered_before_quit: number | null;
}

export interface CountItem {
  label: string;
  n: number;
}

export interface ErrorRow {
  kind: string;
  sub: string;
  msg: string;
  src: string | null;
  n: number;
  visitors: number;
  last_seen: string;
}

export interface Dashboard {
  generated_at: string;
  tz: string;
  days: number;
  now: { active: number; in_party: number };
  totals: {
    visitors_today: number;
    visitors_7d: number;
    visitors_range: number;
    sessions_range: number;
    new_visitors_range: number;
    rounds_started: number;
    rounds_completed: number;
    errors: number;
    all_time_visitors: number;
  };
  daily: DailyRow[];
  modes: ModeRow[];
  breakdown: Partial<Record<'device' | 'browser' | 'os' | 'lang' | 'ref', CountItem[]>>;
  party: {
    rooms_created: number;
    joins: number;
    games_started: number;
    games_finished: number;
    avg_players: number | null;
  };
  perf: { load_ms_p50: number | null; load_ms_p90: number | null };
  errors: ErrorRow[];
  /** null when the answers table (001_answers.sql) isn't installed. */
  answers: { stored_range: number; invalid_range: number; stored_all: number } | null;
}

/** a / b as a whole percentage, or null when b is 0. */
export function percent(a: number, b: number): number | null {
  return b > 0 ? Math.round((a / b) * 100) : null;
}

export function percentLabel(p: number | null): string {
  return p === null ? '–' : `${p}%`;
}

export function compact(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '–';
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (Math.abs(n) >= 10_000) return `${Math.round(n / 1000)}k`;
  return n.toLocaleString('en-US');
}

export function msLabel(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '–';
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`;
}

/** 'Dec 8' from '2026-12-08' without time zone surprises. */
export function dayLabel(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return y && m && d ? `${months[m - 1]} ${d}` : day;
}

/** '3 min ago', '5 h ago', '2 d ago'. */
export function agoLabel(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

/** Totals over the whole round funnel, all modes together. */
export function roundFunnel(modes: ModeRow[]) {
  const started = modes.reduce((s, m) => s + m.started, 0);
  const completed = modes.reduce((s, m) => s + m.completed, 0);
  return { started, completed, rate: percent(completed, started) };
}

/** Change between the last 7 days and the 7 before, for a daily field. */
export function weekOverWeek(daily: DailyRow[], field: keyof Omit<DailyRow, 'day'>): number | null {
  if (daily.length < 14) return null;
  const sum = (rows: DailyRow[]) => rows.reduce((s, r) => s + Number(r[field] ?? 0), 0);
  const last = sum(daily.slice(-7));
  const prev = sum(daily.slice(-14, -7));
  return prev > 0 ? Math.round(((last - prev) / prev) * 100) : null;
}

/** Fill gaps so missing fields read as zero rather than breaking charts. */
export function normalizeDashboard(raw: unknown): Dashboard {
  const d = (raw ?? {}) as Partial<Dashboard>;
  const num = (v: unknown) => (typeof v === 'number' ? v : Number(v ?? 0) || 0);
  const t = (d.totals ?? {}) as Partial<Dashboard['totals']>;
  return {
    generated_at: d.generated_at ?? new Date().toISOString(),
    tz: d.tz ?? 'UTC',
    days: num(d.days) || 30,
    now: { active: num(d.now?.active), in_party: num(d.now?.in_party) },
    totals: {
      visitors_today: num(t.visitors_today),
      visitors_7d: num(t.visitors_7d),
      visitors_range: num(t.visitors_range),
      sessions_range: num(t.sessions_range),
      new_visitors_range: num(t.new_visitors_range),
      rounds_started: num(t.rounds_started),
      rounds_completed: num(t.rounds_completed),
      errors: num(t.errors),
      all_time_visitors: num(t.all_time_visitors),
    },
    daily: (d.daily ?? []).map((r) => ({
      day: String(r.day).slice(0, 10),
      visitors: num(r.visitors),
      sessions: num(r.sessions),
      rounds_started: num(r.rounds_started),
      rounds_completed: num(r.rounds_completed),
      party_games: num(r.party_games),
      errors: num(r.errors),
    })),
    modes: (d.modes ?? []).map((m) => ({
      mode: String(m.mode),
      started: num(m.started),
      completed: num(m.completed),
      quit: num(m.quit),
      avg_score: m.avg_score === null || m.avg_score === undefined ? null : num(m.avg_score),
      avg_valid: m.avg_valid === null || m.avg_valid === undefined ? null : num(m.avg_valid),
      avg_answered_before_quit:
        m.avg_answered_before_quit === null || m.avg_answered_before_quit === undefined
          ? null
          : num(m.avg_answered_before_quit),
    })),
    breakdown: d.breakdown ?? {},
    party: {
      rooms_created: num(d.party?.rooms_created),
      joins: num(d.party?.joins),
      games_started: num(d.party?.games_started),
      games_finished: num(d.party?.games_finished),
      avg_players: d.party?.avg_players === null || d.party?.avg_players === undefined ? null : num(d.party.avg_players),
    },
    perf: {
      load_ms_p50: d.perf?.load_ms_p50 == null ? null : num(d.perf.load_ms_p50),
      load_ms_p90: d.perf?.load_ms_p90 == null ? null : num(d.perf.load_ms_p90),
    },
    errors: (d.errors ?? []).map((e) => ({ ...e, n: num(e.n), visitors: num(e.visitors) })),
    answers: d.answers
      ? {
          stored_range: num(d.answers.stored_range),
          invalid_range: num(d.answers.invalid_range),
          stored_all: num(d.answers.stored_all),
        }
      : null,
  };
}

// ---------------------------------------------------------------- pilots

/** One named visitor, from analytics_players (006_player_names.sql). */
export interface PlayerRow {
  name: string;
  other_names: string[];
  first_seen: string;
  last_seen: string;
  active: boolean;
  mode_now: string | null;
  rounds_started: number;
  rounds_finished: number;
  party_games: number;
  visits: number;
}

/** Clean up analytics_players' answer: playing-now first, then most recent. */
export function normalizePlayers(raw: unknown): PlayerRow[] {
  if (!Array.isArray(raw)) return [];
  const num = (v: unknown) => Number(v ?? 0) || 0;
  return raw
    .filter((r): r is Record<string, unknown> => !!r && typeof r === 'object' && typeof r.name === 'string' && r.name !== '')
    .map((r) => ({
      name: String(r.name),
      other_names: Array.isArray(r.other_names) ? r.other_names.map(String).filter((n) => n && n !== r.name) : [],
      first_seen: String(r.first_seen ?? ''),
      last_seen: String(r.last_seen ?? r.first_seen ?? ''),
      active: r.active === true,
      mode_now: typeof r.mode_now === 'string' && r.mode_now ? r.mode_now : null,
      rounds_started: num(r.rounds_started),
      rounds_finished: num(r.rounds_finished),
      party_games: num(r.party_games),
      visits: Math.max(1, num(r.visits)),
    }))
    .sort((a, b) => Number(b.active) - Number(a.active) || (Date.parse(b.last_seen) || 0) - (Date.parse(a.last_seen) || 0));
}
