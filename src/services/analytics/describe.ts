// Pure helpers that turn browser facts into coarse, non-identifying labels.
// No user agent string, URL query or id ever leaves these functions whole.

export type Device = 'mobile' | 'tablet' | 'desktop';

export interface ClientInfo {
  device: Device;
  browser: string;
  os: string;
}

/** Crawlers, link previews and headless browsers are not counted. */
export function isBot(ua: string): boolean {
  return /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|facebookexternalhit|embedly|quora link/i.test(ua);
}

/**
 * Device type, browser family and OS family from a user agent string.
 * `touchPoints` tells iPads (which claim to be Macs) apart from Macs.
 */
export function describeClient(ua: string, touchPoints = 0): ClientInfo {
  const ipadAsMac = /Macintosh/.test(ua) && touchPoints > 1;

  let device: Device = 'desktop';
  if (ipadAsMac || /iPad|Tablet|PlayBook|Silk|Kindle/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) {
    device = 'tablet';
  } else if (/Mobi|iPhone|iPod|Android|Windows Phone/i.test(ua)) {
    device = 'mobile';
  }

  let browser = 'Other';
  if (/Edg(e|A|iOS)?\//.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/.test(ua)) browser = 'Opera';
  else if (/SamsungBrowser\//.test(ua)) browser = 'Samsung Internet';
  else if (/Firefox\/|FxiOS\//.test(ua)) browser = 'Firefox';
  else if (/Chrome\/|CriOS\//.test(ua)) browser = 'Chrome';
  else if (/Safari\//.test(ua) && /Version\//.test(ua)) browser = 'Safari';

  let os = 'Other';
  if (ipadAsMac || /iPhone|iPad|iPod/.test(ua)) os = 'iOS';
  else if (/Android/.test(ua)) os = 'Android';
  else if (/CrOS/.test(ua)) os = 'ChromeOS';
  else if (/Windows/.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/.test(ua)) os = 'macOS';
  else if (/Linux/.test(ua)) os = 'Linux';

  return { device, browser, os };
}

/** The referring site's host name, 'direct' for none, or null for our own site. */
export function referrerHost(referrer: string, ownHost: string): string | null {
  if (!referrer) return 'direct';
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, '').toLowerCase();
    if (!host) return 'direct';
    return host === ownHost.replace(/^www\./, '').toLowerCase() ? null : host.slice(0, 64);
  } catch {
    return 'other';
  }
}

/** Primary language subtag, e.g. 'en' from 'en-GB'. */
export function primaryLanguage(lang: string | undefined): string {
  const m = /^[a-z]{2,3}/i.exec(lang ?? '');
  return m ? m[0].toLowerCase() : 'unknown';
}

/**
 * Strip anything that could identify a person or be long noise from an error
 * message: URL queries and fragments, emails, uuids, long numbers. Capped length.
 */
export function cleanMessage(msg: unknown, max = 160): string {
  let s = typeof msg === 'string' ? msg : msg instanceof Error ? `${msg.name}: ${msg.message}` : String(msg ?? '');
  s = s
    .replace(/(https?:\/\/[^\s?#'")]+)[?#][^\s'")]*/g, '$1')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[id]')
    .replace(/\b(?:eyJ|sb_)[\w.-]{10,}/g, '[token]')
    .replace(/\d{6,}/g, '[n]')
    .replace(/\s+/g, ' ')
    .trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/** 'app-1a2b.js:12' from a full script URL and line number. */
export function shortSource(file: string | undefined, line?: number): string {
  if (!file) return '';
  const name = file.split(/[?#]/)[0]!.split('/').pop() ?? '';
  return `${name.slice(0, 60)}${line ? `:${line}` : ''}`;
}
