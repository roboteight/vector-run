/* The War Machine's shape: a towering four-armed torso that floats over the ground, a halo of weapons behind its back. Where every part is,
   shared by the game and the drawing. Boss frame: x across, y up, its front toward -z; its middle is its chest, WAR_BASE above the ground.
   Weapons: its four arms (0 the storm gun, 1 the rail lance, 2 the war hammer, 3 the great blade), a missile box on each shoulder (4, 5),
   and the six blades of its halo (6 to 11), which stay out of reach until everything else has gone. Then it changes shape: the spike it floats
   on splits into four legs, two claws unfold over its back (12, 13), a gun wakes on each knee (14 to 17), and two cannons rise over its
   shoulders with a missile turret on each (18, 19). The legs, the cannons and the mortars on its back can't be shot off, so it's never left with nothing to fight with. */
import { G } from '../state';
import type { Boss, V3 } from '../types';
import { swivel } from './gunshipShape';

export const WAR_BASE = 44;
/** boss-local point to world, handed over by bossShape.ts (which needs this file first, so it can't be imported from there) */
let toWorld: ((x: number, y: number, z: number, rot: number) => V3) | null = null;
export const warWorld = (f: NonNullable<typeof toWorld>) => void (toWorld = f);
/** how high its middle is once it's on its legs */
export const WAR_LOW = 33;
export const isHalo = (i: number) => i > 5 && i < 12;
export const isClaw = (i: number) => i === 12 || i === 13;
export const isKneeGun = (i: number) => i > 13 && i < 18;
export const isTurret = (i: number) => i > 17;
/** its big moves: how long each lasts, and when the blow lands */
export const ACT = {
  slam: { T: 3.1, hit: 1.85 },
  sweep: { T: 3, hit: 1.75 },
  lance: { T: 3, hit: 1.5 },
  wake: { T: 2.8, hit: 1.2 },
  change: { T: 3.4, hit: 2.4 },
  stab: { T: 2.2, hit: 1.3 },
  stomp: { T: 2.1, hit: 1.15 },
  rage: { T: 1.6, hit: 1 },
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
  if (isClaw(i)) return warClaw(b, i - 12).ha;
  if (isKneeGun(i)) return kneeGun(b, i - 14);
  if (isTurret(i)) return inCannon(b, i - 18, TURRET);
  return haloAt(b, haloA(b, i - 6), haloR(b), -1);
}
const SIZE: V3[] = [[6, 6, 8], [5, 5, 9], [8, 8, 8], [5, 5, 9], [6, 5, 6], [6, 5, 6]];
export const warBox = (i: number): V3 => SIZE[i] ?? (isHalo(i) ? [7, 7, 4] : isClaw(i) ? [7, 7, 9] : isTurret(i) ? [7, 5, 7] : [6, 6, 7]);
/** its chest, where the core is, and the eye its beam comes from */
export const WAR_CORE: V3 = [0, 7, -12.5];
export const warEye = (): V3 => [0, 29.5, -10];
/** a point in its head's own frame: it turns to look at you */
export const warHead = (b: Boss, p: V3): V3 => swivel([0, 28, -2], Math.max(-0.9, Math.min(0.9, b.lzY ?? 0)), Math.max(-0.4, Math.min(0.3, b.lzE ?? 0)), p);
export const warLens = (b: Boss): V3 => warHead(b, [0, 1.5, -8]);
export function warMuzzle(b: Boss, i: number, k: number): V3 {
  /* (-2: the mortars on its back) */
  if (i === -2) return [(k % 2 ? -1 : 1) * (k < 2 ? 12.7 : 7), 28, 18.5];
  if (i < 0) return [k % 2 ? 5 : -5, 7, -15];
  if (isTurret(i)) return inCannon(b, i - 18, [((k % 3) - 1) * 3.2, TURRET[1] + (Math.floor(k / 3) % 2) * 3.4 - 1.7, -7]);
  if (i === 0) {
    const a = (k % 6) * 1.047;
    return inHand(b, 0, [Math.cos(a) * 2.4, Math.sin(a) * 2.4, -19]);
  }
  if (i === 1) return inHand(b, 1, [0, 0, -31]);
  if (i < 4) return warPos(i, b);
  if (i < 6) return swivel(boxAt(i), b.segs[i]?.yw ?? 0, (b.segs[i]?.el ?? 0) + 0.15, [((k % 3) - 1) * 3.2, (Math.floor(k / 3) % 2) * 3.4 - 1.7, -7]);
  if (i > 11) return swivel(warPos(i, b), b.segs[i]?.yw ?? 0, b.segs[i]?.el ?? 0, isClaw(i) ? [0, 0, -11] : [k % 2 ? 1.2 : -1.2, 0, -13]);
  return haloAt(b, haloA(b, i - 6), haloR(b) + 2, -5);
}
/* its second shape */
const at01 = (k: number, a: number, c: number) => ease((k - a) / (c - a));
/** two bones from a to c, bending toward pole: where the joint between them is (and c, brought within reach) */
function bend(a: V3, c: V3, l1: number, l2: number, pole: V3): [V3, V3] {
  const d: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
    far = Math.hypot(...d) || 1,
    L = Math.max(Math.abs(l1 - l2) + 0.5, Math.min(l1 + l2 - 0.4, far)),
    u = d.map((v) => v / far) as V3,
    q = (l1 * l1 - l2 * l2 + L * L) / (2 * L),
    h = Math.sqrt(Math.max(0, l1 * l1 - q * q)),
    dot = pole[0] * u[0] + pole[1] * u[1] + pole[2] * u[2],
    n: V3 = [pole[0] - u[0] * dot, pole[1] - u[1] * dot, pole[2] - u[2] * dot],
    m = Math.hypot(...n) || 1;
  return [
    [a[0] + u[0] * q + (n[0] / m) * h, a[1] + u[1] * q + (n[1] / m) * h, a[2] + u[2] * q + (n[2] / m) * h],
    [a[0] + u[0] * L, a[1] + u[1] * L, a[2] + u[2] * L],
  ];
}
/** how much of its stride a foot spends planted, and how long the stride is */
export const DUTY = 0.6,
  STRIDE = 24;
/** leg k (0 and 1 in front, right then left; 2 and 3 behind): folded together it's a quarter of the spike it floats on */
export function warLeg(b: Boss, k: number): { root: V3; knee: V3; foot: V3 } {
  const s = k % 2 ? -1 : 1,
    f = k < 2 ? -1 : 1,
    x = b.xf ?? 0,
    root: V3 = [s * (2 + 6 * at01(x, 0.1, 0.5)), -12, 1 + f * (2 + 4 * at01(x, 0.1, 0.5))],
    /* (opposite corners step together) */
    ph = ((b.gt ?? 0) + (s * f > 0 ? 0 : 0.5)) % 1,
    up = ph >= DUTY,
    u = up ? (ph - DUTY) / (1 - DUTY) : ph / DUTY,
    go = b.stp ?? [0, 0],
    way = STRIDE * (up ? ease(u) - 0.5 : 0.5 - u),
    moving = Math.min(1, Math.hypot(...go)),
    leap = b.leap ?? 0,
    lift = (up ? Math.sin(u * Math.PI) * 9 * moving : 0) + leap * 6 + (b.wa?.k === 'stomp' && f < 0 ? 12 * Math.max(0, Math.sin(Math.min(1, b.wa.t / ACT.stomp.hit) * Math.PI)) : 0),
    /* (rearing up to stamp, its front feet go out as well as up) */
    rear = b.wa?.k === 'stomp' && f < 0 ? Math.max(0, Math.sin(Math.min(1, b.wa.t / ACT.stomp.hit) * Math.PI)) : 0,
    foot: V3 = [s * (45 - leap * 5 + rear * 9) + go[0] * way, 0, f * (f < 0 ? 33 + rear * 9 : 30) + go[1] * way + leap * 14];
  /* (flat on the ground, however it's leaning) */
  foot[1] = -((b.hgt ?? WAR_LOW) + (b.bob ?? 0)) + 1;
  if (toWorld && G?.boss === b) {
    const o = toWorld(0, 0, 0, 0)[1] + foot[1] * (b.S || 1);
    for (let i = 0; i < 2; i++) foot[1] += (o - toWorld(foot[0], foot[1], foot[2], 0)[1]) / (b.S || 1);
  }
  foot[1] += lift + leap * 8;
  const [knee, toe] = bend(root, foot, 34, 48, [s, 0.75, f * 0.6]),
    open = at01(x, 0.15, 0.85);
  return { root, knee: mix([s * 4.4, -24, 1 + f * 3.4], knee, open), foot: mix([s * 0.7, -41, 1 + f * 0.7], toe, open) };
}
/** the gun on leg k's knee */
export function kneeGun(b: Boss, k: number): V3 {
  const { knee } = warLeg(b, k);
  return [knee[0] + (k % 2 ? -1 : 1) * 4.5, knee[1] + 5, knee[2] - 3];
}
/** claw k (0 right, 1 left), which arches over its shoulder from its back */
export function warClaw(b: Boss, k: number): { root: V3; el: V3; ha: V3 } {
  const s = k ? -1 : 1,
    root: V3 = [s * 11, 17, 12],
    sway = Math.sin(b.t * 1.7 + k * 2.4),
    rest: V3 = [s * (38 + sway * 1.5), 40 + sway * 2.5, -21],
    back: V3 = [s * 42, 52, 2],
    hit: V3 = [s * 8, 8, -48],
    /* (it swings back out wide, clear of the cannon) */
    wide: V3 = [s * 30, 48, -34],
    a = b.wa?.k === 'stab' && (b.wa.i ?? 12) === 12 + k ? b.wa.t : -1,
    H = ACT.stab.hit,
    want = a < 0 ? rest : a < H - 0.25 ? mix(rest, back, ease(a / 0.7)) : a < H ? mix(back, hit, ((a - H + 0.25) / 0.25) ** 2) : a < H + 0.3 ? hit : a < H + 0.55 ? mix(hit, wide, ease((a - H - 0.3) / 0.25)) : mix(wide, rest, ease((a - H - 0.55) / 0.35)),
    [el, ha] = bend(root, want, 32, 44, a < 0 ? [s, 0.9, 0.35] : [s, 2.5, 0.35]),
    open = at01(b.xf ?? 0, 0.35, 1);
  return { root, el: mix([s * 9, 3, 13], el, open), ha: mix([s * 8, 20, 15], ha, open) };
}
/** cannon k (0 right, 1 left): what it swivels on, and its muzzle */
export const cannonAt = (b: Boss, k: number): V3 => {
  const u = at01(b.xf ?? 0, 0.3, 0.75),
    /* (it slides out of the way of the claw on its side, and rides up as its knees do) */
    a = b.wa?.k === 'stab' && (b.wa.i ?? 12) === 12 + k ? at01(b.wa.t, 0.5, 1) * (1 - at01(b.wa.t, 1.85, 2.15)) : 0,
    up = Math.max(b.leap ?? 0, b.wa?.k === 'stomp' ? Math.sin(Math.min(1, b.wa.t / ACT.stomp.hit) * Math.PI) : 0);
  return [(k ? -1 : 1) * (21 + 17 * a), 16 + 13 * u + 3.5 * up + 0 * a, 9 - 6 * u];
};
/** where the missile turret sits on its cannon */
export const TURRET: V3 = [0, 9.4, 1];
/** which way cannon k points: neither swings in across its head */
export const cannonYaw = (b: Boss, k: number) => (k ? Math.min(0.3, b.cnY ?? 0) : Math.max(-0.3, b.cnY ?? 0));
export const inCannon = (b: Boss, k: number, p: V3): V3 => swivel(cannonAt(b, k), cannonYaw(b, k), b.cnE ?? 0, p);
/** how far through its fight it is: its arms and shoulders, its halo, its second shape, then its core */
export const warStage = (b: Boss): 0 | 1 | 2 | 3 => (b.segs.some((g) => g.i < 6 && !g.gone) ? 0 : b.segs.some((g) => isHalo(g.i) && !g.gone) ? 1 : b.segs.some((g) => !g.gone) ? 2 : 3);
