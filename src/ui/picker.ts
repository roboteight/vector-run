/* Dropdowns: simar-ui's picker, its own list in place of the browser's. The real <select> stays underneath, hidden, and keeps the value, so the code
   that reads it, sets it and listens to it is none the wiser. Arrows, Home, End and letters move, Enter or Space picks, Escape closes only the list. */
import { parts } from './simar';
import '../../node_modules/simar-ui/dist/parts/picker.min.js';

const built = new Map<HTMLSelectElement, () => void>();

/** dress a select as a dropdown (and again, if its options change) */
export function picker(select: HTMLSelectElement) {
  built.get(select)?.();
  const label = document.querySelector<HTMLLabelElement>(`label[for="${select.id}"]`),
    add = select.addEventListener,
    VALUE = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!;
  let show = () => {};
  /* (a value that isn't in the list: show its last, which is always the plainest) */
  if (select.selectedIndex < 0) select.selectedIndex = select.options.length - 1;
  /* (it shows a value set by code only on a change event, which would run everything else that listens; so borrow the function itself) */
  select.addEventListener = ((type: string, f: () => void) => {
    show = f;
    add.call(select, type, f);
  }) as typeof add;
  parts.picker(() => [select]);
  delete (select as Partial<HTMLSelectElement>).addEventListener;
  Object.defineProperty(select, 'value', {
    configurable: true,
    get: () => VALUE.get!.call(select),
    set: (v: string) => {
      VALUE.set!.call(select, v);
      if (select.selectedIndex >= 0) show();
    },
  });
  const host = select.closest<HTMLElement>('.select') ?? select,
    wrap = host.nextElementSibling as HTMLElement,
    button = wrap.querySelector('button')!,
    list = wrap.querySelector('ul')!,
    about = select.getAttribute('aria-describedby');
  if (about) button.setAttribute('aria-describedby', about);
  /* its keys are its own: not the game's, nor the menu's Escape */
  let open = false;
  wrap.addEventListener('keydown', () => (open = list.matches(':popover-open')), true);
  wrap.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' && (open || e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp' || (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey))) e.stopPropagation();
  });
  /* the list is pinned to the window, so it closes when what's behind it scrolls away */
  const off = (e: Event) => list.matches(':popover-open') && !list.contains(e.target as Node) && list.hidePopover();
  addEventListener('scroll', off, true);
  /* (on a short screen, such as a phone held sideways, it stays within the window) */
  list.addEventListener('toggle', () => {
    const r = list.getBoundingClientRect();
    if (r.height && r.bottom > innerHeight - 8) list.style.top = `${Math.max(8, innerHeight - 8 - r.height)}px`;
    if (r.height && r.right > innerWidth - 8) list.style.left = `${Math.max(8, innerWidth - 8 - r.width)}px`;
  });
  built.set(select, () => {
    removeEventListener('scroll', off, true);
    select.removeEventListener('change', show);
    wrap.remove();
    host.hidden = false;
    if (label) label.htmlFor = select.id;
  });
}

/** for a game controller: send the open list a key. False if none is open */
export function listKey(key: string) {
  const b = document.activeElement;
  if (!b?.matches('.picker__button[aria-expanded="true"]')) return false;
  b.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  return true;
}
