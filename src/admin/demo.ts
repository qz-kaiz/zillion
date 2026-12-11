// Made-up numbers for previewing the dashboard layout (admin.html?demo).
// The page shows a "Sample data" banner whenever these are used.

import type { Question } from '../core/model';
import type { Decision, ReviewBackend, Unmatched } from './review';
import type { Dashboard, PlayerRow } from './summary';

export function sampleDashboard(days = 30, seed = 7): Dashboard {
  let x = seed;
  const rand = () => ((x = (x * 16807) % 2147483647) / 2147483647);
  const today = new Date();
  const daily = Array.from({ length: days }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (days - 1 - i));
    const visitors = Math.round(20 + i * 1.5 + rand() * 25);
    const started = Math.round(visitors * (1.2 + rand() * 0.6));
    return {
      day: d.toISOString().slice(0, 10),
      visitors,
      sessions: Math.round(visitors * 1.3),
      rounds_started: started,
      rounds_completed: Math.round(started * (0.62 + rand() * 0.15)),
      party_games: Math.round(rand() * 6),
      errors: rand() > 0.75 ? Math.round(rand() * 5) : 0,
    };
  });
  const sum = (k: keyof (typeof daily)[number]) => daily.reduce((s, r) => s + Number(r[k]), 0);
  const started = sum('rounds_started');
  const completed = sum('rounds_completed');
  return {
    generated_at: new Date().toISOString(),
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    days,
    now: { active: 6, in_party: 3 },
    totals: {
      visitors_today: daily.at(-1)!.visitors,
      visitors_7d: Math.round(sum('visitors') / days * 5.2),
      visitors_range: Math.round(sum('visitors') * 0.55),
      sessions_range: sum('sessions'),
      new_visitors_range: Math.round(sum('visitors') * 0.3),
      rounds_started: started,
      rounds_completed: completed,
      errors: sum('errors'),
      all_time_visitors: Math.round(sum('visitors') * 0.7),
    },
    daily,
    modes: [
      { mode: 'solo', started, completed, quit: Math.round((started - completed) * 0.6), avg_score: 1840.5, avg_valid: 5.4, avg_answered_before_quit: 2.6 },
    ],
    breakdown: {
      device: [{ label: 'mobile', n: 412 }, { label: 'desktop', n: 188 }, { label: 'tablet', n: 41 }],
      browser: [{ label: 'Safari', n: 290 }, { label: 'Chrome', n: 260 }, { label: 'Firefox', n: 44 }, { label: 'Samsung Internet', n: 30 }, { label: 'Edge', n: 17 }],
      os: [{ label: 'iOS', n: 300 }, { label: 'Android', n: 150 }, { label: 'Windows', n: 101 }, { label: 'macOS', n: 80 }, { label: 'Linux', n: 10 }],
      ref: [{ label: 'direct', n: 380 }, { label: 'reddit.com', n: 120 }, { label: 'instagram.com', n: 74 }, { label: 'discord.com', n: 40 }],
      lang: [{ label: 'en', n: 560 }, { label: 'es', n: 40 }, { label: 'fr', n: 21 }],
    },
    party: { rooms_created: 58, joins: 190, games_started: sum('party_games'), games_finished: Math.round(sum('party_games') * 0.8), avg_players: 4.3 },
    perf: { load_ms_p50: 840, load_ms_p90: 2310 },
    errors: [
      { kind: 'backend_error', sub: 'rarity', msg: 'get_stats failed: 503', src: null, n: 9, visitors: 6, last_seen: new Date(Date.now() - 3600e3 * 5).toISOString() },
      { kind: 'error', sub: 'js', msg: "TypeError: Cannot read properties of null (reading 'focus')", src: 'index-B2x9.js:1', n: 4, visitors: 3, last_seen: new Date(Date.now() - 3600e3 * 26).toISOString() },
      { kind: 'error', sub: 'load', msg: 'audio failed to load', src: 'victory.mp3', n: 2, visitors: 2, last_seen: new Date(Date.now() - 3600e3 * 50).toISOString() },
    ],
    answers: { stored_range: Math.round(completed * 7.3), invalid_range: Math.round(completed * 1.1), stored_all: Math.round(completed * 9) },
  };
}

// ---------------------------------------------------------------- pilots

/** Made-up named players for the Pilots list. */
export function samplePlayers(): PlayerRow[] {
  const ago = (min: number) => new Date(Date.now() - min * 60e3).toISOString();
  const row = (name: string, seenMin: number, firstMin: number, extra: Partial<PlayerRow> = {}): PlayerRow => ({
    name,
    other_names: [],
    first_seen: ago(firstMin),
    last_seen: ago(seenMin),
    active: seenMin < 5,
    mode_now: null,
    rounds_started: 0,
    rounds_finished: 0,
    party_games: 0,
    visits: 1,
    ...extra,
  });
  return [
    row('Kaiz', 0, 40, { mode_now: 'party', rounds_started: 3, rounds_finished: 3, party_games: 2 }),
    row('Leilani', 1, 25, { mode_now: 'party', rounds_started: 1, rounds_finished: 1, party_games: 2 }),
    row('Mako', 2, 12, { mode_now: 'solo', rounds_started: 4, rounds_finished: 2 }),
    row('Noe', 3, 9, { mode_now: 'daily', rounds_started: 1 }),
    row('JT', 45, 60 * 26, { other_names: ['Jayden'], rounds_started: 9, rounds_finished: 7, visits: 3 }),
    row('pualani', 60 * 5, 60 * 5 + 20, { rounds_started: 2, rounds_finished: 2 }),
    row('Big Kahuna', 60 * 30, 60 * 30 + 15, { party_games: 1 }),
  ];
}

// ---------------------------------------------------------------- review panel

/** Made-up unmatched answers on real prompts, with an in-memory backend. */
export function sampleReviewBackend(loadQuestions: () => Promise<readonly Question[]>): ReviewBackend {
  let rows: Unmatched[] | null = null;
  const decisions: Decision[] = [];
  const ago = (h: number) => new Date(Date.now() - h * 3600e3).toISOString();
  const typos = (s: string) => (s.length > 5 ? s.slice(0, 2) + s.slice(3) : s + s.slice(-1));
  async function seed() {
    if (rows) return rows;
    const qs = (await loadQuestions()).filter((q) => !q.tags.includes('genre:nsfw')).slice(0, 6);
    const extra = [['pineapple chunks', 14], ['bbq chicken', 9], ['anchovies'], ['lol', 2], ['idk', 3], ['corn', 4]] as const;
    rows = qs.flatMap((q, i) => {
      const a = q.validAnswers[(i * 3) % q.validAnswers.length]!;
      return [
        { question_id: q.id, typed: typos(a.canonical.toLowerCase()), sample: typos(a.canonical), times: 12 - i, players: 9 - i, last_seen: ago(i + 1) },
        { question_id: q.id, typed: extra[i]![0], sample: extra[i]![0], times: (extra[i]![1] ?? 1) + 1, players: extra[i]![1] ?? 1, last_seen: ago(5 * i + 2) },
      ];
    });
    return rows;
  }
  const without = (u: Unmatched) => !decisions.some((d) => d.question_id === u.question_id && d.typed === u.typed);
  return {
    unmatched: async () => (await seed()).filter(without),
    decisions: async () => [...decisions],
    async decide(d) {
      const u = (await seed()).find((r) => r.question_id === d.question_id && r.typed === d.typed);
      const rec: Decision = {
        question_id: d.question_id,
        typed: d.typed,
        decision: d.decision,
        answer_id: d.decision === 'dismissed' ? null : d.answer_id ?? null,
        label: d.decision === 'valid' ? d.label ?? null : null,
        planet: d.decision === 'valid' ? d.planet ?? null : null,
        backfilled: d.decision === 'dismissed' ? 0 : u?.players ?? 0,
        decided_at: new Date().toISOString(),
        synced_at: null,
      };
      decisions.unshift(rec);
      return rec;
    },
    async undo(q, typed) {
      const i = decisions.findIndex((d) => d.question_id === q && d.typed === typed);
      if (i >= 0) decisions.splice(i, 1);
    },
    async markSynced() {
      let n = 0;
      for (const d of decisions) if (d.decision !== 'dismissed' && !d.synced_at) ((d.synced_at = new Date().toISOString()), n++);
      return n;
    },
  };
}
