/* The Maw: a heavy attack helicopter. Where its weapons sit and fire from, shared by the game (gunship.ts) and the
   drawing (render/bossGunship.ts). Boss frame: x across, y up, its nose toward -z.
   Weapons: missile boxes on the wingtips (0, 1), rocket pods under the short wings (2, 3), gun pods inboard of them
   (4, 5), the cannon turret under its chin (6), a gun in each side door (7, 8) and one under its tail (9). Prime and
   Omega add a second pair of wings behind the engines, with missile boxes on their tips (10, 11) and gun pods on top
   (12, 13), and a second cannon turret under the belly (14). Its reactor is
   up behind the rotor mast, between the engines, under two sliding cowls. */
import type { Boss, V3 } from '../types';

export const GUNSHIP_POS: V3[] = [
  [-22.5, -1.2, 0],
  [22.5, -1.2, 0],
  [-17, -4.6, 0],
  [17, -4.6, 0],
  [-11.5, -4.4, -1],
  [11.5, -4.4, -1],
  [0, -8, -25],
  [-6.6, -1.5, 12],
  [6.6, -1.5, 12],
  [0, -1.2, 27],
  [-18, 3.4, 23],
  [18, 3.4, 23],
  [-11.5, 6.2, 22],
  [11.5, 6.2, 22],
  [0, -9.2, 1],
];
/** half sizes, for aiming at them */
export const GUNSHIP_BOX: V3[] = [
  [2.6, 2.4, 5],
  [2.6, 2.4, 5],
  [2.4, 2.4, 6.5],
  [2.4, 2.4, 6.5],
  [1.8, 1.8, 6],
  [1.8, 1.8, 6],
  [3, 2.8, 4],
  [2.2, 2.2, 3],
  [2.2, 2.2, 3],
  [2.4, 2.2, 3],
  [2.6, 2.4, 5],
  [2.6, 2.4, 5],
  [1.8, 1.8, 6],
  [1.8, 1.8, 6],
  [3, 2.8, 4],
];
/** what each weapon is */
export const isBox = (i: number) => i === 0 || i === 1 || i === 10 || i === 11;
export const isPod = (i: number) => i === 4 || i === 5 || i === 12 || i === 13;
/** the two cannon turrets, which never stop following you */
export const isChin = (i: number) => i === 6 || i === 14;
/** how high its main rotor turns: well clear of the reactor when that's up */
export const ROTOR = 25;
/** it rides up from between the engines as the cowls open, so you can hit it from any side, and stops short of the rotor */
export const gunshipCore = (b: Boss): V3 => [0, 9.6 + b.open * 5, 10];
/** which weapons turn on their own */
export const swivels = (i: number) => (i >= 6 && i <= 9) || i === 14;
/** which way it points at rest, and how far either side it can turn (radians, 0 is straight ahead) */
export const gunshipArc = (i: number): [number, number] =>
  isBox(i) ? [0, 1.5] : i < 6 || isPod(i) ? [0, 0.6] : i === 14 ? [0, 3.14] : i === 6 ? [0, 2] : i === 7 ? [-1.57, 1.1] : i === 8 ? [1.57, 1.1] : [3.14, 1.3];

/** a point in a weapon's own frame (muzzle toward -z), turned by a and raised by e, to the boss's frame */
export function swivel(o: V3, a: number, e: number, p: V3): V3 {
  const ce = Math.cos(e),
    se = Math.sin(e),
    y = p[1] * ce - p[2] * se,
    z = p[1] * se + p[2] * ce,
    c = Math.cos(a),
    s = Math.sin(a);
  return [o[0] + p[0] * c - z * s, o[1] + y, o[2] + p[0] * s + z * c];
}
export const gunshipYaw = (b: Boss, i: number) => (swivels(i) ? (b.segs?.[i]?.yw ?? gunshipArc(i)[0]) : 0);
export const gunshipEl = (b: Boss, i: number) => (swivels(i) ? (b.segs?.[i]?.el ?? 0) : 0);
/** where weapon i's barrel or tube k fires from */
export function gunshipMuzzle(b: Boss, i: number, k: number): V3 {
  if (i < 0) return [k % 2 ? 1.2 : -1.2, 7, -6];
  const o = GUNSHIP_POS[i];
  if (isBox(i)) return [o[0] + ((k % 2) - 0.5) * 2.4, o[1] + ((k >> 1) % 2 ? -1.1 : 1.1), o[2] - 5.4];
  if (i < 4) {
    const a = ((k - 1) / 6) * 6.283;
    return k ? [o[0] + Math.cos(a) * 1.3, o[1] + Math.sin(a) * 1.3, o[2] - 6.8] : [o[0], o[1], o[2] - 6.8];
  }
  if (isPod(i)) return [o[0] + (k % 2 ? 0.6 : -0.6), o[1], o[2] - 9];
  return swivel(o, gunshipYaw(b, i), gunshipEl(b, i), [k % 2 ? 0.7 : -0.7, -0.4, isChin(i) ? -10 : -7.5]);
}
