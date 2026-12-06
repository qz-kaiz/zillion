// Public runtime config. The publishable key is designed to be shipped in
// browser code; the database only exposes the get_stats and submit_answer
// functions to it. Override with VITE_SUPABASE_URL / VITE_SUPABASE_KEY.
export const SUPABASE_URL: string =
  import.meta.env.VITE_SUPABASE_URL ?? 'https://vquxzqotvmhofqbppjhv.supabase.co';
export const SUPABASE_KEY: string =
  import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable_XCpnk8gyKnPOAguShDz0MA_xeQ09tcH';

// How steeply estimated popularity falls off (see core/popularity.ts).
// 1 = raw ratios. To be tuned against category-norm data.
export const POPULARITY_ALPHA = 1;
