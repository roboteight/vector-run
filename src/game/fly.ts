/* Who steers in open flight on a flat screen. Your aim does: out from the middle turns you that way, but never while it's over a
   button. W A S D fly as well. An option leaves it all to those keys, with the mouse only aiming (not by touch, or with letter
   shortcuts off, when there are no such keys). */
import { S } from '../settings';
import { G, inp } from '../state';
import type { AirFight } from '../types';
import { byPad, byTouch } from '../ui/hints';
import { vr } from '../vr/flag';

/** do you fly it yourself: what you chose before a boss or the aircraft carrier, or in a dogfight, the setting */
export const flies = (f: AirFight) => {
  const c = f.bs ?? f.ship;
  return c ? c === 'free' : S.pilot !== 'auto';
};
/** W A S D fly your craft right now (rather than moving your aim) */
export const keysFly = () => !vr.on && G.af?.ph === 'fight' && flies(G.af) && S.letters && !byTouch() && !byPad();
/** what those keys are asking for: right and down are positive, as for the VR stick */
export const keyStick = (): [number, number] => {
  const k = inp.keys;
  return [(k.d ? 1 : 0) - (k.a ? 1 : 0), (k.s ? 1 : 0) - (k.w ? 1 : 0)];
};
