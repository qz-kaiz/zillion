// The question sheet: the whole question bank as two tables an editor can work
// on in Google Sheets (Questions and Answers), and the conversion back into
// the genre JSON the game loads. Pure functions, no I/O; sheet-export.ts and
// sheet-import.ts do the reading and writing.
//
// An answer's rarity comes from, in order:
//   1. Rarity: a planet the editor picked (Moon ... Pluto). The answer gets the
//      share in the middle of that planet's band.
//   2. Popularity (data): a raw score (pageviews, word frequency or a hand
//      rating weight). Only ratios within one question matter.
//   3. Neither: the game treats it as a deep cut (see unscoredFloor).
// A question with at least one planet picked is tagged rarity:fixed: its
// answers' shares are worked out here and the game uses them as they are.

import { GENRES, genreOf, isGenreId, type GenreId } from '../../src/core/genre';
import type { Question, ValidAnswer } from '../../src/core/model';
import { normalize } from '../../src/core/normalize';
import {
  FIXED_RARITY_SCALE,
  FIXED_RARITY_TAG,
  estimatedShares,
  fitAlpha,
  hasPopularity,
  planetTargetShare,
  tierSpread,
} from '../../src/core/popularity';
import { DESTINATIONS, designatedPluto, destinationFor, playedShare } from '../../src/core/scoring';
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
  'Top answer % (est)',
  'Pluto answer',
  'Neptune answers (est)',
  'Flags',
  'Similar prompts',
  'Notes',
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

// Thresholds for the Flags column.
/** Fraction of answers on one planet above which a question is flagged. */
export const PILE_UP = 0.5;
/** Planets used at or below which a question is flagged. */
export const NARROW_TIERS = 5;

const genreName = (id: string) => GENRES.find((g) => g.id === id)?.name ?? id;

function genreIdOf(value: string): GenreId | null {
  const v = value.trim().toLowerCase();
  if (isGenreId(v)) return v;
  return GENRES.find((g) => g.name.toLowerCase() === v)?.id ?? null;
}

const pct = (x: number) => `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`;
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
  topShare: number;
  /** Canonical name of the one Pluto answer. */
  pluto: string;
  neptuneAnswers: number;
  planets: Record<string, string>;
  flags: string[];
}

/** True when other answers are exactly as rare as the Pluto answer, so the automatic choice was arbitrary. */
function plutoIsATie(q: Question, plutoId: string | null): boolean {
  const p = q.validAnswers.find((a) => a.id === plutoId)?.popularity;
  return p !== undefined && q.validAnswers.filter((a) => a.popularity === p).length > 1;
}

/**
 * How the game's rarity model currently spreads a question's answers, and what
 * looks weak. autoPluto: the Pluto answer was chosen automatically, not picked.
 */
export function questionStats(q: Question, autoPluto = !q.plutoAnswerId): QuestionStats {
  const flags: string[] = [];
  const plutoId = designatedPluto(q);
  const pluto = q.validAnswers.find((a) => a.id === plutoId)?.canonical ?? '';
  if (!hasPopularity(q)) {
    return { topShare: 0, pluto, neptuneAnswers: 0, planets: {}, flags: ['No rarity data yet'] };
  }
  const alpha = fitAlpha(q);
  const shares = estimatedShares(q, alpha);
  const planets: Record<string, string> = {};
  let neptuneAnswers = 0;
  for (const [id, s] of Object.entries(shares)) {
    const d = destinationFor(playedShare(s, id === plutoId))!;
    planets[id] = d.name;
    if (d.id === 'neptune') neptuneAnswers++;
  }
  const topShare = Math.max(...Object.values(shares));
  const n = q.validAnswers.length;
  if (autoPluto && plutoIsATie(q, plutoId)) flags.push(`Pluto picked automatically among equally rare answers: pick one in Rarity`);
  const perTier = new Map<string, number>();
  for (const p of Object.values(planets)) perTier.set(p, (perTier.get(p) ?? 0) + 1);
  const [bigTier, bigCount] = [...perTier].sort((a, b) => b[1] - a[1])[0]!;
  if (bigCount / n > PILE_UP) flags.push(`Pile-up: ${pct(bigCount / n)} of answers land on ${bigTier}`);
  if (perTier.size <= NARROW_TIERS) flags.push(`Narrow spread: answers use only ${perTier.size} of ${DESTINATIONS.length} planets`);
  flags.push(...tierSpread(q, alpha).problems.map((p) => p[0]!.toUpperCase() + p.slice(1)));
  return { topShare, pluto, neptuneAnswers, planets, flags };
}

/**
 * The bank as sheet rows, with the current estimates filled in. Used once, to
 * seed the sheet from the genre JSON; after that the sheet is the source and
 * the JSON is built from it. Planet picks can't be recovered from the JSON, so
 * a rarity:fixed question comes out with its shares as plain data scores.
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
      'Top answer % (est)': hasPopularity(q) ? pct(st.topShare) : '',
      'Pluto answer': st.pluto,
      'Neptune answers (est)': String(st.neptuneAnswers),
      Flags: st.flags.join('; '),
      'Similar prompts': (similar.get(q.id) ?? []).join(', '),
      Notes: '',
    });
    for (const a of q.validAnswers) {
      aRows.push({
        'Question ID': q.id,
        Prompt: q.prompt,
        Answer: a.canonical,
        // Aliases are comma separated in the sheet, so a comma inside one becomes a space.
        Aliases: a.aliases.map((s) => s.replace(/\s*,\s*/g, ' ')).join(', '),
        Rarity: '',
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
    const q = buildQuestion(id, genre, prompt, Number.isFinite(time) && time > 0 ? time : DEFAULT_TIME_SEC, source, rows, warnings);
    genres.get(genre)!.push(q);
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
  const picks = new Map<string, number>();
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
    const rarity = (r.Rarity ?? '').trim();
    if (rarity) {
      const share = planetTargetShare(rarity);
      if (share === null) warnings.push(`${id}: "${canonical}" has unknown rarity "${rarity}"; ignored`);
      else if (/^pluto$/i.test(rarity) && plutoPick) {
        warnings.push(`${id}: "${canonical}" is a second Pluto pick (only one allowed); treated as Neptune`);
        picks.set(aid, planetTargetShare('Neptune')!);
      } else {
        if (/^pluto$/i.test(rarity)) plutoPick = aid;
        picks.set(aid, share);
      }
    }
    const raw = Number((r['Popularity (data)'] ?? '').replace(/,/g, ''));
    const popularity = (r['Popularity (data)'] ?? '').trim() && Number.isFinite(raw) && raw > 0 ? raw : undefined;
    validAnswers.push({ id: aid, canonical, aliases, ...(popularity === undefined ? {} : { popularity }) });
  }
  const tags = [`genre:${genre}`, `source:${source}`];
  let question: Question = { id, prompt, tags, timeLimitSec, validAnswers };
  if (picks.size > 0) question = withPickedRarities(question, picks, warnings);
  // Written out even when chosen automatically, so the JSON says which answer it is.
  const pluto = plutoPick ?? designatedPluto(question);
  return pluto ? { ...question, plutoAnswerId: pluto } : question;
}

/**
 * Turns planet picks plus data scores into fixed shares. Data-scored answers
 * keep their shape (with the usual fitted alpha) and share whatever the picks
 * leave over.
 */
function withPickedRarities(q: Question, picks: Map<string, number>, warnings: string[]): Question {
  const picked = [...picks.values()].reduce((a, b) => a + b, 0);
  const rest = q.validAnswers.filter((a) => !picks.has(a.id));
  const restQ: Question = { ...q, validAnswers: rest };
  const left = Math.max(0.05, 1 - picked);
  if (picked > 1.5) warnings.push(`${q.id}: picked planets add up to ${pct(picked)} of players; all shares get scaled down`);
  const restShares = hasPopularity(restQ) ? estimatedShares(restQ) : {};
  const validAnswers = q.validAnswers.map((a) => {
    const share = picks.get(a.id) ?? (restShares[a.id] !== undefined ? restShares[a.id]! * left : undefined);
    const { popularity: _, ...rest } = a;
    return share === undefined ? rest : { ...rest, popularity: +(share * FIXED_RARITY_SCALE).toPrecision(6) };
  });
  return { ...q, tags: [...q.tags, FIXED_RARITY_TAG], validAnswers };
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
    r['Top answer % (est)'] = hasPopularity(q) ? pct(st.topShare) : '';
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
