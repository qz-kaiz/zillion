import { describe, expect, it } from 'vitest';
import { createParty, joinParty, leaveParty, type PartyState } from '../src/core/party';
import { roomWins } from '../src/services/partyController';

function room(ids: string[]): PartyState {
  let s = createParty('ABCD', { id: ids[0]!, name: ids[0]! });
  for (const id of ids.slice(1)) s = joinParty(s, { id, name: id });
  return s;
}
const asHost = (s: PartyState, id: string): PartyState => ({ ...s, hostId: id });

describe('roomWins: two phones both think they run the room', () => {
  const all = room(['a', 'b', 'c', 'd']);

  it('the copy that already dropped the other leader wins, on both phones', () => {
    // a lost its connection; b took over without a; a still holds everyone.
    const stale = { ...all, seq: all.seq + 10 };
    const fresh = asHost(leaveParty(all, 'a', 0), 'b');
    expect(roomWins(fresh, stale)).toBe(true);
    expect(roomWins(stale, fresh)).toBe(false);
  });

  it('when each dropped the other, the bigger group wins', () => {
    let alone = all;
    for (const id of ['b', 'c', 'd']) alone = leaveParty(alone, id, 0);
    alone = { ...alone, seq: alone.seq + 20 };
    const group = asHost(leaveParty(all, 'a', 0), 'b');
    expect(roomWins(group, alone)).toBe(true);
    expect(roomWins(alone, group)).toBe(false);
  });

  it('otherwise the more advanced copy wins, then the lower id', () => {
    const b = asHost(leaveParty(all, 'a', 0), 'b');
    const c = asHost(b, 'c');
    expect(roomWins({ ...c, seq: c.seq + 1 }, b)).toBe(true);
    expect(roomWins(b, { ...c, seq: c.seq + 1 })).toBe(false);
    expect(roomWins(b, c)).toBe(true);
    expect(roomWins(c, b)).toBe(false);
  });
});
