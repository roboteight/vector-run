/* Page elements the game talks to, and the screen-reader announcer. */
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
let sayT: number | undefined;
/** Speak a short message through the polite live region (cleared first so repeats are read again). */
export function announce(t: string) {
  clearTimeout(sayT);
  say.textContent = '';
  sayT = window.setTimeout(() => (say.textContent = t), 40);
}
