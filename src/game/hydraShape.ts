/* The Hydra: a three-headed sky carrier, from Chris's own 3D model (one unit there is five here). Where its weapons sit and
   fire from, shared by the game (hydra.ts) and the drawing (render/bossHydra.ts). Boss frame: x across, y up, its heads
   toward -z.
   Weapons: three heads on snaking necks (0 left, 1 middle, 2 right), a twin railgun on its back (3), a missile pod on each
   shoulder (4, 5) and a small quick-firing turret in front of each (6, 7). An armour plate covers the front of each wing (8, 9), with a twin
   artillery mortar behind it (10, 11).
   Its reactor is in its chest, behind two shutters: they slide apart and it comes forward. */
import type { Boss, V3 } from '../types';
import { swivel } from './gunshipShape';

export const isHead = (i: number) => i < 3;
/** where each neck leaves the body */
export const NECK: V3[] = [
  [-14, 2.5, -11],
  [0, 7.5, -12],
  [14, 2.5, -11],
];
/** where a head is now: weaving, and reaching out at you as it strikes */
export function headAt(b: Boss, i: number): V3 {
  const [x, y, z] = NECK[i],
    a = b.t * 1.35 + i * 2.1,
    out = b.segs?.[i]?.out ?? 0,
    s = i - 1;
  return [x + s * (11 + out * 3) + Math.sin(a) * 5, y + (s ? 6 : 15) + Math.sin(a * 2) * 2.6 - out * 3, z - 24 - Math.cos(a) * 3 - out * 13];
}
/** along neck i, from the body (0) to the head (1): arched, with a ripple running down it */
export function neckAt(b: Boss, i: number, u: number): V3 {
  const A = NECK[i],
    H = headAt(b, i),
    w = Math.sin(u * 3.1416),
    q = b.t * 2.6 + i * 2.1 + u * 4;
  return [A[0] + (H[0] - A[0]) * u + Math.sin(q) * 2 * w, A[1] + (H[1] - A[1]) * u + (6 + Math.cos(q) * 1.4) * w, A[2] + (H[2] - A[2]) * u];
}
const AT: V3[] = [
  [0, 15.5, 6],
  [-14.5, 13.6, 2],
  [14.5, 13.6, 2],
  [-9.5, 12.4, -7],
  [9.5, 12.4, -7],
  [-30.5, 3, -5],
  [30.5, 3, -5],
  [-26, 7.4, 6],
  [26, 7.4, 6],
];
/** the artillery mortars on its wings */
export const isMortar = (i: number) => i > 9;
export const hydraPos = (i: number, b: Boss): V3 => (isHead(i) ? headAt(b, i) : AT[i - 3]);
export const hydraBox = (i: number): V3 => (isHead(i) ? [5, 5, 7] : i === 3 ? [5, 3, 8] : i < 6 ? [4.5, 3.5, 5] : i < 8 ? [3, 2.5, 4] : i < 10 ? [13, 3.5, 4.5] : [5, 4.5, 5.5]);
export const hydraCore = (b: Boss): V3 => [0, -0.5, -9 - b.open * 11];
/** which way it points at rest, and how far either side it can turn */
export const hydraArc = (i: number): [number, number] => (isHead(i) ? [(i - 1) * 0.15, 1.2] : i === 3 ? [0, 3.14] : i < 6 || i > 9 ? [0, i > 9 ? 3.14 : 1.5] : [i % 2 ? 0.3 : -0.3, 2]);
export const hydraYaw = (b: Boss, i: number) => b.segs?.[i]?.yw ?? hydraArc(i)[0];
export const hydraEl = (b: Boss, i: number) => b.segs?.[i]?.el ?? (i === 4 || i === 5 ? 0.25 : isMortar(i) ? 0.9 : 0);
/** where barrel, tube or jaw k fires from (-1: round the flak port under its chest, once it's stripped) */
export function hydraMuzzle(b: Boss, i: number, k: number): V3 {
  if (i < 0) return [Math.cos(k * 0.785) * 5, -8 + Math.sin(k * 0.785) * 2, -12];
  const p: V3 = isHead(i) ? [0, 0, -10] : isMortar(i) ? [k % 2 ? 1.9 : -1.9, 0.6, -10] : i === 3 ? [k % 2 ? 2.4 : -2.4, 0, -21] : i < 6 ? [((k % 3) - 1) * 2.4, Math.floor(k / 3) % 2 ? 1.2 : -1.2, -5.5] : [k % 2 ? 0.8 : -0.8, 0, -7];
  return swivel(hydraPos(i, b), hydraYaw(b, i), hydraEl(b, i), p);
}
