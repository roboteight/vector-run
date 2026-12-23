/* The friendly howitzers and their shells: tracked hulls in the Guard's cyan, a boxy turret and one long barrel that
   swings to whatever you've marked. Where they go and what they do is in game/artillery.ts. */
import { GUN } from '../config';
import { gunAt, shellAt } from '../game/artillery';
import { dX } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import type { V3 } from '../types';
import { dets, louvres, piping, rotY, seams, Solid } from './solid';

const COL = '#5fd9f2',
  TRIM = '#eafcff';

export function drawArtillery() {
  const a = G.art;
  if (!a) return;
  for (const g of a.guns) {
    if (g.z < G.z + 1) continue;
    const base = gunAt(g),
      h = Math.atan(dX(g.z)),
      m = new Solid((p) => {
        const q = rotY(p, h);
        return [base[0] + q[0], base[1] + q[1], base[2] + q[2]];
      }),
      run = S.calm ? 0 : a.t * 3;
    /* tracks, hull and engine deck */
    for (const s of [-1, 1]) {
      m.block([s > 0 ? 1.9 : -3, s > 0 ? 3 : -1.9, -4.4, 4.4], 0.2, [s > 0 ? 1.9 : -3, s > 0 ? 3 : -1.9, -4.8, 4.8], 1.7, COL, { dark: 0.07, lit: 0.2 });
      m.lines(
        Array.from({ length: 8 }, (_, i): V3[] => {
          const z = -4.4 + (((i + run) % 8) / 8) * 8.8;
          return [[s * 3.02, 0.3, z], [s * 3.02, 1.6, z]];
        }),
        COL, 0.7, 0.5, 0.3,
      );
    }
    m.block([-2.6, 2.6, -4.5, 4.6], 1.3, [-2.4, 2.4, -4.3, 3.6], 2.6, COL, {}, { back: dets(louvres(0.08, 0.42, 0.2, 0.8, 4), louvres(0.58, 0.92, 0.2, 0.8, 4)), left: piping(0.4), right: piping(0.4), top: seams(0.5) });
    for (const s of [-1, 1]) m.glow([s * 1.9, 1.9, -4.6], 0.6, GUN, 0.8, 1);
    /* the turret, turning on its own */
    const t = m.sub((p) => {
      const q = rotY(p, g.yaw - h);
      return [q[0], q[1] + 2.6, q[2] - 0.6];
    });
    t.block([-2.2, 2.2, -2.8, 2.2], 0, [-1.8, 1.8, -2.5, 1.5], 2.3, COL, { bias: 1, lit: 0.42 }, { back: louvres(0.15, 0.85, 0.25, 0.75, 3), left: piping(0.5), right: piping(0.5) });
    const kick = g.mf * 7,
      along = (d: number): V3 => [0, 1.6 + Math.sin(g.up) * (d - kick), 0.6 + Math.cos(g.up) * (d - kick)];
    t.tube(along(0.6), along(8), 0.42, 0.34, 8, COL, { bias: 1.6, lit: 0.5 });
    t.tube(along(8), along(9.2), 0.62, 0.62, 8, TRIM, { bias: 1.8, lit: 0.5 });
    t.lines([[[1.4, 2.3, -2], [1.5, 5.4, -2.4]]], TRIM, 0.8);
    if (g.mf > 0) t.glow(along(10.5), 3.4, '#ffc65c', g.mf * 5, 3);
    m.paint();
  }
  for (const s of a.shells) {
    if (s.t < 0 || s.done) continue;
    const m = new Solid((p) => p),
      pts = [0, 0.05, 0.1, 0.15, 0.2].map((d) => shellAt(s, s.t - d));
    m.lines([pts.slice(0, 3)], TRIM, 2.4, 0.95);
    m.lines([pts.slice(2)], COL, 1.4, 0.5);
    m.glow(pts[0], 1.6, '#ffc65c', 0.7);
    m.paint();
  }
}
