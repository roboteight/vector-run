/* The key thief: the carrier that steals the firing key, and that you follow from world to world. Nothing like the fat violet carriers that bring dogfights (from
   Chris): long, narrow and hooked, a spine of plated rings behind a split beak, with bone ribs standing open round its hold, two swept wings, and a
   fan of four long engines. Drawn in the carrier's own frame (nose toward +z), with nothing here that needs the game's page. */
import type { V3 } from '../types';
import { dets, louvres, piping, seams, type Solid } from './solid';

export const THIEF = '#c3e04a';
const BONE = '#ead9b0',
  DARK = '#5d6b2c',
  FIRE = '#ff5a3c';
/** its hull, as rings: [z, half width, half height, middle height] */
const HULL: [number, number, number, number][] = [
  [-66, 5, 5, 7],
  [-54, 10, 9, 7],
  [-40, 12, 11, 5],
  [-24, 8, 8, 5],
  [-6, 9, 8, 6],
  [14, 10, 9, 6],
  [32, 12, 9, 5],
  [46, 10, 7, 4],
  [56, 6, 5, 3],
];
const mirror = [-1, 1],
  STEEL = '#9aa28a',
  LAMP = '#ffb13d';
/** its half width, half height and middle at z */
const skin = (z: number): [number, number, number] => {
  const k = Math.max(0, HULL.findIndex((_, i) => i < HULL.length - 1 && z <= HULL[i + 1][0])),
    [a, b] = [HULL[k], HULL[k + 1]],
    u = Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0])));
  return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * u];
};
const on = (z: number, a: number, out = 0): V3 => {
  const [w, h, y] = skin(z);
  return [Math.cos(a) * (w + out), y + Math.sin(a) * (h + out), z];
};
/** t: seconds; lit: how bright its lights are (0: wrecked) */
export function drawThief(m: Solid, t: number, lit = 1) {
  const N = 10,
    TAU = Math.PI * 2,
    at = ([z, w, h, y]: (typeof HULL)[number], i: number): V3 => {
      const a = (i / N) * TAU + Math.PI / N;
      return [Math.cos(a) * w, y + Math.sin(a) * h, z];
    };
  for (let k = 0; k < HULL.length - 1; k++) {
    const a = HULL[k],
      b = HULL[k + 1];
    for (let i = 0; i < N; i++)
      m.face([at(a, i), at(a, i + 1), at(b, i + 1), at(b, i)], [0, (a[3] + b[3]) / 2, (a[0] + b[0]) / 2], i % 2 ? DARK : '#7d8f38', { dark: 0.12, lit: 0.36, lw: 0.9, edge: THIEF, det: (i + k) % 3 ? seams(0.5) : louvres(0.2, 0.8, 0.25, 0.75, 4) });
  }
  /* its armour: scales over its back and sides, each lapping the next, open a little at the tail end */
  for (let i = 0, z = 53; z > -58; z -= 10, i++) {
    const M = 6,
      z0 = z - 12.5,
      P = (zz: number, j: number, o: number) => on(Math.max(-65, zz), -0.25 + ((Math.PI + 0.5) * j) / M, o);
    for (let j = 0; j < M; j++) {
      const top = j === 2 || j === 3;
      m.face([P(z0, j, 2.6), P(z0, j + 1, 2.6), P(z, j + 1, 0.6), P(z, j, 0.6)], [0, skin(z)[2], z - 6], top ? THIEF : (i + j) % 2 ? '#a9bf5a' : THIEF, { dark: 0.13, lit: 0.42, lw: 1.1, bias: 1.2, edge: THIEF, det: top ? seams(0.4) : j % 2 ? dets(louvres(0.25, 0.75, 0.15, 0.4, 3), piping(0.68, 0.12, 0.88)) : seams(0.33, 0.66) });
      m.face([P(z0, j, 0.4), P(z0, j + 1, 0.4), P(z0, j + 1, 2.6), P(z0, j, 2.6)], [0, skin(z)[2], z + 6], '#39421a', { dark: 0.2, lit: 0.3, lw: 0.9, bias: 1.2, edge: FIRE });
    }
  }
  /* the plates down its back, each lapping the next and swept toward its tail: thick, with a keel */
  for (let i = 0; i < 9; i++) {
    const z = 38 - i * 11,
      y = 15.5 - Math.abs(i - 4) * 0.4,
      h = 7 + 5 * Math.sin(i * 0.5 + 0.5);
    for (const s of mirror) {
      m.face([[0, y, z + 6], [s * 3, y - 2, z - 3], [0, y + h, z - 12]], [-s * 3, y, z], BONE, { dark: 0.2, lit: 0.5, lw: 1, bias: 2 });
      m.face([[s * 3, y - 2, z - 3], [0, y + h, z - 12], [0, y, z - 5]], [0, y, z + 9], STEEL, { dark: 0.16, lit: 0.4, lw: 0.9, bias: 2 });
    }
  }
  /* its split beak: two hooked jaws, open, with a light between them, and a brow of armour with slits for eyes */
  m.block([-6, 6, 44, 57], 7, [-3, 3, 44, 63], 11.5, THIEF, { dark: 0.15, lit: 0.45, bias: 1.5 }, { top: seams(0.33, 0.66) });
  if (lit > 0.05) for (const s of mirror) m.lines([[[s * 1.2, 9, 60.6], [s * 4.8, 8.6, 57.5]], [[s * 5.4, 8.8, 55], [s * 5.6, 8.8, 49]]], LAMP, 2.6, lit, 4);
  for (const s of mirror) {
    const J: [V3, number][] = [[[s * 6, 3, 50], 5], [[s * 13, 1, 66], 4.4], [[s * 12, -2, 82], 3], [[s * 5, -6, 95], 0.4]];
    for (let i = 0; i < 3; i++) m.tube(J[i][0], J[i + 1][0], J[i][1], J[i + 1][1], 8, i === 2 ? BONE : i ? THIEF : '#a9bf5a', { dark: 0.16, lit: 0.45, lw: 1.1, det: i < 2 ? seams(0.5) : undefined });
    /* (a collar at each joint, and teeth along the inside) */
    for (const i of [1, 2]) m.tube(J[i][0], J[i][0].map((v, q) => v + (J[i + 1][0][q] - v) * 0.12) as V3, J[i][1] * 1.2, J[i][1] * 1.15, 8, STEEL, { dark: 0.18, lit: 0.5, bias: 0.6 });
    for (let i = 0; i < 4; i++) m.tube([s * (10 - i * 0.5), -0.5 - i * 0.8, 66 + i * 5.5], [s * (5.5 - i * 0.6), -3 - i, 69 + i * 5.5], 1.1, 0.15, 4, BONE, { dark: 0.22, lit: 0.55, lw: 0.8 });
    /* swept wings: each a blade with a real thickness, ribbed and panelled, with a hooked tip and a gun-like spike at the bend */
    const W: V3[] = [[s * 9, 7, 22], [s * 48, 15, -20], [s * 62, 11, -52], [s * 40, 11, -36], [s * 10, 6, -26]],
      mid = (a: V3, b: V3, u: number) => a.map((v, i) => v + (b[i] - v) * u) as V3,
      low = (p: V3, d = 2.6): V3 => [p[0], p[1] - d, p[2]];
    for (let i = 0; i < 4; i++) {
      const [u0, u1] = [i / 4, (i + 1) / 4],
        q = [mid(W[0], W[1], u0), mid(W[0], W[1], u1), mid(W[4], W[3], u1), mid(W[4], W[3], u0)],
        o = { dark: 0.15, lit: 0.42, lw: 1.1, edge: THIEF, det: i % 2 ? dets(seams(0.5), louvres(0.15, 0.85, 0.55, 0.85, 3)) : dets(seams(0.33, 0.66), piping(0.4, 0.05, 0.95)) };
      m.face(q, [s * 25, -40, -10], i % 2 ? THIEF : '#a9bf5a', o);
      m.face(q.map((p) => low(p)), [s * 25, 60, -10], DARK, o);
      m.face([q[0], q[1], low(q[1]), low(q[0])], [s * 20, 5, -60], BONE, { dark: 0.2, lit: 0.5, lw: 1 });
      m.face([q[3], q[2], low(q[2]), low(q[3])], [s * 20, 5, 40], '#39421a', { dark: 0.2, lit: 0.3, lw: 1, edge: FIRE });
    }
    m.face([W[1], W[2], W[3]], [s * 45, -40, -30], THIEF, { dark: 0.15, lit: 0.42, lw: 1.1 });
    m.face([low(W[1]), low(W[2], 0.6), low(W[3])], [s * 45, 60, -30], DARK, { dark: 0.15, lit: 0.3, lw: 1, edge: THIEF });
    m.tube(W[1], [s * 58, 6, 4], 2.4, 0.4, 6, BONE, { dark: 0.2, lit: 0.5 });
    m.tube([s * 47, 14, -26], [s * 49, 14.6, -14], 3, 2.6, 7, STEEL, { dark: 0.18, lit: 0.48, bias: 1 });
    /* the ribs round its open hold: that's where the key hangs */
    for (let i = 0; i < 6; i++) {
      const z = 27 - i * 10,
        r = 15 + 3 * Math.sin((i / 5) * Math.PI),
        P = (k: number): V3 => [s * Math.sin(k) * r, 2 - r * 0.75 + Math.cos(k) * r * 1.05, z - k * 2];
      for (let k = 0; k < 3; k++) m.tube(P(0.95 + k * 0.55), P(0.95 + (k + 1) * 0.55), 1.7 - k * 0.45, 1.25 - k * 0.45, 6, BONE, { dark: 0.2, lit: 0.55, lw: 0.9 });
      m.tube(P(0.9), P(1.08), 2.5, 2.2, 6, STEEL, { dark: 0.18, lit: 0.5, bias: 0.5 });
    }
    /* its engines: a fan of four, long and flared, each with a collar and a hot throat */
    for (const [x, y] of [[9, 14], [17, 2]]) {
      m.tube([s * x * 0.6, y * 0.5 + 4, -44], [s * x * 0.93, y * 0.92 + 0.6, -72], 4, 4.6, 9, '#7d8f38', { dark: 0.18, lit: 0.44, lw: 1, edge: THIEF, det: dets(seams(0.5), louvres(0.2, 0.8, 0.55, 0.85, 4)) });
      m.tube([s * x * 0.8, y * 0.78 + 1.6, -60], [s * x * 0.83, y * 0.82 + 1.3, -63], 5.4, 5.4, 9, STEEL, { dark: 0.18, lit: 0.5, bias: 0.6 });
      m.tube([s * x * 0.93, y * 0.92 + 0.6, -72], [s * x, y, -80], 4.4, 6.2, 9, STEEL, { dark: 0.18, lit: 0.5 });
      m.tube([s * x, y, -80], [s * x, y, -80.4], 4.8, 4.8, 9, lit > 0.05 ? FIRE : '#1a1410', { dark: lit > 0.05 ? 0.8 : 0.5, lit: 0, bias: 0.6 });
      if (lit > 0.05) m.glow([s * x, y, -83], 13, FIRE, 0.75 * lit, 2);
    }
    if (lit > 0.05) {
      m.glow([s * 62, 11, -52], 4, FIRE, 0.7 * lit, 1);
      for (let z = -36; z < 40; z += 5) m.lines([[on(z, s > 0 ? -0.36 : Math.PI + 0.36, 0.7), on(z + 2, s > 0 ? -0.36 : Math.PI + 0.36, 0.7)]], LAMP, 1.8, 0.85 * lit, 2);
    }
  }
  if (lit > 0.05) m.glow([0, 0, 66], 13, FIRE, (0.55 + 0.25 * Math.sin(t * 3)) * lit, 2);
}
