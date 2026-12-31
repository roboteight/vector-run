/* The Kraken: Chris's mechanical octopus, as one solid model in the game's own style: a domed mantle in two halves over lift
   turbines, a digger-bucket beak, eight jointed arms wired to the body, a rocket launcher and a gun battery. And the ray-like
   drone inside it. Under water only its shadow shows. */
import { bWorld, look, waterAt } from '../game/bossShape';
import { swivel } from '../game/gunshipShape';
import { guideFor, armAt, armRoot, BEAK, isArm, krakenEl, krakenPos, krakenYaw } from '../game/krakenShape';
import { S as PS } from '../settings';
import { rec } from './record';
import { G } from '../state';
import type { Boss, V3 } from '../types';
import { skin } from './bossGunship';
import { splashes } from './bossLev';
import { dets, louvres, piping, seams, Solid, type Look } from './solid';

const BLUE = '#2f8dff',
  PINK = '#ff4a9d',
  STEEL = '#86a9c4',
  HEAT = '#ff9a4a',
  UP = 14,
  R = 16;
const cross = (q: (u: number, v: number) => V3): V3[][] => [[q(0.1, 0.1), q(0.9, 0.9)], [q(0.9, 0.1), q(0.1, 0.9)]];
const mix = (a: V3, b: V3, u: number): V3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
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
const box = (s: number, x0: number, x1: number, z0: number, z1: number): [number, number, number, number] => [Math.min(s * x0, s * x1), Math.max(s * x0, s * x1), z0, z1];

/** its shadow on the water, arms and all, with rings spreading from it */
function shadowOf(b: Boss, fade: number) {
  const w = (p: V3): V3 => {
      const q = bWorld(p[0], 0, p[2], 0);
      return [q[0], waterAt(q[2]) + 0.3 + (G.kr ? p[1] : 0), q[2]];
    },
    m = new Solid(w, false, fade),
    ring = (r: number, n = 18): V3[] => Array.from({ length: n + 1 }, (_, i) => [Math.cos((i / n) * 6.2832) * r, 0, Math.sin((i / n) * 6.2832) * r]);
  if (G.kr) {
    /* (going by on the rail: a great dark shape under the water, edged in its own colour, its lamps glowing up through it) */
    const o: Look = { dark: 0.05, lit: 0.05, lw: 0.9, two: true },
      T = '#0a8f86',
      N = 6;
    for (let i = 0; i < 8; i++) {
      const p = Array.from({ length: N + 1 }, (_, k) => armAt(b, i, k / N)),
        side = (k: number, s: number): V3 => {
          const a = p[Math.max(0, k - 1)],
            c = p[Math.min(N, k + 1)],
            l = Math.hypot(c[0] - a[0], c[2] - a[2]) || 1,
            r = s * (4 - (k / N) * 3.2);
          return [p[k][0] + (-(c[2] - a[2]) / l) * r, 0, p[k][2] + ((c[0] - a[0]) / l) * r];
        };
      for (let k = 0; k < N; k++) m.face([side(k, -1), side(k, 1), side(k + 1, 1), side(k + 1, -1)], [0, -9, 0], T, { ...o, bias: -1 });
    }
    /* (its mantle, long and pointed at the front) */
    m.face(Array.from({ length: 16 }, (_, i): V3 => [Math.cos(i * 0.3927) * 17, 0, Math.sin(i * 0.3927) * (Math.sin(i * 0.3927) < 0 ? 27 : 17)]), [0, -9, 0], T, o);
    /* (so big that the water heaps up over its back as it goes, and its mantle just breaks the surface) */
    const B = (u: number, a: number, k = 1): V3 => [Math.cos(a) * 15 * u * k, 5.5 * (1 - u * u) * k, -4 + Math.sin(a) * 23 * u * k],
      U = [0.15, 0.55, 1];
    for (let i = 0; i < 10; i++)
      for (let k = 0; k < 2; k++) m.face([B(U[k], i * 0.6283), B(U[k], (i + 1) * 0.6283), B(U[k + 1], (i + 1) * 0.6283), B(U[k + 1], i * 0.6283)], [0, -9, -4], i % 2 ? BLUE : look.col, { dark: 0.07, lit: 0.26, lw: 1.1, bias: 2 });
    for (const s of [-1, 1]) m.lines([[0, 0.25, 0.5, 0.75, 1].map((u): V3 => [s * (6 + u * 34), 0.6 + Math.sin(u * 9) * 0.5, -26 + u * 62])], '#cfffff', 1.6, 0.6, 2);
    for (const s of [-1, 1]) m.glow([s * 8, 3, -14], 7, look.core, 0.6, 3);
    const u = PS.calm ? 0.4 : (b.t * 0.45) % 1;
    for (const k of [u, (u + 0.5) % 1]) m.lines([ring(24 + k * 30)], '#cfffff', 1.3, 0.45 * (1 - k), 2);
    return m.paint();
  }
  m.face(ring(17).slice(0, -1), [0, -9, 0], BLUE, { dark: 0.05, lit: 0.12, two: true });
  for (let i = 0; i < 8; i++) {
    if (b.segs[i]?.gone) continue;
    const p = [0, 0.33, 0.66, 1].map((u) => armAt(b, i, u));
    m.lines([p], BLUE, 7, 0.55, 1);
  }
  for (let k = 0; k < 3; k++) {
    const u = PS.calm ? k / 3 : (b.t * 0.45 + k / 3) % 1;
    m.lines([ring(20 + u * 34)], '#cfffff', 1.3, 0.55 * (1 - u), 2);
  }
  m.paint();
}

export function drawKraken(b: Boss, fade: number) {
  if (b.dv === 'under') {
    shadowOf(b, fade);
    return splashes(b, fade * 0.55);
  }
  if (b.sky && !G.cut) drawSky(b, fade * (1 - (b.sky.off ?? 0)));
  const C = look.col,
    K = look.core,
    sea = !!G.af?.bs || !!G.kr || !!b.here,
    /* (what's under the water is flattened onto its surface: it sinks in, rather than showing through) */
    m = new Solid((p) => {
      const w = bWorld(p[0], p[1], p[2], 0);
      if (sea) w[1] = Math.max(w[1], waterAt(w[2]) + 0.1);
      return w;
    }, false, fade),
    spl = b.cleft ?? 0,
    e = spl * spl * (3 - 2 * spl),
    hurt = b.segs.filter((g) => g.gone).length / b.segs.length,
    heat = 0.3 + hurt * 0.35 + (PS.calm ? 0 : Math.sin(b.t * 3) * 0.06),
    spin = PS.calm ? 0 : b.t * 7;
  /* the mantle: two armoured half domes, hinged at the bottom, that fall open like a dish */
  for (const s of [-1, 1]) {
    const a = e * 1.18,
      ca = Math.cos(a),
      sa = Math.sin(a),
      h = m.sub((p) => [s * (Math.abs(p[0]) * ca + p[1] * sa + e * 8), 3 + p[1] * ca - Math.abs(p[0]) * sa + e * 3, p[2]]),
      P = (th: number, ph: number, k = 1): V3 => [s * Math.sin(ph) * Math.sin(th) * R * k, Math.cos(th) * R * 1.3 * k, -Math.cos(ph) * Math.sin(th) * R * 1.12 * k],
      T = [0.02, 0.45, 0.9, 1.4, 1.95];
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 5; j++) {
        const p0 = (j / 5) * 3.1416,
          p1 = ((j + 1) / 5) * 3.1416;
        h.face([P(T[i], p0), P(T[i], p1), P(T[i + 1], p1), P(T[i + 1], p0)], [s * 4, 2, 0], j % 2 ? C : BLUE, { dark: 0.08, lit: 0.3, lw: 1.3, two: e > 0.02 });
        /* gills: slats let into the flank plates */
        if (i === 2 && j > 0 && j < 4)
          for (const v of [0.25, 0.42, 0.59, 0.76]) h.lines([[P(T[2] + (T[3] - T[2]) * v, p0 + 0.12, 1.02), P(T[2] + (T[3] - T[2]) * v, p1 - 0.12, 1.02)]], HEAT, 1.5, 0.35 + heat, 2);
      }
    /* inside, once it opens: the dish's ribs and rings, lit from below */
    if (e > 0.05) {
      for (const k of [0.4, 0.7, 0.95]) h.lines([T.map((t) => P(t, 0.02, k)), T.map((t) => P(t, 3.12, k))], PINK, 1.2, 0.6 * e, 2);
      for (let k = 1; k < 5; k++) h.lines([[P(T[k], 0.02, 0.95), [0, P(T[k], 0, 0.95)[1], 0], P(T[k], 3.12, 0.95)]], K, 1.3, 0.7 * e, 2);
      h.glow([s * 2, 6, 0], 13, K, 0.3 * e, 1);
    }
    /* raised fins down each side, a crest vent, an eye cluster and ribbed cooling hoses over the dome */
    for (let i = 0; i < 3; i++) {
      const p = P(0.75 + i * 0.32, 0.95 + i * 0.5);
      h.box(box(s, Math.abs(p[0]) - 1.5, Math.abs(p[0]) + 3.4, p[2] - 0.8, p[2] + 0.8), p[1] - 4.5, p[1] + 4, PINK, { dark: 0.12, lit: 0.4, bias: 4 }, { front: seams(0.5), back: seams(0.5) });
    }
    h.block(box(s, 1, 6.5, 6, 12.5), 14, box(s, 1, 5, 6.5, 11), 18, BLUE, { dark: 0.1, lit: 0.36, bias: 4 }, { top: louvres(0.12, 0.88, 0.12, 0.88, 5), front: louvres(0.12, 0.88, 0.2, 0.8, 4) });
    const eye = P(1.35, 0.72, 1.03);
    h.tube([eye[0] * 0.9, eye[1], eye[2] * 0.9], [eye[0] * 1.08, eye[1], eye[2] * 1.08], 2.6, 1.9, 7, STEEL, { dark: 0.08, lit: 0.34, bias: 4 });
    h.glow([eye[0] * 1.12, eye[1], eye[2] * 1.12], 3.2, K, 0.75, 6);
    for (const [ph, c] of [[2.1, STEEL], [2.6, HEAT]] as [number, string][]) {
      const run = [0.25, 0.6, 1, 1.4, 1.8].map((t) => P(t, ph, 1.07));
      for (let k = 0; k + 1 < run.length; k += rec.on ? 2 : 1) h.tube(run[k], run[k + 1], 0.85, 0.85, 5, k % 2 ? c : BLUE, { dark: 0.09, lit: 0.34, bias: 3 });
    }
  }
  const gone = !!b.crip && b.crip === 'down';
  /* the collar its arms turn in, with a louvred skirt */
  m.tube([0, 3, 0], [0, -4, 0], 15.5, 13, 12, STEEL, { dark: 0.07, lit: 0.26, lw: 1.2, bias: 1 });
  for (let i = 0; i < 12; i++) {
    const a = i * 0.5236 + 0.2;
    for (const y of [-2.6, -1.3, 0]) m.lines([[[Math.cos(a) * 15, y, Math.sin(a) * 15], [Math.cos(a + 0.26) * 15, y, Math.sin(a + 0.26) * 15]]], HEAT, 1.2, 0.3 + heat * 0.8, 2);
  }
  if (gone) {
    m.glow([0, 6, 0], 14, K, 0.35 + e * 0.15, 3);
    m.tube([0, 1, 0], [0, 7, 0], 8, 6, 8, PINK, { dark: 0.06, lit: 0.3, bias: 1 });
  }
  /* three lift turbines underneath, each a shrouded fan with its jet */
  if (!gone)
    for (const [x, z] of [[-10, 3], [10, 3], [0, 11]]) {
      m.tube([x, -3.5, z], [x, -7.5, z], 4.3, 5, 9, BLUE, { dark: 0.07, lit: 0.28 });
      m.lines([0, 1, 2, 3].map((n) => [[x, -7.7, z], [x + Math.cos(spin + n * 1.571) * 4.6, -7.7, z + Math.sin(spin + n * 1.571) * 4.6]] as V3[]), C, 1.4, 0.8, 1);
      m.glow([x, -11, z], 6.5, C, 0.42);
      m.glow([x, -16, z], 4.5, C, 0.24);
    }
  /* the beak: two digger buckets, toothed, on hydraulic rams */
  if (!gone) {
    const op = 0.12 + (b.bk ?? 0) * 0.62 + (b.grb === 'held' && !PS.calm ? Math.sin(b.t * 9) * 0.12 : 0);
    for (const s of [1, -1]) {
      const c = Math.cos(op),
        sn = Math.sin(op),
        J = m.sub((p) => [p[0], BEAK[1] + s * (p[1] * c - p[2] * sn), BEAK[2] + p[2] * c + p[1] * sn]);
      J.block([-6, 6, -9, 2], 0.3, [-4.8, 4.8, -7, 2], 5, s > 0 ? C : BLUE, { dark: 0.11, lit: 0.4, lw: 1.4, bias: 6 }, { top: dets(seams(0.33, 0.66), piping(0.7)), left: louvres(0.2, 0.8, 0.25, 0.75, 3), right: louvres(0.2, 0.8, 0.25, 0.75, 3), back: seams(0.2, 0.4, 0.6, 0.8) });
      for (const x of [-4.6, -2.3, 0, 2.3, 4.6]) J.tube([x, 1, -8.6], [x * 0.95, -1.6, -11], 0.95, 0.1, 4, PINK, { lit: 0.6, bias: 8 });
      for (const x of [-6.4, 6.4]) m.tube([x, BEAK[1] + s * 2, -8], [x * 0.95, BEAK[1] + s * (3 + op * 4), BEAK[2] - 3], 0.7, 0.5, 5, STEEL, { bias: 7 });
    }
    m.glow([0, BEAK[1], BEAK[2] + 1], 5 + (b.bk ?? 0) * 4, K, 0.25 + (b.bk ?? 0) * 0.45, 5);
  }
  for (const g of b.segs) {
    const i = g.i,
      hot = g.hit > 0,
      n = m.sub((p) => p, hot);
    if (isArm(i)) {
      const A = armRoot(i);
      m.tube([A[0] * 0.82, -1.5, A[2] * 0.82], [A[0] * 1.08, -2.2, A[2] * 1.08], 4.2, 3.7, 7, STEEL, { dark: 0.08, lit: 0.32, bias: 2 });
      /* (in the headset, fewer pieces to each arm, to keep it smooth) */
      const N = rec.on ? 9 : 12,
        last = g.gone ? 2 : N,
        P = Array.from({ length: N + 1 }, (_, k) => armAt(b, i, k / N));
      /* bundles of wire from the mantle to the arm, slack, with a pulse running down one */
      const w0: V3 = [A[0] * 0.95, 9, A[2] * 0.95],
        wires = [0, 1, 2, 3].map((k) => {
          const tw = (k - 1.5) * 0.17,
            c = Math.cos(tw),
            s = Math.sin(tw),
            q = P[g.gone ? 1 : 2 + Math.min(k, 2)];
          return bend([[w0[0] * c - w0[2] * s, 9 - k * 2.5, w0[0] * s + w0[2] * c], [A[0] * 1.7 * c - A[2] * 1.7 * s, 9 - k * 2.6, A[0] * 1.7 * s + A[2] * 1.7 * c], [q[0], q[1] + 2.6, q[2]]], 5);
        });
      wires.forEach((w, k) => m.lines([w], [PINK, '#cfe6ff', HEAT, C][k], [2.6, 2, 1.8, 1.5][k], 0.95, 6));
      if (!PS.calm && !g.gone) m.glow(wires[0][Math.floor(((b.t * 0.7 + i * 0.13) % 1) * (wires[0].length - 1))], 1.8, '#ffffff', 0.5, 7);
      for (let k = 0; k < last; k++) {
        const r = 3.5 * (1 - (k / N) * 0.72),
          r2 = 3.5 * (1 - ((k + 1) / N) * 0.72);
        n.tube(mix(P[k], P[k + 1], 0.08), mix(P[k], P[k + 1], 0.86), r, r2, 6, k % 2 ? BLUE : C, { dark: 0.09, lit: 0.34, bias: 1 });
        /* a bright ring at each joint, armour on top of every other one, and a sucker below */
        n.tube(mix(P[k], P[k + 1], 0.86), mix(P[k], P[k + 1], 1.06), r2 * 0.75, r2 * 0.75, 5, PINK, { dark: 0.1, lit: 0.42 });
        if (k % 2 === 0 && k < (rec.on ? 5 : 9)) {
          const c = mix(P[k], P[k + 1], 0.45);
          n.box([c[0] - r * 0.7, c[0] + r * 0.7, c[2] - r * 0.7, c[2] + r * 0.7], c[1] + r * 0.75, c[1] + r * 1.25, PINK, { dark: 0.13, lit: 0.42, bias: 2 });
        }
        if (k > 1 && !rec.on) n.glow([mix(P[k], P[k + 1], 0.5)[0], mix(P[k], P[k + 1], 0.5)[1] - r, mix(P[k], P[k + 1], 0.5)[2]], r * 0.55, C, 0.4, 1);
      }
      if (g.gone) {
        m.glow(P[2], 4 + (PS.calm ? 0 : Math.sin(b.t * 31 + i) * 1.3), HEAT, 0.55, 3);
        continue;
      }
      /* the armoured elbow you shoot */
      const c = krakenPos(i, b),
        a0 = armAt(b, i, 0.4),
        a1 = armAt(b, i, 0.6);
      /* (a heavy sleeve clamped round the arm, banded, with a hot seam) */
      n.tube(mix(a0, a1, -0.1), mix(a0, a1, 0.3), 2.6, 3.7, 8, K, { dark: 0.16, lit: 0.46, bias: 3 });
      n.tube(mix(a0, a1, 0.3), mix(a0, a1, 0.7), 3.7, 3.7, 8, K, { dark: 0.2, lit: 0.5, lw: 1.4, bias: 4 });
      n.tube(mix(a0, a1, 0.7), mix(a0, a1, 1.1), 3.7, 2.4, 8, K, { dark: 0.16, lit: 0.46, bias: 3 });
      n.glow(c, 5, HEAT, 0.3, 5);
      /* the claw: three hooks */
      const tip = P[N],
        back = P[N - 1],
        dir: V3 = [tip[0] - back[0], tip[1] - back[1], tip[2] - back[2]];
      for (const s of [-1, 0, 1]) n.tube(tip, [tip[0] + dir[0] * 1.1 - (dir[2] * s * 0.6), tip[1] + dir[1] * 1.1 + (s ? -1.5 : 2), tip[2] + dir[2] * 1.1 + dir[0] * s * 0.6], 0.9, 0.08, 4, K, { lit: 0.55, bias: 2 });
    } else if (!g.gone) {
      const s = i === 8 ? -1 : 1,
        w = m.sub((p) => swivel(krakenPos(i, b), krakenYaw(b, i), krakenEl(b, i), p), hot);
      /* its shoulder mount, and the hoses that feed it */
      m.tube([s * 12, 7, -1], [s * 15.5, 9, -3], 2.8, 2.3, 7, STEEL, { bias: 6 });
      for (const d of [0, 1.8]) {
        const run = bend([[s * 11, 14 - d, 3], [s * 16, 17.5 - d, 2], [s * 19, 14 - d * 0.4, 0]], 3);
        for (let k = 0; k + 1 < run.length; k++) m.tube(run[k], run[k + 1], 0.75, 0.75, 5, k % 2 ? HEAT : STEEL, { dark: 0.08, lit: 0.32, bias: 7 });
      }
      if (i === 8) {
        /* six big rocket tubes in a louvred box */
        w.box([-4.7, 4.7, -7, 7], -4.6, 4.6, BLUE, { dark: 0.12, lit: 0.4, lw: 1.3, bias: UP }, { left: louvres(0.15, 0.85, 0.2, 0.8, 5), right: louvres(0.15, 0.85, 0.2, 0.8, 5), top: dets(cross, seams(0.33, 0.66)), front: louvres(0.12, 0.88, 0.15, 0.85, 5) });
        for (let k = 0; k < 6; k++) {
          const x = ((k % 2) - 0.5) * 4.6,
            y = ((k >> 1) - 1) * 2.9;
          w.tube([x, y, -8.4], [x, y, -6.8], 1.35, 1.35, 7, PINK, { lit: 0.42, bias: UP + 1 });
          if (!((g.empty ?? 0) & (1 << k))) w.tube([x, y, -9.6], [x, y, -8], 0.1, 1, 6, K, { lit: 0.5, bias: UP + 2 });
          if (g.mk === k && (g.mf ?? 0) > 0) w.glow([x, y, -10], 3.6, HEAT, 0.6, UP + 4);
        }
      } else {
        /* three long guns, with vented jackets and an ammunition drum */
        w.block([-4.3, 4.3, -5.5, 6], -3.9, [-3.6, 3.6, -4.6, 5.4], 3.9, C, { dark: 0.12, lit: 0.42, lw: 1.3, bias: UP }, { left: louvres(0.15, 0.85, 0.2, 0.8, 5), right: louvres(0.15, 0.85, 0.2, 0.8, 5), top: dets(seams(0.33, 0.66), piping(0.5)), front: louvres(0.12, 0.88, 0.15, 0.85, 4) });
        w.tube([-3, -4.8, 2], [3, -4.8, 2], 2.3, 2.3, 8, STEEL, { bias: UP + 1 });
        for (let k = 0; k < 3; k++) {
          const x = (k - 1) * 2.4;
          w.tube([x, 0, -13.5], [x, 0, -5], 0.62, 0.8, 6, STEEL, { lit: 0.45, bias: UP + 1 });
          w.tube([x, 0, -10], [x, 0, -6], 1.05, 1.05, 6, PINK, { lit: 0.42, bias: UP + 2 });
          if (g.mk === k && (g.mf ?? 0) > 0) w.glow([x, 0, -14.4], 3, '#ffd27a', 0.7, UP + 4);
        }
      }
    }
  }
  /* Prime and Omega: a crown of horns */
  if (b.loop && !gone) for (let i = 0; i < 6; i++) m.tube([Math.cos(i * 1.047) * 7, 21, Math.sin(i * 1.047) * 8], [Math.cos(i * 1.047) * 13, 29 + b.loop * 2, Math.sin(i * 1.047) * 14], 1.6, 0.1, 5, K, { lit: 0.5, bias: 4 });
  m.heart();
  m.paint();
  if (sea && (b.dv === 'down' || b.dv === 'rise' || (gone && !b.sky))) {
    /* rings spreading where it meets the water */
    const y = (z: number) => waterAt(z) + 0.3;
    for (let k = 0; k < 3; k++) {
      const u = PS.calm ? k / 3 : (b.t * 0.5 + k / 3) % 1,
        w = new Solid((p) => {
          const q = bWorld(p[0], 0, p[2], 0);
          return [q[0], y(q[2]), q[2]];
        }, false, fade);
      w.lines([Array.from({ length: 19 }, (_, i): V3 => [Math.cos(i * 0.3491) * (18 + u * 26), 0, Math.sin(i * 0.3491) * (18 + u * 26)])], '#cfffff', 1.4, 0.6 * (1 - u));
      w.paint();
    }
  }
  splashes(b, fade * 0.55);
  if (b.dr || (spl > 0.5 && !G.af)) drawRay(b, fade);
}

/** the satellite homing in on the wreck: a shaft of light from the sky, widening and brightening as time runs out, with a ring
    closing in on the water, and the drone's marker beam on the hull */
function drawSky(b: Boss, fade: number) {
  const s = b.sky!,
    k = Math.min(1, s.t / guideFor(b)),
    hit = s.hit != null ? Math.min(1, s.hit / 1.1) : 0,
    c = bWorld(0, 0, 0, 0),
    y0 = waterAt(c[2]) + 0.4,
    K = look.core,
    r = (G.kr ? 17 : 3 + k * 12) * (1 + hit * hit * 6),
    top = y0 + 520,
    m = new Solid((p) => [c[0] + p[0], p[1], c[2] + p[2]], false, fade),
    at = (a: number, y: number, q: number): V3 => [Math.cos(a) * q, y, Math.sin(a) * q],
    N = 8;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 6.2832,
      e = ((i + 1) / N) * 6.2832;
    m.lines([[at(a, y0, r), at(a, y0 + 60, r), at(a, y0 + 200, r), at(a, top, r)]], K, 1 + k * 1.2 + hit * 2, 0.25 + k * 0.45 + hit * 0.3);
    if (hit) m.lines([[at(a, y0, r * 0.6), at(e, top, r * 0.6)]], K, 2, 0.6 * hit);
  }
  /* (the light inside it: broad and soft, so you can still see through it) */
  for (const [w, a] of [[16, 0.1], [7, 0.2]]) m.lines([[[0, y0, 0], [0, y0 + 120, 0], [0, top, 0]]], K, w * (0.7 + k * 0.9 + hit), a + k * 0.14);
  /* pulses running down it (still, with Reduce motion) */
  for (let i = 0; i < 6; i++) {
    const u = PS.calm ? i / 6 : (b.t * (0.35 + k * 0.5) + i / 6) % 1,
      y = y0 + (1 - u) * 230;
    m.lines([Array.from({ length: N + 1 }, (_, j) => at((j / N) * 6.2832, y, r * 1.12))], K, 1.3, 0.3 + k * 0.5);
  }
  m.glow([0, y0 + 3, 0], 5 + k * 9 + hit * 40, K, 0.2 + k * 0.25 + hit * 0.3);
  /* the ring closes in on it as the time goes */
  const q = 20 + (1 - k) * 70;
  m.lines([Array.from({ length: 33 }, (_, j) => at((j / 32) * 6.2832, y0, q))], PINK, 2, 0.8);
  for (let i = 0; i < 4; i++) m.lines([[at(i * 1.5708, y0, q - 7), at(i * 1.5708, y0, q + 7)]], PINK, 2.4, 0.9);
  if (b.dr) {
    const d = b.dr.p,
      j: V3 = [d[0] - c[0], d[1], d[2] - c[2]];
    m.lines([[j, [0, y0 + 8, 0]]], PINK, 1.3, 0.75);
  }
  m.paint();
}

/** the drone that was inside: a flying ray, its wings beating slowly, with gills, a whip of a tail and a burning eye */
function drawRay(b: Boss, fade: number) {
  const d = b.dr,
    C = look.col,
    K = look.core,
    t = b.t,
    beat = PS.calm ? 0.1 : Math.sin(t * 5) * 0.32,
    cb = Math.cos(d?.bank ?? 0),
    sb = Math.sin(d?.bank ?? 0),
    /* (it folds away inside as the shell shuts) */
    big = d ? 1 : Math.max(0.01, Math.min(1, ((b.cleft ?? 1) - 0.5) / 0.35)),
    m = new Solid(
      (p) => {
        const q = swivel([0, 0, 0], d?.yaw ?? 0, d?.pitch ?? 0, [(p[0] * cb - p[1] * sb) * 1.35 * big, (p[0] * sb + p[1] * cb) * 1.35 * big, p[2] * 1.35 * big]);
        return d ? [d.p[0] + q[0], d.p[1] + q[1], d.p[2] + q[2]] : bWorld(q[0], q[1] + 4 + 18 * big, q[2], 0);
      },
      false,
      fade,
    ),
    a = m.sub((p) => p, b.core.hit > 0);
  const ring = (z: number, w: number, h: number): V3[] => Array.from({ length: 6 }, (_, i) => [Math.cos(i * 1.047) * w, Math.sin(i * 1.047) * h, z]);
  skin(a, [ring(-14, 1, 0.6), ring(-6, 4.6, 2.8), ring(3, 4, 2.6), ring(12, 1.2, 1)], C, { dark: 0.12, lit: 0.44, lw: 1.3 }, (_, j) => (j % 3 ? louvres(0.2, 0.8, 0.25, 0.75, 3) : seams(0.5)));
  for (const s of [-1, 1]) {
    const W = (u: number, z: number): V3 => [s * (3.5 + u * 15), beat * u * u * 15 + 0.4, z],
      w: V3[] = [W(0, -7), W(0.55, -3), W(1, 4), W(0.6, 6), W(0, 7)];
    skin(a, [w.map((p): V3 => [p[0], p[1] - 0.5, p[2]]), w.map((p): V3 => [p[0], p[1] + 0.5, p[2]])], BLUE, { dark: 0.13, lit: 0.44, lw: 1.3 });
    /* ribs through the wing, gill slits by the body, and a light at the tip */
    for (const u of [0.25, 0.45, 0.65]) a.lines([[W(u, -4 + u * 3), W(u, 6)].map((p) => [p[0], p[1] + 0.7, p[2]] as V3)], PINK, 1.2, 0.8, 1);
    for (const z of [-3, -1, 1]) a.lines([[[s * 4.4, 1.7, z], [s * 6.6, 1.4, z + 1.2]]], HEAT, 1.7, 0.9, 2);
    a.glow(W(1, 4), 2.6, PINK, 0.7, 2);
    a.tube([s * 2.2, 1.5, 6], [s * 5.5, 6, 13], 1.1, 0.15, 4, PINK, { lit: 0.5 });
    a.tube([s * 2.4, -1.5, -7], [s * 3.4, -2.4, -13], 0.6, 0.4, 5, STEEL, { lit: 0.5, bias: 1 });
    a.glow([s * 2.4, 0, 12.5], 4, C, 0.5, 1);
  }
  const tail = Array.from({ length: 7 }, (_, i): V3 => [Math.sin(t * 4 - i * 0.8) * i * (PS.calm ? 0.1 : 0.5), 0.3, 12 + i * 3]);
  for (let i = 0; i < 6; i++) a.tube(tail[i], tail[i + 1], 0.9 - i * 0.13, 0.78 - i * 0.13, 5, i % 2 ? BLUE : C, { lit: 0.45 });
  a.glow([0, 1.2, -11], 3.4, K, 0.8, 3);
  m.paint();
}
