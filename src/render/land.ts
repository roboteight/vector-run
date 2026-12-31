/** what stands on the hive's three open worlds besides their ribs, spires and towers (level/land.ts) */
import { dune } from '../level/dunes';
import { hump } from '../level/hive';
import type { Land, World } from '../level/land';
import { snow } from '../level/moon';
import { groundAt, X, Y } from '../level/track';
import { S as PS } from '../settings';
import { G } from '../state';
import type { IceForm, V3 } from '../types';
import { crystal, shards, spot } from './ice';
import { holds } from '../game/iceArchShape';
import { HIT } from '../config';
import { louvres, seams, Solid } from './solid';

/** how far off the big things can be seen, and over how far they come up out of the haze */
const REACH = 470,
  HAZE = 130,
  TAU = 6.2832;
const h1 = (a: number, b: number) => {
    const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5;
    return s - Math.floor(s);
  },
  clock = () => (PS.calm ? 0.6 : performance.now() / 1000);
/** the colours of each world's things: hull plates (two), bare frame, stone, and the light in it */
const LOOKS: Record<World, { a: string; b: string; frame: string; stone: string[]; light: string }> = {
  sand: { a: '#b9774a', b: '#9c6a4c', frame: '#d8a06a', stone: ['#c98f52', '#b07a45', '#d9a566'], light: '#ffb13d' },
  ice: { a: '#8d88c8', b: '#7773ae', frame: '#c9c6ff', stone: ['#5d58a8', '#4a4690', '#7a74cc'], light: '#ff62c8' },
  bone: { a: '#8a7392', b: '#75607f', frame: '#d9cfae', stone: ['#d9cfae', '#a58fc4', '#8f7aa8'], light: '#ffb13d' },
};
const world = (): World => (G.L.hive ? 'bone' : G.L.moon ? 'ice' : 'sand'),
  rise = (x: number, z: number) => (G.L.hive ? hump(x, z) : G.L.moon ? snow(x, z) : dune(x, z));

/** a section of a ship's hull from z0 to z1: eight sided, some of its plates gone and its frames showing through */
function section(m: Solid, z0: number, z1: number, n: number, seed: number, L: (typeof LOOKS)[World], fine: boolean, taper: (k: number) => number, gone = 0.2, hot = false) {
  const ring = (i: number): V3[] => {
    const k = i / n,
      w = taper(k),
      z = z0 + (z1 - z0) * k;
    return [[-0.45, -0.72], [0.45, -0.72], [1, -0.25], [1, 0.3], [0.62, 0.8], [-0.62, 0.8], [-1, 0.3], [-1, -0.25]].map(([x, y]) => [x * 15 * w, y * 12 * w, z] as V3);
  };
  for (let i = 0; i < n; i++) {
    const a = ring(i),
      b = ring(i + 1),
      c: V3 = [0, 0, (a[0][2] + b[0][2]) / 2];
    for (let j = 0; j < 8; j++) {
      const e = (j + 1) % 8;
      if (h1(seed + i, j) < gone) {
        /* (a plate gone: the frame behind it) */
        m.lines([[a[j], b[e]], [a[e], b[j]], [a[j], a[e]]], L.frame, 1.2, 0.6);
        continue;
      }
      m.face([a[j], a[e], b[e], b[j]], c, hot && (i + j) % 3 === 0 ? HIT : (i + j) % 3 ? L.a : L.b, { two: true, dark: 0.1, lit: 0.36, det: fine ? (h1(seed + j, i) < 0.4 ? louvres(0.2, 0.8, 0.25, 0.75, 4) : seams(0.33, 0.66)) : undefined });
    }
  }
  /* the torn ends: ragged frames, and decks showing inside */
  for (const i of [0, n]) {
    const e = ring(i),
      s = i ? 1 : -1;
    m.lines([[...e, e[0]]], L.frame, 1.8, 0.9);
    m.lines([-0.35, 0.1, 0.5].map((y): V3[] => [[-13 * taper(i / n), y * 12, e[0][2]], [13 * taper(i / n), y * 12, e[0][2]]]), L.frame, 1.1, 0.6);
    for (let j = 0; j < 8; j++) m.lines([[e[j], [e[j][0] * 1.04, e[j][1] * 1.04 + 1, e[j][2] + s * (3 + 7 * h1(seed, j + i))]]], L.frame, 1.5, 0.8);
  }
}
/** how the ground lies at a place in a thing's own frame, against where its foot is */
type Low = (x: number, z: number) => number;
/** a great ship broken in two: the bow driven down into the ground, the stern and its engines behind it, canted up */
function ship(m: Solid, q: Land, w: World, fine: boolean, low: Low) {
  const b = (q as unknown as IceForm).bits?.[0],
    down = (q as unknown as IceForm).fall,
    /* (shot at, it sheds plate after plate and burns; blown up, only its frames are left) */
    hurt = down != null ? 1 : b ? 1 - Math.max(0, b.hp) / b.max : 0,
    bare = down != null ? 0.86 : 0.2 + 0.4 * hurt,
    hot = !!b && b.hit > 0,
    L = LOOKS[w],
    t = clock(),
    part = (z: number, y: number, pitch: number, roll: number) => (p: V3): V3 => {
      const [c, s, d, e] = [Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)],
        [x, u] = [p[0] * d - p[1] * e, p[0] * e + p[1] * d];
      return [x, y + u * c - p[2] * s, z + u * s + p[2] * c];
    },
    /* (each half lies on the lowest of the ground under it, so no end of it hangs in the air) */
    bow = m.sub(part(-40, 5 + Math.min(...[-78, -58, -40, -20].flatMap((z) => [-10, 10].map((x) => low(x, z)))), -0.13, 0.12)),
    stern = m.sub(part(36, 6 + Math.min(...[12, 30, 50, 74].flatMap((z) => [-10, 10].map((x) => low(x, z)))), 0.1, -0.24));
  section(bow, -40, 30, 5, q.a, L, fine, (k) => 0.42 + 0.62 * Math.sin(Math.min(1, k * 1.25) * 1.57), bare, hot);
  section(stern, -26, 34, 5, q.a + 7, L, fine, (k) => 1.05 - 0.14 * k, bare, hot);
  if (hurt > 0.15)
    for (let i = 0; i < 7 * hurt; i++) {
      const p: V3 = [9 * Math.sin(i * 2.4 + q.a), 6 + 3 * (i % 3), -58 + ((i * 37) % 118)],
        f = 0.75 + (PS.calm ? 0 : 0.25 * Math.sin(t * 6 + i * 2));
      m.glow(p, 8 + 8 * hurt, '#ff7a1a', 0.5 * f);
      m.glow([p[0], p[1] + 9, p[2]], 6, '#ffd23d', 0.3 * f);
    }
  if (down != null) shards(m, [[0, 12, -50], [0, 14, -20], [0, 16, 10], [0, 20, 40], [12, 10, 0], [-12, 10, 30]], 5, down, q.a, [0, 6, 0], 0, [L.a, L.b, L.frame]);
  /* the bridge, up on its back, windows dark; and its fins */
  if (down == null) stern.box([-7, 7, -4, 14], 9, 17, L.a, { dark: 0.1, lit: 0.4 }, { front: louvres(0.1, 0.9, 0.4, 0.75, 2), left: louvres(0.1, 0.9, 0.4, 0.75, 2), right: louvres(0.1, 0.9, 0.4, 0.75, 2) });
  if (down == null) stern.box([-3.6, 3.6, 0, 8], 17, 22, L.b, { dark: 0.1, lit: 0.4 });
  if (down == null) stern.lines([[[0, 22, 4], [1, 34, 7]], [[-3, 22, 6], [-5, 29, 9]]], L.frame, 1.4);
  for (const s of [-1, 1]) stern.face([[s * 14, 2, 8], [s * 34, 9, 24], [s * 34, 9, 33], [s * 13, 2, 30]], [0, -20, 20], L.b, { two: true, dark: 0.1, lit: 0.36, det: fine ? louvres(0.1, 0.9, 0.2, 0.8, 5) : undefined });
  /* three great engines, cold */
  for (const [x, y] of [[-7.5, -2], [7.5, -2], [0, 5]]) {
    stern.tube([x, y, 32], [x, y, 45], 5, 6.6, 10, L.b, { dark: 0.12, lit: 0.38, det: fine ? seams(0.5) : undefined });
    stern.lines([Array.from({ length: 11 }, (_, i): V3 => [x + Math.cos(i * 0.6283) * 4, y + Math.sin(i * 0.6283) * 4, 45.2])], L.frame, 1.2, 0.7);
  }
  if (w === 'ice') {
    /* frozen in: crystals grown up its side, and icicles from every edge */
    for (let i = 0; i < 6; i++) crystal(m, [-16 + 32 * h1(q.a, i), -6, -66 + i * 25], [-20 + 42 * h1(q.a, i + 9), 12 + 11 * h1(i, q.a), -68 + i * 26], 3, fine, i);
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) stern.tube([s * 14.5, -3, -24 + i * 6.6], [s * 14.5, -8 - 7 * h1(i, s + q.a), -24 + i * 6.6], 0.9, 0.05, 4, '#e2dfff', { dark: 0.14, lit: 0.5 });
  } else if (w === 'bone') {
    /* the hive has it now: ribs closed round it, and something glowing inside */
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
      const z = -64 + i * 25,
        P = (k: number): V3 => [s * (25 * Math.cos(k * 1.45)), -8 + 33 * Math.sin(k * 1.5), z + k * 5];
      for (let j = 0; j < 4; j++) m.tube(P(j / 4), P((j + 1) / 4), 2.3 - j * 0.4, 1.9 - j * 0.4, 5, L.frame, { dark: 0.1, lit: 0.42 });
    }
    for (let i = 0; i < 5; i++) m.glow([10 * Math.sin(i * 2.2), 8 + 4 * (i % 2), -50 + i * 24], 9, L.light, 0.34 + 0.12 * Math.sin(t * 1.3 + i * 2));
  } else {
    /* half buried: sand banked up along one side of it, and spilling out of the break */
    for (let i = 0; i < 6; i++) {
      const z = -72 + i * 22,
        k = (j: number) => 5 + 8 * h1(q.a, j);
      m.face([[-34, -6, z], [-34, -6, z + 22], [-13, k(i + 1), z + 22], [-13, k(i), z]], [-20, -20, z + 11], '#d98a3a', { dark: 0.12, lit: 0.34 });
    }
  }
  /* what it dropped as it came apart */
  for (let i = 0; i < 6; i++) {
    const c: V3 = [18 + 16 * h1(q.a, i + 40), 0, -46 + i * 19],
      r = 2 + 3 * h1(i, q.a + 3),
      y = low(c[0], c[2]) - 1.4;
    m.face([[c[0] - r, y - 1, c[2] - r], [c[0] + r, y, c[2] - r * 0.4], [c[0] + r * 0.6, y + 2.4 + r, c[2] + r], [c[0] - r, y - 0.5, c[2] + r * 0.7]], [c[0], y - 9, c[2]], L.b, { two: true, dark: 0.1, lit: 0.36 });
  }
}
/** one you fly right through: its frames still standing, most of its skin gone, cables hanging */
function hull(m: Solid, q: Land, w: World, fine: boolean, low: Low) {
  const L = LOOKS[w],
    N = 9,
    J = 9,
    dip = Array.from({ length: N }, (_, i) => low(0, -56 + i * 14)),
    P = (i: number, j: number, k = 1): V3 => {
      const a = -0.12 + (j / J) * (Math.PI + 0.24);
      return [Math.cos(a) * 35 * k, -4 + dip[i] + Math.sin(a) * 37 * k, -56 + i * 14];
    },
    /* (which lengths of a frame are left: a frame or two has gone at the top, and nothing is hung where there's none) */
    left = (i: number, j: number) => j >= (i === 3 ? 6 : 0) && j < (i === 6 ? 4 : J);
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < J; j++) if (left(i, j)) m.tube(P(i, j), P(i, j + 1), 1.5, 1.5, 5, L.frame, { dark: 0.1, lit: 0.42 });
    if (i === N - 1) break;
    for (let j = 0; j < J; j++) {
      if (!left(i, j) || !left(i + 1, j)) continue;
      const k = h1(q.a + i, j);
      if (k < 0.42) m.face([P(i, j, 1.03), P(i, j + 1, 1.03), P(i + 1, j + 1, 1.03), P(i + 1, j, 1.03)], [0, 0, -49 + i * 14], (i + j) % 2 ? L.a : L.b, { two: true, dark: 0.08, lit: 0.3, det: fine ? (k < 0.2 ? louvres(0.15, 0.85, 0.2, 0.8, 4) : seams(0.5)) : undefined });
      else if (j % 3 === 0) m.lines([[P(i, j), P(i + 1, j)]], L.frame, 1.4, 0.8);
      if (k > 0.86 && j > 2 && j < 7) {
        const p = P(i, j, 0.97);
        m.lines([[p, [p[0] + 1, p[1] - 7 - 8 * k, p[2] + 3], [p[0] + 3, p[1] - 11 - 8 * k, p[2] + 4]]], L.light, 1.2, 0.7);
      }
    }
  }
}

function temple(m: Solid, q: Land, fine: boolean) {
  const L = LOOKS.sand,
    A = { dark: 0.1, lit: 0.4 };
  for (let i = 0; i < 5; i++) {
    const h = 30 - i * 5.6,
      y = -5 + i * 8.6,
      d = fine ? { front: seams(0.25, 0.5, 0.75), left: seams(0.25, 0.5, 0.75), right: seams(0.25, 0.5, 0.75) } : {};
    m.box([-h, h, -h, h], y, y + 8.6, L.stone[i % 3], A, d);
    /* (signs along each step) */
    if (fine) for (let k = 0; k < 6 - i; k++) {
      const x = (k - (5 - i) / 2) * 8;
      m.lines([[[x - 1.6, y + 3, -h - 0.1], [x, y + 6, -h - 0.1], [x + 1.6, y + 3, -h - 0.1]], [[x, y + 1.6, -h - 0.1], [x, y + 3, -h - 0.1]]], '#ffe0a8', 1, 0.6, 2);
    }
  }
  /* the way in, up a stair, with a light on inside; and what stood on top */
  m.face([[-5, 3, -30.3], [5, 3, -30.3], [3.6, 17, -25], [-3.6, 17, -25]], [0, 9, 0], '#3a1c10', { dark: 0.3, lit: 0.1, edge: L.light, lw: 2, bias: 5 });
  m.glow([0, 8, -30], 9, L.light, 0.4 + 0.12 * Math.sin(clock() * 1.1 + q.a), 7);
  m.tube([0, 38, 0], [0, 45, 0], 5, 3.4, 4, L.stone[2], A);
  m.tube([0, 45, 0], [0, 58, 0], 3.4, 0.1, 4, L.light, { dark: 0.2, lit: 0.5 });
  for (const s of [-1, 1]) {
    m.tube([s * 20, -5, -42], [s * 20, 23, -42], 3, 2, 4, L.stone[0], { ...A, det: fine ? seams(0.3, 0.6) : undefined });
    m.tube([s * 20, 23, -42], [s * 20, 27, -42], 2, 0.1, 4, L.stone[2], A);
  }
}
/** a pair of columns, one either side of the way; some have come down */
function columns(m: Solid, q: Land, fine: boolean, up: (x: number) => number) {
  const L = LOOKS.sand,
    A = { dark: 0.1, lit: 0.42 };
  for (const s of [-1, 1]) {
    const k = h1(q.a, s + 3),
      x = s * 28,
      y = up(x) - 3,
      h = k < 0.35 ? 9 + 12 * k : 34;
    m.box([x - 4.4, x + 4.4, -4.4, 4.4], y, y + 4.6, L.stone[1], A);
    for (let i = 0; i * 7.4 < h - 5; i++) {
      const y0 = y + 4.6 + i * 7.4;
      m.tube([x, y0, 0], [x, Math.min(y + h, y0 + 7), 0], 3 - i * 0.12, 2.9 - i * 0.12, 8, L.stone[i % 2 ? 0 : 2], { ...A, det: fine ? seams(0.5) : undefined });
    }
    if (h > 30) {
      m.box([x - 4.6, x + 4.6, -4.6, 4.6], y + h, y + h + 4, L.stone[1], A);
      m.glow([x, y + h + 7, 0], 3.6, L.light, 0.4);
    } else m.tube([x + s * 7, up(x + s * 7) + 1.6, -9], [x + s * 10, up(x + s * 10) + 1.4, 10], 2.7, 2.5, 8, L.stone[0], A);
  }
}
/** a skull the size of a house, half in the ground, looking across the way at you */
function skull(m: Solid, w: World, fine: boolean) {
  const B = w === 'bone' ? '#d9cfae' : '#e8d3ae',
    A = { dark: 0.12, lit: 0.46 },
    R = 8,
    C = 10,
    P = (i: number, j: number): V3 => {
      const e = -1.57 + (i / R) * 3.14,
        a = (j / C) * TAU,
        z = -Math.cos(a) * Math.cos(e);
      return [Math.sin(a) * Math.cos(e) * (10 - Math.max(0, z) * -1.2), 8 + Math.sin(e) * 11, z * (z < 0 ? 12 : 15)];
    };
  for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) m.face([P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j)], [0, 8, 0], B, { ...A, det: fine && (i + j) % 4 === 0 ? (t) => [[t(0.1, 0.8), t(0.4, 0.5), t(0.5, 0.1)]] : undefined });
  /* its lower jaw, lying on the ground, closed underneath and joined at the back */
  for (const s of [-1, 1]) {
    m.face([[s * 8, -1, 2], [s * 4, -5.4, -23], [s * 3.4, -8, -23], [s * 7.4, -5, 2]], [0, -4, -10], B, { ...A, two: true });
    m.face([[s * 8, 7, 0], [s * 8, 7, 6], [s * 7.6, -3, 5], [s * 7.6, -3, -1]], [0, 2, 3], B, { ...A, two: true });
    for (let i = 0; i < 4; i++) m.tube([s * (4.2 + i * 0.8), -5 + i * 0.7, -21.5 + i * 4], [s * (4 + i * 0.8), -2.4 + i * 0.7, -22 + i * 4], 0.8, 0.05, 4, '#fff3d6', { dark: 0.2, lit: 0.5 });
  }
  m.face([[-8, -1.2, 2], [8, -1.2, 2], [4, -5.6, -23], [-4, -5.6, -23]], [0, -20, -10], B, { ...A, two: true });
  m.face([[-4, -5.4, -23], [4, -5.4, -23], [3.4, -8.4, -23], [-3.4, -8.4, -23]], [0, -6, 0], B, A);
  /* the roof of its mouth, and the end of its snout */
  m.face([[-7.6, 0, -9], [7.6, 0, -9], [3.6, 0, -25], [-3.6, 0, -25]], [0, 5, -16], B, { ...A, two: true });
  m.face([[-3.4, 4, -25], [3.4, 4, -25], [3.6, 0, -25], [-3.6, 0, -25]], [0, 2, -10], B, { ...A, bias: 3 });
  /* a long snout with teeth, cheekbones, deep eyes and horns curling back */
  m.face([[-6, 9, -10], [6, 9, -10], [3.4, 4, -25], [-3.4, 4, -25]], [0, 0, -16], B, { ...A, bias: 3 });
  for (const s of [-1, 1]) {
    m.face([[s * 6, 9, -10], [s * 3.4, 4, -25], [s * 3.6, 0, -25], [s * 7.6, 0, -9]], [0, 4, -16], B, { ...A, bias: 3 });
    for (let i = 0; i < 5; i++) m.tube([s * (4 + i * 0.8), 0.6, -24 + i * 3.2], [s * (3.8 + i * 0.8), -3.6, -24.6 + i * 3.2], 0.9, 0.05, 4, '#fff3d6', { dark: 0.2, lit: 0.5, bias: 3 });
    const e: V3 = [s * 5.6, 11.6, -10.4];
    m.face(Array.from({ length: 8 }, (_, i): V3 => [e[0] + Math.cos(i * 0.785) * 3, e[1] + Math.sin(i * 0.785) * 2.5, e[2] - 0.5 + Math.abs(Math.cos(i * 0.785)) * 0.8]), [0, 9, 0], '#1c0f0c', { dark: 0.6, lit: 0, edge: B, lw: 1.8, bias: 6 });
    if (w === 'bone') m.glow([e[0], e[1], e[2] - 1], 3.2, '#ffb13d', 0.6, 8);
    const H = (k: number): V3 => [s * (8 + 17 * Math.sin(k * 2.2)), 15 + 13 * Math.sin(k * 1.9), 3 + 19 * k - 24 * k * k];
    for (let i = 0; i < 5; i++) m.tube(H(i / 5), H((i + 1) / 5), 3 - i * 0.56, 2.44 - i * 0.56, 6, B, { ...A, det: fine ? seams(0.5) : undefined });
  }
}

/** a ring as tall as a tower, half in the ice, older than anything else here. Its lights are still on */
function ring(m: Solid, q: Land, fine: boolean) {
  const L = LOOKS.ice,
    N = 22,
    t = clock(),
    P = (i: number, r: number, z: number): V3 => {
      const a = -0.5 + (i / N) * (Math.PI + 1);
      return [Math.cos(a) * r, 14 + Math.sin(a) * r, z];
    };
  for (let i = 0; i < N; i++) {
    /* (a piece of it has gone) */
    if (i === 6 || i === 7) continue;
    const a = (r: number, z: number) => P(i + 0.05, r, z),
      b = (r: number, z: number) => P(i + 0.95, r, z),
      mid = P(i + 0.5, 46, 0),
      o = { dark: 0.12, lit: 0.42 },
      col = L.stone[i % 3];
    m.face([a(41, -5), b(41, -5), b(51, -4), a(51, -4)], mid, col, { ...o, det: fine ? (p) => [[p(0.2, 0.2), p(0.2, 0.8), p(0.8, 0.8)], [p(0.45, 0.2), p(0.8, 0.2), p(0.8, 0.55)]] : undefined });
    m.face([a(41, 5), b(41, 5), b(51, 4), a(51, 4)], mid, col, o);
    m.face([a(41, -5), b(41, -5), b(41, 5), a(41, 5)], mid, L.stone[2], o);
    m.face([a(51, -4), b(51, -4), b(51, 4), a(51, 4)], mid, col, o);
    if (i % 3 === 1) m.glow(P(i + 0.5, 46, -6), 5, i % 2 ? L.light : '#c9c6ff', 0.55 + 0.2 * Math.sin(t * 1.2 + i), 6);
  }
  for (const [i, s] of [[1, -1], [N - 1, 1], [8, 1]]) for (let k = 0; k < 3; k++) {
    const p = P(i + k * 0.4, 41, -4 + k * 4);
    m.tube(p, [p[0] - s * 0.5, p[1] - 8 - 5 * h1(q.a, k + i), p[2]], 1.2, 0.05, 5, '#e2dfff', { dark: 0.14, lit: 0.5 });
  }
}
/** three tall standing stones, leaning together, light running up the seams in them */
function stones(m: Solid, q: Land, fine: boolean, broken = false, hot = false) {
  const L = LOOKS.ice,
    t = clock();
  for (let i = 0; i < 4; i++) {
    const a = q.a + i * 1.7,
      d = i ? 13 : 0,
      h = broken ? 4 + 3 * h1(q.a, i) : i ? 17 + 11 * h1(q.a, i) : 40,
      w = i ? 3.4 : 5.4,
      x = Math.cos(a) * d,
      z = Math.sin(a) * d,
      lx = -Math.cos(a) * (i ? 3 : 1.5),
      s = m.sub((p) => [x + p[0] + (lx * p[1]) / h, p[1] - 3, z + p[2]]);
    s.face([[-w, 0, -w * 0.5], [w, 0, -w * 0.5], [w * 0.7, h, -w * 0.4], [-w * 0.7, h * 0.93, -w * 0.4]], [0, h / 2, 0], (hot ? HIT : L.stone[i % 3]), { dark: 0.12, lit: 0.44, det: fine ? (p) => [[p(0.5, 0.06), p(0.5, 0.4), p(0.3, 0.5), p(0.3, 0.8)], [p(0.5, 0.4), p(0.7, 0.55), p(0.7, 0.9)]] : undefined, dw: 1.4 });
    s.face([[-w, 0, w * 0.5], [w, 0, w * 0.5], [w * 0.7, h, w * 0.4], [-w * 0.7, h * 0.93, w * 0.4]], [0, h / 2, 0], (hot ? HIT : L.stone[i % 3]), { dark: 0.12, lit: 0.44 });
    for (const e of [-1, 1]) s.face([[e * w, 0, -w * 0.5], [e * w, 0, w * 0.5], [e * w * 0.7, e > 0 ? h : h * 0.93, w * 0.4], [e * w * 0.7, e > 0 ? h : h * 0.93, -w * 0.4]], [0, h / 2, 0], L.stone[(i + 1) % 3], { dark: 0.12, lit: 0.44 });
    s.face([[-w * 0.7, h * 0.93, -w * 0.4], [w * 0.7, h, -w * 0.4], [w * 0.7, h, w * 0.4], [-w * 0.7, h * 0.93, w * 0.4]], [0, 0, 0], '#c9c6ff', { dark: 0.2, lit: 0.5 });
    if (!broken) s.glow([0, h * (0.2 + 0.6 * (PS.calm ? 0.5 : (t * 0.16 + i * 0.3) % 1)), -w * 0.6], 2.6, holds(q) ? '#ffc24a' : L.light, holds(q) ? 0.8 : 0.55, 3);
  }
}
function geyser(m: Solid, q: Land, fine: boolean) {
  const t = clock();
  m.tube([0, -4, 0], [0, 5, 0], 12, 4.6, 9, '#a9a4ff', { dark: 0.1, lit: 0.44, det: fine ? seams(0.5) : undefined });
  m.lines([Array.from({ length: 10 }, (_, i): V3 => [Math.cos(i * 0.698) * 3.4, 5.1, Math.sin(i * 0.698) * 3.4])], '#e2dfff', 1.6);
  /* (it comes and goes) */
  const on = PS.calm ? 0.7 : 0.35 + 0.65 * Math.max(0, Math.sin(t * 0.55 + q.a * 2));
  for (let i = 0; i < 12; i++) {
    const k = (i / 12 + (PS.calm ? 0 : t * 0.4)) % 1,
      y = 5 + k * 46 * on,
      w = 1 + k * 9;
    m.glow([Math.sin(i * 2.4) * w + k * k * 9, y, Math.cos(i * 1.9) * w], 5 + k * 13, '#c9c6ff', 0.34 * on * (1 - k));
    if (i % 3 === 0) m.lines([[[Math.sin(i * 2.4) * w * 0.6, y - 5 * on, 0], [Math.sin(i * 2.4) * w, y, 0]]], '#e2dfff', 1.4, 0.7 * (1 - k) * on);
  }
}

/** a stalk bent over by what hangs from it: sacs, lit from inside, with something in them */
function sacs(m: Solid, q: Land, fine: boolean) {
  const t = clock();
  for (let i = 0; i < 3; i++) {
    const a = q.a + i * 2.1,
      h = 26 + 9 * h1(q.a, i),
      P = (k: number): V3 => [Math.cos(a) * (3 + 15 * k * k), -4 + h * Math.sin(k * 1.9), Math.sin(a) * (3 + 15 * k * k)];
    for (let j = 0; j < 5; j++) m.tube(P(j / 5), P((j + 1) / 5), 2.2 - j * 0.3, 1.9 - j * 0.3, 6, j % 2 ? '#a58fc4' : '#d9cfae', { dark: 0.1, lit: 0.42, det: fine ? seams(0.5) : undefined });
    for (let j = 0; j < 2; j++) {
      const p = P(1 - j * 0.24),
        w = 3.6 + 1.4 * h1(i, j + q.a),
        sway = PS.calm ? 0 : Math.sin(t * 0.9 + i * 2 + j) * 0.8,
        c: V3 = [p[0] + sway, p[1] - 5 - w, p[2]];
      m.lines([[p, [p[0] + sway * 0.5, p[1] - 3, p[2]], [c[0], c[1] + w, c[2]]]], '#d9cfae', 2);
      m.tube([c[0], c[1] + w, c[2]], c, w * 0.35, w, 8, '#a8704e', { dark: 0.16, lit: 0.34, a: 0.8, det: fine ? seams(0.4) : undefined });
      m.tube(c, [c[0], c[1] - w * 1.3, c[2]], w, w * 0.3, 8, '#c08a4a', { dark: 0.2, lit: 0.34, a: 0.8 });
      m.glow([c[0], c[1] - 0.5, c[2]], w * 1.5, '#ffb13d', 0.42 + 0.16 * Math.sin(t * 1.7 + i * 1.3 + j), 3);
      /* (curled up in there) */
      m.lines([Array.from({ length: 7 }, (_, n): V3 => [c[0] + Math.cos(n * 0.8 + i) * w * (0.2 + n * 0.07), c[1] - 1 + Math.sin(n * 0.8 + i) * w * (0.2 + n * 0.07), c[2] - w * 0.9])], '#4a2418', 1.6, 0.8, 5);
    }
  }
}
/** a ribbed chimney with a mouth that opens and shuts, breathing out warm mist */
function vent(m: Solid, q: Land, fine: boolean) {
  const t = clock(),
    br = PS.calm ? 0.6 : 0.5 + 0.5 * Math.sin(t * 0.9 + q.a),
    R = (k: number) => 10 - 5.4 * Math.sin(k * 1.7);
  for (let i = 0; i < 5; i++) {
    m.tube([0, -4 + i * 6, 0], [0, 1.4 + i * 6, 0], R(i / 5), R((i + 0.9) / 5), 9, i % 2 ? '#8f7aa8' : '#a58fc4', { dark: 0.1, lit: 0.38, det: fine ? louvres(0.25, 0.75, 0.15, 0.85, 3) : undefined });
    m.lines([Array.from({ length: 10 }, (_, j): V3 => [Math.cos(j * 0.698) * (R((i + 0.95) / 5) + 0.8), 1.7 + i * 6, Math.sin(j * 0.698) * (R((i + 0.95) / 5) + 0.8)])], '#d9cfae', 2.2);
  }
  for (let j = 0; j < 8; j++) {
    const a = j * 0.785,
      w = 5.4 - 2.6 * (1 - br);
    m.tube([Math.cos(a) * 5, 26, Math.sin(a) * 5], [Math.cos(a) * w * 0.8, 33, Math.sin(a) * w * 0.8], 1.2, 0.1, 5, '#d9cfae', { dark: 0.12, lit: 0.46 });
  }
  m.glow([0, 28, 0], 6, '#ffb13d', 0.25 + 0.4 * br, 4);
  for (let i = 0; i < 7; i++) {
    const k = (i / 7 + (PS.calm ? 0 : t * 0.16)) % 1;
    m.glow([Math.sin(i * 2.1 + k * 3) * (2 + k * 7), 31 + k * 30, Math.cos(i * 1.7) * (2 + k * 5)], 6 + k * 12, '#c08a6a', 0.24 * (1 - k) * (0.5 + 0.5 * br));
  }
}
/** small things lying about: bones and stones in the sand, shards in the snow, egg cases and spines in the city */
function bits(m: Solid, q: Land, w: World) {
  for (let i = 0; i < 4; i++) {
    const a = q.a + i * 1.8,
      d = 2 + 5 * h1(q.a, i),
      c: V3 = [Math.cos(a) * d, 0, Math.sin(a) * d],
      r = 0.7 + 1.2 * h1(i, q.a);
    if (w === 'ice') crystal(m, [c[0], -0.6, c[2]], [c[0] + Math.cos(a) * r, 1.6 + 2.6 * r, c[2] + Math.sin(a) * r], r * 0.6, false, i);
    else if (w === 'bone' && i % 2) {
      m.tube([c[0], -0.5, c[2]], [c[0], 1.6 * r, c[2]], r * 0.7, r, 6, '#a8704e', { dark: 0.14, lit: 0.36 });
      m.tube([c[0], 1.6 * r, c[2]], [c[0], 2.7 * r, c[2]], r, r * 0.3, 6, '#c08a4a', { dark: 0.18, lit: 0.4 });
    } else if (i % 2) m.tube([c[0], -0.6, c[2]], [c[0], 1.5 * r, c[2]], r * 1.5, r * 0.6, 5, LOOKS[w].stone[1], { dark: 0.12, lit: 0.4 });
    else {
      const P = (k: number): V3 => [c[0] + Math.cos(a) * 3.4 * k, 4.2 * r * Math.sin(k * 2.7) - 0.6, c[2] + Math.sin(a) * 3.4 * k];
      for (let j = 0; j < 3; j++) m.tube(P(j / 3), P((j + 1) / 3), 0.42 - j * 0.1, 0.32 - j * 0.1, 4, '#e8d3ae', { dark: 0.14, lit: 0.46 });
    }
  }
}

/** how far out the foot of each reaches */
const FOOT: Partial<Record<Land['k'], number>> = { temple: 22, skull: 12, stones: 14, geyser: 7, sacs: 8, vent: 9 };
export function landScenery(): [number, () => void][] {
  const l = G.L?.land;
  if (!l || G.af) return [];
  const w = world();
  return l
    .filter((q) => q.z > G.z - (q.k === 'ship' ? 110 : q.k === 'hull' ? 64 : 30) && q.z < G.z + (q.k === 'bits' ? 170 : REACH))
    .map((q) => {
      const d = q.z - G.z;
      return [d, () => {
        const cx = X(q.z),
          at = Y(q.z) + groundAt(q.z),
          wide = q.k === 'columns' || q.k === 'hull' || q.k === 'ring',
          foot = at + (wide ? 0 : rise(q.x, q.z) - 1),
          fine = d < 170,
          s = q.s,
          /* (ships lie roughly along the way; the rest face it) */
          yaw = q.k === 'ship' ? Math.sin(q.a) * 0.32 : q.k === 'skull' ? Math.sign(q.x) * 0.85 : q.k === 'temple' ? Math.sign(q.x) * 0.5 : 0,
          c = Math.cos(yaw),
          e = Math.sin(yaw),
          low: Low = (x, z) => {
            const wx = cx + q.x + (x * c + z * e) * s,
              wz = q.z + (z * c - x * e) * s;
            return (Y(wz) + groundAt(wz) + (wide ? 0 : rise(wx - X(wz), wz) - 1) - foot) / s;
          },
          /* (the smaller things stand on the lowest of the ground round them) */
          round = FOOT[q.k],
          y = foot + (round ? Math.min(0, ...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => low(x * round, z * round))) * s : 0),
          m = new Solid((p) => [cx + q.x + (p[0] * c + p[2] * e) * s, y + p[1] * s, q.z + (p[2] * c - p[0] * e) * s], false, q.k === 'bits' ? Math.min(1, (170 - d) / 40) : Math.max(0.05, Math.min(1, (REACH - d) / HAZE)));
        m.size = s;
        /* (solid almost as soon as it can be seen: you never see through one) */
        m.body = 5;
        if (q.k === 'ship') {
          ship(m, q, w, fine, low);
          const b = (q as unknown as IceForm).bits?.[0];
          if (b) spot(b, [cx + q.x, y + 10 * s, q.z], s * 3);
        }
        else if (q.k === 'hull') hull(m, q, w, fine, low);
        else if (q.k === 'temple') temple(m, q, fine);
        else if (q.k === 'columns') columns(m, q, fine, (x) => rise(x, q.z));
        else if (q.k === 'skull') skull(m.sub((p) => [p[0], p[1] + 5, p[2]]), w, fine);
        else if (q.k === 'ring') ring(m, q, fine);
        else if (q.k === 'stones') {
          const b = (q as unknown as IceForm).bits?.[0],
            t = (q as unknown as IceForm).fall;
          if (t != null) shards(m, [[0, 30, 0], [0, 15, 0], [9, 9, 4], [-9, 9, 4], [2, 9, -10]], 4.4, t, q.a, [0, 12, 0], 0, [LOOKS.ice.stone[2], '#c9c6ff', LOOKS.ice.stone[0]]);
          stones(m, q, fine, t != null, !!b && b.hit > 0);
          if (b) spot(b, [cx + q.x, y + 14 * s, q.z], s * 2);
        }
        else if (q.k === 'geyser') geyser(m, q, fine);
        else if (q.k === 'sacs') sacs(m, q, fine);
        else if (q.k === 'vent') vent(m, q, fine);
        else bits(m, q, w);
        m.paint();
      }] as [number, () => void];
    });
}
