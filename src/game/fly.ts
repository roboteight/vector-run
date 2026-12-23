/* Who steers in a dogfight on a flat screen. With the keyboard and mouse, W A S D fly and the mouse (or the arrow keys)
   only aims, so reaching for a button on the screen never turns you. On a touch screen, with letter shortcuts off, or if
   you choose it in Options, your aim steers instead: out toward an edge turns you that way. */
import { S } from '../settings';
import { G, inp } from '../state';
import { byTouch } from '../ui/hints';
import { vr } from '../vr/flag';

/** W A S D are flying your craft right now */
export const keysFly = () => !vr.on && G.af?.ph === 'fight' && !G.af.wm && (G.af.bs ? G.af.bs === 'free' : S.pilot !== 'auto') && S.steer === 'keys' && S.letters && !byTouch();
/** what those keys are asking for: right and down are positive, as for the VR stick */
export const keyStick = (): [number, number] => {
  const k = inp.keys;
  return [(k.d ? 1 : 0) - (k.a ? 1 : 0), (k.s ? 1 : 0) - (k.w ? 1 : 0)];
};
