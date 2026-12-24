/* The Guard fighter: your squadron's strike jet, solid and in detail. Broad cranked wings, canards, twin leaning fins and two engines, in the Guard's pale
   cyan. Kept free of game logic, so the model viewer can draw it too. */
import { F, GUN, H, NEAR, W } from '../config';
import { S } from '../settings';
import type { V3 } from '../types';
import { skin } from './bossGunship';
import { cs } from './camera';
import { rec } from './record';
import { dets, louvres, piping, seams, Solid } from './solid';

const COL = '#8feafb',
  PALE = '#e4fdff',
  STEEL = '#a9bccd',
  GLASS = '#ffcf7a',
  SIZE = 1.15;
const slice = ([z, w, y0, y1]: number[]): V3[] => [[-w * 0.55, y0, z], [w * 0.55, y0, z], [w, y0 + (y1 - y0) * 0.45, z], [w * 0.42, y1, z], [-w * 0.42, y1, z], [-w, y0 + (y1 - y0) * 0.45, z]];
const sec = (s: number, x: number, y: number, z0: number, z1: number, h: number): V3[] => [[s * x, y, z1], [s * x, y + h, z1 - (z1 - z0) * 0.4], [s * x, y, z0], [s * x, y - h, z1 - (z1 - z0) * 0.4]];

/** one Guard fighter at a place in the world, its nose along +z when yaw is 0 (down the track), banked by roll. t and seed drive its flames and lights.
    Returns where its middle is on screen, or null if that's behind you */
export function drawGuard(at: V3, roll: number, t: number, seed: number, yaw = 0, pitch = 0): [number, number] | null {
  const [cr, sr, cp, sp, cy, sy] = [Math.cos(roll), Math.sin(roll), Math.cos(pitch), Math.sin(pitch), Math.cos(yaw), Math.sin(yaw)],
    c = cs(...at),
    on: [number, number] | null = c[2] < NEAR ? null : [W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F];
  /* (in VR you can turn your head and see what's behind) */
  if (!on && !rec.on) return null;
  const m = new Solid((p) => {
      const x = (p[0] * cr - p[1] * sr) * SIZE,
        y = (p[0] * sr + p[1] * cr) * SIZE,
        z = p[2] * SIZE,
        Z = -y * sp + z * cp;
      return [at[0] + x * cy + Z * sy, at[1] + y * cp + z * sp, at[2] - x * sy + Z * cy];
    }, false, 1, undefined, 0.34),
    fine = rec.full || Math.hypot(...c) < 110,
    A = { dark: 0.12, lit: 0.36 };
  /* the hull: a needle nose, a raised back, flat between the engines */
  skin(m, [[-2.6, 0.95, -0.34, 0.32], [-1.2, 1.02, -0.46, 0.5], [0.4, 0.92, -0.5, 0.6], [2, 0.62, -0.42, 0.5], [3.8, 0.34, -0.3, 0.24], [5.6, 0.05, -0.12, -0.04]].map(slice), COL, A, (i, j) =>
    !fine ? undefined : i === 0 && j === 3 ? louvres(0.2, 0.8, 0.2, 0.8, 4) : j === 1 || j === 5 ? dets(piping(0.35), seams(0.5)) : i < 4 ? seams(0.5) : undefined,
  );
  /* a bubble canopy with its frame, the spine behind it, and a probe on the nose */
  m.block([-0.42, 0.42, 0.7, 3], 0.44, [-0.2, 0.2, 1.1, 2.1], 1.05, GLASS, { dark: 0.2, lit: 0.46, bias: 0.3 }, { left: seams(0.4, 0.7), right: seams(0.3, 0.6), front: seams(0.5) });
  m.block([-0.28, 0.28, -2.3, 0.8], 0.5, [-0.14, 0.14, -2, 0.75], 0.94, PALE, { lit: 0.38, bias: 0.3 }, { top: fine ? louvres(0.1, 0.9, 0.06, 0.94, 6) : undefined });
  if (fine) m.lines([[[0, -0.08, 5.6], [0, -0.08, 6.4]]], STEEL, 1.1);
  for (const s of [-1, 1]) {
    /* intake, engine and nozzle, with the flame in the Guard's cyan */
    m.block([s * 0.98 - 0.36, s * 0.98 + 0.36, -1.3, 1.5], -0.52, [s * 0.95 - 0.32, s * 0.95 + 0.32, -1.3, 1.9], 0.26, COL, { ...A, bias: 0.2 }, { front: louvres(0.12, 0.88, 0.12, 0.88, 2), left: fine ? seams(0.35, 0.7) : undefined, right: fine ? seams(0.3, 0.65) : undefined });
    m.tube([s * 0.62, -0.04, -2.2], [s * 0.62, -0.04, -3.1], 0.48, 0.44, 9, STEEL, { lit: 0.42, bias: 0.3, det: fine ? seams(0.5) : undefined });
    m.tube([s * 0.62, -0.04, -3.1], [s * 0.62, -0.04, -3.6], 0.46, 0.33, 9, GLASS, { dark: 0.16, lit: 0.42, bias: 0.4 });
    m.glow([s * 0.62, -0.04, -3.7], 1.15, GUN, 0.8 + (S.calm ? 0 : Math.sin(t * 37 + seed * 9 + s) * 0.12), 0.6);
    /* cranked wings swept back, with pale leading edges, a squadron chevron and flap lines */
    skin(m, [sec(s, 1, 0, -2.3, 1.2, 0.18), sec(s, 2.5, -0.1, -2.2, -0.4, 0.13), sec(s, 4.7, -0.32, -2.5, -1.7, 0.05)], COL, { dark: 0.12, lit: 0.4 }, (i, j) => (!fine || j > 1 ? undefined : i ? seams(0.35, 0.7) : dets(seams(0.45), louvres(0.15, 0.85, 0.3, 0.6, 1))));
    m.lines([[[s * 1, 0.03, 1.22], [s * 2.5, -0.07, -0.38], [s * 4.7, -0.3, -1.68]]], PALE, 1.5, 0.95, 0.4);
    if (fine) {
      m.lines([0, 0.36].map((d): V3[] => [[s * (2.3 + d), 0.1 - d * 0.1, -2], [s * (2.75 + d), 0.08 - d * 0.1, -1.25], [s * (3.2 + d), 0 - d * 0.1, -2.1]]), GLASS, 1.3, 0.9, 0.5);
      /* a missile on a rail under the wing, and a small one on the tip */
      m.block([s * 2.4 - 0.06, s * 2.4 + 0.06, -1.5, -0.2], -0.5, [s * 2.4 - 0.06, s * 2.4 + 0.06, -1.7, 0], -0.16, STEEL);
      for (const [x, y, z, r] of [[2.4, -0.62, -0.9, 0.17], [4.78, -0.32, -1.7, 0.1]]) {
        m.tube([s * x, y, z - 1.2], [s * x, y, z + 1], r, r, 7, PALE, { bias: 0.2 });
        m.tube([s * x, y, z + 1], [s * x, y, z + 1.5], r, 0.02, 7, GLASS, { dark: 0.24, lit: 0.42, bias: 0.2 });
        m.lines([[[s * x, y - r * 2.3, z - 1.3], [s * x, y + r * 2.3, z - 1.3]], [[s * x - r * 2.3, y, z - 1.3], [s * x + r * 2.3, y, z - 1.3]]], STEEL, 1.1, 0.9, 0.3);
      }
    }
    /* canards by the cockpit, twin fins leaning out, a tailplane, and a keel under each engine */
    skin(m, [sec(s, 0.6, 0.08, 1.8, 3, 0.07), sec(s, 1.9, 0.12, 1.4, 1.9, 0.03)], COL, { ...A, bias: 0.2 });
    skin(m, [sec(s, 0.95, -0.05, -3.2, -2.1, 0.07), sec(s, 2.3, -0.12, -3.7, -3.1, 0.03)], COL, A);
    const fin = (x: number, y: number, z0: number, z1: number): V3[] => [[s * x - 0.06, y, z0], [s * x + 0.06, y, z0], [s * x + 0.06, y, z1], [s * x - 0.06, y, z1]];
    skin(m, [fin(0.95, 0.3, -2.7, -0.8), fin(1.65, 2.1, -3.1, -2.2)], COL, { dark: 0.12, lit: 0.42, bias: 0.3 }, (_, j) => (fine && j % 2 ? dets(seams(0.4), piping(0.72)) : undefined));
    m.lines([[[s * 1.65, 2.12, -3.1], [s * 1.65, 2.12, -2.2]]], PALE, 1.8, 1, 0.5);
    if (fine) skin(m, [fin(1.05, -0.45, -2.4, -1.3), fin(1.3, -1, -2.6, -2)], COL, A);
    if (S.calm || Math.sin(t * 5 + seed) > 0) m.glow([s * 4.8, -0.3, -2.4], 0.5, s < 0 ? '#ff3b3b' : '#7dff9a', 0.9, 0.6);
  }
  m.paint();
  return on;
}
