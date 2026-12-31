/* The hive's own machines, from Chris's models: grown rather than built, like the Matriarch who made them. Bone over muscle, ribs over
   lit organs, skin stretched between spars, tendons where a machine would have pistons. This file has the parts they share and the
   ones that walk; render/xenoCraft.ts has the ones that drive, fly and burrow. Each is drawn in its model's own units, facing +z,
   standing on y 0; XENO gives the metres to each. */
import { footAt, hand, RIDE, shoulder, STING } from '../game/hiveQueenShape';
import type { V3 } from '../types';
import { bone, curve, spike } from './matriarch';
import { hoop, lathe, pipe } from './mothership';
import { dets, louvres, seams, type Look, type Solid } from './solid';

export interface Pal {
  /** hide and armour, bone, tendon and metal, what's lit, and stretched skin */
  a: string;
  b: string;
  s: string;
  l: string;
  k: string;
}
export const HIVE: Pal = { a: '#ff2a75', b: '#a95cff', s: '#a9a2c4', l: '#ffb13d', k: '#7a1cff' };
export const SAND: Pal = { a: '#ff7a2a', b: '#e6b878', s: '#b5a596', l: '#ffd23d', k: '#c2401a' };
export const ICE: Pal = { a: '#7d7bff', b: '#dcd8ff', s: '#a3add0', l: '#ff62c8', k: '#3b42e0' };

export const TAU = Math.PI * 2;
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const lerp = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm = (a: V3): V3 => {
    const m = Math.hypot(...a) || 1;
    return [a[0] / m, a[1] / m, a[2] / m];
  };
/** a part with its own +z pointing along d from c, rolled by a */
export function on(m: Solid, c: V3, d: V3, roll = 0): Solid {
  const f = norm(d),
    r0 = Math.abs(f[1]) > 0.98 ? ([1, 0, 0] as V3) : norm(cross([0, 1, 0], f)),
    u0 = cross(f, r0),
    [co, si] = [Math.cos(roll), Math.sin(roll)],
    r = r0.map((x, i) => x * co + u0[i] * si) as V3,
    u = r0.map((x, i) => u0[i] * co - x * si) as V3;
  return m.sub((p) => [0, 1, 2].map((i) => c[i] + r[i] * p[0] + u[i] * p[1] + f[i] * p[2]) as V3);
}
/** muscle over bone: thickest a third of the way down */
export function muscle(m: Solid, p: V3, q: V3, r0: number, r1: number, col: string, o: Look = {}) {
  const k = lerp(p, q, 0.34);
  m.tube(p, k, r0 * 0.72, r0 * 1.12, 7, col, { lit: 0.44, ...o });
  m.tube(k, q, r0 * 1.12, r1, 7, col, { lit: 0.44, ...o });
}
const ball = (m: Solid, c: V3, r: number, col: string) => lathe(m, c, [[-r, r * 0.35, r * 0.35], [-r * 0.5, r * 0.9, r * 0.9], [r * 0.5, r * 0.9, r * 0.9], [r, r * 0.35, r * 0.35]], 7, col, () => ({ lit: 0.5 }));
/** talons spreading from the end of a limb, pointing along d */
export function claws(m: Solid, c: V3, n: number, len: number, spread: number, P: Pal, d: V3 = [0, -0.25, 1]) {
  const s = on(m, c, d);
  for (let i = 0; i < n; i++) {
    const a = (n > 1 ? i / (n - 1) - 0.5 : 0) * spread,
      k: V3 = [Math.sin(a) * len * 0.55, len * 0.16, Math.cos(a) * len * 0.55];
    s.tube([Math.sin(a) * len * 0.1, 0, 0], k, len * 0.13, len * 0.1, 5, P.b, { lit: 0.5 });
    spike(s, k, [Math.sin(a) * len * 1.05, -len * 0.14, Math.cos(a) * len], len * 0.1, P.l, 4);
  }
}
/** long fingers (or toes): plain round tubes, the same thickness all along, gently bent, with rounded ends (the Hive Queen's, from Chris: no points).
    curl: how far each one bends down along its length; thumb: one more, set apart on this side; d: which way they point (a foot's, out from her body);
    heel: a short one behind */
function fingers(m: Solid, c: V3, n: number, len: number, spread: number, curl: (i: number) => number, P: Pal, thumb = 0, d: V3 = [0, -0.12, 1], heel = 0) {
  const r = len * 0.058,
    s = on(m, c, d),
    /* (one skin over the whole finger, rather than a tube with ends for every joint: she has forty-two of them) */
    N = thumb && len > 2 ? 5 : 4,
    S = thumb && len > 2 ? 8 : 6,
    one = (a: number, long: number, x: number, cu: number) => {
      let q: V3 = [x, 0, len * 0.04],
        b = 0.34;
      const l = long / N,
        fwd = (e: number): V3 => [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)],
        /* a ring round the finger, square to the way it points there */
        ring = (at: V3, e: number, R: number) =>
          Array.from({ length: S }, (_, k): V3 => {
            const t = (k / S) * TAU,
              u = Math.cos(t) * R,
              v = Math.sin(t) * R;
            return [at[0] + Math.cos(a) * u - Math.sin(a) * Math.sin(e) * v, at[1] + Math.cos(e) * v, at[2] - Math.sin(a) * u - Math.cos(a) * Math.sin(e) * v];
          }),
        rows: [V3, V3[]][] = [[q, ring(q, b, r)]];
      for (let j = 0; j < N; j++) {
        const e = 0.34 - (j * cu * 2) / (N + 1);
        q = add(q, fwd(e), l);
        b = j < N - 1 ? e - cu / (N + 1) : e;
        rows.push([q, ring(q, b, r)]);
      }
      /* (and a rounded end) */
      const tip = add(q, fwd(b), r * 0.75);
      rows.push([tip, ring(tip, b, r * 0.55)]);
      for (let j = 0; j + 1 < rows.length; j++) {
        const [A, B] = [rows[j], rows[j + 1]],
          mid = add(A[0], add(B[0], A[0], -1), 0.5);
        for (let k = 0; k < S; k++) s.face([A[1][k], A[1][(k + 1) % S], B[1][(k + 1) % S], B[1][k]], mid, P.b, { lit: 0.5 });
      }
      s.face(rows[rows.length - 1][1], q, P.b, { lit: 0.5 });
    };
  /* the palm they grow from */
  lathe(s, [0, 0, 0], [[-len * 0.12, len * 0.08, len * 0.08], [len * 0.02, len * 0.19, len * 0.12], [len * 0.12, len * 0.15, len * 0.09]], 8, P.a, () => ({ lit: 0.44 }));
  for (let i = 0; i < n; i++) {
    const k = n > 1 ? i / (n - 1) - 0.5 : 0;
    /* (a closed hand's fingers lie side by side) */
    one(k * spread, len * (1 - Math.abs(k) * 0.24), k * len * (thumb ? 0.42 : 0.3), curl(i));
  }
  if (thumb) one(thumb * 1.25, len * 0.62, thumb * len * 0.12, curl(n));
  if (heel) one(Math.PI, len * 0.6, 0, curl(n));
}
/** where a foot is in its stride: planted and pushed back, then lifted forward */
export function stride(t: number, ph: number, len: number, lift: number): V3 {
  const k = (((t + ph) % 1) + 1) % 1;
  if (k < 0.62) return [0, 0, len * (1 - (k / 0.62) * 2)];
  const u = (k - 0.62) / 0.38;
  return [0, Math.sin(u * Math.PI) * lift, len * (u * 2 - 1)];
}
/** a jointed leg from hip to foot: its knee goes toward `bend`, its hock (that far off the ground) behind the foot */
export function leg(m: Solid, hip: V3, foot: V3, L: [number, number], r: number, bend: V3, P: Pal, o: { hock?: number; back?: number; toes?: number; claw?: number; /** long round fingers for claws: how far they curl, and which side the thumb's on */ curl?: (i: number) => number; thumb?: number; /** a foot: its toes point this way */ out?: V3; col?: string; fine?: number } = {}) {
  const hk = o.hock ?? 0,
    an: V3 = [foot[0], foot[1] + hk, foot[2] - (o.back ?? hk * 0.6)],
    v = add(an, hip, -1),
    d = Math.min(L[0] + L[1] - 0.001, Math.max(0.05, Math.hypot(...v))),
    n = norm(v),
    a = (L[0] ** 2 - L[1] ** 2 + d * d) / (2 * d),
    h = Math.sqrt(Math.max(0, L[0] ** 2 - a * a)),
    dot = bend[0] * n[0] + bend[1] * n[1] + bend[2] * n[2],
    pole = norm(add(bend, n, -dot)),
    knee = add(add(hip, n, a), pole, h),
    col = o.col ?? P.a;
  ball(m, hip, r * 1.25, P.s);
  muscle(m, hip, knee, r, r * 0.6, col, { det: o.fine ? seams(0.5) : undefined });
  muscle(m, knee, an, r * 0.66, r * 0.4, col);
  if (hk) muscle(m, an, foot, r * 0.44, r * 0.34, P.b);
  ball(m, knee, r * 0.74, P.b);
  /* (a blade off the knee, and the tendon that works it) */
  spike(m, knee, add(knee, add(pole, [0, 0.3, 0]), r * 3), r * 0.42, P.b);
  if (o.fine) {
    const q = r * 1.05;
    pipe(m, [add(hip, pole, -q), add(lerp(knee, hip, 0.12), pole, -q * 1.3), add(lerp(an, knee, 0.2), pole, -q * 0.7)], r * 0.17, P.s);
  }
  if (o.curl) fingers(m, foot, o.toes ?? 3, o.claw ?? r * 3, o.out ? 1.5 : 0.3, o.curl, P, o.thumb, o.out, o.out ? 1 : 0);
  else claws(m, foot, o.toes ?? 3, o.claw ?? r * 3, 1.15, P);
}
/** a backbone through some points with the body hung on it: dark hide, its ribs outside, a blade on each joint */
export function trunk(m: Solid, pts: V3[], R: (k: number) => number, P: Pal, o: { n?: number; ribs?: number; fine?: number; open?: number; blade?: number; flat?: number; lit?: number } = {}) {
  const n = o.n ?? 9,
    at = (k: number) => curve(pts, k),
    ribs = o.ribs ?? 7,
    fl = o.flat ?? 1,
    dir = (k: number) => add(at(Math.min(1, k + 0.03)), at(Math.max(0, k - 0.03)), -1);
  for (let i = 0; i < n; i++) {
    const [a, b] = [i / n, (i + 1) / n],
      s = on(m, at(a), add(at(b), at(a), -1)),
      len = Math.hypot(...add(at(b), at(a), -1));
    lathe(s, [0, 0, 0], [[0, R(a) * 0.84, R(a) * 0.84 * fl], [len, R(b) * 0.84, R(b) * 0.84 * fl]], 9, P.a, (_, j) => ({ dark: 0.05, lit: 0.24, det: o.fine ? (j % 2 ? seams(0.5) : louvres(0.15, 0.85, 0.2, 0.8, 2)) : undefined }));
    if (!i || i === n - 1) s.face(Array.from({ length: 9 }, (_, j): V3 => [Math.cos((j / 9) * TAU) * R(i ? b : a) * 0.84, Math.sin((j / 9) * TAU) * R(i ? b : a) * 0.84 * fl, i ? len : 0]), [0, 0, len / 2], P.a, { dark: 0.05 });
  }
  for (let i = 0; i < ribs; i++) {
    const k = (i + 0.5) / ribs,
      r = R(k),
      s = on(m, at(k), dir(k)),
      q = 9,
      g = (j: number): V3 => {
        const a = -0.72 + (j / q) * (o.open ?? 4.58);
        return [Math.cos(a) * r * 1.06, Math.sin(a) * r * 1.06 * fl, Math.sin(a) * r * 0.16];
      };
    for (let j = 0; j < q; j++) s.tube(g(j), g(j + 1), r * 0.11, r * 0.11, 5, i % 2 ? P.b : P.a, { lit: 0.5 });
    const bl = (o.blade ?? 1) * r;
    s.tube([0, r * fl, r * 0.24], [0, r * fl, -r * 0.24], r * 0.19, r * 0.16, 6, P.b, { lit: 0.5 });
    if (bl > 0) s.block([-r * 0.09, r * 0.09, -r * 0.24, r * 0.22], r * fl, [-r * 0.02, r * 0.02, -r * 0.24 - bl * 0.45, -bl * 0.28], r * fl + bl * 0.72, P.s, { lit: 0.5 });
    if (o.lit !== 0) for (const x of [-1, 1]) s.glow([x * r * 0.95, -r * 0.3 * fl, 0], r * 0.42, P.l, 0.28 * (o.lit ?? 1));
  }
}
/** a tail, whipping: overlapping rings down a curve, with spines */
export function tail(m: Solid, pts: V3[], r0: number, r1: number, n: number, t: number, P: Pal, amp = 0.4, end: (s: Solid) => void = () => {}) {
  const at = (k: number): V3 => {
    const p = curve(pts, k);
    return [p[0] + Math.sin(t * 1.7 - k * 2.6) * amp * k, p[1] + Math.cos(t * 1.3 - k * 2) * amp * 0.35 * k, p[2]];
  };
  for (let i = 0; i < n; i++) {
    const [a, b] = [i / n, (i + 1) / n];
    m.tube(at(a), at(b), mix(r0, r1, a) * 1.14, mix(r0, r1, b) * 0.84, 7, i % 2 ? P.b : P.a, { lit: 0.46 });
    if (i && i < n - 1) spike(m, at(a), add(at(a), [0, mix(r0, r1, a) * 3, -mix(r0, r1, a) * 1.6]), mix(r0, r1, a) * 0.42, P.s);
  }
  end(on(m, at(1), add(at(1), at(0.93), -1)));
}
/** a blade on the end of something: flat, two-edged, along +z */
export function blade(s: Solid, len: number, w: number, col: string) {
  const A: V3 = [0, 0, len],
    pt: V3[] = [[0, w, len * 0.26], [0, 0, -len * 0.05], [0, -w * 0.72, len * 0.2]];
  for (const x of [-1, 1]) {
    const c: V3 = [x * w * 0.26, 0, len * 0.24];
    s.face([A, pt[0], c], [0, 0, len * 0.2], col, { lit: 0.52 });
    s.face([pt[0], pt[1], c], [0, 0, len * 0.2], col, { lit: 0.52 });
    s.face([pt[1], pt[2], c], [0, 0, len * 0.2], col, { lit: 0.52 });
    s.face([pt[2], A, c], [0, 0, len * 0.2], col, { lit: 0.52 });
  }
}
/** hooked jaws round a mouth that opens along +z; open 0 to 1 */
export function jaws(m: Solid, c: V3, n: number, R: number, len: number, open: number, r: number, P: Pal, a0 = Math.PI / 4, fine = 1) {
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * TAU,
      [x, y] = [Math.cos(a), Math.sin(a)],
      J = (q: number, z: number): V3 => [c[0] + x * q, c[1] + y * q, c[2] + z],
      w = open * len * 0.5,
      p = [J(R, 0), J(R + len * 0.2 + w * 0.6, len * 0.38), J(R * 0.8 + w, len * 0.78)];
    bone(m, p, r, r * 0.55, 5, P.a, [0.5], 6);
    spike(m, p[2], J(R * 0.15 + w * 0.7, len * 1.12), r * 0.6, P.l, 5);
    if (fine) for (const k of [0.4, 0.7]) spike(m, curve(p, k), add(curve(p, k), [-x * r * 2.6, -y * r * 2.6, r * 1.2]), r * 0.34, P.s);
  }
}
/** a cluster of small lit eyes */
export function eyes(m: Solid, ps: V3[], r: number, t: number) {
  ps.forEach((p, i) => {
    m.tube([p[0], p[1], p[2] - r], p, r, r * 0.7, 6, '#ff3b3b', { dark: 0.35, lit: 0.3 });
    m.glow([p[0], p[1], p[2] + r * 0.2], r * 3.2, '#ff3b3b', 0.55 + 0.25 * Math.sin(t * 2.2 + i * 1.4));
  });
}
/** skin stretched between two spars, sagging between them, veined */
export function skin(m: Solid, A: (k: number) => V3, B: (k: number) => V3, sag: V3, P: Pal, o: { n?: number; j?: number; fine?: number; col?: string } = {}) {
  const N = o.n ?? 5,
    J = o.j ?? 2,
    p = (k: number, u: number) => add(lerp(A(k), B(k), u), sag, Math.sin(u * Math.PI) * k);
  for (let i = 0; i < N; i++)
    for (let j = 0; j < J; j++) {
      const [k, l, u, v] = [i / N, (i + 1) / N, j / J, (j + 1) / J],
        c = p((k + l) / 2, (u + v) / 2);
      m.face([p(k, u), p(l, u), p(l, v), p(k, v)], add(c, [0, -3, 0]), o.col ?? P.k, { dark: 0.08, lit: 0.2, two: true, edge: P.b, lw: 0.6, det: o.fine ? (q) => [[q(0, 0.2), q(0.5, 0.55), q(1, 0.85)], ...((i + j) % 2 ? [[q(0.5, 0.55), q(0.95, 0.15)]] : [])] : undefined });
    }
}
/** a lit organ behind bars */
export function organ(m: Solid, c: V3, r: V3, bars: number, P: Pal, t: number, sp = 3) {
  const k = 1 + Math.sin(t * sp) * 0.05;
  lathe(m, c, [[-r[2], r[0] * 0.25, r[1] * 0.25], [-r[2] * 0.62, r[0] * 0.8 * k, r[1] * 0.8 * k], [0, r[0] * k, r[1] * k], [r[2] * 0.62, r[0] * 0.8 * k, r[1] * 0.8 * k], [r[2], r[0] * 0.25, r[1] * 0.25]], 10, P.l, (_, j) => ({ dark: 0.3 + 0.06 * Math.sin(t * sp), lit: 0.22, det: j % 2 ? (q) => [[q(0, 0.3), q(0.5, 0.6), q(1, 0.4)]] : undefined }));
  m.glow(c, Math.max(...r) * 2.1, P.l, 0.32 + 0.1 * Math.sin(t * sp));
  for (let i = 0; i < bars; i++) {
    const z = mix(-r[2] * 0.72, r[2] * 0.72, bars > 1 ? i / (bars - 1) : 0.5),
      q = Math.sqrt(1 - (z / r[2]) ** 2 * 0.72);
    hoop(m, [c[0], c[1], c[2] + z], 1, 0.07, r[2] * 0.045, 12, 0, P.b, { lit: 0.5 }, r[0] * q * 1.2, r[1] * q * 1.2);
  }
}
/** exhaust horns, curving back from the shoulders, lit at the tips */
export function horns(m: Solid, n: number, base: (i: number, s: number) => V3, up: number, back: number, r: number, P: Pal, t: number) {
  for (const s of [-1, 1])
    for (let i = 0; i < n; i++) {
      const b = base(i, s),
        e: V3 = [b[0] + s * up * 0.34, b[1] + up, b[2] - back];
      bone(m, [b, [b[0] + s * up * 0.3, b[1] + up * 0.68, b[2] - back * 0.34], e], r, r * 0.66, 5, P.a, [0.35, 0.7], 6);
      m.glow(e, r * 4, P.l, 0.4 + 0.2 * Math.sin(t * 3 + i * 2 + s));
    }
}

/** how each one is posed: how fast it walks (0 stands), and how far it's opened up to attack */
export interface Pose {
  walk?: number;
  open?: number;
  fine?: number;
  /** (the Icebreaker in its fight) pieces shot off, and being hit; where its deck gun points; how far its tracks have gone; and how far it has torn itself open */
  gone?: (i: number) => boolean;
  hit?: (i: number) => boolean;
  yaw?: number;
  roll?: number;
  /** (the Whiteout in its fight) how far through a stride it is, which way its hips point from its body, and its shoulder wheels */
  step?: number;
  hips?: number;
  /** where a place on the ground is, once its body has leaned */
  flat?: (p: V3) => V3;
  /** how far its head has dropped with its step, 0 to 1 */
  nod?: number;
  wheel?: (s: number) => { a: number; w: number };
  torn?: number;
  /** (the Hive Queen in her fight) which way she's walking from the way she faces, how far each great arm is drawn back, how far her crest is
      spread, how far she's down on her legs */
  boss?: 1;
  dir?: number;
  lift?: (i: number) => number;
  flare?: number;
  low?: number;
}
type Draw = (m: Solid, t: number, o: Pose) => void;

/** the stalker: a hunched hunter with a split, horned skull and a scythe on its tail */
const stalker: Draw = (m, t, o) => {
  const P = HIVE,
    fine = o.fine ?? 2,
    w = t * 1.25 * (o.walk ?? 1),
    op = o.open ?? 0,
    y = 1.78 + Math.sin(w * TAU * 2) * 0.05 - op * 0.25;
  trunk(m, [[0, y - 0.1, -1.7], [0, y + 0.2, -0.6], [0, y + 0.34, 0.6], [0, y + 0.1, 1.5]], (k) => 0.24 + 0.36 * Math.sin(0.35 + k * 2.3), P, { ribs: 8, n: 8, fine, blade: 0.9 });
  horns(m, 3, (i, s) => [s * 0.34, y + 0.5, 0.95 - i * 0.55], 0.95, 1, 0.09, P, t);
  for (const s of [-1, 1]) {
    leg(m, [s * 0.5, y + 0.05, 1.05], add([s * 0.86, 0.08, 1.3], stride(w, s > 0 ? 0 : 0.5, 0.55, 0.45)), [0.95, 0.95], 0.17, [s * 0.5, 0.2, -1], P, { hock: 0.32, back: 0.1, fine });
    leg(m, [s * 0.44, y - 0.05, -1.25], add([s * 0.78, 0.08, -1.25], stride(w, s > 0 ? 0.5 : 0, 0.55, 0.4)), [1, 0.9], 0.21, [s * 0.35, 0.1, 1], P, { hock: 0.62, back: 0.46, fine });
  }
  /* its head: two blades of bone with a lit seam between them, and jaws that open four ways under them */
  const h = on(m, [0, y + 0.18, 1.5], [Math.sin(t * 0.9) * 0.18, -0.16 + op * 0.2, 1]);
  lathe(h, [0, 0, 0], [[-0.2, 0.28, 0.26], [0.4, 0.33, 0.27], [0.92, 0.24, 0.2], [1.1, 0.16, 0.14]], 8, P.a, (i) => ({ dark: 0.07, lit: 0.3, det: fine && i === 1 ? louvres(0.15, 0.85, 0.2, 0.8, 3) : undefined }));
  for (const s of [-1, 1]) {
    const f = (x: number, yy: number, z: number): V3 => [s * x, yy, z],
      top = [f(0.06, 0.3, 1.12), f(0.1, 0.62, 0.2), f(0.2, 0.92, -1.35)],
      out = [f(0.26, 0.16, 0.95), f(0.44, 0.34, 0.1), f(0.42, 0.72, -1.05)],
      cen = f(0.15, 0.1, -0.2);
    for (const i of [0, 1]) h.face([top[i], top[i + 1], out[i + 1], out[i]], cen, P.a, { dark: 0.12, lit: 0.44, two: true, det: fine ? dets(louvres(0.3, 0.8, 0.25, 0.75, 3), seams(0.12)) : undefined });
    bone(h, out, 0.05, 0.06, 5, P.b, [0.5], 5);
    bone(h, top, 0.05, 0.05, 5, P.s, [], 5);
    spike(h, f(0.31, 0.82, -1.2), f(0.5, 1.12, -2), 0.09, P.l);
  }
  h.glow([0, 0.55, 0], 0.7, P.l, 0.35);
  eyes(h, [-1, 1].flatMap((s) => [0, 1, 2].map((i): V3 => [s * (0.17 + i * 0.05), 0.2 - i * 0.02, 1.04 - i * 0.2])), 0.045, t);
  jaws(h, [0, -0.04, 0.95], 4, 0.18, 0.6, 0.12 + op * 0.8 + 0.06 * Math.sin(t * 3), 0.075, P, Math.PI / 4, fine);
  tail(m, [[0, y - 0.1, -1.65], [0, y + 0.3, -2.7], [0, y + 1.3, -3.4], [0, y + 2.1, -3.2], [0, y + 2.35 + op * 0.3, -2.2 + op]], 0.2, 0.08, 11, t, P, 0.45, (s) => blade(s, 1.3, 0.3, P.l));
};

/** the crestguard: the heavy one, behind a shield of skin and bone */
const guard: Draw = (m, t, o) => {
  const P = HIVE,
    fine = o.fine ?? 2,
    w = t * 0.85 * (o.walk ?? 1),
    op = o.open ?? 0,
    y = 1.95 + Math.sin(w * TAU * 2) * 0.05;
  trunk(m, [[0, y - 0.1, -1.8], [0, y + 0.2, -0.5], [0, y + 0.36, 0.8], [0, y + 0.2, 1.6]], (k) => 0.4 + 0.42 * Math.sin(0.4 + k * 2.1), P, { ribs: 7, n: 8, fine, blade: 0.7 });
  for (const s of [-1, 1]) {
    /* shoulder plates, one over another */
    for (let i = 0; i < 3; i++) {
      const c: V3 = [s * (0.72 + i * 0.12), y + 0.62 - i * 0.24, 1.05 - i * 0.12],
        q = on(m, c, [s, 0.62 - i * 0.3, 0.1]);
      lathe(q, [0, 0, 0], [[-0.12, 0.62 - i * 0.06, 0.62 - i * 0.06], [0.1, 0.5 - i * 0.05, 0.5 - i * 0.05], [0.24, 0.2, 0.2]], 8, i % 2 ? P.b : P.a, (_, j) => ({ dark: 0.1, lit: 0.42, det: fine && j % 2 ? seams(0.5) : undefined }));
      spike(q, [0, 0, 0.2], [0, 0.1, 0.75], 0.11, P.l);
    }
    leg(m, [s * 0.78, y + 0.1, 1.05], add([s * 1.12, 0.1, 1.35], stride(w, s > 0 ? 0 : 0.5, 0.5, 0.4)), [1.05, 1.05], 0.28, [s * 0.4, 0.2, -1], P, { hock: 0.3, back: 0.1, toes: 4, claw: 0.72, fine });
    leg(m, [s * 0.66, y - 0.05, -1.3], add([s * 1.0, 0.1, -1.35], stride(w, s > 0 ? 0.5 : 0, 0.5, 0.35)), [1.1, 0.95], 0.31, [s * 0.35, 0.1, 1], P, { hock: 0.6, back: 0.45, toes: 4, claw: 0.72, fine });
    pipe(m, [[s * 0.5, y + 0.5, 0.8], [s * 0.52, y + 0.62, 1.5], [s * 0.3, y + 0.5, 2]], 0.07, P.s);
  }
  const h = on(m, [0, y + 0.3, 1.65], [Math.sin(t * 0.7) * 0.12, -0.12, 1]);
  lathe(h, [0, 0, 0], [[-0.3, 0.42, 0.38], [0.5, 0.44, 0.36], [1.05, 0.3, 0.25], [1.25, 0.2, 0.16]], 8, P.a, (i) => ({ dark: 0.08, lit: 0.34, det: fine && i === 1 ? louvres(0.15, 0.85, 0.2, 0.8, 3) : undefined }));
  /* the crest: seven spars fanned back over its neck, with skin between them */
  const spar = (i: number) => (k: number): V3 => {
      const a = ((i - 3) / 3) * (1.02 + op * 0.2);
      return curve([[Math.sin(a) * 0.2, 0.3, 0.45], [Math.sin(a) * 1.15, 0.45 + Math.cos(a) * 0.85, -0.35], [Math.sin(a) * 1.95, 0.6 + Math.cos(a) * 1.55, -1.25 - Math.cos(a) * 0.35]], k);
    };
  for (let i = 0; i < 6; i++) skin(h, spar(i), spar(i + 1), [0, -0.1, 0.18], P, { n: 4, fine });
  for (let i = 0; i < 7; i++) {
    bone(h, [spar(i)(0), spar(i)(0.5), spar(i)(1)], 0.1, 0.045, 5, P.a, [0.5], 5);
    spike(h, spar(i)(1), add(spar(i)(1), add(spar(i)(1), spar(i)(0.85), -1), 1.5), 0.07, P.l);
  }
  for (const s of [-1, 1]) {
    bone(h, [[s * 0.34, 0.3, 0.7], [s * 0.72, 0.5, 1.25], [s * 0.52, 0.85, 1.95]], 0.12, 0.05, 6, P.b, [0.45], 6);
    spike(h, [s * 0.52, 0.85, 1.95], [s * 0.3, 1.15, 2.4], 0.07, P.l);
  }
  eyes(h, [-1, 1].flatMap((s) => [0, 1, 2].map((i): V3 => [s * (0.2 + i * 0.08), 0.17 + i * 0.02, 1.16 - i * 0.18])), 0.05, t);
  jaws(h, [0, -0.08, 1.05], 4, 0.2, 0.6, 0.1 + op * 0.7, 0.09, P, Math.PI / 4, fine);
  tail(m, [[0, y - 0.1, -1.75], [0, y + 0.2, -2.9], [0, y + 1.2, -3.8], [0, y + 2.3, -3.8], [0, y + 2.9, -3.1]], 0.28, 0.13, 10, t, P, 0.4, (s) => {
    for (const x of [-1, 1]) blade(on(s, [x * 0.1, 0, 0], [x * 0.3, 0, 1]), 1.15, 0.24, P.l);
  });
};

/** the spitter: a walking mortar, its sacs swelling before it fires */
const spitter: Draw = (m, t, o) => {
  const P = HIVE,
    fine = o.fine ?? 2,
    w = t * 0.9 * (o.walk ?? 1),
    op = o.open ?? 0.5 + 0.5 * Math.sin(t * 1.3),
    y = 1.42 - op * 0.1;
  trunk(m, [[0, y - 0.05, -1.45], [0, y + 0.02, 0], [0, y + 0.02, 1.25]], (k) => 0.42 + 0.2 * Math.sin(k * 3.1), P, { ribs: 5, n: 6, fine, blade: 0, open: 3.6 });
  const g = 1 + op * 0.12;
  organ(m, [0, y + 0.82, -0.45], [0.66 * g, 0.6 * g, 1.02], 5, P, t);
  organ(m, [0, y - 0.32, 1.12], [0.4 * g, 0.36 * g, 0.46], 2, P, t + 0.6);
  for (const s of [-1, 1]) {
    pipe(m, [[s * 0.5, y + 0.95, 0], [s * 0.72, y + 0.6, 0.75], [s * 0.42, y + 0.28, 1.65]], 0.08, P.a);
    pipe(m, [[s * 0.6, y + 0.5, -1], [s * 0.78, y + 0.18, -0.1], [s * 0.56, y + 0.05, 0.9]], 0.06, P.b);
    leg(m, [s * 0.55, y, 0.85], add([s * 1.5, 0.08, 1.35], stride(w, s > 0 ? 0 : 0.5, 0.35, 0.3)), [0.95, 1.15], 0.17, [s * 0.4, 1, 0.1], P, { claw: 0.5, fine });
    leg(m, [s * 0.58, y, -0.95], add([s * 1.65, 0.08, -1.7], stride(w, s > 0 ? 0.5 : 0, 0.35, 0.3)), [1.1, 1.35], 0.23, [s * 0.4, 1, -0.2], P, { claw: 0.56, fine });
  }
  const h = on(m, [0, y + 0.08, 1.35], [Math.sin(t * 0.6) * 0.1, 0.16 + op * 0.12, 1]);
  lathe(h, [0, 0, 0], [[-0.2, 0.42, 0.38], [0.35, 0.36, 0.33], [0.8, 0.24, 0.24]], 9, P.a, (_, j) => ({ dark: 0.08, lit: 0.36, det: fine && j % 2 ? louvres(0.2, 0.8, 0.2, 0.8, 2) : undefined }));
  /* the nozzle: rings that turn against each other, a lit throat, and four long jaws that steady the shot */
  hoop(h, [0, 0, 0.82], 0.29, 0.06, 0.07, 12, t, P.l, { lit: 0.4 });
  hoop(h, [0, 0, 1.02], 0.22, 0.05, 0.05, 12, -t * 1.4, P.b, { lit: 0.5 });
  h.glow([0, 0, 1], 0.5 + op * 0.35, P.l, 0.45 + op * 0.4);
  jaws(h, [0, 0, 0.55], 4, 0.4, 1.1, 0.12 + op * 0.45, 0.12, P, Math.PI / 4, fine);
  eyes(h, [-1, 1].flatMap((s) => [0, 1].map((i): V3 => [s * (0.14 + i * 0.14), 0.36 - i * 0.05, 0.42])), 0.055, t);
  tail(m, [[0, y - 0.1, -1.4], [0, y - 0.1, -2.2], [0, y + 0.2, -2.9]], 0.24, 0.08, 6, t, P, 0.3, (s) => spike(s, [0, 0, 0], [0, 0, 0.5], 0.08, P.l));
};

/** the lamprey: small and quick, all mouth, scuttling on six legs */
const lamprey: Draw = (m, t, o) => {
  const P = HIVE,
    fine = o.fine ?? 2,
    w = t * 2.1 * (o.walk ?? 1),
    op = o.open ?? 0.5 + 0.5 * Math.sin(t * 2.4),
    at = (k: number): V3 => [Math.sin(t * 5 - k * 5) * 0.16 * (0.3 + k), 0.86 + Math.sin(t * 3.2 - k * 4) * 0.07 + op * 0.25 * (1 - k), 1.5 - k * 3.1],
    N = 13;
  for (let i = 0; i < N; i++) {
    const [a, b] = [i / N, (i + 1) / N],
      r = 0.44 * Math.sin(0.62 + a * 2.2) + 0.03,
      s = on(m, at(b), add(at(a), at(b), -1));
    lathe(s, [0, 0, 0], [[-0.05, r * 0.82, r * 0.7], [0.2, r * 1.08, r * 0.92], [0.27, r * 0.86, r * 0.74]], 9, i % 2 ? P.b : P.a, (_, j) => ({ dark: 0.1, lit: 0.38, det: fine && (j === 0 || j === 4) ? louvres(0.2, 0.8, 0.2, 0.8, 2) : undefined }));
    spike(s, [0, r * 0.85, 0.12], [0, r * 1.9, -0.18], r * 0.2, P.s);
    if (i % 2) for (const x of [-1, 1]) s.glow([x * r, -r * 0.1, 0.1], 0.3, P.l, 0.3);
  }
  const h = on(m, at(0), add(at(0), at(0.08), -1));
  hoop(h, [0, 0, 0.08], 0.36, 0.1, 0.12, 14, 0, P.a, { lit: 0.48, det: fine ? seams(0.5) : undefined });
  h.face(Array.from({ length: 12 }, (_, i): V3 => [Math.cos((i / 12) * TAU) * 0.27, Math.sin((i / 12) * TAU) * 0.27, -0.02]), [0, 0, -1], P.l, { dark: 0.3 });
  h.glow([0, 0, 0.1], 0.7, P.l, 0.45);
  for (const [R, n, q] of [[0.33, 12, 1], [0.21, 8, -1]] as const) for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + t * 0.8 * q;
    spike(h, [Math.cos(a) * R, Math.sin(a) * R, 0.1], [Math.cos(a) * R * (0.42 + op * 0.4), Math.sin(a) * R * (0.42 + op * 0.4), 0.34], 0.045, P.s, 4);
  }
  eyes(h, [-1, 1].flatMap((s) => [0, 1].map((i): V3 => [s * (0.2 + i * 0.16), 0.42 - i * 0.12, 0.06])), 0.045, t);
  for (const s of [-1, 1]) {
    bone(h, [[s * 0.36, -0.1, 0.1], [s * 0.72, -0.2 + Math.sin(t * 9 + s) * 0.04, 0.55], [s * 0.6, -0.32, 1.05 + Math.sin(t * 11 + s) * 0.05]], 0.05, 0.02, 6, P.b, [0.5], 5);
    for (let i = 0; i < 3; i++) {
      const p = at(0.14 + i * 0.22);
      leg(m, [p[0] + s * 0.32, p[1] - 0.05, p[2]], add([s * (1.45 + (i === 1 ? 0.25 : 0)), 0.05, 1.5 - i * 1.1], stride(w, (i + (s > 0 ? 0 : 1)) * 0.5, 0.3, 0.32)), [0.82, 1.15], 0.085, [s * 0.5, 1, 0], P, { toes: 2, claw: 0.26 });
    }
  }
  tail(m, [at(0.98), [0.1, 0.9, -2.4], [-0.1, 1.2, -3.2], [0, 1.7, -3.9]], 0.12, 0.04, 9, t * 1.6, P, 0.45, (s) => blade(s, 0.6, 0.13, P.l));
};

/** brood pods: three on a mat of roots. Each splits into three curled lips, and something small climbs out */
const pods: Draw = (m, t, o) => {
  const P = HIVE,
    fine = o.fine ?? 2;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.3,
      r = 2.9 + (i % 3) * 0.5;
    bone(m, [[Math.cos(a) * 0.5, 0.3, Math.sin(a) * 0.5], [Math.cos(a + 0.15) * r * 0.55, 0.34, Math.sin(a + 0.15) * r * 0.55], [Math.cos(a - 0.1) * r, 0.02, Math.sin(a - 0.1) * r]], 0.24, 0.07, 6, i % 2 ? P.b : P.a, [0.4, 0.75], 6);
    if (i % 3 === 0) m.glow([Math.cos(a) * r * 0.6, 0.45, Math.sin(a) * r * 0.6], 0.6, P.l, 0.25 + 0.2 * Math.sin(t * 2 + i));
  }
  [[0, -0.55, 1.22, 0], [-1.5, 0.95, 0.94, 1.7], [1.55, 0.85, 0.86, 3.1]].forEach(([x, z, k, ph], n) => {
    const op = o.open ?? Math.max(0, Math.min(1, Math.sin(t * 0.7 + ph) * 1.6)),
      /* (built standing up: +z is up) */
      s = on(m, [x, 0.1, z], [Math.sin(t * 0.8 + ph) * 0.03, 1, 0], ph),
      br = 1 + Math.sin(t * 1.8 + ph) * 0.015;
    lathe(s, [0, 0, 0], [[0, 0.52, 0.52], [0.35, 0.9, 0.9], [0.95, 1.02 * br, 1.02 * br], [1.5, 0.86, 0.86], [1.85, 0.6, 0.6]].map((r) => r.map((v) => v * k) as [number, number, number]), 12, P.a, (i, j) => ({ dark: 0.07, lit: 0.3, two: i === 3, det: fine ? (j % 3 === 0 ? louvres(0.2, 0.8, 0.2, 0.8, 3) : (q) => [[q(0.5, 0), q(0.35, 0.5), q(0.5, 1)]]) : undefined }));
    for (let r = 0; r < 6; r++) {
      const a = (r / 6) * TAU,
        f = (R: number, h: number, tw = 0): V3 => [Math.cos(a + tw) * R * k, Math.sin(a + tw) * R * k, h * k];
      bone(s, [f(0.62, 0), f(1.08, 0.75, 0.12), f(0.95, 1.4, 0.24), f(0.66, 1.88, 0.3)], 0.09 * k, 0.055 * k, 7, r % 2 ? P.b : P.s, [0.3, 0.62], 5);
    }
    s.face(Array.from({ length: 10 }, (_, i): V3 => [Math.cos((i / 10) * TAU) * 0.56 * k, Math.sin((i / 10) * TAU) * 0.56 * k, 1.5 * k]), [0, 0, 0], P.l, { dark: 0.28 + op * 0.14 });
    s.glow([0, 0, 1.7 * k], 1.3 * k, P.l, 0.25 + op * 0.5);
    /* three lips, wound round each other shut, curling back as they open */
    for (let q = 0; q < 3; q++) {
      const a = (q / 3) * TAU,
        L = (u: number, h: number): V3 => {
          const g = a + (u - 0.5) * 2.05 * (1 - h * 0.62) + h * 0.9 * (1 - op),
            R = mix(0.62 * (1 - h * h * 0.94), 0.62 + Math.sin(h * 2.4) * 0.72, op);
          return [Math.cos(g) * R * k, Math.sin(g) * R * k, (1.82 + mix(Math.sin(h * 1.5) * 0.85, Math.sin(h * 3.1) * 0.42, op)) * k];
        };
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) s.face([L(j / 3, i / 3), L((j + 1) / 3, i / 3), L((j + 1) / 3, (i + 1) / 3), L(j / 3, (i + 1) / 3)], [0, 0, 1.2 * k], P.a, { dark: 0.1, lit: 0.36, two: true, edge: P.b, det: fine ? seams(0.5) : undefined });
      spike(s, L(0.5, 0.96), add(L(0.5, 1), add(L(0.5, 1), L(0.5, 0.8), -1), 1.2), 0.06 * k, P.l);
    }
    if (n === 0 && op > 0.5) for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + 0.5,
        u = (op - 0.5) * 2;
      bone(s, [[0, 0, 1.5 * k], [Math.cos(a) * 0.3, Math.sin(a) * 0.3, (1.6 + u * 0.7) * k], [Math.cos(a) * 0.7, Math.sin(a) * 0.7, (1.6 + u * 0.35) * k]], 0.06, 0.02, 5, P.b, [0.5], 5);
    }
  });
};

/** the hive queen: low and wide on six long legs, a flower of a head on a short neck, petals of skin and bone round a ring of eyes, four arms, a lamp on a stalk over her
   back, and a lit sac slung under her (Chris: spread her legs, and keep her well away from any film's queen) */
const queen: Draw = (m, t, o) => {
  const P = HIVE,
    fine = o.fine ?? 2,
    w = o.step ?? t * 0.45 * (o.walk ?? 1),
    off = (i: number) => !!o.gone?.(i),
    part = (n: Solid, i: number) => (o.hit?.(i) ? n.sub((p) => p, true) : n),
    fl = o.flare ?? 1,
    low = o.low ?? 0,
    [ds, dc] = [Math.sin(o.dir ?? 0), Math.cos(o.dir ?? 0)],
    op = o.open ?? 0.5 + 0.5 * Math.sin(t * 0.9),
    br = Math.sin(t * 1.2) * 0.05,
    y = RIDE + br - low * 2.5;
  /* the womb, slung behind and under her */
  organ(m, [0, y - 0.3, -1.1], [1.02, 1.05, 1.75], 0, P, t, 1.6 + (o.boss ? op * 3 : 0));
  if (o.boss && op > 0.05) m.glow([0, y - 0.4, 0.6], 2.6, P.l, 0.55 * op, 0.4);
  for (let i = 0; i < 7; i++) {
    const z = 0.7 - i * 0.58,
      r = 1.1 + Math.sin((i / 6) * Math.PI) * 0.42,
      s = on(m, [0, y - i * 0.05, z], [0, 0.06, 1]),
      q = 11,
      g = (j: number): V3 => {
        /* (her ribs draw back off it as she opens) */
        const a = -0.85 + (o.boss ? op * 1.25 : 0) + (j / q) * (4.84 - (o.boss ? op * 2.5 : 0));
        return [Math.cos(a) * r, Math.sin(a) * r, Math.sin(a) * 0.12];
      };
    for (let j = 0; j < q; j++) s.tube(g(j), g(j + 1), 0.13, 0.13, 6, i % 2 ? P.b : P.a, { lit: 0.5 });
    s.block([-0.12, 0.12, -0.3, 0.25], r, [-0.02, 0.02, -0.95, -0.45], r + 0.85, P.s, { lit: 0.5 });
  }
  for (const s of [-1, 1]) {
    pipe(m, [[s * 1.2, y - 0.4, 0.8], [s * 1.62, y - 1.1, -0.4], [s * 1.35, y - 0.9, -1.7], [s * 0.7, y - 0.3, -2.8]], 0.1, P.a);
    for (let i = 0; i < 3; i++) {
      const z = 0.85 - i * 1.35;
      const st = stride(w, (i + (s > 0 ? 0 : 1)) * 0.5, 0.55, 0.7);
      /* (from Chris: her feet point out from her body, the way each leg reaches, not all straight ahead) */
      const ft = footAt(s, i),
        out: V3 = [ft[0] - s * 1.2, 0, (ft[2] - z) * 0.8],
        /* (and her toes bend as she walks: they curl under as the foot comes up, one after another, and open again to land) */
        up = st[1] / 0.7,
        toes = (j: number) => 0.92 + up * (0.85 - st[2] * 1.1 + 0.25 * Math.sin(j * 1.3));
      leg(m, [s * 1.2, y - 0.25, z], add(ft, [st[2] * ds, st[1] + 0.62, st[2] * dc]), [4.3, 5.7], 0.36, [s * 0.2, 1, 0], P, { toes: 3, claw: 1.9, curl: toes, out, fine });
    }
  }
  /* what hangs under her */
  for (let i = 0; i < 9; i++) {
    const x = ((i % 3) - 1) * 0.62,
      z = 0.2 - Math.floor(i / 3) * 1.05,
      f = (k: number): V3 => [x + Math.sin(t * 1.2 + i + k * 2) * 0.28 * k, y - 1.25 - k * (1 + (i % 4) * 0.28), z + Math.cos(t + i * 1.7) * 0.2 * k];
    for (let j = 0; j < 4; j++) m.tube(f(j / 4), f((j + 1) / 4), 0.08 - j * 0.014, 0.066 - j * 0.014, 5, i % 2 ? P.b : P.a, { lit: 0.44 });
    m.glow(f(1), 0.32, P.l, 0.4);
  }
  /* her fists work as she walks: each finger loosens and closes again in turn, in time with her steps */
  const grip = (s: number) => (j: number) => 1.85 + 0.42 * Math.sin(w * TAU + (s > 0 ? 0 : Math.PI) - j * 0.6);
  /* her trunk: low, and stretched out toward you */
  const T: V3[] = [[0, y + 0.1, 0.4], [0, y + 1.1, 1.4], [0, y + 2.1, 2.6], [0, y + 2.7, 3.7]],
    up = (k: number) => curve(T, k);
  trunk(m, T, (k) => 0.92 - k * 0.42 + Math.sin(k * 3.1) * 0.2, P, { ribs: 8, n: 7, fine, blade: 0.8, open: 4.7 });
  for (const s of [-1, 1]) {
    /* great arms, then a small pair folded at her chest */
    const gi = s > 0 ? 0 : 1;
    const sh = add(shoulder(s), [0, br - low * 2.5, 0]),
      hd: V3 = o.boss ? add(hand(s, op, o.lift?.(gi) ?? 0), [0, Math.sin(t * 1.4 + s) * 0.12 - low * 3.4, 0]) : add(hand(s, op, 0), [0, Math.sin(t * 1.4 + s) * 0.15, 0]);
    if (off(gi)) stump(m, sh, add(sh, [s * 0.9, -0.3, 0.5]), 0.24, P);
    else leg(part(m, gi), sh, hd, [3.1, 3.3], 0.29, [s * 0.8, 0.9, -0.5], P, { toes: 4, claw: 2.6, curl: grip(s), thumb: -s, fine });
    if (off(gi + 2)) stump(m, add(up(0.48), [s * 0.6, 0, 0.35]), add(up(0.48), [s * 0.9, -0.2, 0.8]), 0.13, P);
    else leg(part(m, gi + 2), add(up(0.48), [s * 0.6, 0, 0.35]), [s * (0.6 + op * 0.4), y + 0.6 + Math.sin(t * 2 + s) * 0.1, 4.3], [1.15, 1.5], 0.13, [s, -0.4, 0], P, { toes: 3, claw: 1.2, curl: grip(-s), thumb: -s });
  }
  /* her face: a round boss with a ring of eyes and a ring of teeth, and nothing like a skull */
  const h = on(m, up(1), [Math.sin(t * 0.6) * 0.14, -0.1 + op * 0.1, 1]);
  lathe(h, [0, 0, 0], [[-0.5, 0.55, 0.55], [0.05, 1.05, 1.05], [0.5, 1.12, 1.12], [0.85, 0.84, 0.84], [0.95, 0.5, 0.5]], 12, P.a, (i) => ({ dark: 0.1, lit: 0.38, det: fine && i === 1 ? seams(0.5) : undefined }));
  /* nine petals round it, in three parts: her left, over the top and her right. Folded shut as she walks in, then she blooms */
  const sec = (i: number) => 4 + Math.min(2, Math.floor(i / 3)),
    petal = (i: number, e: number) => (k: number): V3 => {
      const long = i % 2 ? 0.86 : 1,
        a = ((i - 4) / 4) * 2.45 + e * 0.33 * Math.sin(Math.PI * Math.min(1, 0.12 + k * 0.88) ** 0.75),
        breathe = 1 + 0.05 * Math.sin(t * 0.9 + i),
        R = 0.95 + (0.35 + 2.75 * fl) * k * long * breathe,
        z = 0.2 + (1 - fl) * 3 * k + fl * (1.15 * Math.sin(k * 2.5) - 1.1 * k * k) + (e ? 0.22 : 0) * Math.sin(k * Math.PI);
      return [Math.sin(a) * R, Math.cos(a) * R, z];
    };
  for (let i = 0; i < 9; i++) {
    const mid = petal(i, 0);
    if (off(sec(i))) {
      stump(h, mid(0), mid(0.2 + 0.06 * (i % 3)), 0.15, P);
      continue;
    }
    const q = part(h, sec(i));
    for (const e of [-1, 1]) skin(q, mid, petal(i, e), [0, 0, 0], P, { n: 5, j: 1, fine, col: i % 2 ? P.k : P.a });
    for (let k = 0; k < 4; k++) q.tube(mid(k / 4), mid((k + 1) / 4), 0.15 - k * 0.028, 0.122 - k * 0.028, 6, P.b, { lit: 0.5 });
    spike(h, mid(1), add(mid(1), add(mid(1), mid(0.86), -1), 1.6), 0.09, P.l);
    h.glow(mid(0.55), 0.42, P.l, 0.35);
  }
  eyes(h, Array.from({ length: 10 }, (_, i): V3 => [Math.sin((i / 10) * TAU) * 0.93, Math.cos((i / 10) * TAU) * 0.93, 0.8]), 0.1, t);
  jaws(h, [0, 0, 0.85], 7, 0.42, 0.75, 0.15 + op * 0.6, 0.1, P, Math.PI / 2, 0);
  h.glow([0, 0, 1.05], 1.1, P.l, 0.35 + op * 0.4);
  /* the lamp on its stalk: what sends the seekers */
  const T0 = STING.map((p, i): V3 => [p[0], p[1] - low * (1 + i * 1.1), p[2] - low * i * 0.6]);
  if (off(7)) tail(m, T0.slice(0, 3), 0.4, 0.26, 8, t * 0.8, P, 0.4, (s) => s.glow([0, 0, 0], 0.7, P.l, 0.4));
  else
    tail(part(m, 7), T0, 0.42, 0.15, 15, t * 0.8, P, 0.4, (s) => {
      lathe(s, [0, 0, 0.75], [[-0.75, 0.16, 0.16], [-0.35, 0.62, 0.62], [0.15, 0.74, 0.74], [0.6, 0.5, 0.5], [0.85, 0.1, 0.1]], 8, P.l, () => ({ dark: 0.4, lit: 0.5 }));
      s.glow([0, 0, 0.8], 2.4, P.l, 0.55 + 0.15 * Math.sin(t * 2.6));
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU,
          at = (r: number, z: number): V3 => [Math.cos(a) * r, Math.sin(a) * r, z];
        bone(s, [at(0.15, -0.1), at(0.95, 0.5), at(0.8, 1.5)], 0.1, 0.03, 5, P.b, [0.5], 5);
      }
    });
};
/** what's left of a limb: a torn end, still glowing */
function stump(m: Solid, a: V3, b: V3, r: number, P: Pal) {
  m.tube(a, b, r, r * 0.7, 6, P.b, { dark: 0.08, lit: 0.34 });
  m.glow(b, r * 2.4, P.l, 0.45);
}

export const WALKERS = { stalker, guard, spitter, lamprey, pods, queen };
