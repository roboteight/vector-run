/* The Storm Crow: a heavy twin-engine strike jet, black-hearted and hook-nosed, its wings notched behind like feathers. One
   solid model, so near parts hide far ones. */
import { bWorld, look } from '../game/bossShape';
import { boxTube, CROW_JET, CROW_POS, crowEl, crowYaw, isCBox, isCGat, isCPod, isHow, podHole } from '../game/crowShape';
import { swivel } from '../game/gunshipShape';
import { S as PS } from '../settings';
import type { Boss, V3 } from '../types';
import { skin } from './bossGunship';
import { dets, louvres, piping, seams, Solid } from './solid';

const STEEL = '#8a9bb0',
  GLASS = '#ffb347',
  FIRE = '#ff9a4a',
  UP = 1.6;
/** an eight-sided slice of the hull: z, half width, bottom, top */
const slice = ([z, w, y0, y1]: number[]): V3[] => {
  const h = y1 - y0;
  return [[-w * 0.5, y0], [w * 0.5, y0], [w, y0 + h * 0.34], [w * 0.92, y0 + h * 0.62], [w * 0.42, y1], [-w * 0.42, y1], [-w * 0.92, y0 + h * 0.62], [-w, y0 + h * 0.34]].map(([x, y]) => [x, y, z] as V3);
};
const HULL = [
  [-60, 0.9, -4.6, -2.8],
  [-54, 2.8, -5.4, -0.4],
  [-45, 4.8, -5.8, 2.6],
  [-34, 6.4, -6, 5],
  [-20, 8, -6.2, 6.4],
  [-4, 9.4, -6.2, 6.8],
  [14, 10, -5.8, 6.4],
  [30, 9.4, -4.8, 5.6],
  [40, 7.6, -3.6, 4.6],
];

export function drawCrow(b: Boss, fade: number) {
  const C = look.col,
    R = look.core,
    m = new Solid((p) => bWorld(p[0], p[1], p[2], 0), false, fade),
    has = (i: number) => !!b.segs[i] && !b.segs[i].gone;
  skin(m, HULL.map(slice), C, { dark: 0.08, lit: 0.3 }, (i, j) =>
    (j === 2 || j === 6) && i > 3 && i < 7 ? louvres(0.12, 0.88, 0.16, 0.84, 5) : (j === 1 || j === 7) && i > 2 ? dets(piping(0.4), seams(0.5)) : j === 4 ? undefined : seams(0.5),
  );
  /* the head: a hooked beak, a long canopy, and a red eye each side */
  m.tube([0, -3.8, -59], [0, -7.4, -66], 1.5, 0.15, 5, STEEL, { lit: 0.46, bias: 0.6 });
  m.block([-3.4, 3.4, -43, -21], 2.6, [-1.8, 1.8, -36, -23], 9.4, GLASS, { dark: 0.13, lit: 0.42, bias: 0.8 }, { left: seams(0.3, 0.62), right: seams(0.3, 0.62), back: seams(0.5) });
  for (const s of [-1, 1]) m.lines([[[s * 2.7, -1.6, -55], [s * 4.5, 0.4, -46.5]]], R, 3.2, 1, 1.4);
  m.lines([[[0, -4.6, -66], [0, -4.2, -74]], [[0, 9.2, -23], [0, 14, -19]]], STEEL, 1.3, 0.8, 0.8);
  /* the spine, and the doors that slide apart as its reactor rises */
  m.block([-3.8, 3.8, -20, 6], 6, [-2.4, 2.4, -17, 5], 10, C, { dark: 0.12, lit: 0.36, bias: 0.6 }, { top: louvres(0.15, 0.85, 0.12, 0.88, 7), left: seams(0.33, 0.66), right: seams(0.33, 0.66) });
  m.block([-3.4, 3.4, 23, 37], 5, [-1.8, 1.8, 24, 35], 8.4, C, { dark: 0.12, lit: 0.36, bias: 0.6 }, { top: louvres(0.15, 0.85, 0.15, 0.85, 5) });
  for (const s of [-1, 1]) {
    const o = s * b.open * 5.6;
    m.block([Math.min(0, s * 4.6) + o, Math.max(0, s * 4.6) + o, 7, 22.4], 6 + b.open * 0.5, [Math.min(0, s * 3) + o, Math.max(0, s * 3) + o, 8, 21.4], 10.6 - b.open * 1.4, C, { dark: 0.15, lit: 0.4, bias: 0.8 }, { [s < 0 ? 'left' : 'right']: louvres(0.12, 0.88, 0.2, 0.8, 4), top: seams(0.33, 0.66) });
    if (b.open > 0.05) for (const z of [11, 19]) m.tube([s * 3, 5.6, z], [s * 3, 5.6 + b.open * 6, z], 0.8, 0.8, 6, STEEL, { lit: 0.46, bias: 0.7 });
    /* the intakes along its flanks, with pipes and wires running back from them */
    const nac = (z: number, x: number, w: number, y0: number, y1: number): V3[] => [[s * (x - w), y0, z], [s * (x + w), y0 + 1, z], [s * (x + w), y1 - 1.6, z], [s * (x - w), y1, z]];
    skin(m, [nac(-19, 10, 3.4, -5.4, 4.6), nac(-15, 10.6, 3.8, -6, 5.4), nac(8, 10.4, 4, -5.8, 5.6), nac(34, 7.6, 3.6, -4.6, 4.4)], C, { dark: 0.1, lit: 0.36, bias: 0.3 }, (i, j) => (i === 1 && j === 1 ? louvres(0.1, 0.9, 0.2, 0.8, 7) : i ? seams(0.5) : undefined));
    m.face(nac(-19.2, 10, 2.7, -4.6, 3.8), [s * 10, 0, -10], STEEL, { dark: 0.02, lit: 0.05, bias: 1, edge: R, det: louvres(0.1, 0.9, 0.12, 0.88, 5) });
    m.tube([s * 12.4, 5.2, -11], [s * 12, 6, 6], 0.6, 0.6, 6, STEEL, { lit: 0.46, bias: 0.8 });
    m.tube([s * 12, 6, 6], [s * 8, 6, 32], 0.6, 0.6, 6, STEEL, { lit: 0.46, bias: 0.8 });
    m.lines([[[s * 5, -6.6, -28], [s * 8, -8.4, -18], [s * 11, -6.6, -8]], [[s * 9, -6.4, 4], [s * 12, -8.6, 14], [s * 9, -5.4, 27]]], R, 1.1, 0.7, 0.6);
    canard(m, s, C);
    wing(m, s, C, R, b);
    fins(m, s, C, R, b);
    jet(b, m, s, C);
  }
  weapons(b, m, C, R, has);
  m.heart();
  m.paint();
}
/** the little wing by its head */
function canard(m: Solid, s: number, C: string) {
  const sec = (x: number, y: number, z0: number, z1: number, h: number): V3[] => [[s * x, y, z0], [s * x, y + h, (z0 + z1) / 2], [s * x, y, z1], [s * x, y - h, (z0 + z1) / 2]];
  skin(m, [sec(5.4, 1, -40, -29, 0.9), sec(16, 2.6, -31, -26, 0.3)], C, { dark: 0.12, lit: 0.38, bias: 0.3 }, () => seams(0.5));
}
/** a big swept wing, bent down half way out, its back edge cut into feathers */
function wing(m: Solid, s: number, C: string, R: string, b: Boss) {
  const sec = (x: number, y: number, z0: number, z1: number, h: number): V3[] => {
    const c = z0 + (z1 - z0) * 0.32;
    return [[z0, y], [c, y + h], [z1, y + h * 0.3], [z1, y - h * 0.3], [c, y - h]].map(([z, v]) => [s * x, v, z] as V3);
  };
  skin(m, [sec(9.5, 1.6, -13, 26, 3), sec(22, 2.6, -3, 28, 2.5), sec(34, 1.4, 8, 32, 1.8), sec(52, -1.6, 24, 37, 0.7)], C, { dark: 0.1, lit: 0.34 }, (i, j) =>
    j === 0 ? (i < 2 ? louvres(0.12, 0.88, 0.3, 0.8, 4) : seams(0.5)) : j === 1 ? dets(seams(0.33, 0.66), i ? piping(0.5) : louvres(0.3, 0.7, 0.4, 0.8, 4)) : j === 4 ? dets(seams(0.5), piping(0.5)) : undefined,
  );
  for (let k = 0; k < 6; k++) {
    const x0 = 13 + k * 6.4,
      y = 2.2 - Math.max(0, k - 2) * 0.75,
      z = 26.5 + k * 1.8,
      p: V3[] = [[s * x0, y, z], [s * (x0 + 6), y - 0.4, z + 1.8], [s * (x0 + 6.6), y - 0.8, z + 11 - k * 0.5], [s * (x0 + 3), y - 0.5, z + 7]];
    m.face(p, [s * x0, y - 9, z], C, { two: true, dark: 0.12, lit: 0.36, bias: 0.2, det: seams(0.5) });
  }
  m.lines([[[s * 9.6, 1.6, -13.2], [s * 22, 2.6, -3.2], [s * 34, 1.4, 7.8], [s * 52, -1.6, 23.8]]], R, 1.8, 0.8, 0.5);
  m.glow([s * 53, -1.6, 36], 2.4, s < 0 ? '#ff5a4a' : '#7dffb0', PS.calm || b.t % 1.3 < 0.65 ? 0.7 : 0.15, 1);
}
/** twin tail fins leaning out, and a tailplane drooping under each */
function fins(m: Solid, s: number, C: string, R: string, b: Boss) {
  const fin = (x: number, y: number, z0: number, z1: number): V3[] => [[s * x - 0.7, y, z0], [s * x + 0.7, y, z0], [s * x + 0.7, y, z1], [s * x - 0.7, y, z1]];
  skin(m, [fin(9.6, 3.6, 26, 45), fin(13.6, 13, 34, 48), fin(17, 22, 43, 51)], C, { dark: 0.12, lit: 0.38, bias: 0.5 }, (i, j) => (j % 2 ? (i ? seams(0.5) : dets(seams(0.35), louvres(0.45, 0.8, 0.25, 0.7, 4))) : undefined));
  m.lines([[[s * 9.6, 3.6, 25.8], [s * 17, 22, 42.8]]], R, 1.5, 0.8, 0.7);
  m.glow([s * 17, 22.6, 48], 2.2, '#ff5a4a', PS.calm || b.t % 1.3 > 0.65 ? 0.7 : 0.15, 1);
  const sec = (x: number, y: number, z0: number, z1: number, h: number): V3[] => [[s * x, y, z0], [s * x, y + h, (z0 + z1) / 2], [s * x, y, z1], [s * x, y - h, (z0 + z1) / 2]];
  skin(m, [sec(9, -0.6, 32, 47, 1), sec(23, -5, 44, 53, 0.3)], C, { dark: 0.12, lit: 0.36, bias: 0.3 }, () => dets(seams(0.5), piping(0.5)));
}
/** an engine and a lift turbine, a pair each side: they swing from straight back, to fly, to straight down, to hang in the air */
function jet(b: Boss, m: Solid, s: number, C: string) {
  const n = b.noz ?? 1,
    a = (1 - n) * 1.45,
    j = m.sub((p) => [s * CROW_JET[0] + p[0], CROW_JET[1] + p[1] * Math.cos(a) - p[2] * Math.sin(a), CROW_JET[2] + p[1] * Math.sin(a) + p[2] * Math.cos(a)]),
    flick = PS.calm ? 1 : 0.88 + 0.12 * Math.sin(b.t * 31 + s);
  j.tube([0, 0, -3], [0, 0, 4], 4.9, 5.1, 12, STEEL, { dark: 0.1, lit: 0.36, bias: 0.4 });
  j.tube([0, 0, 4], [0, 0, 11], 5, 3.9, 12, C, { dark: 0.12, lit: 0.4, bias: 0.4 });
  j.tube([0, 0, 10.8], [0, 0, 11.4], 3.5, 3.5, 12, FIRE, { dark: 0.3, lit: 0.4, bias: 0.8 });
  j.glow([0, 0, 13], 7, FIRE, 0.5 * flick, 0.4);
  j.glow([0, 0, 18 + n * 4], 5, '#ff5a2a', 0.32 * flick, 0.2);
  /* (boosting: long flames) */
  if (b.man === 'dash') for (const [z, r, a] of [[18, 9, 0.7], [28, 7, 0.55], [38, 5, 0.4]]) j.glow([0, 0, z], r, z < 20 ? '#ffe0a0' : FIRE, a * flick, 0.3);
  /* a big lift turbine slung under each intake, turning with the engines: its fan in front, its jet behind */
  const T: V3 = [s * 9.6, -9.4, -21],
    q = m.sub((p) => [T[0] + p[0], T[1] + p[1] * Math.cos(a) - p[2] * Math.sin(a), T[2] + p[1] * Math.sin(a) + p[2] * Math.cos(a)]),
    spin = PS.calm ? 0 : b.t * 9 * s;
  m.block([s * 9.6 - 1.1, s * 9.6 + 1.1, -25, -17], -9.4, [s * 9.6 - 1.3, s * 9.6 + 1.3, -24, -14], -4.6, STEEL, { bias: 0.6, lit: 0.42 }, { left: louvres(0.2, 0.8, 0.2, 0.8, 3), right: louvres(0.2, 0.8, 0.2, 0.8, 3) });
  q.tube([0, 0, -6], [0, 0, -4], 4.3, 4.6, 14, STEEL, { dark: 0.12, lit: 0.42, bias: 0.9 });
  q.tube([0, 0, -4], [0, 0, 3], 4.6, 4.2, 14, C, { dark: 0.12, lit: 0.4, bias: 0.9 });
  q.tube([0, 0, 3], [0, 0, 7.5], 4.1, 2.9, 14, STEEL, { dark: 0.12, lit: 0.42, bias: 0.9 });
  q.tube([0, 0, 7.4], [0, 0, 7.9], 2.6, 2.6, 12, FIRE, { dark: 0.3, lit: 0.4, bias: 1.2 });
  q.tube([0, 0, -7.4], [0, 0, -5.9], 0.3, 1.3, 7, look.core, { lit: 0.5, bias: 1.5 });
  q.lines(Array.from({ length: 9 }, (_, k): V3[] => {
    const u = (k / 9) * 6.2832 + spin;
    return [[Math.cos(u) * 1.2, Math.sin(u) * 1.2, -6.2], [Math.cos(u + 0.35) * 4, Math.sin(u + 0.35) * 4, -6.2]];
  }), C, 1.4, 0.8, 1.4);
  q.glow([0, 0, 9.5], 5.5, FIRE, (0.3 + 0.3 * (1 - n)) * flick, 0.6);
  if (n < 0.7) q.glow([0, 0, 14], 4.4, '#ff5a2a', 0.4 * (1 - n) * flick, 0.4);
}
function weapons(b: Boss, m: Solid, C: string, R: string, has: (i: number) => boolean) {
  for (const g of b.segs) {
    const i = g.i;
    if (!has(i)) continue;
    const [x, y, z] = CROW_POS[i],
      w = m.sub((p) => swivel(CROW_POS[i], crowYaw(b, i), crowEl(b, i), p), g.hit > 0),
      loaded = (k: number) => !((g.empty ?? 0) & (1 << k)),
      fired = (g.mf ?? 0) > 0;
    if (isCGat(i)) {
      /* a Gatling gun: in a pod under the wing, or in a turret */
      const pod = i < 2,
        k0 = pod ? 1.25 : 1,
        spin = PS.calm ? 0 : (g.spn ?? 0),
        up = i === 10 || pod ? 1 : -1;
      m.tube([x, y + up * (pod ? 8 : 4), z], [x, y, z], 1.7, 1.9, 7, STEEL, { bias: 0.7, lit: 0.42 });
      w.block([-2.2 * k0, 2.2 * k0, -3, pod ? 10 : 4], -2 * k0, [-1.5 * k0, 1.5 * k0, -2.4, pod ? 8 : 3.2], 2.1 * k0, C, { dark: 0.16, lit: 0.45, bias: UP }, { left: louvres(0.2, 0.8, 0.2, 0.75, 4), right: louvres(0.2, 0.8, 0.2, 0.75, 4), top: seams(0.5) });
      w.tube([0, 0, -4.6], [0, 0, -3], 1.8 * k0, 1.9 * k0, 8, STEEL, { lit: 0.44, bias: UP + 0.2 });
      const len = pod ? -13.6 : -10.8;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * 6.2832 + spin;
        w.tube([Math.cos(a) * 1.05 * k0, Math.sin(a) * 1.05 * k0, len], [Math.cos(a) * 1.05 * k0, Math.sin(a) * 1.05 * k0, -4.4], 0.36 * k0, 0.42 * k0, 5, STEEL, { lit: 0.5, bias: UP + 0.1 });
      }
      w.tube([0, 0, len + 2], [0, 0, len + 3], 1.65 * k0, 1.65 * k0, 8, R, { lit: 0.42, bias: UP + 0.4 });
      if (fired) w.glow([0, 0, len - 1], 3.8, '#ffc46a', 0.6, 3);
    } else if (isCBox(i)) {
      /* a missile box, on a stalk over the wing (Prime's, on its tips) */
      if (i < 4) m.tube([x, y - 7, z], [x, y - 2, z], 2.6, 2.2, 8, STEEL, { bias: 0.6, lit: 0.42 });
      w.box([-4.8, 4.8, -6, 6], -3.2, 3.2, C, { dark: 0.16, lit: 0.44, bias: UP }, { left: louvres(0.2, 0.8, 0.2, 0.8, 5), right: louvres(0.2, 0.8, 0.2, 0.8, 5), top: dets(seams(0.33, 0.66), louvres(0.36, 0.64, 0.5, 0.9, 3)), front: louvres(0.2, 0.8, 0.2, 0.8, 3) });
      for (let k = 0; k < 6; k++) {
        const [tx, ty] = boxTube(k);
        w.tube([tx, ty, -6.7], [tx, ty, -5.9], 1.25, 1.25, 8, STEEL, { lit: 0.4, bias: UP + 0.4 });
        if (loaded(k)) w.tube([tx, ty, -9.2], [tx, ty, -6.4], 0.15, 1, 6, R, { dark: 0.3, lit: 0.6, bias: UP + 0.8 });
      }
      if (fired) w.glow([0, 0, -9], 6, '#ffc46a', 0.6, 3);
    } else if (isCPod(i)) {
      /* a round rocket pod on a pylon */
      m.block([x - 0.8, x + 0.8, z - 4, z + 4], y, [x - 0.7, x + 0.7, z - 3, z + 5], y + 7, STEEL, { bias: 0.5, lit: 0.4 });
      w.tube([0, 0, -7], [0, 0, 6], 3, 3, 10, C, { dark: 0.14, lit: 0.42, bias: UP });
      w.tube([0, 0, 6], [0, 0, 9.4], 3, 1.2, 10, STEEL, { lit: 0.42, bias: UP });
      w.tube([0, 0, -4.6], [0, 0, -3.8], 3.3, 3.3, 10, R, { lit: 0.4, bias: UP + 0.2 });
      for (let k = 0; k < 7; k++) {
        const [tx, ty] = podHole(k);
        if (loaded(k)) w.tube([tx, ty, -8.6], [tx, ty, -7], 0.1, 0.72, 5, R, { dark: 0.3, lit: 0.6, bias: UP + 0.6 });
        else w.lines([Array.from({ length: 7 }, (_, q): V3 => [tx + Math.cos(q * 1.0472) * 0.7, ty + Math.sin(q * 1.0472) * 0.7, -7.1])], C, 0.9, 0.5, UP + 0.6);
      }
      if (fired) w.glow([0, 0, -9], 4.6, '#ffc46a', 0.6, 3);
    } else if (isHow(i)) {
      /* a howitzer turret, its two short barrels raised */
      m.tube([x, y - 5, z], [x, y - 2.6, z], 4.4, 4, 10, STEEL, { bias: 0.6, lit: 0.42 });
      w.block([-3.8, 3.8, -4.2, 4.2], -2.8, [-2.6, 2.6, -2.4, 3], 2.6, C, { dark: 0.16, lit: 0.45, bias: UP }, { left: louvres(0.2, 0.8, 0.2, 0.7, 3), right: louvres(0.2, 0.8, 0.2, 0.7, 3), top: seams(0.5), front: louvres(0.2, 0.8, 0.2, 0.7, 4) });
      for (const k of [-1.3, 1.3]) {
        w.tube([k, 0.4, -2.4], [k, 5.2, -8], 1.05, 0.85, 7, STEEL, { lit: 0.48, bias: UP + 0.3 });
        w.tube([k, 4.6, -7.3], [k, 5.6, -8.5], 1.3, 1.3, 7, R, { lit: 0.42, bias: UP + 0.5 });
      }
      if (fired) w.glow([0, 6, -9], 5, '#ffc46a', 0.6, 3);
    }
  }
}
