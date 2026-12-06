import type { QuestionSpec } from '../spec';
import { entertainment } from './entertainment';
import { food } from './food';
import { landmarks } from './landmarks';
import { scienceMath } from './science-math';
import { wordplay } from './wordplay';
import { world } from './world';

export const allSpecs: QuestionSpec[] = [...food, ...entertainment, ...world, ...wordplay, ...landmarks, ...scienceMath];

const ids = new Set<string>();
for (const s of allSpecs) {
  if (ids.has(s.id)) throw new Error(`Duplicate question spec id ${s.id}`);
  ids.add(s.id);
}
