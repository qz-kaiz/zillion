// Player rockets: classic red-nose pixel rockets, recolored per player.

export const ROCKET_COLORS = [
  { name: 'Red', main: '#ff3b4f', dark: '#b81d33' },
  { name: 'Sky', main: '#38c6ff', dark: '#1b7fb8' },
  { name: 'Gold', main: '#ffcc33', dark: '#c48a00' },
  { name: 'Lime', main: '#8ef05a', dark: '#4a9e24' },
  { name: 'Violet', main: '#9b6bff', dark: '#5a34c2' },
  { name: 'Orange', main: '#ff8a2a', dark: '#c25300' },
  { name: 'Pink', main: '#ff5fc8', dark: '#b8287f' },
  { name: 'Teal', main: '#2ee6c5', dark: '#14967f' },
  { name: 'Blue', main: '#4d6bff', dark: '#2a37b0' },
  { name: 'Mint', main: '#c3ffd8', dark: '#6fbf8d' },
  { name: 'Coral', main: '#ff7f6b', dark: '#bf4636' },
  { name: 'Silver', main: '#c9cede', dark: '#7c8299' },
] as const;

export const rocketColor = (i: number) => ROCKET_COLORS[((i % 12) + 12) % 12]!;

const ART = [
  '......A......',
  '.....AAa.....',
  '....AAAaa....',
  '...AAAAAaa...',
  '...WWWWWWS...',
  '...WWWWWWS...',
  '...WWkkkWS...',
  '...WkCCCkS...',
  '...WkCHCkS...',
  '...WkCCCkS...',
  '...WWkkkWS...',
  '...WWWWWWS...',
  '...WWWWWWS...',
  '..AWWWAWWSA..',
  '.AAWWWAWWSAa.',
  'AAAWWWAWWSAaa',
  'AAa.WWAWS.Aaa',
  'Aa..gGGGg..aa',
  '.....ggg.....',
];

const FIXED: Record<string, string> = {
  W: '#f4f6ff',
  S: '#b9c2dd',
  k: '#1d3b5c',
  C: '#3fd0ff',
  H: '#e8fdff',
  G: '#8a90a8',
  g: '#555a70',
};

export const ROCKET_W = ART[0]!.length;
export const ROCKET_H = ART.length;

const cache = new Map<number, HTMLCanvasElement>();

export function playerRocket(color: number): HTMLCanvasElement {
  const hit = cache.get(color);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = ROCKET_W;
  c.height = ROCKET_H;
  const ctx = c.getContext('2d')!;
  const pal = rocketColor(color);
  ART.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const col = ch === 'A' ? pal.main : ch === 'a' ? pal.dark : FIXED[ch];
      if (!col) return;
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }),
  );
  cache.set(color, c);
  return c;
}

/** Data URL for small rocket icons in the UI. */
export function rocketDataUrl(color: number): string {
  return playerRocket(color).toDataURL();
}
