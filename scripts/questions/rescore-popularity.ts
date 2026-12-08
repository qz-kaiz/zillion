// Re-scores "Popularity (data)" by judgment of what players would actually say.
//   npx tsx scripts/questions/rescore-popularity.ts          applies hand/popularity-*.txt to answers.csv
//   npx tsx scripts/questions/rescore-popularity.ts --report only prints unmatched names and what is left on top
//
// Each line of a popularity-*.txt file is
//   question-id :: best answer | next answer | ... :: answer to push down | ...
// Listed answers come first, in that order, scored on a Zipf curve. Everything
// else keeps its old data order below them (answers in the third part drop to
// about 1% of their old score). Rows with a Rarity pick are left alone, and
// changed rows get "Claude estimate" in Notes.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { ANSWERS_CSV, fromCsv, toCsv } from './sheet-io';
import { ANSWER_COLUMNS, type AnswerRow } from './sheet';

const HAND_DIR = 'scripts/questions/hand';
const NOTE = 'Claude estimate';

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
const keys = (s: string) => {
  const n = norm(s);
  return n.endsWith('s') ? [n, n.slice(0, -1)] : [n, `${n}s`];
};

const report = process.argv.includes('--report');
const rows = fromCsv<(typeof ANSWER_COLUMNS)[number]>(readFileSync(ANSWERS_CSV, 'utf8')) as Partial<AnswerRow>[];

const specs = new Map<string, { head: string[]; demote: string[] }>();
for (const f of readdirSync(HAND_DIR).filter((n) => /^popularity-.*\.txt$/.test(n)).sort((a, b) => Number(a.includes('extras')) - Number(b.includes('extras')) || a.localeCompare(b))) {
  for (const line of readFileSync(`${HAND_DIR}/${f}`, 'utf8').split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [id, head = '', demote = ''] = line.split('::').map((p) => p.trim());
    const list = (p: string) => p.split('|').map((x) => x.trim()).filter(Boolean);
    const prev = specs.get(id!);
    specs.set(id!, { head: [...(prev?.head ?? []), ...list(head)], demote: [...(prev?.demote ?? []), ...list(demote)] });
  }
}

let changed = 0;
for (const [id, spec] of specs) {
  const mine = rows.filter((r) => r['Question ID'] === id && r['Status'] !== 'Off');
  if (mine.length === 0) {
    console.warn(`no rows for ${id}`);
    continue;
  }
  const index = new Map<string, Partial<AnswerRow>>();
  for (const r of mine) for (const name of [r.Answer ?? '', ...(r.Aliases ?? '').split(',')]) for (const k of keys(name)) if (k && !index.has(k)) index.set(k, r);
  const find = (name: string) => keys(name).map((k) => index.get(k)).find(Boolean);

  const ordered: Partial<AnswerRow>[] = [];
  const missing: string[] = [];
  for (const name of spec.head) {
    const r = find(name);
    if (!r) missing.push(name);
    else if (!ordered.includes(r)) ordered.push(r);
  }
  const demoted = new Set<Partial<AnswerRow>>();
  for (const name of spec.demote) {
    const r = find(name);
    if (!r) missing.push(`(demote) ${name}`);
    else if (!ordered.includes(r)) demoted.add(r);
  }
  const rest = mine.filter((r) => !ordered.includes(r));
  const maxData = Math.max(1, ...rest.map((r) => Number(r['Popularity (data)']) || 0));
  const restScore = (r: Partial<AnswerRow>) => Math.max(1, ((Number(r['Popularity (data)']) || 0) / maxData) * 1e5 * (demoted.has(r) ? 0.01 : 1));
  const left = [...rest].sort((a, b) => restScore(b) - restScore(a));

  if (report) {
    console.log(`## ${id}: ${ordered.length}/${mine.length} listed${missing.length ? `; not found: ${missing.join(', ')}` : ''}`);
    console.log(`   next on top: ${left.slice(0, 12).map((r) => r.Answer).join(' | ')}`);
    continue;
  }
  ordered.forEach((r, i) => {
    if (r.Rarity) return;
    r['Popularity (data)'] = String(Math.round(1e9 / (i + 1) ** 0.9));
    r.Notes = r.Notes?.includes(NOTE) ? r.Notes : [r.Notes, NOTE].filter(Boolean).join('; ');
    changed++;
  });
  for (const r of rest) {
    if (r.Rarity) continue;
    r['Popularity (data)'] = String(Math.round(restScore(r)));
    if (demoted.has(r)) r.Notes = r.Notes?.includes(NOTE) ? r.Notes : [r.Notes, NOTE].filter(Boolean).join('; ');
    changed++;
  }
}
if (!report) {
  writeFileSync(ANSWERS_CSV, toCsv(ANSWER_COLUMNS, rows as Record<string, string | undefined>[]));
  console.log(`${changed} answer rows re-scored across ${specs.size} prompts`);
}
