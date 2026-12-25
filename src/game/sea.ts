/* The open sea's surface, in track terms (across from the rail, along it): the height the water is drawn at, facet for facet, so everything
   afloat sits on what you see. Free of the rest of the game. */
import { SP } from '../config';
import { atSea } from '../level/ocean';
import { S } from '../settings';
import { G } from '../state';
import { swell } from './swell';

/** the water's level, from the rail; how far apart the drawn water's columns are; and how big its waves are */
export const SEA = -5.8,
  COL = 34,
  WAVE = 3.2,
  /** how much livelier the open sea is than the swell in the viewer: its waves taller, and rolling in faster (gentle with Reduce motion) */
  TALL = 1.55,
  ROLL = 1.8;
const ease = (t: number) => t * t * (3 - 2 * t),
  now = () => performance.now() / 1000;
/** how far the lagoon-sized water at the shore has opened out into the sea here, 0 to 1 */
export const openness = (z: number) => (G.L.sea ? ease(Math.max(0, Math.min(1, (z - G.L.sea.z0) / 90))) : 0);
export const seaPoint = (u: number, z: number, wide = openness(z)) => SEA + swell(u, z, now() * (S.calm ? 1 : ROLL), WAVE, S.calm) * (S.calm ? 1 : TALL) * (0.25 + 0.75 * wide);
export function seaAt(u: number, z: number) {
  if (!atSea(G.L, z)) return SEA;
  const i = Math.floor(u / COL),
    k = Math.floor(z / SP),
    a = u / COL - i,
    b = z / SP - k,
    h = (p: number, q: number) => seaPoint(p * COL, q * SP);
  return (h(i, k) * (1 - a) + h(i + 1, k) * a) * (1 - b) + (h(i, k + 1) * (1 - a) + h(i + 1, k + 1) * a) * b;
}
