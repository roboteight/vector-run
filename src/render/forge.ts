/* The big machines' parts, shared by the bosses built from them (bossHydra, brood, elephant): hulls through sections, armoured limbs, wings, joints,
   engines, guns, missile boxes and reactors. In a frame of its own each faces +z, with y up. */
import type { V3 } from '../types';
import { hoop, lathe } from './mothership';
import { dets, louvres, seams, type Det, type Look, type Solid } from './solid';
import { add, lerp, on, TAU } from './xeno';

export const STEEL = '#aab4cc',
  DARK = '#5d6a86',
  HEAT = '#ff8a3d',
  RED = '#ff3b4d';
export type Sec = [z: number, w: number, y0: number, y1: number];

/** a hull through eight-sided sections: [z, half width, bottom, top] */
export function loft(m: Solid, S: Sec[], col: string, o: { c?: number; x?: number; look?: Look; side?: Det; top?: Det } = {}) {
  const c = o.c ?? 0.42,
    x = o.x ?? 0,
    pt = (i: number, j: number): V3 => {
      const [z, w, a, b] = S[i],
        cy = ((b - a) / 2) * Math.min(0.9, c * 1.2),
        q = [[w * (1 - c), a], [w, a + cy], [w, b - cy], [w * (1 - c), b], [-w * (1 - c), b], [-w, b - cy], [-w, a + cy], [-w * (1 - c), a]][j % 8];
      return [x + q[0], q[1], z];
    },
    mid = (i: number): V3 => [x, (S[i][2] + S[i][3]) / 2, S[i][0]];
  for (let i = 0; i + 1 < S.length; i++) {
    const cen = lerp(mid(i), mid(i + 1), 0.5);
    for (let j = 0; j < 8; j++)
      m.face([pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)], cen, col, { dark: 0.08, lit: 0.36, ...o.look, det: j === 1 || j === 5 ? (o.side ?? (i % 2 ? louvres(0.15, 0.85, 0.2, 0.8, 4) : seams(0.33, 0.66))) : j === 3 ? (o.top ?? seams(0.5)) : undefined });
  }
  for (const i of [0, S.length - 1]) m.face(Array.from({ length: 8 }, (_, j) => pt(i, j)), add(mid(i), [0, 0, i ? -1 : 1]), col, { dark: 0.08, lit: 0.3, ...o.look });
}
/** an armoured limb from p to q: a loft along it, thickest a third of the way down */
export function limb(m: Solid, p: V3, q: V3, w0: number, w1: number, col: string) {
  const v = add(q, p, -1),
    L = Math.hypot(...v);
  loft(on(m, p, v), [[0, w0 * 0.7, -w0 * 0.7, w0 * 0.7], [L * 0.3, w0, -w0, w0], [L * 0.82, w1, -w1, w1], [L, w1 * 0.7, -w1 * 0.7, w1 * 0.7]], col);
}
/** a wing: root front, root back, tip back, tip front */
export function wing(m: Solid, q: [V3, V3, V3, V3], th: number, col: string, det?: Det) {
  const t = [th, th, th * 0.35, th * 0.35],
    U = q.map((p, i): V3 => [p[0], p[1] + t[i] / 2, p[2]]),
    D = q.map((p, i): V3 => [p[0], p[1] - t[i] / 2, p[2]]),
    cen = lerp(lerp(q[0], q[2], 0.5), lerp(q[1], q[3], 0.5), 0.5),
    o = { dark: 0.08, lit: 0.36 };
  m.face(U, cen, col, { ...o, det: det ?? dets(seams(0.3, 0.6), louvres(0.35, 0.85, 0.15, 0.4, 3)) });
  m.face(D, cen, col, o);
  for (let i = 0; i < 4; i++) m.face([D[i], D[(i + 1) % 4], U[(i + 1) % 4], U[i]], cen, col, o);
}
/** where a two-part leg's knee is */
export function knee(hip: V3, foot: V3, a: number, b: number, bend: V3): V3 {
  const v = add(foot, hip, -1),
    d = Math.min(a + b - 0.01, Math.hypot(...v)),
    n = v.map((x) => x / (Math.hypot(...v) || 1)) as V3,
    k = (a * a - b * b + d * d) / (2 * d),
    h = Math.sqrt(Math.max(0, a * a - k * k)),
    dot = bend[0] * n[0] + bend[1] * n[1] + bend[2] * n[2],
    p = add(bend, n, -dot),
    L = Math.hypot(...p) || 1;
  return add(add(hip, n, k), p, h / L);
}
export function drum(m: Solid, c: V3, d: V3, r: number, w: number, col: string, lamp?: string) {
  const s = on(m, c, d);
  s.tube([0, 0, -w], [0, 0, w], r, r, 12, col, { lit: 0.46 });
  for (const z of [-w, w]) hoop(s, [0, 0, z], r * 0.82, r * 0.12, r * 0.1, 12, 0, STEEL, { lit: 0.5 });
  if (lamp) for (const k of [-1, 1]) s.tube([0, 0, k * w], [0, 0, k * (w + r * 0.18)], r * 0.42, r * 0.34, 8, lamp, { dark: 0.3, lit: 0.42 });
}
export function jet(m: Solid, c: V3, r: number, len: number, t: number) {
  m.tube(c, [c[0], c[1], c[2] - len], r, r * 0.8, 12, STEEL, { lit: 0.44 });
  hoop(m, [c[0], c[1], c[2] - len], r * 0.8, r * 0.14, r * 0.12, 12, 0, DARK, { lit: 0.5 });
  m.glow([c[0], c[1], c[2] - len - r * 0.2], r * 2.1, HEAT, 0.6 + 0.15 * Math.sin(t * 9 + c[0]));
}
/** barrels round an axis, pointing along d */
export function gat(m: Solid, c: V3, d: V3, n: number, len: number, r: number, t: number, col: string) {
  const s = on(m, c, d);
  s.tube([0, 0, -r * 1.6], [0, 0, r * 1.4], r * 1.5, r * 1.3, 10, col, { lit: 0.42 });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + t * 5,
      q: V3 = [Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75, r];
    s.tube(q, [q[0], q[1], len], r * 0.26, r * 0.22, 6, STEEL, { lit: 0.52 });
  }
  for (const k of [0.45, 0.88]) hoop(s, [0, 0, len * k], r * 1.05, r * 0.16, r * 0.14, 10, 0, DARK, { lit: 0.5 });
  s.glow([0, 0, len], r * 1.6, HEAT, 0.35);
}
/** a railgun: two rails with lit coils between them */
export function rail(m: Solid, c: V3, d: V3, len: number, r: number, t: number, col: string) {
  const s = on(m, c, d);
  loft(s, [[-r * 2, r * 1.2, -r * 1.2, r * 1.2], [r * 2, r * 1.5, -r * 1.4, r * 1.4], [r * 3, r, -r, r]], col);
  for (const x of [-1, 1]) loft(s, [[r * 2, r * 0.35, -r * 0.7, r * 0.7], [len, r * 0.22, -r * 0.4, r * 0.4]], STEEL, { x: x * r * 0.75 });
  for (let i = 0; i < 6; i++) {
    const z = r * 3.4 + ((len - r * 4) * i) / 5;
    hoop(s, [0, 0, z], r * 0.62, r * 0.16, r * 0.12, 8, 0, HEAT, { dark: 0.3, lit: 0.4 });
    s.glow([0, 0, z], r * 1.2, HEAT, 0.12 + 0.35 * Math.max(0, Math.sin(t * 4 - i * 0.8)));
  }
  s.glow([0, 0, len], r * 2, HEAT, 0.45);
}
/** a box of missile tubes facing +z */
export function rack(m: Solid, c: V3, w: number, h: number, l: number, nx: number, ny: number, col: string) {
  m.box([c[0] - w, c[0] + w, c[2] - l, c[2] + l], c[1] - h, c[1] + h, col, { lit: 0.4 }, { left: louvres(0.15, 0.85, 0.2, 0.8, 4), right: louvres(0.15, 0.85, 0.2, 0.8, 4), top: seams(0.33, 0.66) });
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const p: V3 = [c[0] + ((i + 0.5) / nx - 0.5) * w * 1.8, c[1] + ((j + 0.5) / ny - 0.5) * h * 1.8, c[2] + l],
        r = Math.min(w / nx, h / ny) * 0.72;
      m.tube(add(p, [0, 0, -0.1]), add(p, [0, 0, 0.12]), r, r, 8, STEEL, { lit: 0.5 });
      m.tube(p, add(p, [0, 0, r * 1.5]), r * 0.62, 0.03, 6, RED, { dark: 0.3, lit: 0.4 });
    }
}
/** a gun turret on a deck */
export function turret(m: Solid, c: V3, k: number, a: number, col: string) {
  m.tube(c, add(c, [0, k * 0.3, 0]), k * 0.9, k * 0.8, 10, DARK, { lit: 0.46 });
  const s = m.sub((p) => [c[0] + (p[0] * Math.cos(a) + p[2] * Math.sin(a)) * k, c[1] + p[1] * k, c[2] + (p[2] * Math.cos(a) - p[0] * Math.sin(a)) * k]);
  loft(s, [[-0.8, 0.6, 0.3, 0.9], [0, 0.75, 0.3, 1.05], [0.8, 0.45, 0.35, 0.8]], col);
  for (const x of [-0.22, 0.22]) s.tube([x, 0.6, 0.7], [x, 0.62, 2.1], 0.11, 0.09, 6, STEEL, { lit: 0.54 });
}
/** a reactor behind bars, glowing */
export function reactor(m: Solid, c: V3, d: V3, r: number, t: number) {
  const s = on(m, c, d);
  lathe(s, [0, 0, 0], [[-r * 0.3, r * 0.9, r * 0.9], [r * 0.2, r * 0.8, r * 0.8], [r * 0.5, r * 0.4, r * 0.4]], 10, HEAT, () => ({ dark: 0.35, lit: 0.45 }));
  hoop(s, [0, 0, 0.1], r * 1.08, r * 0.16, r * 0.25, 12, 0, STEEL, { lit: 0.5 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    s.tube([Math.cos(a) * r, Math.sin(a) * r, r * 0.25], [Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3, r * 0.62], r * 0.07, r * 0.07, 5, STEEL, { lit: 0.5 });
  }
  s.glow([0, 0, r * 0.5], r * 2.2, HEAT, 0.5 + 0.12 * Math.sin(t * 4));
}
/** one of its little drones, parked or hung up */
export function drone(m: Solid, c: V3, k: number, col = '#9dffd2', col2 = '#2dff9e') {
  const s = m.sub((p) => [c[0] + p[0] * k, c[1] + p[1] * k, c[2] + p[2] * k]);
  loft(s, [[-0.9, 0.25, -0.15, 0.2], [0, 0.32, -0.2, 0.28], [1.1, 0.08, -0.05, 0.08]], col);
  for (const x of [-1, 1]) wing(s, [[x * 0.25, 0, 0.5], [x * 0.25, 0, -0.6], [x * 1.1, 0.1, -0.9], [x * 1.1, 0.1, -0.5]], 0.08, col2);
  s.glow([0, 0, -0.95], 0.4, HEAT, 0.5);
}
