// Answers players typed that the game rejected, grouped per question, so the
// ones that are really correct can be added to the specs. Reads the Supabase
// `answers` table with the project's secret key, checks every miss against the
// current question bank (it may have been added since), and writes
// scripts/questions/misses-report.md.
//
// Run with: SUPABASE_SECRET_KEY=... npm run questions:misses [-- --days 30]
// The "Question data" GitHub Action runs it too when the repository has a
// SUPABASE_SECRET_KEY secret.
import { writeFileSync } from 'node:fs';
import { questionBank } from '../../src/content';
import { createMatcher } from '../../src/core/match';
import { compactKey, editDistance } from '../../src/core/normalize';

const URL_BASE = process.env.SUPABASE_URL ?? 'https://vquxzqotvmhofqbppjhv.supabase.co';
const KEY = process.env.SUPABASE_SECRET_KEY ?? '';
const OUT = 'scripts/questions/misses-report.md';

interface Row { question_id: string; raw: string; player_id: string }

async function fetchMisses(days: number): Promise<Row[]> {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const headers: Record<string, string> = { apikey: KEY, Accept: 'application/json' };
  // Legacy service-role keys are JWTs and also go in Authorization.
  if (KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${KEY}`;
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const q = new URLSearchParams({ select: 'question_id,raw,player_id', answer_id: 'is.null', created_at: `gte.${since}`, order: 'id.asc' });
    const res = await fetch(`${URL_BASE}/rest/v1/answers?${q}`, { headers: { ...headers, Range: `${from}-${from + 999}` } });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}: ${(await res.text()).slice(0, 200)}`);
    const page = (await res.json()) as Row[];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

export interface MissGroup {
  questionId: string;
  typed: string;
  times: number;
  players: number;
  /** Closest valid answer when it is only a few letters off: likely an alias. */
  near?: string;
}

/** Groups misses by question and spelling, dropping ones the bank now accepts. */
export function groupMisses(rows: Row[]): MissGroup[] {
  const byQuestion = new Map(questionBank.questions.map((q) => [q.id, q]));
  const matchers = new Map<string, ReturnType<typeof createMatcher>>();
  const groups = new Map<string, MissGroup & { who: Set<string> }>();
  for (const r of rows) {
    const typed = r.raw.trim().toLowerCase().replace(/\s+/g, ' ');
    const q = byQuestion.get(r.question_id);
    if (!typed || !q) continue;
    let m = matchers.get(q.id);
    if (!m) matchers.set(q.id, (m = createMatcher(q)));
    if (m.match(typed).answerId) continue;
    const k = `${q.id}\u0000${compactKey(typed)}`;
    const g = groups.get(k) ?? { questionId: q.id, typed, times: 0, players: 0, who: new Set<string>() };
    g.times++;
    g.who.add(r.player_id);
    g.players = g.who.size;
    groups.set(k, g);
  }
  const out: MissGroup[] = [];
  for (const g of groups.values()) {
    const q = byQuestion.get(g.questionId)!;
    const key = compactKey(g.typed);
    let best = Infinity;
    let near: string | undefined;
    for (const a of q.validAnswers) {
      for (const s of [a.canonical, ...a.aliases]) {
        const d = editDistance(key, compactKey(s), 4);
        if (d < best) [best, near] = [d, a.canonical];
      }
    }
    out.push({ questionId: g.questionId, typed: g.typed, times: g.times, players: g.players, ...(best <= 4 ? { near } : {}) });
  }
  return out.sort((a, b) => b.players - a.players || b.times - a.times || a.questionId.localeCompare(b.questionId));
}

export function report(groups: MissGroup[], days: number): string {
  const prompts = new Map(questionBank.questions.map((q) => [q.id, q.prompt]));
  const lines = [
    '# Rejected answers to review',
    '',
    `Answers players typed in the last ${days} days that matched nothing, most players first.`,
    'Add the correct ones to the question\'s spec in scripts/questions/specs/ (a new answer, or',
    'an alias of the "close to" answer), then rerun the Question data action.',
    '',
    `Generated ${new Date().toISOString().slice(0, 10)}. ${groups.length} distinct misses.`,
    '',
  ];
  const byQ = new Map<string, MissGroup[]>();
  for (const g of groups) byQ.set(g.questionId, [...(byQ.get(g.questionId) ?? []), g]);
  for (const [id, gs] of byQ) {
    lines.push(`## ${prompts.get(id) ?? id}`, '', `\`${id}\``, '', '| Typed | Players | Times | Close to |', '| --- | --- | --- | --- |');
    for (const g of gs.slice(0, 40)) lines.push(`| ${g.typed.replace(/\|/g, '/')} | ${g.players} | ${g.times} | ${g.near ?? ''} |`);
    lines.push('');
  }
  return `${lines.join('\n')}\n`;
}

async function main() {
  if (!KEY) {
    console.log('SUPABASE_SECRET_KEY is not set; skipping the rejected-answer report.');
    return;
  }
  const at = process.argv.indexOf('--days');
  const days = at >= 0 ? Number(process.argv[at + 1]) || 30 : 30;
  const groups = groupMisses(await fetchMisses(days));
  writeFileSync(OUT, report(groups, days));
  console.log(`${groups.length} distinct rejected answers written to ${OUT}`);
}

if (process.argv[1]?.includes('misses')) void main();
