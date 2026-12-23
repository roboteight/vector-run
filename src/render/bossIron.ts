/* The Ironclad: an armoured missile carrier on twelve big wheels. One solid model, so near parts hide far ones. What stands
   on its deck is biased toward you, so the deck under it never covers it. */
import { bWorld, look } from '../game/bossShape';
import { swivel } from '../game/gunshipShape';
import { ironEl, IRON_POS, ironRaise, ironYaw, MSL_AT, MSL_LEN } from '../game/ironShape';
import { shade } from '../settings';
import type { Boss, V2, V3 } from '../types';
import { skin } from './bossGunship';
import { shadow } from './bossMil';
import { dets, louvres, piping, seams, Solid, type Look } from './solid';

const GLASS = '#bff6ff',
  STEEL = '#8fa9b5',
  UP = 14;
const cross = (q: (u: number, v: number) => V3): V3[][] => [[q(0.1, 0.1), q(0.9, 0.9)], [q(0.9, 0.1), q(0.1, 0.9)]];

export function drawIronclad(b: Boss, fade: number) {
  const C = look.col,
    R = look.core,
    m = new Solid((p) => bWorld(p[0], p[1], p[2], 0), false, fade),
    /** a shape across the hull from its outline seen from the side */
    slab = (pr: [number, number][], x0: number, x1: number, col: string, o: Look = {}, det?: (i: number, j: number) => Look['det']) =>
      skin(m, [x0, x1].map((x) => pr.map(([y, z]): V3 => [x, y, z])), col, o, det);
  shadow(-37, 37, -32, 48, -19.9, fade);
  /* the undercarriage, dark, between the wheels */
  slab([[-19, -22], [-16, -27], [-16, 45], [-19, 42]], -26, 26, C, { dark: 0.03, lit: 0.05, lw: 0.8 });
  /* the hull in lengths, so each is hidden by what's really in front of it: a sloped nose, then the deck */
  for (const [x0, x1] of [[-27.5, -9], [-9, 9], [9, 27.5]] as V2[]) {
    slab([[-18.5, -25], [-13, -31], [-8, -21], [-18.5, -21]], x0, x1, C, { dark: 0.1, lit: 0.32, lw: 1.4 }, (_, j) => (j === 1 ? dets(seams(0.33, 0.66), piping(0.35)) : undefined));
    for (let z = -21; z < 46; z += 13.4)
      m.box([x0, x1, z, z + 13.4], -18.5, -8, C, { dark: 0.09, lit: 0.28 }, { top: seams(0.5), front: z > 30 ? dets(louvres(0.15, 0.85, 0.2, 0.8, 4)) : undefined });
  }
  /* lamps at the back and headlights at the front */
  for (const s of [-1, 1]) {
    m.glow([s * 20, -12, 46.4], 3, R, 0.6, 2);
    m.tube([s * 20, -12.5, -30.5], [s * 20, -12.5, -27], 2.1, 2.1, 8, STEEL, { bias: 2 });
    m.glow([s * 20, -12.5, -31], 4, R, 0.5, 4);
  }
  /* wheels: six a side, their hubs showing which way they roll, under skirts with louvres */
  const roll = (b.mv?.[1] ?? b.t * 3) / 5.4;
  for (const s of [-1, 1]) {
    for (const z of [-16, -4.6, 6.8, 18.2, 29.6, 41]) {
      m.tube([s * 28, -14.4, z], [s * 34, -14.4, z], 5.4, 5.4, 12, C, { dark: 0.05, lit: 0.16, lw: 0.9 });
      const spoke: V3[][] = [];
      for (let k = 0; k < 5; k++) {
        const a = -roll + k * 1.2566;
        spoke.push([[s * 34.2, -14.4 + Math.sin(a) * 1.2, z + Math.cos(a) * 1.2], [s * 34.2, -14.4 + Math.sin(a) * 3.8, z + Math.cos(a) * 3.8]]);
      }
      m.lines(spoke, STEEL, 1.4, 0.8, 1.5);
    }
    for (let z = -25; z < 46; z += 14.2)
      m.box([Math.min(s * 34.4, s * 35.6), Math.max(s * 34.4, s * 35.6), z, z + 14.2], -13.6, -8, C, { dark: 0.12, lit: 0.3, bias: 1 }, { left: louvres(0.15, 0.85, 0.25, 0.8, 3), right: louvres(0.15, 0.85, 0.25, 0.8, 3) });
    for (let z = -25; z < 46; z += 14.2) m.box([Math.min(s * 27.5, s * 35), Math.max(s * 27.5, s * 35), z, z + 14.2], -9, -8, C, { dark: 0.09, lit: 0.26, bias: 1 }, { top: seams(0.5) });
    /* Prime and Omega bolt spikes along the skirts */
    if (b.loop) for (let z = -18; z <= 40; z += 9.6) m.tube([s * 35.4, -10.6, z], [s * (39.5 + b.loop * 1.5), -10.6, z], 1.3, 0.1, 5, R, { lit: 0.5, bias: 2 });
  }
  /* the cab, low at the front */
  const cab: [number, number][] = [[-8, -21], [-5, -21], [-0.5, -16.5], [-0.5, -10], [-8, -10]];
  slab(cab, -10, 10, C, { dark: 0.12, lit: 0.34, bias: UP });
  for (const [x0, x1] of [[-9, -3.4], [-2.8, 2.8], [3.4, 9]]) m.face([[x0, -4.6, -20.75], [x1, -4.6, -20.75], [x1, -1.2, -17.35], [x0, -1.2, -17.35]], [0, -6, -12], GLASS, { dark: 0.3, lit: 0.3, bias: UP + 3 });
  /* the reactor's armoured housing: the two halves of its roof slide apart as the reactor comes up */
  m.block([-10, 10, -8, 10], -8, [-8.5, 8.5, -6.5, 8.5], 7, C, { dark: 0.09, lit: 0.32, lw: 1.4, bias: UP }, { left: louvres(0.15, 0.85, 0.2, 0.75, 5), right: louvres(0.15, 0.85, 0.2, 0.75, 5), back: dets(seams(0.5), piping(0.3)), front: piping(0.5) });
  for (const s of [-1, 1]) {
    const o = s * b.open * 8;
    m.box([Math.min(0, s * 8.5) + o, Math.max(0, s * 8.5) + o, -6.5, 8.5], 7, 8.8, C, { dark: 0.16, lit: 0.42, bias: UP + 2 }, { top: cross });
  }
  if (b.open > 0.05) m.glow([0, 7.5, 1], 11, R, 0.35 * b.open, UP + 4);
  /* exhaust stacks and aerials at the back corners */
  for (const s of [-1, 1]) {
    m.tube([s * 22, -8, 40], [s * 22, 8, 40], 1.8, 1.8, 8, STEEL, { bias: UP });
    m.glow([s * 22, 9, 40], 3, R, 0.4, UP + 2);
    m.lines([[[s * 26, -8, 43], [s * 26.4, 15, 44]]], C, 1.1, 0.7, UP);
  }
  /* what each pod stands on: a turntable at the front, a raised frame at the back */
  for (const i of [0, 1, 2, 3]) {
    const [x, y, z] = IRON_POS[i];
    if (i > 1) m.block([x - 5, x + 5, z - 6, z + 6], -8, [x - 3, x + 3, z - 3, z + 3], y - 5.4, C, { dark: 0.09, lit: 0.28, bias: UP }, { left: louvres(0.2, 0.8, 0.2, 0.7, 4), right: louvres(0.2, 0.8, 0.2, 0.7, 4), back: cross, front: cross });
    else m.tube([x, -8, z], [x, y - 5.2, z], 5, 4.4, 10, STEEL, { bias: UP });
  }
  /* the pods: six tubes each, a rocket's nose in every loaded one */
  for (const g of b.segs) {
    if (g.gone) continue;
    const o = IRON_POS[g.i],
      a = ironYaw(b, g.i),
      e = ironEl(b, g.i),
      w = m.sub((p) => swivel(o, a, e, p), g.hit > 0);
    if (g.i < 4) {
      w.box([-5.6, 5.6, -7, 7], -4.8, 4.8, C, { dark: 0.13, lit: 0.42, lw: 1.3, bias: UP + 3 }, { left: louvres(0.15, 0.85, 0.2, 0.8, 4), right: louvres(0.15, 0.85, 0.2, 0.8, 4), top: seams(0.25, 0.5, 0.75), front: cross });
      for (let k = 0; k < 6; k++) {
        const cx = ((k % 3) - 1) * 3.4,
          cy = (Math.floor(k / 3) - 0.5) * 4,
          full = !((g.empty ?? 0) & (1 << k)),
          ring = Array.from({ length: 8 }, (_, n): V3 => [cx + Math.cos(n * 0.785 + 0.39) * 1.45, cy + Math.sin(n * 0.785 + 0.39) * 1.45, -7.1]);
        w.face(ring, [cx, cy, 0], C, { dark: 0.02, lit: 0.03, bias: UP + 4 });
        if (full) w.tube([cx, cy, -8.5], [cx, cy, -7.1], 0.1, 1, 6, R, { lit: 0.5, bias: UP + 5 });
        if (g.mk === k && (g.mf ?? 0) > 0) w.glow([cx, cy, -8.5], 4, '#ff9a4a', 0.6, UP + 6);
      }
    } else {
      w.block([-4, 4, -4, 5], -3.4, [-2.8, 2.8, -2.6, 4], 3.2, C, { dark: 0.15, lit: 0.45, bias: UP + 3 }, { left: seams(0.5), right: seams(0.5), top: cross });
      for (const [k, y] of [[0, -1], [1, 1]]) {
        const kick = g.mk === k ? ((g.mf ?? 0) / 0.12) * 1.2 : 0;
        w.tube([0, y, -14 + kick], [0, y, -3], 0.55, 0.7, 6, STEEL, { lit: 0.5, bias: UP + 4 });
        w.tube([0, y, -15 + kick], [0, y, -13 + kick], 1, 1, 6, C, { lit: 0.5, bias: UP + 4 });
        if (g.mk === k && (g.mf ?? 0) > 0) w.glow([0, y, -16], 2.8, '#ffc46a', 0.7, UP + 6);
      }
    }
  }
  /* the big missile on its arm */
  const r = ironRaise(b),
    on = (u: number, x: number, h: number): V3 => [x, MSL_AT[1] + Math.sin(r) * u + Math.cos(r) * h, MSL_AT[2] + Math.cos(r) * u - Math.sin(r) * h],
    arm = m.sub((p) => on(p[2], p[0], p[1]));
  arm.box([-2.6, 2.6, 0, 25], -5, -3.4, C, { dark: 0.1, lit: 0.3, bias: UP + 1 }, { left: seams(0.25, 0.5, 0.75), right: seams(0.25, 0.5, 0.75) });
  m.tube([0, -8, 32], on(15, 0, -5), 1.1, 0.8, 6, STEEL, { bias: UP });
  if (!b.gone1) {
    const white = shade('#ffffff', 0.85);
    arm.tube([0, 0, 0], [0, 0, 23], 3, 3, 10, white, { dark: 0.12, lit: 0.4, edge: C, bias: UP + 3 });
    arm.tube([0, 0, 23], [0, 0, MSL_LEN], 3, 0.2, 10, R, { dark: 0.2, lit: 0.45, bias: UP + 3 });
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1]]) arm.face([[x * 3, y * 3, 0], [x * 3, y * 3, 7], [x * 7, y * 7, 0]], [0, 0, 3], C, { two: true, bias: UP + 3 });
  }
  /* Prime and Omega push a spiked blade in front */
  if (b.loop) {
    slab([[-19, -32], [-10, -34], [-10, -33], [-19, -31]], -30, 30, C, { dark: 0.14, lit: 0.38, bias: 2 });
    for (let x = -26; x <= 26; x += 8.6) m.tube([x, -15, -33], [x, -15, -38 - b.loop * 2], 1.8, 0.1, 5, R, { lit: 0.5, bias: 3 });
  }
  m.paint();
}
