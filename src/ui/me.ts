/* Your icon, top right, and its menu (from Chris): shortcuts to your account, the trophies, the levels and the options, and logging out. The menu is
   simar-ui's (npm), which follows the ARIA menu button pattern: Enter, Space or an arrow opens it, arrows, Home, End and letters move, Escape closes it. */
import { accountsOn, signedIn } from '../account';
import { face, PERSON } from '../face';
import { $ } from '../dom';
import { G, mode } from '../state';
import { act, type Action, pause, show, trophyLabel } from './menu';
import { parts } from './simar';
import { tips } from './tip';
import '../../node_modules/simar-ui/dist/parts/menu.min.js';

const me = $('#me');
let drawn = '';

function draw() {
  const pic = signedIn() ? face() : null,
    items: [string, Action][] = [...(signedIn() ? ([['Your account', 'account']] as [string, Action][]) : []), [trophyLabel(), 'trophies'], ['Level select', 'levels'], ['Options', 'opts']],
    want = JSON.stringify([items, pic, signedIn()]);
  if (want === drawn) return;
  drawn = want;
  const had = me.contains(document.activeElement);
  me.innerHTML = `<button type="button" class="avatar" id="me-top" popovertarget="me-list" aria-label="Your menu" data-tooltip="Your menu">${PERSON}</button><ul class="menu__list" id="me-list" popover></ul>`;
  const list = $('#me-list');
  if (pic) {
    const i = new Image();
    i.alt = '';
    i.src = pic;
    $('#me-top').replaceChildren(i);
  }
  const add = (label: string, a: Action, cls = '') => {
    const li = document.createElement('li'),
      b = document.createElement('button');
    b.type = 'button';
    b.className = `menu__item${cls}`;
    b.textContent = label;
    b.dataset.go = a;
    li.append(b);
    list.append(li);
  };
  for (const [l, a] of items) add(l, a);
  /* logging in or out has the same place, at the bottom */
  const li = document.createElement('li');
  li.append(document.createElement('hr'));
  list.append(li);
  if (signedIn()) add('Log out', 'ac-out');
  else add('Log in', 'account');
  parts.menu((sel) => [...me.parentElement!.querySelectorAll(sel)]);
  /* (nothing should hit you while you're up here) */
  list.addEventListener('toggle', (e) => (e as ToggleEvent).newState === 'open' && pause());
  /* (after simar-ui's own, which closes the menu) */
  list.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLElement>('.menu__item')?.dataset.go as Action | undefined;
    if (a) go(a);
  });
  tips(me);
  if (had) $('#me-top').focus({ preventScroll: true });
}
function go(a: Action) {
  /* (over whatever you were doing, which closing them goes back to) */
  if (a === 'trophies') return $('#tr-top').click();
  /* leaving a run is never a surprise */
  if (a === 'levels' && mode === 'pause')
    return show('Leave this run?', G.endless || G.dfOnly || G.solo ? 'Level select ends the run you’re on.' : 'Level select leaves your run. Your last checkpoint is kept, and the title screen offers to carry on from it.', [
      ['Keep playing', 'resume'],
      ['Level select', 'levels'],
    ]);
  act(a);
}

export function initMe() {
  if (!accountsOn()) return;
  draw();
  me.hidden = false;
  /* the game's own keys are for the game, not while you're choosing from this */
  me.addEventListener('keydown', (e) => {
    if (me.querySelector(':popover-open') || ['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) e.stopPropagation();
  });
  /* (a trophy more since it was drawn) */
  me.addEventListener('pointerenter', () => !me.querySelector(':popover-open') && draw());
}
/** signed in or out, or a picture has come */
export const drawMe = () => void (me.hidden || draw());
