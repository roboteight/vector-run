/* The ground vehicles, as solid armoured models in the bosses' style: louvres, pipes, hatches and rivet seams, with a
   turret that turns to face you. Each is built facing down the track (z forward), so you see its back as you chase
   it. Where they go and what they fire is in game/ground.ts. */
import { ECOL } from '../config';
import { GROUND, pose, turretYaw } from '../game/groundShape';
import { S } from '../settings';
import type { Enemy, GroundType, V3 } from '../types';
import { dets, louvres, piping, rotY, seams, Solid } from './solid';
import { spareTyre, tyre } from './tyre';

/** a wheel inside a track, seen on its side: a short drum across the hull (tyres are in tyre.ts) */
function wheel(m: Solid, x: number, y: number, z: number, r: number, col: string, spin: number, w = 0.5) {
  const s = Math.sign(x);
  m.tube([x, y, z], [x + s * w, y, z], r, r, 8, col, { dark: 0.07, lit: 0.18, lw: 0.9 });
  m.lines(
    [0, 1, 2].map((k): V3[] => {
      const a = spin + (k * Math.PI) / 3;
      return [[x + s * (w + 0.02), y + Math.cos(a) * r * 0.8, z + Math.sin(a) * r * 0.8], [x + s * (w + 0.02), y - Math.cos(a) * r * 0.8, z - Math.sin(a) * r * 0.8]];
    }),
    col,
    0.7,
    0.6,
    0.3,
  );
}
/** a track unit along one side: its loop of plates, with links that run as it drives */
function track(m: Solid, x0: number, x1: number, h: number, l: number, col: string, run: number) {
  m.block([x0, x1, -l, l], h * 0.45, [x0, x1, -l + h * 0.35, l - h * 0.35], h, col, { dark: 0.08, lit: 0.2 });
  m.block([x0, x1, -l + h * 0.5, l - h * 0.5], 0, [x0, x1, -l, l], h * 0.45, col, { dark: 0.06, lit: 0.14 });
  const n = Math.round(l * 1.8),
    links: V3[][] = [];
  for (let i = 0; i < 5; i++) {
    const y = h * (((i + run) % 5) / 5),
      z = y < h * 0.45 ? -l + h * 0.5 * (1 - y / (h * 0.45)) : -l + h * 0.35 * ((y - h * 0.45) / (h * 0.55));
    links.push([[x0, y, z - 0.03], [x1, y, z - 0.03]]);
  }
  m.lines(links, col, 0.9, 0.75, 0.4);
  const out = Math.abs(x0) > Math.abs(x1) ? x0 : x1;
  m.lines(
    Array.from({ length: n }, (_, i): V3[] => {
      const z = -l + 1 + ((i + (run % 1)) * (2 * l - 2)) / n;
      return [[out * 1.005, h, z], [out * 1.005, h * 0.82, z]];
    }),
    col,
    0.7,
    0.5,
    0.3,
  );
  for (let i = 0; i < 4; i++) wheel(m, out - Math.sign(out) * 0.15, h * 0.42, -l + h * 0.75 + (i * (2 * l - h * 1.5)) / 3, h * 0.36, col, -run, 0.2);
}
/** a flash and smoke at a muzzle */
const flash = (m: Solid, p: V3, mf: number, r: number) => mf > 0 && m.glow(p, r, '#ffe14d', mf * 9, 1);

const DRAW: Record<GroundType, (m: Solid, t: Solid, e: Enemy, col: string) => void> = {
  jeep(m, t, e, col) {
    const run = S.calm ? 0 : e.t * 14;
    for (const x of [-1.85, 1.85]) for (const z of [-2.6, 2.5]) tyre(m, x, x + Math.sign(x) * 0.6, 0.95, z, 0.95, col, run);
    /* the tub, bonnet and open bed, spare wheel and jerrycans on the tailgate */
    m.block([-1.8, 1.8, -3.8, 3.9], 0.9, [-1.9, 1.9, -3.9, 3.7], 2.1, col, {}, { back: dets(louvres(0.06, 0.28, 0.2, 0.8, 3), louvres(0.72, 0.94, 0.2, 0.8, 3)), left: piping(0.3), right: piping(0.3) });
    m.block([-1.6, 1.6, 1.2, 3.8], 2.1, [-1.4, 1.4, 1.2, 3.6], 2.7, col, { bias: 0.2 }, { top: louvres(0.2, 0.8, 0.3, 0.8, 4) });
    spareTyre(m, 0, 1.9, -4, 0.8, 0.42, col);
    for (const s of [-1, 1]) m.glow([s * 1.5, 1.3, -4], 0.5, '#ff3b30', 0.8, 1);
    /* windscreen, roll cage and whip aerial */
    const cage: V3[][] = [
      [[-1.6, 2.1, 0.6], [-1.5, 3.9, 0.2], [1.5, 3.9, 0.2], [1.6, 2.1, 0.6]],
      [[-1.5, 3.9, 0.2], [-1.6, 2.1, -0.6]],
      [[1.5, 3.9, 0.2], [1.6, 2.1, -0.6]],
      [[-1.5, 2.7, 1.2], [-1.3, 3.6, 0.8], [1.3, 3.6, 0.8], [1.5, 2.7, 1.2]],
      [[1.7, 2.1, -3.6], [1.9 + Math.sin(e.t * 5) * 0.15, 5.6, -4.2]],
    ];
    m.lines(cage, col, 1.1);
    /* the gun in the bed: a pedestal, a shield and twin barrels */
    m.tube([0, 2.1, -1.6], [0, 3.3, -1.6], 0.35, 0.28, 6, col, { bias: 0.4 });
    for (const s of [-1, 1]) {
      t.face([[s * 0.2, -0.1, -0.9], [s * 1.1, -0.1, -0.6], [s * 1, 1.1, -0.5], [s * 0.2, 1.2, -0.8]], [0, 0.4, 1], col, { bias: 0.8, two: true });
      t.tube([s * 0.35, 0.5, -0.2], [s * 0.35, 0.5, -3.1], 0.16, 0.13, 6, col, { lit: 0.5, bias: 1.2 });
    }
    t.box([-0.5, 0.5, -0.4, 1], 0.2, 0.85, col, { bias: 0.9 });
    flash(t, [0, 0.5, -3.4], e.gv!.mf ?? 0, 1.8);
  },
  apc(m, t, e, col) {
    const run = S.calm ? 0 : e.t * 11,
      open = e.gv!.ramp ?? 0;
    for (const s of [-1, 1]) for (const z of [-4, -1.4, 1.4, 4]) tyre(m, s * 2.3, s * 2.95, 1.05, z, 1.05, col, run, { n: 12 });
    /* a boat-shaped hull, sloped all round, with an engine grille, exhaust pipes and a hatch row */
    m.block([-2.2, 2.2, -5, 4.4], 0.8, [-2.8, 2.8, -5.6, 5.8], 2.6, col, { dark: 0.09 }, { left: piping(0.55), right: piping(0.55) });
    m.block([-2.8, 2.8, -5.6, 5.8], 2.6, [-2, 2, -5.1, 3.4], 4.6, col, { lit: 0.4 }, {
      left: dets(louvres(0.55, 0.85, 0.25, 0.75, 4), seams(0.25, 0.5)),
      right: dets(louvres(0.15, 0.45, 0.25, 0.75, 4), seams(0.5, 0.75)),
      top: dets(louvres(0.15, 0.45, 0.1, 0.3, 2), louvres(0.55, 0.85, 0.1, 0.3, 2)),
    });
    /* the ramp at the back, lit inside as it drops */
    const a = open * 1.9,
      y1 = 0.9 + Math.cos(a) * 3,
      z1 = -5.5 - Math.sin(a) * 3;
    if (open > 0.05) {
      m.face([[-1.5, 0.9, -5.62], [1.5, 0.9, -5.62], [1.3, 3.9, -5.4], [-1.3, 3.9, -5.4]], [0, 2, 0], '#ffe14d', { dark: 0.25 + open * 0.3, lit: 0, bias: 0.3 });
      m.glow([0, 2.2, -5.8], 2.4, '#ffe14d', open * 0.5, 0.5);
    }
    m.face([[-1.5, 0.9, -5.65], [1.5, 0.9, -5.65], [1.4, y1, z1 - 0.15], [-1.4, y1, z1 - 0.15]], [0, 2, 0], col, { bias: 0.8, two: true, det: dets(seams(0.33, 0.66), louvres(0.1, 0.9, 0.12, 0.3, 1)) });
    for (const s of [-1, 1]) {
      m.glow([s * 2.3, 2.6, -5.8], 0.6, '#ff3b30', 0.8, 1);
      m.tube([s * 2.4, 3.4, -3.6], [s * 2.5, 3.9, -5.7], 0.28, 0.32, 6, col, { bias: 0.8 });
    }
    t.tube([0, 0, 0], [0, 1.1, 0], 1.2, 0.9, 8, col, { lit: 0.45, bias: 0.8 });
    t.tube([0, 0.55, -0.6], [0, 0.55, -3.1], 0.2, 0.16, 6, col, { lit: 0.5, bias: 1.4 });
    flash(t, [0, 0.5, -3.4], e.gv!.mf ?? 0, 1.8);
  },
  tank(m, t, e, col) {
    const run = S.calm ? 0 : e.t * 8,
      rc = S.calm ? 0 : (e.gv!.rec ?? 0) * 0.9;
    track(m, -3.2, -1.9, 1.9, 4.9, col, run);
    track(m, 1.9, 3.2, 1.9, 4.9, col, run);
    m.block([-1.9, 1.9, -4.6, 4.6], 0.7, [-1.9, 1.9, -4.9, 5.1], 1.9, col, { dark: 0.08 }, { back: louvres(0.12, 0.88, 0.25, 0.85, 4) });
    m.block([-3, 3, -4.9, 5], 1.9, [-2.3, 2.3, -4.3, 3], 3.1, col, {}, { back: dets(louvres(0.08, 0.4, 0.2, 0.8, 3), louvres(0.6, 0.92, 0.2, 0.8, 3)), top: dets(louvres(0.2, 0.8, 0.05, 0.28, 4), seams(0.5)), left: piping(0.4), right: piping(0.4) });
    for (const s of [-1, 1]) {
      m.tube([s * 2.2, 2.6, -4], [s * 2.2, 2.6, -5.4], 0.35, 0.4, 6, col, { bias: 0.6 });
      m.glow([s * 2.2, 2.6, -5.5], 0.8, '#ff8a2a', 0.5, 0.8);
    }
    /* a faceted turret with a bustle rack and one long gun */
    t.block([-2, 2, -2.2, 2.4], 0, [-1.4, 1.4, -1.5, 2], 1.6, col, { lit: 0.42, bias: 1.2 }, { left: seams(0.4, 0.7), right: seams(0.3, 0.6), back: louvres(0.1, 0.3, 0.25, 0.7, 2), top: louvres(0.55, 0.9, 0.4, 0.75, 2) });
    t.tube([0, 0.9, -1.8], [0, 0.9, -7 + rc], 0.34, 0.26, 8, col, { lit: 0.5, bias: 2 });
    t.tube([0, 0.9, -6.4 + rc], [0, 0.9, -7.4 + rc], 0.46, 0.46, 8, col, { lit: 0.5, bias: 2.4 });
    t.lines([[[-1.2, 1.6, 1.7], [-1.4, 4.2, 2]]], col, 0.8);
    flash(t, [0, 0.9, -7.7], e.gv!.mf ?? 0, 3);
  },
  /* a supply truck: six wheels, a cab, and a canvas-topped bed stacked with lit crates you see from behind */
  truck(m, _t, e, col) {
    const run = S.calm ? 0 : e.t * 12;
    for (const s of [-1, 1]) for (const z of [-3.6, -1.4, 4]) tyre(m, s * 1.8, s * 2.45, 1, z, 1, col, run, { n: 12 });
    m.block([-2, 2, -5, 5.6], 1.1, [-2, 2, -5, 5.6], 1.8, col, { dark: 0.08 }, { left: piping(0.5), right: piping(0.5) });
    m.block([-2.1, 2.1, 2.6, 5.7], 1.8, [-1.8, 1.8, 2.8, 4.9], 4.6, col, { lit: 0.35 }, { left: seams(0.5), right: seams(0.5), top: louvres(0.2, 0.8, 0.2, 0.8, 3) });
    /* the load, then the canvas over it on its hoops, open at the back */
    for (const [x, y] of [[-0.95, 1.8], [0.95, 1.8], [0, 3.1]]) m.box([x - 0.8, x + 0.8, -4.6, -1], y, y + 1.2, '#ffd23d', { dark: 0.2, lit: 0.45, bias: 0.5 }, { back: dets(seams(0.5), louvres(0.1, 0.9, 0.4, 0.6, 1)) });
    const hoop = (z: number): V3[] => [[-2.2, 1.8, z], [-2.2, 4.2, z], [-1.3, 5.3, z], [1.3, 5.3, z], [2.2, 4.2, z], [2.2, 1.8, z]];
    const a = hoop(-5),
      b = hoop(2.2);
    for (let i = 0; i < 5; i++) m.face([a[i], a[i + 1], b[i + 1], b[i]], [0, 3, -1.4], col, { dark: 0.12, lit: 0.26, bias: 0.8 });
    m.lines([a, hoop(-2.6), hoop(-0.2), b], col, 1.1);
    for (const s of [-1, 1]) m.glow([s * 1.7, 1.5, -5.1], 0.6, '#ff3b30', 0.8, 1);
  },
  heavy(m, t, e, col) {
    const run = S.calm ? 0 : e.t * 6,
      rc = S.calm ? 0 : (e.gv!.rec ?? 0) * 1.4,
      gun = (e.gv!.n ?? 0) % 2;
    /* four track units, splayed at the corners, under a stepped hull */
    for (const s of [-1, 1])
      for (const z of [-4.6, 4.6]) {
        const u = m.sub((p) => [p[0], p[1], p[2] + z]);
        if (s < 0) track(u, -5, -3.1, 2.6, 4, col, run);
        else track(u, 3.1, 5, 2.6, 4, col, run);
      }
    m.block([-3.1, 3.1, -7.6, 7.8], 1, [-3.1, 3.1, -8.2, 8.6], 2.8, col, { dark: 0.08 }, { back: dets(louvres(0.08, 0.46, 0.15, 0.85, 5), louvres(0.54, 0.92, 0.15, 0.85, 5)) });
    m.block([-4.7, 4.7, -8.4, 8.4], 2.8, [-3.7, 3.7, -7.2, 5.4], 5, col, {}, {
      back: dets(piping(0.2, 0.3, 0.7), louvres(0.04, 0.24, 0.2, 0.8, 4), louvres(0.76, 0.96, 0.2, 0.8, 4)),
      left: dets(louvres(0.6, 0.85, 0.2, 0.75, 4), piping(0.3, 0.05, 0.55), seams(0.5)),
      right: dets(louvres(0.15, 0.4, 0.2, 0.75, 4), piping(0.3, 0.45, 0.95), seams(0.5)),
      top: dets(louvres(0.1, 0.42, 0.04, 0.26, 4), louvres(0.58, 0.9, 0.04, 0.26, 4)),
    });
    /* twin stacks with a hot glow */
    for (const s of [-1, 1]) {
      m.tube([s * 3, 4.6, -6.6], [s * 3.2, 6.8, -7.4], 0.5, 0.6, 8, col, { bias: 1 });
      m.glow([s * 3.2, 7, -7.5], 1.6, '#ff6a2a', 0.45 + (S.calm ? 0 : Math.sin(e.t * 9 + s) * 0.12), 1.4);
      m.glow([s * 4.4, 3.2, -8.6], 0.8, '#ff3b30', 0.8, 1);
    }
    t.block([-3.4, 3.4, -3.6, 4.4], 0, [-2.4, 2.4, -2.6, 3.4], 2.8, col, { lit: 0.42, bias: 2 }, { back: louvres(0.38, 0.62, 0.15, 0.5, 3), left: dets(seams(0.35, 0.65), piping(0.25)), right: dets(seams(0.35, 0.65), piping(0.25)), top: louvres(0.3, 0.7, 0.5, 0.8, 3) });
    t.tube([0.9, 2.8, 1.2], [0.9, 3.5, 1.2], 0.9, 0.7, 8, col, { bias: 2.4 });
    for (const [k, s] of [-1, 1].entries()) {
      const b = k === gun ? rc : 0;
      t.tube([s * 1.3, 1.5, -2.8], [s * 1.3, 1.5, -10.4 + b], 0.48, 0.38, 8, col, { lit: 0.5, bias: 3 });
      t.tube([s * 1.3, 1.5, -10 + b], [s * 1.3, 1.5, -11.5 + b], 0.62, 0.62, 8, col, { lit: 0.5, bias: 3.4 });
      /* the rocket rack on each shoulder */
      t.box([s * 3.9 - 1, s * 3.9 + 1, -1.4, 2], 1.2, 3.4, col, { lit: 0.45, bias: 2.6 }, { back: (q) => [0.28, 0.72].flatMap((u) => [0.28, 0.72].map((v) => Array.from({ length: 7 }, (_, i) => q(u + Math.cos(i * 1.047) * 0.15, v + Math.sin(i * 1.047) * 0.15)))) });
    }
    flash(t, e.gv!.turn! % 2 ? [gun ? 1.3 : -1.3, 1.5, -12] : [gun ? 3.9 : -3.9, 2.4, -1.8], e.gv!.mf ?? 0, 3.4);
    t.lines([[[-2, 2.8, 3], [-2.3, 6.4, 3.4]]], col, 0.8);
  },
};

export function drawGround(e: Enemy) {
  const type = e.type as GroundType,
    p = pose(e),
    m = new Solid(p.at, e.hit > 0),
    piv = GROUND[type].piv,
    a = turretYaw(e),
    t = m.sub((q) => {
      const r = rotY(q, a);
      return [piv[0] + r[0], piv[1] + r[1], piv[2] + r[2]];
    });
  DRAW[type](m, t, e, ECOL[type]);
  /* dust thrown up behind */
  if (!S.calm)
    for (let i = 0; i < 4; i++) {
      const k = (e.t * 1.6 + i / 4) % 1,
        s = i % 2 ? 1 : -1,
        sp = GROUND[type];
      m.glow([s * sp.w * 0.8, 0.5 + k * 1.2, -sp.w * 1.6 - k * 5], 1 + k * 2.2, '#b59a7a', 0.16 * (1 - k), -2);
    }
  m.paint();
}
