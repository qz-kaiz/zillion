// Every sound and music track in the game. All generated with ElevenLabs, trimmed to
// the useful part, and bundled (Vite hashes the URLs).

import click from '../../assets/audio/click.mp3';
import key from '../../assets/audio/key.mp3';
import submit from '../../assets/audio/submit.mp3';
import handoff from '../../assets/audio/handoff.mp3';
import ufo from '../../assets/audio/ufo.mp3';
import countdown from '../../assets/audio/countdown.mp3';
import liftoff from '../../assets/audio/liftoff.mp3';
import wrong from '../../assets/audio/wrong.mp3';
import repeat from '../../assets/audio/repeat.mp3';
import land from '../../assets/audio/land.mp3';
import fail from '../../assets/audio/fail.mp3';
import heart from '../../assets/audio/heart.mp3';
import explode from '../../assets/audio/explode.mp3';
import win from '../../assets/audio/win.mp3';
import calm from '../../assets/audio/calm.mp3';
import play from '../../assets/audio/play.mp3';
import victory from '../../assets/audio/victory.mp3';

export type SfxId =
  | 'click'
  | 'key'
  | 'submit'
  | 'handoff'
  | 'ufo'
  | 'countdown'
  | 'liftoff'
  | 'wrong'
  | 'repeat'
  | 'land'
  | 'fail'
  | 'heart'
  | 'explode'
  | 'win';

export type Mood = 'calm' | 'play' | 'victory';

export interface SfxInfo {
  url: string;
  /** Loudness match: the files came out at different levels (measured peak RMS → about -12 dBFS; key and click quieter). */
  gain: number;
  /** Seconds to fade at the end, for sounds cut short mid-tail. */
  fadeOut: number;
}

export const SFX: Record<SfxId, SfxInfo> = {
  click: { url: click, gain: 1.0, fadeOut: 0.03 },
  key: { url: key, gain: 1.2, fadeOut: 0.03 },
  submit: { url: submit, gain: 0.87, fadeOut: 0.05 },
  handoff: { url: handoff, gain: 2.5, fadeOut: 0.4 },
  ufo: { url: ufo, gain: 1.9, fadeOut: 0.4 },
  countdown: { url: countdown, gain: 0.89, fadeOut: 0.04 },
  liftoff: { url: liftoff, gain: 3.0, fadeOut: 0.6 },
  wrong: { url: wrong, gain: 2.2, fadeOut: 0.05 },
  repeat: { url: repeat, gain: 0.73, fadeOut: 0.04 },
  land: { url: land, gain: 1.32, fadeOut: 0.3 },
  fail: { url: fail, gain: 1.16, fadeOut: 0.3 },
  heart: { url: heart, gain: 0.68, fadeOut: 0.2 },
  explode: { url: explode, gain: 2.5, fadeOut: 0.5 },
  win: { url: win, gain: 1.36, fadeOut: 0.2 },
};

export const MUSIC_URLS: Record<Mood, string> = { calm, play, victory };
