import { describe, expect, it } from 'vitest';
import type { Question } from '../src/core/model';
import { createGameSession } from '../src/core/session';
import type { PartyState } from '../src/core/party';
import {
  cleanMessage,
  describeClient,
  isBot,
  primaryLanguage,
  referrerHost,
  shortSource,
} from '../src/services/analytics/describe';
import { GameEvents } from '../src/services/analytics/gameEvents';
import {
  createTracker,
  MAX_BATCH,
  MAX_ERRORS_PER_SESSION,
  SESSION_IDLE_MS,
  type Batch,
  type EventName,
  type EventProps,
  type Tracker,
} from '../src/services/analytics/tracker';

const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  ipadOs: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  pixel: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  androidTab: 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  firefoxLinux: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
  chromeiOS: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1',
  googlebot: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
};

describe('describeClient', () => {
  it('labels common devices, browsers and systems', () => {
    expect(describeClient(UA.iphone)).toEqual({ device: 'mobile', browser: 'Safari', os: 'iOS' });
    expect(describeClient(UA.ipadOs, 5)).toEqual({ device: 'tablet', browser: 'Safari', os: 'iOS' });
    expect(describeClient(UA.ipadOs, 0)).toEqual({ device: 'desktop', browser: 'Safari', os: 'macOS' });
    expect(describeClient(UA.pixel)).toEqual({ device: 'mobile', browser: 'Chrome', os: 'Android' });
    expect(describeClient(UA.androidTab)).toEqual({ device: 'tablet', browser: 'Chrome', os: 'Android' });
    expect(describeClient(UA.samsung).browser).toBe('Samsung Internet');
    expect(describeClient(UA.edge)).toEqual({ device: 'desktop', browser: 'Edge', os: 'Windows' });
    expect(describeClient(UA.firefoxLinux)).toEqual({ device: 'desktop', browser: 'Firefox', os: 'Linux' });
    expect(describeClient(UA.chromeiOS)).toEqual({ device: 'mobile', browser: 'Chrome', os: 'iOS' });
  });

  it('spots bots', () => {
    expect(isBot(UA.googlebot)).toBe(true);
    expect(isBot(UA.iphone)).toBe(false);
  });
});

describe('privacy helpers', () => {
  it('keeps only the referring host and hides our own site', () => {
    expect(referrerHost('', 'qz-kaiz.github.io')).toBe('direct');
    expect(referrerHost('https://www.reddit.com/r/trivia/comments/abc?utm=x', 'qz-kaiz.github.io')).toBe('reddit.com');
    expect(referrerHost('https://qz-kaiz.github.io/zillion/', 'qz-kaiz.github.io')).toBeNull();
    expect(referrerHost('not a url', 'x')).toBe('other');
  });

  it('strips queries, emails, ids, tokens and long numbers from messages', () => {
    const msg = cleanMessage(
      'Failed https://x.supabase.co/rest/v1/rpc?apikey=secret for a@b.com id 0b7c2a1e-1111-4222-8333-123456789abc token sb_publishable_ABCDEFGHIJKL 1234567',
    );
    expect(msg).not.toMatch(/secret|a@b\.com|0b7c2a1e|ABCDEFGHIJKL|1234567/);
    expect(msg).toContain('https://x.supabase.co/rest/v1/rpc');
    expect(cleanMessage(new TypeError('x is null'))).toBe('TypeError: x is null');
    expect(cleanMessage('a'.repeat(500)).length).toBe(160);
  });

  it('shortens sources and languages', () => {
    expect(shortSource('https://qz-kaiz.github.io/zillion/assets/main-abc.js?v=1', 12)).toBe('main-abc.js:12');
    expect(shortSource(undefined)).toBe('');
    expect(primaryLanguage('en-GB')).toBe('en');
    expect(primaryLanguage(undefined)).toBe('unknown');
  });
});

function memStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

function setupTracker(storage = memStorage(), start = 1_000_000) {
  let now = start;
  let n = 0;
  const sent: Batch[] = [];
  const timers: (() => void)[] = [];
  const tracker = createTracker({
    send: async (b) => void sent.push(b),
    storage,
    now: () => now,
    newId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    setTimer: (fn) => void timers.push(fn),
  });
  return { tracker, sent, timers, storage, advance: (ms: number) => (now += ms) };
}

describe('tracker', () => {
  it('batches events and sends them with the visitor and session ids', async () => {
    const { tracker, sent, timers } = setupTracker();
    expect(tracker.returning).toBe(false);
    tracker.track('visit', { device: 'mobile' });
    tracker.track('round_start', undefined, 'solo');
    expect(timers).toHaveLength(1);
    await tracker.flush();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.visitorId).toBe(tracker.visitorId);
    expect(sent[0]!.events).toEqual([{ name: 'visit', props: { device: 'mobile' } }, { name: 'round_start', mode: 'solo' }]);
  });

  it('splits big queues into batches the server accepts', async () => {
    const { tracker, sent } = setupTracker();
    for (let i = 0; i < MAX_BATCH + 5; i++) tracker.track('ping');
    await tracker.flush();
    expect(sent.map((b) => b.events.length)).toEqual([MAX_BATCH, 5]);
  });

  it('remembers the visitor and starts a new session after 30 quiet minutes', () => {
    const storage = memStorage();
    const first = setupTracker(storage).tracker;
    const again = setupTracker(storage, 1_000_000 + 60_000).tracker;
    expect(again.returning).toBe(true);
    expect(again.visitorId).toBe(first.visitorId);
    expect(again.sessionId).toBe(first.sessionId);
    const later = setupTracker(storage, 1_000_000 + 60_000 + SESSION_IDLE_MS).tracker;
    expect(later.visitorId).toBe(first.visitorId);
    expect(later.sessionId).not.toBe(first.sessionId);
  });

  it('ignores corrupt storage', () => {
    const storage = memStorage();
    storage.setItem('zillion.analytics', '{"visitorId":"nope"}');
    expect(setupTracker(storage).tracker.returning).toBe(false);
  });

  it('caps repeated and runaway errors', async () => {
    const { tracker, sent } = setupTracker();
    for (let i = 0; i < 10; i++) tracker.track('error', { msg: 'same' });
    for (let i = 0; i < 100; i++) tracker.track('error', { msg: `e${i}` });
    await tracker.flush();
    const errors = sent.flatMap((b) => b.events);
    expect(errors.filter((e) => e.props?.msg === 'same')).toHaveLength(3);
    expect(errors).toHaveLength(MAX_ERRORS_PER_SESSION);
  });

  it('never throws when sending fails', async () => {
    const tracker = createTracker({
      send: async () => {
        throw new Error('offline');
      },
      storage: memStorage(),
      setTimer: () => {},
    });
    tracker.track('visit');
    await expect(tracker.flush()).resolves.toBeUndefined();
  });
});

function recorder() {
  const events: { name: EventName; props?: EventProps; mode?: string }[] = [];
  const tracker: Tracker = {
    track: (name, props, mode) => void events.push({ name, props, mode }),
    flush: async () => {},
    returning: false,
    visitorId: 'v',
    sessionId: 's',
  };
  return { tracker, events };
}

const qs: Question[] = [
  { id: 'q1', prompt: 'Color', tags: [], timeLimitSec: 25, validAnswers: [{ id: 'red', canonical: 'Red', aliases: [] }] },
  { id: 'q2', prompt: 'Planet', tags: [], timeLimitSec: 25, validAnswers: [{ id: 'mars', canonical: 'Mars', aliases: [] }] },
];

describe('GameEvents', () => {
  const session = () =>
    createGameSession({ id: 'p', displayName: 'P' }, ['q1', 'q2'], {
      questions: qs,
      rarity: { getStats: async (id) => ({ questionId: id, counts: {}, total: 0 }) },
      clock: () => 0,
    });

  it('reports a round from start to finish', async () => {
    const { tracker, events } = recorder();
    const g = new GameEvents(tracker);
    const s = g.watchSession(session(), 'solo');
    s.start();
    expect(g.currentMode()).toBe('solo');
    await s.submit('red');
    s.next();
    await s.submit('');
    expect(events.map((e) => e.name)).toEqual(['round_start', 'round_end']);
    expect(events[1]!.props).toMatchObject({ valid: 1, blank: 1, questions: 2 });
    expect(events[1]!.mode).toBe('solo');
    g.quitOpenRound();
    expect(events).toHaveLength(2);
  });

  it('reports a round left part way', async () => {
    const { tracker, events } = recorder();
    const g = new GameEvents(tracker);
    const s = g.watchSession(session());
    s.start();
    await s.attempt('red');
    g.quitOpenRound();
    expect(events.at(-1)).toMatchObject({ name: 'round_quit', props: { answered: 1 } });
  });

  it('reports party rooms and games once, from the host', () => {
    const { tracker, events } = recorder();
    const g = new GameEvents(tracker);
    let emit!: (v: { state: PartyState | null; me: string; isHost: boolean; error: string | null }) => void;
    g.watchParty((cb) => (emit = cb));
    expect(g.currentMode()).toBe('party');
    const state = (phase: PartyState['phase'], hostId = 'me') =>
      ({
        roomCode: 'ABCD',
        hostId,
        phase,
        settings: { mode: 'hearts' },
        players: [{ spectator: false }, { spectator: false }, { spectator: true }],
      }) as unknown as PartyState;
    emit({ state: state('lobby'), me: 'me', isHost: true, error: null });
    emit({ state: state('lobby'), me: 'me', isHost: true, error: null });
    emit({ state: state('playing'), me: 'me', isHost: true, error: null });
    emit({ state: state('finished'), me: 'me', isHost: true, error: null });
    emit({ state: state('finished'), me: 'me', isHost: true, error: 'Lost connection' });
    expect(events.map((e) => e.name)).toEqual(['party_create', 'party_start', 'party_end', 'backend_error']);
    expect(events[1]!.props).toMatchObject({ room: 'ABCD', players: 2 });

    const guest = recorder();
    const g2 = new GameEvents(guest.tracker);
    g2.watchParty((cb) => (emit = cb));
    emit({ state: state('lobby', 'host'), me: 'me', isHost: false, error: null });
    emit({ state: state('playing', 'host'), me: 'me', isHost: false, error: null });
    expect(guest.events.map((e) => e.name)).toEqual(['party_join']);
    g2.leftParty();
    expect(g2.currentMode()).toBeUndefined();
  });
});
