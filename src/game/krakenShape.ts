/* The Kraken: a mechanical octopus that hovers over a lagoon, from Chris's own 3D model (one unit there is five and a half
   here). Where its arms, weapons and drone are, shared by the game (kraken.ts) and the drawing (render/bossKraken.ts).
   Boss frame: x across, y up, its beak toward -z.
   Weapons: eight armoured arms (0 to 7, round it; 1 and 2 reach out in front), a rocket launcher on its left (8) and a battery of
   three guns on its right (9). Its reactor is a drone inside it: with every arm gone it splits open and the drone flies out. */
import type { Boss, V3 } from '../types';
import { G } from '../state';
import { bLocal } from './bossShape';
import { swivel } from './gunshipShape';

export const isArm = (i: number) => i < 8;
/** how high it hovers over the water, and its beak */
export const HOVER = 27;
export const BEAK: V3 = [0, -3, -15];
const ease = (t: number) => t * t * (3 - 2 * t);
const armA = (i: number) => (i / 8) * 6.2832 + 0.3927;
/** its two front arms are the last to go, so it can always reach for you: while any other arm is left they can't be shot off */
export const FRONT = [1, 2];
export const spared = (b: Boss, i: number) => b.kind === 'kraken' && FRONT.includes(i) && b.segs.some((g) => isArm(g.i) && !FRONT.includes(g.i) && !g.gone);
export const armRoot = (i: number): V3 => [Math.cos(armA(i)) * 13.5, -2, -Math.sin(armA(i)) * 12];
/** the two arms it would reach for you with: the foremost it has left */
export const grabbers = (b: Boss) => [1, 2, 0, 3, 7, 4, 6, 5].filter((i) => !b.segs?.[i]?.gone).slice(0, 2);
/** along arm i, from the body (0) to the claw (1). They trail and curl; slam down on the water; swing round as it charges; or
    reach out for you */
export function armAt(b: Boss, i: number, u: number): V3 {
  const t = b.t + (b.t0 ?? 0),
    fast = b.ram === 'go' ? 3.4 : 1,
    slap = b.segs?.[i]?.out ?? 0,
    /* (half as long again as in the model, from Chris: they looked short for so big a body) */
    r = 13 + u * 50 + Math.sin(u * 3.1416) * 5,
    /* (on its way through the water it swims as an octopus does: mantle first, its arms streaming out behind, spreading wide and then
       snapping shut to drive it on) */
    away = b.swim,
    a = armA(i) + Math.cos(t * fast + i * 0.78 + u * 2.5) * (b.ram === 'go' ? 0.6 : 0.16) * u,
    y = -2 + (Math.sin(u * 3.61) * 0.85 - u * 2.4) * 6.5 + Math.sin(t * 1.45 * fast + i * 0.78 + u * 3.8) * (0.2 + u * 0.7) * 6 + slap * u * u * 34,
    p: V3 = [Math.cos(a) * r, y, -Math.sin(a) * r],
    k = b.gr ?? 0;
  if (away != null) {
    const c = Math.cos(armA(i)),
      n = Math.sin(armA(i)),
      w = Math.sin(t * 3 - u * 4 + i * 1.3) * 2.6 * u;
    return [c * (13 + u * (away * 38 - 5)) + w, -2 + n * u * 2, -n * 12 * (1 - u) + u * (76 - away * 24)];
  }
  if (k <= 0 || !G.af || !grabbers(b).includes(i)) return p;
  /* stretching out to where you are, arching over, one either side of you */
  const q = bLocal(G.af.p),
    A = armRoot(i),
    s = Math.sign(A[0]) || 1,
    T: V3 = [q[0] + s * 5, q[1] - 2, q[2]],
    e = ease(k),
    h = Math.sin(u * 3.1416),
    g: V3 = [A[0] + (T[0] - A[0]) * u + s * h * 6, A[1] + (T[1] - A[1]) * u + h * 7, A[2] + (T[2] - A[2]) * u];
  return [p[0] + (g[0] - p[0]) * e, p[1] + (g[1] - p[1]) * e, p[2] + (g[2] - p[2]) * e];
}
const POD: V3[] = [
  [-19, 9, -3],
  [19, 9, -3],
];
export const krakenPos = (i: number, b: Boss): V3 => (isArm(i) ? armAt(b, i, 0.5) : POD[i - 8]);
export const krakenBox = (i: number): V3 => (isArm(i) ? [6, 6, 6] : [5.5, 5, 7.5]);
export const krakenCore = (b: Boss): V3 => (b.dr ? bLocal(b.dr.p) : [0, 5 + (b.cleft ?? 0) * 17, 0]);
export const krakenYaw = (b: Boss, i: number) => b.segs?.[i]?.yw ?? 0;
export const krakenEl = (b: Boss, i: number) => b.segs?.[i]?.el ?? 0;
/** where tube, barrel or claw k fires from (-1: the drone's nose) */
export function krakenMuzzle(b: Boss, i: number, k: number): V3 {
  if (i < 0) return krakenCore(b);
  if (isArm(i)) return armAt(b, i, 0.95);
  return swivel(POD[i - 8], krakenYaw(b, i), krakenEl(b, i), i === 8 ? [((k % 2) - 0.5) * 4.6, ((k >> 1) % 3 - 1) * 2.9, -9] : [((k % 3) - 1) * 2.4, 0, -14]);
}

/** how long its drone needs to bring the satellite strike down, in seconds */
/** (seconds to shoot its drone down; twice as long with the beta's test help on, since nothing else could hold a tester up) */
export const guideFor = (b: Boss) => (b.loop ? 7 : 8) * (G?.helped ? 2 : 1);
