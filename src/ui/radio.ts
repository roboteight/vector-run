/* Voices on your radio: a small translucent strip in the top-left corner under the sector number, out of the line of fire, a burst of static and two blips.
   Screen readers hear the same words through the game's live region; the box itself is hidden from them so
   nothing is read twice. */
import { crunch, tone } from '../audio/sfx';
import { $, announce } from '../dom';

/** who's talking. Each keeps to its own kind of news, so you know what a call is about from the voice alone:
    - copilot: what's ahead of you and what's on your tail (obstacles, fighters and vehicles coming at you)
    - base: the mission (big battles, supplies, hidden paths, strikes from orbit)
    - guard: the Guard squadron's leader (dogfights, carriers, friendlies joining and leaving)
    - ship: your craft's computer (weapons, shield and defences)
    - pilot: the airliner's captain, just the once (game/crash.ts) */
export const WHO = { copilot: 'Copilot', base: 'Base', guard: 'Guard Leader', ship: 'Computer', pilot: 'Airliner' } as const;
export type Who = keyof typeof WHO;

let hideT = 0,
  quiet = false;
/** while something bigger is going on, no other calls */
export const hush = (on: boolean) => void (quiet = on);

export function radio(who: Who, line: string, detail: string) {
  if (quiet) return;
  const el = $('#h-radio');
  el.innerHTML = '<small></small><b></b><span></span>';
  el.querySelector('small')!.textContent = WHO[who];
  el.querySelector('b')!.textContent = line;
  el.querySelector('span')!.textContent = detail;
  el.hidden = false;
  /* re-trigger the slide-in if a call arrives while the last one is still up */
  el.classList.remove('on');
  void el.offsetWidth;
  el.classList.add('on');
  clearTimeout(hideT);
  hideT = window.setTimeout(() => (el.hidden = true), 4500);
  announce(`${WHO[who]}: ${line} ${detail}`);
  crunch(0.12, 0.18, 3200);
  tone(1250, 1250, 0.06, 'square', 0.04);
  tone(1250, 1250, 0.06, 'square', 0.04, 0.12);
}

/** whether a call is on screen now */
export const onAir = () => !$('#h-radio').hidden;

/** clear any call still on screen (a new run, or leaving the game) */
export function radioOff() {
  quiet = false;
  clearTimeout(hideT);
  $('#h-radio').hidden = true;
}
