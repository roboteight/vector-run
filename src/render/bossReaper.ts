/* The Reaper: Chris's hover-combine, as one solid model in the game's own style, so near parts hide far ones. Drum in front,
   scythe arms folded over its sides, a gatling each side, missile turrets on the deck, and the reactor in a ribcage behind. */
import { bWorld, look } from '../game/bossShape';
import { swivel } from '../game/gunshipShape';
import { DRUM, DRUM_X, elbow, onScythe, reaperEl, reaperPos, reaperYaw, shoulder } from '../game/reaperShape';
import { S as PS } from '../settings';
import type { Boss, V3 } from '../types';
import { skin } from './bossGunship';
import { shadow } from './bossMil';
import { dets, louvres, piping, seams, Solid, type Look } from './solid';

const EDGE = '#ff4fa3',
  STEEL = '#a992c9',
  UP = 14;
const cross = (q: (u: number, v: number) => V3): V3[][] => [[q(0.1, 0.1), q(0.9, 0.9)], [q(0.9, 0.1), q(0.1, 0.9)]];

export function drawReaper(b: Boss, fade: number) {
  const C = look.col,
    R = look.core,
    m = new Solid((p) => bWorld(p[0], p[1], p[2], 0), false, fade),
    slab = (pr: [number, number][], x0: number, x1: number, col: string, o: Look = {}, det?: (i: number, j: number) => Look['det']) =>
      skin(m, [x0, x1].map((x) => pr.map(([y, z]): V3 => [x, y, z])), col, o, det),
    lr = (s: number, x0: number, x1: number, z0: number, z1: number): [number, number, number, number] => [Math.min(s * x0, s * x1), Math.max(s * x0, s * x1), z0, z1];
  shadow(-32, 32, -38, 28, -17, fade);
  /* the hull, in lengths so each is hidden by what's really in front of it */
  for (let z = -20; z < 22; z += 10.6)
    m.box([-17, 17, z, z + 10.6], -9, -0.5, C, { dark: 0.07, lit: 0.24 }, { front: z > 10 ? dets(louvres(0.2, 0.8, 0.15, 0.85, 5)) : undefined, top: seams(0.33, 0.66) });
  /* the deck, sloping up to a flat top in front of the ribcage */
  m.block([-21, 21, -20, 7], -1.5, [-13.5, 13.5, -12, 4], 6.5, C, { dark: 0.1, lit: 0.34, lw: 1.4, bias: 4 }, { top: dets(seams(0.33, 0.66), cross), back: seams(0.25, 0.5, 0.75), left: piping(0.4), right: piping(0.4) });
  /* the cowl over the drum, with two slit eyes */
  slab([[-6, -21], [0.5, -24.5], [3.6, -13], [-2, -11]], -20.5, 20.5, EDGE, { dark: 0.1, lit: 0.3, lw: 1.3, bias: 5 }, (_, j) => (j === 1 ? dets(seams(0.25, 0.5, 0.75), louvres(0.03, 0.2, 0.2, 0.8, 5), louvres(0.8, 0.97, 0.2, 0.8, 5)) : undefined));
  for (const s of [-1, 1]) {
    m.face([[s * 5, 1.1, -22.6], [s * 12, 2, -19.4], [s * 12, 2.5, -17.4], [s * 5, 1.5, -21]], [s * 8, -4, -18], R, { dark: 0.7, lit: 0.3, bias: 9 });
    m.glow([s * 8.5, 2.6, -20], 3.4, R, 0.35, 10);
    /* the hover pods down each side, spiked at the front, glowing beneath */
    for (let z = -20; z < 16; z += 9.4)
      m.box(lr(s, 18, 28.5, z, z + 9.4), -10, -3.6, C, { dark: 0.06, lit: 0.22 }, { top: seams(0.5), left: louvres(0.2, 0.8, 0.2, 0.8, 3), right: louvres(0.2, 0.8, 0.2, 0.8, 3) });
    m.glow([s * 23, -11.5, -10], 7, C, 0.3);
    m.glow([s * 23, -11.5, 9], 7, C, 0.3);
    m.tube([s * 23, -6.6, -19.5], [s * 23, -6.6, -28], 3, 0.1, 5, EDGE, { lit: 0.5 });
    /* the arms that carry the drum */
    m.box(lr(s, 29.2, 32, -31, -14), -8, -2.6, C, { dark: 0.12, lit: 0.36, bias: 2 }, { left: seams(0.33, 0.66), right: seams(0.33, 0.66) });
    /* thrusters */
    m.tube([s * 13, -4.6, 21], [s * 13, -4.6, 27.5], 3.8, 5, 8, EDGE, { dark: 0.06, lit: 0.3 });
    m.glow([s * 13, -4.6, 29], 7 + (PS.calm ? 0 : Math.sin(b.t * 23 + s) * 0.8), C, 0.5, 2);
    /* a strut to each gatling */
    m.box(lr(s, 21, 31, -6.5, -3), 0.5, 3.4, EDGE, { dark: 0.08, lit: 0.26, bias: 5 });
    /* what each missile turret stands on */
    m.tube([s * 14.5, 1, 5], [s * 14.5, 7.9, 5], 5.2, 4, 6, STEEL, { bias: 8 });
    /* Prime and Omega: tusks at the corners */
    if (b.loop) m.tube([s * 18, 1, -23], [s * 21, 6 + b.loop * 2, -36 - b.loop * 4], 1.9, 0.1, 5, R, { lit: 0.5, bias: 8 });
  }
  /* grilles on the deck, with a row of slats you can see glow through; and stacks behind, smoking hot */
  for (const s of [-1, 1]) {
    for (let k = 0; k < 5; k++) m.lines([[[s * 4, 6.7, -10 + k * 2.4], [s * 11, 6.7, -10 + k * 2.4]]], k % 2 ? EDGE : C, 1.5, 0.9, 7);
    m.glow([s * 7.5, 6.8, -5], 5, C, 0.22, 7);
    for (const [x, z] of [[17.5, 12], [17.5, 17]]) {
      m.tube([s * x, -1, z], [s * x, 6.5, z + 3], 1.6, 1.6, 7, STEEL, { dark: 0.07, lit: 0.3, bias: 5 });
      m.tube([s * x, 6, z + 2.8], [s * x, 7.6, z + 3.4], 2.1, 2.1, 7, EDGE, { lit: 0.35, bias: 6 });
      m.glow([s * x, 8, z + 3.6], 2.4, C, 0.4, 7);
    }
    /* fuel pipes along the hull, in clips, from the thrusters to the gatlings */
    for (const [y, col] of [[-1.4, STEEL], [-0.1, EDGE]] as const) {
      m.lines([[[s * 14, y - 1, 20], [s * 17.6, y, 16], [s * 17.6, y, 0], [s * 21, y + 1, -4], [s * 29, y + 1.6, -4.4]]], col, 2.2, 0.85, 6);
    }
    for (const z of [13, 7.5, 2]) m.box(lr(s, 16.8, 18.4, z, z + 1), -2.2, 0.6, STEEL, { lit: 0.3, bias: 6 });
    /* wires: looping from the deck to each turret, and slack along the drum's arm */
    for (const [q, h] of [[0, 2.4], [1.2, 3.6]]) {
      const sag = (A: V3, B: V3, dip: number) => [0, 0.25, 0.5, 0.75, 1].map((u): V3 => [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u - Math.sin(u * 3.1416) * dip, A[2] + (B[2] - A[2]) * u]);
      m.lines([sag([s * (8 + q), 6.6, 2], [s * (11 + q), 9.6, 7], -h)], q ? EDGE : '#ffcf7a', 1.1, 0.8, 9);
      m.lines([sag([s * (19.5 + q), 0.4, -12], [s * 30.5, -2.4 + q, -24], h)], q ? EDGE : '#ffcf7a', 1.1, 0.8, 7);
      /* (and from the shoulder down the upper arm) */
      if (!b.segs[s < 0 ? 4 : 5]?.gone) m.lines([sag([s * (21 + q), 5, 4], [s * 35, 7.4, 20], h)], q ? C : '#ffcf7a', 1.1, 0.8, UP + 2);
    }
  }
  /* the drum: its axle, and blades that spin faster the more it's lost (and as it charges) */
  const spin = b.t * (PS.calm ? 1.2 : b.ram ? 13 : 4 + (1 - b.segs.filter((g) => !g.gone).length / b.segs.length) * 6),
    N = 11;
  m.tube([-DRUM_X, DRUM[1], DRUM[2]], [DRUM_X, DRUM[1], DRUM[2]], 5.6, 5.6, 8, STEEL, { dark: 0.05, lit: 0.18 });
  for (let i = 0; i < N; i++) {
    const x = -DRUM_X + 2 + (i * (DRUM_X * 2 - 4)) / (N - 1),
      a0 = -spin + i * 0.78,
      at = (r: number, a: number, dx: number): V3 => [x + dx, DRUM[1] + Math.sin(a) * r, DRUM[2] + Math.cos(a) * r],
      ring = (dx: number) => Array.from({ length: 8 }, (_, n) => at(n % 2 ? 7.4 : 10.4, a0 + n * 0.785, dx));
    skin(m, [ring(-0.6), ring(0.6)], i % 2 ? EDGE : C, { dark: 0.08, lit: 0.3, lw: 0.9 });
  }
  /* the cradle the reactor sits in; its ribs part, and the shield behind it drops, as it rises */
  const o = b.open;
  m.box([-12, 12, 7.5, 21], -0.6, 1, C, { dark: 0.05, lit: 0.2, bias: 2 });
  if (o > 0.05) m.glow([0, 4, 14.5], 12, R, 0.3 * o, 6);
  for (let i = 0; i < 4; i++)
    for (const s of [-1, 1]) {
      const z = 9.5 + i * 3.4,
        c = Math.cos(o * 1.1),
        n = Math.sin(o * 1.1),
        pl = [0, 0.3, 0.6, 0.86, 1].map((u): V3 => {
          const a = u * 1.571,
            x = Math.cos(a) * 9.5 - 9.5,
            y = Math.sin(a) * 10;
          return [s * (9.5 + x * c + y * n), 1 + y * c - x * n, z];
        });
      m.lines([pl], C, 2.6, 0.95, 7);
      m.lines([pl.map((p) => [p[0], p[1], p[2] + 1.1] as V3)], EDGE, 1.1, 0.7, 7);
    }
  const sh = 0.2 + o * 1.15,
    up = (x: number, h: number, t: number): V3 => [x, -1 + Math.cos(sh) * h - Math.sin(sh) * t, 21.5 + Math.sin(sh) * h + Math.cos(sh) * t];
  skin(m, [[up(-12, 0, 0), up(12, 0, 0), up(9, 11, 0), up(-9, 11, 0)], [up(-12, 0, 1.6), up(12, 0, 1.6), up(9, 11, 1.6), up(-9, 11, 1.6)]], EDGE, { dark: 0.1, lit: 0.34, lw: 1.4, bias: 4 });
  for (let k = 1; k < 5; k++) m.lines([[up(-9.6 + k * 0.4, k * 2.1, 1.8), up(9.6 - k * 0.4, k * 2.1, 1.8)]], C, 1.4, 0.8, 6);

  for (const g of b.segs) {
    if (g.gone) continue;
    const hot = g.hit > 0,
      i = g.i,
      s = i % 2 ? 1 : -1;
    if (i < 2) {
      /* a gatling: its housing, and six barrels that spin up to fire */
      const w = m.sub((p) => swivel(reaperPos(i, b), reaperYaw(b, i), reaperEl(b, i), p), hot),
        firing = (g.lock ?? 0) > b.t,
        a0 = b.t * (firing && !PS.calm ? 22 : 1.4);
      w.box([-3.9, 3.9, -6, 7], -3.4, 3.4, C, { dark: 0.13, lit: 0.42, lw: 1.3, bias: UP }, { left: louvres(0.15, 0.85, 0.2, 0.8, 4), right: louvres(0.15, 0.85, 0.2, 0.8, 4), top: seams(0.33, 0.66), front: cross });
      for (let k = 0; k < 6; k++) {
        const a = a0 + k * 1.047,
          x = Math.cos(a) * 1.9,
          y = Math.sin(a) * 1.9;
        w.tube([x, y, -19.5], [x, y, -6], 0.55, 0.55, 5, STEEL, { lit: 0.5, bias: UP + 2 });
      }
      for (const z of [-9, -17]) w.tube([0, 0, z - 0.8], [0, 0, z], 2.9, 2.9, 8, EDGE, { dark: 0.14, lit: 0.4, bias: UP + 3 });
      if ((g.mf ?? 0) > 0) w.glow([0, 0, -21], 4, '#ffc46a', 0.6, UP + 6);
    } else if (i < 4) {
      /* a missile turret: six tubes, a warhead in every loaded one */
      const w = m.sub((p) => swivel(reaperPos(i, b), reaperYaw(b, i), reaperEl(b, i), p), hot);
      w.box([-5.3, 5.3, -5.8, 5.8], -3.5, 3.5, C, { dark: 0.13, lit: 0.42, lw: 1.3, bias: UP }, { left: louvres(0.15, 0.85, 0.2, 0.8, 4), right: louvres(0.15, 0.85, 0.2, 0.8, 4), top: seams(0.33, 0.66), front: cross });
      for (let k = 0; k < 6; k++) {
        const x = ((k % 3) - 1) * 3,
          y = Math.floor(k / 3) ? 1.5 : -1.5;
        w.face(Array.from({ length: 6 }, (_, n): V3 => [x + Math.cos(n * 1.047) * 1.25, y + Math.sin(n * 1.047) * 1.25, -5.9]), [x, y, 0], C, { dark: 0.02, lit: 0.03, bias: UP + 1 });
        if (!((g.empty ?? 0) & (1 << k))) w.tube([x, y, -7.6], [x, y, -5.9], 0.1, 0.9, 5, R, { lit: 0.5, bias: UP + 2 });
        if (g.mk === k && (g.mf ?? 0) > 0) w.glow([x, y, -7.5], 3.6, '#ff9a4a', 0.6, UP + 4);
      }
    } else if (i < 6) {
      /* a scythe arm: shoulder to elbow, forearm, and a great curved blade that glows as it's wound up */
      const w = m.sub((p) => p, hot),
        A = shoulder(i),
        E = elbow(i),
        P = (u: number, h: number, x = 0) => onScythe(b, i, u, h, x),
        ready = (g.lock ?? 0) > b.t || !!b.ram;
      w.tube(A, E, 1.9, 1.6, 6, STEEL, { dark: 0.12, lit: 0.4, bias: UP });
      w.tube([E[0] - s * 2, E[1], E[2]], [E[0] + s * 2, E[1], E[2]], 2.6, 2.6, 8, EDGE, { lit: 0.45, bias: UP + 1 });
      w.tube(P(0, 0), P(25, 0), 1.7, 1.2, 6, C, { dark: 0.13, lit: 0.42, bias: UP + 2 });
      /* (its back, then its cutting edge) */
      const back: V3[] = [[24, 1.8, 0], [31, 4, 0], [39, 3.4, 0], [47, -2, 0], [53, -11, 0]],
        cut: V3[] = [[23, -1.8, 0], [30, -2.4, 0], [37, -3.2, 0], [44.5, -6.4, 0], [53, -11, 0]];
      for (let k = 0; k < 4; k++) {
        const q = [back[k], back[k + 1], cut[k + 1], cut[k]].map((p) => P(p[0], p[1]));
        w.face(k === 3 ? [q[0], q[1], q[3]] : q, P(36, 0, -s * 6), EDGE, { dark: 0.2, lit: 0.35, two: true, lw: 1.2, bias: UP + 3 });
      }
      w.lines([cut.map((p) => P(p[0], p[1]))], ready ? '#ffffff' : R, ready ? 2.6 : 1.6, 0.95, UP + 4);
      if (ready) w.glow(P(42, -4), 7, R, 0.35, UP + 4);
    } else {
      /* an armour plate, leaning in at the top */
      const [x, y, z] = reaperPos(i, b),
        w = m.sub((p) => p, hot);
      w.block(lr(s, Math.abs(x) - 0.6, Math.abs(x) + 1.4, z - 7.4, z + 7.4), y - 5, lr(s, Math.abs(x) - 2.6, Math.abs(x) - 0.8, z - 6.4, z + 6.4), y + 5, EDGE, { dark: 0.14, lit: 0.42, lw: 1.3, bias: 6 }, { left: dets(cross, seams(0.5)), right: dets(cross, seams(0.5)) });
    }
  }
  m.heart();
  m.paint();
}
