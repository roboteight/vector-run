/* The mothership, from Chris's model: a colony ship turned dreadnought. A split bow with a trench down the middle that you fly in
   through, its blast doors, six great pods amidships, two rings turning opposite ways, and a ribbed reactor hull with five engines.
   Drawn in the model's own units (bow toward +z); MS of the game's metres to each, which makes it about 1.7 km long and its doorway
   190 m across. Everything small on it (windows, docked carriers, gun turrets) is there to show how big that is. */
import type { V3 } from '../types';
import { dets, louvres, piping, seams, type Look, type Solid } from './solid';

export const MS = 36;
export const SHIP_COL = '#ff3358';
const HULL = SHIP_COL,
  /* (the enemy's carriers are violet: these are the same people's work. Cyan is the player's alone) */
  RIB = '#a95cff',
  STEEL = '#a9a2c4',
  LIT = '#ffb13d',
  CORE = '#ffd23d';
const TAU = Math.PI * 2,
  mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** a great hoop round the ship's length: n flat-sided pieces, R out and r thick, w long, turned by a */
export function hoop(m: Solid, c: V3, R: number, r: number, w: number, n: number, a: number, col: string, o: Look = {}, sx = 1, sy = 1) {
  const P = (i: number, q: number, z: number): V3 => [c[0] + Math.cos(a + (i / n) * TAU) * q * sx, c[1] + Math.sin(a + (i / n) * TAU) * q * sy, c[2] + z];
  for (let i = 0; i < n; i++) {
    const cen = P(i + 0.5, R, 0),
      f = (A: [number, number], B: [number, number], d?: Look['det']) => m.face([P(i, A[0], A[1]), P(i + 1, A[0], A[1]), P(i + 1, B[0], B[1]), P(i, B[0], B[1])], cen, col, { ...o, det: d });
    f([R + r, -w], [R + r, w], o.det);
    f([R - r, -w], [R - r, w]);
    f([R - r, w], [R + r, w], o.det);
    f([R - r, -w], [R + r, -w], o.det);
  }
}
/** a hull turned on a lathe: rings of [z, half width, half height] */
export function lathe(m: Solid, c: V3, R: [number, number, number][], n: number, col: string, o: (i: number, j: number) => Look) {
  const P = (i: number, j: number): V3 => [c[0] + Math.cos((j / n) * TAU) * R[i][1], c[1] + Math.sin((j / n) * TAU) * R[i][2], c[2] + R[i][0]];
  for (let i = 0; i < R.length - 1; i++)
    for (let j = 0; j < n; j++) m.face([P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j)], [c[0], c[1], c[2] + (R[i][0] + R[i + 1][0]) / 2], col, o(i, j));
}
/** the metal of the joints and clamps in what's being drawn (the hive's sand and ice machines have their own) */
export const joint = { col: STEEL };
/** a ribbed pipe through some points */
export function pipe(m: Solid, pts: V3[], r: number, col: string) {
  for (let i = 0; i < pts.length - 1; i++) {
    m.tube(pts[i], pts[i + 1], r, r, 6, col, { lit: 0.42 });
    m.tube(pts[i + 1], pts[i + 1].map((x, k) => x + (pts[i][k] - x) * 0.12) as V3, r * 1.45, r * 1.45, 6, joint.col, { lit: 0.5 });
  }
}
/** a row of lit windows from p to q */
export function windows(m: Solid, p: V3, q: V3, n: number, lw = 1) {
  const at = (k: number) => p.map((x, i) => mix(x, q[i], k)) as V3;
  m.lines(Array.from({ length: n }, (_, i) => [at((i + 0.2) / n), at((i + 0.6) / n)]).filter((_, i) => (i * 7) % 5 !== 1), LIT, lw, 0.95, 0.05);
}
/** a carrier in its docking clamps: the same ship that fights you in the dogfights, to the same scale */
function docked(m: Solid, c: V3) {
  lathe(m, c, [[-1.8, 0.12, 0.1], [-1.3, 0.6, 0.44], [-0.6, 0.66, 0.5], [0.1, 0.8, 0.62], [0.9, 0.66, 0.5], [1.7, 0.12, 0.12]], 8, RIB, () => ({ lit: 0.46 }));
  for (const z of [-0.7, 0.6]) m.box([c[0] - 0.12, c[0] + 0.12, c[2] + z - 0.12, c[2] + z + 0.12], c[1] + 0.4, c[1] + 1.4, STEEL, { lit: 0.4 });
}
/** a gun turret, twin barrels along +z, on a surface facing up (or down) */
function gun(m: Solid, c: V3, s: 1 | -1, k = 1) {
  m.tube(c, [c[0], c[1] + s * 0.24 * k, c[2]], 0.36 * k, 0.26 * k, 8, STEEL, { lit: 0.5 });
  for (const x of [-0.1, 0.1]) m.tube([c[0] + x * k, c[1] + s * 0.17 * k, c[2] + 0.1], [c[0] + x * k, c[1] + s * 0.24 * k, c[2] + 0.85 * k], 0.045 * k, 0.04 * k, 5, HULL, { lit: 0.6 });
}

/** the bow: two flanks with the trench between them */
function bow(m: Solid, fine: number, door: number, t: number) {
  const N = 5,
    at = (i: number) => {
      const k = i / N,
        z = mix(6.2, 21, k);
      return { z, i: mix(2.6, 2.4, k), o: mix(7.4, 4.4, k), y: mix(2.3, 1.8, k), b: mix(-1.8, -1.3, k) };
    };
  for (const s of [-1, 1]) {
    for (let i = 0; i < N; i++) {
      const a = at(i),
        b = at(i + 1),
        cen: V3 = [s * (a.i + a.o) * 0.5, 0.2, (a.z + b.z) / 2],
        f = (pts: V3[], det?: Look['det'], o: Look = {}) => m.face(pts, cen, HULL, { lit: 0.4, det, ...o });
      /* deck, shoulder, side, underside and the trench wall */
      f([[s * a.i, a.y, a.z], [s * (a.o - 1), a.y, a.z], [s * (b.o - 0.8), b.y, b.z], [s * b.i, b.y, b.z]], fine ? dets(seams(0.2, 0.8), louvres(0.3, 0.7, 0.2, 0.8, 3)) : undefined);
      f([[s * (a.o - 1), a.y, a.z], [s * a.o, a.y - 0.9, a.z], [s * b.o, b.y - 0.8, b.z], [s * (b.o - 0.8), b.y, b.z]]);
      f([[s * a.o, a.y - 0.9, a.z], [s * (a.o - 0.4), a.b, a.z], [s * (b.o - 0.4), b.b, b.z], [s * b.o, b.y - 0.8, b.z]], fine ? dets(piping(0.25), i % 2 ? louvres(0.15, 0.6, 0.4, 0.85, 5) : seams(0.33, 0.66)) : undefined);
      f([[s * a.i, a.b, a.z], [s * (a.o - 0.4), a.b, a.z], [s * (b.o - 0.4), b.b, b.z], [s * b.i, b.b, b.z]], fine ? seams(0.4) : undefined);
      f([[s * a.i, a.y, a.z], [s * a.i, a.b, a.z], [s * b.i, b.b, b.z], [s * b.i, b.y, b.z]], fine ? dets(louvres(0.1, 0.45, 0.55, 0.85, 4), piping(0.3)) : undefined, { edge: RIB });
      /* gantries over the trench: from outside, ribs; from inside, a tunnel */
      if (s > 0) m.box([-a.i, a.i, a.z - 0.22, a.z + 0.22], a.y - 0.45, a.y + 0.1, RIB, { lit: 0.44 });
      if (fine) {
        windows(m, [s * (a.o - 0.02), a.y - 1.25, a.z + 0.2], [s * (b.o - 0.02), b.y - 1.15, b.z - 0.2], 14);
        windows(m, [s * (a.o - 0.16), a.y - 1.9, a.z + 0.2], [s * (b.o - 0.16), b.y - 1.75, b.z - 0.2], 18);
        gun(m, [s * mix(a.i, a.o, 0.38), a.y, a.z + 1.4], 1);
        /* the trench's own guns, on its walls */
        /* (square armoured mounts, bolted to a plate: round grey ones looked like rocks, from Chris) */
        m.box([Math.min(s * a.i, s * (a.i - 0.1)), Math.max(s * a.i, s * (a.i - 0.1)), a.z + 0.9, a.z + 2.1], 0, 1, HULL, { lit: 0.4 });
        m.box([Math.min(s * a.i, s * (a.i - 0.34)), Math.max(s * a.i, s * (a.i - 0.34)), a.z + 1.2, a.z + 1.8], 0.25, 0.75, HULL, { lit: 0.5 });
        m.tube([s * (a.i - 0.25), 0.5, a.z + 1.6], [s * (a.i - 0.5), 0.45, a.z + 2.5], 0.07, 0.06, 5, HULL, { lit: 0.6 });
      }
      /* lights running in along the trench */
      for (const k of [0.25, 0.75]) m.glow([s * (a.i - 0.35), a.b + 0.2, a.z + 2.96 * k], 0.7, LIT, 0.25 + 0.6 * Math.max(0, Math.sin(t * 2.2 + (i + k) * 1.3)));
    }
    /* the blunt end of each flank */
    const e = at(N);
    m.face([[s * e.i, e.y, 21], [s * (e.o - 0.8), e.y, 21], [s * e.o, e.y - 0.8, 21], [s * (e.o - 0.4), e.b, 21], [s * e.i, e.b, 21]], [s * 3.4, 0, 18], HULL, { lit: 0.4 });
    /* the doorway: a pillar each side, a door that slides back into the flank */
    m.box([s * 4.1 - 0.75, s * 4.1 + 0.75, 19.4, 22], -2.5, 3.1, HULL, { lit: 0.46 }, fine ? { front: dets(louvres(0.2, 0.8, 0.08, 0.38, 5), louvres(0.2, 0.8, 0.55, 0.85, 5)), left: seams(0.3, 0.7), right: seams(0.3, 0.7) } : {});
    const x = s * (1.32 + door * 2.45);
    m.block([x - 1.32, x + 1.32, 20.5, 21.1], -1.65, [x - 1.32, x + 1.32, 20.5, 21.1], 2.15, RIB, { lit: 0.4 }, fine ? { front: dets(louvres(0.12, 0.88, 0.1, 0.4, 3), louvres(0.12, 0.88, 0.6, 0.9, 3), seams(0.5)) } : {});
    m.glow([s * 4.1, 2.4, 22.1], 1.1, '#ff3b3b', 0.5 + 0.5 * Math.sin(t * 3));
  }
  /* over and under the doorway */
  m.block([-4.9, 4.9, 19.3, 21.9], 2.1, [-4.1, 4.1, 19.7, 21.4], 3.4, HULL, { lit: 0.46 }, fine ? { front: dets(seams(0.2, 0.4, 0.6, 0.8), piping(0.4)), top: louvres(0.15, 0.85, 0.2, 0.8, 3) } : {});
  m.box([-3.4, 3.4, 5.6, 22], -2.5, -1.7, HULL, { lit: 0.36 }, fine ? { front: seams(0.25, 0.5, 0.75), top: seams(0.12, 0.88) } : {});
  if (fine) {
    windows(m, [-3.6, 2.75, 21.72], [3.6, 2.75, 21.72], 26);
    for (const x of [-3, -1.6, 1.6, 3]) m.lines([[[x, 3.4, 20.4], [x, 4.6 + Math.abs(x) * 0.15, 20.2]]], STEEL, 1);
  }
}
/** the middle: six pods round the keel, hangars, docked carriers and the command tower */
function midships(m: Solid, fine: number, t: number) {
  m.box([-1.3, 1.3, -17, 6], -2.3, -0.9, STEEL, { lit: 0.36 }, fine ? { left: seams(0.2, 0.4, 0.6, 0.8), right: seams(0.2, 0.4, 0.6, 0.8) } : {});
  for (const s of [-1, 1]) {
    for (const [x, y, r] of [[3.2, 2.1, 1.55], [2.9, -2.4, 1.45]] as const) {
      const Z = [-5.9, -4.2, -1.4, 1.4, 4.2, 6.3];
      for (let i = 0; i < 5; i++) {
        m.tube([s * x, y, Z[i]], [s * x, y, Z[i + 1]], r, r, 12, HULL, { lit: 0.44, det: fine ? (i % 2 ? seams(0.5) : louvres(0.2, 0.8, 0.25, 0.75, 3)) : undefined });
        if (i) hoop(m, [s * x, y, Z[i]], r * 1.08, 0.2, 0.22, 12, 0, RIB, { lit: 0.5 });
        if (fine) windows(m, [s * (x + r * 0.98), y + 0.3, Z[i] + 0.3], [s * (x + r * 0.98), y + 0.3, Z[i + 1] - 0.3], 11);
      }
    }
    /* the flank pods: hangars, a row of lit bays along each */
    m.box([s * 4.4 - 1.35, s * 4.4 + 1.35, -5.9, 6.1], -1.4, 0.95, HULL, { lit: 0.42 }, fine ? { left: seams(0.25, 0.5, 0.75), right: seams(0.25, 0.5, 0.75), top: seams(0.33, 0.66) } : {});
    for (const z of [-4.2, -1.4, 1.4, 4.2]) {
      m.box([s * 4.4 - 1.5, s * 4.4 + 1.5, z - 0.2, z + 0.2], -1.6, 1.12, RIB, { lit: 0.46 });
      const x = s * 5.8;
      m.face([[x, -0.85, z + 0.6], [x, -0.85, z + 2.1], [x, 0.4, z + 2.1], [x, 0.4, z + 0.6]], [0, 0, z], LIT, { dark: 0.32, lit: 0.1, det: fine ? louvres(0.08, 0.92, 0.12, 0.88, 2) : undefined });
      m.glow([x + s * 0.2, -0.2, z + 1.35], 1.5, LIT, 0.32 + 0.14 * Math.sin(t * 1.4 + z));
    }
    for (const z of [-3.2, 1.6]) docked(m, [s * 3.1, -5.3, z]);
    /* heavy pipes back to the rings */
    pipe(m, [[s * 4.6, 3.2, 5.8], [s * 5, 3.9, 1.6], [s * 5, 4.1, -3], [s * 4.4, 3.5, -8], [s * 3.4, 2.2, -13]], 0.24, HULL);
    pipe(m, [[s * 4.1, -3, 5.4], [s * 4.7, -3.6, 0.6], [s * 4.5, -3.6, -4.4], [s * 3.6, -2.7, -11.5]], 0.2, RIB);
    if (fine) for (const z of [-4.8, 0, 4.8]) gun(m, [s * 3.2, 3.66, z], 1, 1.25);
  }
  /* the command tower, stepped, with its bridge looking forward */
  m.block([-1.6, 1.6, -4.4, 3.2], 1.4, [-1.35, 1.35, -3.9, 2.4], 3.9, HULL, { lit: 0.44 }, fine ? { left: louvres(0.1, 0.9, 0.55, 0.9, 4), right: louvres(0.1, 0.9, 0.55, 0.9, 4), front: seams(0.33, 0.66) } : {});
  m.block([-1.05, 1.05, -3.4, 1.2], 3.9, [-0.8, 0.8, -3, 0.6], 5.2, HULL, { lit: 0.48 }, fine ? { left: seams(0.3, 0.6), right: seams(0.3, 0.6) } : {});
  m.block([-1.5, 1.5, -1.6, 0.5], 5.2, [-1.2, 1.2, -1.3, 0.2], 5.8, RIB, { lit: 0.5 });
  if (fine) {
    windows(m, [-1.4, 5.5, 0.4], [1.4, 5.5, 0.4], 13, 1.4);
    for (const s of [-1, 1]) for (const y of [2.2, 2.7, 4.4]) windows(m, [s * (y > 4 ? 0.98 : 1.55 - (y - 1.4) * 0.09), y, -3], [s * (y > 4 ? 0.98 : 1.55 - (y - 1.4) * 0.09), y, y > 4 ? 0.6 : 2.2], y > 4 ? 12 : 18);
    m.lines([[[0, 5.8, -0.6], [0, 8.4, -0.8]], [[-0.7, 5.8, -0.8], [-0.7, 7.1, -1]], [[0.7, 5.8, -0.8], [0.7, 7.3, -1]], [[-0.4, 7.4, -0.7], [0.4, 7.4, -0.7]]], STEEL, 1.2);
    m.glow([0, 8.4, -0.8], 0.9, '#ff3b3b', 0.5 + 0.5 * Math.sin(t * 2.4));
  }
}
/** the reactor at the heart of it, straight down the trench from the doors */
function core(m: Solid, t: number, heat: number) {
  const c: V3 = [0, 0.25, 4.6],
    k = 1 + 0.05 * Math.sin(t * 3);
  lathe(m, c, [[-1.4, 0.2, 0.2], [-0.95, 1 * k, 1 * k], [0, 1.4 * k, 1.4 * k], [0.95, 1 * k, 1 * k], [1.4, 0.2, 0.2]], 10, CORE, () => ({ dark: 0.42, lit: 0.3 }));
  hoop(m, c, 1.85, 0.13, 0.2, 14, t * 0.9, RIB, { lit: 0.6 });
  hoop(m, [c[0], c[1], c[2] - 0.6], 2.2, 0.12, 0.16, 14, -t * 0.6, HULL, { lit: 0.6 });
  m.glow(c, 5 + heat * 4, CORE, 0.55 + heat * 0.35);
}
/** one of the two great turning rings: spokes to a hub, a clamp at the end of each */
function gantry(m: Solid, z: number, R: number, r: number, n: number, a: number, fine: number) {
  hoop(m, [0, 0.2, z], R, r * 0.8, r * 0.9, 32, a, HULL, { lit: 0.46, det: fine ? seams(0.5) : undefined });
  hoop(m, [0, 0.2, z], R - r * 1.25, r * 0.22, r * 0.3, 32, a, LIT, { dark: 0.36, lit: 0.3 });
  for (let i = 0; i < n; i++) {
    const h = a + (i / n) * TAU,
      [c, s] = [Math.cos(h), Math.sin(h)],
      q = m.sub((p) => [p[0] * c - p[1] * s, 0.2 + p[0] * s + p[1] * c, z + p[2]]);
    q.block([2.4, R - r, -0.5, 0.5], -0.34, [2.4, R - r, -0.4, 0.4], 0.34, RIB, { lit: 0.42 }, fine ? { front: seams(0.25, 0.5, 0.75), back: seams(0.25, 0.5, 0.75) } : {});
    q.box([R - r * 1.1, R + r * 1.25, -r * 1.3, r * 1.3], -0.85, 0.85, STEEL, { lit: 0.46 }, fine ? { front: louvres(0.15, 0.85, 0.2, 0.8, 3), right: louvres(0.15, 0.85, 0.2, 0.8, 3) } : {});
    if (fine) {
      const h2 = 0.5 / n * TAU;
      for (const e of [-1, 1]) windows(m, [Math.cos(h + h2 * 0.4) * (R + e * 0.1), 0.2 + Math.sin(h + h2 * 0.4) * (R + e * 0.1), z + r * 0.92], [Math.cos(h + h2 * 1.5) * (R + e * 0.1), 0.2 + Math.sin(h + h2 * 1.5) * (R + e * 0.1), z + r * 0.92], 9);
    }
  }
}
/** the ribbed reactor hull and the five engines */
function stern(m: Solid, fine: number, t: number) {
  const c: V3 = [0, 0.2, -16.8],
    R = Array.from({ length: 10 }, (_, i): [number, number, number] => {
      const a = -Math.PI / 2 + ((i + 0.35) / 9.7) * Math.PI;
      return [Math.sin(a) * 7.7, Math.cos(a) * 6.26, Math.cos(a) * 5.8];
    });
  lathe(m, c, R, 20, HULL, (i, j) => ({ lit: 0.44, det: fine ? ((i + j) % 3 ? seams(0.5) : louvres(0.2, 0.8, 0.2, 0.8, 4)) : undefined }));
  /* ribs along it, standing proud, with the reactor's light between them */
  for (let j = 0; j < 10; j++) {
    const a = (j / 10) * TAU + 0.157,
      P = (i: number, k: number): V3 => [c[0] + Math.cos(a) * R[i][1] * k, c[1] + Math.sin(a) * R[i][2] * k, c[2] + R[i][0] * (1 + (k - 1) * 0.6)];
    for (let i = 1; i < 8; i++) m.tube(P(i, 1.05), P(i + 1, 1.05), 0.27, 0.27, 5, j % 2 ? RIB : HULL, { lit: 0.5 });
    if (fine) windows(m, P(3, 1.012).map((x, k) => (k === 0 ? x + 0.4 * Math.sin(a) : k === 1 ? x - 0.4 * Math.cos(a) : x)) as V3, P(6, 1.012).map((x, k) => (k === 0 ? x + 0.4 * Math.sin(a) : k === 1 ? x - 0.4 * Math.cos(a) : x)) as V3, 12);
  }
  hoop(m, [0, 0.2, -16.8 + 5.6], 4.5, 0.2, 0.2, 20, 0, LIT, { dark: 0.4, lit: 0.3 }, 1.08, 1);
  for (const [x, y, r] of [[0, 0, 2.3], [-3.6, 1.4, 1.3], [3.6, 1.4, 1.3], [-3.6, -1.6, 1.3], [3.6, -1.6, 1.3]] as const) {
    const n = 14,
      Q = (i: number, q: number, z: number): V3 => [x + Math.cos((i / n) * TAU) * q, 0.2 + y + Math.sin((i / n) * TAU) * q, z];
    /* (open bells: you can see into them) */
    for (let i = 0; i < n; i++) m.face([Q(i, r * 0.66, -23), Q(i + 1, r * 0.66, -23), Q(i + 1, r, -26.8), Q(i, r, -26.8)], [x, 0.2 + y, -25], STEEL, { lit: 0.5, two: true, det: fine ? seams(0.5) : undefined });
    m.face(Array.from({ length: n }, (_, i) => Q(i, r * 0.74, -24.4)), [x, 0.2 + y, -20], LIT, { dark: 0.5, lit: 0 });
    hoop(m, [x, 0.2 + y, -26.6], r, 0.1, 0.16, n, 0, HULL, { lit: 0.5 });
    m.glow([x, 0.2 + y, -26.2], r * 2.1, '#ff7a3d', 0.6 + 0.14 * Math.sin(t * 9 + x));
  }
}
/** the whole ship. door: 0 shut to 1 wide open; heat: 0 to 1, its reactor running away */
export function drawMothership(m: Solid, t: number, o: { door: number; heat?: number; fine?: number }) {
  const fine = o.fine ?? 2;
  stern(m, fine, t);
  gantry(m, -16.8, 9.8, 1.05, 8, -t * 0.12, fine);
  gantry(m, -8.8, 8.2, 0.85, 6, t * 0.16, fine);
  midships(m, fine, t);
  core(m, t, o.heat ?? 0);
  bow(m, fine, o.door, t);
}
