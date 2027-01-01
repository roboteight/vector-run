/* The worlds seen from space (render/passage.ts, render/ark.ts). Each is a fine ball of triangles, worked out once: what's on it comes from smooth
   noise, cut cleanly along each contour, so coasts, dunes and craters are crisp lines; lit from one side, in steps, with its night beyond. Drawn a
   colour at a time, so thousands of faces cost a few dozen strokes. */
import { F, H, NEAR, W } from '../config';
import { ctx } from '../dom';
import type { V3 } from '../types';
import { cs } from './camera';
import { vr } from '../vr/flag';
import { rec } from './record';
import { shade } from '../settings';

export type World = 'home' | 'moon' | 'dunes' | 'hive' | 'giant';
type Field = (p: V3) => number;
/** one thing laid over another: where its field passes each height it turns the next colour ('' is nothing), with a line along the edge */
interface Layer {
  f: Field;
  r?: number;
  bands: { t: number; col: string; line?: string }[];
  /** its icy ends: not on one seen from just above */
  cap?: 1;
  /** how solid it is (cloud: you can see the ground through it) */
  a?: number;
  /** lines only: along this height, and only where this is above nothing */
  only?: Field;
}
interface Def {
  /** how far out its ground is, for each way out from its middle */
  shape?: Field;
  squash?: V3;
  relief: number;
  layers: Layer[];
  craters?: { n: number; big: number; floor: string; rim: string; ok?: Field };
  lights?: { n: number; col: string; ok: Field; day?: 1 };
  air?: string;
}
export interface Ball {
  v: V3[];
  /** faces of one colour: each a fan of corners, the way it faces, and a point on it */
  groups: { col: string; faces: number[][]; n: V3[]; a?: number }[];
  lines: { col: string; lw: number; segs: [number, number][] }[];
  lights: { col: string; at: number[] };
  air?: string;
}
/** the sun, over your left shoulder */
export const SUN: V3 = (() => { const v: V3 = [-0.72, 0.5, -0.48], l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; })();
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  norm = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  rnd = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/* ---------- noise ---------- */
const h3 = (x: number, y: number, z: number) => {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1103515245);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
};
function noise(x: number, y: number, z: number) {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)],
    e = (t: number) => t * t * (3 - 2 * t),
    [u, v, w] = [e(x - i), e(y - j), e(z - k)],
    m = (a: number, b: number, t: number) => a + (b - a) * t,
    row = (b: number, c: number) => m(h3(i, j + b, k + c), h3(i + 1, j + b, k + c), u);
  return m(m(row(0, 0), row(1, 0), v), m(row(0, 1), row(1, 1), v), w) * 2 - 1;
}
/** several sizes of it together: q how big the biggest is, o where to look */
export const fbm = (p: V3, q: number, o: number, n = 4) => {
  let s = 0,
    a = 0.55;
  for (let i = 0; i < n; i++, a *= 0.5, q *= 2.03) s += a * noise(p[0] * q + o, p[1] * q + o * 1.7, p[2] * q - o);
  return s;
};

/* ---------- the worlds ---------- */
const sandy: Field = (p) => 0.5 - Math.abs(p[1] * 0.95 + 0.7 * fbm(p, 1.5, 31)) - Math.max(0, Math.abs(p[0]) - 0.55) * 0.7 + 0.3 * fbm(p, 2.6, 8),
  land: Field = (p) => fbm(p, 1.45, 5.3, 5) - 0.1,
  grown: Field = (p) => fbm(p, 1.9, 14, 5) + p[1] * 0.2 + 0.04;
/** where home's cloud lies, and how thick */
const cloudy: Field = (p) => fbm([p[0] + 0.35 * fbm(p, 2, 3), p[1] * 2.1, p[2] + 0.35 * fbm(p, 2, 17)], 1.9, 23, 5) - 0.06 * Math.cos(p[1] * 9);
const DEFS: Record<World, Def> = {
  home: {
    relief: 0.05,
    air: '#5b9dff',
    layers: [
      { f: land, bands: [{ t: -9, col: '#2156c8' }, { t: -0.1, col: '#2f76e6' }, { t: 0, col: '#3fa565', line: '#a4f2b4' }, { t: 0.15, col: '#74b35f' }, { t: 0.27, col: '#d2d3a0' }] },
      { f: (p) => Math.abs(p[1]) + 0.1 * fbm(p, 3, 9) - 0.86, bands: [{ t: 0, col: '#e6f1ff', line: '#ffffff' }], r: 1.004, cap: 1 },
      /* cloud, in layers: its shadow on the ground, thin haze, then thicker and higher toward the middle of each bank */
      { f: (p) => cloudy([p[0] + 0.022, p[1] - 0.016, p[2] + 0.014]), bands: [{ t: 0.03, col: '#0c2350' }], r: 1.003, a: 0.3 },
      { f: cloudy, bands: [{ t: -0.07, col: '#cfe0ff' }], r: 1.009, a: 0.2 },
      { f: cloudy, bands: [{ t: 0.02, col: '#dbe8ff' }], r: 1.015, a: 0.34 },
      { f: cloudy, bands: [{ t: 0.1, col: '#e9f1ff' }], r: 1.022, a: 0.5 },
      { f: cloudy, bands: [{ t: 0.18, col: '#ffffff' }], r: 1.03, a: 0.7 },
    ],
    lights: { n: 260, col: '#ffc46b', ok: (p) => land(p) - 0.005 },
  },
  moon: {
    relief: 0.05,
    air: '#8d92ff',
    layers: [
      { f: (p) => fbm(p, 1.7, 41, 5), bands: [{ t: -9, col: '#7f7ad2' }, { t: -0.12, col: '#a3a0f2' }, { t: 0.1, col: '#c3c2ff' }, { t: 0.27, col: '#e6e7ff' }] },
      { f: (p) => Math.abs(p[1]) + 0.16 * fbm(p, 3, 9) - 0.84, bands: [{ t: 0, col: '#f3f6ff', line: '#ffffff' }], r: 1.003, cap: 1 },
      /* (great cracks across the ice) */
      { f: (p) => fbm(p, 1.3, 77, 3), bands: [{ t: 0, col: '', line: '#5f6cff' }], only: (p) => fbm(p, 2, 12, 2) + 0.1, r: 1.004 },
      { f: (p) => fbm(p, 1.8, 58, 3), bands: [{ t: 0.05, col: '', line: '#8d9bff' }], only: (p) => fbm(p, 2.2, 90, 2) - 0.02, r: 1.004 },
    ],
    craters: { n: 46, big: 0.15, floor: '#8b87dc', rim: '#f4f5ff' },
  },
  dunes: {
    shape: (p) => 1 + 0.3 * fbm(p, 1.15, 63, 2) + 0.05 * fbm(p, 3.4, 20, 2),
    squash: [1.42, 0.84, 1],
    relief: 0,
    layers: [
      { f: sandy, bands: [{ t: -9, col: '#7c728c' }, { t: -0.12, col: '#a08a86' }, { t: 0, col: '#e0a84e', line: '#ffdf9c' }, { t: 0.3, col: '#f0c06a' }] },
      /* (long dunes, one behind another, wandering round it) */
      { f: (p) => Math.min(sandy(p) * 3 - 0.1, Math.sin(p[1] * 19 + p[0] * 5 + 13 * fbm(p, 1.7, 3, 2)) - 0.45 + 0.9 * fbm(p, 3.1, 44, 2)), bands: [{ t: 0, col: '#c98a36', line: '#ffe6b0' }], r: 1.004 },
    ],
    craters: { n: 26, big: 0.17, floor: '#5d5470', rim: '#d8c8d8', ok: (p) => -sandy(p) - 0.03 },
  },
  hive: {
    relief: 0.09,
    air: '#b06ad8',
    layers: [
      { f: (p) => fbm(p, 1.8, 52, 5), bands: [{ t: -9, col: '#4a3a63' }, { t: -0.1, col: '#66527f' }, { t: 0.14, col: '#866f9f' }] },
      /* (what's growing over it, and the light in its veins) */
      { f: grown, bands: [{ t: 0.05, col: '#a5937c', line: '#ffb13d' }, { t: 0.2, col: '#d3c5a2' }], r: 1.006 },
      { f: (p) => fbm(p, 3, 71, 2), bands: [{ t: 0, col: '', line: '#ff9a2e' }], only: (p) => grown(p) - 0.06, r: 1.01 },
    ],
    craters: { n: 20, big: 0.11, floor: '#33264a', rim: '#a58fc4', ok: (p) => -grown(p) },
    lights: { n: 150, col: '#ffb13d', ok: (p) => grown(p) - 0.03, day: 1 },
  },
  giant: {
    relief: 0,
    air: '#8580ff',
    layers: [{ f: (p) => Math.sin(p[1] * 12 + 1.5 * fbm([p[0], p[1] * 3, p[2]], 1.6, 6, 4)) + 0.35 * Math.sin(p[1] * 31), bands: [{ t: -9, col: '#4b4796' }, { t: -0.55, col: '#655fc0' }, { t: 0, col: '#8a83e0' }, { t: 0.6, col: '#b0a8f5' }] }],
  },
};

/** the ball itself: twenty triangles, each cut in four, n times over */
const nets = new Map<number, { v: V3[]; f: [number, number, number][] }>();
function net(n: number) {
  const had = nets.get(n);
  if (had) return had;
  const g = (1 + Math.sqrt(5)) / 2,
    v: V3[] = ([[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]] as V3[]).map(norm);
  let f: [number, number, number][] = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let k = 0; k < n; k++) {
    const mid = new Map<number, number>(),
      half = (a: number, b: number) => {
        const key = Math.min(a, b) * 65536 + Math.max(a, b);
        let i = mid.get(key);
        if (i == null) mid.set(key, (i = v.push(norm([v[a][0] + v[b][0], v[a][1] + v[b][1], v[a][2] + v[b][2]])) - 1));
        return i;
      };
    f = f.flatMap(([a, b, c]): [number, number, number][] => {
      const [d, e, h] = [half(a, b), half(b, c), half(c, a)];
      return [[a, d, h], [b, e, d], [c, h, e], [d, e, h]];
    });
  }
  const out = { v, f };
  nets.set(n, out);
  return out;
}
/** how light a face is, in steps */
const STEPS = 9,
  lit = (n: V3) => { const k = dot(n, SUN); return Math.max(0, Math.min(STEPS, Math.round((0.12 + Math.max(0, k * 0.92 + 0.12)) * STEPS))); },
  paint = (c: string, s: number) => shade(c, 0.05 + 0.66 * (s / STEPS));

const balls = new Map<string, Ball>();
/** (over: turned so that it's the middle of it on top, not its icy end, for looking down on) */
const tip = (d: Def): Def => {
  /* (and everything on it smaller, as you're so near) */
  const q = d.squash ? 1 : 2.3,
    t = (f: Field): Field => (p) => f([p[0] * q, (p[2] * 0.9 + p[1] * 0.2) * q, -p[1] * q]),
    m = (f?: Field) => f && t(f);
  return { ...d, shape: m(d.shape), layers: d.layers.filter((L) => !L.cap).map((L) => ({ ...L, f: t(L.f), only: m(L.only) })), craters: d.craters && { ...d.craters, ok: m(d.craters.ok) }, lights: d.lights && { ...d.lights, ok: t(d.lights.ok) } };
};
function make(w: World, n: number, over = false): Ball {
  const key = `${w}${n}${over}`,
    had = balls.get(key);
  if (had) return had;
  const d = over ? tip(DEFS[w]) : DEFS[w],
    mesh = net(n),
    v: V3[] = [],
    groups = new Map<string, Ball['groups'][number]>(),
    lines = new Map<string, Ball['lines'][number]>(),
    sq = d.squash ?? [1, 1, 1],
    out = (p: V3, r = 1): V3 => { const q = (d.shape ? d.shape(p) : 1) * r; return [p[0] * q * sq[0], p[1] * q * sq[1], p[2] * q * sq[2]]; };
  d.layers.forEach((L, li) => {
    const hs = mesh.v.map(L.f),
      put = mesh.v.map((p) => out(p, L.r ?? 1)),
      base = d.layers[0].f,
      raise = d.relief ? mesh.v.map((p, i) => 1 + d.relief * (li ? base(p) : hs[i])) : null,
      at = new Map<number, number>(),
      vert = (i: number) => { let q = at.get(i); if (q == null) at.set(i, (q = v.push(put[i]) - 1)); return q; };
    for (const [a, b, c] of mesh.f) {
      const nn = ((): V3 => {
        const [p, q, r] = [a, b, c].map((i) => (raise ? (mesh.v[i].map((x) => x * raise[i] ** 3) as V3) : put[i])),
          e: V3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
          g: V3 = [r[0] - p[0], r[1] - p[1], r[2] - p[2]],
          m = norm([e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]]);
        return dot(m, p) < 0 ? [-m[0], -m[1], -m[2]] : m;
      })(),
        s = lit(nn),
        /* (which way it really faces, for whether you can see it: a ball's is straight out) */
        face = d.shape ? nn : norm([put[a][0] + put[b][0] + put[c][0], put[a][1] + put[b][1] + put[c][1], put[a][2] + put[b][2] + put[c][2]]);
      let poly: [number, number][] = [[vert(a), hs[a]], [vert(b), hs[b]], [vert(c), hs[c]]];
      L.bands.forEach((B, bi) => {
        if (poly.length < 3) return;
        const hi: [number, number][] = [],
          lo: [number, number][] = [],
          cut: number[] = [];
        poly.forEach((p, i) => {
          const q = poly[(i + 1) % poly.length];
          (p[1] >= B.t ? hi : lo).push(p);
          if (p[1] >= B.t !== q[1] >= B.t) {
            const t = (B.t - p[1]) / (q[1] - p[1]),
              x: [number, number] = [v.push(v[p[0]].map((k, j) => k + (v[q[0]][j] - k) * t) as V3) - 1, B.t];
            hi.push(x);
            lo.push(x);
            cut.push(x[0]);
          }
        });
        const add = (P: [number, number][], col?: string) => {
          if (!col || P.length < 3) return;
          const k = li + col + s,
            g: Ball['groups'][number] = groups.get(k) ?? { col: paint(col, s), faces: [], n: [], a: L.a };
          groups.set(k, g);
          g.faces.push(P.map((p) => p[0]));
          g.n.push(face);
        };
        add(lo, L.bands[bi - 1]?.col);
        if (B.line && cut.length === 2 && (!L.only || L.only(norm(v[cut[0]])) > 0)) {
          const q = Math.max(1, Math.ceil(s / 2)),
            k = li + B.line + q,
            g: Ball['lines'][number] = lines.get(k) ?? { col: shade(B.line, 0.12 + 0.75 * (q / 5)), lw: L.only ? 1.1 : 1.3, segs: [] };
          lines.set(k, g);
          g.segs.push([cut[0], cut[1]]);
        }
        poly = hi;
        if (bi === L.bands.length - 1) add(hi, B.col);
      });
    }
  });
  /* craters: a sunken floor, the wall that faces the sun bright, and the other in shadow */
  const K = d.craters;
  for (let i = 0, got = 0; K && i < K.n * 6 && got < K.n; i++) {
    const y = 1 - 2 * rnd(i, 1),
      a = rnd(i, 2) * 6.283,
      q = Math.sqrt(1 - y * y),
      p: V3 = [Math.cos(a) * q, y, Math.sin(a) * q];
    if (K.ok && K.ok(p) <= 0) continue;
    got++;
    const r = K.big * (0.16 + 0.84 * rnd(i, 3) ** 3),
      u = norm(Math.abs(y) < 0.9 ? [p[2], 0, -p[0]] : [0, -p[2], p[1]]),
      w2: V3 = [p[1] * u[2] - p[2] * u[1], p[2] * u[0] - p[0] * u[2], p[0] * u[1] - p[1] * u[0]],
      N = r > 0.05 ? 16 : 9,
      ring = (k: number, off = 0) => Array.from({ length: N }, (_, j) => {
        const g = (j / N) * 6.2832,
          e = r * k * (1 + 0.07 * Math.sin(g * 3 + i)),
          o = norm([0, 1, 2].map((x) => p[x] + (u[x] * Math.cos(g) + w2[x] * Math.sin(g)) * e - SUN[x] * off * r) as V3);
        return v.push(out(o, 1.006)) - 1;
      }),
      s = lit(p),
      rimI = ring(1),
      put = (idx: number[], col: string, st: number) => { groups.set(`k${i}${col}${st}`, { col: paint(col, st), faces: [idx], n: [p] }); };
    put(rimI, K.rim, Math.max(0, s - 1));
    put(ring(0.86, -0.1), K.floor, Math.max(0, s - 2));
    if (r > 0.05) put(ring(0.55, 0.14), K.floor, Math.max(0, s - 1));
    const key = 'k' + s,
      g: Ball['lines'][number] = lines.get(key) ?? { col: shade(K.rim, 0.14 + 0.7 * (s / STEPS)), lw: 1.2, segs: [] };
    lines.set(key, g);
    rimI.forEach((q2, j) => g.segs.push([q2, rimI[(j + 1) % N]]));
  }
  /* cities, or hives: gathered in knots */
  const T = d.lights,
    dots: number[] = [];
  for (let i = 0; T && i < T.n * 7 && dots.length < T.n; i++) {
    const c = Math.floor(i / 7),
      y = 1 - 2 * rnd(c, 11),
      a = rnd(c, 12) * 6.283,
      q = Math.sqrt(1 - y * y),
      p = norm([Math.cos(a) * q + (rnd(i, 13) - 0.5) * 0.2, y + (rnd(i, 14) - 0.5) * 0.2, Math.sin(a) * q + (rnd(i, 15) - 0.5) * 0.2]);
    if (T.ok(p) > 0 && (T.day || dot(p, SUN) < 0.02)) dots.push(v.push(out(p, 1.014)) - 1);
  }
  const ball: Ball = { v, groups: [...groups.values()], lines: [...lines.values()], lights: { col: T?.col ?? '#fff', at: dots }, air: d.air };
  balls.set(key, ball);
  return ball;
}

/** a world for the headset (vr/worlds.ts): which, its middle and its three ways round as the camera sees them, how big, and how bright */
export interface Placed {
  g: Ball;
  O: V3;
  ax: V3[];
  R: number;
  k: number;
}
/** the headset sees no further than about 3 km: what's beyond is brought nearer, and made smaller to match */
const nearer = (D: number, R: number) => (D > 2400 ? 2700 / (D + R) : 1);
const dimmed = new Map<string, string>(),
  dim = (c: string, k: number): string => {
    if (k > 0.98) return c;
    const q = Math.round(k * 20),
      key = c + q;
    const d = dimmed.get(key) ?? shade(c, q / 20);
    dimmed.set(key, d);
    return d;
  };
/** a world with its middle at a place, R across from there; n how fine; k how bright; put: takes it for the headset's sky, if that's what it's part of */
export function globe(w: World, at: V3, R: number, n: number, k = 1, put?: (w: Placed) => void, over = false) {
  const O = cs(...at),
    /* (small on your screen: no need for it so fine) */
    g = make(w, over || rec.on || put || (R * F) / Math.max(1, Math.hypot(...O)) > 150 ? n : Math.min(n, 3), over),
    ax = [cs(at[0] + 1, at[1], at[2]), cs(at[0], at[1] + 1, at[2]), cs(at[0], at[1], at[2] + 1)].map((q): V3 => [q[0] - O[0], q[1] - O[1], q[2] - O[2]]),
    /* (where your eye is, from its middle, in its own size) */
    eye = ax.map((a) => -dot(a, O) / R) as V3,
    D = Math.hypot(...O),
    seen: (V3 | undefined)[] = [],
    to = (i: number): V3 => (seen[i] ??= [0, 1, 2].map((j) => O[j] + (ax[0][j] * g.v[i][0] + ax[1][j] * g.v[i][1] + ax[2][j] * g.v[i][2]) * R) as V3),
    shows = (nn: V3, i: number) => { const p = g.v[i]; return nn[0] * (eye[0] - p[0]) + nn[1] * (eye[1] - p[1]) + nn[2] * (eye[2] - p[2]) > 0; },
    up = (i: number) => shows(g.v[i], i),
    sx = (c: V3) => W / 2 + (c[0] / c[2]) * F,
    sy = (c: V3) => H / 2 - (c[1] / c[2]) * F;
  if (put || rec.on) {
    const q = nearer(D, R),
      w2: Placed = { g, O: [O[0] * q, O[1] * q, O[2] * q], ax, R: R * q, k };
    if (put) put(w2);
    else rec.parts.push({ v: [], e: [], col: '#000000', lw: 0, solid: false, world: w2 });
    return;
  }
  /* (nobody sees the flat picture behind the headset's) */
  if (O[2] < -R || vr.on) return;
  if (g.air && D > R * 1.02) air(g.air, O, D, R, ax, k);
  ctx.lineJoin = 'round';
  for (const G of g.groups) {
    const col = dim(G.col, k),
      faces = G.faces.filter((f, i) => shows(G.n[i], f[0]) && f.every((j) => to(j)[2] > NEAR));
    if (!faces.length) continue;
    {
      ctx.beginPath();
      let any = false;
      for (const f of faces) {
        const p = f.map(to),
          x = p.map(sx),
          y = p.map(sy);
        if (Math.max(...x) < -40 || Math.min(...x) > W + 40 || Math.max(...y) < -40 || Math.min(...y) > H + 40) continue;
        any = true;
        x.forEach((q, i) => (i ? ctx.lineTo(q, y[i]) : ctx.moveTo(q, y[i])));
        ctx.closePath();
      }
      if (!any) continue;
      ctx.fillStyle = ctx.strokeStyle = col;
      ctx.lineWidth = 0.9;
      ctx.globalAlpha = G.a ?? 1;
      ctx.fill();
      if (!G.a) ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  for (const L of g.lines) {
    const col = dim(L.col, k),
      segs = L.segs.filter(([a, b]) => up(a) && up(b) && to(a)[2] > NEAR && to(b)[2] > NEAR);
    if (!segs.length) continue;
    {
      ctx.beginPath();
      for (const [a, b] of segs) {
        ctx.moveTo(sx(to(a)), sy(to(a)));
        ctx.lineTo(sx(to(b)), sy(to(b)));
      }
      ctx.strokeStyle = col;
      ctx.lineWidth = L.lw;
      ctx.stroke();
    }
  }
  const dots = g.lights.at.filter((i) => up(i) && to(i)[2] > NEAR),
    col = dim(g.lights.col, k);
  ctx.fillStyle = col;
  for (const i of dots) {
    const s = Math.max(1, Math.min(3.4, ((0.006 + 0.007 * rnd(i, 3)) * R * F) / to(i)[2]));
    ctx.fillRect(sx(to(i)) - s / 2, sy(to(i)) - s / 2, s, s);
  }
}
/** the air round it: a soft shell of light outside its edge, bright on the sun's side and gone by its night */
function air(col: string, O: V3, D: number, R: number, ax: V3[], k: number) {
  const N = 96,
    RINGS = 7,
    o = norm(O),
    u = norm(Math.abs(o[1]) < 0.95 ? [o[2], 0, -o[0]] : [0, -o[2], o[1]]),
    w: V3 = [o[1] * u[2] - o[2] * u[1], o[2] * u[0] - o[0] * u[2], o[0] * u[1] - o[1] * u[0]],
    sun = [0, 1, 2].map((j) => ax[0][j] * SUN[0] + ax[1][j] * SUN[1] + ax[2][j] * SUN[2]) as V3,
    /* its edge as you see it: a ring a little nearer than its middle */
    q = R / D,
    mid = 1 - q * q,
    wide = R * Math.sqrt(mid),
    P = (i: number, r: number): V3 | null => {
      const a = (i / N) * 6.2832,
        e = wide * r,
        p = [0, 1, 2].map((j) => O[j] * mid + (u[j] * Math.cos(a) + w[j] * Math.sin(a)) * e) as V3;
      return p[2] > NEAR ? p : null;
    },
    px = (p: V3): [number, number] => [W / 2 + (p[0] / p[2]) * F, H / 2 - (p[1] / p[2]) * F],
    bright = Array.from({ length: N }, (_, i) => {
      const a = ((i + 0.5) / N) * 6.2832;
      return Math.max(0, Math.min(1, 0.42 + 0.75 * dot([0, 1, 2].map((j) => u[j] * Math.cos(a) + w[j] * Math.sin(a)) as V3, sun)));
    });
  ctx.fillStyle = col;
  for (let j = 0; j < RINGS; j++)
    for (let b = 1; b <= 16; b++) {
      ctx.beginPath();
      for (let i = 0; i < N; i++) {
        if (Math.round(bright[i] * 16) !== b) continue;
        const c = [P(i, 0.98), P(i + 1, 0.98), P(i + 1, 1.012 + (j + 1) ** 1.5 * 0.0085), P(i, 1.012 + (j + 1) ** 1.5 * 0.0085)];
        if (c.some((p) => !p)) continue;
        c.forEach((p, m) => (m ? ctx.lineTo(...px(p!)) : ctx.moveTo(...px(p!))));
        ctx.closePath();
      }
      ctx.globalAlpha = 0.15 * (b / 16) * k;
      ctx.fill();
    }
  ctx.globalAlpha = 1;
}
/** a ringed world's rings: the half beyond it, or the half in front */
export function rings(at: V3, R: number, far: boolean, k = 1) {
  const BAND = [[1.36, 1.5, '#4a468f'], [1.52, 1.74, '#8d86e8'], [1.77, 1.86, '#5e58b8'], [1.9, 2.12, '#a49cf5']] as const,
    N = 40,
    mid = Math.hypot(...cs(...at)),
    q = rec.on ? nearer(mid, R) : 1,
    P = (r: number, i: number): V3 => {
      const a = (i / N) * Math.PI + (far ? 0 : Math.PI),
        [x, z] = [Math.cos(a) * r * R, Math.sin(a) * r * R];
      return cs(at[0] + x, at[1] + z * 0.2 + x * 0.33, at[2] + z).map((c) => c * q) as V3;
    };
  for (const [r0, r1, c] of BAND) {
    const col = dim(shade(c, far ? 0.36 : 0.52), k),
      edge = dim(shade(c, 0.8), k),
      arc = (r: number) => Array.from({ length: N + 1 }, (_, i) => P(r, i)),
      [a, b] = [arc(r0), arc(r1)];
    if (a.some((p) => p[2] < NEAR) || b.some((p) => p[2] < NEAR)) continue;
    if (rec.on) {
      rec.parts.push({ v: [...a, ...b], e: [...a.slice(1).flatMap((_, i) => [i, i + 1]), ...a.slice(1).flatMap((_, i) => [N + 1 + i, N + 2 + i])], col: edge, lw: 0.4, k: 0.5, quiet: 1, solid: false, fill: col, faces: a.slice(1).map((_, i) => [i, i + 1, N + 2 + i, N + 1 + i]) });
      continue;
    }
    ctx.beginPath();
    [...a, ...b.reverse()].forEach((p, i) => {
      const [x, y] = [W / 2 + (p[0] / p[2]) * F, H / 2 - (p[1] / p[2]) * F];
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.strokeStyle = edge;
    ctx.lineWidth = 0.9;
    ctx.fill();
    ctx.stroke();
  }
}
