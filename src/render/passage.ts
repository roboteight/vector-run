/* The flights between worlds (level/passage.ts): space junk, the asteroid belt with the wrecks of enemy craft caught in it, the carrier running
   ahead, the world you're coming to, and the others far beyond it */
import { RING_SEE } from '../level/gate';
import { F, FAR, H, W } from '../config';
import { makeCarrier } from '../game/carrierShape';
import { SIDE } from '../level/passage';
import { beside, passWay, ROCK_R, SHOOT_AT } from '../game/passage';
import type { Adrift, Passage } from '../level/passage';
import { X, Y } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import type { CaveIce, V3 } from '../types';
import { C, cs, toScr } from './camera';
import { drawCarrier } from './carrier';
import { ringHull } from './gate';
import { globe, rings } from './globe';
import { drawDart, drawRaider } from './raider';
import { louvres, seams, Solid } from './solid';
import { trenchScenery } from './trench';

const n1 = (a: number, b: number) => {
    const s = Math.sin(a * 91.7 + b * 47.3) * 43758.5;
    return s - Math.floor(s);
  },
  clock = () => (S.calm ? 0 : performance.now() / 1000);
/** what a wreck looks like: burnt out, no lights */
const DEAD = '#8d7a86';

const ICY = ['#9a8fc8', '#847bb4', '#ada3da'];
/** the rock itself: cold slate, paler and more violet by the hive (never brown: Chris) */
const SLATE = ['#6f8cc4', '#566da6', '#8fa8dc'],
  tones = () => (G.L.pas?.to === 'hive' ? ICY : SLATE);
const spun = (at: V3, a: number, b: number) => {
  const [c, s, d, e] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
  return (p: V3): V3 => {
    const x = p[0] * c + p[2] * s,
      z = -p[0] * s + p[2] * c;
    return [at[0] + x, at[1] + p[1] * d - z * e, at[2] + p[1] * e + z * d];
  };
};

/** a rock's faces, life size 1: what's left of a block when flat slices are taken off it at every angle, so it's all hard edges and flats */
interface Cut {
  n: V3;
  mid: V3;
  poly: V3[];
  /** how far across it is */
  r: number;
}
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cuts = new Map<string, Cut[]>();
function hewn(seed: number, N: number): Cut[] {
  const key = `${seed.toFixed(3)}/${N}`,
    had = cuts.get(key);
  if (had) return had;
  /* (longer one way than the others, and no two alike) */
  const L: V3 = [1.12 + n1(seed, 71) * 0.2, 0.66 + n1(seed, 72) * 0.2, 0.84 + n1(seed, 73) * 0.2],
    planes = Array.from({ length: N }, (_, i) => {
      const y = 1 - (2 * (i + 0.5)) / N + (n1(seed, i + 3) - 0.5) * 0.3,
        q = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y))),
        a = i * 2.39996 + (n1(seed, i + 40) - 0.5) * 0.9,
        d: V3 = [Math.cos(a) * q, Math.max(-1, Math.min(1, y)), Math.sin(a) * q],
        at = 0.72 + n1(seed, i + 80) * 0.24,
        p = d.map((v, k) => v * at * L[k]) as V3,
        m = d.map((v, k) => v / L[k]) as V3,
        l = Math.hypot(...m),
        n = m.map((v) => v / l) as V3;
      return { n, d: dot(n, p) };
    }),
    out: Cut[] = [];
  for (const P of planes) {
    const u0: V3 = Math.abs(P.n[1]) < 0.9 ? [P.n[2], 0, -P.n[0]] : [0, -P.n[2], P.n[1]],
      ul = Math.hypot(...u0),
      u = u0.map((v) => v / ul) as V3,
      w: V3 = [P.n[1] * u[2] - P.n[2] * u[1], P.n[2] * u[0] - P.n[0] * u[2], P.n[0] * u[1] - P.n[1] * u[0]];
    let poly = [[-3, -3], [3, -3], [3, 3], [-3, 3]].map(([a, b]) => [0, 1, 2].map((k) => P.n[k] * P.d + u[k] * a + w[k] * b) as V3);
    for (const Q of planes) {
      if (Q === P || !poly.length) continue;
      const next: V3[] = [];
      poly.forEach((a, i) => {
        const b = poly[(i + 1) % poly.length],
          da = dot(Q.n, a) - Q.d,
          db = dot(Q.n, b) - Q.d;
        if (da <= 0) next.push(a);
        if (da <= 0 !== db <= 0) next.push(a.map((v, k) => v + ((b[k] - v) * da) / (da - db)) as V3);
      });
      poly = next;
    }
    if (poly.length < 3) continue;
    const mid = [0, 1, 2].map((k) => poly.reduce((t, v) => t + v[k], 0) / poly.length) as V3,
      r = Math.min(...poly.map((v) => Math.hypot(v[0] - mid[0], v[1] - mid[1], v[2] - mid[2])));
    if (r > 0.03) out.push({ n: P.n, mid, poly, r });
  }
  if (cuts.size > 400) cuts.clear();
  cuts.set(key, out);
  return out;
}
/** the crystals growing out of some of them, and their light */
const GEM = ['#b68cff', '#d9c4ff'];

export function asteroid(at: V3, r: number, seed: number, turn: number, far: boolean, hit = false, gold = false) {
  const m = new Solid(spun(at, seed + turn, seed * 0.7 + turn * 0.4), hit),
    T = tones(),
    big = r > 18,
    A = { dark: 0.12, lit: 0.6 },
    /* (a big one is two grown together) */
    lobes: [V3, number, number][] = [[[0, 0, 0], 1, far ? 12 : big ? 26 : 17]];
  if (!far && r > 5) lobes.push([[0.62 * (n1(seed, 5) > 0.5 ? 1 : -1), 0.22, (n1(seed, 6) - 0.5) * 0.7], 0.56, big ? 16 : 12]);
  lobes.forEach(([c, k, N], l) => {
    const R = r * k,
      put = (p: V3): V3 => [c[0] * r + p[0] * R, c[1] * r + p[1] * R, c[2] * r + p[2] * R],
      C0 = put([0, 0, 0]),
      F0 = hewn(seed + l * 3.7, N);
    F0.forEach((f, i) => {
      m.face(f.poly.map(put), C0, gold && n1(seed, i + l * 50 + 9) < 0.3 ? '#ffb52e' : T[Math.floor(n1(seed, i + l * 50) * 3)], A);
      if (far || f.r < 0.2 || !m.sees(put(f.mid), f.n)) return;
      const kind = n1(seed, i + 130),
        lift = (p: V3): V3 => put([p[0] + f.n[0] * 0.02, p[1] + f.n[1] * 0.02, p[2] + f.n[2] * 0.02]),
        on = (q: number, i0: number): V3 => f.mid.map((v, x) => v + (f.poly[i0 % f.poly.length][x] - v) * q) as V3;
      if (kind < 0.42) {
        /* a crater, sunk in the flat of it: its rim, and its floor in shadow to one side */
        const a = f.poly[0].map((v, x) => v - f.mid[x]) as V3,
          al = Math.hypot(...a),
          u = a.map((v) => v / al) as V3,
          w: V3 = [f.n[1] * u[2] - f.n[2] * u[1], f.n[2] * u[0] - f.n[0] * u[2], f.n[0] * u[1] - f.n[1] * u[0]],
          ring = (q: number, o: number) => Array.from({ length: 9 }, (_, j): V3 => lift(f.mid.map((v, x) => v + (u[x] * (Math.cos(j * 0.785) + o) + w[x] * Math.sin(j * 0.785)) * q) as V3));
        m.lines([ring(f.r * 0.52, 0), ring(f.r * 0.3, 0.3)], T[2], 1.2, 0.75, r * 0.1);
      } else if (kind < 0.62) {
        /* a split, from edge to edge */
        const e = on(0.94, 0),
          g = on(0.94, Math.floor(f.poly.length / 2)),
          j = on(0.3, 1);
        m.lines([[lift(e), lift(j), lift(g)]], '#20283f', 2.2, 0.9, r * 0.1);
      }
    });
    /* a cluster of crystals, standing out of one of its flats */
    if (l || (!gold && (far || n1(seed, 7) > 0.5))) return;
    const gem = gold ? ['#ffb52e', '#ffe08a'] : GEM,
      f = [...F0].sort((a, b) => b.r - a.r)[Math.floor(n1(seed, 8) * 4)];
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + seed,
        o = i ? f.r * 0.5 : 0,
        side: V3 = [Math.cos(a), Math.sin(a * 1.7) * 0.8, Math.sin(a)],
        h = i ? 0.2 + n1(seed, i + 60) * 0.18 : 0.5,
        b = f.mid.map((v, x) => v + side[x] * o - f.n[x] * 0.06) as V3,
        t = b.map((v, x) => v + (f.n[x] + side[x] * (i ? 0.45 : 0.08)) * h) as V3,
        n = b.map((v, x) => v + (t[x] - v) * 0.7) as V3;
      m.tube(put(b), put(n), 0.075 * R, 0.065 * R, 5, gem[i % 2], { dark: 0.4, lit: 0.8 });
      m.tube(put(n), put(t), 0.065 * R, 0.004 * R, 5, gem[1], { dark: 0.5, lit: 0.9 });
    }
    /* (gold shows whichever way it has turned) */
    if (gold) m.glow(C0, R * 1.5, gem[0], 0.5);
    else if (m.sees(put(f.mid), f.n)) m.glow(put(f.mid.map((v, x) => v + f.n[x] * 0.2) as V3), R * 0.5, gem[0], 0.35);
  });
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
  for (let i = 0; i < 18; i++) {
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
  if (q.crum) return chunks(q, at, q.open ? 2 : 1);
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
  if (q.open)
    for (const [i, [x, y]] of beside(q).entries()) asteroid([at[0] + x, at[1] + y, at[2] + 1 + i], SIDE, q.a + i * 1.7 + 1, clock() * (i % 2 ? 0.7 : -0.6), false);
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
/** how fine a world is drawn: less for one far off */
const FINE = (S1 = 1) => (S1 < 0.6 ? 3 : 4);
export function iceMoon(at: V3, S1 = 1) {
  /* the ringed planet, far beyond it and off to one side */
  const B: V3 = [at[0] + 1500 * S1, at[1] + 560 * S1, at[2] + 2300 * S1];
  rings(B, 700 * S1, true);
  globe('giant', B, 700 * S1, FINE(S1));
  rings(B, 700 * S1, false);
  globe('moon', at, SIZE.moon * S1, FINE(S1));
}
/** an asteroid big enough to hold a desert: broken, cratered rock at its ends, and long dunes round its middle */
export function dustRock(at: V3) {
  globe('dunes', at, SIZE.dunes, FINE());
}
/** the hive's planet, half of it grown over: pale growth with light in its veins, and bone towers you can see from space */
export function hiveRock(at: V3, S1 = 1) {
  const R = SIZE.hive;
  globe('hive', at, R * S1, FINE(S1));
  const m = new Solid((p) => [at[0] + p[0] * S1, at[1] + p[1] * S1, at[2] + p[2] * S1]);
  m.size = 22;
  for (let k = 0; k < 54; k++) {
    const y = 0.95 - n1(1, k) * 1.5,
      a = 3.0 + n1(2, k) * 3.4,
      q = Math.sqrt(1 - y * y),
      d: V3 = [Math.cos(a) * q, y, Math.sin(a) * q],
      out = (r: number, x = 0): V3 => [d[0] * R * r + x, d[1] * R * r, d[2] * R * r];
    if (!m.sees(out(1), d)) continue;
    /* (thin, and in clumps, each leaning a little) */
    m.tube(out(0.99), out(1.05 + n1(4, k) * 0.09, (n1(6, k) - 0.5) * 14), 3 + n1(8, k) * 3.4, 0.4, 5, '#d9cfae', { dark: 0.12, lit: 0.46 });
  }
  m.paint();
}
/** our own world: seas and broken green land, white at its ends, cloud over it, and cities lit on its night side */
export function earth(at: V3) {
  globe('home', at, SIZE.home, FINE());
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
  if (P.tr) return trenchScenery(P.tr);
  const to = P.to as Exclude<Passage['to'], 'ark'>;
  const out: [number, () => void][] = [],
    zt = G.L.len + THERE[to],
    ze = G.L.len;
  const at: V3 = [X(ze) + (to === 'moon' ? -40 : 30), Y(ze) + 20, zt];
  out.push([zt - C.z, () => WORLDS[to](at)], [Math.max(2600, zt - C.z + 1), () => farWorlds(to, [C.x, C.y, C.z])]);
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
    out.push([d, () => (q.k === 'rock' ? asteroid(at, q.r, q.a, q.hulk ? 0 : (t * 0.6) / Math.sqrt(q.r), d > 190, (b?.hit ?? 0) > 0, !!q.gold) : junk(q, at, t * 0.35))]);
    if (q.hulk) out.push([d - q.r * (q.hulk.k === 'carrier' ? 0.8 : 1), () => hulk(q, at)]);
  }
  for (const g of G.L.gates) if (g.ring && g.z - C.z > 1 && g.z - C.z < RING_SEE + 30) out.push([g.z - C.z + 0.6, () => ringHull(g)]);
  const way = passWay();
  for (const q of P.rocks) {
    const d = q.z - C.z;
    if (d > 1 && d < (q.open ? 640 : FAR) && (!q.bit?.gone || q.crum)) out.push([d, () => inWay(q, q === way)]);
  }
  return out;
}
