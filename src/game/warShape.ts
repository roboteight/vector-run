/* The War Machine's shape: a towering four-armed torso that floats over the ground, a halo of weapons behind its back. Where every part is,
   shared by the game and the drawing. Boss frame: x across, y up, its front toward -z; its middle is its chest, WAR_BASE above the ground.
   Weapons: its four arms (0 the storm gun, 1 the rail lance, 2 the war hammer, 3 the great blade), a missile box on each shoulder (4, 5),
   and the six blades of its halo (6 to 11), which stay out of reach until everything else has gone. */
import type { Boss, V3 } from '../types';
import { swivel } from './gunshipShape';

export const WAR_BASE = 44;
/** how low it hangs once its core is all it has left */
export const WAR_LOW = 34;
export const isHalo = (i: number) => i > 5;
/** its big moves: how long each lasts, and when the blow lands */
export const ACT = {
  slam: { T: 3.1, hit: 1.85 },
  sweep: { T: 3, hit: 1.75 },
  lance: { T: 3, hit: 1.5 },
  wake: { T: 2.8, hit: 1.2 },
  rage: { T: 2.4, hit: 1 },
} as const;
export type WarAct = keyof typeof ACT;

const SHOULDER: V3[] = [
    [18, 14, 0],
    [-18, 14, 0],
    [14, 0, -1],
    [-14, 0, -1],
  ],
  REST: V3[] = [
    [35, 8, -17],
    [-35, 8, -17],
    [31, -19, -15],
    [-31, -19, -15],
  ],
  L1 = 18,
  L2 = 18;
const ease = (k: number) => {
  const t = Math.max(0, Math.min(1, k));
  return t * t * (3 - 2 * t);
};
const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** a hand's path through a move: where it is at each moment (null: at rest). Its hands swing round its shoulders, outside its body, and an arm
    in the way of another's swing lifts clear (npm run check:arms measures it) */
type Path = [number, V3 | null][];
const PATHS: Partial<Record<WarAct, Partial<Record<number, Path>>>> = {
  slam: {
    0: [[0, null], [0.6, [40, 30, -14]], [2.6, [40, 30, -14]], [3.1, null]],
    2: [[0, null], [0.3, null], [1, [45, 2, 10]], [1.55, [46, 3, 12]], [1.85, [19, -15, -32]], [2.3, [18, -16, -32]], [3.1, null]],
  },
  sweep: {
    1: [[0, null], [0.6, [-40, 30, -14]], [2.5, [-40, 30, -14]], [3, null]],
    3: [[0, null], [0.3, null], [0.95, [-45, 2, 10]], [1.45, [-46, 3, 12]], [1.9, [-9, -9, -34]], [2.2, [-8, -9, -34]], [3, null]],
  },
  lance: { 1: [[0, null], [0.6, [-30, 11, -31]], [2.4, [-30, 11, -31]], [3, null]] },
  /* (its arms thrown wide) */
  wake: { 0: [[0, null], [0.8, [48, 20, -8]], [2, [48, 20, -8]], [2.8, null]], 1: [[0, null], [0.8, [-48, 20, -8]], [2, [-48, 20, -8]], [2.8, null]] },
};
/** from one place to another round shoulder k, by way of its outer side */
function round(k: number, a: V3, b: V3, t: number): V3 {
  const o = SHOULDER[k],
    s = k % 2 ? -1 : 1,
    pol = (p: V3): V3 => {
      const x = (p[0] - o[0]) * s,
        y = p[1] - o[1],
        z = p[2] - o[2],
        r = Math.hypot(x, y, z);
      return [Math.atan2(x, -z), Math.asin(y / r), r];
    },
    [u, e, r] = mix(pol(a), pol(b), t);
  return [o[0] + s * Math.sin(u) * Math.cos(e) * r, o[1] + Math.sin(e) * r, o[2] - Math.cos(u) * Math.cos(e) * r];
}
export function warHand(b: Boss, k: number): V3 {
  const s = k % 2 ? -1 : 1,
    r = REST[k],
    sway = Math.sin(b.t * 0.9 + k * 1.3) * 1.2,
    rest: V3 = [r[0] + s * sway * 0.5, r[1] + sway, r[2]],
    path = b.wa && PATHS[b.wa.k]?.[k];
  if (!path) return rest;
  const t = b.wa!.t;
  for (let i = 1; i < path.length; i++)
    if (t < path[i][0]) return round(k, path[i - 1][1] ?? rest, path[i][1] ?? rest, ease((t - path[i - 1][0]) / (path[i][0] - path[i - 1][0])));
  return rest;
}
/** arm k's joints. The elbow bends outward and back */
export function warArm(b: Boss, k: number): { sh: V3; el: V3; ha: V3 } {
  const sh = SHOULDER[k],
    want = warHand(b, k),
    d: V3 = [want[0] - sh[0], want[1] - sh[1], want[2] - sh[2]],
    far = Math.hypot(...d) || 1,
    L = Math.min(L1 + L2 - 0.4, far),
    u = d.map((v) => v / far) as V3,
    ha: V3 = [sh[0] + u[0] * L, sh[1] + u[1] * L, sh[2] + u[2] * L],
    a = (L1 * L1 - L2 * L2 + L * L) / (2 * L),
    h = Math.sqrt(Math.max(0, L1 * L1 - a * a)),
    s = k % 2 ? -1 : 1,
    pole: V3 = [s * 0.9, k < 2 ? -0.5 : -0.3, 0.7],
    dot = pole[0] * u[0] + pole[1] * u[1] + pole[2] * u[2],
    n: V3 = [pole[0] - u[0] * dot, pole[1] - u[1] * dot, pole[2] - u[2] * dot],
    m = Math.hypot(...n) || 1;
  return { sh, ha, el: [sh[0] + u[0] * a + (n[0] / m) * h, sh[1] + u[1] * a + (n[1] / m) * h, sh[2] + u[2] * a + (n[2] / m) * h] };
}
/** which way the thing in hand k points (turn, and how far up): the guns at you, the hammer and the blade on from the forearm */
export function warYaw(b: Boss, k: number): [number, number] {
  if (k < 2) return [b.segs[k]?.yw ?? 0, b.segs[k]?.el ?? 0];
  const { el, ha } = warArm(b, k),
    d: V3 = [ha[0] - el[0], ha[1] - el[1] + (k === 3 ? 7 : 4), ha[2] - el[2] - 6];
  return [Math.atan2(d[0], -d[2]), Math.atan2(d[1], Math.hypot(d[0], d[2]))];
}
/** a point in the frame of hand k's weapon */
export function inHand(b: Boss, k: number, p: V3): V3 {
  const [y, e] = warYaw(b, k);
  return swivel(warArm(b, k).ha, y, e, p);
}
/** its halo: how far out blade j is, and where round. It opens out and comes forward as it wakes */
export const HALO: V3 = [0, 12, 13];
export const haloR = (b: Boss) => 31 + 13 * (b.halo ?? 0);
export const haloA = (b: Boss, j: number) => (b.hsp ?? 0) + (j / 6) * 6.2832 + Math.PI / 6;
export function haloAt(b: Boss, a: number, r: number, z = 0): V3 {
  return [HALO[0] + Math.sin(a) * r, HALO[1] + Math.cos(a) * r, HALO[2] - (b.halo ?? 0) * 7 + z];
}
export const boxAt = (i: number): V3 => [i === 4 ? 23 : -23, 25.5, 4];
export function warPos(i: number, b: Boss): V3 {
  if (i < 2) return inHand(b, i, [0, 0, -3]);
  if (i === 2) return inHand(b, 2, [0, 0, -13]);
  if (i === 3) return inHand(b, 3, [0, 0, -7]);
  if (i < 6) return boxAt(i);
  return haloAt(b, haloA(b, i - 6), haloR(b), -1);
}
const SIZE: V3[] = [[6, 6, 8], [5, 5, 9], [8, 8, 8], [5, 5, 9], [6, 5, 6], [6, 5, 6]];
export const warBox = (i: number): V3 => SIZE[i] ?? [7, 7, 4];
/** its chest, where the core is, and the eye its beam comes from */
export const WAR_CORE: V3 = [0, 7, -12.5];
export const warEye = (): V3 => [0, 29.5, -10];
/** a point in its head's own frame: it turns to look at you */
export const warHead = (b: Boss, p: V3): V3 => swivel([0, 28, -2], Math.max(-0.9, Math.min(0.9, b.lzY ?? 0)), Math.max(-0.4, Math.min(0.3, b.lzE ?? 0)), p);
export const warLens = (b: Boss): V3 => warHead(b, [0, 1.5, -8]);
export function warMuzzle(b: Boss, i: number, k: number): V3 {
  if (i < 0) return [k % 2 ? 5 : -5, 7, -15];
  if (i === 0) {
    const a = (k % 6) * 1.047;
    return inHand(b, 0, [Math.cos(a) * 2.4, Math.sin(a) * 2.4, -19]);
  }
  if (i === 1) return inHand(b, 1, [0, 0, -31]);
  if (i < 4) return warPos(i, b);
  if (i < 6) return swivel(boxAt(i), b.segs[i]?.yw ?? 0, (b.segs[i]?.el ?? 0) + 0.15, [((k % 3) - 1) * 3.2, (Math.floor(k / 3) % 2) * 3.4 - 1.7, -7]);
  return haloAt(b, haloA(b, i - 6), haloR(b) + 2, -5);
}
/** how far through its fight it is: its arms and shoulders, then its halo, then its core */
export const warStage = (b: Boss): 0 | 1 | 2 => (b.segs.some((g) => g.i < 6 && !g.gone) ? 0 : b.segs.some((g) => !g.gone) ? 1 : 2);
