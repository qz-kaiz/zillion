// Room transport: how phones in a Rocket Party room talk to each other.
// The game logic never sees this; the party controller sends and receives
// plain JSON messages through it.

import type { PartySettings, PartyState } from '../core/party';

export type RoomMessage =
  | { t: 'hello'; from: string; name: string }
  | { t: 'answer'; from: string; raw: string; turnSeq: number }
  | { t: 'settings'; from: string; settings: Partial<PartySettings> }
  | { t: 'start'; from: string }
  | { t: 'lobby'; from: string }
  | { t: 'bye'; from: string }
  | { t: 'state'; from: string; state: PartyState; hostNow: number }
  | { t: 'notice'; from: string; to: string; text: string }
  /** What the current player is typing, live (throttled). */
  | { t: 'typing'; from: string; text: string; turnSeq: number }
  /** The referee rejected an answer: everyone sees it on the player's rocket. */
  | { t: 'verdict'; from: string; player: string; kind: 'invalid' | 'repeat'; raw: string; by?: string };

export interface RoomTransport {
  /** Connect to a room. Resolves once messages can be sent. */
  connect(roomCode: string, selfId: string): Promise<void>;
  send(msg: RoomMessage): void;
  onMessage(cb: (msg: RoomMessage) => void): void;
  /** Called with the ids of everyone currently connected (including self). */
  onPresence(cb: (ids: string[]) => void): void;
  disconnect(): void;
}

/**
 * Same-device transport over BroadcastChannel, for local testing with
 * several tabs (open the site with ?local in the address).
 */
export function createLocalTransport(): RoomTransport {
  // Test scripts can set window.zillionOffline = true to cut this tab off, like a dropped connection.
  const offline = () => (window as unknown as { zillionOffline?: boolean }).zillionOffline === true;
  let channel: BroadcastChannel | null = null;
  let self = '';
  const msgCbs: ((m: RoomMessage) => void)[] = [];
  const presCbs: ((ids: string[]) => void)[] = [];
  const seen = new Map<string, number>();
  let beat: number | undefined;

  const emitPresence = () => {
    const now = Date.now();
    for (const [id, t] of seen) if (now - t > 3000) seen.delete(id);
    const ids = [...seen.keys()].sort();
    presCbs.forEach((cb) => cb(ids));
  };

  return {
    async connect(roomCode, selfId) {
      self = selfId;
      channel = new BroadcastChannel(`zillion-room-${roomCode}`);
      channel.onmessage = (e: MessageEvent) => {
        if (offline()) return;
        const data = e.data as { kind: 'msg'; msg: RoomMessage } | { kind: 'beat'; id: string; gone?: boolean };
        if (data.kind === 'beat') {
          if (data.gone) seen.delete(data.id);
          else seen.set(data.id, Date.now());
          emitPresence();
        } else {
          msgCbs.forEach((cb) => cb(data.msg));
        }
      };
      seen.set(self, Date.now());
      const tick = () => {
        seen.set(self, Date.now());
        if (!offline()) channel?.postMessage({ kind: 'beat', id: self });
        emitPresence();
      };
      tick();
      beat = window.setInterval(tick, 1000);
    },
    send(msg) {
      if (!offline()) channel?.postMessage({ kind: 'msg', msg });
    },
    onMessage(cb) {
      msgCbs.push(cb);
    },
    onPresence(cb) {
      presCbs.push(cb);
    },
    disconnect() {
      window.clearInterval(beat);
      channel?.postMessage({ kind: 'beat', id: self, gone: true });
      channel?.close();
      channel = null;
    },
  };
}
