/* The solid parts of the bosses drawn as one solid model, as simple shapes: what you bounce off, and what hides a weapon on the far
   side from you. Boss frame. Used by the game (open.ts) and the drawing (render/boss.ts). */
import type { Boss, V3 } from '../types';
import { legAt } from './spiderShape';

/** what you can fly into: fat lines from one point to another (radius last) */
export function solids(b: Boss): [V3, V3, number][] {
  if (b.kind === 'maw')
    return [
      [[0, 0, -30], [0, 0, 24], 11],
      [[0, 1.5, 24], [0, 3, 66], 5],
      [[-21, -1.5, 0], [21, -1.5, 0], 6.5],
      ...(b.loop ? ([[[-17, 4, 23], [17, 4, 23], 5.5]] as [V3, V3, number][]) : []),
    ];
  if (b.kind === 'reaper')
    return [
      [[-28, -5, -29], [28, -5, -29], 12],
      [[-20, -5, -14], [-20, -5, 14], 13],
      [[20, -5, -14], [20, -5, 14], 13],
      [[-14, 9, 5], [14, 9, 5], 9],
      [[0, 0, 5], [0, 0, 20], 12],
    ];
  if (b.kind === 'ironclad')
    return [
      [[-17, -14, -14], [-17, -14, 32], 18],
      [[17, -14, -14], [17, -14, 32], 18],
      [[0, 0, -4], [0, 0, 8], 12],
      [[-20, 6, 17], [20, 6, 17], 9],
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
  maw: [[0, -0.5, 0], [5.8, 6.6, 24]],
  ironclad: [[0, -13.5, 8], [28, 6, 38]],
  reaper: [[0, -2, 0], [21, 9.5, 27]],
  widow: [[0, 4, 9], [14, 13, 34]],
};
/** is p hidden from eye (both in the boss's frame) by its hull */
export function hidden(b: Boss, eye: V3, p: V3): boolean {
  const g = EGG[b.kind];
  if (!g) return false;
  const [c, r] = g,
    e = eye.map((v, i) => (v - c[i]) / r[i]),
    d = p.map((v, i) => (v - c[i]) / r[i] - e[i]),
    dd = d[0] * d[0] + d[1] * d[1] + d[2] * d[2],
    t = Math.max(0, Math.min(1, -(e[0] * d[0] + e[1] * d[1] + e[2] * d[2]) / dd));
  return Math.hypot(e[0] + d[0] * t, e[1] + d[1] * t, e[2] + d[2] * t) < 0.97;
}
