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
let touch = false;
/** whether you last played by touch */
export const byTouch = () => touch;
addEventListener('pointerdown', (e) => (touch = e.pointerType === 'touch'), { capture: true, passive: true });
addEventListener('keydown', () => (touch = false), { capture: true, passive: true });

let el: HTMLElement | null = null,
  timer: number | undefined,
  watch: number | undefined;
export const hinted = (id: string) => seen.includes(id);
/** show a hint once per browser: keys is the keyboard wording, tap the touch wording. It goes as soon as you've done what it asks (done) */
export function hint(id: string, keys: string, tap: string, done: () => boolean) {
  /* (not across the airliner coming down) */
  if (G.crash && !G.crash.over) return;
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
  timer = window.setTimeout(clearHint, 5000);
  clearInterval(watch);
  watch = window.setInterval(() => G && done() && clearHint(), 80);
}
/** hide any hint (for a new run) */
export function clearHint() {
  clearInterval(watch);
  if (el) el.hidden = true;
}
