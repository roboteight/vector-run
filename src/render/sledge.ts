/* The Sledge, the Guard's mobile gun: a sloped, tracked hull in their cyan, a big slab-sided turret and one very long barrel. Kept free of game logic, so the
   model viewer can draw it too. */
import { GUN } from '../config';
import type { V3 } from '../types';
import { cs } from './camera';
import { rec } from './record';
import { dets, louvres, piping, rotY, seams, Solid } from './solid';

const COL = '#5fd9f2',
  TRIM = '#eafcff',
  STEEL = '#a9bccd',
  GLASS = '#ffcf7a',
  /* the track's outline from the side, front to back [along, up], and where its wheels sit [along, up, radius] */
  LOOP = [[5, 1.35], [4.5, 1.9], [-4.4, 1.9], [-5, 1.35], [-4, 0.12], [3.9, 0.12]],
  WHEELS = [[4.35, 1.3, 0.5], [-4.35, 1.3, 0.5], ...[-3, -1.5, 0, 1.5, 3].map((z) => [z, 0.75, 0.62])];

/** one of them, standing at base and heading h, its gun turned and raised and mf seconds of flash left */
export function drawSledge(base: V3, h: number, g: { yaw: number; up: number; mf: number }, run: number, slope = 0) {
  const m = new Solid((p) => {
      const q = rotY(p, h);
      return [base[0] + q[0], base[1] + q[1] + slope * q[2], base[2] + q[2]];
    }, false, 1, undefined, 0.3),
    fine = rec.full || Math.hypot(...cs(...base)) < 95,
    A = { dark: 0.1, lit: 0.34 };
  for (const s of [-1, 1]) {
    /* tracks: a solid band with its links moving, wheels with hubs, and a skirt over the top run */
    const [a, b] = [s * 1.85, s * 3];
    LOOP.forEach(([z, y], i) => {
      const [z1, y1] = LOOP[(i + 1) % LOOP.length];
      m.face([[a, y, z], [b, y, z], [b, y1, z1], [a, y1, z1]], [(a + b) / 2, 1, 0], STEEL, { dark: 0.08, lit: 0.26 });
    });
    for (const x of [a, b]) m.face(LOOP.map(([z, y]): V3 => [x, y, z]), [(a + b) / 2, 1, 0], COL, { dark: 0.05, lit: 0.14 });
    if (m.sees([b, 1, 0], [s, 0, 0]))
      for (const [z, y, r] of WHEELS) {
        const ring = (k: number): V3[] => Array.from({ length: 11 }, (_, i) => [b + s * 0.05, y + Math.sin(i * 0.6283) * r * k, z + Math.cos(i * 0.6283) * r * k]);
        m.lines(fine ? [ring(1), ring(0.35)] : [ring(1)], STEEL, 1, 0.85, 1);
      }
    if (fine)
      m.lines(Array.from({ length: 12 }, (_, i): V3[] => { const z = -3.9 + (((i + run) % 12) / 12) * 7.8; return [[a, 0.1, z], [b, 0.1, z]]; }), COL, 0.8, 0.6, 0.5);
    m.block([s * 3.05 - 0.09, s * 3.05 + 0.09, -4.3, 4.3], 1.5, [s * 2.95 - 0.09, s * 2.95 + 0.09, -4.4, 4.4], 2.3, COL, { ...A, bias: 1.4 }, { left: seams(0.2, 0.4, 0.6, 0.8), right: seams(0.2, 0.4, 0.6, 0.8) });
  }
  /* the hull: a long sloped nose, an engine deck with louvres, doors and tail lamps */
  m.block([-1.85, 1.85, -4.5, 3.6], 0.8, [-2.9, 2.9, -4.7, 4.9], 1.9, COL, A);
  m.block([-2.9, 2.9, -4.7, 4.9], 1.9, [-2.5, 2.5, -4.5, 2.4], 2.8, COL, A, {
    back: dets(louvres(0.06, 0.34, 0.2, 0.8, 4), louvres(0.66, 0.94, 0.2, 0.8, 4), seams(0.42, 0.58)),
    front: dets(piping(0.5), seams(0.3, 0.7)),
    left: seams(0.3, 0.6),
    right: seams(0.4, 0.7),
  });
  for (const s of [-1, 1]) {
    m.glow([s * 2.5, 2.2, -4.75], 0.5, '#ff2f4a', 0.8, 1);
    m.glow([s * 2.2, 2.1, 4.85], 0.7, TRIM, 0.7, 1);
    if (fine) {
      /* the recoil spades folded at the back, tow hooks, and a jerrycan each side */
      m.block([s * 1.4 - 0.75, s * 1.4 + 0.75, -5.4, -5.1], 0.5, [s * 1.4 - 0.65, s * 1.4 + 0.65, -5.2, -4.9], 1.7, STEEL, { bias: 1 }, { back: louvres(0.12, 0.88, 0.15, 0.85, 2) });
      m.box([s * 2.65 - 0.2, s * 2.65 + 0.2, -3.9, -3.1], 2.3, 3.1, GLASS, { dark: 0.12, lit: 0.36, bias: 1.4 }, { left: louvres(0.15, 0.85, 0.15, 0.85, 1), right: louvres(0.15, 0.85, 0.15, 0.85, 1) });
    }
  }
  /* the turret, turning on its own */
  const t = m.sub((p) => {
    const q = rotY(p, g.yaw - h);
    return [q[0], q[1] + 2.8, q[2] - 0.8];
  });
  t.tube([0, 0, 0], [0, 0.25, 0], 2.1, 2.1, 12, STEEL, { bias: 0.6 });
  t.block([-2.5, 2.5, -3.2, 2.6], 0.2, [-2, 2, -3, 1.5], 2.7, COL, { dark: 0.13, lit: 0.42, bias: 1 }, {
    back: dets(louvres(0.3, 0.7, 0.12, 0.8, 2), seams(0.5)),
    left: dets(piping(0.3), seams(0.35, 0.7)),
    right: dets(piping(0.3), seams(0.3, 0.65)),
    top: seams(0.5),
  });
  /* the Guard's chevrons on its cheeks */
  for (const s of [-1, 1])
    if (t.sees([s * 2.3, 1.4, 0], [s, 0.2, 0]))
      t.lines([0, 0.55].map((d): V3[] => [[s * 2.42, 0.8, -1.2 + d], [s * 2.27, 1.45, -0.6 + d], [s * 2.12, 2.1, -1.2 + d]]), TRIM, 1.8, 1, 1.6);
  if (fine) {
    /* hatch and gunsight, stowage on the back, smoke launchers, and a small gun on the roof */
    t.tube([0.9, 2.7, -1], [0.9, 2.95, -1], 0.62, 0.55, 9, STEEL, { bias: 1.6 });
    t.box([-1.4, -0.7, 0.1, 0.8], 2.7, 3.25, GLASS, { dark: 0.2, lit: 0.46, bias: 1.6 }, { front: seams(0.5) });
    t.block([-2, 2, -4, -3.2], 0.8, [-1.9, 1.9, -4, -3], 1.8, STEEL, { bias: 1.4 }, { back: seams(0.2, 0.4, 0.6, 0.8), left: seams(0.5), right: seams(0.5) });
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) t.tube([s * 2.25, 1.5 + i * 0.32, 1.2 - i * 0.14], [s * 2.55, 1.7 + i * 0.32, 1.75 - i * 0.14], 0.12, 0.12, 6, STEEL, { bias: 1.6 });
    t.tube([0.9, 3.35, -0.9], [0.9, 3.45, 0.9], 0.07, 0.06, 5, STEEL, { lit: 0.5, bias: 2 });
    t.box([0.7, 1.1, -1.3, -0.7], 3.1, 3.5, COL, { bias: 1.8 });
    t.lines([[[-1.7, 2.7, -2.7], [-1.8, 6, -3.2]], [[1.7, 2.7, -2.7], [1.8, 5, -3]]], TRIM, 0.9);
  }
  /* the gun: a mantlet, a sleeve, a fume extractor halfway, and a vented muzzle brake. It kicks back as it fires */
  const kick = g.mf * 7,
    along = (d: number, k = kick): V3 => [0, 1.6 + Math.sin(g.up) * (d - k), 1 + Math.cos(g.up) * (d - k)];
  t.block([-0.95, 0.95, 1.6, 2.9], 0.7, [-0.75, 0.75, 1.3, 2.4], 2.4, STEEL, { lit: 0.42, bias: 1.4 }, { front: louvres(0.2, 0.8, 0.2, 0.8, 1) });
  t.tube(along(1, 0), along(4, 0), 0.6, 0.52, 9, COL, { bias: 1.6, lit: 0.44, det: fine ? seams(0.5) : undefined });
  t.tube(along(4), along(10), 0.36, 0.31, 8, COL, { bias: 1.7, lit: 0.5 });
  t.tube(along(6.2), along(7.6), 0.52, 0.52, 9, STEEL, { bias: 1.8, lit: 0.46 });
  t.tube(along(10), along(11.4), 0.56, 0.5, 8, TRIM, { bias: 1.9, lit: 0.46, det: fine ? seams(0.35, 0.65) : undefined });
  if (g.mf > 0) t.glow(along(12.6), 3.6, '#ffc65c', g.mf * 5, 3);
  else t.glow(along(11.5), 0.5, GUN, 0.5, 2);
  m.paint();
}
