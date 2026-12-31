/* The hive's craft for the sand and the ice (Chris's models, and some to go with them): the same bone, muscle and skin as the walkers in
   render/xeno.ts, grown round engines and guns. Then the planes, what hides in the ground and the roof, and the worm. */
import type { V3 } from '../types';
import { bone, curve, spike } from './matriarch';
import { hoop, joint, lathe, pipe } from './mothership';
import { dets, louvres, seams, type Solid } from './solid';
import { queen } from './brood';
import { add, blade, eyes, HIVE, ICE, jaws, leg, lerp, mix, on, organ, SAND, skin, tail, TAU, trunk, WALKERS, type Pal, type Pose } from './xeno';
import { drawYeti } from './yeti';

type Draw = (m: Solid, t: number, o: Pose) => void;

/** an engine: a muscled throat pointing back, rings pulsing behind it */
function engine(m: Solid, c: V3, r: number, P: Pal, t: number) {
  const s = on(m, c, [0, 0, -1]);
  lathe(s, [0, 0, 0], [[-r * 1.3, r * 0.7, r * 0.7], [-r * 0.2, r * 1.1, r * 1.1], [r * 0.5, r * 0.86, r * 0.86]], 9, P.a, (_, j) => ({ lit: 0.44, two: true, det: j % 2 ? seams(0.5) : undefined }));
  hoop(s, [0, 0, r * 0.5], r * 0.92, r * 0.16, r * 0.14, 10, 0, P.b, { lit: 0.5 });
  s.face(Array.from({ length: 9 }, (_, i): V3 => [Math.cos((i / 9) * TAU) * r * 0.8, Math.sin((i / 9) * TAU) * r * 0.8, r * 0.3]), [0, 0, -r], P.l, { dark: 0.5, lit: 0 });
  for (let i = 0; i < 2; i++) {
    const k = (t * 2.2 + i / 2) % 1;
    hoop(s, [0, 0, r * (0.9 + k * 1.5)], r * (0.74 - k * 0.4), r * 0.05, r * 0.05, 10, 0, P.l, { dark: 0.4, lit: 0.2, a: 1 - k * 0.6 });
  }
  s.glow([0, 0, r * 0.7], r * 1.7, P.l, 0.55 + 0.12 * Math.sin(t * 21));
}
/** a gun: a ribbed barrel along +z with a lit mouth */
function gun(m: Solid, c: V3, len: number, r: number, P: Pal) {
  m.tube([c[0], c[1], c[2] - r * 2], [c[0], c[1], c[2] + len * 0.3], r * 1.7, r * 1.35, 7, P.a, { lit: 0.46 });
  m.tube(add(c, [0, 0, len * 0.3]), add(c, [0, 0, len]), r, r * 0.78, 7, P.s, { lit: 0.54 });
  for (const k of [0.45, 0.62, 0.79]) m.tube(add(c, [0, 0, len * k]), add(c, [0, 0, len * k + r * 0.7]), r * 1.35, r * 1.35, 7, P.b, { lit: 0.5 });
  m.tube(add(c, [0, 0, len * 0.96]), add(c, [0, 0, len * 1.04]), r * 1.25, r * 1.1, 7, P.l, { dark: 0.3, lit: 0.4 });
}
/** a small driver grown into its machine: shoulders, a horned head, and arms run into the controls */
function rider(m: Solid, c: V3, k: number, P: Pal, t: number) {
  const s = m.sub((p) => [c[0] + p[0] * k, c[1] + p[1] * k, c[2] + p[2] * k]);
  trunk(s, [[0, 0, -0.35], [0, 0.4, -0.1], [0, 0.72, 0.2]], (q) => 0.26 - q * 0.06, P, { ribs: 4, n: 4, blade: 1, lit: 0 });
  const h = on(s, [0, 0.78, 0.26], [Math.sin(t * 1.1) * 0.25, -0.1, 1]);
  lathe(h, [0, 0, 0], [[-0.55, 0.05, 0.12], [-0.15, 0.17, 0.2], [0.2, 0.16, 0.15], [0.4, 0.07, 0.06]], 7, P.b, () => ({ lit: 0.44 }));
  eyes(h, [[-0.08, 0.08, 0.3], [0.08, 0.08, 0.3]], 0.035, t);
  for (const x of [-1, 1]) bone(s, [[x * 0.2, 0.62, 0.05], [x * 0.46, 0.4, 0.4], [x * 0.24, 0.16, 0.86]], 0.08, 0.05, 5, P.a, [0.5], 5);
}
/** a track with vertebrae for links, running */
function track(m: Solid, c: V3, len: number, h: number, w: number, P: Pal, t: number, fine: number) {
  const r = h / 2,
    f = len / 2 - r,
    n = 5,
    per = 4 * f + TAU * r,
    out: V3[] = [];
  for (let i = 0; i <= n; i++) out.push([0, c[1] + Math.cos((i / n) * Math.PI) * r, c[2] + f + Math.sin((i / n) * Math.PI) * r]);
  for (let i = 0; i <= n; i++) out.push([0, c[1] - Math.cos((i / n) * Math.PI) * r, c[2] - f - Math.sin((i / n) * Math.PI) * r]);
  const x = (p: V3, s: number, dw = 0): V3 => [c[0] + s * (w / 2 + dw), p[1], p[2]];
  for (const s of [-1, 1]) m.face(out.map((p) => x(p, s)), c, P.a, { dark: 0.07, lit: 0.26 });
  out.forEach((p, i) => {
    const q = out[(i + 1) % out.length];
    m.face([x(p, -1), x(p, 1), x(q, 1), x(q, -1)], c, P.a, { dark: 0.08, lit: 0.36, det: fine ? seams(0.25, 0.75) : undefined });
  });
  /* the links, going round */
  const where = (d: number): [V3, V3] => {
    d = ((d % per) + per) % per;
    if (d < 2 * f) return [[c[0], c[1] - r, c[2] + f - d], [0, -1, 0]];
    d -= 2 * f;
    if (d < Math.PI * r) return [[c[0], c[1] - Math.cos(d / r) * r, c[2] - f - Math.sin(d / r) * r], [0, -Math.cos(d / r), -Math.sin(d / r)]];
    d -= Math.PI * r;
    if (d < 2 * f) return [[c[0], c[1] + r, c[2] - f + d], [0, 1, 0]];
    d -= 2 * f;
    return [[c[0], c[1] + Math.cos(d / r) * r, c[2] + f + Math.sin(d / r) * r], [0, Math.cos(d / r), Math.sin(d / r)]];
  };
  const L = Math.round(per / 0.42);
  for (let i = 0; i < L; i++) {
    const [p, u] = where((i / L) * per + t * 3.2);
    m.tube([p[0] - w * 0.56, p[1] + u[1] * 0.04, p[2] + u[2] * 0.04], [p[0] + w * 0.56, p[1] + u[1] * 0.04, p[2] + u[2] * 0.04], 0.085, 0.085, 4, P.b, { lit: 0.48 });
    if (fine && i % 2) spike(m, add(p, u, 0.04), add(p, u, 0.2), 0.06, P.s, 4);
  }
  const W = Math.max(2, Math.round(len / (h * 0.92)));
  for (const s of [-1, 1])
    for (let i = 0; i < W; i++) {
      const z = c[2] - f + (W > 1 ? (i / (W - 1)) * 2 * f : 0),
        e: V3 = [c[0] + s * w * 0.53, c[1], z];
      m.tube([c[0] + s * w * 0.3, c[1], z], e, r * 0.72, r * 0.66, 9, P.a, { dark: 0.12, lit: 0.4, bias: 0.1 });
      m.tube(e, [c[0] + s * w * 0.62, c[1], z], r * 0.26, r * 0.18, 6, P.l, { dark: 0.24, lit: 0.4, bias: 0.12 });
      m.lines(Array.from({ length: 5 }, (_, j) => {
        const a = (j / 5) * TAU - t * 3.2 / r;
        return [[e[0] + s * 0.01, c[1] + Math.cos(a) * r * 0.24, z + Math.sin(a) * r * 0.24], [e[0] + s * 0.01, c[1] + Math.cos(a) * r * 0.64, z + Math.sin(a) * r * 0.64]] as V3[];
      }), P.b, 1, 0.8, 0.15);
    }
}
/** plates of a living shell along a hull: arches in the plane across it, with a blade on each */
function shell(m: Solid, y: number, zs: number[], R: (i: number) => [number, number], r: number, P: Pal, bl = 0.5) {
  zs.forEach((z, i) => {
    const [w, h] = R(i),
      q = 9,
      g = (j: number): V3 => [Math.cos(-0.15 + (j / q) * 3.44) * w, y + Math.sin(-0.15 + (j / q) * 3.44) * h, z - Math.sin((j / q) * Math.PI) * 0.12];
    for (let j = 0; j < q; j++) m.tube(g(j), g(j + 1), r, r, 6, i % 2 ? P.b : P.a, { lit: 0.5 });
    if (bl) m.block([-r * 0.7, r * 0.7, z - r * 2, z + r * 1.6], y + h, [-0.02, 0.02, z - r * 2 - bl, z - bl * 0.5], y + h + bl, P.s, { lit: 0.5 });
  });
}
/** a ski: a long bone with a hooked tip */
function ski(m: Solid, x: number, z0: number, z1: number, w: number, P: Pal) {
  m.block([x - w, x + w, z0, z1], 0.02, [x - w * 0.6, x + w * 0.6, z0 + 0.1, z1 - 0.1], 0.16, P.b, { lit: 0.46 }, { top: seams(0.3, 0.7) });
  bone(m, [[x, 0.1, z1 - 0.15], [x, 0.16, z1 + 0.4], [x, 0.5, z1 + 0.75]], w * 0.95, w * 0.4, 5, P.b, [], 6);
  spike(m, [x, 0.5, z1 + 0.75], [x, 0.95, z1 + 0.7], w * 0.42, P.l);
}

/** the dune skiff: one rider, two needle guns, skin fins that beat the sand */
const skiff: Draw = (m, t, o) => {
  const P = SAND,
    fine = o.fine ?? 2,
    y = 1.05 + Math.sin(t * 2.3) * 0.07,
    s = m.sub((p) => [p[0], y + p[1], p[2]]);
  lathe(s, [0, 0, 0], [[-2, 0.36, 0.28], [-1.1, 0.72, 0.42], [0.2, 0.76, 0.44], [1.2, 0.5, 0.34], [2, 0.26, 0.2], [2.35, 0.12, 0.1]], 10, P.a, (i, j) => ({ dark: 0.07, lit: 0.36, det: fine && i > 0 && i < 4 ? (j % 2 ? louvres(0.15, 0.85, 0.2, 0.8, 3) : seams(0.5)) : undefined }));
  shell(s, 0.02, [-1.5, -1, 0.5, 1, 1.5], (i) => [[0.62, 0.8, 0.84, 0.68, 0.5][i], [0.46, 0.54, 0.54, 0.44, 0.34][i]], 0.055, P, 0.26);
  for (const x of [-1, 1]) {
    /* pincers either side of the nose, closing on whatever it hits */
    const op = 0.06 + 0.06 * Math.sin(t * 2);
    bone(s, [[x * 0.5, -0.05, 1], [x * (0.98 + op), 0, 2], [x * (0.62 + op), 0.02, 2.85]], 0.17, 0.1, 7, P.a, [0.35, 0.7], 7);
    spike(s, [x * (0.62 + op), 0.02, 2.85], [x * (0.16 + op), 0, 3.3], 0.1, P.l);
    if (fine) for (const z of [2.1, 2.5]) spike(s, [x * (0.92 + op), 0, z], [x * (0.52 + op), 0, z + 0.14], 0.055, P.s, 4);
    /* fins: skin over two spars, beating */
    const f = Math.sin(t * 6 + (x > 0 ? 0 : 0.5)) * 0.1,
      A = (k: number): V3 => curve([[x * 0.6, -0.1, 0.75], [x * 1.25, -0.22 + f * 0.5, 0.35], [x * 1.95, -0.5 + f, -0.55]], k),
      B = (k: number): V3 => curve([[x * 0.6, -0.12, -1.3], [x * 1.1, -0.25 + f * 0.5, -1.45], [x * 1.65, -0.5 + f, -1.75]], k);
    skin(s, A, B, [0, 0.1, 0], P, { n: 4, fine });
    bone(s, [A(0), A(0.5), A(1)], 0.1, 0.05, 6, P.b, [0.5], 5);
    bone(s, [B(0), B(0.5), B(1)], 0.07, 0.04, 5, P.b, [0.5], 5);
    spike(s, A(1), add(A(1), [x * 0.35, -0.06, -0.55]), 0.06, P.l);
    s.glow([x * 1.1, -0.45, -0.4], 0.5, P.l, 0.3 + 0.08 * Math.sin(t * 9));
    gun(s, [x * 0.4, 0.3, 1.1], 1.3, 0.055, P);
    spike(s, [x * 0.4, 0.3, -1.5], [x * 0.72, 1.15, -2.3], 0.12, P.b);
    pipe(s, [[x * 0.5, 0.25, 1.1], [x * 0.78, 0.36, 0.1], [x * 0.42, 0.25, -1.6]], 0.05, P.s);
  }
  rider(s, [0, 0.36, -0.45], 0.95, P, t);
  engine(s, [0, 0.03, -2.1], 0.34, P, t);
};

/** the scorpion trike: a cockpit like an eye, an engine on each hip and a gun on its tail */
const trike: Draw = (m, t, o) => {
  const P = SAND,
    fine = o.fine ?? 2,
    op = o.open ?? 0.5 + 0.5 * Math.sin(t * 1.1),
    y = 1.2 + Math.sin(t * 2) * 0.06,
    s = m.sub((p) => [p[0], y + p[1], p[2]]);
  lathe(s, [0, 0, 0], [[-1.9, 0.4, 0.3], [-0.9, 0.82, 0.48], [0.5, 0.86, 0.5], [1.5, 0.62, 0.4], [2, 0.34, 0.24]], 10, P.a, (i, j) => ({ dark: 0.07, lit: 0.36, det: fine && i > 0 ? (j % 2 ? louvres(0.15, 0.85, 0.2, 0.8, 3) : seams(0.5)) : undefined }));
  organ(s, [0, 0.42, 0.55], [0.52, 0.36, 0.86], 4, P, t, 2);
  shell(s, 0, [-1.5, -1, -0.5], (i) => [0.72 + i * 0.12, 0.5 + i * 0.05], 0.065, P, 0.34);
  for (const x of [-1, 1]) {
    const c: V3 = [x * 2, -0.22, -0.1];
    bone(s, [[x * 0.7, 0.05, 0.8], [x * 1.4, 0.16, 0.55], [x * 1.9, -0.12, 0.2]], 0.17, 0.13, 6, P.a, [0.5], 7);
    bone(s, [[x * 0.7, -0.1, -0.8], [x * 1.35, -0.02, -0.8], [x * 1.9, -0.18, -0.6]], 0.13, 0.1, 6, P.b, [0.5], 6);
    lathe(s, c, [[-1.15, 0.34, 0.34], [-0.4, 0.46, 0.46], [0.6, 0.38, 0.38], [1.2, 0.2, 0.2]], 9, P.a, (_, j) => ({ dark: 0.08, lit: 0.4, det: fine && j % 2 ? louvres(0.15, 0.85, 0.2, 0.8, 3) : undefined }));
    for (const z of [-0.7, -0.1, 0.5]) hoop(s, [c[0], c[1], c[2] + z], 0.46 - Math.abs(z + 0.2) * 0.06, 0.05, 0.05, 10, 0, P.b, { lit: 0.5 });
    spike(s, [c[0], c[1], 1], [c[0] - x * 0.2, c[1], 2], 0.17, P.l);
    engine(s, [c[0], c[1], -1.35], 0.32, P, t + x);
    s.glow([c[0], c[1] - 0.5, 0], 0.5, P.l, 0.28);
    const A = (k: number): V3 => lerp([x * 0.7, 0.3, 0.1], [x * 2.25, 0.62, -1.1], k),
      B = (k: number): V3 => lerp([x * 0.6, 0.25, -1.6], [x * 1.95, 0.5, -2.1], k);
    skin(s, A, B, [0, -0.1, 0], P, { n: 3, fine });
    bone(s, [A(0), A(0.5), A(1)], 0.08, 0.05, 4, P.b, [], 5);
    spike(s, A(1), add(A(1), [x * 0.4, 0.15, -0.7]), 0.07, P.l);
    bone(s, [[x * 0.36, 0.02, 1.7], [x * 0.62, 0.05, 2.35], [x * 0.3, 0, 2.95]], 0.13, 0.06, 5, P.b, [0.5], 6);
    spike(s, [x * 0.3, 0, 2.95], [x * 0.02, -0.04, 3.3], 0.065, P.l);
  }
  eyes(s, [[-0.18, 0.12, 2], [0.18, 0.12, 2], [-0.36, 0.2, 1.75], [0.36, 0.2, 1.75]], 0.06, t);
  tail(s, [[0, 0.3, -1.6], [0, 1.2, -2.8], [0, 2.5, -2.4], [0, 2.85, -1.2], [0, 2.7 - op * 0.1, -0.3 + op * 0.3]], 0.27, 0.17, 10, t, P, 0.22, (q) => {
    lathe(q, [0, 0, 0], [[-0.1, 0.2, 0.2], [0.25, 0.34, 0.32], [0.7, 0.2, 0.2]], 8, P.a, () => ({ lit: 0.44 }));
    gun(q, [0, 0, 0.5], 1.15, 0.1, P);
    for (const x of [-1, 1]) spike(q, [x * 0.24, 0, 0.3], [x * 0.4, -0.2, 1.05], 0.08, P.s);
    q.glow([0, 0, 1.75], 0.3 + op * 0.3, P.l, 0.3 + op * 0.5);
  });
};

/** the dune barge: a carapace as long as a bus, jaws for a prow, and a pair of heavy guns on its back */
const barge: Draw = (m, t, o) => {
  const P = SAND,
    fine = o.fine ?? 2,
    y = 1.6 + Math.sin(t * 1.3) * 0.06,
    s = m.sub((p) => [p[0], y + p[1], p[2]]),
    D = fine ? { left: dets(louvres(0.06, 0.94, 0.18, 0.62, 3), seams(0.25, 0.5, 0.75)), right: dets(louvres(0.06, 0.94, 0.18, 0.62, 3), seams(0.25, 0.5, 0.75)), back: louvres(0.1, 0.9, 0.2, 0.8, 4), top: seams(0.33, 0.66) } : {};
  s.block([-1.45, 1.45, -3.9, 3.6], -0.75, [-1.15, 1.15, -3.6, 3.2], 0.75, P.a, { dark: 0.08, lit: 0.4 }, D);
  shell(s, 0.05, [-3.2, -2.45, -1.7, 1, 1.75, 2.5, 3.2], (i) => [[1.5, 1.68, 1.75, 1.75, 1.66, 1.52, 1.3][i], [1.12, 1.3, 1.4, 1.4, 1.28, 1.12, 0.94][i]], 0.14, P, 0.62);
  for (let i = 0; i < 5; i++) s.glow([0, 0.95, 1.4 + i * 0.42 - (i > 2 ? 4.4 : 0)], 0.9, P.l, 0.22 + 0.08 * Math.sin(t * 2 + i));
  /* the prow: a wedge of a skull with jaws that work */
  lathe(s, [0, -0.1, 3.4], [[-0.3, 1.45, 0.85], [0.7, 1.3, 0.8], [1.6, 0.8, 0.55], [2.1, 0.4, 0.3]], 10, P.a, (_, j) => ({ dark: 0.09, lit: 0.42, det: fine ? (j % 2 ? louvres(0.15, 0.85, 0.2, 0.8, 4) : seams(0.5)) : undefined }));
  jaws(s, [0, -0.3, 4.7], 4, 0.62, 1.9, 0.12 + 0.12 * Math.sin(t * 1.6), 0.24, P, Math.PI / 4, fine);
  eyes(s, [-1, 1].flatMap((x) => [0, 1, 2].map((i): V3 => [x * (0.34 + i * 0.26), 0.42 - i * 0.05, 5 - i * 0.42])), 0.1, t);
  for (const x of [-1, 1]) {
    lathe(s, [x * 2.25, -0.35, -0.3], [[-3.2, 0.4, 0.36], [-2.4, 0.62, 0.52], [1.8, 0.62, 0.52], [2.9, 0.4, 0.36], [3.5, 0.1, 0.12]], 8, P.a, (i, j) => ({ dark: 0.08, lit: 0.38, det: fine && i < 3 ? (j % 2 ? louvres(0.05, 0.95, 0.2, 0.8, 3) : seams(0.2, 0.4, 0.6, 0.8)) : undefined }));
    for (const z of [-2.3, -1.2, -0.1, 1]) {
      hoop(s, [x * 2.25, -0.35, z], 1, 0.12, 0.1, 10, 0, P.b, { lit: 0.5 }, 0.64, 0.54);
      bone(s, [[x * 1.2, 0.35, z], [x * 1.8, 0.42, z], [x * 2.15, 0.1, z]], 0.15, 0.1, 4, z % 2 ? P.b : P.a, [0.5], 6);
    }
    pipe(s, [[x * 1.35, 0.8, 3], [x * 2, 0.6, 0.6], [x * 2.05, 0.45, -1.4], [x * 1.5, 0.5, -3.2]], 0.12, P.a);
    engine(s, [x * 2.25, -0.35, -3.65], 0.46, P, t + x);
    s.glow([x * 2.25, -0.9, -0.4], 0.8, P.l, 0.25);
    bone(s, [[x * 0.9, 0.8, -2.9], [x * 1.3, 1.9, -3.3], [x * 1.5, 2.5, -4.1]], 0.2, 0.13, 6, P.a, [0.35, 0.7], 7);
    s.glow([x * 1.5, 2.5, -4.1], 0.7, P.l, 0.45 + 0.2 * Math.sin(t * 3 + x));
    /* a stub gun on each shoulder */
    lathe(s, [x * 1.95, 0.42, 2.1], [[-0.4, 0.26, 0.24], [0.3, 0.3, 0.27], [0.6, 0.18, 0.18]], 7, P.a, () => ({ lit: 0.44 }));
    gun(s, [x * 1.95, 0.42, 2.6], 0.9, 0.09, P);
  }
  /* the turret */
  const a = Math.sin(t * 0.6) * 0.45,
    u = on(s, [0, 1.55, -0.35], [Math.sin(a), 0, Math.cos(a)]);
  s.tube([0, 0.9, -0.35], [0, 1.4, -0.35], 1.25, 1, 10, P.b, { lit: 0.44 });
  lathe(u, [0, 0.2, 0], [[-1.2, 0.5, 0.32], [-0.6, 0.95, 0.52], [0.5, 0.9, 0.5], [1.1, 0.5, 0.32]], 10, P.a, (_, j) => ({ dark: 0.1, lit: 0.42, det: fine ? (j % 2 ? louvres(0.15, 0.85, 0.2, 0.8, 3) : seams(0.5)) : undefined }));
  for (const x of [-0.5, 0.5]) gun(u, [x, 0.22, 0.95], 2.3, 0.15, P);
  spike(u, [0, 0.68, 0.1], [0, 1.6, -0.9], 0.2, P.b);
  eyes(u, [[0, 0.3, 1.18]], 0.13, t);
};

/** the frost fang: a snow bike with tusks for skis */
const fang: Draw = (m, t, o) => {
  const P = ICE,
    fine = o.fine ?? 2,
    y = 0.98 + Math.sin(t * 8) * 0.02;
  track(m, [0, 0.47, -0.95], 2.7, 0.86, 0.72, P, t, fine);
  const s = m.sub((p) => [p[0], y + p[1], p[2]]);
  lathe(s, [0, 0, 0], [[-1.7, 0.3, 0.26], [-0.8, 0.56, 0.36], [0.5, 0.58, 0.38], [1.4, 0.4, 0.3], [2, 0.2, 0.18]], 10, P.a, (i, j) => ({ dark: 0.08, lit: 0.36, det: fine && i > 0 ? (j % 2 ? louvres(0.15, 0.85, 0.2, 0.8, 3) : seams(0.5)) : undefined }));
  shell(s, 0, [-1.4, -1, 0.7, 1.1], (i) => [[0.46, 0.58, 0.62, 0.54][i], [0.36, 0.44, 0.46, 0.4][i]], 0.055, P, 0.34);
  rider(s, [0, 0.32, -0.45], 0.95, P, t);
  for (const x of [-1, 1]) {
    ski(m, x * 1.1, 0.5, 2.4, 0.15, P);
    bone(m, [[x * 0.4, y, 1.1], [x * 0.95, y - 0.05, 1.35], [x * 1.1, 0.14, 1.5]], 0.14, 0.08, 6, P.a, [0.5], 6);
    pipe(m, [[x * 0.42, y + 0.2, 0.8], [x * 1.08, y + 0.05, 0.95], [x * 1.12, 0.2, 1.2]], 0.05, P.s);
    bone(s, [[x * 0.34, 0.05, 1.4], [x * 0.6, 0, 2.1], [x * 0.36, -0.05, 2.75]], 0.13, 0.06, 6, P.b, [0.45], 6);
    spike(s, [x * 0.36, -0.05, 2.75], [x * 0.1, 0.05, 3.2], 0.066, P.l);
    bone(s, [[x * 0.38, 0.25, -0.8], [x * 0.66, 0.72, -1.3], [x * 0.7, 0.92, -2]], 0.1, 0.07, 5, P.a, [0.4, 0.8], 6);
    s.glow([x * 0.7, 0.92, -2], 0.5, P.l, 0.45 + 0.2 * Math.sin(t * 4 + x));
    /* (skin over the track, like mudguards) */
    skin(s, (k) => [x * mix(0.42, 0.78, k), 0.12 - k * 0.34, 0.3 - k * 0.1], (k) => [x * mix(0.32, 0.72, k), 0.12 - k * 0.34, -1.9], [0, 0.06, 0], P, { n: 2, j: 3, fine });
  }
  gun(s, [0, 0.42, 1.05], 1.25, 0.075, P);
  eyes(s, [[-0.12, 0.1, 1.98], [0.12, 0.1, 1.98], [-0.26, 0.14, 1.7], [0.26, 0.14, 1.7]], 0.05, t);
  engine(s, [0, 0.12, -1.85], 0.25, P, t);
};

/** the glacier crawler: half sled, half tank, with a beam gun in a cage of ribs */
const crawler: Draw = (m, t, o) => {
  const P = ICE,
    fine = o.fine ?? 2,
    op = o.open ?? 0.5 + 0.5 * Math.sin(t * 1.2),
    y = 1.32,
    s = m.sub((p) => [p[0], y + p[1], p[2]]),
    D = fine ? { left: dets(louvres(0.08, 0.92, 0.2, 0.75, 3), seams(0.33, 0.66)), right: dets(louvres(0.08, 0.92, 0.2, 0.75, 3), seams(0.33, 0.66)), back: louvres(0.1, 0.9, 0.2, 0.8, 4), top: seams(0.3, 0.7) } : {};
  for (const x of [-1, 1]) {
    track(m, [x * 1.62, 0.58, -1.1], 3.4, 1.08, 0.82, P, t, fine);
    ski(m, x * 1.5, 1, 3.3, 0.24, P);
    bone(m, [[x * 0.85, y + 0.05, 1.9], [x * 1.45, y, 2.1], [x * 1.5, 0.16, 2.3]], 0.2, 0.12, 6, P.a, [0.5], 7);
    pipe(m, [[x * 0.9, y + 0.35, 1.6], [x * 1.5, y + 0.2, 1.75], [x * 1.52, 0.2, 2]], 0.07, P.s);
    skin(s, (k) => [x * mix(0.95, 2.1, k), 0.42 - k * 0.42, 0.7 - k * 0.1], (k) => [x * mix(0.85, 2, k), 0.42 - k * 0.42, -2.75], [0, 0.1, 0], P, { n: 3, j: 4, fine });
    for (const z of [0.55, -0.55, -1.65, -2.65]) bone(s, [[x * 0.9, 0.46, z], [x * 1.6, 0.36, z], [x * 2.12, -0.02, z]], 0.1, 0.05, 4, P.b, [0.5], 5);
    pipe(s, [[x * 0.8, 0.6, -1.9], [x * 1.05, 1.1, -1.3], [x * 0.5, 1.05, -0.6]], 0.09, P.a);
    bone(s, [[x * 0.7, -0.1, 3], [x * 1.1, -0.25, 3.9], [x * 0.62, -0.35, 4.8]], 0.22, 0.11, 7, P.b, [0.35, 0.7], 7);
    spike(s, [x * 0.62, -0.35, 4.8], [x * 0.12, -0.3, 5.4], 0.12, P.l);
  }
  s.block([-1.1, 1.1, -2.6, 2.3], -0.5, [-0.85, 0.85, -2.3, 1.9], 0.55, P.a, { dark: 0.08, lit: 0.4 }, D);
  lathe(s, [0, 0, 2.2], [[-0.3, 1.1, 0.55], [0.6, 0.95, 0.5], [1.3, 0.56, 0.36], [1.7, 0.26, 0.2]], 10, P.a, (_, j) => ({ dark: 0.09, lit: 0.42, det: fine ? (j % 2 ? louvres(0.15, 0.85, 0.2, 0.8, 3) : seams(0.5)) : undefined }));
  eyes(s, [-1, 1].flatMap((x) => [0, 1, 2].map((i): V3 => [x * (0.2 + i * 0.2), 0.26 + i * 0.04, 3.6 - i * 0.3])), 0.08, t);
  shell(s, 0, [-2.2, -1.65, 1.1, 1.6], (i) => [1.12 - (i % 2) * 0.04, 0.82], 0.1, P, 0.45);
  const a = Math.sin(t * 0.7) * 0.5,
    u = on(s, [0, 0.85, -0.3], [Math.sin(a), 0, Math.cos(a)]);
  s.tube([0, 0.5, -0.3], [0, 0.85, -0.3], 0.9, 0.76, 9, P.b, { lit: 0.44 });
  organ(u, [0, 0.36, -0.1], [0.55, 0.46, 0.85], 4, P, t, 4);
  gun(u, [0, 0.36, 0.7], 2.1, 0.2, P);
  for (let i = 0; i < 3; i++) {
    const r = (i / 3) * TAU + t * 0.6 + 0.5;
    bone(u, [[Math.cos(r) * 0.4, 0.36 + Math.sin(r) * 0.36, 0.7], [Math.cos(r) * 0.62, 0.36 + Math.sin(r) * 0.6, 1.7], [Math.cos(r) * 0.3, 0.36 + Math.sin(r) * 0.3, 2.9]], 0.1, 0.05, 5, P.b, [0.5], 5);
  }
  u.glow([0, 0.36, 2.9], 0.45 + op * 0.4, P.l, 0.3 + op * 0.5);
};

/** the icebreaker: a walking glacier's worth of hull on four tracks, its heart caged on deck */
const breaker: Draw = (m, t, o) => {
  const P = ICE,
    fine = o.fine ?? 2,
    op = o.open ?? 0.5 + 0.5 * Math.sin(t * 0.9),
    y = 2,
    off = (i: number) => !!o.gone?.(i),
    tn = o.torn ?? 0,
    /** a piece of it that can be shot off: glows orange while it's hit */
    part = (n: Solid, i: number) => (o.hit?.(i) ? n.sub((p) => p, true) : n),
    s = m.sub((p) => [p[0], y + p[1], p[2]]),
    side = dets(louvres(0.05, 0.95, 0.12, 0.42, 3), louvres(0.05, 0.95, 0.55, 0.85, 3), seams(0.2, 0.4, 0.6, 0.8));
  for (const x of [-1, 1])
    for (const z of [2.2, -2.35]) {
      const gi = (z > 0 ? 0 : 2) + (x > 0 ? 0 : 1);
      if (off(gi)) {
        /* (the track gone: a bent axle dragging in the snow) */
        bone(m, [[x * 1.4, y - 0.1, z], [x * 2.1, y - 0.4, z + 0.2], [x * 2.5, 0.2, z - 0.4]], 0.32, 0.14, 6, P.a, [0.5], 7);
        m.glow([x * 2.4, 0.4, z - 0.3], 0.8, '#ff9a4a', 0.35 + 0.2 * Math.sin(t * 9 + z));
        continue;
      }
      track(part(m, gi), [x * 2.6, 0.78, z], 3.5, 1.46, 1.2, P, o.roll ?? t, fine);
      bone(m, [[x * 1.4, y - 0.1, z], [x * 2.2, y + 0.12, z], [x * 2.6, 1.3, z]], 0.32, 0.22, 6, P.a, [0.5], 7);
      pipe(m, [[x * 0.9, y + 1.3, z * 0.35], [x * 2.05, y + 0.75, z * 0.75], [x * 2.75, 1.5, z + 0.5]], 0.12, P.a);
      for (const q of [-1, 0, 1]) bone(m, [[x * 1.6, y + 0.35, z + q], [x * 2.6, y + 0.02, z + q * 1.2], [x * 3.35, 1.35, z + q * 1.45]], 0.15, 0.07, 5, P.b, [0.5], 5);
      skin(m, (k) => [x * mix(1.6, 3.3, k), y + 0.3 - k * 0.9, z + 1.3], (k) => [x * mix(1.6, 3.3, k), y + 0.3 - k * 0.9, z - 1.3], [0, 0.3, 0], P, { n: 3, j: 3, fine });
    }
  s.block([-1.7, 1.7, -4.3, 4.1], -0.95, [-1.35, 1.35, -3.9, 3.6], 0.95, P.a, { dark: 0.08, lit: 0.4 }, fine ? { left: side, right: side, back: louvres(0.1, 0.9, 0.15, 0.85, 6), top: seams(0.25, 0.5, 0.75) } : {});
  /* the prow: a saw-edged skull, the ice breaking on it */
  lathe(s, [0, -0.1, 4], [[-0.5, 1.75, 1.05], [0.8, 1.6, 1.05], [2, 1, 0.8], [2.9, 0.42, 0.42]], 12, P.a, (_, j) => ({ dark: 0.1, lit: 0.44, det: fine ? (j % 2 ? louvres(0.12, 0.88, 0.2, 0.8, 4) : seams(0.5)) : undefined }));
  for (let i = 0; i < 7; i++) {
    const k = i / 6,
      z = 4 + k * 3,
      h = 0.95 - k * 0.5;
    s.block([-0.1, 0.1, z - 0.3, z + 0.3], h, [-0.02, 0.02, z + 0.1, z + 0.3], h + 0.85 - k * 0.3, P.b, { lit: 0.5 });
    if (i < 6) for (const x of [-1, 1]) spike(s, [x * (1.65 - k * 1.05), -0.35, z], [x * (2.35 - k * 1.05), -0.55, z + 0.65], 0.17, P.s);
  }
  if (tn) s.glow([0, -0.3, 6.6], 1.6 + op, P.l, 0.55 * tn);
  jaws(s, [0, -0.35, 6.1], 4, 0.6 + tn * 0.35, 2.3, 0.1 + 0.1 * Math.sin(t * 1.4) + tn * 0.75, 0.28, P, Math.PI / 4, fine);
  eyes(s, [-1, 1].flatMap((x) => [0, 1, 2, 3].map((i): V3 => [x * (0.42 + i * 0.27), 0.5 + i * 0.06, 6.2 - i * 0.55])), 0.12, t);
  /* the heart */
  organ(s, [0, 1.55, -0.2], [1.1, 0.95, 2.05], 0, P, t, 2.4);
  if (tn < 0.02) shell(s, 0.95, [-2.1, -1.35, -0.6, 0.15, 0.9, 1.65], (i) => [1.5 - Math.abs(i - 2.5) * 0.08, 1.75 - Math.abs(i - 2.5) * 0.14], 0.14, P, 0.7);
  else {
    /* the cage torn open: each rib broken at the top and thrown back to its own side, spikes of ice through the gaps */
    for (const z of [-2.1, -1.35, -0.6, 0.15, 0.9, 1.65])
      for (const x of [-1, 1]) {
        const w = 1.45 + tn * 1.3;
        bone(s, [[x * 1.4, 0.9, z], [x * (w + 0.35), 1.9 + tn * 0.25, z], [x * (0.5 + tn * 2.5), 2.65 - tn * 0.1, z - 0.2]], 0.17, 0.08, 7, P.b, [0.5], 6);
        spike(s, [x * 1.1, 0.9, z + 0.3], [x * (1.3 + tn * 0.9), 0.9 + tn * 1.6, z + 0.1], 0.18, P.l, 5);
      }
    s.glow([0, 1.7, -0.2], 3, P.l, 0.4 * tn);
  }
  if (!off(4)) {
    const a = o.yaw ?? 0,
      g = on(part(s, 4), [0, 1.5, 1.7], [Math.sin(a), 0, Math.cos(a)]);
    gun(g, [0, 0, 0.2], 3.6, 0.3, P);
    g.glow([0, 0, 4], 0.7 + op * 0.8, P.l, 0.25 + op * 0.6);
  }
  for (const x of [-1, 1]) {
    if (!off(x > 0 ? 7 : 8)) for (let i = 0; i < 3; i++) {
      const e: V3 = [x * (1.75 + i * 0.22), 3.8 - i * 0.45, -3.5 - i * 0.55];
      bone(part(s, x > 0 ? 7 : 8), [[x * 1, 0.9, -2.4 - i * 0.6], [x * (1.5 + i * 0.2), 2.6 - i * 0.3, -2.7 - i * 0.6], e], 0.24, 0.15, 6, P.a, [0.3, 0.6, 0.9], 7);
      s.glow(e, 0.9, P.l, 0.4 + 0.2 * Math.sin(t * 3 + i + x));
    }
    /* watchtowers: a stalk with an eye */
    const wt = x > 0 ? 5 : 6;
    if (off(wt)) bone(s, [[x * 1.1, 0.95, 2.6], [x * 1.3, 1.5, 2.6], [x * 1.6, 1.9, 2.4]], 0.2, 0.1, 6, P.b, [0.5], 6);
    else {
    bone(part(s, wt), [[x * 1.1, 0.95, 2.6], [x * 1.3, 2, 2.7], [x * 1.15, 3, 2.95]], 0.2, 0.12, 6, P.b, [0.35, 0.7], 6);
    lathe(part(s, wt), [x * 1.15, 3.1, 3], [[-0.32, 0.1, 0.1], [0, 0.32, 0.28], [0.34, 0.14, 0.14]], 8, P.a, () => ({ lit: 0.46 }));
    eyes(s, [[x * 1.15, 3.1, 3.38]], 0.13, t + x);
    for (const q of [-0.14, 0.14]) gun(part(s, wt), [x * 1.15 + q, 2.84, 3.2], 0.8, 0.06, P);
    }
    /* a rack of four ice spears each side of its prow */
    if (!off(x > 0 ? 9 : 10)) {
      const k = part(s, x > 0 ? 9 : 10);
      k.block([x * 1.95 - 0.4, x * 1.95 + 0.4, 3, 4.1], -0.25, [x * 1.95 - 0.36, x * 1.95 + 0.36, 3.1, 4.1], 0.55, P.a, { dark: 0.1, lit: 0.44 }, fine ? { left: louvres(0.1, 0.9, 0.2, 0.8, 4), right: louvres(0.1, 0.9, 0.2, 0.8, 4), top: seams(0.5) } : {});
      for (const u of [-0.19, 0.19]) for (const v of [-0.04, 0.32]) spike(k, [x * 1.95 + u, v, 4.05], [x * 1.95 + u, v, 4.75], 0.14, P.l, 6);
    }
    pipe(s, [[x * 1.7, 0.4, 3.2], [x * 1.95, -0.2, 0], [x * 1.7, 0.4, -3.4]], 0.13, P.s);
  }
};

/** the sand wasp: a bomber on four beating wings, its sting a launcher */
const wasp: Draw = (m, t, o) => {
  const P = SAND,
    fine = o.fine ?? 2;
  trunk(m, [[0, 0, 1.3], [0, 0.22, 0.6], [0, 0.18, -0.3]], (k) => 0.42 + 0.22 * Math.sin(k * 3.1), P, { ribs: 4, n: 4, fine, blade: 0.6 });
  tail(m, [[0, 0.1, -0.4], [0, 0.2, -1.3], [0, -0.1, -2.5], [0, -0.75, -3.3], [0, -1.1, -3.1]], 0.42, 0.24, 9, t * 0.8, P, 0.14, (s) => {
    gun(s, [0, 0, 0.1], 0.95, 0.1, P);
    s.glow([0, 0, 1.1], 0.7, P.l, 0.45 + 0.25 * Math.sin(t * 4));
  });
  for (let i = 0; i < 4; i++) m.glow([0, -0.28 - (i > 2 ? 0.2 : 0), -0.9 - i * 0.55], 0.55, P.l, 0.35 + 0.15 * Math.sin(t * 3 - i));
  const h = on(m, [0, 0.02, 1.35], [Math.sin(t) * 0.12, -0.18, 1]);
  lathe(h, [0, 0, 0], [[-0.2, 0.34, 0.3], [0.25, 0.42, 0.36], [0.7, 0.24, 0.22]], 9, P.a, (_, j) => ({ dark: 0.1, lit: 0.42, det: fine && j % 2 ? seams(0.5) : undefined }));
  for (const x of [-1, 1]) {
    /* compound eyes, a pane at a time */
    lathe(h, [x * 0.36, 0.12, 0.28], [[-0.3, 0.06, 0.1], [0, 0.2, 0.27], [0.28, 0.06, 0.1]], 8, '#ff3b3b', () => ({ dark: 0.22, lit: 0.4, det: fine ? (q) => [[q(0, 0.5), q(1, 0.5)], [q(0.5, 0), q(0.5, 1)]] : undefined }));
    h.glow([x * 0.5, 0.14, 0.32], 0.6, '#ff3b3b', 0.4);
    bone(h, [[x * 0.14, 0.32, 0.4], [x * 0.35, 0.75, 0.75], [x * 0.55, 0.8, 1.35]], 0.05, 0.02, 5, P.b, [0.5], 5);
    for (const [i, z] of [0.7, -0.15].entries()) {
      const b = Math.sin(t * 16 + i * 1.6) * 0.34 + 0.16,
        L = i ? 3.5 : 4.4,
        W = (u: number, v: number): V3 => {
          const q = u * L;
          return [x * (0.35 + q * Math.cos(b)), 0.5 + q * Math.sin(b), z + (i ? -0.25 : 0.3) * u * u * 2.4 + v * (0.22 + Math.sin(Math.min(1, u * 1.08) * 2.9) * 0.62)];
        };
      skin(m, (k) => W(k, 1), (k) => W(k, -1), [0, 0, 0], P, { n: 6, j: 2, fine });
      bone(m, [W(0, 0.9), W(0.5, 1), W(1, 0.6)], 0.09, 0.03, 7, P.b, [0.3, 0.6], 5);
      m.lines([[W(0, -0.4), W(0.5, 0), W(1, 0)]], P.l, 1, 0.6);
    }
    for (let i = 0; i < 3; i++) leg(m, [x * 0.36, -0.2, 0.9 - i * 0.55], [x * (0.75 + i * 0.1), -1.35, 0.6 - i * 0.7 + Math.sin(t * 2 + i) * 0.05], [0.62, 0.8], 0.075, [x, 0.6, 0.3], P, { toes: 2, claw: 0.3 });
    /* a pod under each shoulder */
    lathe(m, [x * 0.85, -0.12, 0.75], [[-0.5, 0.15, 0.15], [0, 0.22, 0.22], [0.45, 0.17, 0.17]], 7, P.a, () => ({ lit: 0.44 }));
    gun(m, [x * 0.85, -0.12, 1.15], 0.8, 0.07, P);
    m.tube([x * 0.4, 0.1, 0.7], [x * 0.8, -0.05, 0.75], 0.09, 0.08, 6, P.b, { lit: 0.5 });
  }
  jaws(h, [0, -0.08, 0.55], 3, 0.16, 0.55, 0.2 + 0.2 * Math.sin(t * 3), 0.06, P, -Math.PI / 2, fine);
};

/** the carrion ray: a gunship like the bones of a vulture, twin engines in its ribs */
const vulture: Draw = (m, t, o) => {
  const P = SAND,
    fine = o.fine ?? 2,
    fl = Math.sin(t * 1.6) * 0.1;
  trunk(m, [[0, -0.2, -2.1], [0, 0.1, -0.7], [0, 0.2, 0.8], [0, 0, 2]], (k) => 0.34 + 0.42 * Math.sin(0.2 + k * 2.6), P, { ribs: 7, n: 7, fine, blade: 0.8, flat: 0.86 });
  organ(m, [0, -0.35, 0.1], [0.42, 0.34, 0.9], 3, P, t);
  const neck = curve([[0, 0, 1.9], [0, 0.35, 2.6], [0, 0.15, 3.2]], 1),
    h = on(m, neck, [Math.sin(t * 0.8) * 0.15, -0.14, 1]);
  bone(m, [[0, 0, 1.8], [0, 0.35, 2.6], neck], 0.3, 0.2, 5, P.a, [0.3, 0.6, 0.9], 8);
  lathe(h, [0, 0, 0], [[-0.4, 0.2, 0.24], [0, 0.32, 0.3], [0.5, 0.2, 0.2], [1.2, 0.09, 0.12], [1.6, 0.03, 0.05]], 8, P.b, (_, j) => ({ lit: 0.44, det: fine && j % 2 ? seams(0.4) : undefined }));
  spike(h, [0, -0.05, 1.45], [0, -0.42, 1.75], 0.07, P.l);
  spike(h, [0, 0.24, 0], [0, 0.72, -1], 0.13, P.a);
  eyes(h, [[-0.2, 0.14, 0.42], [0.2, 0.14, 0.42]], 0.065, t);
  for (const x of [-1, 1]) {
    /* long hooked wings: a great spar, five fingers and the skin between, ragged along the back */
    const S = (k: number): V3 => curve([[x * 0.6, 0.35, 0.9], [x * 2.2, 0.95 + fl, 1.15], [x * 4.1, 0.55 + fl * 2.4, 0.2], [x * 5.7, -0.35 + fl * 4, -1.7]], k),
      F = (i: number) => (k: number): V3 => {
        const b = S(0.12 + i * 0.19),
          l = [1.9, 2.6, 2.7, 2.2, 1.5][i];
        return [b[0] + x * k * k * 0.35 * i * 0.3, b[1] - k * k * 0.35, b[2] - k * l];
      };
    for (let i = 0; i < 4; i++) skin(m, F(i), F(i + 1), [0, 0.05, 0.55], P, { n: 4, j: 2, fine });
    bone(m, [S(0), S(0.33), S(0.66), S(1)], 0.24, 0.08, 12, P.a, [0.33, 0.62], 7);
    for (let i = 0; i < 5; i++) {
      bone(m, [F(i)(0), F(i)(0.5), F(i)(1)], 0.09, 0.03, 5, P.b, [0.5], 5);
      spike(m, F(i)(1), add(F(i)(1), [x * 0.05, -0.1, -0.45]), 0.045, P.l);
    }
    spike(m, S(1), add(S(1), [x * 0.35, -0.7, -1]), 0.1, P.l);
    spike(m, S(0.36), add(S(0.36), [x * 0.15, 0.6, 0.75]), 0.16, P.l);
    engine(m, [x * 0.72, 0.12, -1.55], 0.3, P, t + x);
    pipe(m, [[x * 0.6, 0.45, 1], [x * 0.95, 0.4, 0], [x * 0.75, 0.25, -1.2]], 0.07, P.s);
    /* missiles racked under each wing, and claws tucked behind */
    for (const q of [1.5, 2.15]) {
      m.tube([x * q, 0.5 + fl * 0.5, 0.4], [x * q, 0.12 + fl * 0.5, 0.4], 0.05, 0.05, 5, P.s, { lit: 0.5 });
      m.tube([x * q, 0.05 + fl * 0.5, -0.4], [x * q, 0.05 + fl * 0.5, 0.85], 0.12, 0.12, 7, P.a, { lit: 0.46 });
      spike(m, [x * q, 0.05 + fl * 0.5, 0.85], [x * q, 0.05 + fl * 0.5, 1.25], 0.12, P.l, 6);
    }
    leg(m, [x * 0.4, -0.45, -0.7], [x * 0.55, -1.15, -1.3], [0.55, 0.65], 0.12, [x * 0.2, 0, 1], P, { toes: 3, claw: 0.6 });
  }
  for (const a of [-0.55, 0, 0.55]) {
    const q = (k: number): V3 => [Math.sin(a) * k * 2.2, -0.2 - k * 0.1, -2.1 - Math.cos(a) * k * 2];
    bone(m, [q(0), q(0.5), q(1)], 0.13, 0.04, 5, P.b, [0.5], 5);
    spike(m, q(1), q(1.25), 0.05, P.l);
  }
  for (const a of [-0.55, 0]) skin(m, (k) => [Math.sin(a) * k * 2.2, -0.2 - k * 0.1, -2.1 - Math.cos(a) * k * 2], (k) => [Math.sin(a + 0.55) * k * 2.2, -0.2 - k * 0.1, -2.1 - Math.cos(a + 0.55) * k * 2], [0, 0, 0.25], P, { n: 3, fine });
};

/** the frost moth: a wide, slow bomber that sheds ice mines from its belly */
const moth: Draw = (m, t, o) => {
  const P = ICE,
    fine = o.fine ?? 2,
    b = Math.sin(t * 2.6) * 0.34 + 0.18;
  trunk(m, [[0, -0.1, -2.3], [0, 0.05, -0.8], [0, 0.12, 0.5], [0, 0, 1.4]], (k) => 0.24 + 0.4 * Math.sin(0.3 + k * 2.5), P, { ribs: 8, n: 7, fine, blade: 0.4 });
  /* a ruff of ice spines behind the head */
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU;
    spike(m, [Math.cos(a) * 0.4, 0.05 + Math.sin(a) * 0.36, 1.25], [Math.cos(a) * 0.95, 0.05 + Math.sin(a) * 0.85, 0.75 + (i % 2) * 0.3], 0.09, P.b, 4);
  }
  const h = on(m, [0, 0.02, 1.45], [Math.sin(t * 0.9) * 0.12, -0.1, 1]);
  lathe(h, [0, 0, 0], [[-0.2, 0.3, 0.28], [0.25, 0.36, 0.32], [0.6, 0.16, 0.15]], 9, P.a, (_, j) => ({ dark: 0.1, lit: 0.42, det: fine && j % 2 ? seams(0.5) : undefined }));
  eyes(h, [[-0.24, 0.12, 0.42], [0.24, 0.12, 0.42], [-0.12, 0.24, 0.42], [0.12, 0.24, 0.42]], 0.07, t);
  jaws(h, [0, -0.06, 0.45], 3, 0.12, 0.45, 0.2, 0.05, P, -Math.PI / 2, 0);
  for (const x of [-1, 1]) {
    const an = (k: number): V3 => curve([[x * 0.14, 0.24, 0.3], [x * 0.6, 0.85, 0.85], [x * 1.15, 1, 1.7]], k);
    bone(h, [an(0), an(0.5), an(1)], 0.045, 0.02, 6, P.b, [], 5);
    if (fine) h.lines(Array.from({ length: 7 }, (_, i) => [add(an(0.25 + i * 0.11), [0, -0.2, 0.08]), an(0.25 + i * 0.11), add(an(0.25 + i * 0.11), [0, 0.2, 0.08])]), P.b, 1, 0.8);
    const W = (fore: boolean) => (a: number, r: number): V3 => {
        /* (a from the front edge to the back, r out from the shoulder) */
        const R = fore ? 4.7 - a * 1.7 + Math.sin(a * 9) * 0.16 : 3.1 - a * 0.5 + Math.sin(a * 10) * 0.16,
          g = fore ? mix(1.02, 0, a) : mix(0.05, -0.98, a),
          d = b * (fore ? 1 : 0.8),
          q = r * R;
        return [x * (0.35 + q * Math.cos(g) * Math.cos(d)), 0.25 + q * Math.cos(g) * Math.sin(d) - (fore ? 0 : 0.1), 0.45 + q * Math.sin(g) * 0.95];
      };
    for (const fore of [false, true]) {
      const w = W(fore),
        n = 4;
      for (let i = 0; i < n; i++) skin(m, (k) => w(i / n, k), (k) => w((i + 1) / n, k), [0, 0.06, 0], P, { n: 4, j: 2, fine, col: i % 2 ? P.k : P.a });
      for (let i = 0; i <= n; i++) {
        bone(m, [w(i / n, 0), w(i / n, 0.5), w(i / n, 1)], i ? 0.06 : 0.15, 0.03, 6, i ? P.b : P.a, i ? [] : [0.35, 0.65], 5);
        if (i < n) spike(m, w(i / n, 1), w(i / n, 1.14), 0.05, P.l);
      }
      /* the false eye on each wing: a lit ring with a dark middle */
      const c = w(0.45, 0.62),
        ring = (r: number) => Array.from({ length: 13 }, (_, i) => w(0.45 + Math.cos((i / 12) * TAU) * r * 0.85, 0.62 + Math.sin((i / 12) * TAU) * r));
      m.lines([ring(0.19), ring(0.1)], P.l, 1.6, 0.9, 0.2);
      m.glow(c, fore ? 1.5 : 1, P.l, 0.35 + 0.15 * Math.sin(t * 2.4));
    }
    engine(m, [x * 0.55, -0.1, -1.1], 0.22, P, t + x);
    leg(m, [x * 0.3, -0.25, 0.8], [x * 0.5, -0.95, 1.05], [0.45, 0.5], 0.07, [x, 0.4, 0], P, { toes: 2, claw: 0.3 });
  }
  /* the mines, frozen into its belly */
  for (let i = 0; i < 4; i++) {
    const z = 0.2 - i * 0.58,
      c: V3 = [0, -0.68 + i * 0.05, z];
    lathe(m, c, [[-0.24, 0.03, 0.03], [0, 0.23, 0.23], [0.24, 0.03, 0.03]], 6, P.b, () => ({ dark: 0.2, lit: 0.5 }));
    m.glow(c, 0.55, P.l, 0.35 + 0.2 * Math.sin(t * 3 + i));
  }
};

/** the shard: a needle of an interceptor, three blades of ice round one engine */
const shard: Draw = (m, t, o) => {
  const P = ICE,
    fine = o.fine ?? 2,
    op = o.open ?? 0.5 + 0.5 * Math.sin(t * 1.2);
  lathe(m, [0, 0, 0], [[-1.7, 0.3, 0.3], [-0.8, 0.46, 0.44], [0.4, 0.4, 0.38], [1.6, 0.24, 0.22], [2.9, 0.09, 0.09], [3.7, 0.02, 0.02]], 8, P.a, (i, j) => ({ dark: 0.08, lit: 0.4, det: fine && i < 3 ? (j % 2 ? louvres(0.15, 0.85, 0.2, 0.8, 3) : seams(0.5)) : undefined }));
  for (const z of [-1.2, -0.7, -0.2, 0.3, 0.8]) hoop(m, [0, 0, z], 0.5 - Math.abs(z + 0.5) * 0.08, 0.05, 0.06, 10, 0, z === -0.2 ? P.l : P.b, { lit: 0.5 });
  eyes(m, [[-0.17, 0.16, 1.9], [0.17, 0.16, 1.9], [0, 0.24, 1.75]], 0.055, t);
  const spin = Math.sin(t * 0.7) * 0.25;
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 2 + (i / 3) * TAU + spin,
      [c, s] = [Math.cos(a), Math.sin(a)],
      f = (r: number, z: number, w = 0): V3 => [c * r - s * w, s * r + c * w, z],
      sp = 0.25 + op * 0.55;
    /* each blade: an arm out from the ribs, then a long crystal swept forward */
    bone(m, [f(0.42, -0.7), f(1.1 + sp * 0.3, -0.95), f(1.65 + sp, -0.55)], 0.16, 0.1, 6, P.a, [0.4, 0.8], 6);
    pipe(m, [f(0.42, 0), f(1, -0.35), f(1.55 + sp, -0.45)], 0.045, P.s);
    const q = on(m, f(1.7 + sp, -1.2), add(f(1.15 + sp * 0.8, 3.2), f(1.7 + sp, -1.2), -1), a);
    blade(q, 4.2, 0.46, P.b);
    blade(on(q, [0, 0, 0.1], [0, 0, -1]), 1.5, 0.3, P.a);
    if (fine) q.lines([[[0, 0, 0.2], [0, 0, 3.4]]], P.l, 1.4, 0.9, 0.25);
    q.glow([0, 0, 3.6], 0.3, P.l, 0.3 + op * 0.4);
    for (const z of [0.4, 1.1, 1.8]) spike(q, [0, 0.3, z], [0, 0.78, z - 0.5], 0.07, P.s, 4);
    skin(m, (k) => f(mix(0.4, 1.6 + sp, k), mix(-0.9, -0.7, k)), (k) => f(mix(0.34, 1.6 + sp, k), mix(-1.6, -1.6, k)), [0, 0, 0.2], P, { n: 3, fine });
  }
  engine(m, [0, 0, -1.8], 0.36, P, t);
};

/** the burrower: a mine that lies under the sand, then throws itself open */
const burrower: Draw = (m, t, o) => {
  const P = SAND,
    fine = o.fine ?? 2,
    op = o.open ?? Math.max(0, Math.min(1, 0.5 + Math.sin(t * 1.1) * 0.9));
  /* the ring of sand it has pushed up */
  for (let i = 0; i < 16; i++) {
    const g = (j: number, r: number, h: number): V3 => [Math.cos((j / 16) * TAU) * r, h * (0.8 + 0.4 * Math.sin(j * 2.4)), Math.sin((j / 16) * TAU) * r];
    m.face([g(i, 2.6, 0), g(i + 1, 2.6, 0), g(i + 1, 1.75, 0.55), g(i, 1.75, 0.55)], [0, -1, 0], '#d98a3a', { dark: 0.08, lit: 0.3 });
    m.face([g(i, 1.75, 0.55), g(i + 1, 1.75, 0.55), g(i + 1, 1.3, 0.1), g(i, 1.3, 0.1)], [0, -2, 0], '#d98a3a', { dark: 0.05, lit: 0.16, two: true });
  }
  const s = on(m, [0, 0.2 + op * 0.45, 0], [Math.sin(t * 1.7) * 0.05, 1, Math.cos(t * 1.4) * 0.05], t * 0.25);
  lathe(s, [0, 0, 0], [[-0.8, 0.4, 0.4], [-0.2, 0.95, 0.95], [0.3, 1.05, 1.05], [0.62, 0.86, 0.86]], 12, P.a, (_, j) => ({ dark: 0.08, lit: 0.38, det: fine ? (j % 2 ? louvres(0.15, 0.85, 0.2, 0.8, 3) : seams(0.5)) : undefined }));
  hoop(s, [0, 0, 0.62], 0.86, 0.1, 0.1, 12, 0, P.b, { lit: 0.5 });
  organ(s, [0, 0, 0.72], [0.52, 0.52, 0.55], 0, P, t, 3 + op * 6);
  s.glow([0, 0, 1], 0.7 + op * 0.4, P.l, 0.25 + op * 0.55);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU,
      [c, q] = [Math.cos(a), Math.sin(a)],
      J = (r: number, z: number): V3 => [c * r, q * r, z],
      p = [J(0.92, 0.55), J(1.15 + op * 0.75, 1.2), J(0.75 + op * 1.45, 1.95 - op * 0.25)];
    bone(s, p, 0.17, 0.09, 6, i % 2 ? P.b : P.a, [0.4, 0.75], 6);
    spike(s, p[2], J(0.12 + op * 1.75, 2.45 + op * 0.05), 0.1, P.l);
    if (fine) for (const k of [0.4, 0.7]) spike(s, curve(p, k), add(curve(p, k), [-c * 0.36, -q * 0.36, 0.1]), 0.05, P.s, 4);
    const a2 = a + TAU / 6,
      e = (r: number, z: number): V3 => [Math.cos(a2) * r, Math.sin(a2) * r, z],
      p2 = [e(0.92, 0.55), e(1.15 + op * 0.75, 1.2), e(0.75 + op * 1.45, 1.95 - op * 0.25)];
    if (op > 0.1) skin(s, (k) => curve(p, k * 0.72), (k) => curve(p2, k * 0.72), [0, 0, -0.15], P, { n: 3, fine });
  }
};

/** the creeper: it hangs from the roof of the ice caves and lets go as you pass */
const creeper: Draw = (m, t, o) => {
  const P = ICE,
    fine = o.fine ?? 2,
    op = o.open ?? 0.5 + 0.5 * Math.sin(t * 1.1),
    y = 2.3 - op * 0.3;
  /* the ice it's holding on to (until it lets go) */
  if (!o.torn) for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU,
      r = 1.2 + (i % 3) * 0.75;
    m.tube([Math.cos(a) * r, 4.6, Math.sin(a) * r], [Math.cos(a) * r * 1.02, 4.6 - 0.9 - ((i * 5) % 4) * 0.4, Math.sin(a) * r * 1.02], 0.34, 0.03, 6, P.b, { dark: 0.12, lit: 0.4 });
  }
  if (!o.torn) m.box([-2.9, 2.9, -2.9, 2.9], 4.55, 4.85, P.b, { dark: 0.07, lit: 0.22 }, {});
  trunk(m, [[0, y + 0.5, -1.4], [0, y + 0.2, -0.3], [0, y, 0.8], [0, y - 0.15, 1.5]], (k) => 0.4 + 0.3 * Math.sin(k * 3), P, { ribs: 6, n: 6, fine, blade: 0.5 });
  organ(m, [0, y - 0.35, 0], [0.5, 0.45, 0.75], 3, P, t);
  for (const x of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const z = 1.05 - i * 0.68;
      leg(m, [x * 0.45, y + 0.1, z], [x * (1.65 + (i % 2) * 0.35), 4.5, z * 1.5 + Math.sin(t * 1.5 + i * 2) * 0.05], [1.15, 1.65], 0.13, [x, -0.35, 0], P, { toes: 0 });
    }
  const h = on(m, [0, y - 0.18, 1.45], [Math.sin(t * 0.9) * 0.2, -0.5, 1]);
  lathe(h, [0, 0, 0], [[-0.2, 0.36, 0.33], [0.35, 0.42, 0.34], [0.8, 0.2, 0.18]], 9, P.a, (_, j) => ({ dark: 0.1, lit: 0.42, det: fine && j % 2 ? louvres(0.2, 0.8, 0.2, 0.8, 2) : undefined }));
  eyes(h, [-1, 1].flatMap((x) => [0, 1, 2].map((i): V3 => [x * (0.1 + i * 0.12), 0.26 - i * 0.06, 0.66 - i * 0.12])), 0.06, t);
  jaws(h, [0, -0.06, 0.6], 4, 0.2, 0.85, 0.15 + op * 0.6, 0.09, P, Math.PI / 4, fine);
  for (const x of [-1, 1]) {
    bone(m, [[x * 0.5, y - 0.1, 1.1], [x * 1, y - 0.7, 1.5], [x * (0.5 + op * 0.4), y - 1.15, 2.2]], 0.17, 0.09, 6, P.a, [0.5], 6);
    blade(on(m, [x * (0.5 + op * 0.4), y - 1.15, 2.2], [-x * 0.25, -0.5, 1]), 1.3, 0.24, P.l);
  }
  tail(m, [[0, y + 0.5, -1.3], [0, y + 0.1, -2.1], [0, y - 0.9, -2.5], [0, y - 1.7, -2]], 0.26, 0.08, 8, t, P, 0.4, (s) => gun(s, [0, 0, 0], 0.7, 0.08, P));
};

/** how many rings of the worm show when it rears out of the sand, and how many it has from jaws to tail */
export const WORM_N = 28,
  WORM_ALL = 46;
/** the giant worm, along any path: head(0) to tail(1), its jaws and its throat, and the armour it still has */
export function drawGiantWorm(m: Solid, path: (k: number) => V3, t: number, o: { open?: number; fine?: number; bare?: (i: number) => boolean; whole?: boolean; /** segments under the sand, and whether its head's out */ skip?: (i: number) => boolean; head?: boolean } = {}) {
  const P = SAND,
    fine = o.fine ?? 2,
    op = o.open ?? 0.3,
    /* (whole: right down to its tail; otherwise the rest of it is still under the sand) */
    N = o.whole ? WORM_ALL : WORM_N,
    R = (i: number) => 2.75 * (o.whole ? 1 - (i / N) ** 2.2 * 0.86 : 1 - (i / N) * 0.5) * (1 + Math.sin(t * 2.4 - i * 0.6) * 0.012);
  for (let i = N - 1; i >= 0; i--) {
    if (o.skip?.(i)) continue;
    const a = path((i + 1) / N),
      b = path(i / N),
      len = Math.hypot(...add(b, a, -1)),
      s = on(m, a, add(b, a, -1)),
      r = R(i),
      hide = i % 2 ? P.a : P.k,
      off = o.bare?.(i);
    /* hide between the rings, lit from inside where it stretches; then a plated ring flaring back over the next one */
    lathe(s, [0, 0, 0], [[-0.1, r * 0.84, r * 0.84], [len * 0.62, r * 0.9, r * 0.9]], 14, P.k, (_, j) => ({ dark: off ? 0.2 : 0.07, lit: 0.2, det: fine && j % 2 ? (q) => [[q(0, 0.3), q(0.5, 0.5), q(1, 0.3)]] : undefined }));
    if (off) s.glow([0, 0, len * 0.3], r * 1.6, P.l, 0.3);
    else {
      lathe(s, [0, 0, 0], [[len * 0.08, r * 1.1, r * 1.1], [len * 0.72, r * 1.02, r * 1.02], [len * 1.06, r * 0.86, r * 0.86]], 14, hide, (q, j) => ({ dark: 0.1, lit: 0.42, two: q === 0, det: fine && q === 0 ? (j % 3 === 0 ? louvres(0.15, 0.85, 0.2, 0.8, 3) : seams(0.5)) : undefined }));
      for (let j = 0; j < 7; j++) {
        /* (bony studs round each ring, tallest along its back) */
        const g = (j / 7) * TAU + Math.PI / 2,
          h = j ? 0.24 : 0.62;
        spike(s, [Math.cos(g) * r * 1.02, Math.sin(g) * r * 1.02, len * 0.5], [Math.cos(g) * r * (1.05 + h), Math.sin(g) * r * (1.05 + h), len * 0.5 - r * (j ? 0.2 : 0.42)], r * (j ? 0.08 : 0.14), j ? P.b : P.s);
      }
      for (const x of [-1, 1]) if (i % 2 === 0) s.glow([x * r * 1.02, -r * 0.2, len * 0.15], r * 0.5, P.l, 0.35 + 0.15 * Math.sin(t * 3 - i * 0.5));
    }
  }
  if (o.whole && !o.skip?.(N - 1)) {
    /* the tail: a long barb with four hooked fins, and skin between them */
    const q = on(m, path(1), add(path(1), path(1 - 1 / N), -1)),
      r = R(N - 1);
    lathe(q, [0, 0, 0], [[-0.3, r * 1.05, r * 1.05], [1.4, r * 0.7, r * 0.7], [3, r * 0.4, r * 0.4]], 10, P.a, () => ({ lit: 0.44 }));
    spike(q, [0, 0, 2.8], [0, 0, 7], r * 0.45, P.l, 6);
    const F = (i: number): V3[] => {
      const g = Math.PI / 4 + (i / 4) * TAU,
        J = (w: number, z: number): V3 => [Math.cos(g) * w, Math.sin(g) * w, z];
      return [J(r * 0.6, 0.6), J(1.7, 2.2), J(2.3, 4.6)];
    };
    for (let i = 0; i < 4; i++) {
      bone(q, F(i), 0.2, 0.08, 6, P.b, [0.5], 6);
      spike(q, F(i)[2], add(F(i)[2], [F(i)[2][0] * 0.05, F(i)[2][1] * 0.05, 1.5]), 0.1, P.l);
      skin(q, (k) => curve(F(i), k), (k) => curve(F((i + 1) % 4), k), [0, 0, 0], P, { n: 3, fine });
    }
  }
  if (o.head === false) return;
  const h = on(m, path(0), add(path(0), path(0.035), -1)),
    r = 2.95;
  /* pipes of sinew down its cheeks */
  for (const g of [0.35, 1.2, 1.95, 2.8, 3.6, 5.8]) {
    const f = (q: number, z: number): V3 => [Math.cos(g) * q, Math.sin(g) * q, z];
    pipe(h, [f(r * 1.12, 0.5), f(r * 1.2, -0.8), f(r * 1.1, -2.2)], 0.14, P.b);
  }
  lathe(h, [0, 0, 0], [[-0.6, r * 1, r * 1], [0.3, r * 1.12, r * 1.12], [1, r * 1.04, r * 1.04]], 16, P.a, (_, j) => ({ dark: 0.1, lit: 0.44, det: fine ? (j % 2 ? louvres(0.15, 0.85, 0.2, 0.8, 3) : seams(0.5)) : undefined }));
  hoop(h, [0, 0, 1], r * 0.98, 0.2, 0.2, 18, 0, P.b, { lit: 0.5 });
  /* the throat, ribbed, and three rings of teeth grinding against each other down it */
  const n = 16,
    Q = (i: number, q: number, z: number): V3 => [Math.cos((i / n) * TAU) * q, Math.sin((i / n) * TAU) * q, z];
  for (const [z0, z1, q0, q1] of [[1, -0.4, r * 0.93, r * 0.72], [-0.4, -2, r * 0.72, r * 0.44]]) for (let i = 0; i < n; i++) h.face([Q(i, q0, z0), Q(i + 1, q0, z0), Q(i + 1, q1, z1), Q(i, q1, z1)], [0, 0, (z0 + z1) / 2], P.k, { dark: 0.09, lit: 0.18, two: true, det: fine ? louvres(0.05, 0.95, 0.2, 0.8, 3) : undefined });
  h.face(Array.from({ length: n }, (_, i) => Q(i, r * 0.46, -2)), [0, 0, -4], P.l, { dark: 0.42, lit: 0 });
  h.glow([0, 0, -1.4], 4 + op * 3, P.l, 0.5 + op * 0.35);
  for (const [q, z, c, w, col] of [[r * 0.9, 0.85, 18, 0.35, P.s], [r * 0.72, -0.35, 14, -0.6, P.b], [r * 0.52, -1.4, 10, 0.9, P.l]] as const) {
    hoop(h, [0, 0, z], q, 0.13, 0.13, 16, 0, P.a, { lit: 0.46 });
    for (let i = 0; i < c; i++) {
      const g = (i / c) * TAU + t * w * (1 + op),
        f = (R2: number, zz: number): V3 => [Math.cos(g) * R2, Math.sin(g) * R2, zz];
      h.tube(f(q, z), f(q * 0.78, z + 0.3), 0.17, 0.13, 5, P.b, { lit: 0.5 });
      spike(h, f(q * 0.78, z + 0.3), f(q * (0.5 + op * 0.12), z + 0.62), 0.13, col);
    }
  }
  /* four great mandibles, with skin between them when they spread */
  const M = (i: number, a: number) => {
    const g = Math.PI / 4 + (i / 4) * TAU + a,
      J = (q: number, z: number): V3 => [Math.cos(g) * q, Math.sin(g) * q, z];
    return [J(r * 1.05, 0.4), J(r * (1.2 + op * 0.4), 2), J(r * (0.95 + op * 0.75), 3.7), J(r * (0.34 + op * 1.05), 5.1)];
  };
  for (let i = 0; i < 4; i++) {
    const p = M(i, 0);
    bone(h, p.slice(0, 3), 0.62, 0.36, 8, P.a, [0.35, 0.7], 8);
    spike(h, p[2], p[3], 0.36, P.l, 6);
    if (fine) for (const k of [0.3, 0.5, 0.7, 0.9]) {
      const c = curve(p.slice(0, 3), k);
      spike(h, c, [c[0] * 0.72, c[1] * 0.72, c[2] + 0.35], 0.15, P.s);
      spike(h, c, [c[0] * 1.22, c[1] * 1.22, c[2] - 0.6], 0.15, P.b);
    }
    const p2 = M((i + 1) % 4, 0),
      mid = (k: number) => {
        const a = curve(p, k),
          b = curve(p2, k),
          d = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1,
          q = Math.hypot(a[0], a[1]) * (0.98 - k * 0.2);
        return [((a[0] + b[0]) / d) * q, ((a[1] + b[1]) / d) * q, a[2] - k * 0.9] as V3;
      };
    for (const e of [p, p2]) skin(h, (k) => curve(e, k * 0.6), (k) => mid(k * 0.6), [0, 0, -0.2], P, { n: 3, fine });
  }
  /* its eyes: small, many, and all round */
  eyes(h, Array.from({ length: 12 }, (_, i): V3 => {
    const g = (i / 12) * TAU + 0.13 + (i % 3) * 0.12;
    return [Math.cos(g) * r * 1.13, Math.sin(g) * r * 1.13, 0.75 - (i % 2) * 0.4];
  }), 0.14, t);
}
/** the worm, reared out of the sand it broke through */
const sandworm: Draw = (m, t, o) => {
  const op = o.open ?? Math.max(0, Math.min(1, 0.4 + Math.sin(t * 0.8) * 0.8)),
    path = (k: number): V3 => {
      const u = 1 - k;
      return curve([[0, -1.5, -8.2], [Math.sin(t * 0.7) * 0.5, 5, -9.5], [Math.sin(t * 0.7 + 0.6) * 1.4, 14, -7.5], [Math.sin(t * 0.7 + 1.2) * 2.4, 17.6 + op, 1], [Math.sin(t * 0.7 + 1.8) * 3, 13.6 + op * 1.4, 9 + op * 2]], u);
    };
  for (const [r0, h0, r1, h1] of [[13, 0, 7.6, 0.7], [7.6, 0.7, 4.6, 2.1], [4.6, 2.1, 3, 0.3]])
    for (let i = 0; i < 22; i++) {
      const g = (j: number, r: number, h: number): V3 => [Math.cos((j / 22) * TAU) * r * (1 + 0.07 * Math.sin(j * 5)), h * (0.75 + 0.4 * Math.sin((j % 22) * 2.1)), -8 + Math.sin((j / 22) * TAU) * r * (1 + 0.07 * Math.cos(j * 3))];
      m.face([g(i, r0, h0), g(i + 1, r0, h0), g(i + 1, r1, h1), g(i, r1, h1)], [0, -6, -8], '#d98a3a', { dark: 0.07, lit: 0.28, two: r0 < 5, det: (q) => [[q(0, 0.4), q(1, 0.55)]] });
    }
  /* (sand still pouring off it) */
  for (let i = 0; i < 16; i++) {
    const k = (t * 0.45 + i / 16) % 1,
      a = i * 2.4;
    m.glow([Math.cos(a) * (3.4 + k * 2), 9 * (1 - k) * (0.4 + (i % 4) * 0.2), -8.5 + Math.sin(a) * (3.4 + k * 2)], 0.7, '#e6b878', 0.4 * (1 - k));
  }
  drawGiantWorm(m, path, t, { open: op, fine: o.fine });
};

/** the whole worm on the move: it swims over the dunes in long humps, throwing up sand wherever its belly comes down */
const wormRun: Draw = (m, t, o) => {
  const L = 74,
    op = o.open ?? Math.max(0, Math.min(1, 0.25 + Math.sin(t * 0.8) * 0.6)),
    /* (how far off the sand each part of it is, 0 where it's touching: the humps stay put on the ground as it passes over them) */
    up = (d: number) => 0.5 - 0.5 * Math.cos((d / 27) * TAU - t * 1.5),
    path = (k: number): V3 => {
      const d = k * L,
        tall = 7.5 * (1 - k * 0.55),
        thick = 2.75 * (1 - k ** 2.2 * 0.86);
      return [Math.sin(d * 0.085 - t * 0.5) * 3.2 * Math.min(1, 0.3 + k * 2), thick * 0.86 + up(d) * tall + Math.max(0, 1 - k * 7) * 2.4, 32 - d];
    };
  for (let i = 0; i < 24; i++) {
    /* the furrow it leaves, and the sand it throws up */
    const k = i / 23,
      down = 1 - up(k * L),
      p = path(k),
      w = 2.75 * (1 - k ** 2.2 * 0.86);
    if (down < 0.55) continue;
    for (const x of [-1, 1]) {
      const h = (down - 0.45) * 3;
      m.face([[p[0] + x * w * 0.95, 0, p[2] - 2], [p[0] + x * w * 0.95, 0, p[2] + 2], [p[0] + x * w * 1.5, h, p[2] + 0.6], [p[0] + x * w * 1.6, h * 0.8, p[2] - 1.2]], [p[0], 0, p[2]], '#d98a3a', { dark: 0.08, lit: 0.3, two: true });
      m.face([[p[0] + x * w * 2.3, 0, p[2] - 2.4], [p[0] + x * w * 2.2, 0, p[2] + 2.2], [p[0] + x * w * 1.5, h, p[2] + 0.6], [p[0] + x * w * 1.6, h * 0.8, p[2] - 1.2]], [p[0], 0, p[2]], '#d98a3a', { dark: 0.08, lit: 0.3, two: true });
      const q = (t * 0.9 + i * 0.37) % 1;
      m.glow([p[0] + x * w * (1.4 + q), h + Math.sin(q * Math.PI) * 2.4, p[2] - q * 3], 0.8, '#e6b878', 0.4 * (1 - q));
    }
  }
  drawGiantWorm(m, path, t, { open: op, fine: o.fine, whole: true });
};

/** every one of them: how to draw it, metres to each of its units, and what it is */
export const XENO: Record<string, { draw: Draw; k: number; col: string; air?: boolean }> = {
  stalker: { draw: WALKERS.stalker, k: 1.7, col: '#ff2a75' },
  crestguard: { draw: WALKERS.guard, k: 2.1, col: '#ff2a75' },
  spitter: { draw: WALKERS.spitter, k: 2.1, col: '#ff2a75' },
  lamprey: { draw: WALKERS.lamprey, k: 1.1, col: '#ff2a75' },
  brood: { draw: WALKERS.pods, k: 1.9, col: '#ff2a75' },
  hivequeen: { draw: queen, k: 8, col: '#ff2a75' },
  skiff: { draw: skiff, k: 1.3, col: SAND.a },
  trike: { draw: trike, k: 1.5, col: SAND.a },
  barge: { draw: barge, k: 2, col: SAND.a },
  burrower: { draw: burrower, k: 1.5, col: SAND.a },
  sandwasp: { draw: wasp, k: 1.6, col: SAND.a, air: true },
  carrion: { draw: vulture, k: 1.9, col: SAND.a, air: true },
  sandworm: { draw: sandworm, k: 7, col: SAND.a },
  sandwormrun: { draw: wormRun, k: 7, col: SAND.a },
  frostfang: { draw: fang, k: 1.3, col: ICE.a },
  icecrawler: { draw: crawler, k: 1.6, col: ICE.a },
  icebreaker: { draw: breaker, k: 2.4, col: ICE.a },
  whiteout: { draw: drawYeti, k: 8, col: ICE.a },
  creeper: { draw: creeper, k: 1.6, col: ICE.a, air: true },
  frostmoth: { draw: moth, k: 1.9, col: ICE.a, air: true },
  shard: { draw: shard, k: 1.6, col: ICE.a, air: true },
};
/* (joints and clamps in each world's own metal, warm on the sand and cold on the ice) */
for (const x of Object.values(XENO)) {
  const draw = x.draw,
    metal = [HIVE, SAND, ICE].find((p) => p.a === x.col)!.s;
  x.draw = (m, t, o) => {
    const was = joint.col;
    joint.col = metal;
    draw(m, t, o);
    joint.col = was;
  };
}
