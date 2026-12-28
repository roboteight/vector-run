/* The satellite the Kraken calls on, from Chris's model: a spine like a backbone under a black canopy on eight jointed ribs. Folded, it
   hangs like something asleep; open, it hides the sun from everything under it, and then it fires. Drawn in the model's own units
   (its beam fires toward -y); NF of the game's metres to each, about 420 m across. */
import { ribAng } from '../game/arkShape';
import type { V3 } from '../types';
import { dets, louvres, seams, type Look, type Solid } from './solid';

export const NF = 12;
export const NIGHT_COL = '#ff3358';
const BONE = NIGHT_COL,
  JOINT = '#a95cff',
  STEEL = '#a9a2c4',
  LIT = '#ffb13d';
const TAU = Math.PI * 2,
  RIBS = 8,
  STEPS = 9;
/** the curve through a rib's four joints (y, z from its hinge) */
const RIB: [number, number][] = [[0, 0], [1.35, 4.6], [0.65, 9.8], [-1.65, 14.8]];
function along(k: number): [number, number] {
  const u = Math.min(2.999, k * 3),
    i = Math.floor(u),
    f = u - i,
    g = (n: number) => RIB[Math.max(0, Math.min(3, n))],
    c = (a: number, b: number, d: number, e: number) => 0.5 * (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - e) * f * f + (3 * b - a - 3 * d + e) * f * f * f);
  return [0, 1].map((x) => c(g(i - 1)[x], g(i)[x], g(i + 1)[x], g(i + 2)[x])) as [number, number];
}
function ring(m: Solid, c: V3, R: number, r: number, n: number, col: string, tx: number, tz: number, o: Look = {}) {
  const P = (i: number, q: number, h: number): V3 => {
    const a = (i / n) * TAU,
      x = Math.cos(a) * q,
      z = Math.sin(a) * q,
      y1 = h * Math.cos(tx) - z * Math.sin(tx),
      z1 = h * Math.sin(tx) + z * Math.cos(tx);
    return [c[0] + x * Math.cos(tz) - y1 * Math.sin(tz), c[1] + x * Math.sin(tz) + y1 * Math.cos(tz), c[2] + z1];
  };
  for (let i = 0; i < n; i++) {
    const cen = P(i + 0.5, R, 0),
      f = (a: [number, number], b: [number, number]) => m.face([P(i, ...a), P(i + 1, ...a), P(i + 1, ...b), P(i, ...b)], cen, col, o);
    f([R + r, -r], [R + r, r]);
    f([R - r, -r], [R - r, r]);
    f([R - r, r], [R + r, r]);
    f([R - r, -r], [R + r, -r]);
  }
  return P;
}
/** open: 0 folded to 1 spread; charge: 0 to 1, the beam building up; fire: 0 to 1, the beam itself */
export function drawNightfall(m: Solid, t: number, o: { open: number; charge?: number; fire?: number; fine?: number; /** (in its fight) a gun pod or a claw it still has: 0 to 3, then 4 to 11 */ has?: (i: number) => boolean; lit?: (i: number) => boolean }) {
  const fine = o.fine ?? 2,
    has = o.has ?? (() => true),
    ch = o.charge ?? 0,
    fold = (1 - o.open) * 1.18;
  /* the backbone: a vertebra at a time, each with its spurs, tapering to the emitter */
  const rad = (y: number) => (y > 0.6 ? 1.5 - y * 0.05 : Math.max(0.26, 1.7 + (y - 0.6) * 0.112));
  for (let i = 0; i < 16; i++) {
    const y = 10.8 - i * 1.5;
    m.tube([0, y, 0], [0, y - 1.12, 0], rad(y), rad(y - 1.12) * 0.94, 10, BONE, { lit: 0.44, det: fine ? (i % 2 ? seams(0.5) : louvres(0.2, 0.8, 0.2, 0.8, 3)) : undefined });
    m.tube([0, y - 1.12, 0], [0, y - 1.5, 0], rad(y) * 1.2, rad(y) * 1.2, 10, i % 2 ? JOINT : STEEL, { lit: 0.5 });
    if (fine)
      for (let s = 0; s < 4; s++) {
        const a = (s / 4) * TAU + 0.4,
          r = rad(y) * 1.15;
        m.tube([Math.cos(a) * r, y - 1.3, Math.sin(a) * r], [Math.cos(a) * r * 1.75, y - 0.75, Math.sin(a) * r * 1.75], 0.16, 0.02, 4, STEEL, { lit: 0.5 });
      }
  }
  m.tube([0, -13.2, 0], [0, -15.6, 0], 0.5, 0.05, 8, LIT, { dark: 0.3, lit: 0.4 });
  m.glow([0, -15.2, 0], 1.6 + ch * 4, LIT, 0.45 + ch * 0.5);
  /* the skull on top: a ribbed dome, a ring of eyes, a spike */
  for (let i = 0; i < 4; i++) {
    const [a, b] = [i / 4, (i + 1) / 4].map((k) => k * 1.5);
    m.tube([0, 10.8 + Math.sin(a) * 2.3, 0], [0, 10.8 + Math.sin(b) * 2.3, 0], Math.cos(a) * 2.3, Math.cos(b) * 2.3, 14, BONE, { lit: 0.46, det: fine ? seams(0.5) : undefined });
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + t * 0.25;
    m.glow([Math.cos(a) * 2.35, 11.2, Math.sin(a) * 2.35], 0.8, '#ff3b3b', 0.75);
  }
  m.tube([0, 13, 0], [0, 17.4, 0], 0.34, 0.03, 6, STEEL, { lit: 0.5 });
  /* the canopy */
  m.tube([0, 1.5, 0], [0, 3.7, 0], 3.5, 2.8, 16, BONE, { lit: 0.44, det: fine ? louvres(0.15, 0.85, 0.2, 0.8, 3) : undefined });
  const P = (i: number, k: number, up = 0): V3 => {
    const [y, z] = along(k),
      a = ribAng(i, t),
      /* (slightly uneven as it folds, like fingers) */
      f = fold * (1 + 0.05 * Math.sin(i * 2.4)),
      q = 2.75 + (y + up) * Math.sin(f) + z * Math.cos(f),
      h = 2.8 + (y + up) * Math.cos(f) - z * Math.sin(f);
    return [Math.sin(a) * q, h, Math.cos(a) * q];
  };
  for (let i = 0; i < RIBS; i++) {
    for (let s = 0; s < STEPS; s++) {
      const [k, l] = [s / STEPS, (s + 1) / STEPS],
        r = 0.42 - k * 0.2;
      m.tube(P(i, k), P(i, l), r, r - 0.022, 6, BONE, { lit: 0.5 });
      /* the skin between two ribs: sagging, and cut back in a scallop at its edge */
      const sag = (a: V3, b: V3, q: number): V3 => {
          const pull = 1 - 0.1 * q * q;
          return [((a[0] + b[0]) / 2) * pull, (a[1] + b[1]) / 2 - 0.5 * q, ((a[2] + b[2]) / 2) * pull];
        },
        A = P(i, k, -0.1),
        B = P(i, l, -0.1),
        C = P(i + 1, l, -0.1),
        D = P(i + 1, k, -0.1),
        M = sag(A, D, k),
        N = sag(B, C, l),
        vein: Look['det'] = fine && s % 2 ? dets(seams(0.33, 0.66)) : fine ? (q) => [[q(0.1, 0.5), q(0.9, 0.5)]] : undefined,
        lk: Look = { dark: 0.05, lit: 0.1, two: true, edge: JOINT, a: 1, lw: 0.6, det: vein };
      m.face([A, B, N, M], [0, -20, 0], '#6a2cff', lk);
      m.face([D, C, N, M], [0, -20, 0], '#6a2cff', lk);
    }
    for (const k of [0.32, 0.66]) {
      const p = P(i, k, 0.1),
        q = P(i, k + 0.045, 0.1);
      m.tube(p, q, 0.72, 0.72, 6, JOINT, { lit: 0.52 });
      m.tube(P(i, k + 0.02, 0.5), P(i, k - 0.03, 2), 0.26, 0.02, 4, STEEL, { lit: 0.5 });
    }
    /* the claw at its tip, which glows as the beam builds */
    const e = P(i, 1),
      e2 = P(i, 1, -2.7);
    if (!has(4 + (i % RIBS))) {
      m.glow(e, 1.4, '#ff7a3d', 0.4);
    } else {
    m.tube(e, e2, 0.42, 0.03, 5, o.lit?.(4 + i) ? '#ff9a2e' : LIT, { dark: 0.24, lit: 0.44 });
    for (const x of [-0.04, 0.04]) m.tube(P(i + x, 1), P(i + x * 1.6, 1.0, 1.8), 0.1, 0.01, 4, STEEL, { lit: 0.5 });
    m.glow(e2, 1.1 + ch * 1.4, LIT, 0.4 + ch * 0.5);
    }
    /* a hydraulic strut to each rib from under the collar */
    m.tube([Math.sin((i / RIBS) * TAU + t * 0.03) * 2, -0.6, Math.cos((i / RIBS) * TAU + t * 0.03) * 2], P(i, 0.36, -0.4), 0.17, 0.14, 5, STEEL, { lit: 0.5 });
  }
  /* under it: the reactor between two turning rings, four gun pods, and what hangs down */
  const c: V3 = [0, -0.2, 0];
  ring(m, c, 2.5, 0.15, 18, LIT, 0.25, t * 0.5, { dark: 0.36, lit: 0.3 });
  ring(m, c, 3.05, 0.13, 20, BONE, -0.3, -t * 0.4, { lit: 0.6 });
  m.glow(c, 4.6 + ch * 4, '#ffd23d', 0.45 + ch * 0.45);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.785 + t * 0.03,
      r = 5.2 - fold * 1.7,
      q: V3 = [Math.sin(a) * r, -0.7 - fold * 1.6, Math.cos(a) * r];
    m.tube([Math.sin(a) * 1.4, 0.6, Math.cos(a) * 1.4], [q[0], q[1] + 0.5, q[2]], 0.2, 0.2, 5, STEEL, { lit: 0.5 });
    if (!has(i)) {
      m.glow([q[0], q[1] + 0.5, q[2]], 1.6, '#ff7a3d', 0.4);
      continue;
    }
    m.tube([q[0], q[1] + 0.7, q[2]], [q[0], q[1] - 0.7, q[2]], 0.66, 0.92, 8, o.lit?.(i) ? '#ff9a2e' : BONE, { lit: 0.46, det: fine ? louvres(0.2, 0.8, 0.3, 0.7, 2) : undefined });
    for (const s of [-0.32, 0.32]) m.tube([q[0] + Math.cos(a) * s, q[1] - 0.7, q[2] - Math.sin(a) * s], [q[0] + Math.cos(a) * s + Math.sin(a) * 0.6, q[1] - 3, q[2] - Math.sin(a) * s + Math.cos(a) * 0.6], 0.14, 0.11, 6, STEEL, { lit: 0.55 });
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU,
      r = 2 + (i % 2) * 0.9,
      len = 4.4 + ((i * 37) % 10) * 0.32,
      at = (k: number): V3 => [Math.sin(a) * r + Math.sin(t * 0.9 + i + k * 2.4) * 0.5 * k, -1 - len * k, Math.cos(a) * r + Math.cos(t * 0.7 + i * 1.7 + k * 2) * 0.5 * k];
    for (let s = 0; s < 6; s++) m.tube(at(s / 6), at((s + 1) / 6), 0.17 - s * 0.022, 0.148 - s * 0.022, 5, i % 2 ? JOINT : STEEL, { lit: 0.46 });
  }
  /* the rings that keep it pointed */
  for (const [R, x, z, w] of [[5.6, 0.38, 0.25, 0.3], [7.1, -0.5, -0.4, -0.22]] as const) {
    const Q = ring(m, [0, 7.4, 0], R, 0.16, 36, JOINT, x, z, { lit: 0.56 });
    for (let n = 0; n < 3; n++) {
      const u = (n * 12 + t * w * 6) % 36,
        p = Q(u, R, 0);
      m.tube(Q(u - 0.6, R, 0), Q(u + 0.6, R, 0), 0.5, 0.5, 6, STEEL, { lit: 0.5 });
      m.glow(p, 0.9, '#ff3b3b', 0.7);
    }
  }
  /* the beam: light gathered from the claws, then straight down */
  if (ch > 0.05) for (let i = 0; i < RIBS; i++) if (has(4 + i)) m.lines([[P(i, 1, -2.7), [0, -15.2, 0]]], LIT, 1 + ch * 1.4, ch * 0.8);
  if (o.fire) {
    const w = 1.5 * o.fire;
    m.tube([0, -15.4, 0], [0, -60, 0], w * 0.6, w * 1.7, 12, LIT, { dark: 0.7, lit: 0, a: 0.5 });
    m.glow([0, -16, 0], 9 * o.fire, LIT, 0.9);
  }
}
