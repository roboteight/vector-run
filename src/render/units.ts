/* The bigger enemy planes: the Broodlifter (a twin-rotor transport), the Stinger (a mechanical hornet), the Vortex (a flying
   turbine) and the Rook (a heavy strike jet). Solid models like the bosses, their fronts toward -z. */
import { S as PS } from '../settings';
import type { UnitType, V3 } from '../types';
import { skin } from './bossGunship';
import { dets, louvres, piping, seams, Solid } from './solid';
import { tyre } from './tyre';
import { XENO } from './xenoCraft';

const STEEL = '#8fa0ae',
  HOT = '#ff9a3d',
  TAU = 6.2832;
export const UNIT_COL: Record<UnitType, string> = { lifter: '#a4d65e', hornet: '#ffe03d', vortex: '#c58bff', rook: '#ff7d6e', sandwasp: '#ffb347', carrion: '#f0934e', frostmoth: '#b7a8ff', shard: '#9fb0ff' };
/** how big each is drawn: you're about 11 across and 12 long */
const SIZE: Record<UnitType, number> = { lifter: 2.5, hornet: 1.07, vortex: 1.25, rook: 0.42, sandwasp: 1.6, carrion: 1.9, frostmoth: 1.9, shard: 1.6 };
/** the hive's planes (xenoCraft.ts) are made facing +z */
const hive = (id: 'sandwasp' | 'carrion' | 'frostmoth' | 'shard') => (m: Solid, t: number) => XENO[id].draw(m.sub((p) => [-p[0], p[1], -p[2]]), t, { fine: 2 });

/** at a place in the world, along its heading; w (0 to 1) is how far it has wound up its attack */
export function drawUnit(type: UnitType, at: V3, bank: number, t: number, hit: boolean, yaw = 0, pitch = 0, w = 0) {
  const [cr, sr, cp, sp, cy, sy] = [Math.cos(bank), Math.sin(bank), Math.cos(pitch), Math.sin(pitch), Math.cos(yaw), Math.sin(yaw)],
    k = SIZE[type],
    m = new Solid((p) => {
      const x = -(p[0] * cr - p[1] * sr) * k,
        y = (p[0] * sr + p[1] * cr) * k,
        z = -p[2] * k,
        Z = -y * sp + z * cp;
      return [at[0] + x * cy + Z * sy, at[1] + y * cp + z * sp, at[2] - x * sy + Z * cy];
    }, hit);
  ({ lifter, hornet, vortex, rook, sandwasp: hive('sandwasp'), carrion: hive('carrion'), frostmoth: hive('frostmoth'), shard: hive('shard') })[type](m, PS.calm ? 0.6 : t, w, UNIT_COL[type]);
  m.paint();
}
/** a turning rotor: hub, blades and the faint disc they sweep */
function rotor(m: Solid, c: V3, r: number, n: number, a: number, C: string) {
  m.tube([c[0], c[1] - 0.9, c[2]], [c[0], c[1] + 0.25, c[2]], 0.34, 0.26, 7, STEEL, { bias: 0.4, lit: 0.45 });
  for (let i = 0; i < n; i++) {
    const u = a + (i / n) * TAU,
      d: V3 = [Math.cos(u), 0, Math.sin(u)],
      s: V3 = [-d[2] * 0.24, 0.05, d[0] * 0.24],
      p = (q: number, e: number): V3 => [c[0] + d[0] * q + s[0] * e, c[1] + s[1] * e, c[2] + d[2] * q + s[2] * e];
    m.face([p(0.5, -1), p(r, -1), p(r, 1), p(0.5, 1)], [c[0], c[1] - 1, c[2]], C, { two: true, dark: 0.16, lit: 0.36, bias: 0.6 });
  }
  m.lines([Array.from({ length: 29 }, (_, i): V3 => [c[0] + Math.cos((i / 28) * TAU) * r, c[1], c[2] + Math.sin((i / 28) * TAU) * r])], C, 1, 0.35, 0.5);
}
const six = ([z, w, y0, y1]: number[]): V3[] => [[-w * 0.66, y0, z], [w * 0.66, y0, z], [w, y0 + (y1 - y0) * 0.4, z], [w * 0.7, y1, z], [-w * 0.7, y1, z], [-w, y0 + (y1 - y0) * 0.4, z]];

function lifter(m: Solid, t: number, w: number, C: string) {
  /* a long boxy hull with a sloped nose, open at the back */
  skin(m, [[-9.3, 0.5, -0.9, -0.1], [-8.3, 1.15, -1.2, 0.6], [-6.6, 1.5, -1.3, 1.5], [-3, 1.55, -1.35, 1.6], [1, 1.55, -1.35, 1.6], [4.4, 1.55, -1.3, 1.7], [7, 1.3, -0.6, 1.8]].map(six), C, { dark: 0.1, lit: 0.32 }, (i, j) =>
    i < 2 ? undefined : j === 1 || j === 5 ? dets(louvres(0.2, 0.8, 0.2, 0.8, 3), seams(0.92)) : j === 2 || j === 4 ? dets(piping(0.35), seams(0.5)) : seams(0.33, 0.66),
  );
  m.block([-1.1, 1.1, -8.35, -6.5], 0.45, [-0.85, 0.85, -7.5, -6.5], 1.5, '#ffb347', { dark: 0.16, lit: 0.44, bias: 0.4 }, { front: seams(0.33, 0.66) });
  /* the gun under its chin, the belly keel and the drive tunnel along its back */
  m.tube([0, -1.2, -7.6], [0, -1.8, -7.6], 0.45, 0.35, 7, STEEL, { bias: 0.4 });
  m.tube([0, -1.7, -7.7], [0, -1.8, -9.3], 0.1, 0.1, 5, STEEL, { bias: 0.4 });
  m.block([-0.55, 0.55, -4.6, 5], 1.5, [-0.4, 0.4, -4.4, 5], 2.1, STEEL, { lit: 0.4, bias: 0.3 }, { top: louvres(0.05, 0.95, 0.15, 0.85, 12) });
  /* the pylons: low in front, tall behind */
  m.block([-0.75, 0.75, -6.4, -4], 1.4, [-0.42, 0.42, -5.7, -4.6], 2.9, C, { lit: 0.38, bias: 0.4 }, { left: seams(0.5), right: seams(0.5) });
  m.block([-0.85, 0.85, 4.6, 7.4], 1.4, [-0.5, 0.5, 5.6, 7.2], 4.1, C, { lit: 0.38, bias: 0.4 }, { left: louvres(0.2, 0.8, 0.15, 0.6, 5), right: louvres(0.2, 0.8, 0.15, 0.6, 5) });
  rotor(m, [0, 3.7, -5.1], 6.4, 3, t * 9, C);
  rotor(m, [0, 5, 6.4], 6.4, 3, -t * 9 + 1, C);
  for (const s of [-1, 1]) {
    /* tanks along its sides, an engine by the tail pylon, a door gun, a rocket pod and its wheels */
    m.block([Math.min(s * 1.4, s * 2.25), Math.max(s * 1.4, s * 2.25), -4.6, 4.8], -1.25, [Math.min(s * 1.4, s * 2.05), Math.max(s * 1.4, s * 2.05), -4.2, 4.4], -0.35, STEEL, { lit: 0.4, bias: 0.3 }, { left: seams(0.25, 0.5, 0.75), right: seams(0.25, 0.5, 0.75) });
    m.tube([s * 1.6, 1.7, 3.2], [s * 1.6, 1.7, 6.4], 0.62, 0.52, 9, C, { lit: 0.42, bias: 0.4 });
    m.tube([s * 1.6, 1.7, 6.4], [s * 1.6, 1.7, 6.9], 0.4, 0.4, 8, HOT, { lit: 0.4, bias: 0.5 });
    m.glow([s * 1.6, 1.7, 7.2], 0.9, HOT, 0.45, 0.4);
    m.tube([s * 1.5, 0.2, -4.6], [s * 2.3, 0.1, -5.4], 0.3, 0.26, 6, STEEL, { bias: 0.5 });
    for (const q of [-0.13, 0.13]) m.tube([s * 2.25 + q, 0.1, -5.3], [s * 2.5 + q, 0.05, -7], 0.08, 0.08, 5, '#ff5a5a', { bias: 0.5 });
    m.box([Math.min(s * 1.4, s * 2.7), Math.max(s * 1.4, s * 2.7), -2.8, -2], 0, 0.18, C, { bias: 0.4 });
    m.tube([s * 2.75, 0, -3.4], [s * 2.75, 0, -1.4], 0.46, 0.46, 9, STEEL, { lit: 0.42, bias: 0.5 });
    m.tube([s * 2.75, 0, -3.6], [s * 2.75, 0, -3.4], 0.3, 0.4, 8, '#ff5a5a', { bias: 0.6 });
    for (const z of [-4.4, 4.2]) {
      m.tube([s * 1.7, -1.2, z], [s * 1.7, -1.9, z], 0.1, 0.1, 5, STEEL, { bias: 0.2 });
      tyre(m, s * 1.55, s * 1.9, -1.95, z, 0.46, STEEL, 0, { n: 12, bias: 0.3 });
    }
    m.lines([[[s * 1.5, 1.5, -5.6], [s * 1.75, 1.7, -2], [s * 1.6, 1.8, 3]]], '#ff5a5a', 1, 0.7, 0.4);
  }
  /* the ramp down, and what's coming out glowing inside */
  m.face([[-1.2, -0.7, 7], [1.2, -0.7, 7], [1.1, -1.9, 9.4], [-1.1, -1.9, 9.4]], [0, 0, 7], STEEL, { two: true, dark: 0.14, lit: 0.36, bias: 0.1, det: seams(0.25, 0.5, 0.75) });
  m.face([[-1, -0.5, 7.05], [1, -0.5, 7.05], [0.9, 1.5, 7.05], [-0.9, 1.5, 7.05]], [0, 0, 5], '#ffe03d', { dark: 0.12, lit: 0.2, bias: 0.5, det: louvres(0.1, 0.9, 0.1, 0.9, 5) });
  m.glow([0, 0.3, 7.6], 1.6 + w, '#ffe03d', 0.3 + w * 0.5, 0.5);
}

function hornet(m: Solid, t: number, w: number, C: string) {
  const ring = (z: number, x: number, y: number, dy = 0): V3[] => Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * TAU) * x, dy + Math.sin((i / 8) * TAU) * y, z] as V3);
  /* thorax, armoured, with a pinched waist */
  skin(m, [ring(-1.9, 0.6, 0.55), ring(-1.2, 1.25, 1.15, 0.05), ring(0.2, 1.4, 1.3, 0.1), ring(1.3, 0.9, 0.85), ring(1.9, 0.35, 0.35, -0.1)], C, { dark: 0.12, lit: 0.36 }, (i, j) => (i === 1 && (j === 0 || j === 3) ? louvres(0.15, 0.85, 0.2, 0.8, 4) : i && i < 3 ? dets(seams(0.5), piping(0.3)) : undefined));
  /* the head, its big eyes, jaws and feelers */
  skin(m, [ring(-3.9, 0.25, 0.2, -0.5), ring(-3.2, 0.75, 0.6, -0.25), ring(-2.3, 0.95, 0.8, -0.1), ring(-1.8, 0.5, 0.5)], C, { dark: 0.12, lit: 0.4, bias: 0.2 });
  const jaw = PS.calm ? 0.2 : 0.2 + Math.abs(Math.sin(t * 5)) * 0.18;
  for (const s of [-1, 1]) {
    m.tube([s * 0.55, 0.05, -3.4], [s * 0.95, 0.15, -2.3], 0.28, 0.42, 6, '#ff6a2a', { dark: 0.2, lit: 0.5, bias: 0.5 });
    m.tube([s * 0.35, -0.6, -3.5], [s * (0.1 + jaw), -0.75, -4.7], 0.16, 0.03, 5, STEEL, { bias: 0.4 });
    m.lines([[[s * 0.35, 0.35, -3], [s * 0.8, 1.2, -3.7], [s * 1, 1.35, -4.7]]], C, 1.4, 0.9, 0.4);
    /* wings of light, beating */
    const f = PS.calm ? 0.25 : Math.sin(t * 34) * 0.38 + 0.25;
    for (const [z0, L, q] of [[-0.6, 5, 1], [0.7, 3.6, 0.8]]) {
      const p = (u: number, z: number): V3 => [s * (0.8 + u * Math.cos(f * q)), 1 + u * Math.sin(f * q), z];
      m.face([p(0, z0), p(L, z0 - 0.4), p(L * 0.92, z0 + 1.1), p(0.3, z0 + 0.9)], [0, 0, z0], '#7fe9ff', { two: true, dark: 0.05, lit: 0.12, a: 0.6, bias: 0.4, det: seams(0.3, 0.6) });
      m.tube(p(0, z0), p(L, z0 - 0.4), 0.09, 0.04, 4, C, { bias: 0.5 });
    }
    /* dart pods under it */
    m.tube([s * 1.2, -0.95, -1.7], [s * 1.2, -0.95, 0], 0.4, 0.34, 6, STEEL, { lit: 0.44, bias: 0.4 });
    m.tube([s * 1.2, -0.95, -1.95], [s * 1.2, -0.95, -1.7], 0.22, 0.34, 6, '#ff5a5a', { bias: 0.5 });
    /* legs, tucked up */
    for (const z of [-0.8, 0.1, 0.9]) m.lines([[[s * 0.6, -0.9, z], [s * 1.5, -1.5, z + 0.3], [s * 1.1, -2.2, z + 1]]], STEEL, 1.6, 0.9, 0.3);
  }
  /* the tail: banded, curling under as it gets ready to sting */
  let p: V3 = [0, -0.1, 1.9],
    a = 0.12 + w * 0.4;
  const R = [0.6, 0.95, 0.95, 0.75, 0.42];
  for (let i = 0; i < 4; i++) {
    const n: V3 = [0, p[1] - Math.sin(a) * 1.05, p[2] + Math.cos(a) * 1.05];
    m.tube(p, n, R[i], R[i + 1], 8, i % 2 ? '#3d3a2a' : C, { dark: 0.16, lit: 0.4, edge: C, bias: 0.1 });
    p = n;
    a += 0.16 + w * 0.3;
  }
  const tip: V3 = [0, p[1] - Math.sin(a) * 1.9, p[2] + Math.cos(a) * 1.9];
  m.tube(p, tip, 0.34, 0.03, 6, '#ff5a5a', { lit: 0.5, bias: 0.3 });
  m.glow(tip, 0.6 + w, '#ff5a5a', 0.35 + w * 0.6, 0.4);
}

function vortex(m: Solid, t: number, w: number, C: string) {
  const ring = (z: number, r: number): V3[] => Array.from({ length: 14 }, (_, i) => [Math.cos((i / 14) * TAU) * r, Math.sin((i / 14) * TAU) * r, z] as V3);
  /* the shroud, open at the front, with ribs and vents round it */
  skin(m, [ring(-2.4, 3.4), ring(-2, 3.85), ring(0, 3.75), ring(1.9, 3.3), ring(2.6, 2.6)], C, { dark: 0.1, lit: 0.34 }, (i, j) => (i === 1 && j % 2 ? louvres(0.15, 0.85, 0.2, 0.8, 4) : i === 2 && !(j % 3) ? piping(0.5) : i ? seams(0.5) : undefined));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + 0.2,
      p = (r: number, z: number): V3 => [Math.cos(a) * r, Math.sin(a) * r, z];
    m.tube(p(3.95, -1.9), p(3.7, 1.6), 0.2, 0.16, 5, STEEL, { lit: 0.44, bias: 0.3 });
  }
  /* the fan in its mouth, and the core glowing as it draws breath */
  m.face(ring(-2.3, 3.2), [0, 0, 0], STEEL, { dark: 0.02, lit: 0.05, bias: 0.4 });
  const spin = PS.calm ? 0 : t * (7 + w * 12);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + spin,
      p = (u: number, r: number, z: number): V3 => [Math.cos(a + u) * r, Math.sin(a + u) * r, z];
    m.face([p(-0.16, 0.9, -2.5), p(-0.12, 3, -2.75), p(0.2, 3, -2.4), p(0.3, 0.9, -2.4)], [0, 0, 0], C, { two: true, dark: 0.16, lit: 0.36, bias: 0.7 });
  }
  m.tube([0, 0, -3.6], [0, 0, -2.3], 0.15, 0.95, 8, HOT, { lit: 0.5, bias: 1 });
  m.glow([0, 0, -3.4], 1.4 + w * 2.6, w > 0 ? HOT : C, 0.25 + w * 0.6, 1);
  m.glow([0, 0, 3], 2, C, 0.35, 0.4);
  for (const s of [-1, 1]) {
    /* wings out to a tilting rotor each side */
    const sec = (x: number, z0: number, z1: number, h: number): V3[] => [[s * x, 0.3, z0], [s * x, 0.3 + h, z0 + (z1 - z0) * 0.4], [s * x, 0.3, z1], [s * x, 0.3 - h, z0 + (z1 - z0) * 0.4]];
    skin(m, [sec(3.5, -1.5, 1.4, 0.45), sec(6, -1.2, 1.1, 0.36), sec(8.4, -0.9, 0.9, 0.3)], C, { dark: 0.12, lit: 0.38 }, (_, j) => (j < 2 ? louvres(0.15, 0.85, 0.3, 0.7, 3) : seams(0.5)));
    m.tube([s * 9, 1.7, 0], [s * 9, -1.5, 0], 0.72, 0.6, 9, C, { lit: 0.42, bias: 0.3 });
    m.glow([s * 9, -1.9, 0], 0.8, HOT, 0.45, 0.3);
    rotor(m, [s * 9, 2.5, 0], 3.1, 3, t * 11 * s, C);
  }
  /* rings of energy circling it like an atom's, all falling into line as it winds up */
  [[0.5, 0], [1.6, 1], [-0.9, 2]].forEach(([tilt, k]) => {
    const r = 6 + k * 0.5,
      a = tilt * (1 - w),
      b = (PS.calm ? 0 : t * (0.5 + k * 0.17)) * (1 - w) + k * (1 - w);
    m.lines([Array.from({ length: 33 }, (_, i): V3 => {
      const u = (i / 32) * TAU,
        [x, y, z] = [Math.cos(u) * r, Math.sin(u) * r * Math.sin(a), Math.sin(u) * r * Math.cos(a)];
      return [x * Math.cos(b) - z * Math.sin(b), y, x * Math.sin(b) + z * Math.cos(b)];
    })], w > 0.6 ? HOT : '#8fe8ff', 1.6 + w, 0.75, 0.2);
  });
}

/** (also parked on a deck, k times as big as it's built: see SIZE) */
export const ROOK = SIZE.rook;
export function rook(m: Solid, t: number, _w: number, C: string) {
  /* the Storm Crow's old airframe: a long pointed nose, swept drooping wings, four nozzles */
  const H = ([z, x, y, c]: number[]): V3[] => Array.from({ length: 10 }, (_, i) => [Math.cos((i / 10) * TAU) * x, c + Math.sin((i / 10) * TAU) * y, z] as V3);
  skin(m, [[-42, 0.3, 0.3, 0.2], [-36, 1.9, 1.7, 0.3], [-29, 3.2, 3, 0.6], [-21, 4, 3.9, 0.8], [-12, 4.6, 4.4, 0.6], [-3, 5.3, 4.8, 0.4], [7, 5.2, 4.6, 0.6], [17, 4, 3.6, 1.1], [27, 2.6, 2.5, 1.8], [36, 1.4, 1.4, 2.2]].map(H), C, { dark: 0.1, lit: 0.36 }, (i, j) =>
    i < 2 ? undefined : (j === 4 || j === 0) && i > 4 ? louvres(0.15, 0.85, 0.2, 0.8, 4) : j === 2 && i > 4 ? piping(0.4) : seams(0.5),
  );
  m.block([-2.7, 2.7, -28, -10], 3.8, [-1.4, 1.4, -23, -12], 7.6, '#8fe8ff', { dark: 0.16, lit: 0.44, bias: 1 }, { left: seams(0.4, 0.7), right: seams(0.4, 0.7) });
  const fin = (y: number, z0: number, z1: number): V3[] => [[-0.5, y, z0], [0.5, y, z0], [0.5, y, z1], [-0.5, y, z1]];
  skin(m, [fin(3.5, 20, 35), fin(15.5, 30, 35)], C, { dark: 0.12, lit: 0.4, bias: 0.3 }, (_, j) => (j % 2 ? seams(0.4, 0.7) : undefined));
  for (const s of [-1, 1]) {
    const sec = (x: number, y: number, z0: number, z1: number, h: number): V3[] => [[s * x, y, z0], [s * x, y + h, z0 + (z1 - z0) * 0.4], [s * x, y, z1], [s * x, y - h, z0 + (z1 - z0) * 0.4]];
    skin(m, [sec(4.4, 4, -13, 17, 1.1), sec(15, 2, -1, 17, 0.8), sec(28, -1, 9, 16, 0.4)], C, { dark: 0.12, lit: 0.38 }, (i, j) => (j === 1 ? dets(seams(0.35, 0.7), i ? piping(0.5) : louvres(0.2, 0.8, 0.2, 0.7, 5)) : seams(0.5)));
    skin(m, [sec(1.5, 2.2, 25, 34, 0.6), sec(13, -2.6, 31, 35, 0.3)], C, { dark: 0.12, lit: 0.38, bias: 0.2 }, () => seams(0.5));
    /* the big round intakes, and front and back nozzles */
    m.tube([s * 6.2, 0.9, -15], [s * 5.4, 0.9, 5], 3.6, 2.4, 10, C, { dark: 0.12, lit: 0.4, bias: 0.4 });
    m.tube([s * 6.2, 0.9, -15.3], [s * 6.2, 0.9, -14.6], 2.8, 3.1, 10, '#ff5a5a', { dark: 0.04, lit: 0.12, bias: 0.9 });
    for (const z of [-2, 9]) {
      m.tube([s * 6.8, -2.6, z], [s * 7.2, -3.4, z + 5.5], 2, 1.7, 9, STEEL, { lit: 0.44, bias: 0.5 });
      m.glow([s * 7.2, -3.5, z + 7], 2.6, HOT, 0.4 + (PS.calm ? 0 : Math.sin(t * 30 + z) * 0.06), 0.5);
    }
    /* rocket pods, and the two big seekers it carries */
    m.tube([s * 19, -1.9, -2], [s * 19, -1.9, 11], 1.9, 1.7, 9, STEEL, { lit: 0.42, bias: 0.5 });
    m.tube([s * 19, -1.9, -2.6], [s * 19, -1.9, -2], 1.4, 1.7, 9, '#ff5a5a', { bias: 0.6 });
    m.tube([s * 12, -2, -4], [s * 12, -2, 12], 1, 1, 8, '#ffd23d', { lit: 0.42, bias: 0.5 });
    m.tube([s * 12, -2, -7], [s * 12, -2, -4], 0.1, 1, 8, '#ff5a5a', { bias: 0.6 });
    m.glow([s * 28, -1, 13], 1.4, '#ff5a5a', 0.5, 0.4);
  }
  m.lines([[[-3.2, 2.6, -28], [-3.6, 3, -40]], [[-1.4, 5.4, 6], [-1, 4.6, 22]], [[1.4, 5.4, 6], [1, 4.6, 22]]], STEEL, 1.3, 0.9, 0.7);
}
