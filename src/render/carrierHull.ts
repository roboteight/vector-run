/* The enemy carrier's body: a living hull grown inside heavy armour. Overlapping plates lap down its back like a shell, each lifted at its
   trailing edge with light showing underneath; below them the dark skin is ribbed and veined. A horned prow with an eye between its jaws, a
   bridge and blades along its spine, two engine nacelles slung under its tail beside its main drives, and six launch bays built into its flanks.
   Drawn in the carrier's own frame (nose toward +z), from the shape the fight uses (game/carrierShape.ts). */
import { CV_RINGS, CV_TUBES, cvAt } from '../game/carrierShape';
import { S, shade } from '../settings';
import type { Carrier, CarrierGun, V3 } from '../types';
import { dets, louvres, piping, seams, type Look, type Solid } from './solid';

const HULL = '#b04dff',
  SKIN = '#6f3fb0',
  PLATE = '#a58fd0',
  STEEL = '#8d86a8',
  BONE = '#e2d3f2',
  VEIN = '#ff5ac8',
  LAMP = '#ffb13d',
  GUN = '#ffd21a',
  STRUCK = '#ff7a1a',
  FIRE = '#ff8ae0',
  TAU = Math.PI * 2;
/** a point on its skin: how far along, which way round (0: its right side, a quarter turn: its back), and how far out from it */
const on = (z: number, a: number, out = 0): V3 => {
  const [w, h, y] = cvAt(z);
  return [Math.cos(a) * (w + out), y + Math.sin(a) * (h + out), z];
};
const mid = (z: number): V3 => [0, cvAt(z)[2], z];
const sides = [-1, 1];

/** k: how brightly it's painted; lit: how bright its lights are (0: wrecked) */
export function drawHull(m: Solid, cv: Carrier, t: number, lit: number, k: number) {
  const c = (h: string) => (k < 1 ? shade(h, k) : h),
    beat = 0.6 + 0.4 * Math.sin(t * 2.2);
  /* its skin */
  const N = 12;
  for (let r = 0; r < CV_RINGS.length - 1; r++) {
    const a = CV_RINGS[r],
      b = CV_RINGS[r + 1],
      p = ([z, w, h, y]: typeof a, i: number): V3 => [Math.cos((i / N) * TAU) * w, y + Math.sin((i / N) * TAU) * h, z];
    for (let i = 0; i < N; i++)
      m.face([p(a, i), p(a, i + 1), p(b, i + 1), p(b, i)], mid((a[0] + b[0]) / 2), c(i % 2 ? SKIN : '#5a3492'), {
        dark: 0.1, lit: 0.36, edge: c(HULL), lw: 0.9, ...(i > 5 ? { det: (i + r) % 3 ? seams(0.33, 0.66) : dets(louvres(0.2, 0.8, 0.25, 0.75, 4)) } : {}),
      });
  }
  /* the shell down its back: each plate lifted at its tail end, over the one behind */
  const A0 = -0.12,
    A1 = Math.PI + 0.12,
    M = 7;
  for (let i = 0, z = 55; z > -56; i++, z -= 11.5) {
    const z1 = Math.min(z, 59),
      z0 = z - 13.5,
      P = (zz: number, j: number, o: number) => on(Math.max(-62, zz), A0 + ((A1 - A0) * j) / M, o);
    for (let j = 0; j < M; j++) {
      const top = j === 3,
        col = c(top ? BONE : (i + j) % 2 ? PLATE : HULL);
      m.face([P(z0, j, 3.4), P(z0, j + 1, 3.4), P(z1, j + 1, 0.7), P(z1, j, 0.7)], mid((z0 + z1) / 2), col, {
        dark: 0.12, lit: 0.42, lw: 1.1, bias: 1.5, edge: c(top ? BONE : HULL),
        det: top ? seams(0.3, 0.7) : j % 3 === 1 ? dets(louvres(0.22, 0.78, 0.16, 0.44, 3), piping(0.72, 0.1, 0.9)) : seams(0.5),
      });
      /* (its thickness, seen from behind) */
      m.face([P(z0, j, 0.4), P(z0, j + 1, 0.4), P(z0, j + 1, 3.4), P(z0, j, 3.4)], mid(z0 + 12), c('#3d2466'), { dark: 0.2, lit: 0.3, lw: 0.9, bias: 1.5, edge: c(VEIN) });
    }
    if (lit > 0.05 && i % 2) for (const a of [0.15, Math.PI - 0.15]) m.glow(on(Math.max(-62, z0), a, 2), 5, VEIN, 0.4 * beat * lit, 2);
  }
  /* ribs round its belly, and veins running between them */
  for (let z = -48; z <= 48; z += 12) {
    const Q = (j: number): V3 => on(z, Math.PI + 0.25 + ((Math.PI - 0.5) * j) / 6, 0.6);
    for (let j = 0; j < 6; j++) m.tube(Q(j), Q(j + 1), 1.15, 1.15, 5, c(STEEL), { dark: 0.16, lit: 0.5, lw: 0.8, bias: 1 });
  }
  for (let q = 0; q < 6; q++)
    m.lines([Array.from({ length: 22 }, (_, i): V3 => { const z = -54 + i * 5; return on(z, Math.PI + 0.35 + q * 0.49 + Math.sin(z * 0.09 + q) * 0.14, 0.9); })], c(VEIN), 1.5, (S.calm ? 0.7 : 0.45 + 0.4 * beat) * lit, 2);
  /* portholes along its flanks, under the shell */
  if (lit > 0.05) for (const s of sides) for (let z = -44; z < 46; z += 4) if (Math.abs(((z + 14) % 18) - 0) > 3) {
    const a = s > 0 ? -0.24 : Math.PI + 0.24;
    m.lines([[on(z, a, 0.8), on(z + 1.7, a, 0.8)]], LAMP, 2, 0.9 * lit, 2.5);
  }
  /* blades down its spine, swept back, and the bridge standing among them */
  for (const [z, h] of [[-52, 9], [-43, 12], [-20, 10], [0, 9], [23, 12], [32, 10], [41, 8], [49, 6]]) {
    const [, hh, yc] = cvAt(z),
      y = yc + hh + 1;
    for (const s of sides) {
      m.face([[s * 1.5, y, z - 4], [0, y, z + 5], [0, y + h, z - 9]], [-s * 4, y, z], c(BONE), { dark: 0.18, lit: 0.5, lw: 1, bias: 2 });
      m.face([[s * 1.5, y, z - 4], [0, y + h, z - 9], [0, y, z - 6]], [0, y, z + 8], c(PLATE), { dark: 0.16, lit: 0.4, lw: 1, bias: 2 });
    }
  }
  {
    const y = cvAt(-10)[2] + cvAt(-10)[1] + 1,
      o: Look = { dark: 0.15, lit: 0.46, lw: 1, bias: 2.5, edge: c(HULL) };
    m.block([-7, 7, -17, -3], y - 1, [-5, 5, -16, -6], y + 5, c(PLATE), o, { left: louvres(0.15, 0.85, 0.2, 0.8, 4), right: louvres(0.15, 0.85, 0.2, 0.8, 4), back: seams(0.3, 0.7) });
    m.block([-6.4, 6.4, -15, -6.5], y + 5, [-5, 5, -14, -8.5], y + 8.5, c(HULL), o);
    if (lit > 0.05) {
      m.lines([[[-5.6, y + 6.7, -7.4], [5.6, y + 6.7, -7.4]], ...sides.map((s): V3[] => [[s * 5.9, y + 6.7, -8], [s * 5.9, y + 6.7, -14.2]])], LAMP, 2.6, lit, 4);
      m.glow([0, y + 6.7, -7], 6, LAMP, 0.4 * lit, 4);
    }
    m.tube([3, y + 8.5, -12], [3, y + 18, -13], 0.5, 0.15, 5, c(STEEL), o);
    m.tube([-3, y + 8.5, -12], [-3, y + 14, -13], 0.5, 0.2, 5, c(STEEL), o);
    m.lines([[[0.6, y + 14, -12.6], [5.4, y + 14, -12.6]], [[1.4, y + 16, -12.8], [4.6, y + 16, -12.8]]], c(STEEL), 1, 0.8, 3);
  }
  /* its prow: a horned jaw either side of an eye, and a brow over it */
  for (const s of sides) {
    const J: [V3, number][] = [[[s * 11, 0, 48], 5.4], [[s * 15, -1, 62], 4.6], [[s * 13, -4, 74], 3], [[s * 6, -7, 84], 0.4]];
    for (let i = 0; i < 3; i++) m.tube(J[i][0], J[i + 1][0], J[i][1], J[i + 1][1], 7, c(i === 2 ? BONE : i ? HULL : PLATE), { dark: 0.15, lit: 0.46, lw: 1.1, bias: 1 });
    m.tube([s * 7, 10, 47], [s * 11, 17, 62], 2.6, 0.3, 5, c(BONE), { dark: 0.2, lit: 0.5, bias: 1 });
  }
  m.block([-9, 9, 48, 61], 6, [-5, 5, 48, 66], 11, c(PLATE), { dark: 0.15, lit: 0.45, bias: 1, edge: c(HULL) }, { top: seams(0.33, 0.66) });
  m.tube([0, 2.5, 58], [0, 2.5, 64], 4.6, 3.6, 10, '#2a0a34', { dark: 0.5, lit: 0.2, edge: c(VEIN), bias: 1 });
  if (lit > 0.05) m.glow([0, 2.5, 66], 12, VEIN, (0.55 + 0.25 * Math.sin(t * 3)) * lit, 3);
  /* its drives: three main bells, and a nacelle slung under each side */
  const bell = (p: V3, z0: number, r: number, glow: number) => {
    m.tube([p[0] * 0.8, p[1], z0 + 16], [p[0], p[1], z0 + 5], r * 0.95, r * 0.8, 9, c(PLATE), { dark: 0.14, lit: 0.44, det: seams(0.5), edge: c(HULL) });
    m.tube([p[0], p[1], z0 + 5], [p[0], p[1], z0], r * 0.8, r * 1.2, 9, c(STEEL), { dark: 0.18, lit: 0.5 });
    m.tube([p[0], p[1], z0 + 0.1], [p[0], p[1], z0 - 0.4], r * 0.9, r * 0.9, 9, lit > 0.05 ? FIRE : '#1a1020', { dark: lit > 0.05 ? 0.75 : 0.5, lit: 0, bias: 0.6 });
    if (lit > 0.05) m.glow([p[0], p[1], z0 - 3], glow, FIRE, 0.7 * lit, 3);
  };
  bell([0, 9, 0], -74, 5, 14);
  for (const s of sides) {
    bell([s * 11, -1, 0], -74, 5.2, 14);
    const x = s * 25,
      y = -19;
    m.face([[s * 14, -11, -28], [s * 14, -11, -46], [x, y + 3, -50], [x, y + 3, -34]], [0, -40, -40], c(HULL), { dark: 0.14, lit: 0.4, two: true, det: seams(0.33, 0.66) });
    m.tube([x, y, -26], [x, y, -20], 6, 2.4, 9, c(BONE), { dark: 0.16, lit: 0.5 });
    m.tube([x, y, -26], [x, y, -58], 6, 6.6, 9, c(HULL), { dark: 0.14, lit: 0.42, det: dets(louvres(0.2, 0.8, 0.5, 0.9, 5), seams(0.5)) });
    for (const z of [-32, -52]) m.tube([x, y, z], [x, y, z - 2.4], 7.4, 7.4, 9, c(STEEL), { dark: 0.16, lit: 0.48, bias: 0.8 });
    bell([x, y, 0], -68, 5.6, 13);
  }
  /* its launch bays: a housing on its flank, a collared tube, and a lit lip round the dark inside */
  CV_TUBES.forEach((tb, i) => {
    const s = Math.sign(tb.root[0]),
      go = cv.tf[i] > 0,
      p = (u: number): V3 => tb.root.map((x, j) => x + (tb.mouth[j] - x) * u) as V3,
      [r0, r1] = [p(0), p(1)],
      o: Look = { dark: 0.14, lit: 0.44, lw: 1, bias: 1 };
    m.tube(p(-0.05), p(0.42), tb.r * 1.45, tb.r * 1.2, 8, c(PLATE), { ...o, det: louvres(0.25, 0.75, 0.3, 0.8, 3), edge: c(HULL) });
    m.tube(p(0.4), p(0.94), tb.r * 0.95, tb.r, 10, c(HULL), { ...o, det: seams(0.5) });
    for (const u of [0.55, 0.75]) m.tube(p(u), p(u + 0.07), tb.r * 1.14, tb.r * 1.14, 10, c(STEEL), o);
    m.tube(p(0.92), p(1.08), tb.r * 1.05, tb.r * 1.34, 10, c(BONE), { ...o, edge: c(VEIN) });
    m.tube(p(1.08), p(1.085), tb.r * 1.12, tb.r * 1.12, 10, go ? '#ffd0f0' : '#1c0626', { dark: go ? 0.9 : 0.55, lit: 0, lw: 1.4, edge: c(VEIN), bias: 2 });
    /* (a brace back to the hull over the top of it) */
    m.tube([r0[0] - s * 2, r0[1] + 11, r0[2]], [r1[0] - s * 3, r1[1] + 7, r1[2]], 1.1, 0.9, 5, c(STEEL), o);
    if (go) m.glow(r1, 16, '#ffd0f0', cv.tf[i] / 0.6, 4);
    else if (lit > 0.05) m.glow(r1, 7, VEIN, 0.28 * lit, 3);
  });
}
/** one of its guns: a gatling turret in a collar on its hull, or the heat-seeker turret underneath */
export function drawGun(m: Solid, g: CarrierGun) {
  const col = g.hit > 0 ? STRUCK : GUN,
    p = g.l,
    o: Look = { dark: 0.16, lit: 0.5, lw: 1, bias: 5 };
  if (g.kind === 'hull') return;
  if (g.kind !== 'gat') {
    m.tube([p[0], p[1] + 2, p[2]], [p[0], p[1] - 1, p[2]], 6.6, 6.2, 10, STEEL, o);
    m.tube([p[0], p[1] - 1, p[2]], [p[0], p[1] - 5, p[2]], 5, 4.4, 10, col, { ...o, det: seams(0.5) });
    for (let k = 0; k < 6; k++) {
      const q = (k / 6) * TAU,
        x = p[0] + Math.cos(q) * 2.8,
        z = p[2] + Math.sin(q) * 2.8;
      m.tube([x, p[1] - 4.8, z], [x + Math.cos(q) * 0.8, p[1] - 8.4, z + Math.sin(q) * 0.8], 1.05, 1.05, 6, col, o);
    }
    if (g.mf) m.glow([p[0], p[1] - 8.4, p[2]], 12, '#ff7a1a', g.mf / 0.3, 8);
    return;
  }
  const side = Math.sign(p[0]),
    n: V3 = side ? [side, 0, 0] : [0, 1, 0],
    out = (d: number): V3 => [p[0] + n[0] * d, p[1] + n[1] * d, p[2]],
    dx0 = Math.sin(g.yw),
    dz = Math.cos(g.yw),
    dx = !side || dx0 * side > -0.2 ? dx0 : side * 0.2,
    h = out(3.6);
  m.tube(out(-1.5), out(1), 4.4, 4, 9, STEEL, o);
  m.tube(out(1), out(3.8), 3.3, 2.7, 8, col, { ...o, det: seams(0.5) });
  /* (its armoured breech, then a pair of barrels with a collar at each muzzle) */
  const at = (f: number, s: number, u = 0): V3 => [h[0] + dx * f - dz * s, h[1] + u - f * 0.12, h[2] + dz * f + dx * s];
  m.tube(at(-2.6, 0), at(2.6, 0), 2, 1.7, 6, col, o);
  for (const s of sides) {
    m.tube(at(1.5, s * 1.05), at(9, s * 1.05), 0.62, 0.55, 6, col, o);
    m.tube(at(8, s * 1.05), at(9.6, s * 1.05), 0.95, 0.95, 6, col, o);
  }
  if (g.mf) m.glow(at(10.5, 0), 8, '#ffe14d', g.mf / 0.15, 8);
}
