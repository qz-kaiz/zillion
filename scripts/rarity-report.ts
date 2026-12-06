// Prints how each question's estimated answers spread across the planet tiers.
// Run with: npm run rarity-report [-- --alpha 1.2] [-- --only-problems]
import { questionBank } from '../src/content';
import { genreOf } from '../src/core/genre';
import { fitAlpha, hasPopularity, tierSpread } from '../src/core/popularity';
import { DESTINATIONS } from '../src/core/scoring';

const args = process.argv.slice(2);
const alphaAt = args.indexOf('--alpha');
const fixedAlpha = alphaAt >= 0 ? Number(args[alphaAt + 1]) : undefined;
const onlyProblems = args.includes('--only-problems');

const head = DESTINATIONS.map((d) => d.name.slice(0, 3).padStart(4)).join('');
console.log(`alpha ${fixedAlpha ?? 'fitted per question'}\n${'question'.padEnd(52)}${'genre'.padEnd(15)}${'n'.padStart(4)}${'alpha'.padStart(6)}${'top'.padStart(5)}${head}  problems`);
let failing = 0;
for (const q of questionBank.questions) {
  const alpha = fixedAlpha ?? fitAlpha(q);
  const t = tierSpread(q, alpha);
  const problems = hasPopularity(q) ? t.problems : ['no popularity scores (old bank)'];
  if (problems.length) failing++;
  if (onlyProblems && !problems.length) continue;
  const tiers = t.perTier.map((n) => String(n).padStart(4)).join('');
  const top = hasPopularity(q) ? `${Math.round(t.topShare * 100)}%`.padStart(5) : '    -';
  console.log(
    `${q.id.padEnd(52)}${(genreOf(q) ?? '?').padEnd(15)}${String(t.answers).padStart(4)}${alpha.toFixed(2).padStart(6)}${top}${tiers}  ${problems.join('; ')}`,
  );
}
console.log(`\n${questionBank.questions.length} questions, ${failing} with problems`);
