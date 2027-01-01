/* The mothership from on top of it (level/trench.ts): its engines as you come up behind, the trench down its back with its plating, pipes, lit
   windows and guns, great ribs arching over, the command tower that stands across it, and the bow at the far end. Built in lengths, each at its own
   depth, plainer the further off it is; the flat view and the headset draw the same */
import { F, H, W } from '../config';
import { muzzle } from '../game/trench';
import { TB, type Trench, TT, TW } from '../level/trench';
import { X, Y } from '../level/track';
import { S } from '../settings';
import type { CityBit, V3 } from '../types';
import { C, cs, toScr } from './camera';
import { type Det, dets, louvres, piping, seams, Solid } from './solid';

const HULL = '#ff3358',
  DEEP = '#a3324a',
  RIB = '#a95cff',
  STEEL = '#a9a2c4',
  DARK = '#6f6276',
  LIT = '#ffb13d',
  /** how long each length is, how far the fine ones go and how far you see at all */
  L = 30,
  NEAR_BY = 300,
  SEE = 1500,
  /** how wide its back is, and how far down its sides go */
  BACK = 150,
  SIDE = -90;
const n1 = (a: number, b: number) => {
    const s = Math.sin(a * 91.7 + b * 47.3) * 43758.5;
    return s - Math.floor(s);
  },
  clock = () => (S.calm ? 0 : performance.now() / 1000);
const here = (z: number, hot = false) => {
  const x = X(z),
    y = Y(z);
  return new Solid((p) => [x + p[0], y + p[1], z + p[2]], hot);
};
/** rows of lit windows */
const lights = (rows: number, cols: number): Det => (q) =>
  Array.from({ length: rows * cols }, (_, i) => {
    const u = 0.1 + ((i % cols) / cols) * 0.86,
      v = 0.22 + (Math.floor(i / cols) / rows) * 0.62;
    return [q(u, v), q(u + 0.44 / cols, v)];
  });

/** one length of the trench and the back either side of it */
function length(z: number, i: number, len: number, fine: boolean) {
  const m = here(z),
    o = { dark: 0.11, lit: 0.34 };
  /* the floor: a sunk channel down the middle with a line of light in it */
  for (const s of [-1, 1]) {
    m.face([[s * 5, TB, 0], [s * TW, TB, 0], [s * TW, TB, len], [s * 5, TB, len]], [s * 12, TB - 9, len / 2], i % 2 ? DARK : DEEP, { ...o, det: fine ? [seams(0.33, 0.66), louvres(0.2, 0.8, 0.15, 0.6, 4), piping(0.3)][Math.floor(n1(i, s) * 3)] : undefined });
    if (fine) m.face([[s * 5, TB, 0], [s * 5, TB - 2, 0], [s * 5, TB - 2, len], [s * 5, TB, len]], [s * 9, TB, len / 2], DARK, o);
  }
  m.face([[-5, TB - 2, 0], [5, TB - 2, 0], [5, TB - 2, len], [-5, TB - 2, len]], [0, TB - 9, len / 2], '#4a4052', { ...o, det: fine ? seams(0.5) : undefined, edge: LIT });
  for (const s of [-1, 1]) {
    const h = n1(i, s * 3 + 7),
      mid: V3 = [s * (TW + 12), 0, len / 2],
      col = h < 0.34 ? HULL : h < 0.7 ? DEEP : DARK,
      d: Det | undefined = !fine ? undefined : h < 0.25 ? lights(3, 5) : h < 0.45 ? dets(piping(0.2), piping(0.62)) : h < 0.65 ? louvres(0.1, 0.9, 0.2, 0.8, 5) : dets(seams(0.25, 0.5, 0.75), piping(0.44));
    /* the wall, in two steps, with a ledge between them */
    m.face([[s * TW, TB, 0], [s * TW, TB, len], [s * TW, 1, len], [s * TW, 1, 0]], mid, col, { ...o, det: d, dw: h < 0.25 ? 1.8 : undefined, edge: undefined });
    m.face([[s * TW, 1, 0], [s * TW, 1, len], [s * (TW + 3), 1, len], [s * (TW + 3), 1, 0]], [s * TW, -9, len / 2], STEEL, o);
    m.face([[s * (TW + 3), 1, 0], [s * (TW + 3), 1, len], [s * (TW + 3), TT, len], [s * (TW + 3), TT, 0]], mid, i % 2 ? DEEP : HULL, { ...o, det: fine ? (n1(i, s + 20) < 0.4 ? lights(2, 7) : seams(0.2, 0.4, 0.6, 0.8)) : undefined });
    /* its back, sloping away, and its side below that */
    m.face([[s * (TW + 3), TT, 0], [s * (TW + 3), TT, len], [s * 80, 6, len], [s * 80, 6, 0]], [s * 50, -40, len / 2], i % 2 ? HULL : DEEP, { ...o, det: fine ? seams(0.5) : undefined });
    m.face([[s * 80, 6, 0], [s * 80, 6, len], [s * BACK, -14, len], [s * BACK, -14, 0]], [s * 90, -60, len / 2], i % 2 ? DEEP : HULL, o);
    if (!fine) continue;
    /* what's bolted to it all: boxes on the walls, vents and domes and masts on its back */
    if (h > 0.55) {
      const w = 6 + n1(i, s + 4) * 8,
        y = -8 + n1(i, s + 5) * 4;
      m.box([Math.min(s * TW, s * (TW - 2.6)), Math.max(s * TW, s * (TW - 2.6)), 6, 6 + w], y, y + 4, STEEL, { ...o, bias: 1 });
      m.glow([s * (TW - 2.8), y + 2, 6 + w / 2], 0.8, LIT, 0.8);
    }
    const x = s * (36 + n1(i, s + 6) * 60),
      e = n1(i, s + 8),
      y = 8;
    if (e < 0.35) m.block([x - 7, x + 7, 5, 24], y - 2, [x - 4.5, x + 4.5, 8, 21], y + 6 + e * 22, i % 3 ? DEEP : STEEL, { ...o, bias: 3 });
    else if (e < 0.6) {
      /* (a row of cooling fins on a plinth: a dome here looked like an asteroid, from Chris) */
      m.box([x - 8, x + 8, 4, 24], y - 2, y + 2, DEEP, { ...o, bias: 3 });
      for (let k = 0; k < 4; k++) m.box([x - 7, x + 7, 6 + k * 4.6, 7.4 + k * 4.6], y + 2, y + 9, HULL, { ...o, bias: 4 });
    } else if (e < 0.8) {
      const t = 26 + e * 30;
      m.tube([x, y - 2, 14], [x, y + t, 14], 1.6, 0.4, 5, STEEL, { ...o, bias: 3 });
      for (const k of [0.5, 0.75]) m.lines([[[x - 5, y + t * k, 14], [x + 5, y + t * k, 14]]], STEEL, 1.4);
      m.glow([x, y + t, 14], 1, HULL, 0.9);
    }
  }
  m.paint();
}
/** a great rib arching right over the trench, from one side of its back to the other */
function rib(z: number, i: number) {
  const m = here(z),
    N = 9,
    P = (k: number, r: number): V3 => {
      const a = Math.PI * (k / N);
      return [Math.cos(a) * r * 1.35, 4 + Math.sin(a) * r, 0];
    },
    R = 34 + (i % 3) * 5;
  for (let k = 0; k < N; k++) {
    const w = 2.2 + 1.8 * Math.abs(k + 0.5 - N / 2) * 0.5;
    m.tube(P(k, R), P(k + 1, R), w, 2.2 + 1.8 * Math.abs(k + 1.5 - N / 2) * 0.5, 5, RIB, { dark: 0.12, lit: 0.4 });
    /* spines along its back */
    if (k && k < N) m.tube(P(k, R + 1), P(k, R + 9), 1.3, 0.2, 4, '#d9cfae', { dark: 0.12, lit: 0.44 });
  }
  m.paint();
}
/** the command tower, standing over the trench on two legs, its decks of windows facing you */
function tower(T: Trench) {
  const m = here(T.tw),
    d = T.td,
    o = { dark: 0.12, lit: 0.36 };
  m.size = 5;
  for (const s of [-1, 1]) m.box([Math.min(s * (TW + 4), s * 62), Math.max(s * (TW + 4), s * 62), 0, d], 4, 30, DEEP, o, { front: dets(lights(4, 5), seams(0.5)) });
  /* (the underside you pass beneath, ribbed and lit) */
  for (let k = 0; k < 6; k++) m.face([[-TW - 4, 21, (k * d) / 6], [TW + 4, 21, (k * d) / 6], [TW + 4, 21, ((k + 1) * d) / 6], [-TW - 4, 21, ((k + 1) * d) / 6]], [0, 60, (k * d) / 6], k % 2 ? DARK : DEEP, { ...o, det: lights(1, 5), two: true });
  m.box([-66, 66, -5, d], 30, 44, HULL, o, { front: lights(2, 16) });
  m.block([-52, 52, 0, d - 10], 44, [-40, 40, 12, d - 25], 66, DEEP, { ...o, bias: 2 });
  m.box([-44, 44, 6, d - 30], 66, 75, HULL, { ...o, bias: 4 }, { front: lights(1, 14) });
  m.block([-26, 26, 14, d - 40], 75, [-14, 14, 26, d - 60], 98, STEEL, { ...o, bias: 6 });
  /* its horns, and the dish turning on top */
  for (const s of [-1, 1]) {
    m.tube([s * 44, 70, 30], [s * 78, 96, 20], 6, 3.4, 6, RIB, { ...o, bias: 5 });
    m.tube([s * 78, 96, 20], [s * 70, 134, 8], 3.4, 0.3, 6, RIB, { ...o, bias: 5 });
  }
  const a = clock() * 0.5;
  m.tube([0, 98, 45], [0, 112, 45], 2, 1.4, 6, STEEL, { ...o, bias: 7 });
  m.lines([-1, 0, 1].map((k): V3[] => [-1, 1].map((e): V3 => [Math.cos(a) * 16 * e, 112 + k * 3, 45 + Math.sin(a) * 16 * e])), LIT, 2, 0.9, 8);
  for (const s of [-1, 1]) m.glow([s * 40, 37, -6], 3, LIT, 0.7);
  m.paint();
}
/** its stern: a wall of engines, with the trench's mouth between them */
function stern(T: Trench) {
  const m = here(T.z0),
    o = { dark: 0.12, lit: 0.38 },
    t = clock();
  m.size = 5;
  for (const s of [-1, 1]) {
    m.face([[s * TW, SIDE, 0], [s * BACK, SIDE * 0.7, 0], [s * BACK, -14, 0], [s * 80, 6, 0], [s * (TW + 3), TT, 0], [s * TW, 1, 0]], [s * 70, -20, 200], DEEP, o);
    /* two great engines a side, one over the other's shoulder, and a small one */
    for (const [x, y, r] of [[56, -26, 25], [112, -40, 21], [38, -66, 13]] as const) {
      m.tube([s * x, y, 6], [s * x, y, -26], r * 0.8, r, 12, HULL, { ...o, det: seams(0.5) });
      m.tube([s * x, y, -26], [s * x, y, -38], r, r * 0.86, 12, STEEL, o);
      m.tube([s * x, y, -37], [s * x, y, -10], r * 0.8, r * 0.4, 12, LIT, { dark: 0.3, lit: 0.6, two: true });
      m.glow([s * x, y, -34], r * 0.3, '#ff8a2e', 0.6 + 0.1 * Math.sin(t * 5 + x), 6);
      m.glow([s * x, y, -40], r * 0.18, '#ffe0b0', 0.85, 8);
    }
    /* fins standing up off its tail */
    m.face([[s * 92, 0, 60], [s * 100, 78, 14], [s * 103, 84, -14], [s * 96, 0, -12]], [s * 60, 30, 20], RIB, { ...o, two: true, det: seams(0.33, 0.66) });
  }
  m.face([[-TW, SIDE, 0], [TW, SIDE, 0], [TW, TB, 0], [-TW, TB, 0]], [0, -40, 200], DARK, { ...o, det: louvres(0.15, 0.85, 0.55, 0.92, 5) });
  m.paint();
}
/** the bow: its back running down to two great prongs, with nothing beyond */
function bow(T: Trench) {
  const m = here(T.z1),
    o = { dark: 0.12, lit: 0.38 };
  m.size = 4;
  for (const s of [-1, 1]) {
    m.block([Math.min(s * TW, s * 92), Math.max(s * TW, s * 92), 0, 150], -40, [Math.min(s * (TW + 5), s * 60), Math.max(s * (TW + 5), s * 60), 0, 120], TT, HULL, o);
    m.tube([s * 44, -8, 118], [s * 30, -16, 215], 15, 2, 7, RIB, o);
    m.glow([s * 30, -16, 216], 3, LIT, 0.9);
  }
  m.paint();
}
function gun(g: CityBit) {
  const x = X(g.z),
    y = Y(g.z),
    s = Math.sign(g.x),
    m = here(g.z, g.hit > 0),
    o = { dark: 0.14, lit: 0.46, bias: 2 };
  if (g.gone) {
    /* (a burnt stump) */
    m.box([Math.min(g.x, s * TW), Math.max(g.x, s * TW), -1.5, 1.5], g.y - 1.4, g.y + 1, '#5a4c50', o);
    if ((g.fall ?? 0) < 40 && !S.calm) m.glow([g.x, g.y, 0], 0.8, '#ff7a2e', 0.4 + 0.2 * Math.sin(clock() * 9 + g.z));
    return m.paint();
  }
  m.box([Math.min(g.x, s * TW), Math.max(g.x, s * TW), -2, 2], g.y - 2, g.y + 2, STEEL, o);
  m.tube([g.x, g.y - 2.4, 0], [g.x, g.y + 2.4, 0], 2.4, 2, 7, HULL, o);
  const q = muzzle(g),
    e: V3 = [q[0] - x, q[1] - y, q[2] - g.z];
  for (const k of [-0.8, 0.8]) m.tube([g.x, g.y + k, -1], [e[0], e[1] + k, e[2] - 1.4], 0.45, 0.38, 5, LIT, { ...o, bias: 3 });
  if (g.mf) m.glow([e[0], e[1], e[2] - 2], 1.8, '#ffd9a0', 0.95);
  m.paint();
  const c = cs(x + g.x, y + g.y, g.z);
  if (c[2] < 4 || g.z - C.z > 330) g.sx = null;
  else {
    [g.sx, g.sy] = toScr(W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F);
    g.cz = c[2] - 2;
    g.sr = Math.max(9, (3.4 * F) / c[2]);
  }
}
/** all of it that's in sight, each at its own depth */
export function trenchScenery(T: Trench): [number, () => void][] {
  const out: [number, () => void][] = [],
    c = C.z;
  if (T.z0 > c - 10) out.push([T.z0 - c + 1, () => stern(T)]);
  /* (in lengths: short and fine near by, long and plain far off) */
  for (let i = Math.max(0, Math.floor((c - T.z0) / L)); ; ) {
    const z = T.z0 + i * L,
      far = z - c > NEAR_BY,
      k = far ? (z - c > 800 ? 8 : 4) : 1,
      len = Math.min(k * L, T.z1 - z);
    if (len <= 0 || z - c > SEE) break;
    const j = i;
    out.push([z + len - c, () => length(z, far ? Math.floor(j / k) : j, len, !far)]);
    if (!far && j % 7 === 4 && (z < T.tw - 40 || z > T.tw + T.td + 20)) out.push([z - c + 1, () => rib(z, j)]);
    i += k;
  }
  if (T.tw + T.td > c && T.tw - c < SEE) out.push([Math.max(3, T.tw - c + (T.tw > c ? 0 : T.td)), () => tower(T)]);
  if (T.z1 - c < SEE) out.push([T.z1 + 60 - c, () => bow(T)]);
  for (const g of T.guns) if (g.z - c > 1 && g.z - c < 420) out.push([g.z - c, () => gun(g)]);
  return out;
}
