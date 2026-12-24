/* The Widow: a walking spider as tall as a tower. Where its legs, weapons and reactor are, shared by the game
   (spider.ts) and the drawing (render/bossSpider.ts). Boss frame: x across, y up, its head toward -z; its middle stands
   STAND above the ground.
   What you shoot: the joints of each of its eight legs (0 to 7: even ones on its left, front to back), one at a time from the bottom
   up: ankle, knee, then shoulder, which takes the leg off, with a minigun either side of the one to shoot; on the
   canopy over its back, two missile racks (8, 9), two gun turrets (10, 11) and a mortar (12); and the laser under its
   belly (13). Once it's down, two big missile turrets rise out of its back (14, 15). Its reactor is in the tail of its body, and only opens once it's down. */
import type { Boss, V3 } from '../types';
import { swivel } from './gunshipShape';

export const STAND = 72,
  /** (its body on the ground) */
  LIES = 17;
/** how many legs it can lose before it falls */
export const LEGS_TO_FALL = 4;
const COXA = 13,
  THIGH = 42,
  SHIN = 72,
  CLAW = 28;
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
/** a leg now, in four parts: from the hip a short one out to the shoulder, up to the knee you shoot, down to the ankle,
    and a claw that stands nearly upright. All three joints between them bend as it walks */
export function legAt(b: Boss, i: number): { hip: V3; root: V3; knee: V3; ankle: V3; foot: V3; side: V3 } {
  const hip = hipAt(i),
    down = b.crip === 'down',
    r = restAt(i, down),
    l = b.legs?.[i],
    foot: V3 = l?.now ?? [r[0], -heightOf(b), r[1]],
    w = Math.hypot(foot[0] - hip[0], foot[2] - hip[2]) || 1,
    /* the way it reaches, seen from above, and how far through lifting a step it is */
    ox = (foot[0] - hip[0]) / w,
    oz = (foot[2] - hip[2]) / w,
    up = l && l.t < 1 ? Math.sin(l.t * Math.PI) : 0,
    e = (down ? 0.75 : 0.45) + up * 0.45,
    /* (lifting, it folds its claw under) */
    q = (down ? 0.55 : 0.3) - up * 0.85,
    root: V3 = [hip[0] + ox * Math.cos(e) * COXA, hip[1] + Math.sin(e) * COXA, hip[2] + oz * Math.cos(e) * COXA],
    ankle: V3 = [foot[0] - ox * Math.sin(q) * CLAW, foot[1] + Math.cos(q) * CLAW, foot[2] - oz * Math.sin(q) * CLAW],
    d: V3 = [ankle[0] - root[0], ankle[1] - root[1], ankle[2] - root[2]],
    raw = Math.hypot(...d) || 1,
    L = Math.max(SHIN - THIGH + 1, Math.min(SHIN + THIGH - 1, raw)),
    u: V3 = [d[0] / raw, d[1] / raw, d[2] / raw],
    a = (THIGH * THIGH - SHIN * SHIN + L * L) / (2 * L),
    h = Math.sqrt(Math.max(0, THIGH * THIGH - a * a)),
    /* (the knee bends up) */
    n: V3 = [-u[1] * u[0], 1 - u[1] * u[1], -u[1] * u[2]],
    m = Math.hypot(...n) || 1;
  return { hip, root, knee: [root[0] + u[0] * a + (n[0] / m) * h, root[1] + u[1] * a + (n[1] / m) * h, root[2] + u[2] * a + (n[2] / m) * h], ankle, foot, side: [-oz, 0, ox] };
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
/** the missile turrets that rise out of its back once it's down */
export const isTurret = (i: number) => i >= 14;
/** (stowed inside it, then up clear of the canopy) */
const turretAt = (b: Boss, i: number): V3 => [sideOf(i) * 11.5, 12 + (b.tur ?? 0) * 20, 28];
/** the joints of a leg you shoot, from the bottom up */
export const JOINTS = ['ankle', 'knee', 'root'] as const;
export const jointAt = (b: Boss, i: number): V3 => legAt(b, i)[JOINTS[b.segs?.[i]?.stg ?? 0]];
export const spiderPos = (i: number, b: Boss): V3 => (isLeg(i) ? jointAt(b, i) : isTurret(i) ? turretAt(b, i) : TOP[i - 8]);
export const SPIDER_BOX = (i: number): V3 => (isLeg(i) ? [6, 6, 6] : isTurret(i) ? [5.4, 4.4, 8] : i < 10 ? [4.4, 3.6, 4.4] : i < 12 ? [3.8, 3.2, 3.8] : i === 12 ? [4.2, 4, 4.2] : [4.4, 4.2, 4.4]);
export const SPIDER_CORE: V3 = [0, 8, 53];
export const spiderYaw = (b: Boss, i: number) => b.segs?.[i]?.yw ?? (i < 12 ? sideOf(i) * 0.5 : 0);
export const spiderEl = (b: Boss, i: number) => (!isLeg(i) && i < 10 ? 0.15 + (b.segs?.[i]?.el ?? 0) * 0.5 : (b.segs?.[i]?.el ?? 0));
/** the minigun on one side (s: -1 or 1) of the joint to shoot next on leg i: it goes when the joint does, and the next one up brings out its own */
export function legGunAt(b: Boss, i: number, s: number): V3 {
  const l = legAt(b, i),
    o = l[JOINTS[b.segs?.[i]?.stg ?? 0]];
  return [o[0] + l.side[0] * s * 9, o[1], o[2] + l.side[2] * s * 9];
}
/** where weapon i's barrel or tube k fires from */
export function spiderMuzzle(b: Boss, i: number, k: number): V3 {
  if (i < 0) return [k % 2 ? 3 : -3, -2, -37];
  if (isLeg(i)) return swivel(legGunAt(b, i, k % 2 ? 1 : -1), spiderYaw(b, i), spiderEl(b, i), [0, 0, -10]);
  if (isTurret(i)) return swivel(turretAt(b, i), spiderYaw(b, i), spiderEl(b, i), [k % 2 ? 2.5 : -2.5, 0, -9]);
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
