// Daily Zillion scores, Unlimited flights and the leaderboards. Talks to the
// functions in supabase/migrations/003_daily.sql and 007_unlimited_scores.sql
// over plain HTTP, like supabaseRarity.ts.

import type { PlayerId } from '../core/model';
import { dailyRound } from '../core/daily';

export interface DailyAnswerSummary {
  prompt: string;
  answer: string;
  /** Planet id it landed on, or '' for no launch. */
  planet: string;
  points: number;
}

export interface DailyResult {
  key: string;
  name: string;
  score: number;
  plutos: number;
  answers: DailyAnswerSummary[];
  /** Where this score placed, once the board answered (this device only). */
  rank?: { rank: number; players: number };
  /** The day's reset number when this was saved (see DAILY_RESETS). */
  round?: number;
}

export interface BoardRow {
  rank: number;
  name: string;
  score: number;
  plutos: number;
  days?: number;
  me: boolean;
}

export interface SubmitOutcome {
  rank: number;
  players: number;
  accepted: boolean;
}

/** One finished Unlimited flight, banked toward the all-time board. */
export interface UnlimitedResult {
  /** Made once per flight, so a retried send never counts twice. */
  flightId: string;
  name: string;
  score: number;
  plutos: number;
}

export interface UnlimitedOutcome {
  /** False for a repeat send, or a flight banked too soon after the last one. */
  accepted: boolean;
  /** The player's all-time score after this flight. */
  total: number;
}

export interface LeaderboardService {
  submit(playerId: PlayerId, result: DailyResult): Promise<SubmitOutcome>;
  submitUnlimited(playerId: PlayerId, result: UnlimitedResult): Promise<UnlimitedOutcome>;
  played(playerId: PlayerId, key: string): Promise<Omit<DailyResult, 'key' | 'name'> | null>;
  today(key: string, playerId: PlayerId, limit?: number): Promise<BoardRow[]>;
  allTime(playerId: PlayerId, limit?: number): Promise<BoardRow[]>;
}

export interface LeaderboardConfig {
  url: string;
  key: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

export function createSupabaseLeaderboard(config: LeaderboardConfig): LeaderboardService {
  const { url, key, timeoutMs = 5000 } = config;
  const fetchFn = config.fetchFn ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  async function rpc<T>(fn: string, body: Record<string, unknown>): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchFn(`${url}/rest/v1/rpc/${fn}`, {
        method: 'POST',
        headers: { apikey: key, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`${fn} failed: ${res.status}`);
      const text = await res.text();
      return (text ? JSON.parse(text) : null) as T;
    } finally {
      clearTimeout(timer);
    }
  }

  const rows = (data: unknown): BoardRow[] =>
    Array.isArray(data)
      ? data.map((r) => ({
          rank: Number(r.rank) || 0,
          name: String(r.name ?? ''),
          score: Number(r.score) || 0,
          plutos: Number(r.plutos) || 0,
          ...(r.days !== undefined ? { days: Number(r.days) || 0 } : {}),
          me: r.me === true,
        }))
      : [];

  return {
    async submit(playerId, r) {
      const out = await rpc<SubmitOutcome>('submit_daily_score', {
        p_player_id: playerId,
        p_play_date: r.key,
        p_name: r.name,
        p_score: r.score,
        p_plutos: r.plutos,
        p_answers: r.answers,
      });
      return { rank: Number(out?.rank) || 0, players: Number(out?.players) || 0, accepted: out?.accepted === true };
    },
    async submitUnlimited(playerId, r) {
      const out = await rpc<UnlimitedOutcome>('submit_unlimited_score', {
        p_player_id: playerId,
        p_flight_id: r.flightId,
        p_name: r.name,
        p_score: r.score,
        p_plutos: r.plutos,
      });
      return { accepted: out?.accepted === true, total: Number(out?.total) || 0 };
    },
    async played(playerId, k) {
      const out = await rpc<{ score: number; plutos: number; answers: DailyAnswerSummary[] } | null>('daily_played', {
        p_player_id: playerId,
        p_play_date: k,
      });
      return out ? { score: Number(out.score) || 0, plutos: Number(out.plutos) || 0, answers: Array.isArray(out.answers) ? out.answers : [] } : null;
    },
    async today(k, playerId, limit = 20) {
      return rows(await rpc('daily_leaderboard', { p_play_date: k, p_player_id: playerId, p_limit: limit }));
    },
    async allTime(playerId, limit = 20) {
      return rows(await rpc('daily_leaderboard_all_time', { p_player_id: playerId, p_limit: limit }));
    },
  };
}

// ---------- This device's record of today's play ----------

const RECORD_KEY = 'zillion.daily';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** The result this device saved for a day, if it played. Only the latest day is kept. */
export function savedDaily(key: string, store: Store | null = safeLocal()): DailyResult | null {
  try {
    const r = JSON.parse(store?.getItem(RECORD_KEY) ?? 'null') as DailyResult | null;
    // A play from before the day was reset doesn't count.
    return r && r.key === key && (r.round ?? 0) >= dailyRound(key) ? r : null;
  } catch {
    return null;
  }
}

export function saveDaily(result: DailyResult, store: Store | null = safeLocal()): void {
  try {
    store?.setItem(RECORD_KEY, JSON.stringify({ ...result, round: dailyRound(result.key) }));
  } catch {
    /* storage full or blocked: the server still refuses a second score */
  }
}

function safeLocal(): Store | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}
