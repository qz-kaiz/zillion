// Turns cached question data into the genre JSON files the game loads.
// Offline: reads scripts/questions/cache/<id>.json for every spec. Questions
// whose cache is missing are skipped with a warning. Hand-rated questions from
// scripts/questions/hand/ (tag source:hand-rated) are kept untouched.
// Run with: npm run questions:build
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { GENRES } from '../../src/core/genre';
import type { Question, ValidAnswer } from '../../src/core/model';
import { handRatingToPopularity } from '../../src/core/popularity';
import { slug } from './build-hand-rated';
import { allSpecs } from './specs';
import type { CacheFile, QuestionSpec } from './spec';

const CACHE = 'scripts/questions/cache';
const norm = (s: string) =>
  s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const capitalize = (s: string) => (s[0] ?? '').toUpperCase() + s.slice(1);

export function questionFromCache(spec: QuestionSpec, cache: CacheFile): Question {
  const validAnswers: ValidAnswer[] = [];
  const owner = new Map<string, string>();
  for (const a of cache.answers) {
    const canonical = spec.popularity === 'frequency' ? capitalize(a.name) : a.name;
    let id = slug(canonical) || slug(a.name) || `a${validAnswers.length}`;
    for (let n = 2; validAnswers.some((v) => v.id === id); n++) id = `${slug(canonical)}-${n}`;
    // A spelling may belong to one answer only: first answer wins.
    if (owner.has(norm(canonical))) continue;
    const aliases = a.aliases.filter((s) => !owner.has(norm(s)) && norm(s) !== norm(canonical));
    for (const s of [canonical, ...aliases]) owner.set(norm(s), id);
    const popularity =
      a.popularity === null ? undefined : spec.popularity === 'hand' ? handRatingToPopularity(a.popularity) : a.popularity;
    validAnswers.push({ id, canonical, aliases, ...(popularity === undefined ? {} : { popularity }) });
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
