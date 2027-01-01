/* Tooltips: simar-ui's own, for anything with data-tooltip="Words" (vite.config.ts takes them from its core). They show when the mouse rests on a
   button or the keyboard reaches it, stay while the mouse is on them, and Escape closes them. */
import { enhanceTooltips, listenForTooltips } from 'virtual:simar-tooltips';

const made = new Map<HTMLElement, HTMLElement>();

/** give everything in here that asks for a tooltip its own (again, whenever something new is drawn) */
export function tips(scope: ParentNode = document) {
  if (!made.size) listenForTooltips();
  /* (what's been redrawn leaves its old one behind) */
  for (const [on, tip] of made)
    if (!on.isConnected) {
      /* (it may be waiting to show: this calls it off) */
      on.dispatchEvent(new Event('blur'));
      tip.remove();
      made.delete(on);
    }
  for (const on of scope.querySelectorAll<HTMLElement>('[data-tooltip]')) {
    if (made.has(on)) continue;
    const [tip] = enhanceTooltips({ querySelectorAll: (sel: string) => (sel === '[data-tooltip]' ? [on] : []) });
    if (tip) made.set(on, tip);
  }
}
/** a button whose job changes: its name and its tooltip */
export function rename(on: HTMLElement, words: string) {
  on.ariaLabel = on.dataset.tooltip = words;
  const tip = made.get(on);
  if (tip) tip.textContent = words;
}
