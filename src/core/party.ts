// Rocket Party rules. Pure: every function takes a state (and the time) and
// returns a new state plus the events that happened, so the referee can run
// it anywhere (the leader's phone today, a server later) and tests need no
// network or timers.

import type { PlayerId, QuestionId } from './model';
import { cleanGenreList, DEFAULT_PARTY_GENRES, isAdultGenre, type GenreId } from './genre';
import { seededRandom, shuffled } from './random';

/**
 * hearts: run out of hearts and you're out; great answers earn hearts back.
 * points: a fixed number of rounds, no hearts, highest score wins.
 */
export type PartyMode = 'hearts' | 'points';

export interface PartySettings {
  mode: PartyMode;
  /** Genres prompts are drawn from (Rocket Party only). Never empty. */
  genres: GenreId[];
  /** The host opted in to 18+ prompts. Off by default; adult genres need it. */
  adult: boolean;
  /** Points mode: how many rounds (everyone answers once per round). */
  rounds: number;
  maxPlayers: number;
  startingHearts: number;
  pointsPerHeart: number;
  maxHearts: number;
  turnSeconds: number;
  shrinkPerLap: number;
  minSeconds: number;
}

export const DEFAULT_SETTINGS: PartySettings = {
  mode: 'hearts',
  genres: DEFAULT_PARTY_GENRES,
  adult: false,
  rounds: 10,
  maxPlayers: 8,
  startingHearts: 3,
  pointsPerHeart: 300,
  maxHearts: 5,
  turnSeconds: 15,
  shrinkPerLap: 1,
  minSeconds: 6,
};

export type NumericSetting = Exclude<keyof PartySettings, 'mode' | 'genres' | 'adult'>;

export const SETTING_LIMITS: Record<NumericSetting, { min: number; max: number; step: number }> = {
  rounds: { min: 5, max: 20, step: 1 },
  maxPlayers: { min: 2, max: 12, step: 1 },
  startingHearts: { min: 1, max: 5, step: 1 },
  pointsPerHeart: { min: 100, max: 1000, step: 50 },
  maxHearts: { min: 1, max: 9, step: 1 },
  turnSeconds: { min: 10, max: 30, step: 1 },
  shrinkPerLap: { min: 0, max: 2, step: 0.5 },
  minSeconds: { min: 3, max: 10, step: 1 },
};

export function clampSettings(s: Partial<PartySettings>, base = DEFAULT_SETTINGS): PartySettings {
  const out = { ...base };
  if (s.mode === 'hearts' || s.mode === 'points') out.mode = s.mode;
  if (typeof s.adult === 'boolean') out.adult = s.adult;
  if (Array.isArray(s.genres)) {
    const genres = cleanGenreList(s.genres);
    if (genres.length) out.genres = genres;
  }
  // Adult genres only with the opt-in; never leave the list empty.
  if (!out.adult) {
    const safe = out.genres.filter((g) => !isAdultGenre(g));
    out.genres = safe.length ? safe : DEFAULT_PARTY_GENRES;
  }
  for (const key of Object.keys(SETTING_LIMITS) as NumericSetting[]) {
    const v = s[key];
    if (typeof v !== 'number' || Number.isNaN(v)) continue;
    const { min, max, step } = SETTING_LIMITS[key];
    out[key] = Math.min(max, Math.max(min, Math.round(v / step) * step));
  }
  out.maxHearts = Math.max(out.maxHearts, out.startingHearts);
  out.minSeconds = Math.min(out.minSeconds, out.turnSeconds);
  return out;
}

export interface PartyPlayer {
  id: PlayerId;
  name: string;
  /** Index into the rocket color palette. */
  color: number;
  hearts: number;
  score: number;
  /** Bonus hearts already granted from score. */
  heartsFromScore: number;
  eliminated: boolean;
  spectator: boolean;
  /** Turn when eliminated (for final placing). */
  outAt: number | null;
  rarest: { raw: string; canonical: string; points: number } | null;
  /** Every good answer this game, in order (for planets on the results screen). */
  answers: { canonical: string; points: number }[];
}

export interface SaidAnswer {
  answerId: string;
  canonical: string;
  by: PlayerId;
  points: number;
}

export type PartyPhase = 'lobby' | 'playing' | 'finished';

export interface PartyState {
  roomCode: string;
  hostId: PlayerId;
  phase: PartyPhase;
  settings: PartySettings;
  /** Everyone in the room in join order, players and spectators. */
  players: PartyPlayer[];
  /** Turn order (player ids) for this game. Eliminated players stay listed. */
  order: PlayerId[];
  /** Index into order of whose turn it is. */
  turn: number;
  /** Full laps completed on the current prompt. */
  lap: number;
  /** Hearts mode: turns each player has had on the current prompt (answers and misses). */
  promptTurns?: Record<PlayerId, number>;
  turnStartedAt: number;
  turnMs: number;
  promptId: QuestionId | null;
  promptAnswerCount: number;
  promptNumber: number;
  usedPrompts: QuestionId[];
  said: SaidAnswer[];
  /**
   * Someone ran out of time on this prompt. It carries on until another
   * player misses too, or every other player has had one more turn.
   */
  strike: { by: PlayerId; turnsLeft: number } | null;
  /** Points mode: the current round (1-based) and turns left in it. */
  round: number;
  roundTurnsLeft: number;
  turnsTaken: number;
  winnerId: PlayerId | null;
  /** Increases with every event, so clients can tell new events from old. */
  seq: number;
  events: PartyEvent[];
}

export type PartyEvent =
  | { seq: number; type: 'joined'; playerId: PlayerId }
  | { seq: number; type: 'left'; playerId: PlayerId }
  | { seq: number; type: 'started' }
  | { seq: number; type: 'prompt'; promptId: QuestionId; number: number }
  | { seq: number; type: 'answer'; playerId: PlayerId; canonical: string; points: number; typed?: string }
  | { seq: number; type: 'heart-lost'; playerId: PlayerId; hearts: number }
  /** Points mode: the timer ran out, no points this round. */
  | { seq: number; type: 'missed'; playerId: PlayerId }
  | { seq: number; type: 'heart-gained'; playerId: PlayerId; hearts: number }
  | { seq: number; type: 'eliminated'; playerId: PlayerId }
  | { seq: number; type: 'finished'; winnerId: PlayerId | null };

type EventBody = PartyEvent extends infer E ? (E extends PartyEvent ? Omit<E, 'seq'> : never) : never;

export interface PromptSource {
  /** Pick the next prompt from the room's genres, avoiding ones already used. */
  next(used: readonly QuestionId[], genres?: readonly GenreId[]): { id: QuestionId; answerCount: number };
}

export class PartyError extends Error {}

/** Only the most recent events are kept on the state that is broadcast. */
const EVENT_LOG = 12;

function emit(state: PartyState, ...events: EventBody[]): PartyState {
  let seq = state.seq;
  const stamped = events.map((e) => ({ ...e, seq: ++seq }) as PartyEvent);
  return { ...state, seq, events: [...state.events, ...stamped].slice(-EVENT_LOG) };
}

function updatePlayer(state: PartyState, id: PlayerId, fn: (p: PartyPlayer) => PartyPlayer): PartyState {
  return { ...state, players: state.players.map((p) => (p.id === id ? fn(p) : p)) };
}

export const activePlayers = (s: PartyState) =>
  s.players.filter((p) => !p.spectator && !p.eliminated);
export const seatedPlayers = (s: PartyState) => s.players.filter((p) => !p.spectator);
export const playerById = (s: PartyState, id: PlayerId) => s.players.find((p) => p.id === id);

export function currentPlayerId(s: PartyState): PlayerId | null {
  if (s.phase !== 'playing') return null;
  return s.order[s.turn] ?? null;
}

function nextColor(players: PartyPlayer[]): number {
  const taken = new Set(players.map((p) => p.color));
  for (let c = 0; c < 12; c++) if (!taken.has(c)) return c;
  return players.length % 12;
}

function newPlayer(id: PlayerId, name: string, color: number, spectator: boolean, hearts: number): PartyPlayer {
  return {
    id,
    name,
    color,
    hearts,
    score: 0,
    heartsFromScore: 0,
    eliminated: false,
    spectator,
    outAt: null,
    rarest: null,
    answers: [],
  };
}

export function cleanName(name: string): string {
  const n = name.replace(/\s+/g, ' ').trim().slice(0, 14);
  return n || 'Pilot';
}

// ---------- Lobby ----------

export function createParty(
  roomCode: string,
  host: { id: PlayerId; name: string },
  settings: Partial<PartySettings> = {},
): PartyState {
  const s = clampSettings(settings);
  return {
    roomCode,
    hostId: host.id,
    phase: 'lobby',
    settings: s,
    players: [newPlayer(host.id, cleanName(host.name), 0, false, s.startingHearts)],
    order: [],
    turn: 0,
    lap: 0,
    turnStartedAt: 0,
    turnMs: s.turnSeconds * 1000,
    promptId: null,
    promptAnswerCount: 0,
    promptNumber: 0,
    usedPrompts: [],
    said: [],
    strike: null,
    round: 0,
    roundTurnsLeft: 0,
    turnsTaken: 0,
    winnerId: null,
    seq: 0,
    events: [],
  };
}

/** Add someone. Full rooms and games in progress take them as a spectator. */
export function joinParty(state: PartyState, who: { id: PlayerId; name: string }): PartyState {
  const existing = playerById(state, who.id);
  if (existing) {
    return updatePlayer(state, who.id, (p) => ({ ...p, name: cleanName(who.name) }));
  }
  const seated = seatedPlayers(state).length;
  const spectator = state.phase !== 'lobby' || seated >= state.settings.maxPlayers;
  const player = newPlayer(
    who.id,
    cleanName(who.name),
    nextColor(state.players),
    spectator,
    state.settings.startingHearts,
  );
  return emit({ ...state, players: [...state.players, player] }, { type: 'joined', playerId: who.id });
}

export function updateSettings(state: PartyState, changes: Partial<PartySettings>): PartyState {
  if (state.phase === 'playing') throw new PartyError('Settings are locked during a game');
  const settings = clampSettings(changes, state.settings);
  // Shrinking the room moves the latest joiners to spectating.
  let seated = 0;
  const players = state.players.map((p) => {
    if (p.spectator) return p;
    seated++;
    return seated > settings.maxPlayers ? { ...p, spectator: true } : p;
  });
  return { ...state, settings, players };
}

// ---------- Game ----------

export function startParty(state: PartyState, now: number, prompts: PromptSource, seed: number | string): PartyState {
  if (state.phase === 'playing') throw new PartyError('Game already running');
  // Fill open seats from spectators (for rematches), in join order.
  let seated = seatedPlayers(state).length;
  const players = state.players.map((p) => {
    if (p.spectator && seated < state.settings.maxPlayers) {
      seated++;
      return { ...p, spectator: false };
    }
    return p;
  });
  const seatedNow = players.filter((p) => !p.spectator);
  if (seatedNow.length < 2) throw new PartyError('Need at least 2 players');

  const reset = players.map((p) =>
    p.spectator
      ? p
      : {
          ...p,
          hearts: state.settings.startingHearts,
          score: 0,
          heartsFromScore: 0,
          eliminated: false,
          outAt: null,
          rarest: null,
          answers: [],
        },
  );
  const order = shuffled(
    seatedNow.map((p) => p.id),
    seededRandom(seed),
  );
  let s: PartyState = {
    ...state,
    phase: 'playing',
    players: reset,
    order,
    turn: 0,
    usedPrompts: [],
    promptNumber: 0,
    turnsTaken: 0,
    winnerId: null,
    round: 1,
    roundTurnsLeft: order.length,
  };
  s = emit(s, { type: 'started' });
  return newPrompt(s, now, prompts, 0);
}

/** Hearts mode: a prompt runs at most this many rounds (everyone's turn once), whatever the room size. */
export const HEARTS_PROMPT_ROUNDS = 3;

const turnsOnPrompt = (s: PartyState, id: PlayerId | undefined) => (id ? (s.promptTurns?.[id] ?? 0) : 0);
const countPromptTurn = (s: PartyState, id: PlayerId): PartyState => ({
  ...s,
  promptTurns: { ...s.promptTurns, [id]: turnsOnPrompt(s, id) + 1 },
});

function turnMsFor(settings: PartySettings, lap: number): number {
  // Points mode keeps the clock fixed so every turn is equally fair.
  if (settings.mode === 'points') return settings.turnSeconds * 1000;
  return Math.max(settings.minSeconds, settings.turnSeconds - lap * settings.shrinkPerLap) * 1000;
}

function newPrompt(state: PartyState, now: number, prompts: PromptSource, startTurn: number): PartyState {
  const { id, answerCount } = prompts.next(state.usedPrompts, state.settings.genres);
  const number = state.promptNumber + 1;
  const s: PartyState = {
    ...state,
    promptId: id,
    promptAnswerCount: answerCount,
    promptNumber: number,
    usedPrompts: [...state.usedPrompts, id],
    said: [],
    strike: null,
    promptTurns: {},
    lap: 0,
    turn: startTurn,
    turnStartedAt: now,
    turnMs: turnMsFor(state.settings, 0),
  };
  return emit(s, { type: 'prompt', promptId: id, number });
}

/** Index of the next player still flying after `from`, wrapping around. */
function nextActiveIndex(state: PartyState, from: number): { index: number; wrapped: boolean } {
  const n = state.order.length;
  for (let step = 1; step <= n; step++) {
    const i = (from + step) % n;
    const p = playerById(state, state.order[i]!);
    if (p && !p.eliminated && !p.spectator) return { index: i, wrapped: from + step >= n };
  }
  return { index: from, wrapped: false };
}

export function turnRemainingMs(state: PartyState, now: number): number {
  if (state.phase !== 'playing') return 0;
  return Math.max(0, state.turnMs - (now - state.turnStartedAt));
}

/** The judged answer the referee passes in (matching and points happen outside). */
export interface PartyJudgement {
  raw: string;
  answerId: string | null;
  canonical: string;
  points: number;
  /** What the player typed, set only when it was autocorrected to `canonical`. */
  typed?: string;
}

export type AnswerOutcome =
  | { kind: 'ok' }
  | { kind: 'invalid' }
  | { kind: 'repeat'; by: PlayerId }
  | { kind: 'not-your-turn' }
  | { kind: 'not-yet' }
  | { kind: 'too-late' };

export function submitPartyAnswer(
  state: PartyState,
  playerId: PlayerId,
  judged: PartyJudgement,
  now: number,
  prompts: PromptSource,
): { state: PartyState; outcome: AnswerOutcome } {
  if (currentPlayerId(state) !== playerId) return { state, outcome: { kind: 'not-your-turn' } };
  if (now < state.turnStartedAt) return { state, outcome: { kind: 'not-yet' } };
  if (turnRemainingMs(state, now) <= 0) return { state, outcome: { kind: 'too-late' } };
  if (!judged.answerId) return { state, outcome: { kind: 'invalid' } };
  const dupe = state.said.find((a) => a.answerId === judged.answerId);
  if (dupe) return { state, outcome: { kind: 'repeat', by: dupe.by } };

  let s: PartyState = {
    ...state,
    said: [
      ...state.said,
      { answerId: judged.answerId, canonical: judged.canonical, by: playerId, points: judged.points },
    ],
    turnsTaken: state.turnsTaken + 1,
  };
  s = updatePlayer(s, playerId, (p) => ({
    ...p,
    score: p.score + judged.points,
    answers: [...(p.answers ?? []), { canonical: judged.canonical, points: judged.points }],
    rarest:
      !p.rarest || judged.points > p.rarest.points
        ? { raw: judged.raw, canonical: judged.canonical, points: judged.points }
        : p.rarest,
  }));
  s = emit(s, {
    type: 'answer',
    playerId,
    canonical: judged.canonical,
    points: judged.points,
    ...(judged.typed ? { typed: judged.typed } : {}),
  });

  // Bonus hearts from score (hearts mode only).
  const p = playerById(s, playerId)!;
  const earned = Math.floor(p.score / s.settings.pointsPerHeart);
  if (s.settings.mode === 'hearts' && earned > p.heartsFromScore) {
    const gained = earned - p.heartsFromScore;
    const hearts = Math.min(s.settings.maxHearts, p.hearts + gained);
    s = updatePlayer(s, playerId, (q) => ({ ...q, heartsFromScore: earned, hearts }));
    if (hearts > p.hearts) s = emit(s, { type: 'heart-gained', playerId, hearts });
  }

  if (s.settings.mode === 'points') return { state: endPointsTurn(s, now, prompts, 'answer'), outcome: { kind: 'ok' } };
  s = countPromptTurn(s, playerId);

  // Prompt used up: everyone keeps their hearts, fresh prompt.
  const { index, wrapped } = nextActiveIndex(s, s.turn);
  if (s.said.length >= s.promptAnswerCount) {
    return { state: newPrompt(s, now, prompts, index), outcome: { kind: 'ok' } };
  }
  return { state: passTurn(s, now, prompts, index, wrapped), outcome: { kind: 'ok' } };
}

/**
 * Hand the turn to the next player on the same prompt, unless a strike's
 * circle has come back around or the prompt has run its rounds, which
 * brings a fresh prompt.
 */
function passTurn(
  s: PartyState,
  now: number,
  prompts: PromptSource,
  index: number,
  wrapped: boolean,
  countdown = true,
): PartyState {
  if (s.strike && countdown) {
    const others = activePlayers(s).filter((p) => p.id !== s.strike!.by).length;
    const turnsLeft = Math.min(s.strike.turnsLeft, others) - 1;
    if (turnsLeft <= 0) return newPrompt(s, now, prompts, index);
    s = { ...s, strike: { ...s.strike, turnsLeft } };
  }
  // The next player has already had every round on this prompt: fresh prompt, their turn.
  if (turnsOnPrompt(s, s.order[index]) >= HEARTS_PROMPT_ROUNDS) return newPrompt(s, now, prompts, index);
  const lap = wrapped ? s.lap + 1 : s.lap;
  return { ...s, turn: index, lap, turnStartedAt: now, turnMs: turnMsFor(s.settings, lap) };
}

/**
 * The active player's timer ran out: they lose a heart. The prompt carries on
 * with the next player until someone else misses or the circle comes back.
 */
export function timeoutTurn(state: PartyState, now: number, prompts: PromptSource): PartyState {
  const id = currentPlayerId(state);
  if (!id) return state;
  if (turnRemainingMs(state, now) > 0) return state;
  if (state.settings.mode === 'points') {
    const s = emit({ ...state, turnsTaken: state.turnsTaken + 1 }, { type: 'missed', playerId: id });
    return endPointsTurn(s, now, prompts, 'miss');
  }
  return loseHeart(state, id, now, prompts);
}

/**
 * Points mode: a turn is over. Each round everyone answers once on the
 * round's prompt; the next round brings a new prompt and the first turn
 * moves one seat along. After the last round the top score wins.
 */
function endPointsTurn(s: PartyState, now: number, prompts: PromptSource, how: 'answer' | 'miss'): PartyState {
  const active = activePlayers(s).length;
  const left = Math.min(s.roundTurnsLeft, active) - 1;
  if (active <= 1) return finish(s);
  // A breather between turns for the celebration and the hand-off.
  const gap = how === 'answer' ? POINTS_GAP.answer : POINTS_GAP.miss;
  if (left <= 0) {
    if (s.round >= s.settings.rounds) return finish(s);
    const round = s.round + 1;
    const start = firstActiveFrom(s, (round - 1) % s.order.length);
    return newPrompt({ ...s, round, roundTurnsLeft: active }, now + Math.max(gap, POINTS_GAP.round), prompts, start);
  }
  const { index } = nextActiveIndex(s, s.turn);
  s = { ...s, roundTurnsLeft: left };
  // Every answer on this prompt is taken: fresh prompt, same round.
  if (s.said.length >= s.promptAnswerCount) return newPrompt(s, now + gap, prompts, index);
  return { ...s, turn: index, turnStartedAt: now + gap, turnMs: turnMsFor(s.settings, 0) };
}

/** Points mode: pause (ms) before the next turn starts. */
export const POINTS_GAP = { answer: 2800, miss: 2000, round: 3600 };

function firstActiveFrom(s: PartyState, i: number): number {
  const p = playerById(s, s.order[i]!);
  return p && !p.eliminated && !p.spectator ? i : nextActiveIndex(s, i).index;
}

function loseHeart(state: PartyState, id: PlayerId, now: number, prompts: PromptSource): PartyState {
  const before = playerById(state, id)!;
  const hearts = before.hearts - 1;
  let s = updatePlayer(state, id, (p) => ({
    ...p,
    hearts: Math.max(0, hearts),
    eliminated: hearts <= 0,
    outAt: hearts <= 0 ? state.turnsTaken : p.outAt,
  }));
  s = emit(s, { type: 'heart-lost', playerId: id, hearts: Math.max(0, hearts) });
  if (hearts <= 0) s = emit(s, { type: 'eliminated', playerId: id });
  s = countPromptTurn({ ...s, turnsTaken: s.turnsTaken + 1 }, id);
  if (checkFinished(s)) return finish(s);
  const { index, wrapped } = nextActiveIndex(s, s.turn);
  // A second miss on the same prompt: fresh prompt with the next player.
  if (s.strike && s.strike.by !== id) return newPrompt(s, now, prompts, index);
  const others = activePlayers(s).filter((p) => p.id !== id).length;
  s = { ...s, strike: { by: id, turnsLeft: others } };
  return passTurn(s, now, prompts, index, wrapped, false);
}

function checkFinished(s: PartyState): boolean {
  return activePlayers(s).length <= 1;
}

/** Points ranking: score, then the single rarest answer as a tiebreak. */
const byPoints = (a: PartyPlayer, b: PartyPlayer) =>
  b.score - a.score || (b.rarest?.points ?? 0) - (a.rarest?.points ?? 0);

function finish(s: PartyState): PartyState {
  const pool = s.settings.mode === 'points' ? activePlayers(s).slice().sort(byPoints) : activePlayers(s);
  const winner = pool[0] ?? null;
  const done: PartyState = { ...s, phase: 'finished', winnerId: winner?.id ?? null };
  return emit(done, { type: 'finished', winnerId: done.winnerId });
}

/** Someone left the room (closed the tab, lost connection for good). */
export function leaveParty(state: PartyState, id: PlayerId, now: number, _prompts?: PromptSource): PartyState {
  const p = playerById(state, id);
  if (!p) return state;
  let s = state;
  if (state.phase === 'playing' && !p.spectator && !p.eliminated) {
    const wasTurn = currentPlayerId(state) === id;
    s = updatePlayer(s, id, (q) => ({ ...q, eliminated: true, hearts: 0, outAt: s.turnsTaken }));
    s = emit(s, { type: 'eliminated', playerId: id });
    if (checkFinished(s)) s = finish(s);
    else if (wasTurn) {
      const { index } = nextActiveIndex(s, s.turn);
      s = { ...s, turn: index, turnStartedAt: now, turnMs: turnMsFor(s.settings, s.lap) };
    }
  }
  s = { ...s, players: s.players.filter((q) => q.id !== id), order: s.order };
  s = emit(s, { type: 'left', playerId: id });
  if (s.hostId === id) {
    const nextHost = s.players.find((q) => !q.spectator) ?? s.players[0];
    if (nextHost) s = { ...s, hostId: nextHost.id };
  }
  return s;
}

/** Back to the lobby with the same settings and everyone still in the room. */
export function backToLobby(state: PartyState): PartyState {
  // Spectators (late joiners, or players who dropped and came back) take any open seats.
  let seated = seatedPlayers(state).length;
  const players = state.players.map((p) => {
    if (p.spectator && seated < state.settings.maxPlayers) {
      seated++;
      return { ...p, spectator: false };
    }
    return p;
  });
  return { ...state, players, phase: 'lobby', order: [], promptId: null, said: [], winnerId: null };
}

/** Final placing: winner first, then by how long they survived, then score. */
export function standings(state: PartyState): PartyPlayer[] {
  if (state.settings.mode === 'points') return seatedPlayers(state).slice().sort(byPoints);
  return seatedPlayers(state)
    .slice()
    .sort((a, b) => {
      if (a.id === state.winnerId) return -1;
      if (b.id === state.winnerId) return 1;
      const ao = a.outAt ?? Infinity;
      const bo = b.outAt ?? Infinity;
      if (ao !== bo) return bo - ao;
      return b.score - a.score;
    });
}
