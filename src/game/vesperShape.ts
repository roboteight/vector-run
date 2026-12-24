/* The Vesper: a heavy armoured tilt-rotor gunship, from Chris's model. Where its weapons sit and fire from, shared by the
   game (vesper.ts) and the drawing (render/bossVesper.ts). Boss frame: x across, y up, its nose toward -z.
   Weapons: three rotary guns on top of each wing (0-2 left, 3-5 right), a big missile launcher under each wing (6, 7) and
   a laser cannon under its belly (8). Prime and Omega add two missile launchers on the tail (9, 10) and a gun turret
   under it (11). A rotor on each wing tip tips forward when it means to fly at you. Its reactor is in its back, behind
   the wings, under two sliding cowls. */
import type { Boss, V3 } from '../types';
import { swivel } from './gunshipShape';

export const VESPER_POS: V3[] = [
  [-15, 8.6, -3],
  [-23, 8.4, -3],
  [-31, 8.2, -3],
  [15, 8.6, -3],
  [23, 8.4, -3],
  [31, 8.2, -3],
  [-23.5, -4.4, -2],
  [23.5, -4.4, -2],
  [0, -9, -8],
  [-9, 6.6, 41],
  [9, 6.6, 41],
  [0, -6.6, 25],
];
/** half sizes, for aiming at them */
export const VESPER_BOX: V3[] = [
  ...Array.from({ length: 6 }, (): V3 => [2.6, 2.6, 5]),
  [5.6, 3.8, 8],
  [5.6, 3.8, 8],
  [4, 3.4, 9],
  [4, 2.8, 5.5],
  [4, 2.8, 5.5],
  [3, 2.8, 4],
];
/** what each weapon is */
export const isVGun = (i: number) => i < 6 || i === 11;
export const isVPod = (i: number) => i === 6 || i === 7 || i === 9 || i === 10;
export const V_LASER = 8;
/** the pivot each wing-tip rotor tips about, how far up its housing the hub is, and how long its blades are */
export const NAC: V3 = [44, 4, -1];
export const HUB = 12;
export const BLADE = 27;
/** how far forward the rotors tip at most */
export const TILT = 1.39;
/** a point in a rotor's housing (y along its shaft), tipped forward by a, to the boss's frame (s: -1 left, 1 right) */
export const tilted = (s: number, a: number, p: V3): V3 => [s * NAC[0] + p[0], NAC[1] + p[1] * Math.cos(a) + p[2] * Math.sin(a), NAC[2] - p[1] * Math.sin(a) + p[2] * Math.cos(a)];
/** its reactor rides up out of its back as the cowls slide apart, so you can hit it from any side */
export const vesperCore = (b: Boss): V3 => [0, 6 + b.open * 10, 9];
/** which way a weapon points at rest, and how far either side it can turn (radians, 0 is straight ahead) */
export const vesperArc = (i: number): [number, number] => (i < 6 ? [0, 1.25] : i === 6 || i === 7 ? [0, 0.8] : i === V_LASER ? [0, 1.9] : i === 11 ? [3.14, 2.4] : [0, 3.14]);
export const vesperYaw = (b: Boss, i: number) => (i === V_LASER ? (b.lzY ?? 0) : (b.segs?.[i]?.yw ?? vesperArc(i)[0]));
export const vesperEl = (b: Boss, i: number) => (i === V_LASER ? (b.lzE ?? 0) : (b.segs?.[i]?.el ?? 0));
/** the end of its laser's barrel */
export const vesperLens = (b: Boss): V3 => swivel(VESPER_POS[V_LASER], vesperYaw(b, V_LASER), vesperEl(b, V_LASER), [0, -0.4, -21]);
/** where weapon i's barrel or tube k fires from (-1: the gun in its nose, once everything else is gone) */
export function vesperMuzzle(b: Boss, i: number, k: number): V3 {
  if (i < 0) return [k % 2 ? 1.6 : -1.6, -4, -39];
  if (i === V_LASER) return vesperLens(b);
  return swivel(VESPER_POS[i], vesperYaw(b, i), vesperEl(b, i), isVPod(i) ? podTube(i, k) : [0, 0, -13]);
}
/** a launcher's tube k (two rows of three), in the launcher's own frame */
export const podTube = (i: number, k: number): V3 => {
  const s = i > 8 ? 0.72 : 1;
  return [((k % 3) - 1) * 3.2 * s, (Math.floor(k / 3) % 2 ? -1.6 : 1.6) * s, -9 * s];
};
