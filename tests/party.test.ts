import { describe, expect, it } from 'vitest';
import {
  activePlayers,
  backToLobby,
  clampSettings,
  createParty,
  currentPlayerId,
  joinParty,
  leaveParty,
  PartyError,
  playerById,
  standings,
  startParty,
  submitPartyAnswer,
  timeoutTurn,
  HEARTS_PROMPT_ROUNDS,
  POINTS_GAP,
  turnRemainingMs,
  updateSettings,
  type PartyJudgement,
  type PartyState,
  type PromptSource,
} from '../src/core/party';

const prompts = (answerCount = 50): PromptSource => {
  let n = 0;
  return { next: () => ({ id: `p${++n}`, answerCount }) };
};
const ok = (answerId: string, points = 10): PartyJudgement => ({ raw: answerId, answerId, canonical: answerId, points });
const bad: PartyJudgement = { raw: 'zzz', answerId: null, canonical: '', points: 0 };

function lobby(n: number, settings = {}): PartyState {
  let s = createParty('ABCD', { id: 'p0', name: 'Host' }, settings);
  for (let i = 1; i < n; i++) s = joinParty(s, { id: `p${i}`, name: `P${i}` });
  return s;
}

function started(n: number, settings = {}, src = prompts()) {
  const s = startParty(lobby(n, settings), 0, src, 'seed');
  return { s, src };
}

describe('lobby', () => {
  it('seats players up to the max, then makes spectators', () => {
    const s = lobby(4, { maxPlayers: 3 });
    expect(s.players.map((p) => p.spectator)).toEqual([false, false, false, true]);
  });

  it('gives each player a distinct rocket color', () => {
    const colors = lobby(12).players.map((p) => p.color);
    expect(new Set(colors).size).toBe(12);
  });

  it('clamps settings to their ranges', () => {
    const s = clampSettings({ maxPlayers: 40, startingHearts: 0, pointsPerHeart: 333, maxHearts: 1 });
    expect(s.maxPlayers).toBe(12);
    expect(s.startingHearts).toBe(1);
    expect(s.pointsPerHeart).toBe(350);
    expect(s.maxHearts).toBeGreaterThanOrEqual(s.startingHearts);
  });

  it('moves the latest joiners to spectating when the room shrinks', () => {
    const s = updateSettings(lobby(5), { maxPlayers: 3 });
    expect(s.players.filter((p) => !p.spectator).map((p) => p.id)).toEqual(['p0', 'p1', 'p2']);
  });

  it('needs 2 players to start', () => {
    expect(() => startParty(lobby(1), 0, prompts(), 1)).toThrow(PartyError);
  });

  it('makes late joiners spectators', () => {
    const { s } = started(2);
    const t = joinParty(s, { id: 'late', name: 'Late' });
    expect(playerById(t, 'late')!.spectator).toBe(true);
  });
});

describe('turns', () => {
  it('starts with a prompt and the first player in a shuffled order', () => {
    const { s } = started(3);
    expect(s.phase).toBe('playing');
    expect(s.promptId).toBe('p1');
    expect(new Set(s.order)).toEqual(new Set(['p0', 'p1', 'p2']));
    expect(currentPlayerId(s)).toBe(s.order[0]);
    expect(turnRemainingMs(s, 0)).toBe(15_000);
  });

  it('carries what was typed on the answer event only when autocorrected', () => {
    const { s, src } = started(3);
    const me = currentPlayerId(s)!;
    const fixed = submitPartyAnswer(s, me, { ...ok('james'), raw: 'james', typed: 'jmaes' }, 1000, src);
    const ev = fixed.state.events.find((e) => e.type === 'answer');
    expect(ev).toMatchObject({ type: 'answer', typed: 'jmaes' });
    const plain = submitPartyAnswer(s, me, ok('kenya'), 1000, src);
    const pe = plain.state.events.find((e) => e.type === 'answer')!;
    expect('typed' in pe).toBe(false);
  });

  it('a valid new answer scores and passes the turn', () => {
    const { s, src } = started(3);
    const me = currentPlayerId(s)!;
    const r = submitPartyAnswer(s, me, ok('kenya', 85), 1000, src);
    expect(r.outcome).toEqual({ kind: 'ok' });
    expect(playerById(r.state, me)!.score).toBe(85);
    expect(currentPlayerId(r.state)).toBe(s.order[1]);
    expect(r.state.turnStartedAt).toBe(1000);
  });

  it('invalid answers and repeats let the player try again without penalty', () => {
    const { s, src } = started(2);
    const a = currentPlayerId(s)!;
    let r = submitPartyAnswer(s, a, bad, 100, src);
    expect(r.outcome).toEqual({ kind: 'invalid' });
    expect(r.state).toBe(s);
    r = submitPartyAnswer(s, a, ok('kenya'), 100, src);
    const b = currentPlayerId(r.state)!;
    const again = submitPartyAnswer(r.state, b, ok('kenya'), 200, src);
    expect(again.outcome).toEqual({ kind: 'repeat', by: a });
    expect(currentPlayerId(again.state)).toBe(b);
  });

  it('ignores answers from players whose turn it is not, or after time is up', () => {
    const { s, src } = started(2);
    const other = s.order[1]!;
    expect(submitPartyAnswer(s, other, ok('x'), 0, src).outcome.kind).toBe('not-your-turn');
    expect(submitPartyAnswer(s, s.order[0]!, ok('x'), 16_000, src).outcome.kind).toBe('too-late');
  });

  it('shrinks the timer each lap down to the minimum', () => {
    let { s, src } = started(2, { turnSeconds: 10, shrinkPerLap: 2, minSeconds: 7 });
    let t = 0;
    const timers: number[] = [];
    for (let i = 0; i < 6; i++) {
      timers.push(s.turnMs);
      s = submitPartyAnswer(s, currentPlayerId(s)!, ok(`a${i}`), (t += 100), src).state;
    }
    expect(timers).toEqual([10_000, 10_000, 8_000, 8_000, 7_000, 7_000]);
  });

  it('starts a new prompt when every valid answer has been said', () => {
    const src = prompts(2);
    let { s } = started(2, {}, src);
    s = submitPartyAnswer(s, currentPlayerId(s)!, ok('a'), 1, src).state;
    s = submitPartyAnswer(s, currentPlayerId(s)!, ok('b'), 2, src).state;
    expect(s.promptId).toBe('p2');
    expect(s.said).toEqual([]);
    expect(activePlayers(s)).toHaveLength(2);
  });
});

describe('hearts', () => {
  it.each([2, 5, 12])('a prompt runs at most 3 rounds with %i players, then a fresh one starts', (n) => {
    let { s, src } = started(n, { maxPlayers: 12 });
    expect(activePlayers(s)).toHaveLength(n);
    const first = currentPlayerId(s)!;
    let t = 0;
    for (let i = 0; i < n * HEARTS_PROMPT_ROUNDS; i++) {
      expect(s.promptId).toBe('p1');
      s = submitPartyAnswer(s, currentPlayerId(s)!, ok(`a${i}`), (t += 100), src).state;
    }
    expect(s.promptId).toBe('p2');
    expect(s.said).toEqual([]);
    expect(s.turnMs).toBe(15_000);
    // Turn order carries on: the player who opened the last prompt opens this one.
    expect(currentPlayerId(s)).toBe(first);
  });

  it('misses count toward the 3 rounds, and the timer resets with the fresh prompt', () => {
    let { s, src } = started(2, { startingHearts: 5, maxHearts: 5 });
    const [a, b] = s.order as [string, string];
    let t = 0;
    // Two rounds of answers, then a misses and b answers: third round done.
    for (let i = 0; i < 4; i++) s = submitPartyAnswer(s, currentPlayerId(s)!, ok(`a${i}`), (t += 100), src).state;
    expect(currentPlayerId(s)).toBe(a);
    s = timeoutTurn(s, s.turnStartedAt + s.turnMs, src);
    expect(s.promptId).toBe('p1');
    expect(currentPlayerId(s)).toBe(b);
    s = submitPartyAnswer(s, b, ok('last'), s.turnStartedAt + 100, src).state;
    expect(s.promptId).toBe('p2');
    expect(currentPlayerId(s)).toBe(a);
  });

  it('players knocked out mid-prompt do not stretch it past 3 rounds', () => {
    let { s, src } = started(3, { startingHearts: 1, maxHearts: 1 });
    const [, b, c] = s.order as [string, string, string];
    let t = 0;
    s = submitPartyAnswer(s, currentPlayerId(s)!, ok('a0'), (t += 100), src).state; // a
    s = submitPartyAnswer(s, b, ok('b0'), (t += 100), src).state;
    s = leaveParty(s, c, (t += 100));
    for (let i = 1; i < HEARTS_PROMPT_ROUNDS; i++) {
      s = submitPartyAnswer(s, currentPlayerId(s)!, ok(`a${i}`), (t += 100), src).state;
      if (i < HEARTS_PROMPT_ROUNDS - 1) expect(s.promptId).toBe('p1');
      s = submitPartyAnswer(s, currentPlayerId(s)!, ok(`b${i}`), (t += 100), src).state;
    }
    expect(s.promptId).toBe('p2');
  });

  it('a timeout costs a heart and the prompt carries on with the next player', () => {
    const { s, src } = started(3);
    const loser = currentPlayerId(s)!;
    expect(timeoutTurn(s, 14_999, src)).toBe(s);
    const t = timeoutTurn(s, 15_000, src);
    expect(playerById(t, loser)!.hearts).toBe(2);
    expect(t.promptId).toBe('p1');
    expect(t.strike).toEqual({ by: loser, turnsLeft: 2 });
    expect(currentPlayerId(t)).toBe(s.order[1]);
    expect(t.turnMs).toBe(15_000);
    expect(t.events.at(-1)).toMatchObject({ type: 'heart-lost', playerId: loser, hearts: 2 });
  });

  it('after a miss, a new prompt starts once the circle comes back to the player who missed', () => {
    let { s, src } = started(3);
    const [a, b, c] = s.order as [string, string, string];
    s = timeoutTurn(s, 15_000, src); // a misses
    s = submitPartyAnswer(s, b, ok('x'), 15_100, src).state;
    expect(s.promptId).toBe('p1');
    expect(currentPlayerId(s)).toBe(c);
    s = submitPartyAnswer(s, c, ok('y'), 15_200, src).state;
    expect(s.promptId).toBe('p2');
    expect(s.strike).toBeNull();
    expect(currentPlayerId(s)).toBe(a);
  });

  it('a second player missing on the same prompt brings a new prompt', () => {
    let { s, src } = started(4);
    const [a, b, c] = s.order as [string, string, string];
    s = timeoutTurn(s, 15_000, src); // a misses
    expect(currentPlayerId(s)).toBe(b);
    s = timeoutTurn(s, 30_000, src); // b misses too
    expect(playerById(s, a)!.hearts).toBe(2);
    expect(playerById(s, b)!.hearts).toBe(2);
    expect(s.promptId).toBe('p2');
    expect(s.strike).toBeNull();
    expect(currentPlayerId(s)).toBe(c);
  });

  it('earns a heart each time the score crosses the threshold, up to the max', () => {
    let { s, src } = started(2, { startingHearts: 3, pointsPerHeart: 300, maxHearts: 4 });
    const a = currentPlayerId(s)!;
    const b = s.order[1]!;
    let t = 0;
    const take = (who: string, id: string, pts: number) => {
      s = submitPartyAnswer(s, who, ok(id, pts), (t += 10), src).state;
    };
    take(a, 'pluto1', 100);
    take(b, 'm1', 10);
    take(a, 'pluto2', 100);
    take(b, 'm2', 10);
    take(a, 'pluto3', 100);
    expect(playerById(s, a)!.hearts).toBe(4);
    expect(s.events.at(-1)).toMatchObject({ type: 'heart-gained', playerId: a, hearts: 4 });
    take(b, 'm3', 10);
    take(a, 'pluto4', 100);
    take(b, 'm4', 10);
    take(a, 'pluto5', 100);
    take(b, 'm5', 10);
    take(a, 'pluto6', 100);
    expect(playerById(s, a)!.hearts).toBe(4); // capped
    expect(playerById(s, a)!.score).toBe(600);
  });

  it('losing the last heart eliminates the player, and the last rocket wins', () => {
    let { s, src } = started(2, { startingHearts: 1 });
    const loser = currentPlayerId(s)!;
    const winner = s.order[1]!;
    s = timeoutTurn(s, 15_000, src);
    expect(playerById(s, loser)!.eliminated).toBe(true);
    expect(s.phase).toBe('finished');
    expect(s.winnerId).toBe(winner);
    expect(s.events.map((e) => e.type).slice(-3)).toEqual(['heart-lost', 'eliminated', 'finished']);
    expect(standings(s).map((p) => p.id)).toEqual([winner, loser]);
  });

  it('skips eliminated players in the turn order', () => {
    let { s, src } = started(3, { startingHearts: 1 });
    const [a, b, c] = s.order as [string, string, string];
    s = timeoutTurn(s, 15_000, src); // a out, b's turn
    expect(currentPlayerId(s)).toBe(b);
    s = submitPartyAnswer(s, b, ok('x'), 15_100, src).state;
    expect(currentPlayerId(s)).toBe(c);
    s = submitPartyAnswer(s, c, ok('y'), 15_200, src).state;
    expect(currentPlayerId(s)).toBe(b);
    expect(playerById(s, a)!.eliminated).toBe(true);
  });
});

describe('leaving and rematch', () => {
  it('a player leaving mid-turn is eliminated and play moves on', () => {
    const { s, src } = started(3);
    const [a, b] = s.order as [string, string];
    const t = leaveParty(s, a, 500, src);
    expect(playerById(t, a)).toBeUndefined();
    expect(currentPlayerId(t)).toBe(b);
    expect(t.phase).toBe('playing');
  });

  it('hands the host role on when the host leaves', () => {
    const t = leaveParty(lobby(3), 'p0', 0, prompts());
    expect(t.hostId).toBe('p1');
  });

  it('a rematch seats waiting spectators and resets hearts and scores', () => {
    let { s, src } = started(2, { startingHearts: 1, maxPlayers: 3 });
    s = joinParty(s, { id: 'late', name: 'Late' });
    s = timeoutTurn(s, 15_000, src);
    expect(s.phase).toBe('finished');
    const again = startParty(backToLobby(s), 20_000, src, 'seed2');
    expect(again.players.every((p) => !p.spectator && !p.eliminated && p.hearts === 1 && p.score === 0)).toBe(true);
    expect(again.order).toHaveLength(3);
  });

  it('back in the lobby, spectators take open seats but not more than the room holds', () => {
    let { s, src } = started(2, { startingHearts: 1, maxPlayers: 3 });
    s = joinParty(s, { id: 'late1', name: 'Late1' });
    s = joinParty(s, { id: 'late2', name: 'Late2' });
    s = timeoutTurn(s, 15_000, src);
    const l = backToLobby(s);
    expect(playerById(l, 'late1')?.spectator).toBe(false);
    expect(playerById(l, 'late2')?.spectator).toBe(true);
  });
});

describe('points mode', () => {
  const pts = { mode: 'points' as const, rounds: 5, startingHearts: 1 };

  it('clamps rounds to 5–20 and keeps the mode', () => {
    const s = lobby(2, { mode: 'points', rounds: 40 });
    expect(s.settings.mode).toBe('points');
    expect(s.settings.rounds).toBe(20);
    expect(lobby(2, { rounds: 1 }).settings.rounds).toBe(5);
  });

  it('a miss costs no heart and keeps the same prompt for the rest of the round', () => {
    let { s, src } = started(3, pts);
    const [a, b, c] = s.order as [string, string, string];
    s = timeoutTurn(s, 15_000, src);
    expect(playerById(s, a)!.hearts).toBe(1);
    expect(playerById(s, a)!.eliminated).toBe(false);
    expect(s.events.at(-1)).toMatchObject({ type: 'missed', playerId: a });
    expect(currentPlayerId(s)).toBe(b);
    expect(s.promptId).toBe('p1');
    s = submitPartyAnswer(s, b, ok('x'), 20_000, src).state;
    expect(currentPlayerId(s)).toBe(c);
    expect(s.round).toBe(1);
  });

  it('each round brings a new prompt and the first turn moves one seat along', () => {
    let { s, src } = started(3, pts);
    const [, b] = s.order as [string, string, string];
    let t = 0;
    for (let i = 0; i < 3; i++) s = submitPartyAnswer(s, currentPlayerId(s)!, ok(`r1-${i}`), (t += 5000), src).state;
    expect(s.round).toBe(2);
    expect(s.promptId).toBe('p2');
    expect(currentPlayerId(s)).toBe(b);
  });

  it('pauses between turns, and answers during the pause are not accepted yet', () => {
    let { s, src } = started(2, pts);
    const [a, b] = s.order as [string, string];
    s = submitPartyAnswer(s, a, ok('x'), 1000, src).state;
    expect(currentPlayerId(s)).toBe(b);
    expect(s.turnStartedAt).toBe(1000 + POINTS_GAP.answer);
    expect(submitPartyAnswer(s, b, ok('y'), 1500, src).outcome).toEqual({ kind: 'not-yet' });
    expect(timeoutTurn(s, 1500 + 15_000, src)).toBe(s);
    expect(playerById(s, a)!.answers).toEqual([{ canonical: 'x', points: 10 }]);
  });

  it('keeps the turn timer fixed instead of shrinking', () => {
    let { s, src } = started(2, { ...pts, turnSeconds: 12, shrinkPerLap: 2 });
    let t = 0;
    for (let i = 0; i < 6; i++) s = submitPartyAnswer(s, currentPlayerId(s)!, ok(`a${i}`), (t += 5000), src).state;
    expect(s.turnMs).toBe(12_000);
  });

  it('ends after the last round with the top score winning and no hearts earned', () => {
    let { s, src } = started(2, { ...pts, pointsPerHeart: 100 });
    const [a, b] = s.order as [string, string];
    let t = 0;
    for (let r = 0; r < 5; r++) {
      for (let i = 0; i < 2; i++) {
        const who = currentPlayerId(s)!;
        s = submitPartyAnswer(s, who, ok(`r${r}-${i}`, who === b ? 100 : 20), (t += 5000), src).state;
      }
    }
    expect(s.phase).toBe('finished');
    expect(s.winnerId).toBe(b);
    expect(playerById(s, b)!.hearts).toBe(1);
    expect(standings(s).map((p) => p.id)).toEqual([b, a]);
  });
});
