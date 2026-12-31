/* Page elements the game talks to, and the screen-reader announcer. */
import { hear } from './audio/voice';

export function $<T extends Element = HTMLElement>(sel: string): T {
  const el = document.querySelector<T>(sel);
  if (!el) throw new Error(`Missing element ${sel}`);
  return el;
}

export const cv = $<HTMLCanvasElement>('#cv');
export const ctx = cv.getContext('2d')!;
export const scr = $('#screen');
export const menu = $('#menu');

const say = document.createElement('div');
say.className = 'vh';
say.setAttribute('aria-live', 'polite');
document.body.append(say);
let sayQ: string[] = [],
  sayT: number | undefined;
/** Speak a short message through the polite live region (cleared first so repeats are read again). Several at the same
    moment are joined, so none is lost. */
export function announce(t: string) {
  hear(t);
  if (!sayQ.includes(t)) sayQ.push(t);
  if (sayT != null) return;
  say.textContent = '';
  sayT = window.setTimeout(() => {
    say.textContent = sayQ.join(' ');
    sayQ = [];
    sayT = undefined;
  }, 40);
}

/* trophies get their own live region, so a game message straight after can't wipe one out */
const sayTro = document.createElement('div');
sayTro.className = 'vh';
sayTro.setAttribute('aria-live', 'polite');
document.body.append(sayTro);
/** Speak a trophy unlock. Several in a row are joined, so none is lost. */
let troQ: string[] = [],
  troT: number | undefined;
export function announceTrophy(t: string) {
  troQ.push(t);
  clearTimeout(troT);
  troT = window.setTimeout(() => {
    sayTro.textContent = troQ.join(' ');
    troQ = [];
  }, 300);
}
