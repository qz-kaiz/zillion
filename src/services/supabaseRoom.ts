// Room transport over Supabase Realtime: one broadcast channel per room,
// with presence to see who is connected. supabase-js is loaded only when a
// party starts, so solo play stays light.

import type { RoomMessage, RoomTransport } from './room';

export function createSupabaseTransport(url: string, key: string): RoomTransport {
  const msgCbs: ((m: RoomMessage) => void)[] = [];
  const presCbs: ((ids: string[]) => void)[] = [];
  // Loaded lazily; typed loosely to avoid pulling the SDK types into core code.
  let channel: {
    send: (m: unknown) => Promise<unknown>;
    unsubscribe: () => Promise<unknown>;
  } | null = null;
  let client: { removeAllChannels: () => Promise<unknown> } | null = null;

  return {
    async connect(roomCode, selfId) {
      const { createClient } = await import('@supabase/supabase-js');
      const sb = createClient(url, key, { auth: { persistSession: false } });
      client = sb;
      const ch = sb.channel(`zillion-room-${roomCode}`, {
        config: { broadcast: { self: false, ack: false }, presence: { key: selfId } },
      });
      ch.on('broadcast', { event: 'msg' }, ({ payload }) => {
        msgCbs.forEach((cb) => cb(payload as RoomMessage));
      });
      ch.on('presence', { event: 'sync' }, () => {
        const ids = Object.keys(ch.presenceState()).sort();
        presCbs.forEach((cb) => cb(ids));
      });
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Could not reach the room server')), 10_000);
        ch.subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            clearTimeout(timer);
            await ch.track({ at: Date.now() });
            resolve();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            clearTimeout(timer);
            reject(new Error(`Room connection failed (${status})`));
          }
        });
      });
      channel = {
        send: (m) => ch.send({ type: 'broadcast', event: 'msg', payload: m }),
        unsubscribe: () => ch.unsubscribe(),
      };
    },
    send(msg) {
      void channel?.send(msg);
    },
    onMessage(cb) {
      msgCbs.push(cb);
    },
    onPresence(cb) {
      presCbs.push(cb);
    },
    disconnect() {
      void channel?.unsubscribe();
      void client?.removeAllChannels();
      channel = null;
    },
  };
}
