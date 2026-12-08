// Wires the tracker to the page: the visit event, a heartbeat for "playing
// now", JavaScript and load errors, and sending on close. Visitors who ask
// not to be tracked (Global Privacy Control, Do Not Track, or ?notrack) and
// bots get a tracker that does nothing.

import { cleanMessage, describeClient, isBot, primaryLanguage, referrerHost, shortSource } from './describe';
import { createTracker, noopTracker, supabaseSender, type Tracker } from './tracker';
import type { PlayMode } from '../rarity';

const OPT_OUT_KEY = 'zillion.noTrack';
const HEARTBEAT_MS = 60_000;
/** Heartbeats per page load, so a tab left open all day stops counting. */
const MAX_HEARTBEATS = 120;

/** Turn tracking off on this device (the dashboard does this for its owner). */
export function optOut(storage: Pick<Storage, 'setItem'> = localStorage) {
  try {
    storage.setItem(OPT_OUT_KEY, '1');
  } catch {
    /* ignore */
  }
}

export function trackingAllowed(): boolean {
  try {
    const params = new URLSearchParams(location.search);
    if (params.has('notrack')) {
      optOut();
      return false;
    }
    if (params.has('track')) localStorage.removeItem(OPT_OUT_KEY);
    if (localStorage.getItem(OPT_OUT_KEY) === '1') return false;
  } catch {
    /* storage blocked: fall through */
  }
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (nav.globalPrivacyControl === true || nav.doNotTrack === '1') return false;
  return !isBot(navigator.userAgent) && !navigator.webdriver;
}

export interface InstallOptions {
  url: string;
  key: string;
  /** What the player is doing now, for the heartbeat. */
  currentMode?: () => PlayMode | undefined;
}

export function installAnalytics(opts: InstallOptions): Tracker {
  if (!trackingAllowed()) return noopTracker;

  let tracker: Tracker;
  try {
    tracker = createTracker({ send: supabaseSender(opts.url, opts.key), storage: localStorage });
  } catch {
    return noopTracker;
  }

  const sendVisit = () => {
    const nav = performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined;
    const loadMs = Math.round(nav && nav.loadEventEnd > 0 ? nav.loadEventEnd : performance.now());
    const client = describeClient(navigator.userAgent, navigator.maxTouchPoints ?? 0);
    const ref = referrerHost(document.referrer, location.hostname);
    tracker.track('visit', {
      ...client,
      lang: primaryLanguage(navigator.language),
      returning: tracker.returning,
      load_ms: Math.min(loadMs, 600_000),
      ...(ref ? { ref } : {}),
    });
  };
  if (document.readyState === 'complete') setTimeout(sendVisit, 0);
  else window.addEventListener('load', () => setTimeout(sendVisit, 0), { once: true });

  // Heartbeat while the tab is visible, for "playing now".
  let beats = 0;
  window.setInterval(() => {
    if (document.visibilityState !== 'visible' || beats >= MAX_HEARTBEATS) return;
    beats++;
    tracker.track('ping', undefined, opts.currentMode?.());
  }, HEARTBEAT_MS);

  window.addEventListener('error', (e: Event) => {
    if (e instanceof ErrorEvent) {
      tracker.track('error', {
        kind: 'js',
        msg: cleanMessage(e.error ?? e.message),
        src: shortSource(e.filename, e.lineno),
      });
      return;
    }
    // A script, stylesheet, image or sound that failed to load.
    const el = e.target as (HTMLElement & { src?: string; href?: string }) | null;
    if (el && el !== (window as unknown) && el.tagName) {
      tracker.track('error', {
        kind: 'load',
        msg: `${el.tagName.toLowerCase()} failed to load`,
        src: shortSource(el.src || el.href),
      });
    }
  }, true);

  window.addEventListener('unhandledrejection', (e) => {
    tracker.track('error', { kind: 'promise', msg: cleanMessage(e.reason) });
  });

  const closing = () => void tracker.flush(true);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') closing();
  });
  window.addEventListener('pagehide', closing);

  return tracker;
}
