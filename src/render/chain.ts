/* The three long ones, solid and in detail: the neon worm (a boring machine that's come alive), the dragon and the giant eel. Each is drawn a segment
   at a time, but every segment points along the body to the one in front, and reaches back to the one behind, so together they read as one creature. */
import { ECOL, FAR } from '../config';
import { X, Y } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import type { Enemy, V3 } from '../types';
import { skin } from './bossGunship';
import { cs } from './camera';
import { rec } from './record';
import { dets, louvres, seams, Solid, type Look } from './solid';

export const isChain = (t: string): t is 'worm' | 'dragon' | 'eel' => t === 'worm' || t === 'dragon' || t === 'eel';

const STEEL = '#b4c6d8',
  BONE = '#ffe9c8',
  AMBER = '#ffb02e',
  FIRE = '#ff5a2a',
  sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit = (a: V3): V3 => {
    const d = Math.hypot(...a) || 1;
    return [a[0] / d, a[1] / d, a[2] / d];
  },
  where = (e: Enemy): V3 => [X(e.z) + e.ox, Y(e.z) + e.oy, e.z];

/** a ring of n points round the body: along it, half width, half height, and how far up its middle is */
const ring = (z: number, w: number, h: number, n = 8, y = 0): V3[] => Array.from({ length: n }, (_, i) => [Math.cos(((i + 0.5) / n) * 6.2832) * w, y + Math.sin(((i + 0.5) / n) * 6.2832) * h, z]);

/** the segments either side of each one, found once a frame */
const near = new Map<Enemy, [Enemy | undefined, Enemy | undefined]>();
export function linkChains() {
  near.clear();
  const bodies = new Map<object, Enemy[]>();
  for (const e of G.en)
    if (e.grp && isChain(e.type) && !e.gone && !e.drop) {
      const l = bodies.get(e.grp);
      if (l) l.push(e);
      else bodies.set(e.grp, [e]);
    }
  for (const l of bodies.values()) {
    l.sort((a, b) => a.idx! - b.idx!);
    l.forEach((e, i) => {
      /* (a worm shot through the middle is two worms) */
      const ok = (o?: Enemy) => (o && (e.type !== 'worm' || Math.abs(o.idx! - e.idx!) === 1) ? o : undefined);
      near.set(e, [ok(l[i - 1]), ok(l[i + 1])]);
    });
  }
}

/** one segment at w */
export function drawChain(o: Enemy, w: V3) {
  const type = o.type as 'worm' | 'dragon' | 'eel',
    i = o.idx || 0,
    n = o.grp?.n ?? 8,
    s = 1,
    [pre, post] = near.get(o) ?? [],
    a = pre && where(pre),
    b = post && where(post);
  /* which way it points: along the body. A head turns to look at you too, and one falling on its own tumbles */
  let f: V3 = a || b ? unit(sub(a ?? w, b ?? w)) : [Math.sin(o.t * 2) * 0.5, 0.2, -1],
    up: V3 = [Math.sin(o.t * 1.3 - i * 0.6) * 0.25, 1, 0];
  if (o.drop?.fl != null) {
    /* (floating: it lies along the water, turning slowly and rocking) */
    const h = i * 2.4 + o.t * 0.12,
      k = S.calm ? 0 : Math.sin(o.t * 1.5 + i) * 0.22;
    f = [Math.sin(h), k * 0.5, Math.cos(h)];
    up = [k, 1, 0];
  } else if (type === 'eel') {
    const k = o.side ?? 1,
      g = o.ang ?? 0;
    f = [Math.cos(g), Math.sin(g), 0];
    up = [-Math.sin(g) * k, Math.cos(g) * k, 0];
  } else if (!i) f = unit([f[0] * 0.8, f[1] * 0.5, Math.min(0, f[2]) * 0.8 - 0.75]);
  const r = unit(cross(up, f)),
    u = cross(unit(f), r),
    q = unit(f),
    c = cs(...w),
    m = new Solid((p) => [w[0] + (r[0] * p[0] + u[0] * p[1] + q[0] * p[2]) * s, w[1] + (r[1] * p[0] + u[1] * p[1] + q[1] * p[2]) * s, w[2] + (r[2] * p[0] + u[2] * p[1] + q[2] * p[2]) * s], o.hit > 0, 1, undefined, 0.32),
    /* half the way to the next one back, so there's never a gap */
    len = Math.min(type === 'eel' ? 6 : 2.8, Math.max(0.9, b || a ? Math.hypot(...sub(b ?? a!, w)) / s : 1.6)),
    fine = rec.full || c[2] < (type === 'eel' ? 90 : 48);
  if (c[2] > FAR) return;
  (type === 'worm' ? worm : type === 'dragon' ? dragon : eel)(m, i, n, len, o.t, fine);
  if (o.drop?.fl != null) {
    /* foam round it, and the splash it made going in: a ring spreading out and spray falling back */
    const fl = o.drop.fl,
      v = new Solid((p) => [w[0] + p[0], w[1] + p[1], w[2] + p[2]]),
      hoop = (r: number): V3[] => Array.from({ length: 13 }, (_, k): V3 => [Math.cos((k / 12) * 6.2832) * r, -0.1, Math.sin((k / 12) * 6.2832) * r]);
    v.lines([hoop(2.6 + (S.calm ? 0 : Math.sin(o.t * 1.6 + i) * 0.3))], '#dff6ff', 1, 0.5, 0.2);
    if (fl < 1.1) {
      const q = 1 - fl / 1.1;
      v.lines([hoop(2 + fl * 7)], '#dff6ff', 1.6, q, 0.2);
      v.lines(Array.from({ length: 9 }, (_, k): V3[] => {
        const g = k * 0.698 + i,
          y = Math.max(0, (5 + (k % 3) * 2) * fl * 2 - 9 * fl * fl * 1.6),
          d = 1 + fl * 3;
        return [[Math.cos(g) * d, y, Math.sin(g) * d], [Math.cos(g) * d * 1.12, y + 1.1 * q, Math.sin(g) * d * 1.12]];
      }), '#dff6ff', 1.5, q, 0.3);
    }
    v.paint();
  }
  m.paint();
}

function worm(m: Solid, i: number, n: number, len: number, t: number, fine: boolean) {
  const C = ECOL.worm,
    A: Look = { dark: 0.14, lit: 0.42 },
    st: Look = { dark: 0.14, lit: 0.4 };
  if (!i) {
    /* the head: a collar, and three hooked jaws round a furnace, opening and closing */
    const gape = S.calm ? 0.5 : 0.5 + Math.sin(t * 3) * 0.3;
    skin(m, [ring(-1.2, 0.7, 0.7), ring(-0.3, 1.15, 1.15), ring(0.5, 1.2, 1.2), ring(0.8, 0.95, 0.95)], C, A, (j, k) => (!fine ? undefined : j === 1 ? (k % 2 ? louvres(0.15, 0.85, 0.2, 0.8, 2) : seams(0.5)) : j === 0 ? seams(0.5) : undefined));
    m.tube([0, 0, 0.7], [0, 0, 0.86], 0.86, 0.72, 10, FIRE, { dark: 0.3, lit: 0.4, bias: 0.3 });
    m.glow([0, 0, 1], 1.5, AMBER, 0.85, 0.5);
    for (let k = 0; k < 3; k++) {
      const g = 1.5708 + k * 2.0944,
        [x, y] = [Math.cos(g), Math.sin(g)],
        /* a point on a jaw: how far out, sideways, and forward */
        P = (d: number, e: number, z: number): V3 => [x * d - y * e, y * d + x * e, z],
        o0 = 1.05,
        o1 = 1.35 + gape * 0.35,
        o2 = 0.45 + gape * 0.65,
        jaw = (d: number, e: number, h: number, z: number): V3[] => [P(d - h, -e, z), P(d - h, e, z), P(d + h, e * 0.6, z), P(d + h, -e * 0.6, z)];
      skin(m, [jaw(o0, 0.5, 0.2, 0.4), jaw(o1, 0.42, 0.18, 1.3), jaw((o1 + o2) / 2 + 0.12, 0.24, 0.13, 2), jaw(o2, 0.04, 0.04, 2.7)], C, { ...A, bias: 0.4 }, (j) => (fine && j < 2 ? seams(0.5) : undefined));
      if (fine) for (const [d, z] of [[o1 - 0.2, 1.25], [o1 - 0.28, 1.65]]) for (const e of [-0.18, 0.18]) m.lines([[P(d, e, z), P(d - 0.38, e, z + 0.1)]], BONE, 2, 1, 0.5);
      /* an eye between each pair of jaws */
      m.glow([-x * 1.18, -y * 1.18, 0.45], 0.5, '#fff0a0', 0.95, 0.8);
      m.block([-x * 1.15 - 0.16, -x * 1.15 + 0.16, 0.2, 0.62], -y * 1.15 - 0.16, [-x * 1.15 - 0.12, -x * 1.15 + 0.12, 0.25, 0.7], -y * 1.15 + 0.16, STEEL, { ...st, bias: 0.6 });
    }
    return;
  }
  /* a segment: an armour plate flared over the one behind, a steel joint, hooks to grip the tunnel, and heat in the gap */
  const k = Math.max(0.42, 1 - Math.max(0, i - n + 4) * 0.17) * (i % 2 ? 1 : 0.94),
    h = len / 2;
  if (i === n - 1) {
    skin(m, [ring(-1.9, 0.05, 0.05, 6), ring(-0.6, 0.42, 0.42, 6), ring(h, 0.5, 0.5, 6)], C, A, () => (fine ? seams(0.5) : undefined));
    for (let j = 0; j < 3; j++) {
      const g = 1.5708 + j * 2.0944;
      m.face([[Math.cos(g) * 0.4, Math.sin(g) * 0.4, 0.2], [Math.cos(g) * 1.15, Math.sin(g) * 1.15, -0.9], [Math.cos(g) * 0.3, Math.sin(g) * 0.3, -0.8]], [0, 0, 5], AMBER, { two: true, dark: 0.16, lit: 0.3 });
    }
    return;
  }
  m.tube([0, 0, -len * 0.62], [0, 0, -h * 0.5], 0.52 * k, 0.6 * k, 8, STEEL, st);
  m.glow([0, 0, -h - 0.05], 0.85 * k, FIRE, 0.6);
  skin(m, [ring(-h * 0.75, 0.98 * k, 0.98 * k), ring(-h * 0.1, 0.92 * k, 0.92 * k), ring(h * 0.85, 0.62 * k, 0.62 * k)], C, { ...A, bias: 0.2 }, (j, e) => (!fine ? undefined : j ? (e % 2 ? seams(0.5) : undefined) : e % 2 ? louvres(0.2, 0.8, 0.25, 0.75, 1) : seams(0.5)));
  for (const s of [-1, 1]) {
    m.face([[s * 0.8 * k, 0.1, h * 0.35], [s * 1.55 * k, -0.12, -h * 0.5], [s * 1.75 * k, -0.4, -h * 1.05], [s * 0.86 * k, 0, -h * 0.55]], [0, 3, 0], AMBER, { two: true, dark: 0.16, lit: 0.34, bias: 0.3 });
    if (fine) m.face([[s * 0.16 * k, 0.86 * k, h * 0.3], [s * 0.16 * k, 1.28 * k, -h * 0.75], [s * 0.1 * k, 0.94 * k, -h * 0.6]], [0, 0, 0], STEEL, { two: true, ...st, bias: 0.4 });
  }
}

function dragon(m: Solid, i: number, n: number, len: number, t: number, fine: boolean) {
  const C = ECOL.dragon,
    PALE = '#ffc3d6',
    A: Look = { dark: 0.13, lit: 0.42 },
    slab = (z: number, x: number, y0: number, y1: number): V3[] => [[-x, y0, z], [x, y0, z], [x * 0.9, (y0 + y1) / 2, z], [x * 0.5, y1, z], [-x * 0.5, y1, z], [-x * 0.9, (y0 + y1) / 2, z]];
  if (!i) {
    /* the skull: heavy brows over a long snout, and a jaw hanging open with fire in its throat */
    const g = S.calm ? 0.42 : 0.42 + Math.sin(t * 1.7) * 0.16,
      J = (x: number, y: number, z: number): V3 => [x, -0.35 + y * Math.cos(g) - (z + 0.4) * Math.sin(g), -0.4 + y * Math.sin(g) + (z + 0.4) * Math.cos(g)],
      jaw = (z: number, x: number, y0: number, y1: number): V3[] => [J(-x * 0.7, y0, z), J(x * 0.7, y0, z), J(x, y1, z), J(-x, y1, z)];
    skin(m, [slab(-1.7, 0.75, -0.6, 0.6), slab(-0.7, 1.15, -0.45, 1), slab(0.4, 1.05, -0.35, 0.95), slab(1.2, 0.66, -0.3, 0.52), slab(2.4, 0.56, -0.3, 0.38), slab(3.05, 0.36, -0.26, 0.2)], C, A, (_, k) => (!fine ? undefined : k === 3 ? dets(seams(0.5), louvres(0.25, 0.75, 0.2, 0.8, 1)) : k === 2 || k === 4 ? seams(0.5) : undefined));
    skin(m, [jaw(-0.6, 0.85, -0.45, -0.05), jaw(0.9, 0.62, -0.38, -0.05), jaw(2.6, 0.3, -0.24, -0.04)], C, A, () => (fine ? seams(0.5) : undefined));
    m.glow([0, -0.45, 0.6], 1.5, FIRE, 0.85, 0.2);
    for (const s of [-1, 1]) {
      /* teeth, top and bottom */
      const top: V3[][] = [],
        low: V3[][] = [];
      for (let k = 0; k < (fine ? 6 : 3); k++) {
        const z = 0.9 + k * (fine ? 0.4 : 0.8),
          x = 0.6 - z * 0.06,
          l = k === (fine ? 4 : 2) ? 0.6 : 0.36;
        top.push([[s * x, -0.3, z - 0.12], [s * (x - 0.04), -0.3 - l, z + 0.04], [s * x, -0.3, z + 0.14]]);
        low.push([J(s * (x - 0.1), -0.04, z - 0.3), J(s * (x - 0.12), 0.3, z - 0.2), J(s * (x - 0.1), -0.04, z - 0.08)]);
      }
      for (const q of [...top, ...low]) m.face(q, [0, q[0][1], q[0][2]], BONE, { two: true, dark: 0.35, lit: 0.45, lw: 0.8, bias: 0.4 });
      /* an angry eye under a ridge, a nostril, and cheek spikes */
      m.face([[s * 1.08, 0.5, 0.25], [s * 0.92, 0.4, 0.95], [s * 0.98, 0.62, 0.8], [s * 0.98, 0.76, 0.3]], [0, 0.4, 0.4], AMBER, { two: true, dark: 0.7, lit: 0.3, bias: 0.6 });
      m.glow([s * 1.06, 0.56, 0.6], 0.55, AMBER, 0.8, 0.8);
      m.block([s * 0.82 - 0.3, s * 0.82 + 0.3, -0.3, 1.2], 0.76, [s * 0.86 - 0.14, s * 0.86 + 0.14, -0.6, 0.9], 1.08, PALE, { ...A, bias: 0.5 });
      if (fine) m.glow([s * 0.26, 0.26, 2.95], 0.35, FIRE, 0.7, 0.6);
      /* horns sweeping back, a smaller pair below them, a frill behind the jaw */
      const horn = (x: number, y: number, r: number, l: number) => {
        const P: V3[] = [[s * x, y, -0.9], [s * (x + 0.35 * l), y + 0.55 * l, -1.7 * l], [s * (x + 0.5 * l), y + 0.6 * l, -2.7 * l], [s * (x + 0.35 * l), y + 1.05 * l, -3.7 * l]];
        for (let k = 0; k < 3; k++) m.tube(P[k], P[k + 1], r * (1 - k * 0.32), Math.max(0.02, r * (0.68 - k * 0.32)), 6, BONE, { dark: 0.2, lit: 0.46, bias: 0.3, det: fine ? seams(0.5) : undefined });
      };
      horn(0.62, 0.8, 0.27, 1);
      if (fine) horn(1, 0.1, 0.18, 0.62);
      m.face([[s * 1, 0.4, -0.8], [s * 2, 0.9, -2], [s * 1.75, 0.25, -1.9], [s * 2.05, -0.3, -2.1], [s * 1.6, -0.6, -1.7], [s * 0.85, -0.6, -0.9]], [0, 0, 1], C, { two: true, dark: 0.12, lit: 0.26, a: 0.85, det: fine ? () => [[[s * 0.95, 0, -0.85], [s * 2, 0.9, -2]], [[s * 0.95, 0, -0.85], [s * 2.05, -0.3, -2.1]]] : undefined });
      /* whiskers, drifting */
      const v = S.calm ? 0 : Math.sin(t * 2 + s) * 0.3;
      m.lines([[[s * 0.4, 0, 2.9], [s * 1.3, 0.4 + v * 0.4, 2.7], [s * 2, 0.1 + v, 1.7], [s * 2.6, 0.5 + v * 1.5, 0.5], [s * 2.9, 0.2 + v * 2, -0.6]]], AMBER, 1.6, 0.95, 0.4);
    }
    /* a crest down the middle of its head */
    for (let k = 0; k < 3; k++) m.face([[0, 0.95 - k * 0.08, 0.3 - k * 0.7], [0, 1.75 - k * 0.1, -0.6 - k * 0.7], [0, 0.95 - k * 0.12, -0.4 - k * 0.7]], [1, 0, 0], AMBER, { two: true, dark: 0.18, lit: 0.34, bias: 0.4 });
    return;
  }
  const back = n - 1 - i,
    k = back < 4 ? 0.5 + back * 0.13 : i === 1 ? 0.9 : 1,
    h = len / 2;
  if (!back) {
    /* the tail: a last taper, and a fan of blades */
    skin(m, [ring(-1.4, 0.12, 0.12, 6), ring(h, 0.5, 0.5, 6)], C, A, () => (fine ? seams(0.5) : undefined));
    for (const [x, y, z] of [[0, 1.25, -2.5], [0, -1, -2.4], [1.3, 0.3, -2.7], [-1.3, 0.3, -2.7]]) m.face([[x * 0.1, y * 0.1, -0.5], [x * 0.75, y * 0.75, -1.2], [x, y, z], [x * 0.12, y * 0.12, -1.7]], [0, 0, 5], AMBER, { two: true, dark: 0.16, lit: 0.34, det: fine ? () => [[[x * 0.1, y * 0.1, -1], [x, y, z]]] : undefined });
    return;
  }
  /* a segment: rows of scales flaring back, pale plates under the belly, and a tall blade along its spine */
  skin(m, [ring(-h - 0.2, 0.72 * k, 0.72 * k), ring(-h * 0.8, 1.06 * k, 1.06 * k), ring(h * 0.1, 0.94 * k, 0.94 * k), ring(h + 0.1, 0.7 * k, 0.7 * k)], C, A, (j, e) => {
    if (!fine || !j) return undefined;
    if (e === 5 || e === 6) return louvres(0.05, 0.95, 0.05, 0.95, 2);
    /* (scales: a row of points along each panel) */
    return (q) => [[q(0, 0), q(0.45, 0.25), q(0, 0.5), q(0.45, 0.75), q(0, 1)], [q(0.5, 0), q(0.95, 0.25), q(0.5, 0.5), q(0.95, 0.75), q(0.5, 1)]];
  });
  m.block([-0.46 * k, 0.46 * k, -h * 0.85, h * 0.7], -1.08 * k, [-0.62 * k, 0.62 * k, -h * 0.75, h * 0.8], -0.72 * k, PALE, { ...A, bias: 0.2 });
  m.face([[0, 0.85 * k, h * 0.7], [0, 1.95 * k, -h * 0.85], [0, 1.35 * k, -h * 0.6], [0, 0.95 * k, -h * 0.85]], [1, 0, 0], AMBER, { two: true, dark: 0.18, lit: 0.36, bias: 0.3, det: fine ? () => [[[0, 0.9 * k, 0], [0, 1.95 * k, -h * 0.85]]] : undefined });
  if (i === 2) {
    /* the wings: a long arm, three fingers, and skin stretched between them. They beat slowly */
    const flap = S.calm ? 0.25 : Math.sin(t * 2.6) * 0.45 + 0.2;
    for (const s of [-1, 1]) {
      const W = (x: number, y: number, z: number): V3 => [s * (0.7 + x * Math.cos(flap) - y * Math.sin(flap)), 0.5 + x * Math.sin(flap) + y * Math.cos(flap), z],
        root = W(0, 0, 0.4),
        elbow = W(1.9, 0.9, 0.2),
        wrist = W(3.4, 0.7, 1),
        tips = [W(6, 0.5, -0.4), W(5, 0, -2), W(3.4, -0.3, -2.7)],
        rear = W(0.2, -0.2, -1.8),
        web: Look = { two: true, dark: 0.12, lit: 0.26, a: 0.82, lw: 0.9 };
      for (const q of [[wrist, tips[0], W(5.2, 0.2, -1), tips[1]], [wrist, tips[1], W(4, -0.1, -1.9), tips[2]], [wrist, tips[2], W(1.9, -0.1, -1.9), elbow], [elbow, W(1.9, -0.1, -1.9), rear, root]]) m.face(q, [s * 2, 6, 0], C, web);
      for (const [p, q, a, b] of [[root, elbow, 0.2, 0.15], [elbow, wrist, 0.15, 0.11], [wrist, tips[0], 0.1, 0.03], [wrist, tips[1], 0.09, 0.03], [wrist, tips[2], 0.09, 0.03]] as [V3, V3, number, number][]) m.tube(p, q, a, b, 5, PALE, { dark: 0.2, lit: 0.4, bias: 0.3 });
      m.tube(wrist, W(3.7, 1, 1.7), 0.1, 0.01, 5, BONE, { dark: 0.3, lit: 0.4, bias: 0.4 });
    }
  }
  if (fine && (i === 3 || i === n - 4))
    /* two pairs of clawed legs, tucked in as it flies */
    for (const s of [-1, 1]) {
      const p: V3[] = [[s * 0.75 * k, -0.4, 0.2], [s * 1.45, -1, -0.2], [s * 1.35, -1.6, 0.5]];
      m.tube(p[0], p[1], 0.26, 0.2, 6, C, { ...A, bias: 0.3 });
      m.tube(p[1], p[2], 0.18, 0.12, 6, C, { ...A, bias: 0.3 });
      for (const e of [-0.28, 0, 0.28]) m.lines([[p[2], [p[2][0] + e, -1.75, 0.85], [p[2][0] + e * 1.3, -2, 0.95]]], BONE, 1.8, 1, 0.4);
    }
}

function eel(m: Solid, i: number, n: number, len: number, t: number, fine: boolean) {
  const C = ECOL.eel,
    PALE = '#c9ceff',
    LIT = '#ffe14d',
    GILL = '#ff5ad0',
    A: Look = { dark: 0.12, lit: 0.4 },
    wave = (k: number) => (S.calm ? 0 : Math.sin(t * 5 - (i + k) * 1.1) * 0.35);
  if (!i) {
    /* the head: a long wedge with a gaping, needle-toothed mouth */
    const g = 0.4 + (S.calm ? 0 : Math.sin(t * 2.2) * 0.12),
      J = (x: number, y: number, z: number): V3 => [x, -0.5 + y * Math.cos(g) - z * Math.sin(g), y * Math.sin(g) + z * Math.cos(g)],
      top = (z: number, w: number, y0: number, y1: number): V3[] => [[-w, y0, z], [w, y0, z], [w * 0.9, y0 + (y1 - y0) * 0.6, z], [w * 0.35, y1, z], [-w * 0.35, y1, z], [-w * 0.9, y0 + (y1 - y0) * 0.6, z]],
      jaw = (z: number, w: number, y0: number): V3[] => [J(-w * 0.6, y0, z), J(w * 0.6, y0, z), J(w, 0, z), J(-w, 0, z)];
    skin(m, [top(-3.2, 1.5, -2, 2.1), top(-1, 1.95, -1, 2.35), top(1.2, 1.7, -0.45, 1.9), top(3.6, 1.05, -0.2, 1.15), top(5.4, 0.35, 0, 0.45)], C, A, (_, k) => (!fine ? undefined : k === 3 ? seams(0.33, 0.67) : k === 2 || k === 4 ? dets(seams(0.5), louvres(0.2, 0.8, 0.3, 0.7, 1)) : undefined));
    skin(m, [jaw(-1.4, 1.75, -1.4), jaw(1.6, 1.3, -1), jaw(4.9, 0.4, -0.35)], C, A, () => (fine ? seams(0.5) : undefined));
    m.glow([0, -0.8, 1.2], 2.6, GILL, 0.6, 0.3);
    for (const s of [-1, 1]) {
      const N = fine ? 9 : 4;
      for (let k = 0; k < N; k++) {
        const z = 0.9 + (k / N) * 4.2,
          w = 1.72 - z * 0.24,
          l = 0.7 + ((k * 7) % 3) * 0.28;
        for (const q of [
          [[s * w, -0.35 + z * 0.05, z - 0.16], [s * w * 0.95, -0.35 - l, z + 0.12], [s * w, -0.35 + z * 0.05, z + 0.16]],
          [J(s * w * 0.86, 0, z - 0.3), J(s * w * 0.8, l * 0.9, z - 0.05), J(s * w * 0.86, 0, z + 0.02)],
        ] as V3[][])
          m.face(q, [0, q[0][1], q[0][2]], BONE, { two: true, dark: 0.35, lit: 0.45, lw: 0.8, bias: 0.6 });
      }
      /* a round, staring eye in a socket, glowing gill slits, and a frill behind them */
      m.tube([s * 1.5, 1.15, 1.1], [s * 1.86, 1.2, 1.2], 0.62, 0.5, 10, PALE, { ...A, bias: 0.6 });
      m.tube([s * 1.86, 1.2, 1.2], [s * 1.98, 1.2, 1.22], 0.4, 0.2, 8, LIT, { dark: 0.7, lit: 0.3, bias: 0.9 });
      m.glow([s * 2, 1.2, 1.25], 1, LIT, 0.7, 1);
      m.lines([0, 0.6, 1.2].map((d): V3[] => [[s * 1.9, 1.1, -0.9 - d], [s * 2.05, 0.2, -1.2 - d], [s * 1.85, -0.8, -0.9 - d]]), GILL, 2.4, 1, 0.9);
      m.face([[s * 1.5, 1.4, -1.9], [s * 3.1, 2.1, -3.4], [s * 2.7, 1.1, -3.3], [s * 3.4, 0.2, -3.9], [s * 2.6, -0.4, -3.3], [s * 2.8, -1.5, -3.6], [s * 1.5, -1.2, -2]], [0, 0, 1], GILL, { two: true, dark: 0.12, lit: 0.24, a: 0.85, det: fine ? () => [[[s * 1.5, 0.6, -1.9], [s * 3.1, 2.1, -3.4]], [[s * 1.5, 0.2, -1.9], [s * 3.4, 0.2, -3.9]], [[s * 1.5, -0.4, -1.9], [s * 2.8, -1.5, -3.6]]] : undefined });
    }
    /* the lure, swaying ahead of it on a jointed stalk */
    const v = wave(0);
    m.lines([[[0, 2.2, 0.4], [v * 0.4, 3.8, 1.6], [v, 4.2, 3.6], [v * 1.6, 3.3, 5]]], PALE, 2.2, 1, 0.5);
    m.tube([v * 1.6, 3.4, 5], [v * 1.6, 2.7, 5.1], 0.3, 0.16, 7, LIT, { dark: 0.7, lit: 0.3, bias: 0.6 });
    m.glow([v * 1.6, 3, 5.1], 2, LIT, 0.95, 0.8);
    return;
  }
  /* a segment: a tall oval body running into the next, a row of lamps down its side, and a rippling fin above and below */
  const at = (j: number) => Math.max(0.12, Math.min(1, (n - j) / 6)) * (j === 1 ? 0.95 : 1),
    k0 = at(i),
    k1 = at(i + 1),
    h = len / 2 + 0.15;
  skin(m, [ring(-h, 1.45 * k1, 2 * k1), ring(0, 1.62 * k0, 2.2 * k0), ring(h, 1.5 * k0, 2.05 * k0)], C, A, (_, e) => (!fine ? undefined : e === 0 || e === 3 || e === 4 || e === 7 ? seams(0.5) : e === 5 || e === 6 ? louvres(0.1, 0.9, 0.1, 0.9, 2) : undefined));
  for (const s of [-1, 1]) {
    if (m.sees([s * 1.5 * k0, 0, 0], [s, 0, 0])) {
      m.lines([[[s * 1.6 * k0, 0, -h], [s * 1.68 * k0, 0, h]]], PALE, 1.4, 0.9, 0.8);
      for (const z of fine ? [-h * 0.5, h * 0.5] : [0]) m.glow([s * 1.72 * k0, 0, z], 0.75 * k0, LIT, 0.85, 1);
    }
    /* the fin: spines with skin between them, above (s = 1) and below */
    const y = s * 1.95,
      e0 = s * (3.7 - (s < 0 ? 0.5 : 0));
    m.face([[0, y * k0, h], [wave(0) * k0, e0 * k0, h * 0.45], [wave(0.5) * k0, e0 * 0.82 * k0, 0], [wave(0.5) * k1, e0 * k1, -h * 0.55], [wave(1) * k1, e0 * 0.8 * k1, -h], [0, y * k1, -h]], [9, 0, 0], GILL, {
      two: true, dark: 0.12, lit: 0.26, a: 0.85, bias: -0.3,
      det: fine ? () => [[[0, y * k0, h * 0.7], [wave(0) * k0, e0 * k0, h * 0.45]], [[0, y * k0, -h * 0.25], [wave(0.5) * k1, e0 * k1, -h * 0.55]]] : undefined,
    });
  }
}
