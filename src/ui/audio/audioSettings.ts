// The player's sound settings: pure parsing so a bad saved value can never
// break startup. Stored under zillion:audio:v2; the old zillion:sound:v1
// "master" volume carries over as the sound-effects volume.

export interface AudioSettings {
  sfx: number; // 0..1
  music: number; // 0..1, 0 = off
  muted: boolean;
}

export const AUDIO_KEY = 'zillion:audio:v2';
export const OLD_SOUND_KEY = 'zillion:sound:v1';
export const DEFAULT_AUDIO: AudioSettings = { sfx: 0.7, music: 0, muted: false };

const level = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;

function readObject(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function parseAudioSettings(v2: string | null, v1: string | null): AudioSettings {
  const now = readObject(v2);
  if (now) {
    return {
      sfx: level(now.sfx, DEFAULT_AUDIO.sfx),
      music: level(now.music, DEFAULT_AUDIO.music),
      muted: now.muted === true,
    };
  }
  const old = readObject(v1);
  if (old) return { sfx: level(old.master, DEFAULT_AUDIO.sfx), music: DEFAULT_AUDIO.music, muted: old.muted === true };
  return { ...DEFAULT_AUDIO };
}
