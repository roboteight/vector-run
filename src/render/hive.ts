/* The Hive city: towers of bone lit from inside, giant ribs over the way in, bridges of bone that can be shot down (drawn by ice.ts, which
   does the moon's), and walls right across the way with a door in the middle that opens like an iris (game/gate.ts). */
import { F, FAR, H, HIT, NEAR, W } from '../config';
import { hump, isCityOfBone } from '../level/hive';
import { groundAt, X, Y } from '../level/track';
import { S as PS } from '../settings';
import { G } from '../state';
import type { Gate, GatePylon, IceForm, V3 } from '../types';
import { C, cs, toScr } from './camera';
import { rec } from './record';
import { arch, tint } from './ice';
import { louvres, seams, Solid } from './solid';

export const BONE = '#d9cfae',
  MARROW = '#a58fc4',
  GLOW = '#ffb13d',
  SKIN = '#8a5a86';
const TAU = Math.PI * 2;

export function hiveScenery(): [number, () => void][] {
  const h = G.L.hive;
  if (!h || !isCityOfBone(G.sector) || G.af) return [];
  const out: [number, () => void][] = h.sc
    .filter((q) => q.z > G.z - 40 && q.z < G.z + (q.far ? 640 : FAR))
    .map((q) => [q.z - G.z, () => {
      const fine = q.z - G.z < 170;
      if (q.k === 'arch') {
        tint(true);
        arch(q, fine);
        tint(false);
      } else if (q.k === 'ribs') ribs(q, fine);
      else tower(q, fine);
    }]);
  for (const g of G.L.gates) {
    for (const o of [g, ...g.pyl]) o.sx = null;
    if (g.iris && g.z > G.z - 6 && g.z < G.z + FAR) out.push([g.z - G.z + 1, () => iris(g)]);
  }
  return out;
}

const foot = (q: IceForm): V3 => [X(q.z) + q.x, Y(q.z) + groundAt(q.z) + hump(q.x, q.z) - 4, q.z];
/** a tower like a spine: a bone at a time, each with its ribs round it, leaning a little, with light between them */
const tower = (q: IceForm, fine: boolean) => towerAt(foot(q), q, fine);
function towerAt(at: V3, q: { x: number; s: number; a: number }, fine: boolean) {
  const s = q.s,
    m = new Solid((p) => [at[0] + p[0] * s, at[1] + p[1] * s, at[2] + p[2] * s]),
    N = 6,
    lean = Math.sin(q.a) * 9 - Math.sign(q.x) * 5,
    P = (k: number): V3 => [lean * k * k + Math.sin(k * 3 + q.a) * 2.4, k * 88, Math.cos(q.a) * 7 * k * k],
    R = (k: number) => 9.5 - k * 6.6 + 1.6 * Math.sin(k * 5 + q.a);
  for (let i = 0; i < N; i++) {
    const a = P(i / N),
      b = P((i + 0.82) / N),
      c = P((i + 1) / N),
      r = R(i / N);
    m.tube(a, b, r, R((i + 0.8) / N) * 0.82, 8, i % 2 ? MARROW : BONE, { dark: 0.09, lit: 0.36, det: fine ? louvres(0.2, 0.8, 0.18, 0.82, 3) : seams(0.5) });
    m.tube(b, c, R((i + 0.8) / N) * 0.55, R((i + 1) / N) * 0.6, 6, SKIN, { dark: 0.1, lit: 0.3 });
    m.glow([(b[0] + c[0]) / 2, (b[1] + c[1]) / 2, b[2] - r * 0.5], r * 0.8, GLOW, 0.3);
    /* its ribs, curling up round it */
    for (const e of [-1, 1]) {
      const h: V3 = [b[0] + e * r * 0.9, b[1] - 2, b[2]],
        k: V3 = [b[0] + e * r * 1.75, b[1] + 3, b[2] - 2];
      m.tube(h, k, r * 0.2, r * 0.15, 5, BONE, { dark: 0.1, lit: 0.42 });
      m.tube(k, [b[0] + e * r * 1.6, b[1] + 11 - i * 0.7, b[2] - 4], r * 0.15, 0.06, 5, BONE, { dark: 0.12, lit: 0.46 });
    }
  }
  const t = P(1);
  m.tube(t, [t[0] + lean * 0.3, t[1] + 20, t[2]], R(1) * 0.7, 0.05, 6, BONE, { dark: 0.12, lit: 0.46 });
  m.paint();
}
/** her fight is in the middle of the city: its towers stand all round, past the edge of where you can fly */
export function hiveRing() {
  const f = G.af;
  if (!f || !isCityOfBone(G.sector) || G.cut) return;
  const N = 22;
  Array.from({ length: N }, (_, i) => {
    const a = ((i + 0.4 * Math.sin(i * 7.3)) / N) * TAU,
      r = f.R + 34 + 52 * Math.abs(Math.sin(i * 2.9)),
      at: V3 = [f.c[0] + Math.sin(a) * r, f.ground - 4, f.c[2] + Math.cos(a) * r];
    return { at, i, d: Math.hypot(at[0] - C.x, at[2] - C.z), z: cs(...at)[2] };
  })
    .filter((q) => rec.on || q.z > 0)
    .sort((p, q) => q.d - p.d)
    .forEach((q) => towerAt(q.at, { x: q.i % 2 ? 1 : -1, s: 1.2 + 0.7 * Math.abs(Math.sin(q.i * 1.7)), a: q.i * 1.9 }, q.d < 170));
}
/** the city's outer ribs: a pair as wide as the valley, meeting high over the way */
function ribs(q: IceForm, fine: boolean) {
  const at = foot(q),
    m = new Solid((p) => [at[0] + p[0] * q.s, at[1] + p[1] * q.s, at[2] + p[2] * q.s]),
    N = 7;
  for (const s of [-1, 1]) {
    const P = (k: number): V3 => [s * (58 * Math.cos(k * 1.5) + 7 * Math.sin(k * 3.1)), 74 * Math.sin(k * 1.52) - 3, k * 12],
      r = (k: number) => 5.2 - k * 3.4;
    for (let i = 0; i < N; i++) {
      m.tube(P(i / N), P((i + 1) / N), r(i / N), r((i + 1) / N), 7, i % 2 ? MARROW : BONE, { dark: 0.1, lit: 0.42, det: fine ? seams(0.35, 0.7) : undefined });
      const p = P((i + 0.5) / N);
      m.tube(p, [p[0] + s * 5, p[1] + 9, p[2] - 3], r(i / N) * 0.45, 0.05, 5, BONE, { lit: 0.46 });
    }
  }
  m.paint();
}

/** how far open a door is, 0 to 1: it gives a little as it's hurt, then draws right back */
export const irisOpen = (g: Gate) => (g.broke != null ? Math.min(1, 0.3 + g.broke / (PS.calm ? 1 : 0.55)) : 0.3 * (1 - Math.max(0, g.hp) / g.max));
const MID = 9;
function iris(g: Gate) {
  const cx = X(g.z),
    cy = Y(g.z),
    gy = groundAt(g.z),
    R = g.hw,
    m = new Solid((p) => [cx + p[0], cy + p[1], g.z + p[2]]),
    fine = g.z - G.z < 200,
    t = PS.calm ? 0.6 : performance.now() / 1000,
    op = irisOpen(g),
    at = (a: number, r: number, z = 0): V3 => [Math.cos(a) * r, MID + Math.sin(a) * r, z];
  /* the wall, rib after rib, out to the edges of what you can see */
  const top = (x: number) => 62 - Math.min(26, Math.abs(x) * 0.12) + 6 * Math.abs(Math.sin(x * 0.09)),
    base = (x: number) => gy + hump(x, g.z) - 6;
  for (const s of [-1, 1]) {
    const xs = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => s * (R + 3 + i * 17 + i * i * 1.6));
    for (let i = 0; i < xs.length - 1; i++) {
      const [a, b] = [xs[i], xs[i + 1]];
      m.face([[a, base(a), 1], [b, base(b), 1], [b, top(b), 7], [a, top(a), 7]], [a, 10, 60], i % 2 ? SKIN : MARROW, { dark: 0.07, lit: 0.2, two: true, det: fine ? louvres(0.12, 0.88, 0.1, 0.9, 5) : seams(0.5) });
      m.tube([b, base(b), 0], [b + s * 2, top(b) * 0.55, -4], 2.6, 2.1, 6, BONE, { dark: 0.1, lit: 0.42 });
      m.tube([b + s * 2, top(b) * 0.55, -4], [b - s * 3, top(b) + 9, 4], 2.1, 0.1, 6, BONE, { dark: 0.1, lit: 0.42 });
    }
  }
  /* over and under the door */
  const n = 24,
    rim = (i: number) => at((i / n) * TAU, R + 1.5, 1);
  for (let i = 0; i < n; i++) {
    const [a, b] = [rim(i), rim(i + 1)],
      up = i < n / 2;
    const out = (p: V3): V3 => [p[0] * 1.13, up ? top(p[0]) : gy - 6, up ? 6 : 1];
    m.face([a, b, out(b), out(a)], [0, 10, 60], i % 2 ? SKIN : MARROW, { dark: 0.07, lit: 0.2, two: true });
  }
  /* its rim, a ring of knuckles */
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU,
      b = ((i + 1) / 16) * TAU;
    m.tube(at(a, R + 1, -1), at(b, R + 1, -1), 2, 1.6, 6, i % 2 ? BONE : MARROW, { dark: 0.1, lit: 0.44, bias: 2 });
    m.tube(at(a, R + 2, -1), at(a, R + 7, -3), 1.3, 0.05, 5, BONE, { dark: 0.12, lit: 0.46, bias: 2 });
  }
  /* the blades: each hinged on the rim, its point drawn round and back into it as the door opens */
  const B = 11,
    hot = g.hit > 0;
  if (op < 1)
    for (let i = 0; i < B; i++) {
      const a = (i / B) * TAU,
        w = TAU / B,
        r = R * op,
        tip = at(a + w * 0.5 + op * 1.25, r, 1.4),
        p = at(a, R, 0),
        q = at(a + w * 1.18, R, 0.8),
        e = at(a + w * 0.9 + op * 0.9, R * (0.5 + op * 0.5), 1);
      m.face([p, q, e, tip], [0, MID, 40], hot ? HIT : i % 2 ? '#b0567f' : '#96487a', { dark: 0.14, lit: 0.3, two: true, det: fine ? seams(0.3, 0.6) : undefined, lw: 1.5 });
      m.tube(p, tip, 0.8, 0.12, 5, hot ? HIT : BONE, { dark: 0.12, lit: 0.46, bias: 0.6 });
    }
  if (!g.gone) m.glow([0, MID, -1], 3 + 1.2 * Math.sin(t * 2), GLOW, 0.5);
  /* the two living knots either side that hold it shut */
  for (const y of g.pyl) {
    const dead = y.gone,
      k = dead ? 0.55 : 1 + 0.07 * Math.sin(t * 3 + y.side),
      c: V3 = [y.u, y.v, -5],
      col = y.hit > 0 ? HIT : dead ? '#4a3b4e' : '#ff7a45';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.3;
      m.tube([c[0], c[1], c[2] + 2], [c[0] + Math.cos(a) * 7, c[1] + Math.sin(a) * 7, 1], 0.9 * k, 0.5, 5, dead ? '#4a3b4e' : SKIN, { dark: 0.1, lit: 0.4 });
    }
    m.tube([c[0], c[1], c[2] - 2.6 * k], [c[0], c[1], c[2]], 1.2 * k, 3.1 * k, 8, col, { dark: 0.2, lit: 0.5, bias: 3 });
    m.tube([c[0], c[1], c[2]], [c[0], c[1], c[2] + 2.6 * k], 3.1 * k, 1.2 * k, 8, col, { dark: 0.2, lit: 0.5, bias: 3 });
    if (!dead) {
      m.glow(c, 6, GLOW, 0.5, 4);
      seen(y, cs(cx + c[0], cy + c[1], g.z + c[2]), 3.4, -6);
    }
  }
  m.paint();
  if (!g.gone) seen(g, cs(cx, cy + MID, g.z), R * 0.92, 0);
}
function seen(o: Gate | GatePylon, c: V3, r: number, dz: number) {
  if (c[2] <= NEAR * 2) return;
  [o.sx, o.sy] = toScr(W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F);
  o.sr = Math.max(10, (r * F) / c[2]);
  o.cz = c[2] + dz;
}
