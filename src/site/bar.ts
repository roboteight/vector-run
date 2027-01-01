/* The header's links fold behind a hamburger on a narrow screen: simar-ui's top nav adds it, turns it into an X while they're open, and closes them on
   Escape (back to the button), when you choose one, or when you move on past the header. Without script the links are simply there. */
import { parts } from '../ui/simar';
import '../../node_modules/simar-ui/dist/parts/top-nav.min.js';

export function menuBar() {
  parts['top-nav']((sel) => [...document.querySelectorAll(sel)]);
  document.querySelector('.top-nav__menu .key')?.classList.add('key--cyan');
}
