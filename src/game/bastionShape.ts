/* The Bastion: a squat walking fortress on two legs that bend like a bird's, from Chris's own 3D model (one unit there is six
   here). Where its weapons sit and fire from, shared by the game (bastion.ts) and the drawing (render/bossBastion.ts). Boss
   frame: x across, y up, its chest toward -z, its middle at chest height. Its body turns to face you on a ring at the waist,
   while its hips and legs point the way it's walking.
   Weapons: a turning missile turret on its back (0), a revolver missile launcher on each shoulder (1, 2), a heat-seeking grenade launcher each side
   (3, 4), a Gatling gun on each thigh (5, 6) and a pair on the front corners of its hips (7, one target). Its knees (8, 9) are the toughest thing on it. Its reactor is behind the doors in its chest. */
import type { Boss, V3 } from '../types';
import { swivel } from './gunshipShape';

/** how high its middle rides over its feet */
export const BASTION_H = 44,
  /** seconds the small mushroom cloud lasts once it's gone */
  CLOUD_T = 4;
export const bSide = (i: number) => (i % 2 ? 1 : -1);
export const isMini = (i: number) => i > 4 && i < 8;
/** a knee: break either and it falls */
export const isKnee = (i: number) => i > 7;
/** the weapons it still has */
export const bastionGuns = (b: Boss) => b.segs.filter((g) => !g.gone && !isKnee(g.i)).length;
export const isDrum = (i: number) => i === 1 || i === 2;
/** a sixth of a turn: one chamber of a shoulder launcher */
export const CHAMBER = Math.PI / 3;
/** where chamber k of a shoulder launcher is now. The one at the top is lined up with the open bay */
export function drumTube(b: Boss, i: number, k: number): V3 {
  const a = Math.PI / 2 + (b.segs?.[i]?.spn ?? 0) - k * CHAMBER;
  return [Math.cos(a) * 4.3, Math.sin(a) * 4.3, -13];
}
/** a point on its hips, which turn under it */
export const lower = (b: Boss, p: V3): V3 => swivel([0, 0, 0], b.ty ?? 0, 0, p);

/** the length of each leg bone, and an ankle's height over the ground */
const BONE = 18.4,
  ANKLE = 6.7;
/** where foot i (0 left, 1 right) rests, in the hips' frame, across and along */
export const footRest = (i: number): [number, number] => [bSide(i) * 15.5, -0.8];
export function bLegAt(b: Boss, i: number): { hip: V3; knee: V3; ankle: V3; foot: V3 } {
  const s = bSide(i),
    hip = lower(b, [s * 12.9, -16.2, 2.1]),
    r = footRest(i),
    /* (still coming down the rail: it strides on the spot) */
    w = b.phase === 'in' ? b.t * 5 + (i ? 3.14 : 0) : 0,
    st = b.phase === 'in' ? 1 : 0,
    foot = b.legs ? b.legs[i].now : lower(b, [r[0], -BASTION_H + Math.max(0, Math.sin(w)) * 6 * st, r[1] + Math.cos(w) * 8 * st]),
    ankle: V3 = [foot[0], foot[1] + ANKLE, foot[2]],
    d: V3 = [ankle[0] - hip[0], ankle[1] - hip[1], ankle[2] - hip[2]],
    m = Math.hypot(...d) || 1,
    k = Math.min(1, (BONE * 1.99) / m),
    u = d.map((x) => x / m) as V3,
    L = (m * k) / 2;
  if (k < 1) for (let j = 0; j < 3; j++) ankle[j] = hip[j] + d[j] * k;
  /* (the knee goes back, as a bird's does, and the shin comes forward from it) */
  const f = lower(b, [s * 0.16, 0, 1]),
    dot = f[0] * u[0] + f[1] * u[1] + f[2] * u[2],
    n = f.map((x, j) => x - u[j] * dot) as V3,
    nm = Math.hypot(...n) || 1,
    h = Math.sqrt(Math.max(0, BONE * BONE - L * L));
  return { hip, knee: [0, 1, 2].map((j) => hip[j] + u[j] * L + (n[j] / nm) * h) as V3, ankle, foot };
}

/** the pair of guns on its hips: where the left (-1) or right (1) one is mounted, high and wide, and how big they are beside the thigh guns */
export const HIP_GUN = 0.8;
export const hipGun = (b: Boss, q: number): V3 => lower(b, [q * 9.8, -14.6, -7.4]);

export function bastionPos(i: number, b: Boss): V3 {
  const s = bSide(i);
  if (!i) return [0, 19.6, 6.9];
  if (isKnee(i)) return bLegAt(b, i % 2).knee;
  if (i < 3) return [s * 18.9, 9.3, -0.9];
  if (i < 5) return [s * 15.3, -1.5, -2.7];
  if (i === 7) return lower(b, [0, -14.6, -7.4]);
  const l = bLegAt(b, i % 2),
    o = lower(b, [s * 8.2, 1, -1]);
  return [0, 1, 2].map((j) => l.hip[j] + (l.knee[j] - l.hip[j]) * 0.45 + o[j]) as V3;
}
export const bastionBox = (i: number): V3 => (!i ? [9.7, 5, 7] : i < 3 ? [7, 7, 13] : i < 5 ? [3.4, 3, 7] : isKnee(i) ? [4.6, 4.6, 4.6] : i === 7 ? [13, 3.8, 9] : [3.8, 3.8, 10]);
export const bastionCore = (b: Boss): V3 => [0, 2.1, -4 - b.open * 10.5];
/** which way a weapon points at rest, and how far either side it can turn */
export const bastionArc = (b: Boss, i: number): [number, number] =>
  !i ? [0, 3.14] : i < 3 ? [0, 0.55] : i < 5 ? [bSide(i) * 0.15, 0.75] : i < 7 ? [(b.ty ?? 0) + bSide(i) * 0.2, 1.2] : [b.ty ?? 0, 1.7];
export const bastionYaw = (b: Boss, i: number) => b.segs?.[i]?.yw ?? bastionArc(b, i)[0];
export const bastionEl = (b: Boss, i: number) => b.segs?.[i]?.el ?? (!i ? 0.35 : i > 2 && i < 5 ? 0.25 : 0);
/** tube k of a launcher, in its own frame, at its mouth */
export const bTube = (i: number, k: number): V3 => {
  if (!i) return [((k % 4) - 1.5) * 4.3, (k >> 2) % 2 ? 2 : -2, -7.2];
  return [k % 2 ? 1.45 : -1.45, (k >> 1) % 2 ? 1.2 : -1.2, -8];
};
/** where barrel or tube k fires from (-1: the slit of its visor, once it's stripped) */
export function bastionMuzzle(b: Boss, i: number, k: number): V3 {
  if (i < 0) return [((k % 6) - 2.5) * 2.2, 5.4, -13];
  /* (the pair on its hips fire in turn) */
  if (i === 7) return swivel(hipGun(b, k % 2 ? 1 : -1), bastionYaw(b, i), bastionEl(b, i), [0, 0, -18 * HIP_GUN]);
  const t: V3 = isMini(i) ? [0, 0, -18] : isDrum(i) ? ((b.segs?.[i]?.door ?? 0) > 0.5 ? drumTube(b, i, k) : [0, 4.3, -13]) : bTube(i, k);
  return swivel(bastionPos(i, b), bastionYaw(b, i), bastionEl(b, i), t);
}
