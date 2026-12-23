/* The Widow: a giant armoured spider, weapons on a canopy over its back and a laser under its belly. One solid model, so
   near parts hide far ones; the legs already shot off lie where they fell. */
import { bWorld, look } from '../game/bossShape';
import { swivel } from '../game/gunshipShape';
import { DECK, legAt, spiderEl, spiderLens, spiderPos, spiderYaw } from '../game/spiderShape';
import { G } from '../state';
import type { Boss, V3 } from '../types';
import { skin } from './bossGunship';
import { dets, louvres, piping, seams, Solid } from './solid';

const STEEL = '#8f86ad';
/** its body along its length: z, half width, bottom, top */
const FRONT: [number, number, number, number][] = [
    [-32, 5, -5, 5],
    [-27, 9, -8, 9],
    [-16, 12, -10, 12.5],
    [4, 12.5, -10, 13],
    [13, 7, -5, 10],
  ],
  TAIL: [number, number, number, number][] = [
    [11, 6, -4, 10],
    [18, 13, -9, 18],
    [30, 17, -11, 23],
    [42, 14, -8, 21],
    [51, 7, -1, 15],
  ];
const oval = ([z, w, y0, y1]: [number, number, number, number]): V3[] =>
  Array.from({ length: 10 }, (_, i) => {
    const a = ((i + 0.5) / 10) * 6.283;
    return [Math.cos(a) * w, (y0 + y1) / 2 + (Math.sin(a) * (y1 - y0)) / 2, z];
  });
const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

export function drawSpider(b: Boss, fade: number) {
  const C = look.col,
    R = look.core,
    m = new Solid((p) => bWorld(p[0], p[1], p[2], 0), false, fade),
    has = (i: number) => !b.segs[i].gone,
    lit = (i: number) => b.segs[i].hit > 0;
  skin(m, FRONT.map(oval), C, { dark: 0.1, lit: 0.3 }, (i, j) => (i === 2 && (j === 0 || j === 4 || j === 9 || j === 5) ? dets(louvres(0.2, 0.8, 0.2, 0.8, 4)) : i === 1 ? seams(0.5) : undefined));
  skin(m, TAIL.map(oval), C, { dark: 0.09, lit: 0.3 }, (i, j) => (i === 1 || i === 2 ? (j % 2 ? seams(0.33, 0.66) : piping(0.5)) : undefined));
  /* the hourglass on its belly and its back */
  for (const [y, z] of [[-11.4, 30], [23.4, 30]]) m.lines([[[-4, y, z - 7], [4, y, z - 7], [-4, y, z + 7], [4, y, z + 7], [-4, y, z - 7]]], R, 2, 0.9, 1);
  /* doors over the reactor in its tail: they swing up and down */
  for (const s of [-1, 1]) {
    const o = b.open * 9;
    m.block([-6.5, 6.5, 50, 54 - b.open], s > 0 ? 8 + o : -1 - o, [-5, 5, 50, 55.5 - b.open], s > 0 ? 15 + o * 0.7 : 8 - o, C, { dark: 0.15, lit: 0.4, bias: 0.6 }, { front: louvres(0.15, 0.85, 0.2, 0.8, 3) });
  }
  /* eight eyes, and jaws */
  for (let i = 0; i < 8; i++) {
    const s = i % 2 ? 1 : -1,
      k = i >> 1,
      p: V3 = [s * [1.6, 4.4, 2.6, 6.6][k], [1, 2.4, 4.8, 5.6][k], [-32.6, -31, -30.8, -28][k]],
      r = [1.3, 1, 0.9, 0.8][k];
    m.tube([p[0], p[1], p[2] - r], [p[0], p[1], p[2] + r], r * 0.6, r, 6, R, { dark: 0.4, lit: 0.6, bias: 0.6 });
  }
  for (const s of [-1, 1]) {
    m.tube([s * 3.4, -2, -30], [s * 4.4, -6, -37], 2.2, 1.7, 6, C, { lit: 0.38 });
    m.tube([s * 4.4, -6, -37], [s * 1.8, -12, -36], 1.5, 0.2, 5, R, { lit: 0.5 });
  }
  /* legs: the thigh, the armoured knee you shoot, and the long shin down to a claw */
  for (let i = 0; i < 8; i++) {
    const { hip, knee, foot } = legAt(b, i);
    m.tube([hip[0] * 0.8, hip[1], hip[2]], hip, 4.6, 4.2, 8, STEEL, { lit: 0.36 });
    if (!has(i)) {
      /* (a torn stump) */
      const st = mix(hip, knee, 0.35);
      m.tube(hip, st, 3.6, 2.6, 7, C);
      m.glow(st, 5, '#ff9a4a', 0.45, 1);
      continue;
    }
    m.tube(hip, mix(hip, knee, 0.86), 3.8, 3, 8, C, { dark: 0.1, lit: 0.34 });
    m.tube(mix(hip, knee, 0.25), mix(hip, knee, 0.62), 4.6, 4.2, 8, C, { dark: 0.14, lit: 0.38, bias: 0.4 });
    const a1 = mix(knee, foot, 0.08),
      a2 = mix(knee, foot, 0.5),
      a3 = mix(knee, foot, 0.9);
    m.tube(a1, a2, 3.2, 2.5, 7, C, { dark: 0.1, lit: 0.34 });
    m.tube(a2, a3, 2.9, 1.6, 7, C, { dark: 0.12, lit: 0.36 });
    m.tube(a3, foot, 1.8, 0.4, 5, STEEL, { lit: 0.45 });
    /* a ram along the shin */
    m.lines([[mix(knee, foot, 0.12), mix(knee, foot, 0.45)].map((p) => [p[0], p[1], p[2] - 4] as V3)], STEEL, 1.4, 0.7);
    /* (a rounded cap over the joint, with a collar round it) */
    const w = m.sub((p) => [knee[0] + p[0], knee[1] + p[1], knee[2] + p[2]], lit(i)),
      cap = (r: number, y: number): V3[] => Array.from({ length: 8 }, (_, k) => [Math.cos(k * 0.7854 + 0.39) * r, y, Math.sin(k * 0.7854 + 0.39) * r]);
    skin(w, [cap(3.6, -5), cap(5.4, -2.4), cap(5.6, 0.8), cap(4.2, 4), cap(1.6, 5.8)], R, { dark: 0.2, lit: 0.42, bias: 2 });
  }
  /* the canopy: an armoured deck held over its back on struts */
  for (const [x, z] of [[-9, -11], [9, -11], [-9, 9], [9, 9]]) m.tube([x, 9, z], [x * 1.3, DECK - 1, z], 1.1, 1.1, 6, STEEL);
  m.block([-20, 20, -17, 19], DECK - 1.4, [-18, 18, -15, 17], DECK, C, { dark: 0.13, lit: 0.36, bias: 0.4 }, { top: seams(0.25, 0.5, 0.75), left: seams(0.33, 0.66), right: seams(0.33, 0.66), back: seams(0.25, 0.5, 0.75) });
  for (const i of [8, 9, 10, 11]) {
    if (!has(i)) continue;
    const o = spiderPos(i, b),
      ya = spiderYaw(b, i),
      el = spiderEl(b, i),
      w = m.sub((p) => swivel(o, ya, el, p), lit(i));
    m.tube([o[0], DECK, o[2]], [o[0], o[1] - 1.4, o[2]], 2.6, 1.8, 8, STEEL, { bias: 0.8 });
    if (i < 10) {
      /* a rack of six */
      w.box([-4.2, 4.2, -4.6, 4.4], -2.9, 2.9, C, { dark: 0.15, lit: 0.44, bias: 1.6 }, { left: seams(0.4), right: seams(0.4), back: (q) => [[q(0, 0.5), q(1, 0.5)], [q(0.333, 0), q(0.333, 1)], [q(0.667, 0), q(0.667, 1)]] });
      for (let k = 0; k < 6; k++)
        if (!((b.segs[i].empty ?? 0) & (1 << k))) {
          const x = ((k % 3) - 1) * 2.5,
            y = (Math.floor(k / 3) - 0.5) * 2.6;
          w.tube([x, y, -6], [x, y, -4.6], 0.15, 0.85, 6, R, { lit: 0.5, bias: 2 });
        }
    } else {
      w.block([-3.4, 3.4, -3.4, 3.8], -2.6, [-2.2, 2.2, -2, 3], 2.6, C, { dark: 0.15, lit: 0.44, bias: 1.6 }, { left: louvres(0.3, 0.7, 0.2, 0.7, 3), right: louvres(0.3, 0.7, 0.2, 0.7, 3) });
      for (const s of [-1.2, 1.2]) {
        w.tube([s, 0.4, -12], [s, 0.4, -3], 0.55, 0.8, 6, STEEL, { lit: 0.5, bias: 1.6 });
        if ((b.segs[i].mf ?? 0) > 0) w.glow([s, 0.4, -12.6], 3, '#ffc46a', 0.7, 3);
      }
    }
  }
  if (has(12)) {
    /* the mortar: four short tubes in a block */
    const o = spiderPos(12, b),
      w = m.sub((p) => [o[0] + p[0], o[1] + p[1], o[2] + p[2]], lit(12));
    w.block([-4, 4, -4, 4], -5.4, [-3.4, 3.4, -3.4, 3.4], 1.6, C, { dark: 0.15, lit: 0.44, bias: 1.2 }, { left: seams(0.5), right: seams(0.5), back: seams(0.5), front: seams(0.5) });
    for (let k = 0; k < 4; k++) w.tube([((k % 2) - 0.5) * 3.4, 1.4, (k >> 1 ? 1 : -1) * 1.7], [((k % 2) - 0.5) * 3.4, 5.6, (k >> 1 ? 1 : -1) * 1.7], 1.25, 1.4, 7, STEEL, { lit: 0.46, bias: 1.4 });
  }
  /* the laser under its belly, on a ball: its lens brightens as it charges */
  if (has(13)) {
    const o = spiderPos(13, b),
      w = m.sub((p) => swivel(o, b.lzY ?? 0, b.lzE ?? -0.5, p), lit(13)),
      hot = b.lz === 'aim' ? Math.min(1, (b.lzT ?? 0) / 2) : b.lz === 'fire' ? 1 : 0;
    m.tube([o[0], -8, o[2]], [o[0], o[1] + 2.4, o[2]], 3.4, 2.6, 8, STEEL);
    w.block([-3.6, 3.6, -3.4, 4], -3.2, [-2.6, 2.6, -2.6, 3], 3.2, C, { dark: 0.16, lit: 0.44, bias: 1 }, { left: louvres(0.25, 0.75, 0.2, 0.8, 3), right: louvres(0.25, 0.75, 0.2, 0.8, 3) });
    w.tube([0, 0, -7], [0, 0, -3], 2.2, 1.7, 9, R, { dark: 0.2 + hot * 0.4, lit: 0.45, bias: 1 });
    if (hot > 0) m.glow(spiderLens(b), 4 + hot * 6, R, 0.25 + hot * 0.45, 3);
  }
  m.paint();
  /* legs on the ground: each drops from where it was hit */
  if (b.wreck?.length) {
    const g = new Solid((p) => p, false, fade * 0.8),
      floor = (G.af?.ground ?? 0) + 2;
    for (const w of b.wreck) {
      const drop = Math.min(1, w.t / 1.5) ** 2,
        a: V3 = [w.a[0], w.a[1] + (floor - w.a[1]) * drop, w.a[2]];
      g.tube(a, w.b, 3.4, 1.2, 7, C, { dark: 0.07, lit: 0.22 });
    }
    g.paint();
  }
}
