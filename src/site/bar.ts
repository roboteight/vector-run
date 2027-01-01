/* The header's Menu button on a narrow screen: simar-ui's app bar part, which adds the button, folds the links behind it, and closes them on Escape (back
   to the button) or when you choose one. Without script the links are simply there. */
import { parts } from '../ui/simar';
import '../../node_modules/simar-ui/dist/parts/appbar.min.js';

export function menuBar() {
  parts.appbar((sel) => [...document.querySelectorAll(sel)]);
  const b = document.querySelector<HTMLElement>('.appbar__menu .key');
  if (!b) return;
  /* (after the name and before the links, so the keyboard goes from the button into them) */
  document.querySelector('.nav .brand')!.after(b.parentElement!);
  b.classList.add('key--cyan');
  b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 6.5h16M4 12h16M4 17.5h16"/></svg><span>Menu</span>';
}
