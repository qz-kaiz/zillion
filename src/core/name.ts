// Player names. Pure: no DOM, no storage.

export const NAME_MAX = 14;

/** Trim, collapse inner spaces and cut to NAME_MAX. Returns '' when nothing usable is left. */
export function cleanName(raw: string): string {
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_MAX)
    .trim();
}
