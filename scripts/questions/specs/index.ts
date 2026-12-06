import { parseAnswer, type QuestionSpec } from '../spec';
import { entertainment } from './entertainment';
import { extraAnswers } from './extra';
import { food } from './food';
import { landmarks } from './landmarks';
import { scienceMath } from './science-math';
import { wordplay } from './wordplay';
import { world } from './world';

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

/**
 * Adds extra answers to a spec's list. An entry that starts with "=" adds
 * aliases to an answer already in the list: "=Jim Halpert|Jim|Big Tuna".
 */
export function withExtras(spec: QuestionSpec, extras: string[] | undefined): QuestionSpec {
  if (!extras?.length) return spec;
  const answers = [...(spec.answers ?? [])];
  for (const entry of extras) {
    if (!entry.startsWith('=')) {
      // Skip a name the spec already has: its own rating and title stay.
      const name = key(parseAnswer(entry).name);
      if (!answers.some((a) => key(parseAnswer(a).name) === name)) answers.push(entry);
      continue;
    }
    const [target, ...aliases] = entry.slice(1).split('|').map((s) => s.trim());
    const i = answers.findIndex((a) => key(parseAnswer(a).name) === key(target!));
    if (i < 0) throw new Error(`${spec.id}: no answer "${target}" to add aliases to`);
    // Insert the aliases after the name and existing aliases, before any @title or #rating.
    const a = answers[i]!;
    const cut = a.search(/[@#]/);
    const head = cut < 0 ? a : a.slice(0, cut);
    answers[i] = `${head}|${aliases.join('|')}${cut < 0 ? '' : a.slice(cut)}`;
  }
  return { ...spec, answers };
}

export const allSpecs: QuestionSpec[] = [...food, ...entertainment, ...world, ...wordplay, ...landmarks, ...scienceMath].map((s) =>
  withExtras(s, extraAnswers[s.id]),
);

const ids = new Set<string>();
for (const s of allSpecs) {
  if (ids.has(s.id)) throw new Error(`Duplicate question spec id ${s.id}`);
  ids.add(s.id);
}
for (const id of Object.keys(extraAnswers)) {
  if (!ids.has(id)) throw new Error(`Extra answers for unknown question ${id}`);
}
