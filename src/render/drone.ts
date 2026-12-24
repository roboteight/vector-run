/* The Screamer: a drone built round a howling intake, with cranked wings and a siren on each knee of them, like a dive bomber's.
   Kept free of game logic, so the model viewer can draw one too. Also a turbine torn off the Leviathan, thrown at you. */
import { ECOL } from '../config';
import { S } from '../settings';
import type { V3 } from '../types';
import { skin } from './bossGunship';
import { cs } from './camera';
import { rec } from './record';
import { dets, louvres, seams, Solid } from './solid';

const STEEL = '#b4c6d8',
  AMBER = '#ffc05a',
  EYE = '#ffe14d',
  TAU = 6.2832;
const ring = (n: number, f: (a: number) => V3): V3[] => Array.from({ length: n + 1 }, (_, i) => f((i / n) * 6.283));

/** how big a Screamer is drawn: about 15 across, bigger than a raider */
export const SCREAMER = 1.75;
/** one Screamer at (cx, cy, z) in world space, banked by roll; t turns its fan. Its front is toward -z: down the track at you, or along its heading
    if it has one (yaw and pitch, in a dogfight). fold (0 to 1): its wings folded up, as it rides on a train */
export function drawDrone(cx: number, cy: number, z: number, roll: number, t: number, hit: boolean, size = 1, yaw?: number, pitch = 0, fold = 0, col = ECOL.drone) {
  const [cr, sr, cp, sp, cyw, syw] = [Math.cos(roll), Math.sin(roll), Math.cos(pitch), Math.sin(pitch), Math.cos(yaw ?? 0), Math.sin(yaw ?? 0)],
    m = new Solid((p) => {
      const x = (p[0] * cr - p[1] * sr) * size,
        y = (p[0] * sr + p[1] * cr) * size,
        zz = p[2] * size;
      if (yaw == null) return [cx + x, cy + y, z + zz];
      /* (turned round so its front is along its heading, then pitched and turned) */
      const X1 = -x,
        Z1 = -zz,
        Y2 = y * cp + Z1 * sp,
        Z2 = -y * sp + Z1 * cp;
      return [cx + X1 * cyw + Z2 * syw, cy + Y2, z - X1 * syw + Z2 * cyw];
    }, hit, 1, undefined, 0.36),
    fine = rec.full || Math.hypot(...cs(cx, cy, z)) < 110,
    spin = S.calm ? 0.3 : t * 11,
    round = (r: number, zz: number, y = 0, n = 10): V3[] => Array.from({ length: n }, (_, i) => [Math.cos(((i + 0.5) / n) * TAU) * r, y + Math.sin(((i + 0.5) / n) * TAU) * r * 0.94, zz]);
  /* the body: a wide mouth narrowing to a jet at the tail */
  skin(m, [round(1.12, -2.3), round(1.34, -1.7), round(1.28, 0), round(0.92, 1.8), round(0.62, 3)], col, { dark: 0.1, lit: 0.34 }, (i, j) => (!fine ? undefined : i === 1 ? (j % 3 === 1 ? louvres(0.15, 0.85, 0.2, 0.8, 3) : seams(0.5)) : i === 2 ? seams(0.4) : undefined));
  /* the mouth: a dark throat, a fan turning in it, a hot hub, and teeth round the lip */
  m.face(round(1, -2.33), [0, 0, 0], '#ff3b30', { dark: 0.1, lit: 0.04, lw: 1.4, bias: 0.3 });
  for (let i = 0; i < 7; i++) {
    const a = spin + (i / 7) * TAU,
      q = (r: number, e: number): V3 => [Math.cos(a + e) * r, Math.sin(a + e) * r * 0.94, -2.37];
    m.face([q(0.28, -0.3), q(0.92, -0.05), q(0.92, 0.32), q(0.28, 0.35)], [0, 0, 0], STEEL, { two: true, dark: 0.14, lit: 0.34, lw: 0.8, bias: 0.5 });
  }
  m.tube([0, 0, -2.3], [0, 0, -2.85], 0.32, 0.06, 7, AMBER, { dark: 0.4, lit: 0.4, bias: 0.8 });
  m.glow([0, 0, -2.6], 1.7, '#ff6a2a', 0.55 + (S.calm ? 0 : Math.sin(t * 23) * 0.1), 0.9);
  if (fine)
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU,
        q = (r: number, e: number, zz: number): V3 => [Math.cos(a + e) * r, Math.sin(a + e) * r * 0.94, zz];
      m.face([q(1.14, -0.17, -2.32), q(1.14, 0.17, -2.32), q(0.8, 0, -2.72)], [0, 0, 0], STEEL, { two: true, dark: 0.2, lit: 0.42, lw: 0.8, bias: 0.7 });
    }
  /* the jet at its tail, and a second on its back that does the howling */
  m.tube([0, 0, 3], [0, 0, 3.45], 0.5, 0.6, 9, STEEL, { bias: 0.2 });
  m.block([-0.14, 0.14, -0.4, 2.2], 1.1, [-0.1, 0.1, 0, 2.2], 1.75, col, { bias: 0.4 });
  m.tube([0, 2, -0.8], [0, 2, 1], 0.46, 0.46, 9, STEEL, { lit: 0.42, bias: 0.6, det: fine ? seams(0.3, 0.7) : undefined });
  m.tube([0, 2, 1], [0, 2, 3.3], 0.46, 0.25, 9, col, { lit: 0.42, bias: 0.6 });
  m.face(round(0.34, -0.83, 2, 8), [0, 2, 0], '#ff3b30', { dark: 0.45, lit: 0.1, bias: 0.8 });
  m.glow([0, 0, 3.6], 1.3, '#ffb070', 0.75, 0.5);
  m.glow([0, 2, 3.5], 0.9, '#ffb070', 0.7, 0.8);
  /* two eyes over the mouth */
  for (const s of [-1, 1]) m.face([[s * 0.2, 1.22, -1.9], [s * 0.82, 0.98, -1.86], [s * 0.74, 1.3, -1.35], [s * 0.24, 1.42, -1.35]], [0, 0, 0], EYE, { dark: 0.6, lit: 0.3, bias: 0.9 });
  for (const s of [-1, 1]) {
    /* wings, down to the knee and up to the tip (or folded up from it) */
    const f = fold * 1.35,
      out = (x: number, y: number): [number, number] => {
        const dx = x - 2.3,
          dy = y + 0.75;
        return [2.3 + dx * Math.cos(f) - dy * Math.sin(f), -0.75 + dx * Math.sin(f) + dy * Math.cos(f)];
      },
      sec = (x: number, y: number, z0: number, z1: number, h: number): V3[] => [[s * x, y, z0], [s * x, y + h, z0 + (z1 - z0) * 0.35], [s * x, y, z1], [s * x, y - h, z0 + (z1 - z0) * 0.35]],
      tip = out(4.25, 0.35),
      mid = out(3.4, -0.13),
      W = { dark: 0.12, lit: 0.38, bias: 0.1 };
    skin(m, [sec(1.05, 0.1, -1.1, 1.7, 0.26), sec(2.3, -0.75, -0.8, 1.6, 0.2)], col, W, (_, j) => (fine && j < 2 ? seams(0.5) : undefined));
    skin(m, [sec(2.3, -0.75, -0.8, 1.6, 0.2), sec(mid[0], mid[1], -0.35, 1.6, 0.13), sec(tip[0], tip[1], 0.35, 1.75, 0.06)], col, W, (i, j) => (fine && j === 1 ? (i ? seams(0.5) : dets(louvres(0.2, 0.8, 0.25, 0.75, 1), seams(0.92))) : undefined));
    m.lines([[[s * tip[0], tip[1], 0.35], [s * tip[0], tip[1], 1.75]]], AMBER, 2, 1, 0.4);
    /* the siren on the knee, its little propeller turning, and a gun beside it */
    m.tube([s * 2.3, -0.85, -1.6], [s * 2.3, -0.85, 0.9], 0.36, 0.2, 8, STEEL, { lit: 0.44, bias: 0.5 });
    m.tube([s * 2.3, -0.85, -1.6], [s * 2.3, -0.85, -1.95], 0.3, 0.05, 7, AMBER, { dark: 0.3, lit: 0.4, bias: 0.6 });
    const a = -spin * 1.6,
      blade = (r: number, e: number): V3 => [s * 2.3 + Math.cos(a + e) * r, -0.85 + Math.sin(a + e) * r, -1.8];
    for (const e of [0, 3.1416]) m.face([blade(0.1, e - 0.6), blade(0.8, e - 0.12), blade(0.8, e + 0.12), blade(0.1, e + 0.6)], [s * 2.3, -0.85, 0], AMBER, { two: true, dark: 0.2, lit: 0.4, lw: 0.8, bias: 0.7 });
    m.tube([s * 1.55, -0.55, -1], [s * 1.55, -0.55, -2.7], 0.12, 0.1, 6, STEEL, { lit: 0.5, bias: 0.6 });
    m.tube([s * 1.55, -0.55, -0.2], [s * 1.55, -0.55, -1.1], 0.24, 0.24, 7, col, { bias: 0.5 });
    /* the tail: a fin leaning out, and a stub plane */
    const fin = (x: number, y: number, z0: number, z1: number): V3[] => [[s * x - 0.06, y, z0], [s * x + 0.06, y, z0], [s * x + 0.06, y, z1], [s * x - 0.06, y, z1]];
    skin(m, [fin(0.62, 0.35, 1.7, 3.1), fin(1.35, 1.7, 2.9, 3.7)], col, { dark: 0.12, lit: 0.4, bias: 0.3 }, (_, j) => (fine && j % 2 ? seams(0.45) : undefined));
    skin(m, [sec(0.65, -0.1, 1.9, 3, 0.08), sec(2, -0.35, 2.7, 3.4, 0.04)], col, W);
  }
  if (fine) {
    /* a spine, a belly tank, and stripes on its nose ring */
    m.block([-0.26, 0.26, -1.4, -0.5], 1.2, [-0.18, 0.18, -1.2, -0.5], 1.55, STEEL, { bias: 0.5 }, { top: louvres(0.15, 0.85, 0.1, 0.9, 3) });
    m.tube([0, -1.35, -1.3], [0, -1.35, 1], 0.3, 0.24, 7, STEEL, { bias: 0.3 });
    m.lines([[...round(1.36, -1.7), round(1.36, -1.7)[0]], [...round(1.33, -1.1), round(1.33, -1.1)[0]]], AMBER, 1.2, 0.9, 0.3);
  }
  m.paint();
}

/** a lift fan torn off the Leviathan, tumbling through the air at you (world space): a short thick drum, its
    casing round the outside, a face at each end with a rim, an inner ring and the hub, and the blades spinning
    inside, seen through both faces. Shared by the flat view and the headset */
/** how wide a turbine thrown at you is (its rim's radius) */
export const FAN_THROWN = 8;
export function fanShape(b: { x: number; y: number; z: number; t: number }, R = FAN_THROWN, D = 5) {
  const q = b.t * 1.6,
    p = b.t * 2.7,
    u: V3 = [Math.cos(q), Math.sin(q), 0],
    v: V3 = [-Math.sin(q) * Math.cos(p), Math.cos(q) * Math.cos(p), Math.sin(p)],
    /* its axis, through the hub */
    n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
    at = (a: number, r: number, d: number): V3 => [
      b.x + (Math.cos(a) * u[0] + Math.sin(a) * v[0]) * r + n[0] * d,
      b.y + (Math.cos(a) * u[1] + Math.sin(a) * v[1]) * r + n[1] * d,
      b.z + (Math.cos(a) * u[2] + Math.sin(a) * v[2]) * r + n[2] * d,
    ],
    N = 14,
    face = (d: number) => {
      const spokes: [V3, V3][] = [];
      for (let k = 0; k < 7; k++) {
        const a = b.t * 14 + (k * 6.283) / 7;
        spokes.push([at(a, R * 0.2, d * 0.6), at(a + 0.35, R * 0.8, d * 0.6)]);
      }
      return {
        rim: ring(N, (a) => at(a, R, d)),
        inner: ring(N, (a) => at(a, R * 0.82, d)),
        hub: ring(8, (a) => at(a, R * 0.2, d * 0.9)),
        mid: at(0, 0, d),
        spokes,
      };
    },
    faces = [face(D / 2), face(-D / 2)],
    /* the casing: a band of panels round the outside, with a seam ring round its middle */
    sides: V3[][] = [];
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * 6.283,
      a1 = ((i + 1) / N) * 6.283;
    sides.push([at(a0, R, D / 2), at(a1, R, D / 2), at(a1, R, -D / 2), at(a0, R, -D / 2)]);
  }
  return { faces, sides, seam: ring(N, (a) => at(a, R * 1.04, 0)), mid: [b.x, b.y, b.z] as V3 };
}
