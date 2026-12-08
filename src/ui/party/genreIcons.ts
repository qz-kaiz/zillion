// Tiny 10x10 pixel-art icons for the genre tiles, drawn once to data URLs so
// they stay crisp pixel art (no emoji). Each row is a string; each letter is a
// palette colour and '.' is transparent.

const PALETTE: Record<string, string> = {
  k: '#1a1238', w: '#ffffff', y: '#ffd23f', o: '#ff9a2a', r: '#ff4f7b', p: '#ff4f9a',
  v: '#8a5cff', c: '#3ee7ff', b: '#2f6bff', g: '#5ee07a', d: '#2f9e55', s: '#c4bfee',
  t: '#b07a3a', n: '#7a4a1e', m: '#ff7ad9',
};

const ICONS: Record<string, string[]> = {
  // Pizza slice
  food: [
    'oooooooooo',
    'oyyyyyyyyo',
    '.yryyyyry.',
    '.yyyyryyy.',
    '..yryyyy..',
    '..yyyyry..',
    '...yyyy...',
    '...yryy...',
    '....yy....',
    '....y.....',
  ],
  // Clapperboard
  entertainment: [
    'kwkwkwkwkw',
    'wkwkwkwkwk',
    'ssssssssss',
    'skkkkkkkks',
    'skwwwwwwks',
    'skkkkkkkks',
    'skwwwwkkks',
    'skkkkkkkks',
    'ssssssssss',
    '..........',
  ],
  // Hibiscus
  local: [
    '...pp.....',
    '..pppp.pp.',
    '..pppppppp',
    'pp.ppyppp.',
    'pppppyy...',
    '.ppppyppp.',
    '..pp.pppp.',
    '.....ppp..',
    '...dd.....',
    '..dd......',
  ],
  // Globe
  world: [
    '...bbbb...',
    '..bggbbb..',
    '.bgggbbgb.',
    'bbggbbbggb',
    'bbbgbbbggb',
    'bbbbbbbgbb',
    'bbgbbbbbbb',
    '.bggbbbbb.',
    '..bgbbbb..',
    '...bbbb...',
  ],
  // "Aa"
  wordplay: [
    '..........',
    '..cc......',
    '.c..c.....',
    '.c..c.....',
    '.cccc.ccc.',
    '.c..c....c',
    '.c..c.cccc',
    '.c..cc...c',
    '.c..c.cccc',
    '..........',
  ],
  // Tower
  landmarks: [
    '....y.....',
    '....s.....',
    '...sss....',
    '...s.s....',
    '..sssss...',
    '..s...s...',
    '..s...s...',
    '.sssssss..',
    '.s.....s..',
    'ss.....ss.',
  ],
  // Flask
  'science-math': [
    '...ssss...',
    '....ss....',
    '....ss....',
    '....ss....',
    '...s..s...',
    '..s....s..',
    '.sggggggs.',
    '.sgwggggs.',
    'sggggggwgs',
    'ssssssssss',
  ],
  // Flame (18+)
  nsfw: [
    '....r.....',
    '....rr....',
    '...rrr..r.',
    '..rrorr.r.',
    '.rrooorrr.',
    '.rroyoorr.',
    'rrooyyoorr',
    'rroyyyyorr',
    '.rroyyorr.',
    '..rrrrrr..',
  ],
};

const cache = new Map<string, string>();

/** A data URL for the genre's icon, or '' when there is none (or no canvas, as in tests). */
export function genreIconUrl(id: string, scale = 3): string {
  const key = `${id}@${scale}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const rows = ICONS[id] ?? ICONS.wordplay!;
  let url = '';
  try {
    const c = document.createElement('canvas');
    c.width = rows[0]!.length * scale;
    c.height = rows.length * scale;
    const g = c.getContext('2d');
    if (g) {
      rows.forEach((row, y) =>
        [...row].forEach((ch, x) => {
          const col = PALETTE[ch];
          if (!col) return;
          g.fillStyle = col;
          g.fillRect(x * scale, y * scale, scale, scale);
        }),
      );
      url = c.toDataURL();
    }
  } catch {
    url = '';
  }
  cache.set(key, url);
  return url;
}
