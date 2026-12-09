// The question sheet: the whole question bank as two tables an editor can work
// on in Google Sheets (Questions and Answers), and the conversion back into
// the genre JSON the game loads. Pure functions, no I/O; sheet-export.ts and
// sheet-import.ts do the reading and writing.
//
// An answer's planet comes from, in order (see src/core/bands.ts):
//   1. Rarity: a planet the editor picked (Moon ... Pluto), kept as
//      ValidAnswer.planet. One Pluto pick per question names its Pluto answer.
//   2. Popularity (data): a raw score (pageviews, word frequency or a hand
//      rating weight). The game ranks a prompt's answers by it and deals them
//      into planet bands: 30% Moon, 10% Mercury, 40% Venus to Saturn, 20%
//      Uranus and Neptune.
//   3. Neither: ranked last.

import { GENRES, genreOf, isGenreId, type GenreId } from '../../src/core/genre';
import type { Question, ValidAnswer } from '../../src/core/model';
import { normalize } from '../../src/core/normalize';
import { bandedPlanets } from '../../src/core/bands';
import { hasPopularity } from '../../src/core/popularity';
import { DESTINATIONS, designatedPluto, type DestinationId } from '../../src/core/scoring';
import { questionId, slug } from './build-hand-rated';

export const QUESTION_COLUMNS = [
  'ID',
  'Genre',
  'Prompt',
  'Status',
  'Time (sec)',
  'Source',
  'Answers',
  'Rarities picked',
  'Moon answers (est)',
  'Pluto answer',
  'Neptune answers (est)',
  'Flags',
  'Similar prompts',
  'Notes',
  // Template prompts that share a family (e.g. "wordplay-prefix") count as one
  // prompt when rounds are drawn. Blank for normal prompts. Kept last so the
  // computed columns I:M don't move.
  'Family',
  // "strict" turns off autocorrect for the prompt (Question.strictMatch), for
  // long lists of real names where autocorrect would accept made-up ones.
  'Match',
  // "deep" keeps the Moon for picked answers only and sends most of the rest
  // to Mars through Neptune (Question.spread).
  'Spread',
] as const;

export const ANSWER_COLUMNS = [
  'Question ID',
  'Prompt',
  'Answer',
  'Aliases',
  'Rarity',
  'Popularity (data)',
  'Est. planet',
  'Status',
  'Notes',
  'Answer ID',
] as const;

export type QuestionRow = Record<(typeof QUESTION_COLUMNS)[number], string>;
export type AnswerRow = Record<(typeof ANSWER_COLUMNS)[number], string>;

export const DEFAULT_TIME_SEC = 25;


const genreName = (id: string) => GENRES.find((g) => g.id === id)?.name ?? id;

function genreIdOf(value: string): GenreId | null {
  const v = value.trim().toLowerCase();
  if (isGenreId(v)) return v;
  return GENRES.find((g) => g.name.toLowerCase() === v)?.id ?? null;
}

const sourceOf = (q: Question) => q.tags.find((t) => t.startsWith('source:'))?.slice(7) ?? '';

/** Words that say what a prompt is about, for spotting prompts that read alike. */
const STOP = new Set(['name', 'a', 'an', 'the', 'one', 'of', 'by', 'from', 'in', 'on', 'at', 'to', 'for', 'that', 'is', 'you', 'can', 'any', 'something', 'with', 'or', 'and', 'famous', 'type', 'kind', 'current', 'human', 'body']);
const contentWords = (prompt: string) =>
  new Set(normalize(prompt).split(/\s+/).filter((w) => w && !STOP.has(w)));

/** "Name a song by Drake." -> "name a song by": the prompt up to its last linking word, for templated prompts. */
function templateOf(prompt: string): string | null {
  const words = normalize(prompt).split(/\s+/);
  for (let i = words.length - 2; i >= 2; i--) {
    if (['by', 'from', 'in', 'with', 'on', 'for'].includes(words[i]!)) return words.slice(0, i + 1).join(' ');
  }
  return null;
}

/**
 * Prompts that read alike: the same template with a different fill ("a song
 * by Drake" and "a song by Taylor Swift"), or a third of their content words
 * shared ("NFL team" and "NBA team").
 */
export function similarPrompts(questions: Question[]): Map<string, string[]> {
  const words = questions.map((q) => contentWords(q.prompt));
  const templates = questions.map((q) => templateOf(q.prompt));
  const out = new Map<string, string[]>();
  questions.forEach((q, i) => {
    const alike: string[] = [];
    questions.forEach((o, j) => {
      if (i === j) return;
      const shared = [...words[i]!].filter((w) => words[j]!.has(w)).length;
      const union = new Set([...words[i]!, ...words[j]!]).size;
      if ((templates[i] && templates[i] === templates[j]) || (shared > 0 && shared * 3 >= union)) alike.push(o.id);
    });
    out.set(q.id, alike);
  });
  return out;
}

export interface QuestionStats {
  moonAnswers: number;
  /** Canonical name of the one Pluto answer. */
  pluto: string;
  neptuneAnswers: number;
  /** Planet name per answer id. */
  planets: Record<string, string>;
  flags: string[];
}

/** True when other answers are exactly as rare as the Pluto answer, so the automatic choice was arbitrary. */
function plutoIsATie(q: Question, plutoId: string | null): boolean {
  const p = q.validAnswers.find((a) => a.id === plutoId)?.popularity;
  return p !== undefined && q.validAnswers.filter((a) => a.popularity === p).length > 1;
}

const planetName = (id: DestinationId) => DESTINATIONS.find((d) => d.id === id)!.name;

/**
 * Where the game lands each answer before real answers come in, and what needs
 * an editor's eye. autoPluto: the Pluto answer was chosen automatically, not picked.
 */
export function questionStats(q: Question, autoPluto = !q.plutoAnswerId): QuestionStats {
  const flags: string[] = [];
  const plutoId = designatedPluto(q);
  const pluto = q.validAnswers.find((a) => a.id === plutoId)?.canonical ?? '';
  const banded = bandedPlanets(q);
  const planets: Record<string, string> = {};
  for (const [id, p] of Object.entries(banded)) planets[id] = planetName(p);
  const count = (p: DestinationId) => Object.values(banded).filter((x) => x === p).length;
  if (!hasPopularity(q) && !q.validAnswers.some((a) => a.planet)) flags.push('No rarity data yet: pick planets in Rarity');
  if (autoPluto && plutoIsATie(q, plutoId)) flags.push('Pluto picked automatically among equally rare answers: pick one in Rarity');
  return { moonAnswers: count('moon'), pluto, neptuneAnswers: count('neptune'), planets, flags };
}

/**
 * The bank as sheet rows, with the current estimates filled in. Used once, to
 * seed the sheet from the genre JSON; after that the sheet is the source and
 * the JSON is built from it.
 */
export function toSheet(questions: Question[]): { questions: QuestionRow[]; answers: AnswerRow[] } {
  const similar = similarPrompts(questions);
  const qRows: QuestionRow[] = [];
  const aRows: AnswerRow[] = [];
  for (const q of questions) {
    const st = questionStats(q);
    qRows.push({
      ID: q.id,
      Genre: genreName(genreOf(q) ?? ''),
      Prompt: q.prompt,
      Status: 'Live',
      'Time (sec)': String(q.timeLimitSec),
      Source: sourceOf(q),
      Answers: String(q.validAnswers.length),
      'Rarities picked': '',
      'Moon answers (est)': String(st.moonAnswers),
      'Pluto answer': st.pluto,
      'Neptune answers (est)': String(st.neptuneAnswers),
      Flags: st.flags.join('; '),
      'Similar prompts': (similar.get(q.id) ?? []).join(', '),
      Notes: '',
      Family: q.family ?? '',
      Match: q.strictMatch ? 'strict' : '',
      Spread: q.spread ?? '',
    });
    for (const a of q.validAnswers) {
      aRows.push({
        'Question ID': q.id,
        Prompt: q.prompt,
        Answer: a.canonical,
        // Aliases are comma separated in the sheet, so a comma inside one becomes a space.
        Aliases: a.aliases.map((s) => s.replace(/\s*,\s*/g, ' ')).join(', '),
        Rarity: a.planet ? planetName(a.planet) : '',
        'Popularity (data)': a.popularity !== undefined ? String(a.popularity) : '',
        'Est. planet': st.planets[a.id] ?? '',
        Status: '',
        Notes: '',
        'Answer ID': a.id,
      });
    }
  }
  return { questions: qRows, answers: aRows };
}

export interface ImportResult {
  /** Live questions per genre, in sheet order. */
  genres: Map<GenreId, Question[]>;
  warnings: string[];
  errors: string[];
}

const isOff = (status: string | undefined) => /^(off|no|remove|removed|x)$/i.test((status ?? '').trim());

/** Sheet rows back into questions. Rows with Status "Off" are left out. */
export function fromSheet(qRows: Partial<QuestionRow>[], aRows: Partial<AnswerRow>[]): ImportResult {
  const warnings: string[] = [];
  const errors: string[] = [];
  const genres = new Map<GenreId, Question[]>(GENRES.map((g) => [g.id, []]));
  const answersFor = new Map<string, Partial<AnswerRow>[]>();
  for (const r of aRows) {
    const id = (r['Question ID'] ?? '').trim();
    if (!id || !(r.Answer ?? '').trim()) continue;
    answersFor.set(id, [...(answersFor.get(id) ?? []), r]);
  }
  const seenIds = new Set<string>();
  const known = new Set<string>();
  qRows.forEach((r, i) => {
    const prompt = (r.Prompt ?? '').trim();
    const sheetId = (r.ID ?? '').trim();
    if (sheetId) known.add(sheetId);
    if (!prompt) return;
    const where = `Questions row ${i + 2}`;
    const genre = genreIdOf(r.Genre ?? '');
    if (!genre) {
      errors.push(`${where}: unknown genre "${r.Genre ?? ''}"`);
      return;
    }
    const id = sheetId || questionId(genre, prompt);
    if (seenIds.has(id)) {
      errors.push(`${where}: question ID ${id} is used twice`);
      return;
    }
    seenIds.add(id);
    known.add(id);
    if (isOff(r.Status)) return;
    const rows = (answersFor.get(id) ?? []).filter((a) => !isOff(a.Status));
    if (rows.length === 0) {
      warnings.push(`${id}: no answers yet, left out of the game`);
      return;
    }
    const time = Number(r['Time (sec)']);
    const source = (r.Source ?? '').trim() || 'sheet';
    const built = buildQuestion(id, genre, prompt, Number.isFinite(time) && time > 0 ? time : DEFAULT_TIME_SEC, source, rows, warnings);
    const family = slug((r.Family ?? '').trim());
    const strict = /^strict$/i.test((r.Match ?? '').trim());
    const deep = /^deep$/i.test((r.Spread ?? '').trim());
    genres.get(genre)!.push({
      ...built,
      ...(family ? { family } : {}),
      ...(strict ? { strictMatch: true as const } : {}),
      ...(deep ? { spread: 'deep' as const } : {}),
    });
  });
  for (const id of answersFor.keys()) {
    if (!known.has(id)) warnings.push(`Answers for unknown question ID "${id}" were skipped`);
  }
  return { genres, warnings, errors };
}

function buildQuestion(
  id: string,
  genre: GenreId,
  prompt: string,
  timeLimitSec: number,
  source: string,
  rows: Partial<AnswerRow>[],
  warnings: string[],
): Question {
  const validAnswers: ValidAnswer[] = [];
  let plutoPick: string | null = null;
  const owner = new Map<string, string>();
  const key = (s: string) => normalize(s).replace(/\s+/g, '');
  for (const r of rows) {
    const canonical = r.Answer!.trim();
    if (owner.has(key(canonical))) {
      warnings.push(`${id}: "${canonical}" is listed twice (or is another answer's alias); kept the first`);
      continue;
    }
    let aid = (r['Answer ID'] ?? '').trim() || slug(canonical) || `a${validAnswers.length}`;
    for (let n = 2; validAnswers.some((v) => v.id === aid); n++) aid = `${slug(canonical)}-${n}`;
    owner.set(key(canonical), aid);
    const aliases: string[] = [];
    for (const s of (r.Aliases ?? '').split(',').map((x) => x.trim()).filter(Boolean)) {
      const k = key(s);
      if (owner.get(k) === aid) continue;
      if (owner.has(k)) {
        warnings.push(`${id}: alias "${s}" of "${canonical}" already belongs to another answer; dropped`);
        continue;
      }
      owner.set(k, aid);
      aliases.push(s);
    }
    const rarity = (r.Rarity ?? '').trim().toLowerCase();
    let planet: DestinationId | undefined;
    if (rarity) {
      const d = DESTINATIONS.find((x) => x.id === rarity || x.name.toLowerCase() === rarity);
      if (!d) warnings.push(`${id}: "${canonical}" has unknown rarity "${r.Rarity}"; ignored`);
      else if (d.id === 'pluto' && plutoPick) {
        warnings.push(`${id}: "${canonical}" is a second Pluto pick (only one allowed); treated as Neptune`);
        planet = 'neptune';
      } else {
        if (d.id === 'pluto') plutoPick = aid;
        planet = d.id;
      }
    }
    const raw = Number((r['Popularity (data)'] ?? '').replace(/,/g, ''));
    const popularity = (r['Popularity (data)'] ?? '').trim() && Number.isFinite(raw) && raw > 0 ? raw : undefined;
    validAnswers.push({ id: aid, canonical, aliases, ...(popularity === undefined ? {} : { popularity }), ...(planet ? { planet } : {}) });
  }
  const tags = [`genre:${genre}`, `source:${source}`];
  const question: Question = { id, prompt, tags, timeLimitSec, validAnswers };
  // Written out even when chosen automatically, so the JSON says which answer it is.
  const pluto = plutoPick ?? designatedPluto(question);
  return pluto ? { ...question, plutoAnswerId: pluto } : question;
}

/**
 * Rewrites the columns the sheet can't work out itself (estimates, flags,
 * similar prompts, IDs given to new rows) from the questions just built, so the
 * sheet can be refreshed after an import. Off and unknown rows keep what they had.
 */
export function refreshComputed(
  qRows: Partial<QuestionRow>[],
  aRows: Partial<AnswerRow>[],
  built: Question[],
): void {
  const byId = new Map(built.map((q) => [q.id, q]));
  const similar = similarPrompts(built);
  const byPrompt = new Map(built.map((q) => [`${q.tags[0]}|${q.prompt}`, q]));
  for (const r of qRows) {
    const genre = genreIdOf(r.Genre ?? '');
    const q = (r.ID && byId.get(r.ID.trim())) || (genre && byPrompt.get(`genre:${genre}|${(r.Prompt ?? '').trim()}`));
    if (!q) continue;
    r.ID = q.id;
    const picked = aRows.some((a) => (a['Question ID'] ?? '').trim() === q.id && /^pluto$/i.test((a.Rarity ?? '').trim()) && !isOff(a.Status));
    const st = questionStats(q, !picked);
    r['Moon answers (est)'] = String(st.moonAnswers);
    r['Pluto answer'] = st.pluto;
    r['Neptune answers (est)'] = String(st.neptuneAnswers);
    r.Flags = st.flags.join('; ');
    r['Similar prompts'] = (similar.get(q.id) ?? []).join(', ');
    const planets = st.planets;
    const key = (s: string) => normalize(s).replace(/\s+/g, '');
    const byName = new Map(q.validAnswers.map((a) => [key(a.canonical), a]));
    for (const a of aRows) {
      if ((a['Question ID'] ?? '').trim() !== q.id) continue;
      const v = (a['Answer ID'] && q.validAnswers.find((x) => x.id === a['Answer ID']!.trim())) || byName.get(key(a.Answer ?? ''));
      if (!v) continue;
      a['Answer ID'] = v.id;
      a['Est. planet'] = planets[v.id] ?? '';
    }
  }
}
