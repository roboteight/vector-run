/* The armoured train and its railway. Each car is a solid model on a common underframe: gun and missile cars with
   sloped armour, louvres and pipe runs, a cannon car, flatbeds with their drones standing on the deck, and the engine
   with stacks, a wedge nose and its reactor at the back, behind the first car. The battle is in game/train.ts. */
import { nearAim } from './nearAim';
import { warLoad } from './warLoad';
import { ECOL, F, FAR, H, HIT, NEAR, W } from '../config';
import { ctx } from '../dom';
import { carPose, engineBare, HALF, halfOf, MUZ, partYaw, TRAIN_COL } from '../game/trainShape';
import { dY } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import type { TrainCar, TrainPart, V3 } from '../types';
import { C, cs, toScr } from './camera';
import { drawDrone, SCREAMER } from './drone';
import { rec } from './record';
import { dets, louvres, piping, rotY, seams, Solid, type Det, type Look } from './solid';

/** its colours: hot orange under cold steel plates; and out in the desert, rust under sun-bleached bone */
const PLAIN = [TRAIN_COL, '#ffc35a', '#a9c0ea'],
  DESERT = ['#e2643c', '#ffc35a', '#efe0bd'],
  CORE = '#ff3d6e',
  CANVAS = '#b98a55';
let [COL, GUN, STEEL] = PLAIN,
  /** is this the desert one? */
  sandy = false;

function underframe(m: Solid, run: number, L: number) {
  m.box([-2.9, 2.9, -L + 0.2, L - 0.2], 1.2, 2.1, COL, { dark: 0.08, lit: 0.2 }, { left: piping(0.35), right: piping(0.35) });
  for (const s of [-1, 1])
    for (const z of [2.4 - L, 5.2 - L, ...(L > 18 ? [-1.4, 1.4] : []), L - 5.2, L - 2.4]) {
      m.tube([s * 2.2, 1, z], [s * 2.7, 1, z], 1, 1, 8, COL, { dark: 0.06, lit: 0.16, lw: 0.8 });
      m.lines([[[s * 2.75, 1 + Math.cos(run) * 0.8, z + Math.sin(run) * 0.8], [s * 2.75, 1 - Math.cos(run) * 0.8, z - Math.sin(run) * 0.8]]], COL, 0.8, 0.6, 0.4);
    }
  /* the coupling and buffers at its back */
  m.lines([[[0, 1.6, -L + 0.2], [0, 1.6, -L - 2.2]]], COL, 2);
  for (const s of [-1, 1]) m.tube([s * 1.8, 1.7, -L + 0.2], [s * 1.8, 1.7, -L - 0.6], 0.45, 0.6, 6, COL, { bias: 0.3 });
}
/** sloped armour with louvres, seams and a pipe run down each side */
const side = dets(louvres(0.06, 0.24, 0.2, 0.75, 5), louvres(0.76, 0.94, 0.2, 0.75, 5), seams(0.3, 0.5, 0.7), piping(0.12, 0.3, 0.7));
const hull = (m: Solid, y1: number, o: Look = {}) =>
  m.block([-3.4, 3.4, -10, 10], 2.1, [-2.7, 2.7, -9.3, 9.3], y1, COL, o, {
    left: side,
    right: side,
    back: dets(louvres(0.3, 0.7, 0.12, 0.85, 2), seams(0.15, 0.85)),
    top: dets(louvres(0.15, 0.85, 0.02, 0.1, 2), louvres(0.15, 0.85, 0.9, 0.98, 2), seams(0.5)),
  });

/** bolts round the rim of a plate */
const bolts: Det = (q) =>
  [0.08, 0.36, 0.64, 0.92].flatMap((u) => [0.1, 0.9].map((v) => [q(u - 0.02, v), q(u + 0.02, v)])).concat([[q(0.04, 0.5), q(0.96, 0.5)]]);
/** the side or sides of a car you can see: one as you go along beside it, both from over it or end on */
function facing(c: TrainCar): number[] {
  const { h, at } = carPose(c),
    b = at([0, 0, 0]),
    /* (how far across from the car you are, in its own frame) */
    x = (C.x - b[0]) * Math.cos(h) - (C.z - b[2]) * Math.sin(h);
  return Math.abs(x) < 7 ? [-1, 1] : [Math.sign(x)];
}
/** slab armour down the side that faces you: thick leaning plates over the hull from y0 up to y1, and skirts over the
    wheels. in0 and in1 are the hull's half widths at the bottom and top */
function slabs(c: TrainCar, m: Solid, y0: number, y1: number, in0: number, in1: number, z0: number, z1: number, o: Look, n = 4) {
  for (const s of facing(c)) slabSide(s, m, y0, y1, in0, in1, z0, z1, o, n);
}
function slabSide(s: number, m: Solid, y0: number, y1: number, in0: number, in1: number, z0: number, z1: number, o: Look, n: number) {
  const w = (z1 - z0) / n,
    rect = (x: number, t: number, a: number, b: number): [number, number, number, number] => (s > 0 ? [x, x + t, a, b] : [-x - t, -x, a, b]);
  for (let i = 0; i < n; i++) {
    const a = z0 + i * w + 0.18,
      b = z0 + (i + 1) * w - 0.18,
      look: Look = { dark: 0.12, lit: 0.36, lw: 1.1, ...o, bias: 1 };
    m.block(rect(in0 + 0.1, 0.65, a, b), y0, rect(in1 + 0.1, 0.5, a + 0.25, b - 0.25), y1, STEEL, look, { left: bolts, right: bolts });
    /* (a skirt low over the wheels, stepped out further) */
    m.block(rect(3.25, 0.45, a, b), 0.55, rect(3.45, 0.75, a, b), y0 - 0.12, STEEL, { ...look, dark: 0.08, lit: 0.24 }, { left: seams(0.5), right: seams(0.5) });
  }
}
/** a thick bulkhead across its back end, with hazard chevrons */
const bulkhead = (m: Solid, y1: number, o: Look, L = HALF, w = 3.5) =>
  m.block([-w, w, -L - 0.5, -L + 0.1], 1.5, [0.6 - w, w - 0.6, -L - 0.2, -L + 0.4], y1, STEEL, { dark: 0.12, lit: 0.36, ...o, bias: 0.8 }, {
    back: (q) => [0.15, 0.35, 0.55, 0.75].flatMap((u) => [[q(u, 0.08), q(u + 0.06, 0.2), q(u + 0.12, 0.08)], [q(u, 0.92), q(u + 0.06, 0.8), q(u + 0.12, 0.92)]]),
  });
/** the plates round a gun that have to be shot off first: two cheeks either side of its barrels and a slab down each
    side. They turn with it */
function cheeks(g: Solid, w: number, h: number, z0: number, z1: number, gap: number) {
  const o: Look = { dark: 0.16, lit: 0.42, lw: 1.3, bias: 3.2 };
  for (const s of [-1, 1]) {
    const r = (a: number, b: number, c: number, d: number): [number, number, number, number] => (s > 0 ? [a, b, c, d] : [-b, -a, c, d]);
    g.block(r(gap, w + 0.5, z0 - 0.5, z0), -0.2, r(gap, w + 0.1, z0 - 0.1, z0 + 0.4), h, STEEL, o, { back: bolts });
    g.block(r(w + 0.15, w + 0.6, z0, z1), -0.2, r(w - 0.2, w + 0.25, z0 + 0.4, z1 - 0.3), h, STEEL, o, { left: bolts, right: bolts });
  }
}

/** what the desert train carries: sand flaps over the wheels, rib bones arched over its back, water drums and rolled canvas, and sand
    thrown up behind the wheels */
const RIBS: Partial<Record<TrainCar['kind'], [number, number[]]>> = { gat: [6.6, [-8.6, -1.4, 1.4, 8.6]], msl: [4.6, [-8.8, 8.8]], can: [4.8, [-8.8, -6.4]], loco: [8.1, [3.2, 5.4]] };
function desertKit(m: Solid, c: TrainCar, L: number, t: number, o: Look) {
  const seen = facing(c),
    end = c.kind === 'flat' ? 4.6 : 4;
  for (const s of seen) {
    const n = Math.round(L / 3.4),
      w = (2 * L - 1.6) / n,
      r = (a: number, b: number, z0: number, z1: number): [number, number, number, number] => (s > 0 ? [a, b, z0, z1] : [-b, -a, z0, z1]);
    /* canvas flaps, ragged along the bottom, swinging a little */
    for (let i = 0; i < n; i++) {
      const z = 0.8 - L + i * w,
        k = S.calm ? 0 : Math.sin(t * 5 + i * 1.7) * 0.18;
      m.block(r(end + 0.35 + k, end + 0.55 + k, z + 0.1, z + w - 0.1), i % 2 ? 0.15 : 0.45, r(end + 0.1, end + 0.3, z, z + w), 2, CANVAS, { dark: 0.12, lit: 0.34, ...o, bias: 1.4 }, { left: seams(0.33, 0.66), right: seams(0.33, 0.66) });
    }
    /* water drums strapped along its side, between the plates and the flaps */
    if (c.kind !== 'loco')
      for (const z of c.kind === 'flat' ? [-L * 0.55, L * 0.3] : [-6.6, 3.4]) {
        m.tube([s * (end + 0.9), 2.9, z], [s * (end + 0.9), 2.9, z + 3], 0.85, 0.85, 8, COL, { dark: 0.12, lit: 0.36, ...o, bias: 2 });
        for (const q of [0.7, 2.3]) m.tube([s * (end + 0.9), 2.9, z + q - 0.12], [s * (end + 0.9), 2.9, z + q + 0.12], 0.95, 0.95, 8, STEEL, { ...o, bias: 2.3 });
      }
  }
  /* the ribs of something enormous, bolted on for armour */
  const [y, at] = RIBS[c.kind] ?? [0, []];
  for (const z of at)
    for (const s of [-1, 1]) {
      const P: V3[] = [[s * 4.3, 2.4, z], [s * 4.5, y * 0.72, z - 0.3], [s * 3.3, y + 1.1, z - 0.8], [s * 1.2, y + 1.9, z - 1.2]];
      for (let i = 0; i < 3; i++) m.tube(P[i], P[i + 1], 0.52 - i * 0.11, 0.41 - i * 0.11, 6, STEEL, { dark: 0.16, lit: 0.44, ...o, bias: 2.2 });
    }
  if (c.kind === 'gat' || c.kind === 'msl') for (const z of [-9, 9]) m.tube([-2, y + 0.35, z * 0.86], [2, y + 0.35, z * 0.86], 0.5, 0.5, 7, CANVAS, { ...o, bias: 1 });
  if (c.kind === 'loco') {
    /* a great split plough to throw the dunes aside, tusks over it, tall sand filters by the cab and two lamps */
    for (const s of [-1, 1]) {
      const r = (a: number, b: number, z0: number, z1: number): [number, number, number, number] => (s > 0 ? [a, b, z0, z1] : [-b, -a, z0, z1]);
      m.block(r(0.05, 5.6, 14.6, 15.6), 0.1, r(0.05, 4.4, 16.6, 17.2), 5.2, STEEL, { dark: 0.14, lit: 0.4, ...o, bias: 0.6 }, { front: dets(bolts, seams(0.33, 0.66)), left: bolts, right: bolts });
      m.block(r(0.05, 2.4, 15.6, 19.2), 0.1, r(0.05, 0.9, 16.8, 18), 4.2, COL, { ...o, bias: 0.8 }, { left: seams(0.5), right: seams(0.5) });
      const T: V3[] = [[s * 3, 5.4, 12.4], [s * 5.2, 5.2, 16], [s * 4.6, 7, 19.6], [s * 2.8, 9.6, 21]];
      for (let i = 0; i < 3; i++) m.tube(T[i], T[i + 1], 0.8 - i * 0.24, 0.56 - i * 0.24, 7, STEEL, { dark: 0.16, lit: 0.46, ...o, bias: 1.4 });
      m.tube([s * 2.9, 7.4, -7.6], [s * 2.9, 11.6, -7.6], 0.8, 0.8, 8, COL, { ...o, bias: 1.2 });
      m.tube([s * 2.9, 11.6, -7.6], [s * 2.9, 12.6, -7.6], 1.25, 0.9, 8, STEEL, { ...o, bias: 1.4 });
      if (c.wreck == null) m.glow([s * 2, 6.6, 10.6], 1.5, '#ffd98a', 0.6, 1);
    }
  }
  if (!S.calm && c.wreck == null)
    for (const s of seen)
      for (let i = 0; i < 4; i++) {
        const k = (t * 1.5 + i / 4 + c.z * 0.001) % 1;
        m.glow([s * (end + 0.6 + k * 3), 0.4 + k * 2.4, L - 2 - i * (L * 0.5) - k * 7], 1.4 + k * 2.6, '#d9a45c', 0.3 * (1 - k), 1.6);
      }
}

function gunPart(m: Solid, c: TrainCar, p: TrainPart, t: number) {
  const a = partYaw(c, p),
    hot = p.hit > 0,
    g = m.sub((q) => {
      const r = rotY(q, a);
      return [p.p[0] + r[0], p.p[1] + r[1], p.p[2] + r[2]];
    }, hot),
    mf = p.mf ?? 0;
  if (p.kind === 'gat') {
    /* (a second-row gun stands on a post, to fire over what's in front of it) */
    if (c.kind === 'msl' || c.kind === 'can') m.tube([p.p[0], p.p[1] - (c.kind === 'msl' ? 3 : 1.6), p.p[2]], [p.p[0], p.p[1] - 0.4, p.p[2]], 1.1, 1.3, 8, GUN, { bias: 0.9 });
    g.tube([0, -0.4, 0], [0, 0.4, 0], 2.2, 2.2, 10, GUN, { bias: 1 });
    g.block([-1.6, 1.6, -1.7, 1.8], 0.4, [-1.1, 1.1, -1, 1.4], 2.1, GUN, { lit: 0.45, bias: 1.6 }, { left: louvres(0.3, 0.8, 0.25, 0.7, 2), right: louvres(0.2, 0.7, 0.25, 0.7, 2), back: louvres(0.4, 0.6, 0.5, 0.8, 1) });
    for (const s of [-1, 1]) {
      g.tube([s * 0.7, 1, -1.4], [s * 0.7, 1, -4.3], 0.34, 0.3, 6, GUN, { lit: 0.5, bias: 2.4 });
      g.tube([s * 0.7, 1, -3.6], [s * 0.7, 1, -4], 0.46, 0.46, 6, GUN, { lit: 0.5, bias: 2.6 });
    }
    if (p.arm != null) cheeks(g, 1.9, 2.5, -2, 1.9, 1.15);
    if (mf) g.glow([0, 1, -4.8], 2.6, '#ffe14d', mf * 8, 3);
  } else if (p.kind === 'msl') {
    g.tube([0, -1, 0], [0, 0.2, 0], 1.6, 1.3, 8, GUN, { bias: 0.8 });
    g.box([-1.9, 1.9, -2.6, 2.4], 0.2, 2.7, GUN, { lit: 0.45, bias: 1.8 }, {
      back: (q) =>
        MUZ.msl.map((k) => {
          const u = (k[0] + 1.9) / 3.8,
            v = (k[1] - 0.2) / 2.5;
          return Array.from({ length: 9 }, (_, i) => q(u + Math.cos(i * 0.785) * 0.1, v + Math.sin(i * 0.785) * 0.15));
        }),
      left: louvres(0.15, 0.85, 0.2, 0.8, 3),
      right: louvres(0.15, 0.85, 0.2, 0.8, 3),
      top: seams(0.33, 0.66),
    });
    if (p.arm != null) cheeks(g, 2.1, 3.1, -2.8, 2.4, 1.5);
    if (mf) g.glow([0, 1.4, -3.4], 3, '#ff7a1a', mf * 8, 3);
  } else if (p.kind === 'can') {
    const rc = S.calm ? 0 : (p.rec ?? 0) * 1.6,
      chg = p.chg ? Math.max(0, Math.min(1, 1 - (p.chg - t))) * (p.chg > t - 0.1 ? 1 : 0) : 0;
    g.tube([0, -1, 0], [0, 0, 0], 3, 3, 10, GUN, { bias: 1 });
    g.block([-2.7, 2.7, -3.2, 3.6], 0, [-1.9, 1.9, -2.2, 2.8], 2.8, GUN, { lit: 0.45, bias: 1.8 }, { left: dets(seams(0.4, 0.7), louvres(0.1, 0.35, 0.2, 0.7, 3)), right: dets(seams(0.3, 0.6), louvres(0.65, 0.9, 0.2, 0.7, 3)), back: louvres(0.08, 0.28, 0.2, 0.7, 3) });
    g.tube([0, 1.4, -2.6], [0, 1.4, -9.4 + rc], 0.62, 0.5, 8, GUN, { lit: 0.5, bias: 3 });
    g.tube([0, 1.4, -9 + rc], [0, 1.4, -10.6 + rc], 0.8, 0.8, 8, GUN, { lit: 0.5, bias: 3.4 });
    if (p.arm != null) cheeks(g, 2.9, 3.3, -3.5, 3.5, 0.95);
    /* charging up, it glows brighter down the barrel until it fires */
    if (chg) g.glow([0, 1.4, -10.8], 1 + chg * 3, '#ff5a3d', chg, 4);
    if (mf) g.glow([0, 1.4, -11], 5, '#ffe14d', mf * 8, 4);
  } else if (p.kind === 'hut') {
    const dz = p.p[2] - 8.4,
      h = m.sub((q) => [q[0], q[1], q[2] + dz], hot);
    if (p.arm != null) {
      h.block([-3.2, 3.2, 5.7, 6.3], 2.7, [-2.6, 2.6, 6.2, 6.7], 6.1, STEEL, { dark: 0.16, lit: 0.42, lw: 1.3, bias: 1 }, { back: dets(bolts, seams(0.33, 0.66)) });
      for (const s of facing(c)) h.block(s > 0 ? [3, 3.5, 6.6, 10] : [-3.5, -3, 6.6, 10], 2.7, s > 0 ? [2.5, 3, 6.9, 9.7] : [-3, -2.5, 6.9, 9.7], 6.1, STEEL, { dark: 0.16, lit: 0.42, lw: 1.3, bias: 1.2 }, { left: bolts, right: bolts });
    }
    h.block([-2.9, 2.9, 6.6, 10], 2.7, [-2.3, 2.3, 6.9, 9.7], 6.5, GUN, { lit: 0.42, bias: 0.4 }, { back: dets(louvres(0.1, 0.42, 0.55, 0.8, 1), louvres(0.58, 0.9, 0.55, 0.8, 1), louvres(0.35, 0.65, 0.06, 0.42, 3)), left: louvres(0.2, 0.8, 0.3, 0.7, 4), right: louvres(0.2, 0.8, 0.3, 0.7, 4) });
  }
}

function drawCar(c: TrainCar) {
  const p = carPose(c),
    burnt = c.wreck != null,
    m = new Solid(p.at),
    t = G.train!.t,
    run = S.calm ? 0 : c.z * 0.9,
    o: Look = burnt ? { dark: 0.05, lit: 0.12 } : {},
    live = (q: TrainPart) => !q.gone;
  const L = halfOf(c);
  underframe(m, run, L);
  if (c.kind === 'gat' || c.kind === 'msl' || c.kind === 'can') {
    const y1 = { gat: 6.4, msl: 4.4, can: 4.6 }[c.kind];
    hull(m, y1, o);
    slabs(c, m, 2.1, y1 - 0.3, 3.4, 2.75, -9.8, 9.8, o);
    bulkhead(m, y1 + 0.4, o);
    /* an armoured ridge on the roof, between its two guns */
    if (c.kind !== 'can') m.block([-2, 2, -2.1, 2.1], y1, [-1.3, 1.3, -1.5, 1.5], y1 + 1, STEEL, { dark: 0.12, lit: 0.36, ...o, bias: 0.6 }, { back: louvres(0.15, 0.85, 0.25, 0.75, 2), left: bolts, right: bolts });
  }
  if (c.kind === 'can') {
    m.block([-2.5, 2.5, 6.4, 9.2], 4.6, [-2, 2, 6.8, 8.8], 6.4, COL, o, { left: louvres(0.15, 0.85, 0.2, 0.8, 3), right: louvres(0.15, 0.85, 0.2, 0.8, 3) });
  } else if (c.kind === 'haul') {
    slabs(c, m, 1.2, 2.5, 4.3, 4.2, 0.6 - L, L - 0.6, o, 6);
    bulkhead(m, 3.6, o, L, 4.4);
    m.box([-4.3, 4.3, 0.4 - L, L - 0.4], 2.1, 2.7, COL, o, { left: seams(0.25, 0.5, 0.75), right: seams(0.25, 0.5, 0.75), top: seams(0.2, 0.8) });
    warLoad(m, c);
  } else if (c.kind === 'flat') {
    /* the deck: long enough for its Screamers nose to tail, hazard bars down the sides */
    const bars: Det = (q) => Array.from({ length: Math.round(L * 1.2) }, (_, i) => [q((i * 0.83) / L, 0), q((i * 0.83) / L + 0.6 / L, 1)]);
    slabs(c, m, 1.2, 2.5, 4.3, 4.2, 0.6 - L, L - 0.6, o, Math.round(L / 2.6));
    bulkhead(m, 3.6, o, L, 4.4);
    m.box([-4.3, 4.3, 0.4 - L, L - 0.4], 2.1, 2.7, COL, o, { left: bars, right: bars, top: seams(0.2, 0.8) });
    for (const d of c.parts)
      if (d.kind === 'drone') {
        /* the cradle each one sits in, a padded saddle under its nose and its tail, and its berth marked out round it */
        const z = d.p[2];
        for (const e of [-2.2, 2.4]) {
          m.block([-2.1, 2.1, z + e - 0.6, z + e + 0.6], 2.7, [-1, 1, z + e - 0.45, z + e + 0.45], 3.95, STEEL, { dark: 0.14, lit: 0.4, ...o, bias: 0.4 }, { left: seams(0.5), right: seams(0.5) });
          for (const x of [-1, 1]) m.block(x > 0 ? [0.7, 1.7, z + e - 0.45, z + e + 0.45] : [-1.7, -0.7, z + e - 0.45, z + e + 0.45], 3.9, x > 0 ? [1.4, 1.8, z + e - 0.35, z + e + 0.35] : [-1.8, -1.4, z + e - 0.35, z + e + 0.35], 4.7, STEEL, { dark: 0.14, lit: 0.4, ...o, bias: 0.6 });
        }
        for (const x of [-1, 1]) m.lines([[[x * 3.2, 2.74, z - 4.9], [x * 3.9, 2.74, z - 4.9], [x * 3.9, 2.74, z + 6.2], [x * 3.2, 2.74, z + 6.2]]], burnt ? COL : '#ffe14d', 1, 0.8, 0.4);
      }
    if (burnt) m.block([-2.6, 2.6, L - 3.6, L - 0.6], 2.7, [-1.4, 2, L - 3, L - 1.4], 4.2, COL, o);
  } else if (c.kind === 'loco') {
    /* the engine: a long armoured hood under slab plating, a ram and wedge of a nose, a cab, and stacks glowing hot */
    slabs(c, m, 2.1, 5.2, 3.4, 3.15, -9.8, 8.6, o);
    slabs(c, m, 5.35, 7.7, 3.15, 2.95, -9.4, 6.2, o, 3);
    m.block([-4, 4, 12.6, 15], 0.5, [-3.2, 3.2, 10.6, 12.2], 4.6, STEEL, { dark: 0.12, lit: 0.36, ...o, bias: 0.3 }, { left: bolts, right: bolts });
    m.block([-2.8, 2.8, -4.6, 1.2], 8, [-2.4, 2.4, -4.2, 0.8], 8.5, STEEL, { dark: 0.12, lit: 0.36, ...o, bias: 0.2 }, { back: bolts, top: seams(0.33, 0.66) });
    m.block([-3.4, 3.4, -10, 9], 2.1, [-2.9, 2.9, -9.6, 6.5], 8, COL, o, { left: dets(side, louvres(0.32, 0.68, 0.35, 0.8, 6)), right: dets(side, louvres(0.32, 0.68, 0.35, 0.8, 6)), top: louvres(0.15, 0.85, 0.1, 0.5, 7) });
    m.block([-3.4, 3.4, 9, 13.5], 1, [-2.9, 2.9, 6.5, 8], 8, COL, o, { left: seams(0.5), right: seams(0.5) });
    m.block([-2.4, 2.4, -9, -5], 8, [-1.9, 1.9, -8.6, -5.4], 10, COL, o, { back: louvres(0.12, 0.88, 0.35, 0.8, 1), left: louvres(0.15, 0.85, 0.35, 0.8, 1), right: louvres(0.15, 0.85, 0.35, 0.8, 1) });
    for (const s of [-1, 1])
      for (const z of [-2.5, -0.2]) {
        m.tube([s * 1.6, 8, z], [s * 1.7, 10.2, z - 0.5], 0.5, 0.62, 8, COL, { ...o, bias: 0.6 });
        if (!burnt) m.glow([s * 1.7, 10.5, z - 0.6], 1.9, '#ff6a2a', 0.5 + (S.calm ? 0 : Math.sin(t * 11 + z + s) * 0.12), 1);
      }
    const e = c.parts.find((q) => q.kind === 'eng')!;
    if (live(e)) {
      /* the reactor: shuttered until every car is wrecked, then blazing */
      const bare = engineBare(),
        r = m.sub((q) => q, e.hit > 0);
      r.tube([0, 5.4, -9.6], [0, 5.4, -10.5], 2.5, 2.2, 10, bare ? CORE : COL, { dark: bare ? 0.35 : 0.1, lit: 0.4, bias: 1 });
      for (let k = 0; k < 4; k++) {
        const a = k * 0.785 + (S.calm ? 0 : t * (bare ? 3 : 0.6));
        r.lines([[[Math.cos(a) * 2.1, 5.4 + Math.sin(a) * 2.1, -10.6], [-Math.cos(a) * 2.1, 5.4 - Math.sin(a) * 2.1, -10.6]]], bare ? '#ffd0dc' : COL, 1.2, 0.9, 1.6);
      }
      if (e.arm != null)
        /* (shutter plates over it, in four leaves, until they're shot off) */
        for (const x of [-1, 1])
          for (const y of [-1, 1]) {
            const X0 = x > 0 ? 0.12 : -2.5,
              Y0 = 5.4 + (y > 0 ? 0.12 : -2.4);
            r.box([X0, X0 + 2.38, -11.4, -10.9], Y0, Y0 + 2.28, STEEL, { dark: 0.16, lit: 0.42, lw: 1.3, bias: 2 }, { back: bolts });
          }
      if (bare) r.glow([0, 5.4, -11], 5 + (S.calm ? 0 : Math.sin(t * 8) * 0.6), CORE, 0.8, 2);
    }
  }
  if (sandy) desertKit(m, c, L, t, o);
  for (const q of c.parts) if (live(q) && q.kind !== 'drone' && q.kind !== 'eng') gunPart(m, c, q, t);
  /* (sector 8's rolls on without its guns: a charred mounting, burning, where each one was) */
  if (!burnt && G.train!.haul)
    for (const q of c.parts)
      if (q.gone && q.kind !== 'eng') {
        m.tube([q.p[0], q.p[1] - 0.6, q.p[2]], [q.p[0], q.p[1] + 0.3, q.p[2]], 1.9, 1.5, 9, STEEL, { dark: 0.05, lit: 0.14, bias: 1.2 });
        for (let i = 0; i < 3; i++) {
          const k = S.calm ? 0.4 : (t * 0.9 + i / 3 + q.p[2] * 0.1) % 1;
          m.glow([q.p[0], q.p[1] + 0.6 + k * 4, q.p[2] + k * 1.5], 1.4 + k * 1.3, k < 0.45 ? '#ff8a2a' : '#7a6a60', 0.6 * (1 - k), 1);
        }
      }
  if (burnt) {
    /* gutted and burning */
    for (let i = 0; i < 6; i++) {
      const k = S.calm ? 0.4 : (t * 0.9 + i / 6) % 1,
        z = (i / 5 - 0.5) * 1.55 * L;
      m.glow([Math.sin(i * 2.1) * 1.6, 3.4 + k * 5, z], 2 + k * 1.6, k < 0.45 ? '#ff8a2a' : '#7a6a60', 0.65 * (1 - k), 1);
    }
  }
  m.paint();
  for (const q of c.parts) {
    if (q.kind === 'drone' && live(q)) {
      /* (square to the deck: turned, tilted and tipped with its car, looking back down the train) */
      const w = p.at(q.p);
      drawDrone(w[0], w[1], w[2], c.roll ?? 0, t, q.hit > 0, SCREAMER, p.h + Math.PI, -Math.atan(dY(c.z)), 1);
    }
    place(q, p.at);
  }
}
/** how tall each part's middle is above its foot, and its size on screen in world units */
const MID: Record<TrainPart['kind'], [number, number]> = { gat: [1, 2.4], msl: [1.4, 2.6], can: [1.4, 3.6], hut: [0, 2.8], drone: [0, 4.1], eng: [0, 3] };
/** where the reticle finds it, with brackets, so you can tell it's a target (its strength is on its meter: render/meters.ts) */
function place(q: TrainPart, at: (p: V3) => V3) {
  q.sx = null;
  if (q.gone || (q.kind === 'eng' && !engineBare())) return;
  const [h, r] = MID[q.kind],
    v = cs(...at([q.p[0], q.p[1] + h, q.p[2]]));
  if (v[2] < NEAR * 4 || v[2] > 200) return;
  const x = W / 2 + (v[0] / v[2]) * F,
    y = H / 2 - (v[1] / v[2]) * F;
  /* (slid off the side of the screen as you go past it: not a target) */
  if (!rec.on && (x < -10 || x > W + 10)) return;
  [q.sx, q.sy] = toScr(x, y);
  q.sr = Math.max(9, (r * F) / v[2]);
  q.cz = v[2];
  if (rec.on || q.kind === 'drone' || v[2] > 130) return;
  const s = q.sr * 1.1,
    l = s * 0.4;
  ctx.strokeStyle = q.hit > 0 ? HIT : q.arm != null ? STEEL : q.kind === 'eng' ? ECOL.pu : GUN;
  ctx.globalAlpha = 0.8 * nearAim(q.sx, q.sy, q.sr);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      ctx.moveTo(x + i * s, y + j * (s - l));
      ctx.lineTo(x + i * s, y + j * s);
      ctx.lineTo(x + i * (s - l), y + j * s);
    }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

export function drawTrain(desert = !!G.L.worms) {
  if (!G.train) return;
  sandy = desert;
  [COL, GUN, STEEL] = desert ? DESERT : PLAIN;
  for (const c of [...G.train.cars].sort((a, b) => b.z - a.z)) {
    const d = c.z - G.z;
    if (d < -14 || d > FAR + 20) for (const q of c.parts) q.sx = null;
    else drawCar(c);
  }
}
