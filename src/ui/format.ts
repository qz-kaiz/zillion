import type { RarityTier } from '../core/scoring';

export const TIER_LABEL: Record<RarityTier, string> = {
  invalid: 'No match',
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  'ultra-rare': 'Ultra rare',
  unique: 'One of a kind',
};

/** "1 in 214" style odds for a share; null for invalid. */
export function oddsText(share: number | null): string | null {
  if (share === null) return null;
  if (share === 0) return 'Nobody else';
  const n = Math.max(1, Math.round(1 / share));
  return n === 1 ? 'Everyone' : `1 in ${n.toLocaleString()}`;
}

export function percentText(share: number): string {
  const pct = share * 100;
  if (pct > 0 && pct < 1) return '<1%';
  return `${Math.round(pct)}%`;
}
