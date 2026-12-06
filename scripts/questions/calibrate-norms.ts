// Derives TARGET_TOP_SHARE (src/core/popularity.ts) from the category
// production norms (Banks & Connell, 2023; CC BY 4.0; https://osf.io/jgcu6/).
// For each of the 117 categories it takes the favourite answer's share among
// people's first answers and among all answers they listed, then prints the
// medians and their geometric mean. Run with: npx tsx scripts/questions/calibrate-norms.ts
import { readFileSync } from 'node:fs';
import { parseCsv } from './build-hand-rated';

const path = 'scripts/questions/cache/norms/Referential version/Referential version_Item level data.csv';
const [header, ...rows] = parseCsv(readFileSync(path, 'utf8'));
const col = (name: string) => header!.indexOf(name);
const [cat, first, prod] = [col('category'), col('first.rank.freq'), col('prod.freq')];
const num = (s: string | undefined) => (s && s !== 'NA' ? Number(s) : 0);

const byCat = new Map<string, { first: number[]; prod: number[] }>();
for (const r of rows) {
  const c = byCat.get(r[cat]!) ?? { first: [], prod: [] };
  c.first.push(num(r[first]));
  c.prod.push(num(r[prod]));
  byCat.set(r[cat]!, c);
}
const topShare = (xs: number[]) => Math.max(...xs) / xs.reduce((a, b) => a + b, 0);
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
};
const firstTop = median([...byCat.values()].map((c) => topShare(c.first)));
const prodTop = median([...byCat.values()].map((c) => topShare(c.prod)));
console.log(`${byCat.size} categories`);
console.log(`median favourite share, first answers: ${firstTop.toFixed(3)}`);
console.log(`median favourite share, all answers listed: ${prodTop.toFixed(3)}`);
console.log(`TARGET_TOP_SHARE (geometric mean): ${Math.sqrt(firstTop * prodTop).toFixed(3)}`);
