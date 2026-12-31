/* The inside of the Ark Citadel, built as a working machine: heavy girder frames all the way down, and in each part its own plant. Docking
   bays have gantry cranes and the clamps that hold its fighters; service shafts have pipe runs; the reactor coils have collars of magnets
   turning round you; the engine works have coolant tanks and pumps. (The walls themselves are drawn in render/world.ts.) */
import { FAR, SP } from '../config';
import { ease, FD, LC, X, Y } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import type { Biome, Fork, V2, V3 } from '../types';
import { C } from './camera';
import { Solid } from './solid';

/** the shape of the walls somewhere (render/world.ts's; handed in, so the model viewer can use this file's neighbours without the whole game) */
export type Walls = (b: Biome, k: number, z: number) => V2[];
type Out = [number, () => void][];
const STEEL = '#a39aa8',
  DARK = '#75697c',
  RUST = '#b8604a',
  AMB = '#ffb13d',
  /** nothing's built further off than this: it would only be a tangle of lines */
  SEE = Math.min(230, FAR);
const clock = () => (S.calm ? 0 : performance.now() / 1000);
/** a model standing on the rail at z */
const here = (z: number) => {
  const x = X(z),
    y = Y(z);
  return new Solid((p) => [x + p[0], y + p[1], z + p[2]]);
};

/** a girder frame round the walls: t thick, d deep along the rail */
function frame(m: Solid, pr: V2[], t: number, d: number, col: string) {
  const inn = pr.map(([x, y]): V2 => {
    const r = Math.hypot(x, y) || 1;
    return [x * (1 - t / r), y * (1 - t / r)];
  });
  for (let j = 0; j < 16; j++) {
    const i = (j + 1) % 16,
      [a, b, c, e] = [pr[j], pr[i], inn[i], inn[j]],
      cen: V3 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, d / 2];
    m.face([[a[0], a[1], 0], [b[0], b[1], 0], [c[0], c[1], 0], [e[0], e[1], 0]], cen, col, j % 2 ? {} : { det: (q) => [[q(0.08, 0.2), q(0.92, 0.8)], [q(0.08, 0.8), q(0.92, 0.2)]] });
    m.face([[e[0], e[1], 0], [c[0], c[1], 0], [c[0], c[1], d], [e[0], e[1], d]], cen, col, { dark: 0.06 });
  }
}

/** docking bay: a crane across the roof, its trolley and hook */
function crane(z: number, s: number) {
  const m = here(z);
  for (const o of [-2.4, 2.4]) m.box([-34, 34, o - 0.6, o + 0.6], 16, 18, RUST);
  m.box([s * 13 - 3, s * 13 + 3, -3.6, 3.6], 14, 16, STEEL);
  m.lines([[[s * 13 - 1, 14, 0], [s * 13 - 1, 8, 0]], [[s * 13 + 1, 14, 0], [s * 13 + 1, 8, 0]]], STEEL, 1.2);
  m.box([s * 13 - 1.6, s * 13 + 1.6, -0.8, 0.8], 6.4, 8, AMB);
  m.paint();
}
/** the clamps that hold a racked fighter off the wall, two decks of them, and the deck it's serviced from */
export function clamps(z: number, s: number) {
  const m = here(z),
    r = (a: number, b: number, c: number, d: number): [number, number, number, number] => [Math.min(s * a, s * b), Math.max(s * a, s * b), c, d];
  for (const h of [-3, 9]) {
    m.box(r(25, 36, -5, 5), h - 3.6, h - 2.9, DARK);
    for (const o of [-3.4, 3.4]) m.box(r(31, 36, o - 0.5, o + 0.5), h - 0.5, h + 0.6, RUST);
  }
  for (const o of [-5.6, 5.6]) m.box(r(33.6, 35.2, o - 0.7, o + 0.7), -11, 18, STEEL);
  m.paint();
}
/** service shaft: pipes along the walls, a length at a time */
function pipes(z: number) {
  const m = here(z),
    L = SP * 2,
    dx = X(z + L) - X(z),
    dy = Y(z + L) - Y(z);
  for (const [a, r, c] of [[0.62, 0.75, RUST], [0.86, 0.45, STEEL], [2.3, 0.6, STEEL], [-0.62, 0.55, STEEL], [-0.9, 0.75, RUST], [-2.3, 0.6, DARK]] as const) {
    const x = Math.sin(a) * 8.6,
      y = -Math.cos(a) * 8.6;
    m.tube([x, y, 0], [x + dx, y + dy, L], r, r, 5, c);
  }
  m.paint();
}
/** reactor coils: a collar with eight magnets riding round inside it, each collar turning the other way from the last */
function coil(z: number, n: number, pr: V2[]) {
  const m = here(z),
    t = clock() * (n % 2 ? 0.35 : -0.35) + n * 0.2;
  frame(m, pr, 2, 4, n % 2 ? DARK : STEEL);
  for (let i = 0; i < 8; i++) {
    const a = t + (i / 8) * 6.2832,
      c = Math.cos(a),
      s = Math.sin(a),
      q = m.sub((p) => [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]);
    q.block([-2, 2, 0.4, 3.6], 12, [-2.6, 2.6, 0.2, 3.8], 13.8, RUST);
  }
  for (const [x, y] of [[0, 13.6], [13.6, 0], [0, -13.6], [-13.6, 0]]) m.glow([x, y, 0], 0.9, AMB, 0.7);
  m.paint();
}
/** engine works: coolant tanks and pumps on the deck down both sides, plumbed into the walls */
function plant(z: number, s: number, tank: boolean) {
  const x = X(z),
    y = Y(z) - 7.2,
    m = new Solid((p) => [x + s * (15.6 + p[0]), y + p[1], z + p[2]]);
  m.box([-3.6, 3.6, -4.4, 4.4], 0, 0.9, RUST);
  if (tank) {
    m.tube([0, 0.9, 0], [0, 9, 0], 3, 3, 10, STEEL);
    for (const h of [2.6, 6.8]) m.tube([0, h, 0], [0, h + 0.5, 0], 3.25, 3.25, 10, RUST);
    m.tube([0, 9, 0], [0, 10.6, 0], 3, 1.1, 10, STEEL);
    m.tube([0, 10.6, 0], [0, 17, 0], 0.7, 0.7, 6, RUST);
    m.glow([-3.2, 5, 0], 0.8, AMB, 0.8);
  } else {
    const t = clock() * 1.6;
    m.block([-2.6, 2.8, -3.6, 3.6], 0.9, [-1.8, 2.8, -3, 3], 5.6, STEEL);
    m.tube([-2.9, 3.4, 0], [-2.3, 3.4, 0], 2.1, 2.1, 12, RUST);
    m.lines([0, 1, 2].map((i): V3[] => [-1, 1].map((d): V3 => [-3, 3.4 + Math.sin(t + (i * Math.PI) / 3) * 2 * d, Math.cos(t + (i * Math.PI) / 3) * 2 * d])), AMB, 1.4, 0.9, 0.2);
    m.tube([0.6, 5.4, 0], [0.6, 8, 0], 0.8, 0.8, 6, RUST);
    m.tube([0.6, 8, 0], [5, 8, 0], 0.8, 0.8, 6, RUST);
  }
  m.paint();
}

/** where a shaft splits in two: frames round the chamber as it opens out, then a heavy steel collar bolted round each mouth, and pipes over the
    wall between them */
function split(out: Out, prof16: Walls, f: Fork) {
  const wall = Math.floor((f.zc + LC) / SP) * SP;
  if (wall < C.z - 4 || f.zc > C.z + SEE) return;
  const model = (z: number) => {
      const u = z - f.zc,
        x = X(z) - (f.s && !f.v ? f.s * FD(u) : 0),
        y = Y(z) - (f.s && f.v ? f.s * FD(u) : 0);
      return new Solid((p) => [x + p[0], y + p[1], z + p[2]]);
    },
    pr = prof16('tube', 0, f.zc),
    big = (u: number): V2[] => {
      const t = ease(Math.min(1, Math.max(0, u / 20))),
        w = 1 + 1.4 * t,
        n = 1 + 0.5 * t;
      return pr.map(([x, y]) => [x * (f.v ? n : w), y * (f.v ? w : n)]);
    };
  for (const u of [0, 20, 40]) {
    const z = f.zc + u;
    if (z > C.z - 2 && z < C.z + SEE) out.push([z + 1 - C.z, () => { const m = model(z); frame(m, big(u), 1.3, 2, STEEL); m.paint(); }]);
  }
  if (wall < C.z + SEE) out.push([wall - 4 - C.z, () => {
    const m = model(wall);
    for (const s of [-1, 1]) {
      const c: V2 = f.v ? [0, s * 12] : [s * 12, 0],
        q = m.sub((p) => [p[0] + c[0], p[1] + c[1], p[2] - 3.4]);
      frame(q, pr.map(([x, y]): V2 => [x * 1.1, y * 1.1]), 1.7, 3.4, s === f.rich ? AMB : STEEL);
      /* bolts, and a warning lamp at the top of each */
      for (let i = 1; i < 16; i += 2) q.box([pr[i][0] * 1.02 - 0.35, pr[i][0] * 1.02 + 0.35, -0.5, 0.1], pr[i][1] * 1.02 - 0.35, pr[i][1] * 1.02 + 0.35, DARK, { bias: 0.5 });
    }
    /* pipes across the wall, above and below the mouths (or either side of them) */
    const o = big(40),
      far = Math.max(...o.map((p) => Math.abs(p[f.v ? 0 : 1])));
    for (const s of [-1, 1]) for (const k of [0.8, 0.9]) {
      const a = s * far * k,
        L = 13;
      m.tube(f.v ? [a, -L, -2] : [-L, a, -2], f.v ? [a, L, -2] : [L, a, -2], 0.45, 0.45, 6, k > 0.85 ? RUST : DARK);
    }
    m.paint();
  }]);
}
/** all of it that's in sight, each at its own depth */
export function innards(out: Out, prof16: Walls) {
  for (const f of G.L.forks) split(out, prof16, f);
  const Z = G.L.zones;
  for (let i = 0; i < Z.length; i++) {
    const b: Biome = Z[i].b;
    if (b === 'space') continue;
    const a0 = Z[i].z0 + 22,
      a1 = (Z[i + 1]?.z0 ?? a0) - 22,
      /* every so many metres through this part, but never in a split or a forcefield */
      each = (step: number, off: number, len: number, f: (z: number, n: number) => void) => {
        for (let n = Math.ceil((Math.max(a0, C.z - len) - off) / step); n * step + off < Math.min(a1 - len, C.z + SEE); n++) {
          const z = n * step + off;
          if (G.L.forks.some((k) => z + len > k.zc - 14 && z < k.zc + LC + 40) || G.L.gates.some((g) => z + len > g.z - 6 && z < g.z + 8)) continue;
          out.push([z + len / 2 - C.z, () => f(z, n)]);
        }
      },
      ribs = (step: number, t: number, d: number, col: string) =>
        each(step, 0, d, (z) => {
          const m = here(z);
          frame(m, prof16(b, Math.round(z / SP), z), t, d, col);
          m.paint();
        });
    if (b === 'bay') {
      ribs(40, 2.6, 3, STEEL);
      each(120, 20, 5, (z, n) => crane(z, n % 2 ? 1 : -1));
    } else if (b === 'tube') {
      ribs(40, 1.2, 2, STEEL);
      each(SP * 2, 0, SP * 2, pipes);
    } else if (b === 'coil') each(30, 0, 4, (z, n) => coil(z, n, prof16(b, 0, z)));
    else if (b === 'works') {
      ribs(60, 2.2, 3, STEEL);
      for (const s of [-1, 1]) each(60, 30, 8, (z, n) => plant(z, s, (n + (s > 0 ? 1 : 0)) % 2 === 0));
    }
  }
}
