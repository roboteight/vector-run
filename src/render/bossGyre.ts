/* The Gyre: an armoured ball that rolls, and opens into a six-legged walker. One solid model, so near parts hide far ones. */
import { bWorld, look } from '../game/bossShape';
import { swivel } from '../game/gunshipShape';
import { BALL, gLegAt, gyreEl, gyrePos, gyreYaw, isGat, isGPod, legsOut, onTop, plates, podsUp } from '../game/gyreShape';
import { S as PS } from '../settings';
import type { Boss, V3 } from '../types';
import { skin } from './bossGunship';
import { dets, louvres, piping, seams, Solid, type Det } from './solid';

const STEEL = '#a89a78',
  BURNT = '#7a5a4a',
  N = 12,
  RAD = Math.PI / 180;
const ball = (lat: number, lon: number, r: number): V3 => [Math.sin(lon) * Math.cos(lat) * r, Math.sin(lat) * r, Math.cos(lon) * Math.cos(lat) * r];
const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** round, in a flat plate: a ring of n points at height y */
const disc = (r: number, y: number, n = N): V3[] => Array.from({ length: n }, (_, i) => [Math.sin(((i + 0.5) / n) * 6.2832) * r, y, Math.cos(((i + 0.5) / n) * 6.2832) * r]);

/** half the ball (up: 1 the top, -1 the bottom): three rows of plates that slide over one another toward its waist */
function shell(m: Solid, up: 1 | -1, o: number, C: string, R: string) {
  const row = 84 / 3;
  for (let k = 2; k >= 0; k--) {
    const a = (6 + k * (row + (3.2 - row) * o)) * RAD,
      z = a + row * RAD,
      r = BALL - k * 1.1 * o;
    for (let j = 0; j < N; j++) {
      const p = (j / N) * 6.2832,
        q = ((j + 1) / N) * 6.2832,
        pts: V3[] = [ball(a * up, p, r), ball(a * up, q, r), ball(z * up, q, r), ball(z * up, p, r)],
        /* (every plate has something on it: vents, a hatch, pipes; every third has a lit slot, so you can see it turn) */
        det: Det | undefined =
          k === 2 ? seams(0.5) : (j + k) % 3 === 0 ? dets(louvres(0.2, 0.8, 0.22, 0.78, 5)) : (j + k) % 3 === 1 ? dets(piping(0.35), seams(0.5)) : louvres(0.16, 0.84, 0.16, 0.84, 1);
      m.face(pts, [0, 0, 0], C, { dark: 0.09, lit: 0.3, det, bias: (2 - k) * o });
      if (j % 3 === 0 && (k < 2 || o < 0.5)) {
        const c = (u: number): V3 => mix(mix(pts[0], pts[1], 0.5), mix(pts[3], pts[2], 0.5), u).map((v) => v * 1.012) as V3;
        m.lines([[c(0.12), c(0.88)]], R, 2.6, 0.9, 1.5);
      }
    }
  }
}
/** a Gatling gun on its mount: six barrels, a drum, and a belt box */
function gatling(w: Solid, C: string, R: string, spin: number, flash: boolean) {
  w.box([-3.4, 3.4, -4, 5], -3.4, 3.4, C, { dark: 0.15, lit: 0.44, bias: 2 }, { left: louvres(0.2, 0.8, 0.2, 0.8, 4), right: louvres(0.2, 0.8, 0.2, 0.8, 4), top: seams(0.33, 0.66), back: louvres(0.2, 0.8, 0.2, 0.8, 3) });
  w.tube([0, 0, -6.4], [0, 0, -4], 3, 3.2, 10, STEEL, { lit: 0.44, bias: 2.4 });
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * 6.2832 + spin,
      x = Math.cos(a) * 1.9,
      y = Math.sin(a) * 1.9;
    w.tube([x, y, -13.6], [x, y, -6], 0.62, 0.7, 6, STEEL, { lit: 0.5, bias: 2.2 });
  }
  w.tube([0, 0, -11.6], [0, 0, -10.6], 2.8, 2.8, 10, R, { lit: 0.4, bias: 2.6 });
  if (flash) w.glow([0, 0, -15], 5, '#ffc46a', 0.6, 4);
}

export function drawGyre(b: Boss, fade: number) {
  const C = look.col,
    R = look.core,
    m = new Solid((p) => bWorld(p[0], p[1], p[2], 0), false, fade),
    o = plates(b),
    up = podsUp(b),
    lg = legsOut(b),
    has = (i: number) => !!b.segs[i] && !b.segs[i].gone,
    lit = (i: number) => (b.segs[i]?.hit ?? 0) > 0,
    c = Math.cos(b.rla ?? 0),
    s = Math.sin(b.rla ?? 0),
    /* the ball turns about its axle; open, only its top half turns, the other way about */
    rolled = m.sub((p) => [p[0], p[1] * c + p[2] * s, -p[1] * s + p[2] * c]),
    top = o > 0.02 ? m.sub((p) => onTop(b, p)) : rolled;
  shell(rolled, -1, o, C, R);
  shell(top, 1, o, C, R);
  /* the belt round its waist, with a toothed ring for the top half to turn on */
  const belt = (y: number, r: number) => disc(r, y, 24);
  skin(rolled, [belt(-3, BALL + 0.4), belt(3, BALL + 0.4)], STEEL, { dark: 0.12, lit: 0.34, bias: 0.6 }, (_, j) => (j % 2 ? louvres(0.2, 0.8, 0.2, 0.8, 3) : seams(0.5)));
  /* its axle: a hub at each end, always level */
  for (const q of [-1, 1]) {
    const h = m.sub((p) => onTop(b, p)),
      x = q * (BALL + 1 + o * 4);
    h.tube([q * (BALL - 3), 0, 0], [x, 0, 0], 6.4, 5.4, 12, STEEL, { dark: 0.14, lit: 0.42, bias: 1.4 });
    h.lines([Array.from({ length: 13 }, (_, k): V3 => [x + q * 0.1, Math.cos((k / 12) * 6.2832) * 4.2, Math.sin((k / 12) * 6.2832) * 4.2])], R, 1.6, 0.9, 2);
  }
  for (const i of [8, 9])
    if (has(i)) gatling(m.sub((p) => swivel(gyrePos(i, b), gyreYaw(b, i), gyreEl(b, i), p), lit(i)), C, R, PS.calm ? 0 : (b.segs[i].spn ?? 0), (b.segs[i].mf ?? 0) > 0);
  if (o > 0.05) inside(b, m, top, C, R, o);
  if (lg > 0.04) legs(b, m, C, R, lg);
  if (up > 0.08)
    for (let i = 6; i < b.segs.length; i++) {
      if (!has(i) || isGat(i)) continue;
      const at = gyrePos(i, b),
        w = m.sub((p) => swivel(at, gyreYaw(b, i), isGPod(i) ? gyreEl(b, i) : 0.7, p), lit(i));
      m.tube([at[0], 9, at[2]], [at[0], at[1] - 3, at[2]], 3.6, 2.8, 9, STEEL, { bias: 1.4, lit: 0.42 });
      if (isGPod(i)) {
        /* (its base: a toothed ring that turns with it, on the platform that turns under it) */
        const base = m.sub((p) => swivel([at[0], at[1] - 7.4, at[2]], gyreYaw(b, i), 0, p), lit(i));
        base.tube([0, -1, 0], [0, 0.8, 0], 5.6, 5.2, 12, C, { dark: 0.14, lit: 0.42, bias: 1.5, det: seams(0.5) });
        base.box([-6.7, 6.7, -1.7, 1.7], 0.8, 2.2, STEEL, { lit: 0.44, bias: 1.7 }, { top: louvres(0.1, 0.9, 0.2, 0.8, 1) });
        base.box([-1.1, 1.1, -5.4, -3.4], -0.2, 1.4, R, { dark: 0.3, lit: 0.44, bias: 1.8 });
        /* a turret of six: cheeks either side, vents, and the missiles' noses showing until they're fired */
        for (const q of [-1, 1]) w.block([q * 6 - 0.7, q * 6 + 0.7, -2.6, 3], -5.6, [q * 6 - 0.7, q * 6 + 0.7, -1.4, 1.8], 2.4, STEEL, { bias: 2 });
        w.box([-5.3, 5.3, -6.4, 7], -4.2, 4.2, C, { dark: 0.16, lit: 0.46, bias: 2.4 }, { left: louvres(0.2, 0.8, 0.2, 0.8, 5), right: louvres(0.2, 0.8, 0.2, 0.8, 5), top: dets(seams(0.3, 0.7), louvres(0.36, 0.64, 0.5, 0.9, 3)), front: louvres(0.15, 0.85, 0.2, 0.8, 3) });
        for (let k = 0; k < 6; k++) {
          const x = ((k % 3) - 1) * 3.2,
            y = (Math.floor(k / 3) - 0.5) * 3.8;
          w.tube([x, y, -7.4], [x, y, -6.2], 1.5, 1.5, 8, STEEL, { lit: 0.4, bias: 2.8 });
          if (!((b.segs[i].empty ?? 0) & (1 << k))) w.tube([x, y, -9.6], [x, y, -7.2], 0.15, 1.2, 7, R, { dark: 0.3, lit: 0.6, bias: 3.2 });
        }
      } else {
        w.block([-4, 4, -3.4, 3.8], -3, [-3, 3, -2.6, 3], 3, C, { dark: 0.15, lit: 0.44, bias: 1.8 }, { left: louvres(0.3, 0.7, 0.2, 0.7, 3), right: louvres(0.3, 0.7, 0.2, 0.7, 3) });
        for (const x of [-1.7, 1.7]) w.tube([x, 0, -7], [x, 0, -2.6], 1.5, 1.6, 8, STEEL, { lit: 0.48, bias: 2.2 });
      }
      if ((b.segs[i].mf ?? 0) > 0) w.glow([0, 0, -9], 6, '#ffc46a', 0.6, 4);
    }
  m.heart();
  m.paint();
}
/** what its plates uncover: the deck on top, the turning ring beneath, pipes and wires */
function inside(b: Boss, m: Solid, top: Solid, C: string, R: string, o: number) {
  const y = 9;
  top.face(disc(22, y, 18), [0, 0, 0], C, { dark: 0.08, lit: 0.2 });
  top.lines([[...disc(17, y + 0.2, 18), disc(17, y + 0.2, 18)[0]]], STEEL, 1, 0.7, 0.5);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * 6.2832 + 0.2;
    top.lines([[[Math.sin(a) * 9, y + 0.2, Math.cos(a) * 9], [Math.sin(a) * 21, y + 0.2, Math.cos(a) * 21]]], C, 1, 0.5, 0.5);
  }
  /* (vent stacks and an aerial at the back) */
  for (const x of [-5, 0, 5]) top.tube([x, y, 16], [x, y + 5 * o + 0.1, 17], 1.4, 1.2, 7, STEEL, { lit: 0.42, bias: 0.8 });
  top.lines([[[9, y, 15], [9, y + 17 * o, 16]]], STEEL, 1.2, 0.9, 0.8);
  /* the visor along its front */
  top.box([-9, 9, -BALL - 1.4, -BALL + 2], -1.6, 3.6, STEEL, { dark: 0.14, lit: 0.4, bias: 1.2 }, { back: seams(0.5) });
  top.lines([[[-7.6, 1, -BALL - 1.7], [7.6, 1, -BALL - 1.7]]], R, 4, 1, 2.4);
  /* below: the ring it turns on, over the block the legs are hung from */
  m.tube([0, -19, 0], [0, -14, 0], 13, 17, 14, STEEL, { dark: 0.1, lit: 0.34 });
  m.tube([0, -23, 0], [0, -19, 0], 7, 11, 12, C, { dark: 0.1, lit: 0.34 });
  m.glow([0, -23.6, 0], 7 * o, R, 0.35, 0);
  /* wires hung between the waist and the hips */
  for (let i = 0; i < 6; i++) {
    const { hip } = gLegAt(b, i),
      a = Math.atan2(hip[0], hip[2]) + 0.42,
      p: V3 = [Math.sin(a) * 20, -13, Math.cos(a) * 20];
    m.lines([[p, mix(p, hip, 0.3), mix(p, hip, 0.65), hip].map((q, k) => [q[0], q[1] - [0, 5, 5.5, 0][k] * o, q[2]] as V3)], R, 1.1, 0.7);
  }
  /* the column its reactor rides up on */
  if (b.open > 0.05) for (const [x, z] of [[-4, -4], [4, -4], [4, 4], [-4, 4]]) top.tube([x, y, z], [x, 9 + b.open * 17, z], 0.9, 0.9, 6, STEEL, { lit: 0.46, bias: 0.6 });
}
/** its six legs, made as the Widow's are */
function legs(b: Boss, m: Solid, C: string, R: string, k: number) {
  for (let i = 0; i < 6; i++) {
    const { hip, root, knee, ankle, foot, side } = gLegAt(b, i),
      z = 0.35 + 0.65 * k,
      off = (p: V3, d: number): V3 => [p[0] + side[0] * d, p[1], p[2] + side[2] * d],
      hinge = (p: V3, r: number, w: number) => {
        m.tube(off(p, -w * z), off(p, w * z), r * z, r * z, 9, STEEL, { dark: 0.16, lit: 0.44, bias: 1 });
        m.tube(off(p, (-w - 1.1) * z), off(p, (w + 1.1) * z), r * 0.42 * z, r * 0.42 * z, 6, C, { lit: 0.5, bias: 0.8 });
      };
    m.tube([hip[0] * 0.7, hip[1], hip[2] * 0.7], hip, 5 * z, 4.6 * z, 8, STEEL, { lit: 0.38 });
    m.tube(hip, root, 4 * z, 3.6 * z, 8, C, { dark: 0.12, lit: 0.36 });
    hinge(root, 4.2, 4);
    if (b.segs[i]?.gone) {
      m.tube(root, mix(root, knee, 0.35), 3.4, 2.4, 7, BURNT);
      m.glow(mix(root, knee, 0.35), 5, '#ff9a4a', 0.45, 1);
      continue;
    }
    m.tube(mix(root, knee, 0.06), mix(root, knee, 0.88), 3.5 * z, 3 * z, 8, C, { dark: 0.1, lit: 0.34, det: seams(0.5) });
    m.tube(mix(root, knee, 0.26), mix(root, knee, 0.7), 4.6 * z, 4.1 * z, 8, C, { dark: 0.14, lit: 0.38, bias: 0.4, det: louvres(0.2, 0.8, 0.3, 0.7, 2) });
    m.tube(mix(knee, ankle, 0.08), mix(knee, ankle, 0.94), 3.3 * z, 2.2 * z, 7, C, { dark: 0.11, lit: 0.35, det: seams(0.5) });
    m.tube(mix(knee, ankle, 0.24), mix(knee, ankle, 0.58), 4 * z, 3.4 * z, 7, C, { dark: 0.14, lit: 0.38, bias: 0.4 });
    hinge(ankle, 3, 2.8);
    m.tube(ankle, mix(ankle, foot, 0.6), 2.5 * z, 1.9 * z, 7, C, { dark: 0.14, lit: 0.38 });
    m.tube(mix(ankle, foot, 0.6), foot, 1.9 * z, 0.4, 5, STEEL, { lit: 0.46 });
    /* rams along the thigh and the shin */
    m.lines([-3.2, 3.2].flatMap((d) => [[off(mix(root, knee, 0.1), d * z), off(mix(root, knee, 0.8), d * z)], [off(mix(knee, ankle, 0.5), d * z), off(mix(ankle, foot, 0.3), d * z)]]), STEEL, 1.4, 0.7);
    /* the armoured cap on the knee: what you shoot */
    const w = m.sub((p) => [knee[0] + p[0] * z, knee[1] + p[1] * z, knee[2] + p[2] * z], (b.segs[i]?.hit ?? 0) > 0),
      cap = (r: number, y: number): V3[] => Array.from({ length: 8 }, (_, q) => [Math.cos(q * 0.7854 + 0.39) * r, y, Math.sin(q * 0.7854 + 0.39) * r]);
    skin(w, [cap(3.4, -4.6), cap(5.1, -2.2), cap(5.3, 0.8), cap(4, 3.8), cap(1.5, 5.4)], R, { dark: 0.2, lit: 0.42, bias: 2 });
  }
}
