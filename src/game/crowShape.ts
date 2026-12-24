/* The Storm Crow: a heavy twin-engine strike jet that can stop dead and hover. Where its weapons sit and fire from, shared by
   the game (crow.ts, and boss.ts for its attack on the rail) and the drawing (render/bossCrow.ts). Boss frame: x across, y up,
   its nose toward -z. Weapons: a Gatling pod under each inner wing (0, 1), a missile box on top of each (2, 3), four rocket
   pods under the wings (4 to 7), a howitzer turret on each shoulder (8, 9), a cannon under its chin (10) and a tail gun
   (11). Prime and Omega add a missile box on each wing tip (12, 13) and a Gatling gun on each intake (14, 15).
   Its reactor rises out of its spine, between the engines. */
import type { Boss, V3 } from '../types';
import { swivel } from './gunshipShape';

export const CROW_POS: V3[] = [
  [-17, -7, 2],
  [17, -7, 2],
  [-17, 9.5, 17],
  [17, 9.5, 17],
  [-27, -5.6, 11],
  [27, -5.6, 11],
  [-37, -5.4, 17],
  [37, -5.4, 17],
  [-29, 6.4, 19],
  [29, 6.4, 19],
  [0, -9, -36],
  [0, 5.4, 51],
  [-52, -1, 29],
  [52, -1, 29],
  [-10.5, 8.4, -13],
  [10.5, 8.4, -13],
];
/** half sizes, for aiming at them */
export const CROW_BOX: V3[] = [
  [3, 3, 8],
  [3, 3, 8],
  [5, 3.4, 6.5],
  [5, 3.4, 6.5],
  ...Array.from({ length: 4 }, (): V3 => [3, 3, 7]),
  [4, 3.6, 4.6],
  [4, 3.6, 4.6],
  [3.2, 3, 5],
  [3, 3, 4.4],
  [3.4, 2.6, 5.6],
  [3.4, 2.6, 5.6],
  [2.6, 2.6, 5],
  [2.6, 2.6, 5],
];
/** how many it carries at first */
export const CROW_N = 12;
export const isCGat = (i: number) => i < 2 || i === 10 || i === 11 || i > 13;
export const isCBox = (i: number) => i === 2 || i === 3 || i === 12 || i === 13;
export const isCPod = (i: number) => i > 3 && i < 8;
export const isHow = (i: number) => i === 8 || i === 9;
/** which way a weapon points, and how far either side it can turn (radians, 0 is straight ahead). Only the gun under its chin
    pivots: the rest are fixed, all but dead ahead, and the tail gun dead astern */
export const crowArc = (i: number): [number, number] => (i === 10 ? [0, 0.95] : [i === 11 ? Math.PI : 0, 0.1]);
export const crowYaw = (b: Boss, i: number) => b.segs?.[i]?.yw ?? crowArc(i)[0];
export const crowEl = (b: Boss, i: number) => b.segs?.[i]?.el ?? 0;
/** the reactor, rising out of its spine */
export const crowCore = (b: Boss): V3 => [0, 5 + b.open * 11, 15];
/** a missile box's tube k (two rows of three), and a rocket pod's (one in the middle, six round it), in their own frames */
export const boxTube = (k: number): V3 => [((k % 3) - 1) * 2.9, Math.floor(k / 3) % 2 ? -1.5 : 1.5, -7];
export const podHole = (k: number): V3 => (k % 7 ? [Math.cos(k * 1.0472) * 1.7, Math.sin(k * 1.0472) * 1.7, -7.4] : [0, 0, -7.4]);
/** where weapon i's barrel or tube k fires from (-1: the guns in its nose, once everything else is gone) */
export function crowMuzzle(b: Boss, i: number, k: number): V3 {
  if (i < 0) return [k % 2 ? 2 : -2, -1.6, -58];
  return swivel(CROW_POS[i], crowYaw(b, i), crowEl(b, i), isCBox(i) ? boxTube(k) : isCPod(i) ? podHole(k) : isHow(i) ? [k % 2 ? 1.3 : -1.3, 5.4, -8.4] : [0, 0, i < 2 ? -14 : -11]);
}
/** the engines' pivots: they swing from straight back (1) to straight down (0) */
export const CROW_JET: V3 = [6.6, -0.4, 39];
