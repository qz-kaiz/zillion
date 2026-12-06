// Fetches answers and popularity for every question spec and writes one cache
// file per question to scripts/questions/cache/. Needs internet access to
// Wikipedia, Wikidata and Datamuse, so it runs in the "Question data" GitHub
// Action. Run with: npm run questions:fetch [-- <question id> ...]
import { mkdirSync, writeFileSync } from 'node:fs';
import { allSpecs } from './specs';
import { parseAnswer, type CacheFile, type CachedAnswer, type QuestionSpec } from './spec';

const UA = 'ZillionTriviaQuestionBuilder/1.0 (private trivia game; https://github.com/qz-kaiz/zillion)';
const CACHE = 'scripts/questions/cache';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Minimum gap between requests to one host, to stay under rate limits. */
const GAP_MS: Record<string, number> = { 'en.wikipedia.org': 1200, 'query.wikidata.org': 2000, 'api.datamuse.com': 120 };
const lastCall = new Map<string, number>();

async function getJson(url: string, init: RequestInit = {}): Promise<unknown> {
  const host = new URL(url).host;
  for (let attempt = 1; ; attempt++) {
    const wait = (lastCall.get(host) ?? 0) + (GAP_MS[host] ?? 200) - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall.set(host, Date.now());
    const res = await fetch(url, { ...init, headers: { 'User-Agent': UA, Accept: 'application/json', ...init.headers } });
    if (res.ok) return res.json();
    if (attempt >= 7 || (res.status < 500 && res.status !== 429)) {
      throw new Error(`${res.status} ${res.statusText} for ${url.slice(0, 200)}`);
    }
    const retryAfter = Number(res.headers.get('retry-after'));
    await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 5000 * attempt);
  }
}

interface WikiPage {
  title: string;
  missing?: boolean;
  pageviews?: Record<string, number | null>;
  pageprops?: { disambiguation?: string };
}
interface WikiQuery {
  query?: {
    normalized?: { from: string; to: string }[];
    redirects?: { from: string; to: string }[];
    pages?: WikiPage[];
  };
  continue?: Record<string, string>;
}

/** Sum of daily pageviews over 60 days for each title, following redirects. */
export async function pageviews(titles: string[]): Promise<Map<string, { title: string; views: number | null; flag?: CachedAnswer['flag'] }>> {
  const out = new Map<string, { title: string; views: number | null; flag?: CachedAnswer['flag'] }>();
  const unique = [...new Set(titles)];
  for (let i = 0; i < unique.length; i += 50) {
    const batch = unique.slice(i, i + 50);
    const pages = new Map<string, WikiPage>();
    const rename = new Map<string, string>();
    let cont: Record<string, string> = {};
    do {
      const params = new URLSearchParams({
        action: 'query', format: 'json', formatversion: '2', redirects: '1',
        prop: 'pageviews|pageprops', ppprop: 'disambiguation', pvipdays: '60',
        titles: batch.join('|'), ...cont,
      });
      const data = (await getJson(`https://en.wikipedia.org/w/api.php?${params}`)) as WikiQuery;
      for (const n of [...(data.query?.normalized ?? []), ...(data.query?.redirects ?? [])]) rename.set(n.from, n.to);
      for (const p of data.query?.pages ?? []) {
        const prev = pages.get(p.title);
        pages.set(p.title, { ...prev, ...p, pageviews: { ...prev?.pageviews, ...p.pageviews } });
      }
      cont = data.continue ?? {};
      delete cont.continue;
    } while (Object.keys(cont).length);
    for (const t of batch) {
      let title = t;
      for (let hops = 0; rename.has(title) && hops < 4; hops++) title = rename.get(title)!;
      const p = pages.get(title);
      if (!p || p.missing) out.set(t, { title, views: null, flag: 'missing-page' });
      else if (p.pageprops?.disambiguation !== undefined) out.set(t, { title, views: null, flag: 'disambiguation' });
      else {
        const views = Object.values(p.pageviews ?? {}).reduce<number>((a, b) => a + (b ?? 0), 0);
        out.set(t, views > 0 ? { title, views } : { title, views: null, flag: 'no-views' });
      }
    }
  }
  return out;
}

interface DatamuseWord { word: string; tags?: string[] }

const freqOf = (w: DatamuseWord) => Number(w.tags?.find((t) => t.startsWith('f:'))?.slice(2) ?? 0);

/** Word frequency (per million) for each word, via Datamuse. */
async function frequencies(words: string[]): Promise<Map<string, number | null>> {
  const out = new Map<string, number | null>();
  for (const w of new Set(words)) {
    const data = (await getJson(`https://api.datamuse.com/words?sp=${encodeURIComponent(w.toLowerCase())}&md=f&max=1`)) as DatamuseWord[];
    const hit = data.find((d) => d.word.toLowerCase() === w.toLowerCase());
    out.set(w, hit ? freqOf(hit) || null : null);
  }
  return out;
}

interface SparqlResult { results: { bindings: Record<string, { value: string }>[] } }

async function wikidataAnswers(sparql: string): Promise<{ name: string; wiki: string | null }[]> {
  const data = (await getJson(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`)) as SparqlResult;
  const seen = new Set<string>();
  const out: { name: string; wiki: string | null }[] = [];
  for (const b of data.results.bindings) {
    const name = b.itemLabel?.value;
    if (!name || /^Q\d+$/.test(name) || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const url = b.article?.value;
    out.push({ name, wiki: url ? decodeURIComponent(url.split('/wiki/')[1]!).replace(/_/g, ' ') : null });
  }
  return out;
}

export async function fetchSpec(spec: QuestionSpec): Promise<CacheFile> {
  let answers: CachedAnswer[] = [];
  const ratings = new Map<string, number | null>();
  for (const entry of spec.answers ?? []) {
    const a = parseAnswer(entry, spec.wikiSuffix);
    ratings.set(a.name, a.rating);
    answers.push({ name: a.name, aliases: a.aliases, wiki: a.wiki, popularity: null });
  }
  if (spec.wikidata) {
    for (const a of await wikidataAnswers(spec.wikidata)) {
      if (!answers.some((x) => x.name.toLowerCase() === a.name.toLowerCase())) {
        answers.push({ name: a.name, aliases: [], wiki: a.wiki ?? `${a.name}${spec.wikiSuffix ?? ''}`, popularity: null });
      }
    }
  }
  if (spec.datamuse) {
    const { query, minFrequency, max = 1000 } = spec.datamuse;
    const words = (await getJson(`https://api.datamuse.com/words?${query}&md=f&max=${max}`)) as DatamuseWord[];
    for (const w of words) {
      const f = freqOf(w);
      if (f >= minFrequency && /^[a-z]+$/.test(w.word) && !answers.some((x) => x.name.toLowerCase() === w.word)) {
        answers.push({ name: w.word, aliases: [], wiki: null, popularity: f });
      }
    }
  }

  if (spec.popularity === 'hand') {
    answers = answers.map((a) => ({ ...a, wiki: null, popularity: ratings.get(a.name) ?? null }));
  } else if (spec.popularity === 'frequency') {
    const need = answers.filter((a) => a.popularity === null).map((a) => a.name);
    const freq = await frequencies(need);
    answers = answers.map((a) =>
      a.popularity !== null ? { ...a, wiki: null } : { ...a, wiki: null, popularity: freq.get(a.name) ?? null, ...(freq.get(a.name) ? {} : { flag: 'no-frequency' as const }) },
    );
  } else {
    const views = await pageviews(answers.map((a) => a.wiki).filter((w): w is string => !!w));
    answers = answers.map((a) => {
      const v = a.wiki ? views.get(a.wiki) : undefined;
      if (!v) return { ...a, flag: 'missing-page' as const };
      return { ...a, wiki: v.title, popularity: v.views, ...(v.flag ? { flag: v.flag } : {}) };
    });
  }
  return { id: spec.id, fetchedAt: new Date().toISOString(), popularity: spec.popularity, answers };
}

async function main() {
  const only = new Set(process.argv.slice(2));
  mkdirSync(CACHE, { recursive: true });
  let failed = 0;
  for (const spec of allSpecs) {
    if (only.size && !only.has(spec.id)) continue;
    try {
      const file = await fetchSpec(spec);
      writeFileSync(`${CACHE}/${spec.id}.json`, `${JSON.stringify(file, null, 1)}\n`);
      const flagged = file.answers.filter((a) => a.flag).length;
      console.log(`${spec.id}: ${file.answers.length} answers${flagged ? `, ${flagged} flagged` : ''}`);
    } catch (err) {
      failed++;
      console.error(`${spec.id}: FAILED ${(err as Error).message}`);
    }
  }
  // Keep what worked: the build skips questions without a cache file.
  if (failed) console.error(`${failed} questions failed; rerun the action to retry them`);
  if (failed > allSpecs.length / 2) process.exitCode = 1;
}

if (process.argv[1]?.includes('fetch')) void main();
