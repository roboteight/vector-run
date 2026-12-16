/* The cheat codes, typed on a keyboard during play (input.ts) or on the VR keyboard from the pause menu
   (vr/keyboard.ts). Using one marks the run as cheated, so it earns no trophies. */
import { skipToBoss } from './boss';
import { ammoChest } from './special';

export const CODES: Record<string, () => void> = {
  /* jump to this sector's boss */
  imboring: skipToBoss,
  /* a supply drop: an ammo chest full of specials and Mk IV cannons */
  armed: ammoChest,
};
/** the longest code, for how many typed letters to keep */
export const CODE_MAX = Math.max(...Object.keys(CODES).map((c) => c.length));
