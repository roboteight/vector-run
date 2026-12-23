/* The Ironclad: an armoured missile carrier on six wheels a side. Where its weapons sit and fire from, shared by the game
   (ironclad.ts) and the drawing (render/bossIron.ts). Boss frame: x across, y up, its cab toward -z.
   Weapons: rocket pods on turntables at the front (0, 1) and raised at the back (2, 3), and a gun turret on each front
   fender (4, 5). Its reactor rises through the roof of the armoured housing in the middle. The big missile on its back
   is no weapon you can shoot off: once in the air it chases you, and there you can shoot it down. */
import type { Boss, V3 } from '../types';
import { swivel } from './gunshipShape';

export const IRON_POS: V3[] = [
  [-20, -1, -6],
  [20, -1, -6],
  [-20, 9, 17],
  [20, 9, 17],
  [-32.5, -4.5, -20],
  [32.5, -4.5, -20],
];
export const ironBox = (i: number): V3 => (i < 4 ? [6, 5, 7] : [4, 3.5, 5]);
export const ironCore = (b: Boss): V3 => [0, 2 + b.open * 12, 1];
/** which way each points at rest, and how far either side it can turn: the front pair cover the front, the back pair the back */
export function ironArc(i: number): [number, number] {
  const s = i % 2 ? 1 : -1;
  return i < 2 ? [s * 0.4, 1.7] : i < 4 ? [s * 2.3, 1.7] : [s * 1, 1.6];
}
export const ironYaw = (b: Boss, i: number) => b.segs?.[i]?.yw ?? (i % 2 ? 0.25 : -0.25);
export const ironEl = (b: Boss, i: number) => b.segs?.[i]?.el ?? (i < 4 ? 0.25 : 0);
/** the big missile's pivot, its length, and how far it's raised (radians up from level, its nose toward the back) */
export const MSL_AT: V3 = [0, -4, 16],
  MSL_LEN = 31;
export const ironRaise = (b: Boss) => 0.3 + (b.msl ?? 0) * 0.85;
export function ironNose(b: Boss): V3 {
  const e = ironRaise(b);
  return [0, MSL_AT[1] + Math.sin(e) * MSL_LEN, MSL_AT[2] + Math.cos(e) * MSL_LEN];
}
/** where weapon i's tube or barrel k fires from (-1: the launchers in its housing, once it's stripped) */
export function ironMuzzle(b: Boss, i: number, k: number): V3 {
  if (i < 0) return [k % 2 ? 9 : -9, 10, 1];
  const p: V3 = i < 4 ? [((k % 3) - 1) * 3.4, (Math.floor(k / 3) - 0.5) * 4, -7.4] : [0, k % 2 ? 1 : -1, -15];
  return swivel(IRON_POS[i], ironYaw(b, i), ironEl(b, i), p);
}
