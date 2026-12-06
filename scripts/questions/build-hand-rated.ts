// Builds questions from hand-rated answer sheets (scripts/questions/hand/<genre>.csv).
// Columns: prompt, answer, aliases (comma separated), rating (1-5, 5 = most players say it;
// 6 = one of the two or three answers nearly everyone gives first).
// Each prompt becomes one question in src/content/genres/<genre>.json; questions
// in that file that don't come from the sheet are kept as they are.
// Run with: npm run build:hand -- local
import { readFileSync, writeFileSync } from 'node:fs';
import type { Question, ValidAnswer } from '../../src/core/model';
import { handRatingToPopularity } from '../../src/core/popularity';


const TIME_LIMIT_SEC = 25;

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

export const slug = (s: string) =>
  s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Question id from a prompt: "Name a class you can take at Punahou" -> "local-class-you-can-take-at-punahou". */
export function questionId(genre: string, prompt: string): string {
  return `${genre}-${slug(prompt.replace(/^name (a|an|one of the|something)\s+/i, ''))}`;
}

export function questionsFromSheet(genre: string, csv: string): Question[] {
  const [header, ...rows] = parseCsv(csv);
  const col = (name: string) => header!.findIndex((h) => h.trim().toLowerCase() === name);
  const [p, a, al, r] = ['prompt', 'answer', 'aliases', 'rating'].map(col) as [number, number, number, number];
  const byPrompt = new Map<string, ValidAnswer[]>();
  for (const row of rows) {
    const prompt = row[p]?.trim();
    const answer = row[a]?.trim();
    if (!prompt || !answer) continue;
    const list = byPrompt.get(prompt) ?? [];
    let id = slug(answer);
    for (let n = 2; list.some((x) => x.id === id); n++) id = `${slug(answer)}-${n}`;
    list.push({
      id,
      canonical: answer,
      aliases: (row[al] ?? '').split(',').map((s) => s.trim()).filter((s) => s && s !== answer),
      popularity: handRatingToPopularity(Number(row[r]) || 3),
    });
    byPrompt.set(prompt, list);
  }
  return [...byPrompt].map(([prompt, validAnswers]) => ({
    id: questionId(genre, prompt),
    prompt: /[.?!]$/.test(prompt) ? prompt : `${prompt}.`,
    tags: [`genre:${genre}`, 'source:hand-rated'],
    timeLimitSec: TIME_LIMIT_SEC,
    validAnswers,
  }));
}

function main() {
  const genre = process.argv[2];
  if (!genre) {
    console.error('usage: npm run build:hand -- <genre>');
    process.exitCode = 1;
    return;
  }
  const sheet = readFileSync(`scripts/questions/hand/${genre}.csv`, 'utf8');
  const path = `src/content/genres/${genre}.json`;
  const file = JSON.parse(readFileSync(path, 'utf8')) as { genre: string; questions: Question[] };
  const built = questionsFromSheet(genre, sheet);
  const builtIds = new Set(built.map((q) => q.id));
  const kept = file.questions.filter((q) => !builtIds.has(q.id) && !q.tags.includes('source:hand-rated'));
  file.questions = [...kept, ...built];
  writeFileSync(path, `${JSON.stringify(file, null, 2)}\n`);
  for (const q of built) console.log(`${q.id}: ${q.validAnswers.length} answers`);
}

if (process.argv[1]?.includes('build-hand-rated')) main();
