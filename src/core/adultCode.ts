// The code that unlocks the 18+ genre in Rocket Party's Mission Control.
// Pure: no DOM, no network.
//
// This is a speed bump, not security: the site is static, so anyone who digs
// through the bundle can find the hash and switch the genre on. It keeps
// casual players (and kids borrowing a phone) out of Kaiz's adult prompts.
//
// To change the code, put the SHA-256 of the new code (lowercase, spaces
// removed) here. For example: printf '%s' 'newcode' | sha256sum
export const ADULT_CODE_SHA256 = 'f6952d6eef555ddd87aca66e56b91530222d6e318414816f3ba7cf5bf694bf0f';

/** How a typed code is compared: case, spaces and dashes don't matter. */
export const normalizeAdultCode = (input: string): string => input.toLowerCase().replace(/[\s-]+/g, '');

async function sha256Hex(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** True when the typed code unlocks the 18+ genre. */
export async function checkAdultCode(input: string, hash: string = ADULT_CODE_SHA256): Promise<boolean> {
  const code = normalizeAdultCode(input);
  if (!code) return false;
  return (await sha256Hex(code)) === hash;
}
