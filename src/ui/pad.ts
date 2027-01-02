/* The aiming pad on a touch screen: simar-ui's D-pad. As a joystick (Chris's choice, and how it starts) your aim keeps moving while you hold your
   thumb off the middle, faster toward the rim; as a trackpad it goes as far as your thumb slides (Options). Either way a tap on an arrow nudges
   your aim, and the middle brings it back to the centre. */
import { enhance } from './simar';
import '../../node_modules/simar-ui/dist/parts/dpad.min.js';
import { H, W } from '../config';
import { $, cv } from '../dom';
import { target } from '../game/combat';
import { S } from '../settings';
import { inp, mode } from '../state';

/** how fast a joystick held at the rim moves your aim, a second (the view is at least 768 across), and how much of that over a target, so it's
    easier to stay on it */
const FAST = 560,
  OVER = 0.55,
  /** how far a tap on an arrow goes */
  TAP = 36;
type Move = { x: number; y: number; source: 'key' | 'slide' };

/** make the pad what Options says it is: simar-ui reads that once, so a change starts it afresh */
export function dressPad() {
  const old = $('#pad'),
    pad = old.cloneNode(true) as HTMLElement,
    stick = S.pad === 'stick';
  delete pad.dataset.simar;
  pad.classList.remove('is-enhanced', 'is-sliding');
  pad.dataset.dpad = '';
  pad.dataset.distance = '1';
  /* (a rate of its own: what a move of 1 means is worked out here) */
  if (stick) pad.dataset.joystick = '1000';
  else delete pad.dataset.joystick;
  old.replaceWith(pad);
  enhance(pad.parentElement!);
  const aim = (x: number, y: number) => {
    inp.over = false;
    inp.rx = Math.max(0, Math.min(W, x));
    inp.ry = Math.max(0, Math.min(H, y));
  };
  pad.addEventListener('dpad:move', (e) => {
    if (mode !== 'play') return;
    const { x, y, source } = (e as CustomEvent<Move>).detail,
      k = source === 'key' ? TAP : stick ? (FAST * (target() ? OVER : 1)) / 1000 : W / cv.getBoundingClientRect().width;
    aim(inp.rx + x * k, inp.ry + y * k);
  });
  pad.addEventListener('dpad:center', () => mode === 'play' && aim(W / 2, H / 2));
}
