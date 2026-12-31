/* The Widow: a giant armoured spider, weapons on a canopy over its back and a laser under its belly. One solid model, so
   near parts hide far ones; the legs already shot off lie where they fell. */
import { bWorld, look } from '../game/bossShape';
import { swivel } from '../game/gunshipShape';
import { DECK, legAt, legGunAt, spiderEl, spiderLens, spiderPos, spiderYaw } from '../game/spiderShape';
import { G } from '../state';
import { S as PS } from '../settings';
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

const BURNT = '#7a5a4a';
/** what the Prime and the Omega wear that the first one doesn't: a second colour, spines, and lit seams */
const TRIM = ['', '#ffc65c', '#ff6a2a'];
/** a leg's minigun: a housing, a cluster of barrels that spins, and a drum of shells */
function minigun(w: Solid, C: string, R: string, spin: number, flash: boolean) {
  w.box([-1.9, 1.9, -2.6, 3], -1.9, 1.9, C, { dark: 0.16, lit: 0.46, bias: 2.2 }, { left: louvres(0.2, 0.8, 0.2, 0.8, 2), right: louvres(0.2, 0.8, 0.2, 0.8, 2), back: seams(0.5) });
  w.tube([0, 0, -3.6], [0, 0, -2.6], 1.8, 1.8, 8, STEEL, { lit: 0.46, bias: 2.3 });
  for (let k = 0; k < 4; k++) {
    const a = k * 1.5708 + spin;
    w.tube([Math.cos(a) * 0.95, Math.sin(a) * 0.95, -9.8], [Math.cos(a) * 0.95, Math.sin(a) * 0.95, -3.6], 0.42, 0.46, 5, STEEL, { lit: 0.52, bias: 2.3 });
  }
  w.tube([0, 0, -8.6], [0, 0, -7.8], 1.6, 1.6, 8, R, { lit: 0.42, bias: 2.5 });
  w.tube([0, -3, 0.4], [0, -1.6, 0.4], 1.5, 1.5, 8, R, { dark: 0.2, lit: 0.4, bias: 2.1 });
  if (flash) w.glow([0, 0, -11], 3.4, '#ffc46a', 0.7, 3);
}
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
  /* the Prime: a ridge of spines down its back and horns over its eyes. The Omega: spines down its flanks too, and a crown */
  const v = Math.min(2, b.loop ?? 0),
    TR = TRIM[v];
  if (v) {
    for (const [z, y, h] of [[17, 17, 9], [24, 20, 13], [31, 22.5, 15], [38, 21.5, 13], [45, 18.5, 9]]) m.tube([0, y - 1, z], [0, y + h, z + h * 0.55], 2.4, 0.15, 4, TR, { dark: 0.14, lit: 0.46, bias: 0.8 });
    for (const s of [-1, 1]) {
      m.tube([s * 5, 8, -27], [s * 9, 19, -38], 1.9, 0.15, 5, TR, { lit: 0.48, bias: 0.8 });
      m.block([Math.min(s * 12, s * 13.6), Math.max(s * 12, s * 13.6), -14, 3], -5, [Math.min(s * 12, s * 13.4), Math.max(s * 12, s * 13.4), -11, 1], 6, TR, { dark: 0.12, lit: 0.4, bias: 0.7 }, { left: louvres(0.12, 0.88, 0.2, 0.8, 4), right: louvres(0.12, 0.88, 0.2, 0.8, 4) });
      if (v < 2) continue;
      for (const [z, x, y] of [[20, 13, 7], [30, 17, 8], [40, 14.5, 8]]) m.tube([s * (x - 1), y, z], [s * (x + 13), y + 5, z + 7], 2.2, 0.15, 4, TR, { dark: 0.14, lit: 0.46, bias: 0.8 });
      m.tube([s * 8, 5, -25], [s * 19, 9, -35], 1.7, 0.15, 5, TR, { lit: 0.48, bias: 0.8 });
      m.tube([s * 2.4, 11, -24], [s * 3.6, 25, -30], 1.6, 0.15, 5, TR, { lit: 0.48, bias: 0.8 });
    }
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
  /* legs in four parts: hip to shoulder, thigh up to the armoured knee you shoot, shin down to the ankle, and a claw */
  for (let i = 0; i < 8; i++) {
    const { hip, root, knee, ankle, foot, side } = legAt(b, i),
      /* (a hinge: a drum across the leg, with a pin through it) */
      hinge = (p: V3, r: number, w: number) => {
        const at = (k: number): V3 => [p[0] + side[0] * k, p[1], p[2] + side[2] * k];
        m.tube(at(-w), at(w), r, r, 9, STEEL, { dark: 0.16, lit: 0.44, bias: 1 });
        m.tube(at(-w - 1.2), at(w + 1.2), r * 0.42, r * 0.42, 6, C, { lit: 0.5, bias: 0.8 });
      };
    m.tube([hip[0] * 0.8, hip[1], hip[2]], hip, 4.8, 4.4, 8, STEEL, { lit: 0.36 });
    m.tube(hip, root, 4, 3.6, 8, C, { dark: 0.12, lit: 0.36 });
    const stg = b.segs?.[i]?.stg ?? 0,
      /* (below a broken joint the leg is dead: scorched, its lights out) */
      SC = stg > 1 ? BURNT : C,
      AC = stg > 0 ? BURNT : C;
    hinge(root, 4.4, 4);
    if (!has(i)) {
      /* (a torn stump) */
      const st = mix(root, knee, 0.35);
      m.tube(root, st, 3.6, 2.6, 7, C);
      m.glow(st, 5, '#ff9a4a', 0.45, 1);
      continue;
    }
    m.tube(mix(root, knee, 0.08), mix(root, knee, 0.86), 3.6, 3, 8, C, { dark: 0.1, lit: 0.34 });
    m.tube(mix(root, knee, 0.28), mix(root, knee, 0.66), 4.6, 4.2, 8, C, { dark: 0.14, lit: 0.38, bias: 0.4 });
    m.tube(mix(knee, ankle, 0.08), mix(knee, ankle, 0.55), 3.4, 2.7, 7, SC, { dark: 0.1, lit: 0.34 });
    m.tube(mix(knee, ankle, 0.5), mix(knee, ankle, 0.95), 3, 2.2, 7, SC, { dark: 0.12, lit: 0.36 });
    /* (the joint it bends at: a hinge, until it's the one to shoot, when it has the red cap below) */
    if (stg !== 1) hinge(knee, 4.6, 4.2);
    hinge(ankle, 3.2, 3);
    m.tube(ankle, mix(ankle, foot, 0.62), 2.5, 1.9, 7, AC, { dark: 0.14, lit: 0.38 });
    m.tube(mix(ankle, foot, 0.62), foot, 1.9, 0.4, 5, stg ? BURNT : STEEL, { lit: 0.45 });
    if (v) {
      /* (spurs up its thigh and a gold plate on its shin; the Omega's are lit along their length) */
      for (const k of v > 1 ? [0.3, 0.48, 0.66] : [0.4, 0.62]) {
        const p = mix(root, knee, k);
        m.tube([p[0], p[1] + 3, p[2]], [p[0] - side[2] * 2, p[1] + 12, p[2] + side[0] * 2], 1.6, 0.12, 4, TR, { lit: 0.46, bias: 0.8 });
      }
      m.tube(mix(knee, ankle, 0.18), mix(knee, ankle, 0.42), 4.4, 3.9, 7, stg > 1 ? BURNT : TR, { dark: 0.14, lit: 0.42, bias: 0.6, det: seams(0.5) });
      if (v > 1 && stg < 2) m.lines([-1, 1].flatMap((k) => [[root, knee], [knee, ankle]].map(([p, q]) => [0.12, 0.88].map((u): V3 => { const c = mix(p, q, u); return [c[0] + side[0] * k * 4.3, c[1], c[2] + side[2] * k * 4.3]; }))), R, 2, 0.95, 1.2);
    }
    /* a ram along the shin, to the claw */
    const off = (p: V3, k: number): V3 => [p[0] + side[0] * k, p[1], p[2] + side[2] * k];
    m.lines([-3.4, 3.4].map((k) => [off(mix(knee, ankle, 0.5), k), off(mix(ankle, foot, 0.3), k)]), STEEL, 1.4, 0.7);
    /* broken joints spark */
    for (const p of [ankle, knee].slice(0, stg)) {
      m.glow(p, 4 + (PS.calm ? 0 : Math.sin(b.t * 29 + i) * 1.2), '#ff9a4a', 0.5, 2);
      m.lines([0, 2.1, 4.2].map((a) => [p, [p[0] + Math.cos(a + i) * 4.6, p[1] - 3.4, p[2] + Math.sin(a + i) * 4.6]] as V3[]), '#ff9a4a', 1.1, 0.8, 2);
    }
    /* (a rounded cap over the joint to shoot next, with a collar round it) */
    const jt = [ankle, knee, root][stg],
      js = stg ? 1 : 0.85,
      w = m.sub((p) => [jt[0] + p[0] * js, jt[1] + p[1] * js, jt[2] + p[2] * js], lit(i)),
      cap = (r: number, y: number): V3[] => Array.from({ length: 8 }, (_, k) => [Math.cos(k * 0.7854 + 0.39) * r, y, Math.sin(k * 0.7854 + 0.39) * r]);
    skin(w, [cap(3.6, -5), cap(5.4, -2.4), cap(5.6, 0.8), cap(4.2, 4), cap(1.6, 5.8)], R, { dark: 0.2, lit: 0.42, bias: 2 });
    /* a minigun each side of it, on a stub axle */
    for (const s of [-1, 1]) {
      const g = legGunAt(b, i, s);
      m.tube([jt[0] + side[0] * s * 4, jt[1], jt[2] + side[2] * s * 4], g, 1.3, 1.3, 6, STEEL, { lit: 0.46, bias: 1.8 });
      minigun(m.sub((p) => swivel(g, spiderYaw(b, i), spiderEl(b, i), p), lit(i)), C, TR || R, PS.calm ? 0 : (b.segs[i].spn ?? 0), (b.segs[i].mf ?? 0) > 0 && (b.segs[i].mk ?? 0) % 2 === (s > 0 ? 1 : 0));
    }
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
  /* down: two hatches on its back swing out, and a big missile turret rises from each */
  const tur = b.tur ?? 0;
  for (const i of [14, 15]) {
    const s = i % 2 ? 1 : -1,
      o = spiderPos(i, b),
      sw = Math.min(1, tur * 2.5) * 1.9,
      x0 = s * 17.5;
    /* (the hatch: hinged on its outer edge) */
    if (tur > 0) m.face([[x0, 19, 20], [x0, 19, 36], [x0 - s * Math.cos(sw) * 11, 20 + Math.sin(sw) * 11, 36], [x0 - s * Math.cos(sw) * 11, 20 + Math.sin(sw) * 11, 20]], [0, 0, 28], C, { two: true, lit: 0.4, bias: 1, det: seams(0.33, 0.66) });
    if (!has(i) || tur < 0.25) continue;
    m.tube([o[0], 17, o[2]], [o[0], o[1] - 3, o[2]], 3.6, 3, 9, STEEL, { bias: 1.4 });
    const w = m.sub((p) => swivel(o, spiderYaw(b, i), spiderEl(b, i), p), lit(i));
    for (const q of [-1, 1]) w.block([q * 5.9 - 0.7, q * 5.9 + 0.7, -2.6, 3], -5, [q * 5.9 - 0.7, q * 5.9 + 0.7, -1.4, 1.8], 2, STEEL, { bias: 2 });
    w.box([-5.2, 5.2, -7.6, 7.6], -3.4, 3.4, C, { dark: 0.16, lit: 0.46, bias: 2.4 }, { left: louvres(0.2, 0.8, 0.2, 0.8, 4), right: louvres(0.2, 0.8, 0.2, 0.8, 4), top: seams(0.3, 0.7), front: seams(0.5) });
    for (const k of [0, 1]) {
      const x = k ? 2.5 : -2.5;
      w.tube([x, 0, -8.4], [x, 0, -7.4], 2.3, 2.3, 9, STEEL, { lit: 0.4, bias: 2.8 });
      /* the missile's nose, showing until it's fired */
      if (!((b.segs[i].empty ?? 0) & (1 << k))) w.tube([x, 0, -11.6], [x, 0, -8.2], 0.2, 1.8, 8, R, { dark: 0.3, lit: 0.6, bias: 3.2 });
    }
    if ((b.segs[i].mf ?? 0) > 0) w.glow([0, 0, -11], 6, '#ffc46a', 0.6, 3);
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
  m.heart();
  m.paint();
  /* legs on the ground: each drops from where it was hit */
  if (b.wreck?.length) {
    const g = new Solid((p) => p, false, fade * 0.8),
      floor = (G.af?.ground ?? 0) + 2;
    for (const w of b.wreck) {
      const drop = Math.min(1, w.t / 1.5) ** 2,
        fall = (p: V3): V3 => [p[0], p[1] + (floor - p[1]) * drop, p[2]];
      g.tube(fall(w.a), fall(w.m), 3.4, 2.4, 7, C, { dark: 0.07, lit: 0.22 });
      g.tube(fall(w.m), w.b, 2.4, 0.6, 7, C, { dark: 0.07, lit: 0.22 });
    }
    g.paint();
  }
}
