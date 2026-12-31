/* The Matriarch, from Chris's model: what lives at the heart of the mothership. A ribbed body with a reactor burning in its throat,
   four jaws round it, wings of skin stretched over bone, and the carriers' young racked in its belly. Drawn in the model's own units
   (its mouth toward +z); MA of the game's metres to each, about 230 m from wingtip to wingtip. */
import type { V3 } from '../types';
import { JAW_ANG, jawPt, jawSwing, STING, tailAt } from '../game/arkShape';
import { hoop, joint, lathe, pipe, windows } from './mothership';
import { dets, louvres, piping, seams, type Look, type Solid } from './solid';

export const MA = 3.6;
export const MATRON_COL = '#ff2a75';
const FLESH = MATRON_COL,
  BONE = '#a95cff',
  STEEL = '#a9a2c4',
  LIT = '#ffb13d',
  CORE = '#ffd23d',
  SKIN = '#7a1cff';
const TAU = Math.PI * 2,
  mix = (a: number, b: number, k: number) => a + (b - a) * k,
  lerp = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
/** a smooth curve through some points, k from 0 to 1 */
export function curve(p: V3[], k: number): V3 {
  const u = Math.max(0, Math.min(0.9999, k)) * (p.length - 1),
    i = Math.floor(u),
    f = u - i,
    g = (n: number) => p[Math.max(0, Math.min(p.length - 1, n))],
    [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
  return b.map((_, x) => 0.5 * (2 * b[x] + (c[x] - a[x]) * f + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * f * f + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * f * f * f)) as V3;
}
/** a bone along a curve, thinning from r0 to r1, with a knuckle at each joint */
export function bone(m: Solid, p: V3[], r0: number, r1: number, n: number, col: string, joints: number[] = [], sides = 7) {
  const at = (k: number) => curve(p, k);
  for (let i = 0; i < n; i++) m.tube(at(i / n), at((i + 1) / n), mix(r0, r1, i / n), mix(r0, r1, (i + 1) / n), sides, col, { lit: 0.48 });
  for (const j of joints) m.tube(at(j - 0.02), at(j + 0.02), mix(r0, r1, j) * 1.5, mix(r0, r1, j) * 1.5, 8, joint.col, { lit: 0.52 });
}
export const spike = (m: Solid, p: V3, q: V3, r: number, col = STEEL, n = 5) => m.tube(p, q, r, 0.02, n, col, { lit: 0.54 });

export interface Matron {
  /** its armour on (1) or shot away (0) */
  armour: number;
  /** its jaws: 0 closed round its throat, 1 wide open */
  jaws: number;
  /** the beam building in its throat, and firing */
  charge?: number;
  fire?: number;
  /** its wings: 0 spread, 1 folded back along its body */
  fold?: number;
  fine?: number;
  /** (in its fight) the weapons it still has, and the ones just hit (game/arkShape.ts) */
  has?: (i: number) => boolean;
  lit?: (i: number) => boolean;
}

function wing(m: Solid, s: 1 | -1, t: number, o: Matron, fine: number) {
  const f = o.fold ?? 0,
    flap = Math.sin(t * 1.1) * 0.07 + f * 0.3,
    /* (hinged at the shoulder: it beats up and down, and sweeps back as it folds) */
    H = (p: V3): V3 => {
      const x = p[0] * Math.cos(flap) - p[1] * Math.sin(flap),
        y = p[0] * Math.sin(flap) + p[1] * Math.cos(flap),
        a = f * 1.05;
      return [s * (3.4 + x * Math.cos(a) + p[2] * Math.sin(a) * 0.35), 1.6 + y, 2.2 + p[2] * Math.cos(a) - x * Math.sin(a)];
    },
    w = (...p: V3[]) => p.map(H),
    spar: V3[] = [[0, 0, 0], [9.5, 4.6, -2.5], [19.5, 5.2, -7.2], [27.5, -0.8, -11.5]],
    elbow: V3 = [10.2, 4.7, -2.8],
    F: V3[][] = [
      [elbow, [8.6, 1.4, -6.4], [7.5, -2.8, -11.5]],
      [elbow, [12.6, 1.6, -8.4], [14.5, -3.5, -15.4]],
      [elbow, [16.4, 2.2, -8.6], [22, -4, -16.6]],
      [elbow, [19.5, 5, -7.3], [27.5, -0.8, -11.5]],
    ];
  /* the skin first: solid, veined, hollowed between its bones and scalloped along its trailing edge */
  const N = 7,
    sheet = (A: (k: number) => V3, B: (k: number) => V3, sag: number, under: V3) => {
      for (let i = 0; i < N; i++)
        for (let j = 0; j < 3; j++) {
          const P = (k: number, u: number): V3 => {
              const p = lerp(A(k), B(k), u),
                d = Math.sin(u * Math.PI) * k;
              return H([p[0], p[1] - d * sag * 0.6, p[2] + d * k * sag]);
            },
            [k, l, u, v] = [i / N, (i + 1) / N, j / 3, (j + 1) / 3],
            vein: Look['det'] = fine ? (q) => [[q(0, 0.15), q(0.45, 0.55), q(1, 0.85)], [q(0.45, 0.55), q(0.5, 1)], ...((i + j) % 2 ? [[q(0.6, 0.63), q(0.95, 0.2)]] : [])] : undefined;
          m.face([P(k, u), P(l, u), P(l, v), P(k, v)], H(under), SKIN, { dark: 0.07, lit: 0.17, two: true, edge: BONE, lw: 0.5, det: vein });
        }
    };
  sheet((k) => lerp([0, 0, 0], [0.6, -1.4, -10.4], k), (k) => curve(F[0], k), 1.4, [5, -9, -4]);
  for (let i = 0; i < 3; i++) sheet((k) => curve(F[i], k), (k) => curve(F[i + 1], k), 2, [15, -14, -8]);
  /* the great spar along the front, its joints, and the claws on them */
  bone(m, w(...spar), 0.86, 0.36, 18, FLESH, [0.34, 0.67]);
  for (let i = 0; i < 3; i++) {
    bone(m, w(...F[i]), 0.36, 0.13, 9, BONE, [0.5], 6);
    const e = F[i][2];
    spike(m, H(e), H([e[0] + 0.2, e[1] - 1.1, e[2] - 1.7]), 0.16, LIT);
  }
  spike(m, H([10, 5.1, -2.6]), H([11.4, 9.6, -0.4]), 0.75, LIT, 6);
  spike(m, H([19.6, 5.4, -7]), H([21, 8.2, -5.8]), 0.5, LIT, 6);
  spike(m, H([27.3, -0.6, -11.3]), H([31, -5, -14.6]), 0.5, LIT, 6);
  if (fine) for (let i = 1; i < 12; i++) if (i % 4) spike(m, H(curve(spar, i / 12)), H(curve(spar, i / 12).map((x, a) => x + [0.2, 0.5, 1.5][a]) as V3), 0.14);
  /* a cannon slung under each elbow, and an engine at the shoulder */
  const c: V3 = [7.4, 2.4, -1.4],
    gun = (o.has ?? (() => true))(s > 0 ? 1 : 0);
  if (!gun) m.glow(H([7.4, 3.9, -1.9]), 1.5, '#ff7a3d', 0.4);
  if (gun) {
  m.tube(H([7.4, 3.9, -1.9]), H(c), 0.28, 0.28, 6, STEEL, { lit: 0.5 });
  m.block([s * 0 + H(c)[0] - 0.75, H(c)[0] + 0.75, H(c)[2] - 1.7, H(c)[2] + 1.3], H(c)[1] - 0.75, [H(c)[0] - 0.55, H(c)[0] + 0.55, H(c)[2] - 1.4, H(c)[2] + 1.1], H(c)[1] + 0.55, FLESH, { lit: 0.48 }, fine ? { left: louvres(0.15, 0.85, 0.25, 0.75, 3), right: louvres(0.15, 0.85, 0.25, 0.75, 3) } : {});
  for (const x of [-0.32, 0.32]) {
    const g = H(c);
    m.tube([g[0] + x, g[1] - 0.15, g[2] + 1.2], [g[0] + x, g[1] - 0.15, g[2] + 4], 0.17, 0.14, 7, STEEL, { lit: 0.56 });
    m.tube([g[0] + x, g[1] - 0.15, g[2] + 3.7], [g[0] + x, g[1] - 0.15, g[2] + 4.3], 0.24, 0.24, 7, LIT, { lit: 0.5 });
  }
  }
  pipe(m, w([-0.9, -0.8, 3.4], [2.2, 1.9, 1.7], [5.4, 3, -0.4], [9.2, 4, -2.2]), 0.26, FLESH);
}

export function drawMatriarch(m: Solid, t: number, o: Matron) {
  const fine = o.fine ?? 2,
    ch = o.charge ?? 0,
    has = o.has ?? (() => true),
    tone = (i: number, c: string) => (o.lit?.(i) ? '#ff9a2e' : c),
    breath = 1 + Math.sin(t * 1.3) * 0.018;
  /* the body inside the ribs: dark, wet-looking, lit from within at its seams */
  lathe(m, [0, 0, 0], [[8, 3.7, 3], [4, 3.6 * breath, 2.9 * breath], [0, 3.3 * breath, 2.65 * breath], [-4, 2.9, 2.35], [-8, 2.4, 2], [-12, 2, 1.7]], 12, FLESH, (i, j) => ({ dark: 0.05, lit: 0.24, det: fine ? ((i + j) % 2 ? piping(0.4) : seams(0.3, 0.7)) : undefined }));
  /* ribs, open at the belly, a blade of the backbone over each */
  for (let i = 0; i < 9; i++) {
    const z = 7.4 - i * 2.35,
      k = (1.06 - i * 0.056) * (1 + Math.sin(t * 1.3 - i * 0.4) * 0.012),
      n = 14;
    for (let j = 0; j < n; j++) {
      const A = (q: number): V3 => {
        const a = -0.78 + (q / n) * 4.7;
        return [Math.cos(a) * 4.05 * k, 0.15 + Math.sin(a) * 3.75 * k, z + Math.sin(a) * 0.35];
      };
      m.tube(A(j), A(j + 1), 0.36 * k, 0.36 * k, 6, i % 2 ? BONE : FLESH, { lit: 0.5 });
    }
    m.block([-0.34 * k, 0.34 * k, z - 0.8, z + 0.8], 3.6 * k, [-0.05, 0.05, z - 1.5, z - 0.9], 6.5 * k, STEEL, { lit: 0.5 });
    m.tube([0, 3.75 * k, z + 0.95], [0, 3.75 * k, z - 0.95], 0.62 * k, 0.55 * k, 8, BONE, { lit: 0.5 });
    /* armour hung on the ribs, two rows a side: it comes off a plate at a time */
    if (i >= 1 && i <= 6)
      for (const s of [-1, 1])
        for (const r of [0, 1])
          if (o.armour > ((i * 5 + r * 3 + (s > 0 ? 4 : 0)) % 13) / 13) {
            const [a, b] = r ? [0.2, 0.86] : [-0.5, 0.12],
              q = (h: number, R: number, dz: number): V3 => [s * Math.cos(h) * R * k, 0.15 + Math.sin(h) * R * 0.94 * k, z + dz],
              cen: V3 = [s * 3 * k, 0.4, z];
            m.face([q(a, 4.95, -1.02), q(a, 5.05, 1.02), q(b, 5.05, 0.9), q(b, 4.95, -0.9)], cen, FLESH, { dark: 0.14, lit: 0.42, bias: 0.3, det: fine ? dets(louvres(0.18, 0.82, 0.2, 0.55, 3), seams(0.12, 0.88)) : undefined });
            for (const [h, e] of [[a, 1], [b, 0.88]] as const) m.face([q(h, 4.4, -e), q(h, 4.4, e), q(h, 5.03, e), q(h, 4.95, -e)], cen, FLESH, { lit: 0.36 });
            for (const e of [-1, 1]) m.face([q(a, 4.4, e), q(b, 4.4, e * 0.88), q(b, 5, e * 0.88), q(a, 5, e)], cen, FLESH, { lit: 0.36 });
          } else m.glow([s * 3.9 * k, 0.15 + (r ? 2 : -0.6) * k, z], 1.1, LIT, 0.3 + 0.12 * Math.sin(t * 5 + i));
  }
  /* missile racks on its back, either side of the spine */
  for (const s of [-1, 1])
    for (const z of [3.8, -1]) {
      if (!has(2 + (z < 0 ? 2 : 0) + (s > 0 ? 1 : 0))) {
        m.glow([s * 2.1, 3.6, z], 1.5, '#ff7a3d', 0.35);
        continue;
      }
      m.block([s * 2.1 - 0.85, s * 2.1 + 0.85, z - 1.3, z + 1.1], 3.1, [s * 2.1 - 0.75, s * 2.1 + 0.75, z - 1.1, z + 0.7], 4.7, STEEL, { lit: 0.44 }, { front: (q) => [0.2, 0.5, 0.8].flatMap((u) => [0.3, 0.7].map((v) => [[-0.1, -0.14], [0.1, -0.14], [0.1, 0.14], [-0.1, 0.14], [-0.1, -0.14]].map(([a, b]) => q(u + a, v + b)))) });
      if (fine) for (const x of [-0.45, 0, 0.45]) for (const y of [3.6, 4.2]) m.tube([s * 2.1 + x, y, z + 0.85], [s * 2.1 + x, y, z + 1.45], 0.15, 0.03, 6, LIT, { lit: 0.4 });
    }
  /* the pipes along its flanks */
  for (const s of [-1, 1]) {
    pipe(m, [[s * 3.9, 2.1, 8.2], [s * 5, 2.9, 4.6], [s * 5.2, 2.6, 0.6], [s * 4.5, 1.7, -4], [s * 3.1, 0.8, -9.6]], 0.25, FLESH);
    pipe(m, [[s * 3.5, -2, 7], [s * 4.6, -2.7, 3], [s * 4.4, -2.7, -1.6], [s * 3.2, -1.9, -7.6]], 0.2, BONE);
  }
  /* the tail: overlapping plates to a sting with a gun in it, swaying */
  const tail = (k: number): V3 => tailAt(k, t);
  for (let i = 0; i < 9; i++) {
    const [a, b] = [i / 9, (i + 1) / 9];
    m.tube(tail(a), tail(b), mix(2.1, 0.5, a), mix(1.75, 0.34, b), 9, i % 2 ? BONE : FLESH, { lit: 0.46, det: fine ? seams(0.5) : undefined });
    if (i < 8) spike(m, tail(a).map((x, k) => x + [0, mix(1.7, 0.4, a), 0][k]) as V3, tail(a).map((x, k) => x + [0, mix(3.6, 1.3, a), -1.3][k]) as V3, 0.26);
  }
  if (has(STING)) spike(m, tail(1), [tail(1)[0], tail(1)[1] + 1, tail(1)[2] - 4], 0.5, tone(STING, LIT), 6);
  else m.glow(tail(1), 1.6, '#ff7a3d', 0.4);
  /* the belly: a hangar with its young racked inside */
  const lid = 1.9;
  m.box([-2.9, 2.9, -5.8, 3.4], -3.95, -2.5, FLESH, { lit: 0.4 }, fine ? { left: dets(louvres(0.08, 0.92, 0.2, 0.8, 3), seams(0.33, 0.66)), right: dets(louvres(0.08, 0.92, 0.2, 0.8, 3), seams(0.33, 0.66)), front: seams(0.33, 0.66) } : {});
  m.face([[-2.3, -3.98, -5.2], [2.3, -3.98, -5.2], [2.3, -3.98, 2.8], [-2.3, -3.98, 2.8]], [0, -2, -1], LIT, { dark: 0.34, lit: 0, bias: 0.2, det: fine ? seams(0.25, 0.5, 0.75) : undefined });
  m.glow([0, -4.3, -1.2], 3.4, LIT, 0.3 + 0.1 * Math.sin(t * 1.7));
  for (const s of [-1, 1]) m.block([s * (2.3 + lid * 0.5) - 1, s * (2.3 + lid * 0.5) + 1, -5.2, 2.8], -5.1, [s * 2.5 - 0.3, s * 2.5 + 0.3, -5.2, 2.8], -3.95, BONE, { lit: 0.42 });
  for (let i = 0; i < 4; i++)
    for (const s of [-1, 1]) {
      const z = 1.7 - i * 1.95;
      m.tube([s * 1.05, -4.7, z + 0.75], [s * 1.05, -4.7, z - 0.75], 0.05, 0.36, 5, '#ff7a3d', { lit: 0.5 });
      m.face([[s * 1.05 - 0.85, -4.65, z - 0.8], [s * 1.05 + 0.85, -4.65, z - 0.8], [s * 1.05, -4.65, z + 0.6]], [s * 1.05, -4, z], '#ff7a3d', { lit: 0.4, two: true });
      m.lines([[[s * 1.05, -4, z], [s * 1.05, -4.5, z]]], STEEL, 1);
    }
  /* what hangs from it, trailing as it breathes */
  for (let i = 0; i < 14; i++) {
    const s = i % 2 ? 1 : -1,
      z = 6.4 - i * 1.05,
      x = s * (3 + (i % 3) * 0.42),
      len = 4.4 + (i % 4) * 1.3,
      at = (k: number): V3 => [x + Math.sin(t * 1.1 + i + k * 2.6) * 0.8 * k + s * Math.sin(k * 3) * 0.5, -2.4 - len * k, z - k * k * 1.6 + Math.cos(t * 0.9 + i * 1.7) * 0.4 * k];
    for (let j = 0; j < 7; j++) m.tube(at(j / 7), at((j + 1) / 7), 0.2 - j * 0.018, 0.182 - j * 0.018, 5, i % 3 ? BONE : FLESH, { lit: 0.46 });
    spike(m, at(1), [at(1)[0], at(1)[1] - 0.9, at(1)[2] - 0.2], 0.12, LIT, 4);
  }
  /* the mouth: a heavy ring, a throat, fangs, and a row of eyes over it */
  const c: V3 = [0, 0.1, 10.3];
  hoop(m, c, 4.15, 0.72, 0.95, 18, 0, FLESH, { lit: 0.5, det: fine ? seams(0.5) : undefined }, 1, 0.94);
  hoop(m, [0, 0.1, 11.1], 4.1, 0.34, 0.4, 18, 0, BONE, { lit: 0.52 }, 1, 0.94);
  const n = 16,
    Q = (i: number, r: number, z: number): V3 => [Math.cos((i / n) * TAU) * r, 0.1 + Math.sin((i / n) * TAU) * r * 0.94, z];
  for (let i = 0; i < n; i++) m.face([Q(i, 3.5, 11), Q(i + 1, 3.5, 11), Q(i + 1, 2.4, 6.8), Q(i, 2.4, 6.8)], [0, 0.1, 9], FLESH, { dark: 0.05, lit: 0.22, two: true, det: fine ? louvres(0.1, 0.9, 0.15, 0.85, 4) : undefined });
  m.face(Array.from({ length: n }, (_, i) => Q(i, 2.45, 6.8)), [0, 0.1, 3], CORE, { dark: 0.24, lit: 0 });
  for (let i = 0; i < 14; i++) spike(m, Q((i / 14) * n, 3.55, 10.7), Q((i / 14) * n, i % 2 ? 2.2 : 2.6, 12.2), 0.28, LIT);
  for (let i = 0; i < 7; i++) {
    const a = 1.571 + (i - 3) * 0.24,
      e: V3 = [Math.cos(a) * 4.95, 0.1 + Math.sin(a) * 4.65, 10.9];
    m.tube([e[0], e[1], 10], e, 0.34, 0.24, 7, STEEL, { lit: 0.5 });
    m.glow([e[0], e[1], 11.1], 0.95 - Math.abs(i - 3) * 0.1, '#ff3b3b', 0.65 + 0.3 * Math.sin(t * 2 + i * 1.3));
  }
  /* horns over the brow */
  for (const s of [-1, 1]) bone(m, [[s * 2.6, 4, 9.8], [s * 3.8, 6.4, 8.6], [s * 3.4, 8.4, 5.6]], 0.62, 0.08, 7, STEEL, [0.4]);
  /* the reactor in its throat, in three turning rings */
  const k: V3 = [0, 0.1, 8.2];
  lathe(m, k, [[-1.3, 0.2, 0.2], [-0.9, 0.95, 0.95], [0, 1.35, 1.35], [0.9, 0.95, 0.95], [1.3, 0.2, 0.2]], 10, CORE, () => ({ dark: 0.44, lit: 0.3 }));
  hoop(m, k, 1.8, 0.12, 0.16, 14, t * 1.1, LIT, { dark: 0.3, lit: 0.4 });
  hoop(m, [0, 0.1, 7.7], 2.2, 0.1, 0.14, 14, -t * 0.8, FLESH, { lit: 0.6 });
  m.glow(k, 3.8 + ch * 4, CORE, 0.5 + ch * 0.45);
  /* four jaws, each a long hooked blade with teeth down its inside */
  for (const [n, a] of JAW_ANG.entries()) {
    if (!has(7 + n)) {
      m.glow([Math.cos(a) * 3.95, 0.1 + Math.sin(a) * 3.75, 10.8], 1.8, '#ff7a3d', 0.4);
      continue;
    }
    const [cx, sy] = [Math.cos(a), Math.sin(a)],
      g = jawSwing(n, t, o.jaws),
      J = (out: number, z: number): V3 => jawPt(n, g, out, z),
      P = [J(0, 0), J(1.7, 3.6), J(1.3, 7), J(-0.4, 10)];
    m.tube(J(-0.5, -0.6), J(0.6, 0.8), 0.95, 0.85, 8, STEEL, { lit: 0.5 });
    bone(m, P, 0.78, 0.4, 10, tone(7 + n, FLESH), [0.33, 0.66], 8);
    spike(m, P[3], J(-1.9, 12.9), 0.44, LIT, 6);
    if (fine) for (let i = 1; i < 7; i++) {
      const p = curve(P, i / 7.4);
      spike(m, p, [p[0] - cx * 1.25, p[1] - sy * 1.2, p[2] + 0.7], 0.2);
      if (i % 2) spike(m, p, [p[0] + cx * 1.3, p[1] + sy * 1.2, p[2] - 0.8], 0.22, BONE);
    }
    m.lines([[J(-0.9, 0.2), J(0.4, 3.2), J(0.2, 6.4)]], STEEL, 1.4);
    if (ch > 0.05) m.lines([[J(-1.9, 12.9), k]], LIT, 1 + ch * 1.4, ch * 0.7);
  }
  if (fine) for (const s of [-1, 1]) windows(m, [s * 2.93, -3.1, -5], [s * 2.93, -3.1, 2.8], 10);
  wing(m, 1, t, o, fine);
  wing(m, -1, t, o, fine);
  if (o.fire) {
    m.tube([0, 0.1, 9.6], [0, 0.1, 70], 0.9 * o.fire, 1.9 * o.fire, 12, LIT, { dark: 0.72, lit: 0, a: 0.5 });
    m.glow([0, 0.1, 10.6], 8 * o.fire, LIT, 0.9);
  }
}
