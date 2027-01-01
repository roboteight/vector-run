/* What's new: a modal with this release's notes. It opens by itself the first time you visit after a release, and
   from the menu's What's new button after that. The text is in play.html (#news). For the next release, rewrite it
   there and change its data-release, and everyone sees it once. */
import { $ } from '../dom';

const KEY = 'vector-run-news';
const box = $<HTMLDialogElement>('#news');

export function openNews() {
  if (box.open) return;
  box.showModal();
  box.scrollTop = 0;
}
/** set up its buttons, and open it if this release's notes haven't been seen in this browser. `later`: not this time, you came to do something else */
export function initNews(later = false) {
  for (const b of box.querySelectorAll('button')) b.addEventListener('click', () => box.close());
  /* (a press outside it closes it too; Escape already does) */
  box.addEventListener('click', (e) => {
    if (e.target === box) box.close();
  });
  box.addEventListener('close', () => {
    try {
      localStorage.setItem(KEY, box.dataset.release!);
    } catch {
      /* storage blocked: it will show again next time */
    }
    /* (back to the menu behind it, whose buttons may have been redrawn meanwhile) */
    if (!document.activeElement || document.activeElement === document.body) document.querySelector<HTMLElement>('#menu:not([hidden]) #mb button')?.focus({ preventScroll: true });
  });
  let seen: string | null = null;
  try {
    seen = localStorage.getItem(KEY);
  } catch {
    /* storage blocked */
  }
  if (!later && seen !== box.dataset.release) openNews();
}
