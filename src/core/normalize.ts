// Text normalization for comparing player input with valid answers.

const LEADING_ARTICLE = /^(the|a|an)\s+/;

/**
 * Lowercases, strips accents and punctuation, turns "&" into "and",
 * collapses whitespace and drops a leading article.
 * "  The Côte-d'Ivoire! " -> "cote divoire"
 */
export function normalize(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['‘’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(LEADING_ARTICLE, '');
}

/** normalize() with all spaces removed, so "ping pong" and "pingpong" compare equal. */
export function compactKey(input: string): string {
  return normalize(input).replace(/ /g, '');
}

/**
 * The key itself plus likely singular forms, so "potatoes", "cherries"
 * and "beagles" can still match "potato", "cherry" and "beagle".
 */
export function keyVariants(key: string): string[] {
  const out = new Set([key]);
  if (key.length > 3) {
    if (key.endsWith('ies')) out.add(key.slice(0, -3) + 'y');
    if (key.endsWith('es')) out.add(key.slice(0, -2));
    if (key.endsWith('s')) out.add(key.slice(0, -1));
  }
  return [...out];
}

/**
 * Optimal string alignment distance (Levenshtein plus adjacent transpositions).
 * Returns early with max + 1 once the distance must exceed `max`.
 */
export function editDistance(a: string, b: string, max = Infinity): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;

  let prevPrev: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);

  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d = Math.min(d, prevPrev[j - 2]! + 1);
      }
      cur.push(d);
      if (d < rowMin) rowMin = d;
    }
    if (rowMin > max) return max + 1;
    prevPrev = prev;
    prev = cur;
  }
  return prev[b.length]!;
}

/** How many typos to forgive for a key of this length. Short words get none. */
export function typoAllowance(length: number): number {
  if (length <= 4) return 0;
  if (length <= 7) return 1;
  return 2;
}
