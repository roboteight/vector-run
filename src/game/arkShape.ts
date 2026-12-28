/* The last two bosses' parts, shared by the game (ark.ts) and the drawing (render/nightfall.ts, render/matriarch.ts). Boss frame, in metres:
   x across, y up, the nose toward -z.
   Nightfall: four gun pods round its reactor (0 to 3) and the claw at the tip of each of its eight ribs (4 to 11).
   The Matriarch: a cannon under each wing (0, 1), four missile racks on her back (2 to 5), the sting in her tail (6), and her four jaws (7 to 10),
   which can only be hit once the rest has gone. Their reactors are out of reach until they've just fired their beam, or have nothing left. */
import type { Boss, V3 } from '../types';

/** how many metres to each unit of their models */
export const NK = 8,
  MK = 3.6,
  /** how far past the end of their sectors they hang */
  ARK_AT = 290,
  /** (Nightfall is 280 across: it hangs well back, so you can see all of it) */
  NIGHT_AT = 450;
const TAU = Math.PI * 2;

/** the angle of Nightfall's rib i, and of its gun pod i */
export const ribAng = (i: number, t: number) => (i / 8) * TAU + t * 0.03;
const podAng = (i: number, t: number) => (i / 4) * TAU + 0.785 + t * 0.03;
export const isClaw = (i: number) => i > 3;
export const nightPos = (i: number, b: Boss): V3 => {
  const [a, r, y] = isClaw(i) ? [ribAng(i - 4, b.t), 17.4, 0.2] : [podAng(i, b.t), 5.3, -1.3];
  return [Math.sin(a) * r * NK, y * NK, Math.cos(a) * r * NK];
};
export const nightBox = (i: number): V3 => (isClaw(i) ? [8, 13, 8] : [10, 14, 10]);
export const NIGHT_CORE: V3 = [0, -0.2 * NK, 0];
export const nightLens = (): V3 => [0, -15.4 * NK, 0];
export function nightMuzzle(b: Boss, i: number, k: number): V3 {
  if (i < 0) return nightLens();
  const p = nightPos(i, b);
  return isClaw(i) ? [p[0], p[1] - 10, p[2]] : [p[0] + (k % 2 ? 3 : -3), p[1] - 14, p[2]];
}

/** how her tail sways: k from 0 at its root to 1 at the sting (in the model's own units, mouth toward +z) */
export const tailAt = (k: number, t: number): V3 => [Math.sin(t * 0.8 + k * 2.2) * k * 1.5, 0.1 + k * k * 1.4 + Math.sin(t * 0.6) * k * 0.4, -11.4 - k * 13];
export const JAW_ANG = [0.785, 2.356, 3.927, 5.498];
/** how far a jaw hangs open, and a point along it */
export const jawSwing = (n: number, t: number, jaws: number) => -0.24 + 0.5 * jaws + Math.sin(t * 1.4 + JAW_ANG[n]) * 0.03;
export const jawPt = (n: number, g: number, out: number, z: number): V3 => {
  const r = 3.95 + out * Math.cos(g) + z * Math.sin(g);
  return [Math.cos(JAW_ANG[n]) * r, 0.1 + Math.sin(JAW_ANG[n]) * r * 0.95, 10.6 + z * Math.cos(g) - out * Math.sin(g)];
};
export const isRack = (i: number) => i > 1 && i < 6;
export const STING = 6;
export const isJaw = (i: number) => i > 6;
const RACK: V3[] = [[-2.1, 3.9, 3.7], [2.1, 3.9, 3.7], [-2.1, 3.9, -1.1], [2.1, 3.9, -1.1]];
/** a point on her model, in the boss's frame (she's turned round: her mouth is at the front) */
export const mWorld = (p: V3): V3 => [-p[0] * MK, p[1] * MK, -p[2] * MK];
export const matronPos = (i: number, b: Boss): V3 => mWorld(i < 2 ? [i ? 7.4 : -7.4, 2.3, 0.4] : isRack(i) ? RACK[i - 2] : i === STING ? tailAt(1, b.t) : jawPt(i - 7, jawSwing(i - 7, b.t, b.jw ?? 0.35), 1.2, 4.6));
export const matronBox = (i: number): V3 => (i < 2 ? [4, 4, 11] : isRack(i) ? [4, 4, 6] : i === STING ? [5, 5, 7] : [7, 7, 11]);
export const MATRON_CORE: V3 = mWorld([0, 0.1, 8.2]);
export const throat = (): V3 => mWorld([0, 0.1, 10.4]);
export function matronMuzzle(b: Boss, i: number, k: number): V3 {
  if (i < 0 || isJaw(i)) return throat();
  if (i < 2) return mWorld([(i ? 7.4 : -7.4) + (k % 2 ? 0.32 : -0.32), 2.25, 4.4]);
  if (i === STING) return mWorld(tailAt(1, b.t).map((x, n) => x + [0, 1, -4][n]) as V3);
  const [x, y, z] = RACK[i - 2];
  return mWorld([x + ((k % 3) - 1) * 0.45, y + (k % 6 > 2 ? 0.3 : -0.3), z + 1.5]);
}
