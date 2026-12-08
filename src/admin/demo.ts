// Made-up numbers for previewing the dashboard layout (admin.html?demo).
// The page shows a "Sample data" banner whenever these are used.

import type { Dashboard } from './summary';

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
