/* The Widow: a walking spider as tall as a tower. Where its legs, weapons and reactor are, shared by the game
   (spider.ts) and the drawing (render/bossSpider.ts). Boss frame: x across, y up, its head toward -z; its middle stands
   STAND above the ground.
   What you shoot: the armoured knee of each of its eight legs (0 to 7: even ones on its left, front to back); on the
   canopy over its back, two missile racks (8, 9), two gun turrets (10, 11) and a mortar (12); and the laser under its
   belly (13). Its reactor is in the tail of its body, and only opens once it's down. */
import type { Boss, V3 } from '../types';
import { swivel } from './gunshipShape';

export const STAND = 72,
  /** (its body on the ground) */
  LIES = 17;
/** how many legs it can lose before it falls */
export const LEGS_TO_FALL = 4;
const THIGH = 40,
  SHIN = 102;
export const isLeg = (i: number) => i < 8;
const sideOf = (i: number) => (i % 2 ? 1 : -1),
  rowOf = (i: number) => i >> 1;
export const hipAt = (i: number): V3 => [sideOf(i) * 12, 1, -25 + rowOf(i) * 10];
/** where a foot rests, from its middle: out wide, so there's room to fly between them; wider still once it's down */
export function restAt(i: number, down: boolean): [number, number] {
  const k = down ? 1.3 : 1;
  return [sideOf(i) * [62, 82, 82, 64][rowOf(i)] * k, [-80, -30, 28, 82][rowOf(i)] * k];
}
export const heightOf = (b: Boss) => b.hgt ?? STAND;
/** a leg now: hip, knee and foot */
export function legAt(b: Boss, i: number): { hip: V3; knee: V3; foot: V3 } {
  const hip = hipAt(i),
    r = restAt(i, b.crip === 'down'),
    foot: V3 = b.legs?.[i]?.now ?? [r[0], -heightOf(b), r[1]],
    d: V3 = [foot[0] - hip[0], foot[1] - hip[1], foot[2] - hip[2]],
    raw = Math.hypot(...d) || 1,
    L = Math.max(SHIN - THIGH + 1, Math.min(SHIN + THIGH - 1, raw)),
    u: V3 = [d[0] / raw, d[1] / raw, d[2] / raw],
    a = (THIGH * THIGH - SHIN * SHIN + L * L) / (2 * L),
    h = Math.sqrt(Math.max(0, THIGH * THIGH - a * a)),
    /* (the knee bends up) */
    n: V3 = [-u[1] * u[0], 1 - u[1] * u[1], -u[1] * u[2]],
    m = Math.hypot(...n) || 1;
  return { hip, knee: [hip[0] + u[0] * a + (n[0] / m) * h, hip[1] + u[1] * a + (n[1] / m) * h, hip[2] + u[2] * a + (n[2] / m) * h], foot };
}
/** the deck its weapons stand on */
export const DECK = 19;
const TOP: V3[] = [
  [-15, DECK + 5, 12],
  [15, DECK + 5, 12],
  [-14, DECK + 3.4, -9],
  [14, DECK + 3.4, -9],
  [0, DECK + 5.5, 1],
  [0, -14.5, 2],
];
export const spiderPos = (i: number, b: Boss): V3 => (isLeg(i) ? legAt(b, i).knee : TOP[i - 8]);
export const SPIDER_BOX = (i: number): V3 => (isLeg(i) ? [6, 6, 6] : i < 10 ? [4.4, 3.6, 4.4] : i < 12 ? [3.8, 3.2, 3.8] : i === 12 ? [4.2, 4, 4.2] : [4.4, 4.2, 4.4]);
export const SPIDER_CORE: V3 = [0, 8, 53];
export const spiderYaw = (b: Boss, i: number) => b.segs?.[i]?.yw ?? (i < 12 ? sideOf(i) * 0.5 : 0);
export const spiderEl = (b: Boss, i: number) => (i < 10 ? 0.15 + (b.segs?.[i]?.el ?? 0) * 0.5 : (b.segs?.[i]?.el ?? 0));
/** where weapon i's barrel or tube k fires from */
export function spiderMuzzle(b: Boss, i: number, k: number): V3 {
  if (i < 0) return [k % 2 ? 3 : -3, -2, -37];
  const o = TOP[i - 8];
  if (i < 10) return swivel(o, spiderYaw(b, i), spiderEl(b, i), [((k % 3) - 1) * 2.5, (Math.floor(k / 3) - 0.5) * 2.6, -5]);
  if (i < 12) return swivel(o, spiderYaw(b, i), spiderEl(b, i), [k % 2 ? 1.2 : -1.2, 0.4, -12]);
  if (i === 12) return [o[0] + ((k % 2) - 0.5) * 3.4, o[1] + 6, o[2] + ((k >> 1) % 2 ? 1.7 : -1.7)];
  return spiderLens(b);
}
/** the belly laser's lens: on a ball that turns to face you */
export function spiderLens(b: Boss): V3 {
  return swivel(TOP[5], b.lzY ?? 0, b.lzE ?? -0.5, [0, 0, -7]);
}
