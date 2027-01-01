/* The message stack: game messages (a boss diving, a fan down, a power-up's name and so on) slide in on the left
   under the radio call and stay a few seconds, newest at the bottom, instead of flashing up in the middle of the
   screen. Screen readers already hear these through the game's live region, so the stack is hidden from them. */
import { $ } from '../dom';
import { chat } from './chat';
import { vr, vrNote } from '../vr/flag';

const MAX = 4;

/** show a message in the stack (in VR, on the headset's own list of them) */
export function toast(txt: string, col: string, life: number) {
  if (vr.on) {
    vrNote(txt, col, life);
    return true;
  }
  chat('', txt, col);
  const box = $('#h-toasts');
  /* the same message again just stays up longer */
  for (const el of box.children as HTMLCollectionOf<HTMLElement>)
    if (el.textContent === txt && !el.classList.contains('out')) {
      box.appendChild(el);
      hideLater(el, life);
      return true;
    }
  const el = document.createElement('div');
  el.className = 'toast alert';
  el.textContent = txt;
  el.style.setProperty('--c', col);
  box.appendChild(el);
  while (box.children.length > MAX) box.firstElementChild!.remove();
  hideLater(el, life);
  return true;
}
const timers = new WeakMap<HTMLElement, number>();
function hideLater(el: HTMLElement, life: number) {
  clearTimeout(timers.get(el));
  timers.set(
    el,
    window.setTimeout(() => {
      el.classList.add('out');
      window.setTimeout(() => el.remove(), 400);
    }, Math.max(3800, life * 2200)),
  );
}
/** clear the stack (a run ends) */
export function toastsOff() {
  $('#h-toasts').replaceChildren();
}
