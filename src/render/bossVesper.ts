/* The Vesper: a heavy armoured tilt-rotor gunship. One solid model, so near parts hide far ones. */
import { bWorld, look } from '../game/bossShape';
import { swivel } from '../game/gunshipShape';
import { BLADE, HUB, isVPod, podTube, tilted, V_LASER, vesperEl, vesperLens, VESPER_POS, vesperYaw } from '../game/vesperShape';
import { S as PS } from '../settings';
import type { Boss, V3 } from '../types';
import { skin } from './bossGunship';
import { dets, louvres, piping, seams, Solid } from './solid';

const STEEL = '#a8937a',
  GLASS = '#5fe0ff';
/** an eight-sided slice of the hull: z, half width, bottom, top */
const slice = ([z, w, y0, y1]: number[]): V3[] => {
  const h = y1 - y0;
  return [[-w * 0.5, y0], [w * 0.5, y0], [w, y0 + h * 0.3], [w, y0 + h * 0.66], [w * 0.55, y1], [-w * 0.55, y1], [-w, y0 + h * 0.66], [-w, y0 + h * 0.3]].map(([x, y]) => [x, y, z] as V3);
};
const HULL = [
    [-40, 2.4, -5.4, -1.4],
    [-36, 5, -6.8, 1],
    [-29, 7.4, -7.4, 4.2],
    [-21, 9.6, -7.6, 6.4],
    [-7, 11, -7.8, 7],
    [8, 10.6, -7.6, 7],
    [20, 8.6, -6.6, 6.4],
    [30, 5.6, -3.4, 5.4],
    [45, 3.6, -0.6, 4.6],
  ],
  RIBS = [-18, -9, 0, 9, 18];
const wide = (z: number) => {
  const i = Math.max(0, HULL.findIndex((_, n) => n + 1 < HULL.length && z <= HULL[n + 1][0])),
    k = (z - HULL[i][0]) / (HULL[i + 1][0] - HULL[i][0]);
  return HULL[i].map((v, n) => v + (HULL[i + 1][n] - v) * k);
};
const ringAt = (r: number, y: number, n: number): V3[] => Array.from({ length: n + 1 }, (_, i) => [Math.cos((i / n) * 6.2832) * r, y, Math.sin((i / n) * 6.2832) * r]);

export function drawVesper(b: Boss, fade: number) {
  const C = look.col,
    R = look.core,
    m = new Solid((p) => bWorld(p[0], p[1], p[2], 0), false, fade),
    has = (i: number) => !!b.segs[i] && !b.segs[i].gone,
    lit = (i: number) => (b.segs[i]?.hit ?? 0) > 0,
    at = (i: number) => m.sub((p) => swivel(VESPER_POS[i], vesperYaw(b, i), vesperEl(b, i), p), lit(i));
  /* the hull: vents along its flanks, pipes under them, and armoured ribs round it */
  skin(m, HULL.map((h) => slice(h)), C, { dark: 0.1, lit: 0.3 }, (i, j) =>
    (j === 2 || j === 6) && i >= 3 && i < 6 ? louvres(0.12, 0.88, 0.16, 0.84, 5) : (j === 1 || j === 7) && i >= 2 && i < 7 ? dets(piping(0.4), seams(0.5)) : j === 4 ? undefined : seams(0.5),
  );
  for (const z of RIBS) {
    const [, w, y0, y1] = wide(z);
    skin(m, [slice([z - 0.9, w + 0.8, y0 - 0.7, y1 + 0.7]), slice([z + 0.9, w + 0.8, y0 - 0.7, y1 + 0.7])], STEEL, { dark: 0.13, lit: 0.4, bias: 0.4 });
  }
  /* the cockpit: a raked canopy, a sensor ball under the nose, and an aerial */
  m.block([-5, 5, -34, -19], 2.4, [-3, 3, -26, -20], 9, GLASS, { dark: 0.15, lit: 0.42, bias: 0.8 }, { left: seams(0.4, 0.75), right: seams(0.4, 0.75), back: seams(0.33, 0.66) });
  m.tube([0, -6.4, -38], [0, -6.4, -31], 1.4, 2.6, 8, STEEL, { lit: 0.42, bias: 0.6 });
  m.lines([[[-3.4, -3, -39.4], [3.4, -3, -39.4]]], R, 3.4, 1, 1.6);
  m.lines([[[0, 9, -20], [0, 15, -17]]], STEEL, 1.2, 0.8, 0.8);
  spine(b, m, C, R);
  for (const s of [-1, 1]) {
    wing(m, s, C);
    rotor(b, m, s, C, R);
    /* pipes from its back out along the wing, with collars, and fuel lines under the hull */
    const run: V3[] = [[s * 5, 9, 12], [s * 9, 10, 4], [s * 19, 7.8, 5.6], [s * 36, 6.4, 4]];
    for (let k = 0; k < 3; k++) {
      m.tube(run[k], run[k + 1], 0.62, 0.62, 6, STEEL, { lit: 0.46, bias: 1 });
      m.tube(run[k + 1].map((v, n) => v + (run[k][n] - v) * 0.06) as V3, run[k + 1], 1.05, 1.05, 6, C, { lit: 0.5, bias: 1.2 });
    }
    m.tube([s * 7.4, -7.2, -15], [s * 8.4, -8.2, 0], 0.7, 0.7, 6, STEEL, { lit: 0.42, bias: 0.6 });
    m.tube([s * 8.4, -8.2, 0], [s * 6, -6.8, 17], 0.7, 0.7, 6, STEEL, { lit: 0.42, bias: 0.6 });
    m.lines([[[s * 8.8, -7.6, -6], [s * 13, -8.8, -4], [s * 19, -5.6, -2]], [[s * 8.8, -7.6, 2], [s * 14, -9.4, 2], [s * 20, -5.6, 1]]], R, 1.1, 0.7, 0.6);
  }
  tail(b, m, C);
  /* the rotary guns on the wings, and Prime's under the tail */
  for (const i of [0, 1, 2, 3, 4, 5, 11]) {
    if (!has(i)) continue;
    const [x, y, z] = VESPER_POS[i],
      w = at(i),
      spin = PS.calm ? 0 : (b.segs[i].spn ?? 0);
    m.tube([x, y + (i === 11 ? 5 : -4.4), z], [x, y, z], 1.7, 1.4, 7, STEEL, { bias: 0.8, lit: 0.42 });
    w.block([-2.1, 2.1, -2.8, 4], -1.9, [-1.5, 1.5, -2.4, 3.2], 2.1, C, { dark: 0.16, lit: 0.46, bias: 1.4 }, { left: louvres(0.25, 0.75, 0.2, 0.75, 3), right: louvres(0.25, 0.75, 0.2, 0.75, 3), top: seams(0.5) });
    w.tube([0, 0, -4.4], [0, 0, -2.8], 1.7, 1.8, 8, STEEL, { lit: 0.44, bias: 1.6 });
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * 6.2832 + spin;
      w.tube([Math.cos(a) * 1, Math.sin(a) * 1, -12.6], [Math.cos(a) * 1, Math.sin(a) * 1, -4.2], 0.36, 0.42, 5, STEEL, { lit: 0.5, bias: 1.5 });
    }
    w.tube([0, 0, -10.8], [0, 0, -10], 1.6, 1.6, 8, R, { lit: 0.4, bias: 1.8 });
    if ((b.segs[i].mf ?? 0) > 0) w.glow([0, 0, -13.6], 3.6, '#ffc46a', 0.6, 3);
  }
  /* the missile launchers, noses showing until they're fired */
  for (let i = 6; i < b.segs.length; i++) {
    if (!has(i) || !isVPod(i)) continue;
    const s = i > 8 ? 0.72 : 1,
      [x, y, z] = VESPER_POS[i],
      w = at(i);
    m.block([x - 1.3, x + 1.3, z - 4 * s, z + 4 * s], i > 8 ? y - 5 : y, [x - 1.1, x + 1.1, z - 3 * s, z + 3 * s], i > 8 ? y : y + 7, STEEL, { bias: 0.6, lit: 0.42 });
    w.box([-5.2 * s, 5.2 * s, -7.4 * s, 7.4 * s], -3.5 * s, 3.5 * s, C, { dark: 0.16, lit: 0.44, bias: 1.4 }, { left: louvres(0.2, 0.8, 0.2, 0.8, 5), right: louvres(0.2, 0.8, 0.2, 0.8, 5), top: dets(seams(0.3, 0.7), louvres(0.36, 0.64, 0.5, 0.9, 3)), front: louvres(0.2, 0.8, 0.2, 0.8, 3) });
    for (let k = 0; k < 6; k++) {
      const [tx, ty] = podTube(i, k);
      w.tube([tx, ty, -8 * s], [tx, ty, -7.2 * s], 1.4 * s, 1.4 * s, 8, STEEL, { lit: 0.4, bias: 1.8 });
      if (!((b.segs[i].empty ?? 0) & (1 << k))) w.tube([tx, ty, -10.6 * s], [tx, ty, -7.8 * s], 0.15, 1.15 * s, 6, R, { dark: 0.3, lit: 0.6, bias: 2.2 });
    }
    if ((b.segs[i].mf ?? 0) > 0) w.glow([0, 0, -10], 6, '#ffc46a', 0.6, 3);
  }
  /* the laser cannon slung under its belly */
  if (has(V_LASER)) {
    const w = at(V_LASER),
      hot = b.lz === 'aim' ? Math.min(1, (b.lzT ?? 0) / 1.8) : b.lz === 'fire' ? 1 : 0;
    m.tube([0, -7, -8], [0, -9, -8], 4, 3.2, 9, STEEL, { bias: 0.6, lit: 0.42 });
    w.block([-3.6, 3.6, -7, 8], -2.4, [-2.8, 2.8, -6, 6.6], 2.2, C, { dark: 0.16, lit: 0.45, bias: 1 }, { left: louvres(0.2, 0.8, 0.2, 0.8, 6), right: louvres(0.2, 0.8, 0.2, 0.8, 6), front: seams(0.5) });
    w.tube([0, -0.4, -20], [0, -0.4, -6.6], 1.7, 2.3, 9, STEEL, { lit: 0.46, bias: 1.4 });
    for (const z of [-10, -14, -18]) w.tube([0, -0.4, z - 0.7], [0, -0.4, z + 0.7], 2.8, 2.8, 9, R, { dark: 0.12 + hot * 0.3, lit: 0.4 + hot * 0.4, bias: 1.8 });
    if (hot > 0) m.glow(vesperLens(b), 4 + hot * 6, R, 0.25 + hot * 0.4, 3);
  }
  m.heart();
  m.paint();
}
/** the armoured spine down its back, and the two cowls that slide apart as its reactor rises */
function spine(b: Boss, m: Solid, C: string, R: string) {
  m.block([-4.6, 4.6, -18, 1], 6.4, [-3, 3, -14, 0], 10.4, C, { dark: 0.13, lit: 0.36, bias: 0.6 }, { top: louvres(0.15, 0.85, 0.2, 0.85, 7), left: seams(0.4), right: seams(0.4) });
  m.block([-4.2, 4.2, 17, 29], 5.4, [-2.6, 2.6, 18, 27], 9, C, { dark: 0.13, lit: 0.36, bias: 0.6 }, { top: louvres(0.15, 0.85, 0.15, 0.85, 5) });
  for (const s of [-1, 1]) {
    const o = s * b.open * 6.4,
      x0 = Math.min(0, s * 5) + o,
      x1 = Math.max(0, s * 5) + o,
      t0 = Math.min(0, s * 3.4) + o,
      t1 = Math.max(0, s * 3.4) + o;
    m.block([x0, x1, 1.6, 16.4], 6.4 + b.open * 0.6, [t0, t1, 2.6, 15.4], 11.4 - b.open * 1.4, C, { dark: 0.15, lit: 0.4, bias: 0.8 }, { [s < 0 ? 'left' : 'right']: louvres(0.12, 0.88, 0.2, 0.8, 4), top: seams(0.33, 0.66) });
    m.lines([[[s * 6 + o * 0.2, 7.6, 1], [s * 6 + o * 0.2, 7.6, 17]]], R, 1.6, 0.8, 0.9);
  }
  if (b.open > 0.05) for (const [x, z] of [[-3, 5.6], [3, 5.6], [3, 12.4], [-3, 12.4]]) m.tube([x, 6, z], [x, 6 + b.open * 6, z], 0.8, 0.8, 6, STEEL, { lit: 0.46, bias: 0.7 });
}
/** a swept wing: thick at the root, with vents along its front edge and flaps behind */
function wing(m: Solid, s: number, C: string) {
  const sec = (x: number, z0: number, z1: number, h: number, y: number): V3[] => {
      const c = z0 + (z1 - z0) * 0.35;
      return [[z0, y], [c, y + h], [z1 - 2, y + h * 0.5], [z1, y - h * 0.3], [z1 - 3, y - h * 0.8], [c, y - h]].map(([z, v]) => [s * x, v, z] as V3);
    },
    rs = [sec(9, -12.6, 11.6, 3.7, 3.2), sec(20, -11, 10, 3.2, 3.5), sec(32, -9.4, 8.4, 2.8, 3.8), sec(41, -8, 7, 2.5, 4)];
  skin(m, rs, C, { dark: 0.11, lit: 0.33 }, (_, j) => (j === 1 ? seams(0.3, 0.7) : j === 0 ? louvres(0.15, 0.85, 0.3, 0.8, 4) : j === 5 ? dets(seams(0.5), piping(0.4)) : seams(0.5)));
  for (const x of [15, 23, 31]) m.box([s * x - 2.4, s * x + 2.4, -7, 3], 5.6, 7, STEEL, { bias: 0.6, lit: 0.4 });
}
/** a wing-tip rotor in its housing, tipping forward as it means to fly */
function rotor(b: Boss, m: Solid, s: number, C: string, R: string) {
  const a = b.tlt ?? 0,
    n = m.sub((p) => tilted(s, a, p)),
    turn = PS.calm ? 0.4 : b.t * (3 + 2.4 * a) * s,
    round = (r: number, y: number): V3[] => Array.from({ length: 10 }, (_, k) => [Math.cos(k * 0.6283) * r, y, Math.sin(k * 0.6283) * r]);
  /* the joint it tips about */
  m.tube([s * 39.4, 4, -1], [s * 50.4, 4, -1], 4, 3.4, 10, STEEL, { dark: 0.14, lit: 0.42, bias: 0.8 });
  skin(n, [round(4.4, -11), round(5.6, -7), round(5.8, 3), round(4.8, 8), round(3, 10.4)], C, { dark: 0.12, lit: 0.36 }, (i, j) => (i === 1 && j % 2 ? louvres(0.18, 0.82, 0.2, 0.8, 5) : i === 2 ? seams(0.5) : undefined));
  for (const y of [-6.4, 2.6]) n.tube([0, y - 0.6, 0], [0, y + 0.6, 0], 6.4, 6.4, 10, STEEL, { lit: 0.42, bias: 0.6 });
  n.glow([0, -11.6, 0], 6, '#ff9a4a', 0.45, 0);
  n.tube([0, 10, 0], [0, HUB, 0], 1.8, 1.8, 8, STEEL, { lit: 0.44, bias: 0.8 });
  n.tube([0, HUB - 0.6, 0], [0, HUB + 3.4, 0], 3.3, 0.8, 8, R, { lit: 0.46, bias: 1.2 });
  for (let k = 0; k < 3; k++) {
    const q = turn + k * 2.0944,
      p = (r: number, d: number, y: number): V3 => [Math.cos(q + d) * r, y, Math.sin(q + d) * r];
    n.face([p(3, -0.5, HUB - 0.3), p(9, -0.17, HUB + 0.6), p(BLADE, -0.05, HUB + 0.9), p(BLADE, 0.06, HUB + 0.1), p(9, 0.2, HUB - 0.4), p(3, 0.5, HUB - 0.3)], [0, 0, 0], C, { two: true, lit: 0.36, a: 0.9 });
    n.lines([[p(BLADE - 3, -0.05, HUB + 0.8), p(BLADE - 3, 0.06, HUB + 0.2)]], R, 1.8, 0.9, 0.6);
  }
  n.lines([ringAt(BLADE + 0.8, HUB + 0.4, 36)], C, 1, 0.32);
}
/** the tail: a wide tailplane, and a leaning fin at each end */
function tail(b: Boss, m: Solid, C: string) {
  const plane = (x: number, z0: number, z1: number, h: number): V3[] => [[x, 2.4, z0], [x, 2.4 + h, (z0 + z1) / 2], [x, 2.4, z1], [x, 2.4 - h, (z0 + z1) / 2]];
  skin(m, [plane(-19, 37, 46, 0.8), plane(-3, 34, 48, 1.7), plane(3, 34, 48, 1.7), plane(19, 37, 46, 0.8)], C, { dark: 0.12, lit: 0.36, bias: 0.3 }, () => seams(0.5));
  for (const s of [-1, 1]) {
    const fin = (y: number, x: number, z0: number, z1: number): V3[] => [[s * x - 0.7, y, z0], [s * x + 0.7, y, z0], [s * x + 0.7, y, z1], [s * x - 0.7, y, z1]];
    skin(m, [fin(-3, 17.4, 39, 48), fin(3, 18, 36, 48), fin(19, 20.4, 44, 51)], C, { dark: 0.12, lit: 0.37, bias: 0.5 }, (i, j) => (i && j % 2 ? dets(seams(0.4), louvres(0.3, 0.7, 0.12, 0.34, 3)) : undefined));
    m.glow([s * 20.4, 19.6, 47], 2.6, '#ff5a4a', PS.calm || b.t % 1.4 < 0.7 ? 0.7 : 0.15, 1);
  }
}
