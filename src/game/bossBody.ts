/* The solid parts of the bosses drawn as one solid model, as simple shapes: what you bounce off, and what hides a weapon on the far
   side from you. Boss frame. Used by the game (open.ts) and the drawing (render/boss.ts). */
import { whiteRods } from './whiteoutShape';
import { queenRods } from './hiveQueenShape';
import { wormRods } from './wormShape';
import type { Boss, V3 } from '../types';
import { MK, NK, ribAng } from './arkShape';
import { bLegAt, lower } from './bastionShape';
import { headAt, neckAt } from './hydraShape';
import { BALL, gLegAt, legsOut } from './gyreShape';
import { legAt } from './spiderShape';
import { warArm, warClaw, warLeg } from './warShape';
import { tilted } from './vesperShape';

/** what you can fly into: fat lines from one point to another (radius last) */
export function solids(b: Boss): [V3, V3, number][] {
  if (b.kind === 'maw')
    return [
      [[0, 0, -30], [0, 0, 24], 11],
      [[0, 1.5, 24], [0, 3, 66], 5],
      [[-21, -1.5, 0], [21, -1.5, 0], 6.5],
      ...(b.loop ? ([[[-17, 4, 23], [17, 4, 23], 5.5]] as [V3, V3, number][]) : []),
    ];
  if (b.kind === 'nightfall')
    return [
      [[0, -15 * NK, 0], [0, 17 * NK, 0], 14],
      [[0, 1.5 * NK, 0], [0, 3.6 * NK, 0], 27],
      ...Array.from({ length: 8 }, (_, i): [V3, V3, number] => {
        const a = ribAng(i, b.t),
          f = (1 - (b.jw ?? 1)) * 1.18,
          p = (r: number, y: number): V3 => [Math.sin(a) * (22 + (r * Math.cos(f) + y * Math.sin(f)) * NK), (2.8 + y * Math.cos(f) - r * Math.sin(f)) * NK, Math.cos(a) * (22 + (r * Math.cos(f) + y * Math.sin(f)) * NK)];
        return [p(0, 0), p(14.8, -1.6), 6];
      }),
    ];
  if (b.kind === 'matriarch') {
    const f = 1 - (b.fld ?? 0) * 0.7;
    return [
      [[0, 1, -30], [0, 1, 40], 15],
      [[0, 3, 40], [0, 6, 88], 5],
      ...[-1, 1].map((s): [V3, V3, number] => [[s * 12, 7, -8], [s * 21 * MK * f, 12, 4 + (1 - f) * 60], 6]),
    ];
  }
  if (b.kind === 'stormcrow')
    return [
      [[0, -1, -52], [0, 0, -20], 7],
      [[0, 0, -20], [0, 0, 44], 13],
      ...[-1, 1].map((s): [V3, V3, number] => [[s * 12, 2, 10], [s * 48, -1, 30], 6]),
      ...[-1, 1].map((s): [V3, V3, number] => [[s * 10, 4, 38], [s * 16, 20, 47], 4]),
    ];
  if (b.kind === 'vesper')
    return [
      [[0, 0, -34], [0, 0, 20], 12],
      [[0, 2, 20], [0, 3, 46], 6],
      [[-40, 3.5, 0], [40, 3.5, 0], 7],
      [[-18, 6, 43], [18, 6, 43], 7],
      ...[-1, 1].map((s): [V3, V3, number] => [tilted(s, b.tlt ?? 0, [0, -10, 0]), tilted(s, b.tlt ?? 0, [0, 13, 0]), 8]),
    ];
  if (b.kind === 'bastion')
    return [
      [[-7, 3, 0], [7, 3, 0], 12],
      ...[-1, 1].map((s): [V3, V3, number] => [[s * 19, 9.3, 12], [s * 19, 9.3, -13], 8]),
      [[-5, 19, 7], [5, 19, 7], 8],
      [lower(b, [0, -12, 1]), lower(b, [0, -17, 0]), 7],
      ...[0, 1].flatMap((i): [V3, V3, number][] => {
        const l = bLegAt(b, i);
        return [[l.hip, l.knee, 6], [l.knee, l.ankle, 5]];
      }),
    ];
  if (b.kind === 'reaper')
    return [
      [[-28, -5, -29], [28, -5, -29], 12],
      [[-20, -5, -14], [-20, -5, 14], 13],
      [[20, -5, -14], [20, -5, 14], 13],
      [[-14, 9, 5], [14, 9, 5], 9],
      [[0, 0, 5], [0, 0, 20], 12],
    ];
  if (b.kind === 'kraken')
    return b.crip === 'down' ? [[[-14, 2, 0], [14, 2, 0], 15]] : [[[0, 2, 0], [0, 12, 0], 17]];
  if (b.kind === 'hydra')
    return [
      [[0, 1, -6], [0, 1, 12], 18],
      [[-42, 0, 1], [42, 0, 1], 7],
      ...[0, 1, 2].filter((i) => !b.segs[i]?.gone).map((i): [V3, V3, number] => [neckAt(b, i, 0.3), headAt(b, i), 6]),
    ];
  if (b.kind === 'ironclad')
    return [
      [[-17, -14, -14], [-17, -14, 32], 18],
      [[17, -14, -14], [17, -14, 32], 18],
      [[0, 0, -4], [0, 0, 8], 12],
      [[-20, 6, 17], [20, 6, 17], 9],
    ];
  if (b.kind === 'juggernaut')
    return [
      [[-30, -10, -30], [-30, -10, 32], 8],
      [[30, -10, -30], [30, -10, 32], 8],
      [[-14, -8, -20], [-14, -8, 26], 9],
      [[14, -8, -20], [14, -8, 26], 9],
      [[-8, 3, 5], [8, 3, 5], 11],
    ];
  if (b.kind === 'icebreaker')
    return [
      [[0, -6, -30], [0, -6, 28], 13],
      [[-20.8, -13, -30], [-20.8, -13, 30], 7],
      [[20.8, -13, -30], [20.8, -13, 30], 7],
      [[0, 4, -12], [0, 4, 14], 12],
      [[0, -4, -30], [0, -6, -56], 8],
    ];
  if (b.kind === 'whiteout') return whiteRods(b);
  if (b.kind === 'hivequeen') return queenRods(b);
  if (b.kind === 'devourer') return wormRods(b);
  if (b.kind === 'gyre') {
    const o: [V3, V3, number][] = [[[-4, 0, 0], [4, 0, 0], BALL - 1]];
    if (legsOut(b) > 0.5)
      for (let i = 0; i < 6; i++) {
        if (b.segs[i]?.gone) continue;
        const l = gLegAt(b, i);
        o.push([l.root, l.knee, 4.6], [l.knee, l.ankle, 4], [l.ankle, l.foot, 3]);
      }
    return o;
  }
  if (b.kind === 'warmachine')
    return [
      ...((b.xf ?? 0) < 0.5 ? [[[0, -34, 1], [0, -12, 1], 7] as [V3, V3, number]] : [0, 1, 2, 3].flatMap((k): [V3, V3, number][] => {
        const l = warLeg(b, k);
        return [[l.root, l.knee, 4.5], [l.knee, l.foot, 3.5]];
      })),
      ...((b.xf ?? 0) < 0.5 ? [] : [0, 1].filter((k) => !b.segs[12 + k]?.gone).flatMap((k): [V3, V3, number][] => {
        const c = warClaw(b, k);
        return [[c.root, c.el, 3.5], [c.el, c.ha, 3]];
      })),
      [[0, -4, 0], [0, 14, 0], 15],
      [[0, 22, -2], [0, 34, -2], 7],
      ...[0, 1, 2, 3].filter((k) => !b.segs[k]?.gone).flatMap((k): [V3, V3, number][] => {
        const a = warArm(b, k);
        return [[a.sh, a.el, 5], [a.el, a.ha, 5]];
      }),
    ];
  const out: [V3, V3, number][] = [[[0, 5, -24], [0, 6, 42], 20]];
  for (let i = 0; i < 8; i++) {
    if (b.segs[i]?.gone) continue;
    const l = legAt(b, i);
    out.push([l.hip, l.root, 5], [l.root, l.knee, 5.5], [l.knee, l.ankle, 5], [l.ankle, l.foot, 4.5]);
  }
  return out;
}
/** the hull, as an egg: its middle and half sizes */
const EGG: Partial<Record<Boss['kind'], [V3, V3]>> = {
  stormcrow: [[0, 0, 0], [9, 5.6, 40]],
  vesper: [[0, -0.6, -4], [10, 6.4, 30]],
  matriarch: [[0, 0, 8], [13, 9, 30]],
  maw: [[0, -0.5, 0], [5.8, 6.6, 24]],
  bastion: [[0, 2.5, 0], [12.5, 11.5, 10]],
  ironclad: [[0, -13.5, 8], [28, 6, 38]],
  icebreaker: [[0, -5, -4], [11, 6.5, 32]],
  whiteout: [[0, 3, 0], [14, 13, 8]],
  hivequeen: [[0, -5, -14], [8, 11, 15]],
  juggernaut: [[0, -9, 2], [24, 5.5, 34]],
  kraken: [[0, 8, 0], [13, 15, 14]],
  hydra: [[0, 1, 1], [18, 10.5, 17]],
  reaper: [[0, -2, 0], [21, 9.5, 27]],
  gyre: [[0, -2, 0], [24, 13, 24]],
  widow: [[0, 4, 9], [14, 13, 34]],
  warmachine: [[0, 6, 1], [14, 15, 7.5]],
};
/** a boss's wings, as flat panels on each side: across, height, and front and back edge at the inner end, then at the outer. The
    weapons on top can't be hit from beneath, nor the ones slung below from above */
type Edge = [number, number, number, number];
type Panel = [Edge, Edge];
const WINGS: Partial<Record<Boss['kind'], Panel[]>> = {
  stormcrow: [
    [[9.5, 1.6, -11, 33], [22, 2.6, -2, 36]],
    [[22, 2.6, -2, 36], [34, 1.4, 9, 40]],
    [[34, 1.4, 9, 40], [48, -1, 22, 43]],
  ],
  vesper: [[[9, 3.2, -11.5, 10.5], [39, 4, -7.5, 6.5]]],
};
function byWing(b: Boss, eye: V3, p: V3): boolean {
  for (const [i, o] of WINGS[b.kind] ?? [])
    for (const s of [-1, 1]) {
      const [x0, y0, a0, z0] = i,
        [x1, y1, a1, z1] = o,
        /* how far a point is above the panel */
        up = (q: V3) => q[1] - y0 - ((q[0] * s - x0) * (y1 - y0)) / (x1 - x0),
        h0 = up(eye),
        h1 = up(p);
      if (h0 * h1 >= 0) continue;
      const t = h0 / (h0 - h1),
        k = ((eye[0] + (p[0] - eye[0]) * t) * s - x0) / (x1 - x0),
        z = eye[2] + (p[2] - eye[2]) * t;
      if (k > 0 && k < 1 && z > a0 + (a1 - a0) * k && z < z0 + (z1 - z0) * k) return true;
    }
  return false;
}
/** is p hidden from eye (both in the boss's frame) by its hull or its wings */
export function hidden(b: Boss, eye: V3, p: V3): boolean {
  const g = EGG[b.kind];
  /* (split open, there's nothing left to hide behind) */
  if (!g || (b.kind === 'kraken' && b.crip)) return false;
  if (byWing(b, eye, p)) return true;
  const [c, r] = g,
    e = eye.map((v, i) => (v - c[i]) / r[i]),
    d = p.map((v, i) => (v - c[i]) / r[i] - e[i]),
    dd = d[0] * d[0] + d[1] * d[1] + d[2] * d[2],
    t = Math.max(0, Math.min(1, -(e[0] * d[0] + e[1] * d[1] + e[2] * d[2]) / dd));
  return Math.hypot(e[0] + d[0] * t, e[1] + d[1] * t, e[2] + d[2] * t) < 0.97;
}
