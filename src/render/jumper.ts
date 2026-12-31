/* A jumper: a robot that waits on a rooftop, then lights the jets on its back and flings itself at you. It's all machine (no figure of a person): a barrel of a body
   with a reactor caged in its chest, a wedge of a head with one long eye, blades for wings, and spring legs. The reactor races as it comes. */
import { ECOL } from '../config';
import { X, Y } from '../level/track';
import { S } from '../settings';
import type { Enemy, V3 } from '../types';
import { hidden } from './hide';
import { dets, louvres, piping, seams, Solid } from './solid';

const RED = '#ff3b4d',
  CORE = '#ff5a3d',
  JET = '#ffb347',
  STEEL = '#8f93a8';

export function drawJumper(e: Enemy) {
  const wx = X(e.z) + e.ox,
    wy = Y(e.z) + e.oy,
    k = e.km,
    fly = k?.ph === 'fly',
    t = S.calm ? 0 : e.t,
    sw = k?.ph === 'run' ? Math.sin(t * 14) : 0,
    tilt = fly ? 1.1 : 0.1,
    bone = S.pal === 'bone',
    c = bone ? '#ffffff' : ECOL.kami,
    d2 = bone ? '#c8c8c8' : STEEL,
    s = 1.15;
  if (hidden(wx, wy + 1, e.z)) {
    e.sx = null;
    return;
  }
  /* (leaning into it: head toward you as it flies) */
  const m = new Solid((p) => [wx + p[0] * s, wy + (p[1] * Math.cos(tilt) + p[2] * Math.sin(tilt)) * s, e.z + (p[2] * Math.cos(tilt) - p[1] * Math.sin(tilt)) * s], e.hit > 0),
    u = fly ? Math.min(1, k!.t / 1.9) : 0,
    /* (its wings snap open as it leaves the roof) */
    op = fly ? Math.min(1, k!.t / 0.25) : 0.12,
    beat = S.calm ? 0.6 : 0.5 + 0.35 * Math.sin(e.t * (6 + u * 10));
  /* its body: hips, waist, a barrel of a chest and a collar */
  m.block([-0.42, 0.42, -0.28, 0.3], -0.12, [-0.5, 0.5, -0.32, 0.34], 0.2, d2, { dark: 0.14, lit: 0.4 }, { back: seams(0.33, 0.66), front: seams(0.33, 0.66) });
  m.tube([0, 0.15, 0], [0, 0.55, 0], 0.32, 0.38, 8, d2, { dark: 0.1, lit: 0.36 });
  m.block([-0.6, 0.6, -0.42, 0.42], 0.5, [-0.92, 0.92, -0.52, 0.5], 1.15, c, { dark: 0.14, lit: 0.42 }, { back: louvres(0.12, 0.88, 0.15, 0.85, 3), left: piping(0.5), right: piping(0.5) });
  m.block([-0.92, 0.92, -0.52, 0.5], 1.15, [-0.62, 0.62, -0.36, 0.4], 1.55, c, { dark: 0.16, lit: 0.46 }, { front: seams(0.25, 0.75), back: seams(0.25, 0.75) });
  /* the reactor in its chest, behind bars */
  m.tube([0, 0.98, -0.4], [0, 0.98, -0.66], 0.36, 0.3, 10, d2, { dark: 0.16, lit: 0.5, bias: 0.3 });
  m.tube([0, 0.98, -0.6], [0, 0.98, -0.72], 0.22, 0.14, 8, CORE, { dark: 0.6, lit: 0.4, bias: 0.5 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 6.283 + 0.52;
    m.tube([Math.cos(a) * 0.36, 0.98 + Math.sin(a) * 0.36, -0.62], [0, 0.98, -0.84], 0.05, 0.04, 5, c, { lit: 0.5, bias: 0.7 });
  }
  m.glow([0, 0.98, -0.8], 1 + u * 1.9, CORE, beat, 1);
  /* its head: a wedge, with one long eye and a fin */
  m.tube([0, 1.5, 0.05], [0, 1.72, 0], 0.2, 0.18, 7, d2, { lit: 0.4 });
  m.block([-0.34, 0.34, -0.52, 0.36], 1.7, [-0.22, 0.22, -0.2, 0.34], 2.16, c, { dark: 0.16, lit: 0.5 }, { left: louvres(0.4, 0.9, 0.2, 0.7, 2), right: louvres(0.1, 0.6, 0.2, 0.7, 2) });
  m.face([[-0.3, 1.8, -0.53], [0.3, 1.8, -0.53], [0.26, 1.96, -0.42], [-0.26, 1.96, -0.42]], [0, 1.9, 0], RED, { dark: 0.7, lit: 0.2, bias: 0.4 });
  m.glow([0, 1.88, -0.56], 0.55, RED, 0.7, 0.6);
  m.face([[0, 2.1, -0.2], [0, 2.62, 0.42], [0, 2.1, 0.36]], [1, 2.1, 0], c, { two: true, lit: 0.5 });
  for (const d of [-1, 1]) {
    /* a wing off each shoulder blade: folded on the roof, spread in the air */
    const W = (r: number, h: number, z: number): V3 => [d * (0.45 + r * (0.3 + op * 0.7)), 1.2 + h + r * (0.5 - op * 0.42), 0.5 + z + r * 0.12];
    m.face([W(0, 0.25, 0), W(1.5, 0.35, 0), W(2.35, -0.35, 0.1), W(1.2, -0.35, 0), W(0, -0.4, 0)], [0, 1, -3], c, { two: true, dark: 0.16, lit: 0.4, lw: 1.2 });
    m.lines([[W(0, 0.1, 0.03), W(1.9, 0, 0.05)], [W(0.75, 0.28, 0.03), W(0.7, -0.36, 0.03)], [W(1.4, 0.3, 0.03), W(1.4, -0.35, 0.03)]], c, 0.8, 0.6, 0.1);
    m.glow(W(2.3, -0.3, 0.1), 0.35, RED, 0.7);
    /* the jets on its back */
    m.tube([d * 0.32, 1.45, 0.62], [d * 0.36, 0.55, 0.72], 0.24, 0.28, 8, d2, { dark: 0.14, lit: 0.44, det: seams(0.5) });
    m.tube([d * 0.36, 0.55, 0.72], [d * 0.38, 0.3, 0.76], 0.2, 0.32, 8, JET, { dark: 0.24, lit: 0.4 });
    if (fly) {
      const f = S.calm ? 1 : 0.85 + 0.25 * Math.sin(t * 31 + d);
      m.tube([d * 0.38, 0.28, 0.76], [d * 0.4, 0.28 - 1.5 * f, 0.86], 0.24, 0.02, 7, JET, { dark: 0.75, lit: 0.2, a: 0.75 });
      m.glow([d * 0.38, 0, 0.8], 1.2, JET, 0.7);
    }
    /* arms: shoulder, forearm and a three-hooked hand, reaching for you as it flies */
    const sh: V3 = [d * 1, 1.25, 0],
      el: V3 = fly ? [d * 1.45, 1.75, -0.35] : [d * 1.25, 0.6, sw * d * 0.4 + 0.1],
      ha: V3 = fly ? [d * 1.05, 2.55, -0.55] : [d * 1.12, 0, sw * d * 0.8 - 0.25];
    m.tube([d * 0.78, 1.25, 0], [d * 1.18, 1.25, 0], 0.34, 0.28, 8, c, { dark: 0.16, lit: 0.5 });
    m.tube(sh, el, 0.15, 0.13, 6, d2, { lit: 0.46 });
    m.tube(el, ha, 0.2, 0.13, 7, c, { dark: 0.14, lit: 0.48, det: dets(seams(0.5)) });
    const D: V3 = [ha[0] - el[0], ha[1] - el[1], ha[2] - el[2]],
      n = Math.hypot(...D);
    for (const q of [-1, 0, 1]) m.tube(ha, [ha[0] + (D[0] / n) * 0.42 + q * 0.17, ha[1] + (D[1] / n) * 0.42, ha[2] + (D[2] / n) * 0.42 - 0.1], 0.07, 0.01, 4, RED, { lit: 0.6 });
    /* spring legs, bent back at the hock, on two-toed feet; trailing when it flies */
    const hip: V3 = [d * 0.4, 0, 0],
      kn: V3 = fly ? [d * 0.55, -0.75, -0.2] : [d * 0.5, -0.7, -0.35 + sw * d * 0.4],
      hk: V3 = fly ? [d * 0.55, -1.35, 0.35] : [d * 0.5, -1.2, 0.3 + sw * d * 0.4],
      ft: V3 = fly ? [d * 0.55, -1.95, 0.25] : [d * 0.5, -1.7, sw * d * 0.55];
    m.tube(hip, kn, 0.24, 0.17, 7, c, { dark: 0.14, lit: 0.46, det: seams(0.5) });
    m.tube(kn, hk, 0.13, 0.12, 6, d2, { lit: 0.46 });
    m.tube(hk, ft, 0.16, 0.1, 6, c, { dark: 0.14, lit: 0.46 });
    m.lines([[[hip[0], hip[1] - 0.1, 0.2], [hk[0], hk[1] + 0.1, hk[2] + 0.12]]], JET, 1.2, 0.7);
    for (const q of [-1, 1]) m.tube(ft, [ft[0] + q * 0.14, ft[1] - (fly ? 0.3 : 0.04), ft[2] - (fly ? 0.05 : 0.42)], 0.09, 0.02, 4, d2, { lit: 0.5 });
  }
  m.paint();
}
