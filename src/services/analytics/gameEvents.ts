// Turns game activity into usage events. It watches a GameSession and a
// party controller from the outside, so neither knows analytics exists.

import type { PlayMode } from '../rarity';
import type { PartyState } from '../../core/party';
import type { GameSession } from '../../core/session';
import type { Tracker } from './tracker';

interface PartyViewLike {
  state: PartyState | null;
  me: string;
  isHost: boolean;
  error: string | null;
}

export class GameEvents {
  private open: { session: GameSession; mode: PlayMode } | null = null;
  private partyMode = false;

  constructor(private tracker: Tracker) {}

  /** What the player is doing now, for the heartbeat. */
  currentMode(): PlayMode | undefined {
    if (this.partyMode) return 'party';
    return this.open ? this.open.mode : undefined;
  }

  /** Track a solo round: start, finish, and quitting part way. Returns the same session. */
  watchSession(session: GameSession, mode: PlayMode = 'solo'): GameSession {
    const t = this.tracker;
    let started = false;
    let ended = false;

    const check = () => {
      const r = session.round;
      if (!started || ended) return;
      if (r.status === 'finished' || r.answers.length >= r.questionIds.length) {
        ended = true;
        if (this.open?.session === session) this.open = null;
        t.track(
          'round_end',
          {
            score: session.totalScore(),
            valid: r.answers.filter((a) => a.matchedAnswerId).length,
            blank: r.answers.filter((a) => !a.raw.trim()).length,
            questions: r.questionIds.length,
            seconds: r.startedAt ? Math.round((Date.now() - r.startedAt) / 1000) : 0,
          },
          mode,
        );
      }
    };

    const wrapAsync = <K extends 'submit' | 'attempt' | 'timeout'>(k: K) => {
      const orig = session[k].bind(session) as (...a: unknown[]) => Promise<unknown>;
      (session as unknown as Record<string, unknown>)[k] = async (...a: unknown[]) => {
        const out = await orig(...a);
        check();
        return out;
      };
    };
    wrapAsync('submit');
    wrapAsync('attempt');
    wrapAsync('timeout');

    const origStart = session.start.bind(session);
    session.start = () => {
      origStart();
      if (!started) {
        started = true;
        this.open = { session, mode };
        t.track('round_start', { questions: session.round.questionIds.length }, mode);
      }
    };
    const origNext = session.next.bind(session);
    session.next = () => {
      origNext();
      check();
    };
    return session;
  }

  /** The page is closing or the player left: report an unfinished round. */
  quitOpenRound() {
    if (!this.open) return;
    const { session, mode } = this.open;
    this.open = null;
    this.tracker.track('round_quit', { answered: session.round.answers.length }, mode);
  }

  /** Track a party: create or join, start, finish, and connection errors. */
  watchParty(onChange: (cb: (v: PartyViewLike) => void) => void) {
    this.quitOpenRound();
    this.partyMode = true;
    const t = this.tracker;
    let room = '';
    let phase = '';
    let lastError: string | null = null;

    onChange((v) => {
      if (v.error && v.error !== lastError) {
        t.track('backend_error', { op: 'party', msg: v.error.slice(0, 160) }, 'party');
      }
      lastError = v.error;

      const s = v.state;
      if (!s) return;
      if (s.roomCode !== room) {
        room = s.roomCode;
        phase = '';
        t.track(s.hostId === v.me ? 'party_create' : 'party_join', { room }, 'party');
      }
      if (s.phase === phase) return;
      const before = phase;
      phase = s.phase;
      const players = s.players.filter((p) => !p.spectator).length;
      // Only the room's host reports games, so each game counts once.
      if (s.hostId !== v.me) return;
      if (s.phase === 'playing') t.track('party_start', { room, players, mode: s.settings.mode }, 'party');
      if (s.phase === 'finished' && before === 'playing') t.track('party_end', { room, players }, 'party');
    });
  }

  leftParty() {
    this.partyMode = false;
  }
}
