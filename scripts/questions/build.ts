// Turns cached question data into the genre JSON files the game loads.
// Offline: reads scripts/questions/cache/<id>.json for every spec. Questions
// whose cache is missing are skipped with a warning. Hand-rated questions from
// scripts/questions/hand/ (tag source:hand-rated) are kept untouched.
// Run with: npm run questions:build
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { GENRES } from '../../src/core/genre';
import type { Question, ValidAnswer } from '../../src/core/model';
import { compactKey, keyVariants } from '../../src/core/normalize';
import { handRatingToPopularity } from '../../src/core/popularity';
import { slug } from './build-hand-rated';
import { allSpecs } from './specs';
import type { CacheFile, QuestionSpec } from './spec';

const CACHE = 'scripts/questions/cache';
const compact = (s: string) => compactKey(s);

const capitalize = (s: string) => (s[0] ?? '').toUpperCase() + s.slice(1);

export function questionFromCache(spec: QuestionSpec, cache: CacheFile): Question {
  const validAnswers: ValidAnswer[] = [];
  const owner = new Map<string, string>();
  const byWiki = new Map<string, ValidAnswer>();
  // Spellings compare without spaces and with plural endings stripped, as the
  // in-game matcher does, so "Lau lau" or "Malasadas" can't become a second answer.
  const owned = (s: string) => keyVariants(compact(s)).some((k) => owner.has(k));
  for (const a of cache.answers) {
    const canonical = spec.popularity === 'frequency' ? capitalize(a.name) : a.name;
    // Two names for the same Wikipedia article are one answer: the later one becomes an alias.
    const same = a.wiki && !a.flag ? byWiki.get(a.wiki) : undefined;
    if (same) {
      for (const s of [canonical, ...a.aliases]) {
        if (owned(s)) continue;
        same.aliases.push(s);
        owner.set(compact(s), same.id);
      }
      continue;
    }
    let id = slug(canonical) || slug(a.name) || `a${validAnswers.length}`;
    for (let n = 2; validAnswers.some((v) => v.id === id); n++) id = `${slug(canonical)}-${n}`;
    // A spelling may belong to one answer only: first answer wins.
    if (owned(canonical)) continue;
    const aliases = a.aliases.filter((s) => !owned(s) && compact(s) !== compact(canonical));
    for (const s of [canonical, ...aliases]) owner.set(compact(s), id);
    const popularity =
      a.popularity === null ? undefined : spec.popularity === 'hand' ? handRatingToPopularity(a.popularity) : a.popularity;
    const v: ValidAnswer = { id, canonical, aliases, ...(popularity === undefined ? {} : { popularity }) };
    validAnswers.push(v);
    if (a.wiki && !a.flag) byWiki.set(a.wiki, v);
  }
  return {
    id: spec.id,
    prompt: spec.prompt,
    tags: [`genre:${spec.genre}`, `source:${spec.popularity}`],
    timeLimitSec: spec.timeLimitSec ?? 25,
    validAnswers,
  };
}

function main() {
  const built = new Map<string, Question[]>();
  let missing = 0;
  for (const spec of allSpecs) {
    const path = `${CACHE}/${spec.id}.json`;
    if (!existsSync(path)) {
      console.warn(`skip ${spec.id}: no cache yet (run the Question data action)`);
      missing++;
      continue;
    }
    const q = questionFromCache(spec, JSON.parse(readFileSync(path, 'utf8')) as CacheFile);
    built.set(spec.genre, [...(built.get(spec.genre) ?? []), q]);
  }
  for (const { id: genre } of GENRES) {
    const path = `src/content/genres/${genre}.json`;
    const file = JSON.parse(readFileSync(path, 'utf8')) as { genre: string; questions: Question[] };
    const hand = file.questions.filter((q) => q.tags.includes('source:hand-rated'));
    file.questions = [...(built.get(genre) ?? []), ...hand];
    writeFileSync(path, `${JSON.stringify(file, null, 2)}\n`);
    console.log(`${genre}: ${file.questions.length} questions`);
  }
  if (missing) console.warn(`${missing} questions skipped for lack of data`);
}

if (process.argv[1]?.includes('build.ts')) main();
