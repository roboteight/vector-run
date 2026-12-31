/* The flights between worlds (level/passage.ts): space junk, the asteroid belt with the wrecks of enemy craft caught in it, the carrier running
   ahead, the world you're coming to, and the others far beyond it */
import { F, FAR, H, W } from '../config';
import { makeCarrier } from '../game/carrierShape';
import { passWay, ROCK_R, SHOOT_AT } from '../game/passage';
import type { Adrift, Passage } from '../level/passage';
import { X, Y } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import type { CaveIce, V3 } from '../types';
import { C, cs, toScr } from './camera';
import { drawCarrier } from './carrier';
import { drawDart, drawRaider } from './raider';
import { louvres, seams, Solid } from './solid';

const n1 = (a: number, b: number) => {
    const s = Math.sin(a * 91.7 + b * 47.3) * 43758.5;
    return s - Math.floor(s);
  },
  clock = () => (S.calm ? 0 : performance.now() / 1000);
/** what a wreck looks like: burnt out, no lights */
const DEAD = '#8d7a86';

/** a rough ball of rock with r its size, col its colours; bump says how far each point stands out */
export function ball(m: Solid, c: V3, r: number, rows: number, cols: number, seed: number, rough: number, col: (i: number, j: number) => string, o: { dark: number; lit: number }) {
  const P = (i: number, j: number): V3 => {
    const e = -Math.PI / 2 + (i / rows) * Math.PI,
      a = ((j % cols) / cols) * 6.2832 + (i % 2 ? 0 : 0.22),
      q = r * (1 - rough * 0.5 + rough * n1(seed + i * 3.1, i === 0 || i === rows ? 0 : j % cols));
    return [c[0] + Math.cos(a) * Math.cos(e) * q, c[1] + Math.sin(e) * q, c[2] + Math.sin(a) * Math.cos(e) * q];
  };
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const a = P(i, j),
        b = P(i, j + 1),
        d = P(i + 1, j + 1),
        e = P(i + 1, j);
      m.face(i === 0 ? [a, d, e] : i === rows - 1 ? [a, b, d] : [a, b, d, e], c, col(i, j), o);
    }
  return P;
}
const EARTHY = ['#b98a63', '#a07a68', '#c79a72'],
  ICY = ['#9a8fc8', '#847bb4', '#ada3da'];
const tones = () => (G.L.pas?.to === 'hive' ? ICY : EARTHY);
const spun = (at: V3, a: number, b: number) => {
  const [c, s, d, e] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
  return (p: V3): V3 => {
    const x = p[0] * c + p[2] * s,
      z = -p[0] * s + p[2] * c;
    return [at[0] + x, at[1] + p[1] * d - z * e, at[2] + p[1] * e + z * d];
  };
};

export function asteroid(at: V3, r: number, seed: number, turn: number, far: boolean, hit = false) {
  const m = new Solid(spun(at, seed + turn, seed * 0.7 + turn * 0.4), hit),
    T = tones(),
    big = r > 18;
  ball(m, [0, 0, 0], r, far ? 4 : big ? 7 : 5, far ? 6 : big ? 11 : 8, seed, big ? 0.34 : 0.42, (i, j) => T[(i * 2 + j) % 3], { dark: 0.1, lit: 0.42 });
  /* craters */
  if (!far) for (let k = 0; k < (big ? 5 : 2); k++) {
    const a = n1(seed, k) * 6.283,
      e = (n1(seed, k + 9) - 0.5) * 1.6,
      d: V3 = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)],
      u: V3 = [-Math.sin(a), 0, Math.cos(a)],
      v: V3 = [-Math.cos(a) * Math.sin(e), Math.cos(e), -Math.sin(a) * Math.sin(e)],
      q = r * (0.13 + n1(seed, k + 20) * 0.14);
    if (m.sees([d[0] * r, d[1] * r, d[2] * r], d))
      m.lines([Array.from({ length: 9 }, (_, i): V3 => [0, 1, 2].map((x) => d[x] * r * 1.02 + (u[x] * Math.cos(i * 0.785) + v[x] * Math.sin(i * 0.785)) * q) as V3)], T[2], 1.1, 0.7, r * 0.1);
  }
  m.paint();
}

/* ---------- junk ---------- */
function junk(q: Adrift, at: V3, turn: number) {
  const m = new Solid(spun(at, q.a + turn, q.a * 2 + turn * 0.6)),
    r = q.r,
    A = { dark: 0.14, lit: 0.42 };
  if (q.k === 'panel') {
    /* a satellite: a boxy body in gold foil, one good solar wing and one snapped short */
    m.box([-1.1 * r, 1.1 * r, -1.4 * r, 1.4 * r], -1 * r, 1 * r, '#e0b45a', A, { front: louvres(0.15, 0.85, 0.2, 0.8, 3), left: seams(0.5) });
    for (const [a, b] of [[1.6, 6.6], [-1.6, -3.7]]) {
      m.face([[a * r, 0, -1.1 * r], [b * r, 0.2 * r, -1.1 * r], [b * r, 0.2 * r, 1.1 * r], [a * r, 0, 1.1 * r]], [0, -9, 0], '#6f8fe8', { ...A, two: true, det: seams(0.2, 0.4, 0.6, 0.8) });
      m.lines([[[Math.sign(a) * r, 0, 0], [a * r, 0, 0]]], '#c9d0e8', 2);
    }
    m.tube([0, r, 0], [0, 1.9 * r, 0.5 * r], 0.15 * r, 1 * r, 8, '#c9d0e8', { ...A, two: true });
  } else if (q.k === 'truss') {
    /* a length of girder, its end torn open */
    const L = 5 * r,
      w = 0.8 * r;
    for (const [x, y] of [[-w, -w], [w, -w], [w, w], [-w, w]]) m.lines([[[x, y, -L], [x, y, L - (x > 0 ? 1.6 * r : 0)]]], '#c9d0e8', 1.8);
    for (let k = 0; k < 6; k++) {
      const z = -L + (k * L) / 3,
        e = z + L / 3;
      m.lines([[[-w, -w, z], [w, -w, z], [w, w, z], [-w, w, z], [-w, -w, z]], [[-w, -w, z], [w, -w, e], [w, w, z], [-w, w, e]]], '#9aa3c4', 1.1, 0.8);
    }
  } else if (q.k === 'tank') {
    m.tube([0, 0, -2.4 * r], [0, 0, 2.2 * r], 1.2 * r, 1.2 * r, 9, '#d8dcec', { ...A, det: seams(0.3, 0.7) });
    m.tube([0, 0, 2.2 * r], [0, 0, 3 * r], 1.2 * r, 0.3 * r, 9, '#e0884a', A);
    m.tube([0, 0, -2.4 * r], [0, 0, -3.1 * r], 0.5 * r, 1 * r, 9, '#9aa3c4', { ...A, two: true });
  } else {
    /* a curl of hull plating with its ribs showing */
    const P = (i: number, z: number): V3 => [Math.sin(i * 0.42 - 0.9) * 3.4 * r, Math.cos(i * 0.42 - 0.9) * 3.4 * r - 2.6 * r, z * r];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) if (i + j < 4) m.face([P(i, j * 2 - 2), P(i + 1, j * 2 - 2), P(i + 1, j * 2), P(i, j * 2)], [0, -9 * r, 0], (i + j) % 2 ? '#b4bcd6' : '#8e97b8', { ...A, two: true, det: louvres(0.15, 0.85, 0.15, 0.85, 2) });
    m.lines([-2, 0].map((z) => [0, 1, 2, 3, 4, 4.7].map((i) => P(i, z))), '#c9d0e8', 1.6);
  }
  m.paint();
}

/** a craft caught on a rock: dark, broken, with a wing torn off and drifting beside it */
function hulk(q: Adrift, at: V3) {
  const h = q.hulk!,
    s = Math.sign(q.x),
    /* (on the side of the rock that faces your way, dug a little into it) */
    p: V3 = [at[0] - s * q.r * 0.92, at[1] + q.r * 0.2, at[2] - q.r * 0.42];
  if (h.k === 'carrier') {
    const was = G.cv,
      y = h.yaw;
    G.cv = { ...makeCarrier([at[0] - s * q.r * 1.02, at[1] + q.r * 0.66, at[2] - q.r * 0.25], y, 1), ph: 'down', em: 1, guns: [], puffs: [], tilt: h.pitch, list: h.roll };
    drawCarrier();
    G.cv = was;
    return;
  }
  if (h.k === 'dart') return drawDart(p, h.yaw, h.pitch, h.roll, 0, false, DEAD, true);
  drawRaider(p, h.roll, 0, 0, false, h.yaw, h.pitch, DEAD, -1);
  drawRaider([p[0] - s * 5, p[1] + 3.5, p[2] - 4], h.roll + 1.1, 0, 0, false, h.yaw + 0.7, h.pitch - 0.6, DEAD, 1);
}

/** shot apart, or flown into: chunks flying outward, and gone */
function chunks(q: CaveIce, at: V3, size = 1, cols?: string[]) {
  const t = q.crum!.t,
    T = cols ?? tones();
  if (t > 1.5) return;
  const m = new Solid((p) => [at[0] + p[0], at[1] + p[1], at[2] + p[2]], false, Math.min(1, (1.5 - t) * 2));
  m.size = size;
  for (let i = 0; i < 12; i++) {
    const a = n1(q.a, i) * 6.283,
      e = (n1(q.a, i + 30) - 0.5) * 2.6,
      d = size * (0.5 + n1(q.a, i + 20) * 0.6) + t * (7 + n1(q.a, i + 60) * 11) * Math.sqrt(size),
      r = (0.5 + n1(q.a, i + 90) * 0.9) * size,
      c: V3 = [Math.cos(a) * Math.cos(e) * d, Math.sin(e) * d, Math.sin(a) * Math.cos(e) * d],
      w = a + (S.calm ? 0 : t * 5),
      x: V3 = [Math.cos(w) * r, Math.sin(w) * r, Math.sin(w * 0.7) * r];
    m.tube([c[0] - x[0], c[1] - x[1], c[2] - x[2]], [c[0] + x[0], c[1] + x[1], c[2] + x[2]], r * 0.8, r * 0.5, 5, T[i % 3], { dark: 0.14, lit: 0.48 });
  }
  m.paint();
}
function inWay(q: CaveIce, way: boolean) {
  const at: V3 = [X(q.z) + q.x, Y(q.z), q.z],
    b = q.bit;
  if (q.crum) return chunks(q, at);
  if (b && !b.gone) {
    const c = cs(...at);
    if (c[2] < 4) b.sx = null;
    else {
      [b.sx, b.sy] = toScr(W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F);
      b.sr = Math.max(9, (ROCK_R * q.s * F) / c[2]);
      b.cz = c[2];
    }
  }
  asteroid(at, ROCK_R * q.s, q.a, clock() * 0.5, false, (b?.hit ?? 0) > 0);
  if (!way) return;
  const s = q.x > 0 ? -1 : 1,
    m = new Solid((p) => [at[0] + p[0], at[1] + 1 + p[1], at[2] - 5]);
  m.lines([0, 1, 2].map((i): V3[] => {
    const x = s * (4 + i * 1.9);
    return [[x, 1.3, 0], [x + s * 1.3, 0, 0], [x, -1.3, 0]];
  }), '#ffd23d', 2.6, 1, 0.3);
  m.paint();
}

/* ---------- where you're going ---------- */
/** how far past the end of the flight it is, and how big */
const THERE = { dunes: 580, moon: 620, hive: 580, home: 640 },
  SIZE = { dunes: 250, moon: 300, hive: 285, home: 330 };
export function iceMoon(at: V3, S1 = 1) {
  const R = SIZE.moon;
  /* the ringed planet, far beyond it and off to one side */
  const B = new Solid((p) => [at[0] + (1500 + p[0]) * S1, at[1] + (560 + p[1]) * S1, at[2] + (2300 + p[2]) * S1]);
  B.size = 60;
  const ring = (far: boolean) => {
    for (const [k, c] of [[1.5, '#8d86e8'], [1.72, '#5e58b8'], [1.98, '#a49cf5']] as const)
      B.lines(Array.from({ length: 24 }, (_, i) => i).filter((i) => i < 12 !== far).map((i): V3[] => [0, 1].map((d): V3 => {
        const a = ((i + d) / 24) * 6.2832 + Math.PI,
          x = Math.cos(a) * 700 * k,
          z = Math.sin(a) * 700 * k;
        return [x, z * 0.2 + x * 0.33, z];
      })), c, 2.4, 0.8, far ? -900 : 900);
  };
  ring(true);
  ball(B, [0, 0, 0], 700, 10, 18, 1, 0, (i) => ['#4a478f', '#6d68c8', '#3a3778', '#8a83e0', '#524ea0'][i % 5], { dark: 0.14, lit: 0.5 });
  ring(false);
  B.paint();
  const turn = spun([0, 0, 0], 0.4, 0),
    m = new Solid((p) => { const q = turn(p); return [at[0] + q[0] * S1, at[1] + q[1] * S1, at[2] + q[2] * S1]; });
  m.size = 26;
  ball(m, [0, 0, 0], R, 11, 20, 4, 0.03, (i, j) => (i < 2 || i > 8 ? '#e2dfff' : (i * 3 + j) % 4 ? '#a9a4ff' : '#c9c6ff'), { dark: 0.16, lit: 0.56 });
  /* great cracks across its ice, and craters */
  for (let k = 0; k < 7; k++) {
    const pl: V3[] = [];
    for (let i = 0; i < 9; i++) {
      const a = -1.57 + (n1(3, k) - 0.5) * 2 + (i / 8 - 0.5) * (0.7 + n1(5, k) * 0.7),
        e = (n1(7, k) - 0.5) * 1.8 + (n1(k + 2, i) - 0.5) * 0.12 + (i / 8 - 0.5) * (n1(9, k) - 0.5);
      pl.push([Math.cos(a) * Math.cos(e) * R * 1.015, Math.sin(e) * R * 1.015, Math.sin(a) * Math.cos(e) * R * 1.015]);
    }
    m.lines([pl], k % 2 ? '#8d92ff' : '#ff62c8', 1.6, 0.8, 30);
  }
  m.paint();
}
/** an asteroid big enough to hold a desert: broken rock at its ends, sand drifted into long dunes round its middle, and giant ribs sticking out */
export function dustRock(at: V3) {
  const R = SIZE.dunes,
    m = new Solid((p) => [at[0] + p[0] * 1.45, at[1] + p[1] * 0.88 + p[0] * 0.16, at[2] + p[2]]);
  m.size = 24;
  const SAND = ['#e8b45e', '#d49a48', '#f0c67a'],
    P = ball(m, [0, 0, 0], R, 10, 18, 21, 0.17, (i, j) => (i > 2 && i < 8 && (i + j) % 6 ? SAND[(i * 2 + j) % 3] : EARTHY[(i + j) % 3]), { dark: 0.12, lit: 0.46 }),
    out = (q: V3, k: number): V3 => [q[0] * k, q[1] * k, q[2] * k];
  /* dune crests, one behind another */
  for (let k = 0; k < 13; k++) {
    const e = -0.75 + k * 0.125,
      a0 = 3.5 + n1(2, k) * 0.7,
      w = 1.3 + n1(3, k) * 0.9;
    m.lines([Array.from({ length: 12 }, (_, i): V3 => {
      const a = a0 + (i / 11) * w,
        h = e + Math.sin(i * 1.1 + k * 2) * 0.03;
      return [Math.cos(a) * Math.cos(h) * R * 0.99, Math.sin(h) * R * 0.99, Math.sin(a) * Math.cos(h) * R * 0.99];
    })], k % 3 ? '#ffe0a8' : '#8a5a2a', 1.5, 0.75, 34);
  }
  /* bones of something enormous, and the holes of whatever still lives here */
  for (let k = 0; k < 7; k++) {
    const q = P(6, 10 + Math.floor(k / 2)),
      s = k % 2 ? 1 : -1,
      b: V3 = [q[0] + (k - 3) * 9, q[1] + 6, q[2] - 8];
    m.lines([[b, [b[0] + s * 16, b[1] + 26, b[2] - 12], [b[0] + s * 10, b[1] + 48, b[2] - 10], [b[0] - s * 4, b[1] + 58, b[2] - 4]]], '#efe6cc', 3, 0.95, 40);
  }
  for (let k = 0; k < 3; k++) {
    const q = out(P(4 + (k % 2), 11 + k * 2), 1.02),
      r = 13 + k * 4;
    m.lines([Array.from({ length: 11 }, (_, i): V3 => [q[0] + Math.cos(i * 0.628) * r, q[1] + Math.sin(i * 0.628) * r * 0.8, q[2]]), Array.from({ length: 11 }, (_, i): V3 => [q[0] + Math.cos(i * 0.628) * r * 0.6, q[1] + Math.sin(i * 0.628) * r * 0.45, q[2]])], '#6b3f1c', 2.4, 0.95, 40);
  }
  m.paint();
}
/** the hive's planet, half of it grown over with ribs, bone towers and glowing hives */
export function hiveRock(at: V3, S1 = 1) {
  const R = SIZE.hive,
    m = new Solid((p) => [at[0] + p[0] * S1, at[1] + p[1] * S1, at[2] + p[2] * S1]);
  m.size = 22;
  const P = ball(m, [0, 0, 0], R, 9, 16, 12, 0.1, (i, j) => ((i * 5 + j * 3) % 7 < 2 ? '#a58fc4' : (i + j) % 3 ? '#7d6a86' : '#94806f'), { dark: 0.09, lit: 0.4 });
  const BONE = '#d9cfae',
    out = (q: V3, k: number): V3 => [q[0] * k, q[1] * k, q[2] * k],
    t = clock();
  for (let k = 0; k < 34; k++) {
    /* (all over the face you're coming in to, thicker toward the top) */
    const i = 3 + Math.floor(n1(1, k) * 5),
      j = 9 + Math.floor(n1(2, k) * 6),
      q = P(i, j),
      hot = k % 4 === 0;
    if (!m.sees(q, q)) continue;
    if (hot) {
      m.tube(out(q, 0.97), out(q, 1.05), 17, 11, 7, '#a58fc4', { dark: 0.14, lit: 0.44, bias: 8 });
      m.glow(out(q, 1.07), 1.5, '#ffb13d', 0.6 + 0.2 * Math.sin(t * 1.4 + k), 26);
    } else {
      const h = 1.14 + n1(4, k) * 0.24,
        tip = out(q, h);
      tip[1] += 24 * n1(6, k);
      m.tube(out(q, 0.96), tip, 9 + n1(8, k) * 6, 0.6, 5, BONE, { dark: 0.12, lit: 0.46, bias: 10 });
    }
  }
  /* ribs arching over its back, and veins of light between the hives */
  for (let k = 0; k < 8; k++) {
    const x = (k - 3.5) * 56,
      h = Math.sqrt(Math.max(0.1, 1 - (x / (R * 1.05)) ** 2));
    m.lines([Array.from({ length: 11 }, (_, i): V3 => { const a = 1.9 + (i / 10) * 2.1; return [x + 10 * Math.sin(i), Math.sin(a - 0.9) * R * h * 1.17, -Math.abs(Math.cos(a - 0.9)) * R * h * 1.12 - 20]; })], BONE, 4, 0.95, 30);
  }
  for (let k = 0; k < 9; k++) m.lines([Array.from({ length: 6 }, (_, i) => out(P(3 + ((k + i) % 5), 9 + ((k * 2 + Math.floor(i / 2)) % 6)), 1.02))], '#ffb13d', 1.4, 0.5, 14);
  m.paint();
}

/** our own world: seas, broken green land, white at its ends, and cloud */
export function earth(at: V3) {
  const m = new Solid((p) => [at[0] + p[0], at[1] + p[1], at[2] + p[2]]),
    R = SIZE.home;
  m.size = 26;
  ball(m, [0, 0, 0], R, 12, 22, 7, 0, (i, j) => (i < 1 || i > 10 ? '#dfeaff' : n1(Math.floor(i / 2) + 3, Math.floor(j / 3)) > 0.56 && n1(i, j) > 0.2 ? '#4fae7c' : (i + j) % 2 ? '#3f74e0' : '#3566cc'), { dark: 0.16, lit: 0.5 });
  for (let k = 0; k < 9; k++) {
    const e = (n1(k, 5) - 0.5) * 1.9,
      a = 3.6 + n1(k, 6) * 2.2;
    m.lines([Array.from({ length: 8 }, (_, i): V3 => {
      const b = a + i * 0.09,
        h = e + 0.05 * Math.sin(i * 1.3 + k);
      return [Math.cos(b) * Math.cos(h) * R * 1.015, Math.sin(h) * R * 1.015, Math.sin(b) * Math.cos(h) * R * 1.015];
    })], '#e8f1ff', 2.6, 0.7, 40);
  }
  m.paint();
}
export const WORLDS = { dunes: dustRock, moon: iceMoon, hive: hiveRock, home: earth };
/** the worlds you aren't going to yet, far off either side of the one you are (from Chris): always the same way off, however far you fly */
export function farWorlds(to: Passage['to'], from: V3) {
  if (to === 'dunes' || to === 'home') iceMoon([from[0] + 520, from[1] + 130, from[2] + 1500], 0.34);
  if (to === 'dunes' || to === 'moon') hiveRock([from[0] - 560, from[1] + 190, from[2] + 1560], 0.36);
}

export function passScenery(): [number, () => void][] {
  const P = G.L.pas as Passage | undefined;
  if (!P || G.af) return [];
  const out: [number, () => void][] = [],
    zt = G.L.len + THERE[P.to],
    ze = G.L.len;
  const at: V3 = [X(ze) + (P.to === 'moon' ? -40 : 30), Y(ze) + 20, zt];
  out.push([zt - C.z, () => WORLDS[P.to](at)], [Math.max(2600, zt - C.z + 1), () => farWorlds(P.to, [C.x, C.y, C.z])]);
  const cv = P.cv;
  if (cv && cv.p[2] < zt - 120)
    out.push([cv.p[2] - C.z, () => {
      const was = G.cv;
      G.cv = cv;
      drawCarrier();
      G.cv = was;
    }]);
  for (const q of P.drift) {
    const d = q.z - C.z;
    if (d < 2 || d - q.r > FAR * (q.k === 'rock' && q.r > 14 ? 2.1 : 1.15)) continue;
    const at: V3 = [X(q.z) + q.x, Y(q.z) + q.y, q.z],
      t = clock();
    const b = q.ice?.bit;
    if (b?.gone) {
      /* (whatever was caught on it goes to pieces with it) */
      const e = q.ice!;
      if (e.crum && e.crum.t < 1.5) out.push([d, () => chunks(e, at, q.k === 'rock' ? q.r / 3.3 : q.r * 0.5, q.k === 'rock' ? undefined : ['#c9d0e8', '#9aa3c4', '#e0b45a'])]);
      continue;
    }
    if (b) {
      const c = cs(...at);
      if (c[2] < 4 || c[2] > SHOOT_AT) b.sx = null;
      else {
        [b.sx, b.sy] = toScr(W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F);
        b.cz = c[2];
        b.sr = Math.max(7, (q.r * (q.k === 'rock' ? 0.85 : 1.8) * F) / c[2]);
      }
    }
    out.push([d, () => (q.k === 'rock' ? asteroid(at, q.r, q.a, q.hulk ? 0 : (t * 0.6) / Math.sqrt(q.r), d > 190, (b?.hit ?? 0) > 0) : junk(q, at, t * 0.35))]);
    if (q.hulk) out.push([d - q.r * (q.hulk.k === 'carrier' ? 0.8 : 1), () => hulk(q, at)]);
  }
  const way = passWay();
  for (const q of P.rocks) {
    const d = q.z - C.z;
    if (d > 1 && d < FAR && (!q.bit?.gone || q.crum)) out.push([d, () => inWay(q, q === way)]);
  }
  return out;
}
