// Builds the genre JSON the game loads from the question sheet.
//   npm run sheet:import             reads scripts/questions/sheet-data/*.csv
//   npm run sheet:import -- --google downloads the Google Sheet named in sheet-data/google.json first
//   npm run sheet:import -- --check  reports problems and changes nothing
// Also refreshes the sheet's estimate and flag columns in the CSV files, so
// they can be pasted back into the Google Sheet.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { GENRES } from '../../src/core/genre';
import { dailyKey, shiftKey } from '../../src/core/daily';
import type { Question } from '../../src/core/model';
import { fromSheet, refreshComputed } from './sheet';
import { GOOGLE_JSON, fetchGoogleSheet, readSheetFiles, writeSheetFiles } from './sheet-io';

async function main() {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  let sheet;
  if (args.includes('--google')) {
    if (!existsSync(GOOGLE_JSON)) throw new Error(`${GOOGLE_JSON} is missing`);
    sheet = await fetchGoogleSheet(JSON.parse(readFileSync(GOOGLE_JSON, 'utf8')));
  } else {
    sheet = readSheetFiles();
  }
  const { genres, warnings, errors } = fromSheet(sheet.questions, sheet.answers);
  for (const w of warnings) console.warn(`warning: ${w}`);
  for (const e of errors) console.error(`error: ${e}`);
  if (errors.length) {
    process.exitCode = 1;
    console.error(`${errors.length} errors: nothing written`);
    return;
  }
  // New prompts join Daily Zillion from tomorrow, so today's set can't change.
  const tomorrow = shiftKey(dailyKey(Date.now()), 1);
  const before = existingDailyFrom();
  const built: Question[] = [];
  for (const { id } of GENRES) {
    const questions = (genres.get(id) ?? []).map((q) => {
      if (!before.has(q.id)) return { ...q, dailyFrom: tomorrow };
      const from = before.get(q.id);
      return from ? { ...q, dailyFrom: from } : q;
    });
    built.push(...questions);
    console.log(`${id}: ${questions.length} questions, ${questions.reduce((n, q) => n + q.validAnswers.length, 0)} answers`);
    if (questions.length === 0) console.warn(`warning: ${id} has no live questions; rounds will skip it`);
    if (!check) writeFileSync(`src/content/genres/${id}.json`, `${JSON.stringify({ genre: id, questions }, null, 2)}\n`);
  }
  if (check) return;
  refreshComputed(sheet.questions, sheet.answers, built);
  writeSheetFiles(sheet.questions, sheet.answers);
  console.log(`${built.length} live questions written to src/content/genres/`);
}

/** Question id -> its dailyFrom ('' when it has none) for every question built before. */
function existingDailyFrom(): Map<string, string> {
  const out = new Map<string, string>();
  for (const { id } of GENRES) {
    const file = `src/content/genres/${id}.json`;
    if (!existsSync(file)) continue;
    const { questions } = JSON.parse(readFileSync(file, 'utf8')) as { questions: Question[] };
    for (const q of questions) out.set(q.id, q.dailyFrom ?? '');
  }
  return out;
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
