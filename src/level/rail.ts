/* The railway line that runs beside your rail through a train stretch: it swings in from the side, runs parallel
   the whole way, and swings off again at the end. Where your rail crosses over it (level/track.ts), it carries straight
   on and you change sides. */
import { G } from '../state';
import type { Level } from '../types';
import { crossOff, ease, RAIL, railSide, X } from './track';

const clamp = (t: number) => Math.max(0, Math.min(1, t));
/** the line's centre, across from your rail's centre */
export function railOff(L: Level, z: number) {
  const t = L.train;
  if (!t) return 0;
  const come = 1 - ease(clamp((z - (t.z - 150)) / 130)),
    go = ease(clamp((z - (t.open - 170)) / 170));
  return t.side * (RAIL + 75 * come) - crossOff(L, z) + railSide(L, t.open) * 75 * go;
}
export const railX = (z: number) => X(z) + railOff(G.L, z);
