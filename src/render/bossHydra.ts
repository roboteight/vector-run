/* The Hydra: Chris's three-headed sky carrier, as one solid model in the game's own style, so near parts hide far ones: a
   broad winged hull full of louvres, conduits and cables, with three armoured serpent heads on jointed necks. */
import { bWorld, look } from '../game/bossShape';
import { swivel } from '../game/gunshipShape';
import { hydraEl, hydraPos, hydraYaw, isHead, NECK, neckAt } from '../game/hydraShape';
import { S as PS } from '../settings';
import type { Boss, V3 } from '../types';
import { skin } from './bossGunship';
import { shadow } from './bossMil';
import { dets, louvres, piping, seams, Solid } from './solid';

const BLUE = '#2fd8ff',
  LIME = '#d9ff3d',
  STEEL = '#8fb8b0',
  HEAT = '#ff7a2e',
  UP = 14;
const cross = (q: (u: number, v: number) => V3): V3[][] => [[q(0.1, 0.1), q(0.9, 0.9)], [q(0.9, 0.1), q(0.1, 0.9)]];
const mix = (a: V3, b: V3, u: number): V3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
/** a smooth pipe through some points */
const bend = (p: V3[], n = 4): V3[] => {
  const out: V3[] = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[Math.max(0, i - 1)],
      b = p[i],
      c = p[i + 1],
      d = p[Math.min(p.length - 1, i + 2)];
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push(b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)) as V3);
    }
  }
  return [...out, p[p.length - 1]];
};

export function drawHydra(b: Boss, fade: number) {
  const C = look.col,
    R = look.core,
    m = new Solid((p) => bWorld(p[0], p[1], p[2], 0), false, fade),
    o = b.open,
    hurt = b.segs.filter((g) => g.gone).length / b.segs.length,
    heat = 0.25 + hurt * 0.35 + (PS.calm ? 0 : Math.sin(b.t * 3) * 0.06),
    lr = (s: number, x0: number, x1: number, z0: number, z1: number): [number, number, number, number] => [Math.min(s * x0, s * x1), Math.max(s * x0, s * x1), z0, z1];
  /* (its shadow on the ground, unless it's high up over the rooftops) */
  if ((b.hgt ?? 0) < 50) shadow(-40, 40, -20, 22, -31, fade);
  /* the hull: a hollow chest at the front, louvred flanks, and a keel beneath */
  m.box([-17, 17, -4, 5], -5.5, 5.5, C, { dark: 0.07, lit: 0.24, lw: 1.3 }, { left: louvres(0.1, 0.9, 0.2, 0.8, 6), right: louvres(0.1, 0.9, 0.2, 0.8, 6) });
  m.box([-17, 17, 5, 14], -5.5, 5.5, C, { dark: 0.07, lit: 0.24, lw: 1.3 }, { left: louvres(0.1, 0.9, 0.2, 0.8, 6), right: louvres(0.1, 0.9, 0.2, 0.8, 6), front: dets(seams(0.33, 0.66), piping(0.5)) });
  for (const s of [-1, 1]) m.box(lr(s, 9.5, 17, -13.5, -4), -5.5, 5.5, C, { dark: 0.08, lit: 0.28, lw: 1.3 }, { left: louvres(0.15, 0.85, 0.2, 0.8, 5), right: louvres(0.15, 0.85, 0.2, 0.8, 5), back: seams(0.5) });
  m.box([-9.5, 9.5, -13.5, -4], 4.4, 5.5, C, { dark: 0.08, lit: 0.28 });
  m.box([-9.5, 9.5, -13.5, -4], -5.5, -4.6, C, { dark: 0.08, lit: 0.28 });
  m.block([-8, 8, -7, 7], -9.5, [-11, 11, -10, 10], -5.5, C, { dark: 0.05, lit: 0.18 }, { left: louvres(0.2, 0.8, 0.2, 0.8, 4), right: louvres(0.2, 0.8, 0.2, 0.8, 4) });
  m.glow([0, -9, -9], 5, R, 0.2 + hurt * 0.2, 2);
  /* its chest: two shutters that slide apart */
  for (const s of [-1, 1]) m.box(lr(s, o * 7.6, 9.6 + o * 7.6, -15.2, -13.7), -4.9, 4.7, LIME, { dark: 0.12, lit: 0.36, lw: 1.4, bias: 3 }, { back: dets(seams(0.33, 0.66), louvres(0.1, 0.9, 0.3, 0.7, 4)) });
  if (o > 0.05) {
    m.glow([0, 0, -13], 12, R, 0.35 * o, 4);
    /* the frame that carries the reactor out */
    for (const [x, y] of [[-6, 3], [6, 3], [-6, -3.6], [6, -3.6]]) m.lines([[[x, y, -6], [x * 0.7, y * 0.7, -9 - o * 11]]], STEEL, 2.2, 0.9 * o, 4);
  }
  /* the deck, stepped, with grilles that glow hotter as it's hurt */
  m.block([-19, 19, -12, 17], 5.5, [-13, 13, -9, 13], 11, BLUE, { dark: 0.08, lit: 0.28, lw: 1.3, bias: 3 }, { top: dets(seams(0.2, 0.8), piping(0.5)), left: louvres(0.12, 0.88, 0.25, 0.75, 6), right: louvres(0.12, 0.88, 0.25, 0.75, 6), back: seams(0.25, 0.5, 0.75) });
  for (const s of [-1, 1]) {
    for (let k = 0; k < 5; k++) m.lines([[[s * 5, 11.2, 9 - k * 0.9 - 6], [s * 9.4, 11.2, 9 - k * 0.9 - 6]]], HEAT, 1.4, 0.4 + heat, 6);
    m.glow([s * 7, 11.4, 1], 4.5, HEAT, heat, 6);
    /* wings: swept forward, ribbed, with cooling grilles beneath and lights at the tips */
    const top: V3[] = [[s * 16, 4.8, -4], [s * 46, -0.8, -10], [s * 46, -0.8, 8], [s * 16, 4.8, 15]],
      low = top.map((p): V3 => [p[0], p[1] - 2.7, p[2]]);
    skin(m, [low, top], C, { dark: 0.08, lit: 0.3, lw: 1.3 });
    for (const u of [0.2, 0.4, 0.6, 0.8]) m.lines([[mix(top[0], top[1], u), mix(top[3], top[2], u)].map((p) => [p[0], p[1] + 0.15, p[2]] as V3)], BLUE, 1, 0.6, 1.5);
    for (let k = 0; k < 7; k++) {
      const u = 0.32 + k * 0.05,
        P = (v: number) => mix(mix(top[0], top[1], u), mix(top[3], top[2], u), v);
      m.lines([[P(0.45), P(0.85)].map((p) => [p[0], p[1] + 0.2, p[2]] as V3)], HEAT, 1.2, 0.35 + heat, 1.6);
    }
    m.glow([s * 46.5, -2, -9], 2.6, LIME, 0.6, 3);
    /* tail fins and the engine blocks between them */
    const fin: V3[] = [[s * 18, 5, 8], [s * 18, 5, 18], [s * 23.5, 20, 21], [s * 23.5, 20, 14.5]];
    skin(m, [fin, fin.map((p): V3 => [p[0] + s * 1.5, p[1], p[2]])], BLUE, { dark: 0.1, lit: 0.34, bias: 4 }, (_, j) => (j === 1 || j === 3 ? seams(0.33, 0.66) : undefined));
    m.box(lr(s, 7.8, 16.6, 13, 22), -3, 5, BLUE, { dark: 0.07, lit: 0.26, bias: 1 }, { front: louvres(0.12, 0.88, 0.12, 0.88, 6), left: louvres(0.2, 0.8, 0.2, 0.8, 4), right: louvres(0.2, 0.8, 0.2, 0.8, 4) });
    m.glow([s * 12.2, 1, 23.5], 6.5, HEAT, 0.3 + heat * 0.5, 3);
    /* lift engines under the wings, each with a turning ring and a jet */
    for (const x of [22, 38]) {
      const y = 1.6 - (x - 16) * 0.187,
        spin = PS.calm ? 0 : b.t * 5;
      m.tube([s * x, y, 3], [s * x, y - 7, 3], 3.2, 4.1, 8, BLUE, { dark: 0.07, lit: 0.28, bias: -1 });
      m.lines([Array.from({ length: 9 }, (_, n): V3 => [s * x + Math.cos(spin + n * 0.785) * 4.9, y - 7.4, 3 + Math.sin(spin + n * 0.785) * 4.9])], C, 1.6, 0.9);
      for (let n = 0; n < 4; n++) m.lines([[[s * x + Math.cos(spin + n * 1.571) * 4.9, y - 7.4, 3 + Math.sin(spin + n * 1.571) * 4.9], [s * x, y - 7.2, 3]]], C, 1, 0.6);
      m.glow([s * x, y - 10, 3], 6, C, 0.45);
      m.glow([s * x, y - 15, 3], 4, C, 0.25);
    }
    /* exhaust stacks behind the deck, a grille at each mouth */
    for (const [x, h] of [[4, 17], [7.5, 15.5], [11, 14]]) {
      m.tube([s * x, 8, 14.5], [s * x, h, 17.5], 1.2, 1.5, 7, STEEL, { dark: 0.08, lit: 0.3, bias: 5 });
      m.tube([s * x, h - 2.4, 16.7], [s * x, h - 1.4, 17.1], 1.8, 1.8, 7, C, { lit: 0.4, bias: 5.5 });
      m.glow([s * x, h + 0.8, 17.8], 2, HEAT, 0.25 + heat * 0.6, 6);
    }
    /* a big duct from the engine block over the shoulder into the deck, ribbed like a hose */
    const duct = bend([[s * 15.5, 2, 20], [s * 18.6, 8.5, 16], [s * 17.6, 10.4, 9], [s * 12.6, 10, 5]], 3);
    for (let k = 0; k + 1 < duct.length; k++) m.tube(duct[k], duct[k + 1], 1.35, 1.35, 6, k % 2 ? STEEL : BLUE, { dark: 0.08, lit: 0.3, bias: 5 });
    /* twin pipes along each flank, clamped, turning down into the keel */
    for (const y of [3.4, 1.9]) {
      const run = bend([[s * 17.5, y, 13], [s * 17.6, y, 5], [s * 17.6, y, -6], [s * 16, y - 6, -10.5], [s * 9.5, y - 9.5, -8]], 3);
      for (let k = 0; k + 1 < run.length; k++) m.tube(run[k], run[k + 1], 0.55, 0.55, 5, STEEL, { dark: 0.1, lit: 0.38, bias: 3 });
    }
    for (const z of [10, 4, -2]) m.box(lr(s, 17, 18.5, z - 0.5, z + 0.5), 0.9, 4.4, LIME, { lit: 0.36, bias: 3.6 });
    /* vents let into the wing: a raised cowl with slats, and a round intake fan further out */
    {
      const y = 4.8 - 5.5 * 0.187;
      m.block(lr(s, 17.6, 22, 8, 13), y - 0.6, lr(s, 18.2, 21.4, 8.8, 12.4), y + 1.8, BLUE, { dark: 0.1, lit: 0.34, bias: 4 }, { top: louvres(0.1, 0.9, 0.15, 0.85, 4), front: louvres(0.15, 0.85, 0.2, 0.8, 2) });
      const fx = 36.5, fy = 4.8 - 20.5 * 0.187, sp = PS.calm ? 0 : b.t * 6;
      m.tube([s * fx, fy - 0.6, 3.4], [s * fx, fy + 1.1, 3.4], 3.6, 3.2, 10, STEEL, { dark: 0.05, lit: 0.26, bias: 4 });
      m.lines([0, 1, 2, 3, 4].map((n) => [[s * fx, fy + 1.3, 3.4], [s * fx + Math.cos(sp + n * 1.257) * 2.9, fy + 1.3, 3.4 + Math.sin(sp + n * 1.257) * 2.9]] as V3[]), C, 1.3, 0.8, 6);
    }
    /* cooling pipes under the hull out to the engines, collared */
    const cool = bend([[s * 6, -7, -7], [s * 14, -8.5, -1], [s * 22, -5, 3], [s * 37, -5.5, 3]]);
    m.lines([cool], STEEL, 3, 0.8, 1);
    for (const n of [3, 6, 9]) m.glow(cool[n], 1.4, C, 0.5, 1.5);
    /* cables from the flanks up to the shoulder weapons, and a hose down each engine block */
    for (const d of [0, 1.3]) {
      m.lines([bend([[s * 17.2, 1.5, -5 + d], [s * 20.5, 8, -3 + d], [s * (15.5 + d), 11.6, 1]])], d ? LIME : HEAT, 1.2, 0.8, 6);
      m.lines([bend([[s * (7 + d), 9, 13], [s * (11 + d), 8.5, 17], [s * (12 + d), 3, 22.4]])], d ? BLUE : STEEL, 1.6, 0.8, 5);
    }
    /* Prime and Omega: spikes along the wings' leading edges */
    if (b.loop)
      for (const u of [0.25, 0.5, 0.75, 1]) {
        const p = mix(top[0], top[1], u);
        m.tube([p[0], p[1] - 1.3, p[2] + 1], [p[0] + s * 2, p[1] - 1.3, p[2] - 7 - b.loop * 3], 1.4, 0.1, 5, R, { lit: 0.5, bias: 8 });
      }
  }
  /* conduits over its back to each neck, a pulse of light running down each */
  NECK.forEach((N, i) => {
    const s = i - 1,
      p = bend([[s * 4.5, 8, 9], [s * 7, 13.2, 2], [s * 10.5, 12.4, -7], [N[0], N[1] + 3.4, N[2] - 1]]),
      u = PS.calm ? 0.5 : (b.t * (0.4 + hurt * 0.8) + i * 0.33) % 1;
    m.lines([p, p.map((q) => [q[0] + 1.2, q[1] - 0.2, q[2]] as V3)], STEEL, 2, 0.8, 7);
    m.glow(p[Math.floor(u * (p.length - 1))], 2.2, '#ffffff', 0.55, 8);
    /* the socket each neck turns in */
    m.tube([N[0], N[1], N[2] + 3], [N[0], N[1], N[2] - 2.5], 4, 3.6, 8, LIME, { dark: 0.08, lit: 0.3, bias: 6 });
  });

  for (const g of b.segs) {
    const i = g.i,
      hot = g.hit > 0;
    if (g.gone) {
      /* a severed neck: a stump, still sparking */
      if (isHead(i)) {
        const N = NECK[i],
          T = neckAt(b, i, 0.22);
        m.tube(N, T, 2.6, 2.1, 6, C, { dark: 0.05, lit: 0.2, bias: 7 });
        m.glow(T, 3.4 + (PS.calm ? 0 : Math.sin(b.t * 31 + i) * 1.2), HEAT, 0.6, 8);
        for (const [x, y] of [[-1.5, -3], [0.4, -4], [1.7, -2.6]]) m.lines([[T, [T[0] + x, T[1] + y, T[2] - 2.5]]], HEAT, 1.1, 0.8, 8);
      }
      continue;
    }
    const w = m.sub((p) => swivel(hydraPos(i, b), hydraYaw(b, i), hydraEl(b, i), p), hot);
    if (isHead(i)) {
      /* the neck: seven jointed links, each with its collar, and a cable down either side */
      const n = m.sub((p) => p, hot),
        N = 7,
        pt = Array.from({ length: N + 1 }, (_, k) => neckAt(b, i, k / N));
      for (let k = 0; k < N; k++) {
        const r = 2.8 - k * 0.12;
        n.tube(mix(pt[k], pt[k + 1], 0.06), mix(pt[k], pt[k + 1], 0.8), r, r * 0.86, 6, k % 2 ? BLUE : C, { dark: 0.09, lit: 0.34, bias: 8 });
        n.tube(mix(pt[k], pt[k + 1], 0.78), mix(pt[k], pt[k + 1], 1), r * 0.55, r * 0.55, 5, STEEL, { dark: 0.06, lit: 0.24, bias: 7 });
      }
      /* (a ribbed hose slung under it) */
      for (let k = 0; k < N; k++) n.tube([pt[k][0], pt[k][1] - 3.2, pt[k][2]], [pt[k + 1][0], pt[k + 1][1] - 3.2, pt[k + 1][2]], 0.75, 0.75, 5, k % 2 ? HEAT : STEEL, { dark: 0.08, lit: 0.3, bias: 7 });
      for (const x of [-2.5, 2.5]) n.lines([pt.map((p) => [p[0] + x, p[1] + 1, p[2]] as V3)], x < 0 ? HEAT : LIME, 1.2, 0.8, 9);
      /* the head: brow, snout, cheek plates and horns, over a jaw that drops as it strikes */
      const on = (g.lock ?? 0) > b.t,
        jaw = 0.08 + (g.out ?? 0) * 0.55 + (on && !PS.calm ? Math.sin(b.t * 14) * 0.06 : 0),
        cj = Math.cos(jaw),
        sj = Math.sin(jaw),
        J = w.sub((p) => [p[0], -0.8 + p[1] * cj + (p[2] - 2) * sj, 2 + (p[2] - 2) * cj - p[1] * sj]);
      J.block([-2.4, 2.4, -7.5, 2], -2.2, [-2.8, 2.8, -7.8, 2], -0.4, C, { dark: 0.09, lit: 0.32, bias: 10 }, { left: seams(0.33, 0.66), right: seams(0.33, 0.66) });
      for (const x of [-2, 2]) for (const z of [-7, -5.2, -3.4]) J.tube([x, -0.4, z], [x, 1.2, z], 0.4, 0.05, 4, '#eafff4', { lit: 0.7, bias: 11 });
      w.block([-3.3, 3.3, -6, 5], 0, [-2.2, 2.2, -4.5, 4], 3.4, C, { dark: 0.12, lit: 0.42, lw: 1.3, bias: 12 }, { top: dets(cross, seams(0.5)), left: louvres(0.5, 0.92, 0.2, 0.75, 4), right: louvres(0.5, 0.92, 0.2, 0.75, 4), front: seams(0.5) });
      w.block([-2.5, 2.5, -11, -6], 0, [-1.4, 1.4, -9.6, -5.6], 2.3, BLUE, { dark: 0.12, lit: 0.42, bias: 12 }, { top: seams(0.5) });
      for (const x of [-1.9, 1.9]) w.tube([x, 0, -10], [x, -1.7, -10.2], 0.5, 0.05, 4, '#eafff4', { lit: 0.7, bias: 13 });
      for (const s of [-1, 1]) {
        w.box(lr(s, 3.3, 4.4, -4, 3.4), -1.6, 2.6, LIME, { dark: 0.13, lit: 0.42, bias: 13 }, { left: seams(0.33, 0.66), right: seams(0.33, 0.66) });
        w.tube([s * 2, 3, 2.6], [s * 4.2, 7.5, 9], 0.95, 0.1, 5, LIME, { lit: 0.45, bias: 12 });
        w.face([[s * 2.4, 2.2, -5.7], [s * 3.2, 1.2, -4.4], [s * 2.8, 2.6, -3.6]], [0, 0, 0], R, { dark: 0.9, lit: 0.1, two: true, bias: 14 });
        w.glow([s * 2.9, 2, -4.8], 2, R, 0.5, 15);
      }
      if ((g.out ?? 0) > 0.1) w.glow([0, -0.4, -7], 4.5, R, 0.55 * g.out!, 14);
    } else if (i === 3) {
      /* the railgun: split rails either side of a strip that brightens as it charges */
      const ch = b.chg ? 1 - Math.min(1, b.chg / 1.2) : 0,
        kick = (b.rec ?? 0) * 6;
      m.tube([0, 10.8, 6], [0, 13.6, 6], 5.6, 4.6, 8, STEEL, { dark: 0.07, lit: 0.28, bias: 8 });
      w.block([-4.4, 4.4, -5, 5.5], -1.8, [-3.4, 3.4, -4, 5], 2.2, C, { dark: 0.13, lit: 0.42, lw: 1.3, bias: UP }, { left: louvres(0.15, 0.85, 0.2, 0.8, 4), right: louvres(0.15, 0.85, 0.2, 0.8, 4), top: cross });
      for (const s of [-1, 1]) {
        w.tube([s * 2.6, 2.6, 0.5], [s * 2.6, 2.6, 6], 1.1, 1.1, 6, LIME, { lit: 0.4, bias: UP + 1 });
        for (const y of [-0.75, 0.75]) w.box([s * 2.4 - 0.55, s * 2.4 + 0.55, -20 + kick, -4 + kick], y - 0.35, y + 0.35, C, { dark: 0.14, lit: 0.42, bias: UP + 1 });
        w.lines([[[s * 2.4, 0, -19.5 + kick], [s * 2.4, 0, -4 + kick]]], ch ? '#ffffff' : BLUE, 1.6 + ch * 2, 0.7 + ch * 0.3, UP + 2);
        if (ch || (g.mf ?? 0) > 0) w.glow([s * 2.4, 0, -20], 3 + ch * 3, R, 0.3 + ch * 0.4, UP + 3);
      }
    } else if (i < 6) {
      /* a missile pod: six cells, a warhead in every loaded one */
      const s = i === 5 ? 1 : -1;
      m.tube([s * 14.5, 8.5, 2], [s * 14.5, 11, 2], 3, 2.4, 6, STEEL, { bias: 8 });
      w.box([-4.2, 4.2, -4.6, 4.4], -2.9, 2.9, BLUE, { dark: 0.13, lit: 0.42, lw: 1.3, bias: UP }, { left: louvres(0.15, 0.85, 0.2, 0.8, 4), right: louvres(0.15, 0.85, 0.2, 0.8, 4), top: seams(0.33, 0.66), front: cross });
      for (let k = 0; k < 6; k++) {
        const x = ((k % 3) - 1) * 2.4,
          y = Math.floor(k / 3) ? 1.2 : -1.2;
        w.face(Array.from({ length: 6 }, (_, n): V3 => [x + Math.cos(n * 1.047), y + Math.sin(n * 1.047), -4.7]), [x, y, 0], C, { dark: 0.02, lit: 0.03, bias: UP + 1 });
        if (!((g.empty ?? 0) & (1 << k))) w.tube([x, y, -6.2], [x, y, -4.7], 0.1, 0.75, 5, R, { lit: 0.5, bias: UP + 2 });
        if (g.mk === k && (g.mf ?? 0) > 0) w.glow([x, y, -6.2], 3.2, '#ff9a4a', 0.6, UP + 4);
      }
    } else if (i > 9) {
      /* an artillery mortar: twin fat barrels on a turntable, with recoil rams, a shell hoist and a feed hose */
      const [x, y, z] = hydraPos(i, b),
        s = i === 11 ? 1 : -1,
        kick = (g.mf ?? 0) * 12;
      m.tube([x, y - 5, z], [x, y - 2.4, z], 5.2, 4.6, 9, STEEL, { dark: 0.08, lit: 0.3, bias: 8 });
      m.lines([bend([[x - s * 4, y - 3, z + 2], [x - s * 7, y - 1, z + 4], [s * 17, 6.6, z + 3]])], HEAT, 2.2, 0.8, 7);
      for (const k of [-1, 1]) m.box([x + k * 3.8 - 0.7, x + k * 3.8 + 0.7, z - 2.2, z + 2.6], y - 2.4, y + 1.6, C, { dark: 0.13, lit: 0.4, bias: UP }, { left: louvres(0.2, 0.8, 0.2, 0.8, 3), right: louvres(0.2, 0.8, 0.2, 0.8, 3) });
      w.block([-3, 3, -2.4, 4], -2, [-2.6, 2.6, -2, 3.6], 2.6, BLUE, { dark: 0.13, lit: 0.42, bias: UP }, { top: dets(cross, seams(0.5)), front: louvres(0.15, 0.85, 0.2, 0.8, 3) });
      for (const k of [-1.9, 1.9]) {
        w.tube([k, 0.6, -9.5 + kick], [k, 0.6, -1.5 + kick], 1.35, 1.65, 8, C, { dark: 0.12, lit: 0.42, bias: UP + 1 });
        w.tube([k, 0.6, -10.2 + kick], [k, 0.6, -8.4 + kick], 1.85, 1.85, 8, LIME, { lit: 0.45, bias: UP + 2 });
        w.tube([k, 2.5, -5.5 + kick], [k, 2.5, 1], 0.5, 0.5, 5, STEEL, { bias: UP + 2 });
      }
      if ((g.mf ?? 0) > 0) w.glow([(g.mk ?? 0) % 2 ? 1.9 : -1.9, 0.6, -11.5], 4.5, '#ffb45a', 0.7, UP + 4);
    } else if (i < 8) {
      /* a small twin turret on its dome */
      const [x, y, z] = hydraPos(i, b);
      m.tube([x, y - 3, z], [x, y - 1, z], 2.8, 2.1, 8, STEEL, { bias: 8 });
      w.block([-1.8, 1.8, -2.2, 2.4], -1.1, [-1.3, 1.3, -1.6, 2], 1.4, C, { dark: 0.15, lit: 0.45, bias: UP }, { top: seams(0.5), left: seams(0.5), right: seams(0.5) });
      for (const k of [0, 1]) {
        w.tube([k ? 0.8 : -0.8, 0, -7], [k ? 0.8 : -0.8, 0, -2], 0.35, 0.45, 5, LIME, { lit: 0.5, bias: UP + 1 });
        if ((g.mk ?? 0) % 2 === k && (g.mf ?? 0) > 0) w.glow([k ? 0.8 : -0.8, 0, -7.6], 2.4, '#ffc46a', 0.7, UP + 3);
      }
    } else {
      /* a wing's armour plate, along its leading edge */
      const s = i === 9 ? 1 : -1,
        a = m.sub((p) => p, hot),
        P = (x: number, h: number, d: number): V3 => [s * x, 4.8 - (x - 16) * 0.187 + h, -4 - (x - 16) * 0.2 + d];
      for (const [x0, x1] of [[17.5, 30.3], [31, 43.5]])
        skin(a, [[P(x0, 1, 6), P(x0, -3.6, 5), P(x0, -3.4, -2), P(x0, 0.6, -2.4)], [P(x1, 1, 6), P(x1, -3.6, 5), P(x1, -3.4, -2), P(x1, 0.6, -2.4)]], LIME, { dark: 0.13, lit: 0.42, lw: 1.3, bias: 5 }, (_, j) => (j > 1 ? dets(cross, seams(0.5)) : undefined));
    }
  }
  m.heart();
  m.paint();
}

/** a drone from one of its heads: a spiked gem in a turning ring, with a burning eye */
export function drawSplit(at: V3, bank: number, t: number, hit: boolean, yaw: number, pitch: number) {
  const cr = Math.cos(bank),
    sr = Math.sin(bank),
    m = new Solid((p) => {
      const q = swivel([0, 0, 0], yaw + Math.PI, pitch, [p[0] * cr - p[1] * sr, p[0] * sr + p[1] * cr, p[2]]);
      return [at[0] + q[0], at[1] + q[1], at[2] + q[2]];
    }, false, 1),
    a = m.sub((p) => p, hit),
    spin = PS.calm ? 0 : t * 4,
    C = '#2dff9e';
  a.tube([0, 0, -4.2], [0, 0, 0], 0.1, 2, 4, C, { dark: 0.12, lit: 0.45 });
  a.tube([0, 0, 0], [0, 0, 3], 2, 0.1, 4, BLUE, { dark: 0.12, lit: 0.45 });
  a.lines([Array.from({ length: 13 }, (_, n): V3 => [Math.cos(n * 0.5236 + spin) * 3.4, Math.sin(n * 0.5236 + spin) * 3.4, 0])], LIME, 1.6, 0.9, 1);
  for (let n = 0; n < 4; n++) a.tube([Math.cos(spin + n * 1.571) * 2.8, Math.sin(spin + n * 1.571) * 2.8, 0.4], [Math.cos(spin + n * 1.571) * 4.4, Math.sin(spin + n * 1.571) * 4.4, -1.8], 0.4, 0.05, 4, LIME, { lit: 0.5 });
  a.glow([0, 0, -2.8], 2.4, HEAT, 0.7, 3);
  a.glow([0, 0, 3.6], 2, BLUE, 0.45, 1);
  m.paint();
}
