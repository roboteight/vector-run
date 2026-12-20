/* The cheat codes, typed on a keyboard during play (input.ts) or on the VR keyboard from the pause menu
   (vr/keyboard.ts). Using one marks the run as cheated, so it earns no trophies. */
import { skipToBoss } from './boss';
import { ammoChest, armedToTheCore } from './special';
import { tone } from '../audio/sfx';
import { announce } from '../dom';
import { popText } from '../render/fx';
import { H, W } from '../config';
import { G } from '../state';
import { maxShield } from './upgrades';

/** UNSTOPPABLE: the shield fills up and stays full for the rest of the run; nothing takes it down. Typing it
    again turns it off. Marks the run as cheated, like the others */
function unstoppable() {
  G.unstop = !G.unstop;
  if (G.unstop) G.shield = maxShield();
  if (G.tr) G.tr.cheat = true;
  popText(W / 2, H * 0.3, G.unstop ? 'Unstoppable!' : 'Unstoppable off', '#7fffd4', 2.2);
  announce(G.unstop ? 'Unstoppable: your shield is full and nothing can take it down.' : 'Unstoppable off: your shield can be hit again.');
  tone(G.unstop ? 400 : 900, G.unstop ? 1200 : 300, 0.5, 'triangle', 0.08);
}

export const CODES: Record<string, () => void> = {
  /* jump to this sector's boss */
  imboring: skipToBoss,
  /* a supply drop: an ammo chest full of specials and Mk IV cannons */
  armed: ammoChest,
  /* the shield stays full and can't be taken down (one p accepted too, an easy slip) */
  unstoppable,
  unstopable: unstoppable,
  /* unlimited ammo of every kind */
  armedtothecore: armedToTheCore,
};
/** the longest code, for how many typed letters to keep */
export const CODE_MAX = Math.max(...Object.keys(CODES).map((c) => c.length));
