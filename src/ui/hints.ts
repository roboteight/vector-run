/* One-time control hints, shown the first time you get each weapon ("Press F to fire Seekers").
   Each shows once per browser. The wording follows how you last played: keys or touch.
   Screen readers already hear the controls in the pickup announcement, so the hint itself is visual only. */
import { $ } from '../dom';
import { S } from '../settings';

const KEY = 'vector-run-hints';
let seen: string[] = [];
try {
  seen = JSON.parse(localStorage.getItem(KEY) || '[]');
} catch {
  /* storage blocked or corrupt: show hints again */
}
let touch = false;
/** whether you last played by touch */
export const byTouch = () => touch;
addEventListener('pointerdown', (e) => (touch = e.pointerType === 'touch'), { capture: true, passive: true });
addEventListener('keydown', () => (touch = false), { capture: true, passive: true });

let el: HTMLElement | null = null,
  timer: number | undefined;
export const hinted = (id: string) => seen.includes(id);
/** show a hint once per browser: keys is the keyboard wording, tap the touch wording */
export function hint(id: string, keys: string, tap: string) {
  if (seen.includes(id)) return;
  seen.push(id);
  try {
    localStorage.setItem(KEY, JSON.stringify(seen));
  } catch {
    /* storage blocked */
  }
  el ??= $('#h-hint');
  el.textContent = touch || !S.letters ? tap : keys;
  el.hidden = false;
  clearTimeout(timer);
  timer = window.setTimeout(() => (el!.hidden = true), 5000);
}
/** hide any hint (for a new run) */
export function clearHint() {
  if (el) el.hidden = true;
}
