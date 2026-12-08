import { h } from './dom';

/** Chunky 3D retro letters: an extruded pixel title with a moving shine (styles: .retro3d). */
export function retro3d(text: string, cls = ''): HTMLElement {
  return h('span', { class: `retro3d ${cls}`.trim(), 'data-text': text }, text);
}
