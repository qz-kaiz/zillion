// Sends the name a player picked to track_name (006_player_names.sql) so the
// owner's dashboard can list who is playing. It rides on the analytics
// tracker's ids: a visitor who isn't tracked (noopTracker) sends nothing.

import type { Tracker } from './tracker';

export type NameSender = (visitorId: string, sessionId: string, name: string) => Promise<void>;

export function supabaseNameSender(url: string, key: string, fetchFn: typeof fetch = (...a) => fetch(...a)): NameSender {
  return async (visitorId, sessionId, name) => {
    const res = await fetchFn(`${url}/rest/v1/rpc/track_name`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_visitor_id: visitorId, p_session_id: sessionId, p_name: name }),
    });
    if (!res.ok) throw new Error(`track_name failed: ${res.status}`);
  };
}

/** Returns report(name): sends each name once per session, never throws. */
export function createNameReporter(tracker: Pick<Tracker, 'visitorId' | 'sessionId'>, send: NameSender) {
  const sent = new Set<string>();
  return (name: string | null | undefined): void => {
    if (!name || !tracker.visitorId || !tracker.sessionId) return;
    const key = `${tracker.sessionId}|${name}`;
    if (sent.has(key)) return;
    sent.add(key);
    send(tracker.visitorId, tracker.sessionId, name).catch(() => {
      // Never in the way of the game; try again next time the name is set.
      sent.delete(key);
    });
  };
}
