import { describe, expect, it } from 'vitest';
import { DEFAULT_AUDIO, parseAudioSettings } from '../src/ui/audio/audioSettings';

describe('parseAudioSettings', () => {
  it('defaults with nothing stored', () => expect(parseAudioSettings(null, null)).toEqual({ sfx: 0.7, music: 0, muted: false }));
  it('reads v2', () =>
    expect(parseAudioSettings('{"sfx":0.4,"music":0.5,"muted":true}', null)).toEqual({ sfx: 0.4, music: 0.5, muted: true }));
  it('migrates v1 master to sfx, music stays off', () =>
    expect(parseAudioSettings(null, '{"master":0.3,"muted":false}')).toEqual({ sfx: 0.3, music: 0, muted: false }));
  it('v2 wins over v1', () => expect(parseAudioSettings('{"sfx":0.9}', '{"master":0.1}').sfx).toBe(0.9));
  it('survives garbage', () => expect(parseAudioSettings('{not json', '[]')).toEqual(DEFAULT_AUDIO));
  it('clamps and rejects non-numbers', () =>
    expect(parseAudioSettings('{"sfx":7,"music":"loud","muted":"yes"}', null)).toEqual({ sfx: 1, music: 0, muted: false }));
});
