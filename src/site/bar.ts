/* The header's links fold behind a hamburger on a narrow screen: simar-ui's top nav adds it, turns it into an X while they're open, and closes them on
   Escape (back to the button), when you choose one, or when you move on past the header. Without script the links are simply there. */
import { parts } from '../ui/simar';
import '../../node_modules/simar-ui/dist/parts/top-nav.min.js';

export function menuBar() {
  parts['top-nav']((sel) => [...document.querySelectorAll(sel)]);
  document.querySelector('.top-nav__menu .key')?.classList.add('key--cyan');
  about();
}

/** About opens and shuts by itself (it's a <details>). This shuts it when you choose a link, press Escape, or go anywhere else */
function about() {
  const d = document.querySelector<HTMLDetailsElement>('.nav .about details');
  if (!d) return;
  /* (on a phone it opens out in the menu, and stays as you left it) */
  const panel = () => getComputedStyle(d.lastElementChild!).position === 'absolute';
  d.addEventListener('click', (e) => {
    if ((e.target as Element).closest('a')) d.open = false;
  });
  d.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !d.open) return;
    /* (one thing at a time: the menu it's in stays open) */
    e.stopPropagation();
    d.open = false;
    d.querySelector('summary')!.focus();
  });
  d.addEventListener('focusout', (e) => {
    if (e.relatedTarget && !d.contains(e.relatedTarget as Node) && panel()) d.open = false;
  });
  document.addEventListener('click', (e) => {
    if (!d.contains(e.target as Node) && panel()) d.open = false;
  });
}
