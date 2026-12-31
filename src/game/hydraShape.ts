/* The Hydra: a sky carrier made of three hulls side by side, a great gun in the nose of each ("The Trident", one of nine drafts, picked by Chris
   in place of his three snaking heads). Where its weapons sit and fire from, shared by the game (hydra.ts) and the drawing
   (render/bossHydra.ts). Boss frame: x across, y up, its noses toward -z.
   Weapons: the great guns, still called its heads (0 left, 1 middle, 2 right), a twin railgun on its back (3), a missile pod at the front of
   each flight deck (4, 5), a small quick-firing turret on each canard (6, 7), and an armour wall across each deck (8, 9) with a twin artillery
   mortar behind it (10, 11). Shot off, a side gun takes its whole hull with it.
   Its reactor is under its chin, behind two shutters: they slide apart and it comes forward. */
import type { Boss, V3 } from '../types';
import { swivel } from './gunshipShape';

export const isHead = (i: number) => i < 3;
/** how much bigger than its drawing units it is, and how far out its side hulls are */
export const HK = 3.2,
  SIDE = 23;
/** where each great gun is seated, in the nose of its hull */
const GUN: V3[] = [
  [-SIDE, -0.5, -19.5],
  [0, -0.6, -28],
  [SIDE, -0.5, -19.5],
];
export const headAt = (_: Boss, i: number): V3 => GUN[i];
const AT: V3[] = [
  [0, 10.4, -7],
  [-13.4, 5.8, -6],
  [13.4, 5.8, -6],
  [-9.4, 3.6, -19],
  [9.4, 3.6, -19],
  [-13.4, 5.4, 1.6],
  [13.4, 5.4, 1.6],
  [-13.4, 8, 10],
  [13.4, 8, 10],
];
/** the artillery mortars on its decks */
export const isMortar = (i: number) => i > 9;
export const hydraPos = (i: number, _b?: Boss): V3 => (isHead(i) ? GUN[i] : AT[i - 3]);
export const hydraBox = (i: number): V3 => (isHead(i) ? [4.5, 4.5, 9] : i === 3 ? [5, 3, 8] : i < 6 ? [4.5, 3.5, 5] : i < 8 ? [3, 2.5, 4] : i < 10 ? [5.4, 3.4, 1.6] : [5, 4.5, 5.5]);
export const hydraCore = (b: Boss): V3 => [0, -8.5, -7 - b.open * 17];
/** which way it points at rest, and how far either side it can turn */
export const hydraArc = (i: number): [number, number] => (isHead(i) ? [0, 0.4] : i === 3 ? [0, 3.14] : i < 6 || i > 9 ? [0, i > 9 ? 3.14 : 1.5] : [i % 2 ? 0.3 : -0.3, 2]);
export const hydraYaw = (b: Boss, i: number) => b.segs?.[i]?.yw ?? hydraArc(i)[0];
export const hydraEl = (b: Boss, i: number) => b.segs?.[i]?.el ?? (i === 4 || i === 5 ? 0.25 : isMortar(i) ? 0.9 : 0);
/** where barrel or tube k fires from (-1: round the flak port under its chin, once it's stripped) */
export function hydraMuzzle(b: Boss, i: number, k: number): V3 {
  if (i < 0) return [Math.cos(k * 0.785) * 5, -9 + Math.sin(k * 0.785) * 2, -14];
  const p: V3 = isHead(i) ? [k % 2 ? 0.8 : -0.8, 0, i === 1 ? -16 : -13] : isMortar(i) ? [k % 2 ? 1.9 : -1.9, 0.6, -10] : i === 3 ? [k % 2 ? 2.4 : -2.4, 0, -21] : i < 6 ? [((k % 3) - 1) * 2.4, Math.floor(k / 3) % 2 ? 1.2 : -1.2, -5.5] : [k % 2 ? 0.8 : -0.8, 0, -7];
  return swivel(hydraPos(i, b), hydraYaw(b, i), hydraEl(b, i), p);
}
