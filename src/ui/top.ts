/* The site's header over the game. It works as it does on every other page (site/bar.ts), except that it never costs you a run: while you're flying,
   a press on it pauses first, and with a run on hold its links open beside the game rather than in its place. */
import { mode } from '../state';
import { menuBar } from '../site/bar';
import { pause } from './menu';

export function initTop() {
  const nav = document.querySelector<HTMLElement>('.play .nav')!;
  menuBar();
  nav.addEventListener(
    'click',
    (e) => {
      const at = e.target as Element,
        a = at.closest('a');
      if (mode === 'play' && at.closest('a, summary, .top-nav__menu')) {
        pause();
        if (a) e.preventDefault();
      } else if (a) a.target = mode === 'pause' ? '_blank' : '';
    },
    true,
  );
  /* (the game's own keys are for the game, not while you're on a link or a button up here) */
  nav.addEventListener('keydown', (e) => {
    if (['Enter', ' '].includes(e.key)) e.stopPropagation();
  });
}
