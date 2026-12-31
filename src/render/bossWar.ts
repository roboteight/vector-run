/* The War Machine: a four-armed colossus of iron that floats over the ground, a halo of blades turning behind its back. One solid model, so near
   parts hide far ones. Late in its fight it changes: legs, claws and cannons (b.xf, 0 to 1). Its shape, and where everything is as it moves, is in game/warShape.ts. */
import { bWorld, look } from '../game/bossShape';
import { swivel } from '../game/gunshipShape';
import { ACT, boxAt, cannonAt, HALO, haloA, haloAt, haloR, inCannon, inHand, kneeGun, TURRET, warArm, WAR_BASE, warClaw, warHead, warLeg } from '../game/warShape';
import { S as PS } from '../settings';
import type { Boss, V3 } from '../types';
import { skin } from './bossGunship';
import { dets, louvres, piping, seams, Solid } from './solid';

const STEEL = '#9a9bb0',
  BURNT = '#7a5a4a',
  EMBER = '#ff9a4a';
const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** a slice across its body: wide, flat sided, eight corners */
const slice = (y: number, w: number, f: number, k: number): V3[] => [
  [-w * 0.55, y, -f],
  [w * 0.55, y, -f],
  [w, y, -f * 0.45],
  [w, y, k * 0.5],
  [w * 0.6, y, k],
  [-w * 0.6, y, k],
  [-w, y, k * 0.5],
  [-w, y, -f * 0.45],
];
const loop = (p: V3[]) => [...p, p[0]];

export function drawWar(b: Boss, fade: number) {
  const C = look.col,
    R = look.core,
    m = new Solid((p) => bWorld(p[0], p[1], p[2], 0), false, fade),
    has = (i: number) => !!b.segs[i] && !b.segs[i].gone,
    lit = (i: number) => (b.segs[i]?.hit ?? 0) > 0,
    calm = PS.calm;
  halo(b, m, C, R, has, lit);
  body(b, m, C, R);
  head(b, m, C, R);
  for (let k = 0; k < 4; k++) arm(b, m, k, C, R, has(k), lit(k));
  for (const i of [4, 5]) shoulder(b, m, i, C, R, has(i), lit(i));
  const x = b.xf ?? 0;
  if (x > 0) {
    for (let k = 0; k < 4; k++) leg(b, m, k, C, R, has(14 + k), lit(14 + k));
    for (let k = 0; k < 2; k++) {
      claw(b, m, k, C, R, has(12 + k), lit(12 + k));
      cannon(b, m, k, C, R, has(18 + k), lit(18 + k));
    }
    /* where the legs come apart, it's white hot inside */
    if (x < 1) m.glow([0, -24, 0], 26 * Math.sin(Math.PI * x), R, 0.6, 2);
    m.paint();
    return;
  }
  /* what it floats on: a burner under its spine, and its light on the ground */
  const f = calm ? 1 : 0.85 + 0.15 * Math.sin(b.t * 17);
  m.tube([0, -41, 1], [0, -36, 1], 2, 4.2, 9, STEEL, { dark: 0.06, lit: 0.288 });
  m.glow([0, -42, 1], 13 * f, R, 0.5);
  const g = -(b.hgt ?? WAR_BASE) + 0.5;
  for (const r of [11, 17]) m.lines([loop(Array.from({ length: 16 }, (_, i): V3 => [Math.cos(i * 0.3927) * r, g, Math.sin(i * 0.3927) * r]))], R, 1.2, 0.35);
  m.heart();
  m.paint();
}

function body(b: Boss, m: Solid, C: string, R: string) {
  /* the ribcage, the waist, and a spine of collars narrowing to its burner */
  skin(m, [slice(-13, 7, 6, 6), slice(-5, 10, 8, 8), slice(3, 15, 10, 10), slice(12, 19, 11, 12), slice(18, 16, 10, 11), slice(22, 8, 7, 8)], C, { dark: 0.055, lit: 0.23 }, (i, j) =>
    j === 0 ? (i === 1 ? louvres(0.15, 0.85, 0.15, 0.85, 4) : undefined) : j === 4 ? dets(louvres(0.2, 0.8, 0.2, 0.8, 5)) : i === 2 || i === 3 ? dets(seams(0.5), piping(0.35)) : seams(0.5));
  const x = b.xf ?? 0;
  /* (its hips, once the spike has opened into legs) */
  if (x > 0) m.block([-9, 9, -7, 9], -16, [-8, 8, -7, 8], -10, STEEL, { dark: 0.066, lit: 0.274 }, { back: louvres(0.15, 0.85, 0.2, 0.8, 3), front: louvres(0.15, 0.85, 0.2, 0.8, 3), left: seams(0.5), right: seams(0.5) });
  else for (let k = 0; k < 5; k++) {
    const y = -14 - k * 4.6,
      r = 7 - k * 0.95;
    m.tube([0, y - 3.4, 1], [0, y, 1], r * 0.86, r, 10, k % 2 ? STEEL : C, { dark: 0.061, lit: 0.259, det: seams(0.5) });
    m.lines([loop(Array.from({ length: 10 }, (_, i): V3 => [Math.cos((i + 0.5) * 0.6283) * r * 0.8, y - 4, 1 + Math.sin((i + 0.5) * 0.6283) * r * 0.8]))], R, 1.4, 0.7);
  }
  /* four hanging plates round its hips, like a war skirt */
  const fl = Math.min(1, x * 1.6);
  for (const [x, z] of [[1, -1], [-1, -1], [1, 1], [-1, 1]] as const) {
    /* (they swing up and out of the way of its legs) */
    const top: V3[] = [[x * 2, -10, z * 8.4], [x * 10.5, -9, z * 6]],
      low: V3[] = [[x * (13 + 2 * fl), -27 + 5 * fl, z * (9.5 + 10 * fl)], [x * 4.5, -32 + 9 * fl, z * (12 + 10 * fl)]];
    m.face([top[0], top[1], low[0], low[1]], [0, -14, 0], C, { dark: 0.072, lit: 0.259, two: true, det: dets(seams(0.5), louvres(0.2, 0.8, 0.6, 0.85, 2)) });
    m.lines([[mix(top[0], low[1], 0.94), mix(top[1], low[0], 0.94)]], R, 2.2, 0.9, 1);
  }
  /* the furnace in its chest, and the two doors that slide off it */
  const o = b.open;
  m.box([-9, 9, -11.4, -9], -0.5, 15, STEEL, { dark: 0.028, lit: 0.086, bias: 0.4 });
  if (o > 0.03) m.glow([0, 7, -11], 12 * o, R, 0.5, 1);
  for (const s of [-1, 1]) {
    const d = s * (o * 8.4),
      P: V3[] = [[d + s * 0.2, -1.5, -13.4], [d + s * 9.6, 1, -11.6], [d + s * 10.6, 15, -11.4], [d + s * 0.2, 17.5, -13.6]];
    m.face(P, [0, 7, 0], C, { dark: 0.088, lit: 0.331, bias: 2.6, two: true, det: dets(louvres(0.2, 0.75, 0.12, 0.4, 3), seams(0.82)) });
    m.lines([[P[0], P[3]], [mix(P[1], P[2], 0.1), mix(P[1], P[2], 0.9)]], R, 2, 0.6 + 0.4 * o, 3.4);
  }
  /* collar guards either side of its neck, and exhausts down its back */
  for (const s of [-1, 1]) {
    m.block([s < 0 ? -16 : 6, s < 0 ? -6 : 16, -8, 8], 19, [s < 0 ? -12 : 6, s < 0 ? -6 : 12, -6, 7], 25, C, { dark: 0.077, lit: 0.302, bias: 0.8 }, { back: louvres(0.2, 0.8, 0.2, 0.8, 2), top: seams(0.5) });
    /* (mortars, in its second shape: their mouths light up) */
    for (const q of [6, 11]) {
      m.tube([s * q, 8, 11.5], [s * q * 1.15, 27, 18], 1.9, 1.5, 7, STEEL, { dark: 0.06, lit: 0.302 });
      if (x > 0) m.tube([s * q * 1.13, 25.4, 17.4], [s * q * 1.16, 28, 18.4], 2.2, 2.4, 8, R, { dark: 0.12, lit: 0.42, bias: 0.8 });
    }
  }
}

function head(b: Boss, m: Solid, C: string, R: string) {
  const w = m.sub((p) => warHead(b, p));
  m.tube([0, 21, 0], [0, 26, -1], 4.4, 3.6, 8, STEEL, { dark: 0.06, lit: 0.259 });
  /* a helm with a heavy brow, a grille for a mouth, and a crest of five horns */
  w.block([-5, 5, -6.4, 5.4], -3, [-6, 6, -6, 6], 4.4, C, { dark: 0.072, lit: 0.302, bias: 1 }, { left: dets(louvres(0.25, 0.75, 0.15, 0.5, 3), seams(0.85)), right: dets(louvres(0.25, 0.75, 0.15, 0.5, 3), seams(0.15)) });
  w.block([-6, 6, -6, 6], 4.4, [-3.4, 3.4, -3.4, 4.6], 8.4, C, { dark: 0.083, lit: 0.317, bias: 1.2 }, { top: seams(0.5) });
  w.block([-3.6, 3.6, -8, -5.6], -5, [-4.4, 4.4, -7.6, -5.4], -0.6, STEEL, { dark: 0.066, lit: 0.302, bias: 1.6 }, { back: seams(0.2, 0.4, 0.6, 0.8), front: seams(0.2, 0.4, 0.6, 0.8) });
  w.block([-6.6, 6.6, -7.6, -5], 3.6, [-5.8, 5.8, -6.8, -4.6], 5.8, STEEL, { dark: 0.088, lit: 0.331, bias: 1.8 });
  for (const [x, h, l] of [[0, 14, 0], [4.2, 11.5, 4], [-4.2, 11.5, 4], [6.6, 7, 9], [-6.6, 7, 9]]) {
    const s = Math.sign(x);
    const x1 = b.xf ?? 0;
    w.tube([x, 5, 1], [x + (s * l * (1 + x1 * 0.9)) / 2.4, h + 1.5 + x1 * 3, 3 - x1 * 2], 1.3, 0.15, 5, x ? STEEL : R, { dark: 0.11, lit: 0.36, bias: 1.4 });
  }
  /* its eye: one long slot, brighter as its beam builds */
  const k = b.lz === 'aim' ? Math.min(1, (b.lzT ?? 0) / 1.6) : b.lz === 'fire' ? 1 : 0;
  w.lines([[[-4.8, 1.9, -7], [0, 1.3, -7.8], [4.8, 1.9, -7]]], R, 3.6, 1, 3);
  w.glow([0, 1.6, -8], 5 + 12 * k, R, 0.35 + 0.5 * k, 3);
}

/** an arm, and what's in its hand (or the stump) */
function arm(b: Boss, m: Solid, k: number, C: string, R: string, on: boolean, hot: boolean) {
  const { sh, el, ha } = warArm(b, k),
    s = k % 2 ? -1 : 1,
    big = k < 2 ? 1.12 : 1;
  m.tube([s * 9, sh[1], sh[2]], sh, 4.6 * big, 5 * big, 9, STEEL, { dark: 0.066, lit: 0.274 });
  m.tube([sh[0], sh[1], sh[2] - 5 * big], [sh[0], sh[1], sh[2] + 5 * big], 5.2 * big, 5.2 * big, 10, C, { dark: 0.077, lit: 0.302, bias: 0.6 });
  if (!on) {
    if (b.xf) return;
    const e = mix(sh, el, 0.5);
    m.tube(sh, e, 3.6, 2.4, 7, BURNT, { dark: 0.06, lit: 0.216 });
    m.lines([[e, [e[0] + s * 1.5, e[1] - 4, e[2]]], [e, [e[0] - s, e[1] - 5.5, e[2] - 1.5]]], R, 1.3, 0.8);
    m.glow(e, 5, EMBER, 0.45, 1);
    return;
  }
  m.tube(sh, el, 3 * big, 2.7 * big, 8, STEEL, { dark: 0.055, lit: 0.245 });
  m.tube(mix(sh, el, 0.28), mix(sh, el, 0.8), 4.6 * big, 4 * big, 8, C, { dark: 0.072, lit: 0.288, bias: 0.5, det: louvres(0.2, 0.8, 0.25, 0.75, 2) });
  m.tube([el[0] - 3.8, el[1], el[2]], [el[0] + 3.8, el[1], el[2]], 3.9 * big, 3.9 * big, 9, STEEL, { dark: 0.088, lit: 0.331, bias: 0.9 });
  m.tube(el, ha, 2.7 * big, 2.4 * big, 8, STEEL, { dark: 0.055, lit: 0.245 });
  m.tube(mix(el, ha, 0.2), mix(el, ha, 0.86), 4 * big, 4.7 * big, 8, C, { dark: 0.077, lit: 0.302, bias: 0.6, det: seams(0.5) });
  m.lines([[mix(el, ha, 0.25), mix(el, ha, 0.8)].map((p): V3 => [p[0] + s * 4.9 * big, p[1], p[2]])], R, 2, 0.85, 1.5);
  const w = m.sub((p) => inHand(b, k, p), hot),
    fl = (b.segs[k].mf ?? 0) > 0;
  /* (a fist) */
  w.box([-2.9, 2.9, -2.6, 3], -2.8, 2.8, STEEL, { dark: 0.083, lit: 0.302, bias: 1 }, { left: seams(0.33, 0.66), right: seams(0.33, 0.66) });
  if (k === 0) {
    /* the storm gun: a drum, six long barrels, and two bands */
    w.box([-4.6, 4.6, -5, 6], -4.6, 4.6, C, { dark: 0.083, lit: 0.324, bias: 1.4 }, { left: louvres(0.2, 0.8, 0.2, 0.8, 4), right: louvres(0.2, 0.8, 0.2, 0.8, 4), top: seams(0.33, 0.66), back: louvres(0.2, 0.8, 0.2, 0.8, 3) });
    w.tube([0, -7, -1], [0, -7, 6], 3.4, 3.4, 9, STEEL, { dark: 0.06, lit: 0.302, bias: 1.2 });
    const spin = PS.calm ? 0 : (b.segs[0].spn ?? 0);
    for (let q = 0; q < 6; q++) {
      const a = q * 1.0472 + spin,
        x = Math.cos(a) * 2.4,
        y = Math.sin(a) * 2.4;
      w.tube([x, y, -18.6], [x, y, -5], 0.8, 0.95, 6, STEEL, { dark: 0.06, lit: 0.36, bias: 1.6 });
    }
    for (const z of [-9.5, -16]) w.tube([0, 0, z - 1], [0, 0, z], 3.7, 3.7, 10, z < -12 ? R : C, { dark: 0.06, lit: 0.302, bias: 2 });
    if (fl) w.glow([0, 0, -20], 7, '#ffc46a', 0.6, 4);
  } else if (k === 1) {
    /* the rail lance: two long rails with coils between, lighting up one by one as it charges */
    w.block([-4, 4, -4, 9], -4, [-3, 3, -3, 8], 4, C, { dark: 0.083, lit: 0.324, bias: 1.4 }, { left: louvres(0.2, 0.8, 0.2, 0.8, 4), right: louvres(0.2, 0.8, 0.2, 0.8, 4), top: seams(0.5) });
    for (const y of [-2.5, 2.5]) w.block([-1.3, 1.3, -31, -4], y - 1, [-0.9, 0.9, -30, -4], y + 1, STEEL, { dark: 0.088, lit: 0.346, bias: 1.6 }, { left: seams(0.25, 0.5, 0.75), right: seams(0.25, 0.5, 0.75) });
    const c = b.wa?.k === 'lance' ? Math.min(1, b.wa.t / ACT.lance.hit) * (b.wa.t < 2.4 ? 1 : 0) : 0;
    for (let q = 0; q < 6; q++) {
      const z = -7 - q * 4,
        l = c * 6 > q;
      w.box([-2.2, 2.2, z - 0.8, z + 0.8], -3.9, 3.9, l ? R : C, { dark: l ? 0.4 : 0.14, lit: 0.5, bias: 2 });
    }
    if (c > 0.05) w.glow([0, 0, -31], 4 + 11 * c, R, 0.3 + 0.5 * c, 4);
  } else if (k === 2) {
    /* the war hammer: a shaft, and a head as big as a truck */
    w.tube([0, 0, 9], [0, 0, -8], 1.5, 1.5, 7, STEEL, { dark: 0.06, lit: 0.331, bias: 1 });
    w.box([-6.4, 6.4, -18, -8], -5.4, 5.4, C, { dark: 0.088, lit: 0.331, bias: 1.8 }, { back: louvres(0.15, 0.85, 0.15, 0.85, 3), top: dets(seams(0.25, 0.75), louvres(0.35, 0.65, 0.2, 0.8, 3)), front: seams(0.5) });
    for (const q of [-1, 1]) {
      w.block([q < 0 ? -9.6 : 6.4, q < 0 ? -6.4 : 9.6, -19, -7], -6.4, [q < 0 ? -9.6 : 6.4, q < 0 ? -6.4 : 9.6, -19, -7], 6.4, STEEL, { dark: 0.094, lit: 0.346, bias: 2.2 });
      for (const [y, z] of [[3.4, -10], [-3.4, -10], [3.4, -16], [-3.4, -16]]) w.tube([q * 9.6, y, z], [q * 13, y, z], 1.7, 0.15, 5, R, { dark: 0.132, lit: 0.396, bias: 2.4 });
    }
    w.lines([[[-6.5, 0, -18.3], [6.5, 0, -18.3]]], R, 3, 1, 3);
  } else {
    /* the great blade: a hot edge down both sides of a long dark spine */
    w.box([-5, 5, -4.6, -2.8], -1.6, 1.6, STEEL, { dark: 0.099, lit: 0.346, bias: 1.4 });
    w.tube([0, 0, 8], [0, 0, 2], 1.7, 1.3, 7, STEEL, { dark: 0.06, lit: 0.331, bias: 0.8 });
    const T: V3 = [0, 0, -45],
      L: V3 = [-3.6, 0, -38],
      Q: V3 = [3.6, 0, -38];
    for (const y of [1.1, -1.1]) {
      w.face([[-2.8, 0, -4.6], [0, y, -4.6], [0, y, -38], L], [0, 0, -20], C, { dark: 0.11, lit: 0.36, bias: 1.4, two: true, det: seams(0.6) });
      w.face([[2.8, 0, -4.6], [0, y, -4.6], [0, y, -38], Q], [0, 0, -20], C, { dark: 0.11, lit: 0.36, bias: 1.4, two: true, det: seams(0.6) });
      w.face([L, [0, y, -38], T], [0, 0, -30], C, { dark: 0.11, lit: 0.36, bias: 1.4, two: true });
      w.face([Q, [0, y, -38], T], [0, 0, -30], C, { dark: 0.11, lit: 0.36, bias: 1.4, two: true });
    }
    w.lines([[[-2.9, 0, -5], L, T, Q, [2.9, 0, -5]]], R, 2.6, 1, 2.4);
  }
}

/** a layered shoulder guard, and the missile box that rides on it */
function shoulder(b: Boss, m: Solid, i: number, C: string, R: string, on: boolean, hot: boolean) {
  const s = i === 4 ? 1 : -1,
    X = (a: number, c: number): [number, number] => (s > 0 ? [a, c] : [-c, -a]);
  for (let k = 0; k < 3; k++) {
    /* (they slide apart as it changes, to let the cannons and claws up) */
    const u = Math.min(1, (b.xf ?? 0) * 1.5),
      [x0, x1] = X(14 + k * 1.5 + u * (3 + k), 27 + k * 2.2 + u * (3 + k * 2)),
      [a0, a1] = X(15 + k * 0.6 + u * (3 + k), 25 + k * 1.6 + u * (3 + k * 2)),
      y = 18.5 - k * (3.6 + u * 1.6);
    m.block([x0, x1, -8.5 + k, 8.5 - k], y - 1.4, [a0, a1, -7 + k, 7 - k], y + 2.2, C, { dark: 0.072, lit: 0.302, bias: 0.6 - k * 0.2 }, { front: seams(0.33, 0.66), back: seams(0.33, 0.66), top: louvres(0.2, 0.8, 0.2, 0.8, 2) });
  }
  const at = boxAt(i);
  if (!on && b.xf) return;
  if (!on) {
    m.box([at[0] - 4, at[0] + 4, 0, 7], 20.6, 22, BURNT, { dark: 0.06, lit: 0.216, bias: 1 });
    m.glow([at[0], 23, 3], 5, EMBER, 0.4, 1);
    return;
  }
  m.tube([at[0], 20, 4], [at[0], 23, 4], 2.8, 2.4, 8, STEEL, { dark: 0.06, lit: 0.302, bias: 0.8 });
  const w = m.sub((p) => swivel(at, b.segs[i].yw ?? 0, (b.segs[i].el ?? 0) + 0.15, p), hot);
  w.box([-5.4, 5.4, -6, 6], -4, 4, C, { dark: 0.088, lit: 0.331, bias: 1.4 }, { left: louvres(0.2, 0.8, 0.2, 0.8, 4), right: louvres(0.2, 0.8, 0.2, 0.8, 4), top: dets(seams(0.33, 0.66), louvres(0.38, 0.62, 0.5, 0.9, 3)), front: louvres(0.2, 0.8, 0.2, 0.8, 2) });
  for (let k = 0; k < 6; k++) {
    const x = ((k % 3) - 1) * 3.2,
      y = Math.floor(k / 3) * 3.4 - 1.7;
    w.tube([x, y, -6.8], [x, y, -5.6], 1.45, 1.45, 8, STEEL, { dark: 0.06, lit: 0.288, bias: 1.9 });
    if (!((b.segs[i].empty ?? 0) & (1 << k))) w.tube([x, y, -8.8], [x, y, -6.6], 0.15, 1.1, 6, R, { dark: 0.165, lit: 0.432, bias: 2.3 });
  }
  if ((b.segs[i].mf ?? 0) > 0) w.glow([0, 0, -9], 7, '#ffc46a', 0.6, 4);
}

/** a leg: an armoured thigh, a big knee with a gun on it, and a long shin down to a spike */
function leg(b: Boss, m: Solid, k: number, C: string, R: string, on: boolean, hot: boolean) {
  const { root, knee, foot } = warLeg(b, k),
    s = k % 2 ? -1 : 1,
    x = Math.min(1, (b.xf ?? 0) * 1.4),
    toe = mix(knee, foot, 0.86);
  m.tube([root[0], root[1], root[2] - 3.4], [root[0], root[1], root[2] + 3.4], 4.4, 4.4, 9, STEEL, { dark: 0.077, lit: 0.302, bias: 0.4 });
  m.tube(root, knee, 2.6, 2.2, 8, STEEL, { dark: 0.055, lit: 0.245 });
  m.tube(mix(root, knee, 0.18), mix(root, knee, 0.84), 4.4, 3.4, 8, C, { dark: 0.077, lit: 0.302, bias: 0.5, det: louvres(0.2, 0.8, 0.25, 0.75, 2) });
  /* the shin: broad below the knee, then a blade of a foot, its edges alight */
  m.tube(knee, mix(knee, foot, 0.22), 2.8, 4.2, 8, C, { dark: 0.083, lit: 0.324, bias: 0.7 });
  m.tube(mix(knee, foot, 0.22), toe, 4.2, 1.9, 8, C, { dark: 0.077, lit: 0.302, bias: 0.5, det: seams(0.35, 0.7) });
  m.tube(toe, foot, 2.1, 0.2, 6, STEEL, { dark: 0.11, lit: 0.36, bias: 0.8 });
  const a = mix(knee, foot, 0.28),
    c = mix(knee, foot, 0.8);
  m.lines([[[a[0] + s * 4.2, a[1], a[2]], [c[0] + s * 2.4, c[1], c[2]]]], R, 2, 0.85, 1.5);
  m.tube([knee[0], knee[1], knee[2] - 4], [knee[0], knee[1], knee[2] + 4], 4.2, 4.2, 10, STEEL, { dark: 0.094, lit: 0.346, bias: 0.9 });
  if (x < 0.8) return;
  const at = kneeGun(b, k);
  m.tube(knee, at, 1.6, 1.6, 6, STEEL, { dark: 0.06, lit: 0.288, bias: 0.9 });
  if (!on) {
    m.box([at[0] - 2.4, at[0] + 2.4, at[2] - 2, at[2] + 3], at[1] - 1.5, at[1] + 1, BURNT, { dark: 0.06, lit: 0.216, bias: 1 });
    m.glow(at, 4, EMBER, 0.45, 1.4);
    return;
  }
  const g = b.segs[14 + k],
    w = m.sub((p) => swivel(at, g.yw ?? 0, g.el ?? 0, p), hot);
  w.box([-3.4, 3.4, -4, 5], -2.6, 2.8, C, { dark: 0.094, lit: 0.346, bias: 1.5 }, { left: louvres(0.2, 0.8, 0.2, 0.8, 3), right: louvres(0.2, 0.8, 0.2, 0.8, 3), top: seams(0.33, 0.66) });
  for (const q of [-1.2, 1.2]) w.tube([q, 0, -13], [q, 0, -4], 0.75, 0.95, 6, STEEL, { dark: 0.06, lit: 0.36, bias: 1.8 });
  w.tube([0, 0, -9.6], [0, 0, -8.6], 2.6, 2.6, 8, R, { dark: 0.1, lit: 0.4, bias: 2 });
  if ((g.mf ?? 0) > 0) w.glow([0, 0, -14], 6, '#ffc46a', 0.6, 4);
}

/** a claw on a long jointed arm, arching over its shoulder like a scorpion's sting */
function claw(b: Boss, m: Solid, k: number, C: string, R: string, on: boolean, hot: boolean) {
  const { root, el, ha } = warClaw(b, k);
  m.tube([root[0] * 0.6, root[1] - 3, 8], root, 3.6, 3.8, 8, STEEL, { dark: 0.06, lit: 0.259 });
  if (!on) {
    const e = mix(root, el, 0.45);
    m.tube(root, e, 2.8, 2, 7, BURNT, { dark: 0.06, lit: 0.216 });
    m.glow(e, 5, EMBER, 0.45, 1);
    return;
  }
  m.tube(root, el, 2.4, 2, 7, STEEL, { dark: 0.055, lit: 0.245 });
  for (const [u, v] of [[0.1, 0.42], [0.5, 0.9]]) m.tube(mix(root, el, u), mix(root, el, v), 3.7, 3, 8, C, { dark: 0.077, lit: 0.302, bias: 0.5, det: seams(0.5) });
  m.tube([el[0], el[1], el[2] - 3], [el[0], el[1], el[2] + 3], 3.4, 3.4, 9, STEEL, { dark: 0.094, lit: 0.346, bias: 0.9 });
  m.tube(el, ha, 2, 1.7, 7, STEEL, { dark: 0.055, lit: 0.245 });
  for (const [u, v] of [[0.08, 0.36], [0.42, 0.66], [0.72, 0.94]]) m.tube(mix(el, ha, u), mix(el, ha, v), 3.1 - u, 2.5 - u * 0.6, 8, C, { dark: 0.083, lit: 0.317, bias: 0.6 });
  /* three hooked talons round a hot lens */
  const g = b.segs[12 + k],
    w = m.sub((p) => swivel(ha, g.yw ?? 0, g.el ?? 0, p), hot),
    shut = b.wa?.k === 'stab' && b.wa.i === 12 + k ? 0.45 : 1;
  w.tube([0, 0, 3], [0, 0, -3.5], 3.4, 4, 9, STEEL, { dark: 0.088, lit: 0.331, bias: 1.4 });
  w.tube([0, 0, -4.6], [0, 0, -3.5], 1.8, 2.6, 8, R, { dark: 0.3, lit: 0.5, bias: 2.2 });
  for (let q = 0; q < 3; q++) {
    const a = q * 2.0944 + Math.PI / 2,
      P = (r: number, z: number): V3 => [Math.cos(a) * r, Math.sin(a) * r, z];
    w.tube(P(3.4, -2), P(3 + 5 * shut, -9), 1.7, 1.4, 6, C, { dark: 0.099, lit: 0.36, bias: 1.6 });
    w.tube(P(3 + 5 * shut, -9), P(1 + 1.4 * shut, -18), 1.4, 0.1, 6, STEEL, { dark: 0.12, lit: 0.4, bias: 1.8 });
  }
  w.glow([0, 0, -6], (g.mf ?? 0) > 0 ? 9 : 5, R, (g.mf ?? 0) > 0 ? 0.7 : 0.4, 3);
}

/** one of the two cannons that rise over its shoulders */
function cannon(b: Boss, m: Solid, k: number, C: string, R: string, on: boolean, hot: boolean) {
  const at = cannonAt(b, k),
    s = k ? -1 : 1,
    out = Math.max(0, Math.min(1, ((b.xf ?? 0) - 0.5) / 0.4)),
    kick = ((b.cnF?.[k] ?? 0) / 0.25) * 4,
    w = m.sub((p) => inCannon(b, k, p));
  m.tube([s * 20, 14, 7], [at[0], at[1] - 2, at[2]], 3.4, 2.8, 8, STEEL, { dark: 0.06, lit: 0.274, bias: 0.6 });
  w.box([-4, 4, -5, 9], -3.4, 4, C, { dark: 0.088, lit: 0.331, bias: 1.3 }, { left: louvres(0.15, 0.85, 0.2, 0.8, 4), right: louvres(0.15, 0.85, 0.2, 0.8, 4), top: dets(seams(0.33, 0.66), louvres(0.38, 0.62, 0.5, 0.9, 3)), front: louvres(0.2, 0.8, 0.2, 0.8, 3) });
  if (out <= 0) return;
  /* the missile turret that rides on it (or the bracket it left) */
  const [, y] = TURRET;
  w.tube([0, 4, 2], [0, y - 3.6, 2], 2.4, 2, 7, STEEL, { dark: 0.06, lit: 0.302, bias: 1.4 });
  if (!on) {
    w.box([-3.4, 3.4, -2, 5], 5, 6.4, BURNT, { dark: 0.06, lit: 0.216, bias: 1.6 });
    w.glow([0, 7, 2], 5, EMBER, 0.4, 2);
  } else {
    const v = m.sub((p) => inCannon(b, k, [p[0], p[1] + y, p[2]]), hot),
      g = b.segs[18 + k];
    v.box([-5.4, 5.4, -5, 7], -3.8, 3.8, C, { dark: 0.094, lit: 0.346, bias: 1.8 }, { left: louvres(0.2, 0.8, 0.2, 0.8, 4), right: louvres(0.2, 0.8, 0.2, 0.8, 4), top: dets(seams(0.33, 0.66), louvres(0.38, 0.62, 0.5, 0.9, 3)), front: louvres(0.2, 0.8, 0.2, 0.8, 3) });
    for (let q = 0; q < 6; q++) {
      const x = ((q % 3) - 1) * 3.2,
        h = Math.floor(q / 3) * 3.4 - 1.7;
      v.tube([x, h, -5.8], [x, h, -4.6], 1.45, 1.45, 8, STEEL, { dark: 0.06, lit: 0.288, bias: 2.2 });
      if (!((g.empty ?? 0) & (1 << q))) v.tube([x, h, -7.8], [x, h, -5.6], 0.15, 1.1, 6, R, { dark: 0.165, lit: 0.432, bias: 2.6 });
    }
    if ((g.mf ?? 0) > 0) v.glow([0, 0, -8], 7, '#ffc46a', 0.6, 4);
  }
  const e = -5 - 23 * out + kick;
  w.tube([0, 0, e], [0, 0, -4], 1.9, 2.5, 9, STEEL, { dark: 0.066, lit: 0.331, bias: 1.5 });
  for (const q of [0.3, 0.6]) w.tube([0, 0, -5 + (e + 5) * q - 1.4], [0, 0, -5 + (e + 5) * q + 1.4], 3, 3, 9, C, { dark: 0.088, lit: 0.331, bias: 1.8 });
  w.tube([0, 0, e - 3], [0, 0, e + 2], 3.1, 3.1, 9, R, { dark: 0.12, lit: 0.42, bias: 2 });
  if ((b.cnF?.[k] ?? 0) > 0) w.glow([0, 0, e - 5], 13, '#ffc46a', 0.7, 4);
}

/** its halo: a toothed ring with six great blades, drawn in close until it wakes; then it opens out and burns */
function halo(b: Boss, m: Solid, C: string, R: string, has: (i: number) => boolean, lit: (i: number) => boolean) {
  const o = b.halo ?? 0,
    r = haloR(b),
    left = [6, 7, 8, 9, 10, 11].filter(has).length,
    P = (a: number, d: number, z = 0) => haloAt(b, a, d, z);
  /* the bar that carries it, and the hub it turns on */
  m.tube([0, 12, 9], [HALO[0], HALO[1], HALO[2] - o * 7 + 2], 4.4, 5.4, 10, STEEL, { dark: 0.06, lit: 0.259 });
  if (!left && b.segs.length > 6) return;
  const n = 24,
    col = o > 0.5 ? R : STEEL;
  for (let k = 0; k < n; k++) {
    const j = Math.floor(k / 4),
      a = haloA(b, 0) + ((k - 2) / n) * 6.2832,
      c = a + 6.2832 / n;
    if (!has(6 + j)) continue;
    /* (two rows round, front and back, and the teeth between) */
    for (const z of [-1.6, 1.6]) m.face([P(a, r - 5, z), P(c, r - 5, z), P(c, r - 1, z), P(a, r - 1, z)], P((a + c) / 2, r - 3, 0), C, { dark: 0.072, lit: 0.274, det: k % 2 ? louvres(0.2, 0.8, 0.25, 0.75, 1) : seams(0.5) });
    m.face([P(a, r - 1, -1.6), P(c, r - 1, -1.6), P(c, r - 1, 1.6), P(a, r - 1, 1.6)], P((a + c) / 2, r - 3, 0), C, { dark: 0.055, lit: 0.216 });
    m.face([P(a, r - 5, -1.6), P(c, r - 5, -1.6), P(c, r - 5, 1.6), P(a, r - 5, 1.6)], P((a + c) / 2, r - 3, 0), C, { dark: 0.055, lit: 0.216 });
    m.lines([[P(a, r - 3, -1.9), P(c, r - 3, -1.9)]], col, 1.8, 0.35 + 0.6 * o, 0.6);
  }
  for (let j = 0; j < 6; j++) {
    if (!has(6 + j)) continue;
    const a = haloA(b, j),
      w = m.sub((p) => P(a + p[0] / r, r + p[1], p[2]), lit(6 + j)),
      l = 13 + 5 * o;
    m.tube(P(a, 5, 1), P(a, r - 5, 0), 1.3, 1, 6, STEEL, { dark: 0.06, lit: 0.288 });
    /* a blade: a broad base with a lens in it, then a spike */
    w.block([-5.4, 5.4, -3, 2.4], -3, [-3.6, 3.6, -2.4, 2], 4, C, { dark: 0.094, lit: 0.331, bias: 1 }, { back: seams(0.2, 0.8), front: louvres(0.2, 0.8, 0.2, 0.8, 2) });
    w.block([-3.4, 3.4, -2, 1.8], 4, [-0.3, 0.3, -0.4, 0.4], l, STEEL, { dark: 0.099, lit: 0.36, bias: 1 }, { back: seams(0.5) });
    w.tube([0, 0.6, -4.4], [0, 0.6, -2.8], 2, 2.5, 8, R, { dark: 0.2 + 0.2 * o, lit: 0.5, bias: 1.8 });
    const f = (b.segs[6 + j].mf ?? 0) > 0;
    if (o > 0.1) w.glow([0, 0.6, -5], f ? 9 : 5, R, (f ? 0.7 : 0.35) * o, 3);
  }
}
