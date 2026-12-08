// Runs a Rocket Party room on this phone. The leader's phone is the referee:
// it holds the real game state, judges answers, runs the turn timer and
// broadcasts the state to everyone. Other phones send requests and draw what
// they receive. If the leader drops, the next player takes over.

import { createMatcher, type Matcher } from '../core/match';
import type { Question } from '../core/model';
import {
  backToLobby,
  createParty,
  currentPlayerId,
  joinParty,
  leaveParty,
  playerById,
  startParty,
  submitPartyAnswer,
  timeoutTurn,
  updateSettings,
  type PartySettings,
  type PartyState,
  type PromptSource,
} from '../core/party';
import { typedLabel } from '../ui/autocorrectPop';
import { drawPrompt, slotCount } from '../core/draw';
import { inGenres, isAdultQuestion, safeQuestions, type GenreId } from '../core/genre';
import { pointsFor, shareOf } from '../core/scoring';
import type { RarityProvider } from './rarity';
import type { RoomMessage, RoomTransport } from './room';

export interface Verdict {
  player: string;
  kind: 'invalid' | 'repeat';
  raw: string;
  /** For a repeat: who said it first. */
  by?: string;
}

export interface PartyView {
  state: PartyState | null;
  me: string;
  isHost: boolean;
  connected: boolean;
  error: string | null;
}

export interface PartyDeps {
  questions: readonly Question[];
  rarity: RarityProvider;
  transport: () => RoomTransport;
  playerId: string;
}

/** Countdown + liftoff on every phone before the first turn. */
export const LAUNCH_DELAY_MS = 6500;

const ROOM_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const HOST_GRACE_MS = 5000;
const LEAVE_GRACE_MS = 8000;

export function newRoomCode(rand = Math.random): string {
  return Array.from({ length: 4 }, () => ROOM_LETTERS[Math.floor(rand() * ROOM_LETTERS.length)]).join('');
}

export function normalizeRoomCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
}

/** Party prompts need lots of answers, so a room doesn't run dry quickly. */
export function partyPrompts(questions: readonly Question[], rand = Math.random): PromptSource {
  const pool = questions.filter((q) => q.validAnswers.length >= 12);
  const usable = pool.length ? pool : [...questions];
  return {
    next(used, genres) {
      // The host's genres, falling back to everything if they leave nothing.
      // Adult prompts only come in when an adult genre was chosen (which
      // clampSettings allows only after the host opts in).
      const safe = safeQuestions(usable);
      const chosen = genres ? inGenres(usable, genres) : safe;
      const q = drawPrompt(chosen.length ? chosen : safe.length ? safe : usable, used, rand);
      return { id: q.id, answerCount: q.validAnswers.length };
    },
  };
}

/** How many different prompts a party with these genres can draw (families count once). */
export function promptsAvailable(questions: readonly Question[], genres: readonly GenreId[]): number {
  return slotCount(inGenres(questions.filter((q) => q.validAnswers.length >= 12), genres));
}

/**
 * When two phones each hold their own copy of the room and both claim to run
 * it, decide whether `theirs` should replace `mine`. Every phone reaches the
 * same answer for the same pair: a copy that already saw the other leader
 * leave wins, then the copy with more players, then the more advanced one.
 */
export function roomWins(theirs: PartyState, mine: PartyState): boolean {
  const theyDroppedMe = !playerById(theirs, mine.hostId);
  const iDroppedThem = !playerById(mine, theirs.hostId);
  if (theyDroppedMe !== iDroppedThem) return theyDroppedMe;
  if (theirs.players.length !== mine.players.length) return theirs.players.length > mine.players.length;
  if (theirs.seq !== mine.seq) return theirs.seq > mine.seq;
  return theirs.hostId < mine.hostId;
}

export class PartyController {
  private transport: RoomTransport | null = null;
  private state: PartyState | null = null;
  private name = '';
  private isHost = false;
  private connected = false;
  private error: string | null = null;
  private clockOffset = 0;
  private listeners: ((v: PartyView) => void)[] = [];
  private noticeListeners: ((text: string) => void)[] = [];
  private typingListeners: ((playerId: string, text: string, turnSeq: number) => void)[] = [];
  private verdictListeners: ((v: Verdict) => void)[] = [];
  private typingTimer: number | undefined;
  private typingSentAt = 0;
  private typingPending: string | null = null;
  private timer: number | undefined;
  private hello: number | undefined;
  private present = new Set<string>();
  private missingSince = new Map<string, number>();
  private matchers = new Map<string, Matcher>();
  private byId: Map<string, Question>;
  private prompts: PromptSource;
  private judging = false;
  private handoff: number | undefined;
  private ticks = 0;
  private rejoinAt = 0;

  constructor(private deps: PartyDeps) {
    this.byId = new Map(deps.questions.map((q) => [q.id, q]));
    this.prompts = partyPrompts(deps.questions);
  }

  get me() {
    return this.deps.playerId;
  }

  /** Time on the referee's clock, so every phone shows the same countdown. */
  now(): number {
    return Date.now() + this.clockOffset;
  }

  question(id: string | null): Question | undefined {
    return id ? this.byId.get(id) : undefined;
  }

  onChange(cb: (v: PartyView) => void) {
    this.listeners.push(cb);
  }
  onNotice(cb: (text: string) => void) {
    this.noticeListeners.push(cb);
  }
  /** Live text the current player is typing (including your own). */
  onTyping(cb: (playerId: string, text: string, turnSeq: number) => void) {
    this.typingListeners.push(cb);
  }
  /** A rejected answer (invalid or already said), for everyone to see. */
  onVerdict(cb: (v: Verdict) => void) {
    this.verdictListeners.push(cb);
  }

  private view(): PartyView {
    return { state: this.state, me: this.me, isHost: this.isHost, connected: this.connected, error: this.error };
  }
  private changed() {
    const v = this.view();
    this.listeners.forEach((cb) => cb(v));
  }
  private notice(text: string) {
    this.noticeListeners.forEach((cb) => cb(text));
  }

  // ---------- Joining ----------

  async host(name: string): Promise<string> {
    const code = newRoomCode();
    this.name = name;
    this.isHost = true;
    this.state = createParty(code, { id: this.me, name });
    await this.connect(code);
    this.broadcast();
    this.startHostLoop();
    return code;
  }

  async join(code: string, name: string): Promise<void> {
    this.name = name;
    this.isHost = false;
    await this.connect(code);
    const send = () => this.send({ t: 'hello', from: this.me, name: this.name });
    send();
    this.hello = window.setInterval(() => {
      if (this.state && playerById(this.state, this.me)) {
        window.clearInterval(this.hello);
        return;
      }
      send();
    }, 1500);
    await new Promise<void>((resolve, reject) => {
      const started = Date.now();
      const check = window.setInterval(() => {
        if (this.state) {
          window.clearInterval(check);
          resolve();
        } else if (Date.now() - started > 6000) {
          window.clearInterval(check);
          this.leave();
          reject(new Error(`Room ${code} not found. Check the code with your party leader.`));
        }
      }, 100);
    });
  }

  private async connect(code: string) {
    const t = this.deps.transport();
    this.transport = t;
    t.onMessage((m) => this.receive(m));
    t.onPresence((ids) => this.presence(ids));
    try {
      await t.connect(code, this.me);
    } catch (err) {
      this.error = err instanceof Error ? err.message : String(err);
      this.changed();
      throw err;
    }
    this.connected = true;
    window.clearInterval(this.handoff);
    this.handoff = window.setInterval(() => this.checkHostHandOff(), 1000);
    this.changed();
  }

  leave() {
    this.send({ t: 'bye', from: this.me });
    window.clearInterval(this.timer);
    window.clearInterval(this.hello);
    window.clearInterval(this.handoff);
    this.transport?.disconnect();
    this.transport = null;
    this.state = null;
    this.connected = false;
    this.isHost = false;
  }

  // ---------- Player actions ----------

  submit(raw: string) {
    if (!this.state) return;
    if (this.isHost) void this.handleAnswer(this.me, raw, this.state.turnStartedAt);
    else this.send({ t: 'answer', from: this.me, raw, turnSeq: this.state.turnStartedAt });
  }

  /** Share what you are typing on your turn; sent at most every 90 ms. */
  typing(text: string) {
    if (!this.state) return;
    const turnSeq = this.state.turnStartedAt;
    this.typingListeners.forEach((cb) => cb(this.me, text, turnSeq));
    this.typingPending = text;
    const flush = () => {
      this.typingTimer = undefined;
      if (this.typingPending === null || !this.state) return;
      this.typingSentAt = Date.now();
      this.send({ t: 'typing', from: this.me, text: this.typingPending.slice(0, 60), turnSeq: this.state.turnStartedAt });
      this.typingPending = null;
    };
    const wait = 90 - (Date.now() - this.typingSentAt);
    if (wait <= 0) flush();
    else if (this.typingTimer === undefined) this.typingTimer = window.setTimeout(flush, wait);
  }

  setSettings(changes: Partial<PartySettings>) {
    if (!this.isHost || !this.state) return;
    this.apply(updateSettings(this.state, changes));
  }

  start() {
    if (!this.isHost || !this.state) return;
    try {
      // The first turn begins after the countdown and liftoff animation.
      this.apply(startParty(this.state, this.now() + LAUNCH_DELAY_MS, this.prompts, Date.now()));
    } catch (err) {
      this.notice(err instanceof Error ? err.message : String(err));
    }
  }

  toLobby() {
    if (!this.isHost || !this.state) return;
    this.apply(backToLobby(this.state));
  }

  // ---------- Networking ----------

  private send(msg: RoomMessage) {
    this.transport?.send(msg);
  }

  private broadcast() {
    if (this.state) this.send({ t: 'state', from: this.me, state: this.state, hostNow: Date.now() });
  }

  private apply(next: PartyState) {
    this.state = next;
    this.broadcast();
    this.changed();
  }

  private receive(m: RoomMessage) {
    if (m.t === 'state') {
      if (this.isHost && m.from !== this.me && this.state && m.state.hostId === this.me) return;
      // Two phones both think they run the room, e.g. after one lost its
      // connection for a while. Both sides pick the same winner; the other steps down.
      if (this.isHost && this.state && m.state.hostId !== this.me && !roomWins(m.state, this.state)) {
        this.broadcast();
        return;
      }
      const cur = this.state;
      if (!cur || m.state.seq >= cur.seq || m.state.hostId !== cur.hostId || m.state.phase !== cur.phase) {
        this.clockOffset = m.hostNow - Date.now();
        this.state = m.state;
        if (m.state.hostId === this.me && !this.isHost) this.becomeHost();
        else if (m.state.hostId !== this.me && this.isHost) this.stepDown();
        this.changed();
      }
      // Dropped from the room (lost connection too long): ask back in, as a spectator mid-game.
      if (!this.isHost && this.state && !playerById(this.state, this.me) && Date.now() - this.rejoinAt > 2000) {
        this.rejoinAt = Date.now();
        this.send({ t: 'hello', from: this.me, name: this.name });
      }
      return;
    }
    if (m.t === 'notice') {
      if (m.to === this.me) this.notice(m.text);
      return;
    }
    if (m.t === 'typing') {
      this.typingListeners.forEach((cb) => cb(m.from, m.text, m.turnSeq));
      return;
    }
    if (m.t === 'verdict') {
      this.verdictListeners.forEach((cb) => cb({ player: m.player, kind: m.kind, raw: m.raw, by: m.by }));
      return;
    }
    if (!this.isHost || !this.state) return;
    switch (m.t) {
      case 'hello':
        this.apply(joinParty(this.state, { id: m.from, name: m.name }));
        break;
      case 'answer':
        void this.handleAnswer(m.from, m.raw, m.turnSeq);
        break;
      case 'bye':
        this.apply(leaveParty(this.state, m.from, this.now(), this.prompts));
        break;
      default:
        break;
    }
  }

  private presence(ids: string[]) {
    this.present = new Set(ids);
    const now = Date.now();
    for (const id of ids) this.missingSince.delete(id);
    if (this.state) {
      for (const p of this.state.players) {
        if (!this.present.has(p.id) && !this.missingSince.has(p.id)) this.missingSince.set(p.id, now);
      }
    }
  }

  // ---------- Referee ----------

  private becomeHost() {
    this.isHost = true;
    this.startHostLoop();
  }

  private stepDown() {
    this.isHost = false;
    window.clearInterval(this.timer);
  }

  private startHostLoop() {
    window.clearInterval(this.timer);
    this.timer = window.setInterval(() => this.hostTick(), 200);
  }

  private hostTick() {
    if (!this.state) return;
    const now = this.now();
    // Re-send the state now and then, so anyone who missed a message catches up.
    if (++this.ticks % 15 === 0) this.broadcast();
    // Turn timer.
    if (this.state.phase === 'playing' && !this.judging) {
      const next = timeoutTurn(this.state, now, this.prompts);
      if (next !== this.state) this.apply(next);
    }
    // Players who vanished for good.
    for (const [id, since] of this.missingSince) {
      if (id === this.me) continue;
      if (Date.now() - since > LEAVE_GRACE_MS && playerById(this.state, id)) {
        this.missingSince.delete(id);
        this.apply(leaveParty(this.state, id, now, this.prompts));
      }
    }
  }

  /** Non-hosts check whether the leader vanished and they are next in line. */
  checkHostHandOff() {
    if (this.isHost || !this.state) return;
    const hostId = this.state.hostId;
    const since = this.missingSince.get(hostId);
    if (since === undefined || Date.now() - since < HOST_GRACE_MS) return;
    const next = this.state.players.find((p) => p.id !== hostId && this.present.has(p.id) && !p.spectator)
      ?? this.state.players.find((p) => p.id !== hostId && this.present.has(p.id));
    if (next?.id !== this.me) return;
    this.state = leaveParty(this.state, hostId, this.now(), this.prompts);
    this.state = { ...this.state, hostId: this.me };
    this.clockOffset = 0;
    this.becomeHost();
    this.broadcast();
    this.changed();
  }

  private async handleAnswer(from: string, raw: string, turnSeq: number) {
    const s = this.state;
    if (!s || s.phase !== 'playing' || currentPlayerId(s) !== from || s.turnStartedAt !== turnSeq) return;
    if (this.judging) return;
    const q = this.byId.get(s.promptId ?? '');
    if (!q) return;
    let m = this.matchers.get(q.id);
    if (!m) {
      m = createMatcher(q);
      this.matchers.set(q.id, m);
    }
    const { answerId, kind } = m.match(raw, { exclude: new Set(s.said.map((a) => a.answerId)) });
    let points = 0;
    let canonical = '';
    if (answerId) {
      this.judging = true;
      try {
        const stats = await this.deps.rarity.getStats(q.id);
        points = pointsFor(shareOf(stats, answerId));
      } catch {
        points = pointsFor(0.5);
      } finally {
        this.judging = false;
      }
      canonical = q.validAnswers.find((a) => a.id === answerId)?.canonical ?? raw;
    }
    if (!this.state || this.state.turnStartedAt !== turnSeq) return;
    const { state, outcome } = submitPartyAnswer(
      this.state,
      from,
      { raw, answerId, canonical, points, ...(kind === 'autocorrect' ? { typed: typedLabel(raw) } : {}) },
      this.now(),
      this.prompts,
    );
    // 18+ answers are never sent to the server (nor shown in answer review).
    if (!isAdultQuestion(q))
      void this.deps.rarity
        .recordAnswer?.({ playerId: from, questionId: q.id, answerId, raw, mode: 'party' })
        ?.catch(() => {});
    if (outcome.kind === 'ok') {
      this.apply(state);
      return;
    }
    let text = '';
    if (outcome.kind === 'invalid') text = 'Not a valid answer. Try again!';
    else if (outcome.kind === 'repeat') {
      const by = playerById(this.state, outcome.by);
      text = by?.id === from ? 'You already said that!' : `Already said by ${by?.name ?? 'someone'}!`;
    }
    if (!text) return;
    if (outcome.kind === 'invalid' || outcome.kind === 'repeat') {
      const by = outcome.kind === 'repeat' ? playerById(this.state, outcome.by)?.name : undefined;
      const v: Verdict = { player: from, kind: outcome.kind, raw, by };
      this.verdictListeners.forEach((cb) => cb(v));
      this.send({ t: 'verdict', from: this.me, ...v });
    }
    if (from === this.me) this.notice(text);
    else this.send({ t: 'notice', from: this.me, to: from, text });
  }
}
