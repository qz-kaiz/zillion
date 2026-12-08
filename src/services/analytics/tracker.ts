// Anonymous usage events: a queue that batches and sends. It knows nothing
// about the DOM or the game; install.ts wires it to the page, main.ts to the game.

import type { PlayMode } from '../rarity';

export type EventName =
  | 'visit'
  | 'ping'
  | 'round_start'
  | 'round_end'
  | 'round_quit'
  | 'party_create'
  | 'party_join'
  | 'party_start'
  | 'party_end'
  | 'error'
  | 'backend_error';

export type EventProps = Record<string, string | number | boolean>;

export interface TrackedEvent {
  name: EventName;
  mode?: PlayMode;
  props?: EventProps;
}

export interface Batch {
  visitorId: string;
  sessionId: string;
  events: TrackedEvent[];
}

export interface TrackerDeps {
  /** Sends one batch. `keepalive` is set when the page is closing. */
  send(batch: Batch, keepalive: boolean): Promise<void>;
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  now?: () => number;
  newId?: () => string;
  /** Delay before a batch is sent, so events travel together. */
  flushDelayMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
}

/** Most events one batch carries (the server takes 25). */
export const MAX_BATCH = 25;
/** Events held while offline before old ones are dropped. */
export const MAX_QUEUE = 100;
/** A visit after this much quiet starts a new session. */
export const SESSION_IDLE_MS = 30 * 60 * 1000;
/** Errors and backend failures sent per session, so a loop can't flood. */
export const MAX_ERRORS_PER_SESSION = 20;

const KEY = 'zillion.analytics';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Stored {
  visitorId: string;
  sessionId: string;
  lastSeen: number;
}

export interface Tracker {
  track(name: EventName, props?: EventProps, mode?: PlayMode): void;
  flush(keepalive?: boolean): Promise<void>;
  /** True when this device had visited before this page load. */
  readonly returning: boolean;
  readonly visitorId: string;
  readonly sessionId: string;
}

export function createTracker(deps: TrackerDeps): Tracker {
  const now = deps.now ?? (() => Date.now());
  const newId = deps.newId ?? (() => crypto.randomUUID());
  const delay = deps.flushDelayMs ?? 4000;
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));

  let stored: Stored | null = null;
  try {
    const raw = JSON.parse(deps.storage.getItem(KEY) ?? 'null') as Partial<Stored> | null;
    if (raw && UUID.test(raw.visitorId ?? '') && UUID.test(raw.sessionId ?? '') && typeof raw.lastSeen === 'number') {
      stored = raw as Stored;
    }
  } catch {
    stored = null;
  }

  const returning = stored !== null;
  const t = now();
  const state: Stored = {
    visitorId: stored?.visitorId ?? newId(),
    sessionId: stored && t - stored.lastSeen < SESSION_IDLE_MS ? stored.sessionId : newId(),
    lastSeen: t,
  };

  const save = () => {
    try {
      deps.storage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* private mode or full storage: ids last for this page only */
    }
  };
  save();

  let queue: TrackedEvent[] = [];
  let scheduled = false;
  let errorsSent = 0;
  const errorKeys = new Map<string, number>();

  const touch = () => {
    const at = now();
    if (at - state.lastSeen >= SESSION_IDLE_MS) state.sessionId = newId();
    state.lastSeen = at;
    save();
  };

  async function flush(keepalive = false): Promise<void> {
    scheduled = false;
    while (queue.length) {
      const events = queue.slice(0, MAX_BATCH);
      queue = queue.slice(MAX_BATCH);
      try {
        await deps.send({ visitorId: state.visitorId, sessionId: state.sessionId, events }, keepalive);
      } catch {
        // Analytics never gets in the way of the game: drop the batch.
      }
    }
  }

  function track(name: EventName, props?: EventProps, mode?: PlayMode) {
    if (name === 'error' || name === 'backend_error') {
      if (errorsSent >= MAX_ERRORS_PER_SESSION) return;
      const key = `${name}|${props?.msg ?? ''}|${props?.op ?? ''}`;
      const seen = errorKeys.get(key) ?? 0;
      if (seen >= 3) return;
      errorKeys.set(key, seen + 1);
      errorsSent++;
    }
    touch();
    const ev: TrackedEvent = { name };
    if (mode) ev.mode = mode;
    if (props && Object.keys(props).length) ev.props = props;
    queue.push(ev);
    if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
    if (!scheduled) {
      scheduled = true;
      setTimer(() => void flush(), name === 'error' ? Math.min(delay, 1000) : delay);
    }
  }

  return {
    track,
    flush,
    returning,
    get visitorId() {
      return state.visitorId;
    },
    get sessionId() {
      return state.sessionId;
    },
  };
}

/** A tracker that does nothing, for opted-out visitors, bots and tests. */
export const noopTracker: Tracker = {
  track() {},
  async flush() {},
  returning: false,
  visitorId: '',
  sessionId: '',
};

/** Sends batches to the track_events database function. */
export function supabaseSender(url: string, key: string, fetchFn: typeof fetch = (...a) => fetch(...a)) {
  return async (batch: Batch, keepalive: boolean): Promise<void> => {
    const res = await fetchFn(`${url}/rest/v1/rpc/track_events`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_visitor_id: batch.visitorId, p_session_id: batch.sessionId, p_events: batch.events }),
      keepalive,
    });
    if (!res.ok) throw new Error(`track_events failed: ${res.status}`);
  };
}
