/* The Reaper: a hovering combine harvester built for war, from Chris's own 3D model (one unit there is seven here). Where
   its weapons sit and fire from, shared by the game (reaper.ts) and the drawing (render/bossReaper.ts). Boss frame: x across,
   y up, its threshing drum toward -z.
   Weapons: a gatling cannon each side (0, 1), a missile turret either side of its deck (2, 3), and two scythe arms (4, 5).
   Four armour plates hang along its sides (6 to 9). Its reactor sits in a ribcage at the back, behind a shield: the shield
   drops and the ribs part as the reactor rises. */
import type { Boss, V3 } from '../types';
import { swivel } from './gunshipShape';

const side = (i: number) => (i % 2 ? 1 : -1);
/** the middle of the drum, and how far it reaches either side */
export const DRUM: V3 = [0, -5.2, -29.5],
  DRUM_X = 28.5;
export const isScythe = (i: number) => i === 4 || i === 5;
/** a scythe arm's shoulder and elbow, how far its blade is raised, and how far it's swung in */
export const shoulder = (i: number): V3 => [side(i) * 23, 3, 4],
  elbow = (i: number): V3 => [side(i) * 36, 5, 21];
export const REST = 0.42;
/** a point on a scythe's forearm or blade: u along it from the elbow, h over it */
export const onScythe = (b: Boss, i: number, u: number, h = 0, x = 0): V3 => swivel(elbow(i), -side(i) * (b.segs?.[i]?.yw ?? 0.1), b.segs?.[i]?.el ?? REST, [x, h, -u]);

const AT: V3[] = [
  [-33, 4.5, -5],
  [33, 4.5, -5],
  [-14.5, 12, 5],
  [14.5, 12, 5],
];
const PLATE_Z = [-10, 8];
export function reaperPos(i: number, b: Boss): V3 {
  if (i < 4) return AT[i];
  if (i < 6) return onScythe(b, i, 15);
  return [side(i) * 31, -4.5, PLATE_Z[(i - 6) >> 1]];
}
export const reaperBox = (i: number): V3 => (i < 2 ? [4, 4, 9] : i < 4 ? [5.5, 4, 6] : i < 6 ? [3.5, 4, 9] : [2.5, 5, 7.5]);
export const reaperCore = (b: Boss): V3 => [0, 3 + b.open * 10, 14.5];
/** which way a gun or turret points at rest, and how far either side it can turn */
export const reaperArc = (i: number): [number, number] => (i < 2 ? [side(i) * 0.6, 1.3] : [0, 3.14]);
export const reaperYaw = (b: Boss, i: number) => b.segs?.[i]?.yw ?? 0;
export const reaperEl = (b: Boss, i: number) => b.segs?.[i]?.el ?? (i > 1 ? 0.12 : 0);
/** where barrel, tube or stretch of blade k fires from (-1: the emitters over its drum, once it's stripped) */
export function reaperMuzzle(b: Boss, i: number, k: number): V3 {
  if (i < 0) return [((k % 6) - 2.5) * 7, 4, -24];
  if (isScythe(i)) return onScythe(b, i, 34 + (k % 5) * 3, -k);
  return swivel(AT[i], reaperYaw(b, i), reaperEl(b, i), i < 2 ? [0, 0, -20] : [((k % 3) - 1) * 3, (Math.floor(k / 3) % 2 ? 1.5 : -1.5), -6.5]);
}
