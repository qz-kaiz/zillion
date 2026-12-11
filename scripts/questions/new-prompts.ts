// Adds the drafted prompts in scripts/questions/new/*.txt to the sheet CSVs
// (sheet-data/questions.csv and answers.csv) so `npm run sheet:import` builds
// them like any other sheet rows. Prompts already in the sheet are skipped.
//   npx tsx scripts/questions/new-prompts.ts [--check]
//
// File format (the file name is the genre id, optionally followed by a batch
// name: food.txt, or food.2026-12-09.txt for a later batch):
//   ## Name a capital city in Europe.        <- a new prompt
//   source: Wikipedia "List of national capitals"
//   family: World letter                     <- optional template family
//   =6                                       <- rating for the lines below (1-6, 6 = the 2-3 answers nearly everyone says)
//   Paris
//   Rome | Roma                              <- aliases after |
//   =1
//   !Vaduz                                   <- ! marks the one Pluto answer
// Popularity (data) is the hand weight for the rating, nudged down slightly by
// list order so answers keep the order written within a rating.

import { readdirSync, readFileSync } from 'node:fs';
import { GENRES, isGenreId } from '../../src/core/genre';
import { HAND_RATING_WEIGHTS } from '../../src/core/popularity';
import { questionId, slug } from './build-hand-rated';
import { readSheetFiles, writeSheetFiles } from './sheet-io';
import type { AnswerRow, QuestionRow } from './sheet';

export interface DraftAnswer {
  answer: string;
  aliases: string[];
  rating: number;
  pluto: boolean;
}

export interface DraftPrompt {
  genre: string;
  prompt: string;
  source: string;
  family: string;
  answers: DraftAnswer[];
}

export function parseDrafts(genre: string, text: string): DraftPrompt[] {
  const out: DraftPrompt[] = [];
  let cur: DraftPrompt | null = null;
  let rating = 3;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#!') || line.startsWith('//')) continue;
    if (line.startsWith('## ')) {
      cur = { genre, prompt: line.slice(3).trim(), source: 'claude-estimate', family: '', answers: [] };
      out.push(cur);
      rating = 3;
      continue;
    }
    if (!cur) continue;
    const meta = /^(source|family):\s*(.*)$/i.exec(line);
    if (meta) {
      if (meta[1]!.toLowerCase() === 'source') cur.source = meta[2]!.trim();
      else cur.family = meta[2]!.trim();
      continue;
    }
    if (/^=\d$/.test(line)) {
      rating = Number(line.slice(1));
      continue;
    }
    const pluto = line.startsWith('!');
    const [answer, aliases = ''] = line.replace(/^!/, '').split('|');
    cur.answers.push({
      answer: answer!.trim(),
      aliases: aliases.split(',').map((a) => a.trim()).filter(Boolean),
      rating,
      pluto,
    });
  }
  return out;
}

const GENRE_NAME = new Map<string, string>(GENRES.map((g) => [g.id, g.name]));

function main() {
  const check = process.argv.includes('--check');
  const dir = 'scripts/questions/new';
  const sheet = readSheetFiles();
  const existing = new Set(sheet.questions.map((r) => (r.ID ?? '').trim()));
  const existingPrompts = new Set(sheet.questions.map((r) => (r.Prompt ?? '').trim().toLowerCase()));
  let added = 0;
  const problems: string[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.txt')).sort()) {
    const [genre = '', batch] = file.replace(/\.txt$/, '').split('.');
    if (!isGenreId(genre)) throw new Error(`${file}: unknown genre`);
    for (const d of parseDrafts(genre, readFileSync(`${dir}/${file}`, 'utf8'))) {
      const id = questionId(genre, d.prompt);
      const seen = new Set<string>();
      for (const a of d.answers) {
        const k = slug(a.answer);
        if (seen.has(k)) problems.push(`${id}: "${a.answer}" listed twice`);
        seen.add(k);
      }
      if (d.answers.length < 15) problems.push(`${id}: only ${d.answers.length} answers`);
      if (d.answers.filter((a) => a.pluto).length !== 1) problems.push(`${id}: needs exactly one ! Pluto answer`);
      if (existing.has(id) || existingPrompts.has(d.prompt.toLowerCase())) continue;
      added++;
      const q: Partial<QuestionRow> = {
        ID: id,
        Genre: GENRE_NAME.get(genre)!,
        Prompt: d.prompt,
        Status: 'Live',
        'Time (sec)': '25',
        Source: d.source,
        Notes: `Claude estimate (${batch ? `${batch} batch` : 'Dec 8 overnight batch'})`,
        Family: d.family,
      };
      sheet.questions.push(q);
      d.answers.forEach((a, i) => {
        const w = HAND_RATING_WEIGHTS[Math.min(6, Math.max(1, a.rating)) - 1]!;
        const row: Partial<AnswerRow> = {
          'Question ID': id,
          Prompt: d.prompt,
          Answer: a.answer,
          Aliases: a.aliases.join(', '),
          Rarity: a.pluto ? 'Pluto' : '',
          'Popularity (data)': String(Math.round(w * 1000 * (1 - i * 0.001))),
          Notes: 'Claude estimate',
        };
        sheet.answers.push(row);
      });
    }
  }
  for (const p of problems) console.warn(`warning: ${p}`);
  console.log(`${added} new prompts${check ? ' (check only, nothing written)' : ''}`);
  if (!check) writeSheetFiles(sheet.questions, sheet.answers);
}

if (process.argv[1]?.endsWith('new-prompts.ts')) main();
