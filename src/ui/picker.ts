/* Dropdowns: simar-ui's picker, its own list in place of the browser's. The real <select> stays underneath, hidden, and keeps the value, so the code
   that reads it, sets it and listens to it is none the wiser. Arrows, Home, End and letters move, Enter or Space picks, Escape closes only the list. */
import { enhance } from './simar';
import '../../node_modules/simar-ui/dist/parts/picker.min.js';

const built = new Set<HTMLSelectElement>();

/** dress a select as a dropdown (and again, if its options change) */
export function picker(select: HTMLSelectElement) {
  /* (a value that isn't in the list: show its last, which is always the plainest) */
  if (select.selectedIndex < 0) select.selectedIndex = select.options.length - 1;
  const show = () => void select.dispatchEvent(new Event('picker:refresh'));
  if (built.has(select)) return show();
  built.add(select);
  select.dataset.picker = '';
  enhance(select.parentElement!);
  /* (a browser says nothing when code sets a value, so this does) */
  const VALUE = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!;
  Object.defineProperty(select, 'value', {
    configurable: true,
    get: () => VALUE.get!.call(select),
    set: (v: string) => {
      VALUE.set!.call(select, v);
      show();
    },
  });
  /* its keys are its own: not the game's, nor the menu's Escape */
  const wrap = (select.closest<HTMLElement>('.select') ?? select).nextElementSibling as HTMLElement,
    list = wrap.querySelector('ul')!;
  let open = false;
  wrap.addEventListener('keydown', () => (open = list.matches(':popover-open')), true);
  wrap.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' && (open || e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp' || (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey))) e.stopPropagation();
  });
}

/** for a game controller: send the open list a key. False if none is open */
export function listKey(key: string) {
  const b = document.activeElement;
  if (!b?.matches('.picker__button[aria-expanded="true"]')) return false;
  b.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  return true;
}
