/* Radio calls from base: a small translucent strip in the top-left corner under the sector number, out of the line of fire, a burst of static and two blips.
   Screen readers hear the same words through the game's live region; the box itself is hidden from them so
   nothing is read twice. */
import { crunch, tone } from '../audio/sfx';
import { $, announce } from '../dom';

let hideT = 0;

export function radio(line: string, detail: string) {
  const el = $('#h-radio');
  el.innerHTML = '<small>Base</small><b></b><span></span>';
  el.querySelector('b')!.textContent = line;
  el.querySelector('span')!.textContent = detail;
  el.hidden = false;
  /* re-trigger the slide-in if a call arrives while the last one is still up */
  el.classList.remove('on');
  void el.offsetWidth;
  el.classList.add('on');
  clearTimeout(hideT);
  hideT = window.setTimeout(() => (el.hidden = true), 4500);
  announce(`${line} ${detail}`);
  crunch(0.12, 0.18, 3200);
  tone(1250, 1250, 0.06, 'square', 0.04);
  tone(1250, 1250, 0.06, 'square', 0.04, 0.12);
}

/** clear any call still on screen (a new run, or leaving the game) */
export function radioOff() {
  clearTimeout(hideT);
  $('#h-radio').hidden = true;
}
