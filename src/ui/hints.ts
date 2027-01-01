/* One-time control hints, shown the first time you get each weapon ("Press F to fire Seekers").
   Each shows once per browser. The wording follows how you last played: keys or touch.
   Screen readers already hear the controls in the pickup announcement, so the hint itself is visual only. */
import { $ } from '../dom';
import { S } from '../settings';
import { G } from '../state';

const KEY = 'vector-run-hints';
let seen: string[] = [];
try {
  seen = JSON.parse(localStorage.getItem(KEY) || '[]');
} catch {
  /* storage blocked or corrupt: show hints again */
}
let on: 'keys' | 'touch' | 'pad' = 'keys';
/** whether you last played by touch, or with a game controller */
export const byTouch = () => on === 'touch';
export const byPad = () => on === 'pad';
/** what you've just played with (its rings show which button is picked in the menus: style.css, html.pads) */
export function playedOn(w: typeof on) {
  if (on === w) return;
  on = w;
  document.documentElement.classList.toggle('pads', w === 'pad');
}
addEventListener('pointerdown', (e) => playedOn(e.pointerType === 'touch' ? 'touch' : 'keys'), { capture: true, passive: true });
addEventListener('keydown', () => playedOn('keys'), { capture: true, passive: true });
/** the same hint for a game controller's buttons */
const forPad = (t: string) => t.replace('Press F ', 'Left trigger ').replace('Press Q ', 'Press up on the D-pad ').replace('Press B ', 'Press A ');

let el: HTMLElement | null = null,
  timer: number | undefined,
  watch: number | undefined;
export const hinted = (id: string) => seen.includes(id);
/** show a hint once per browser: keys is the keyboard wording, tap the touch wording. It goes as soon as you've done what it asks (done) */
export function hint(id: string, keys: string, tap: string, done: () => boolean) {
  /* (not across the airliner coming down) */
  if (G.crash && !G.crash.over) return;
  /* (nor over a choice you're being given) */
  if (G.af?.ph === 'offer') return;
  if (seen.includes(id)) return;
  seen.push(id);
  try {
    localStorage.setItem(KEY, JSON.stringify(seen));
  } catch {
    /* storage blocked */
  }
  el ??= $('#h-hint');
  el.textContent = on === 'pad' ? forPad(keys) : on === 'touch' || !S.letters ? tap : keys;
  el.hidden = false;
  clearTimeout(timer);
  timer = window.setTimeout(clearHint, 5000);
  clearInterval(watch);
  watch = window.setInterval(() => G && done() && clearHint(), 80);
}
/** hide any hint (for a new run) */
export function clearHint() {
  clearInterval(watch);
  if (el) el.hidden = true;
}
