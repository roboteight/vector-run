/* The Bastion: Chris's walking fortress, as one solid model in the game's own style, so near parts hide far ones. */
import { bastionEl, bastionPos, bastionYaw, bLegAt, bSide, bTube, isKnee, isMini, HIP_GUN, hipGun, lower, CHAMBER, drumTube } from '../game/bastionShape';
import { bWorld, look } from '../game/bossShape';
import { swivel } from '../game/gunshipShape';
import { S as PS } from '../settings';
import type { Boss, V3 } from '../types';
import { shadow } from './bossMil';
import { dets, louvres, piping, seams, Solid } from './solid';

const EDGE = '#ff9a4a',
  GUNS = '#ffd23d',
  STEEL = '#b79bd0',
  UP = 13;
const cross = (q: (u: number, v: number) => V3): V3[][] => [[q(0.1, 0.1), q(0.9, 0.9)], [q(0.9, 0.1), q(0.1, 0.9)]];
/** a wire from A to B, hanging dip below the line between them */
const sag = (A: V3, B: V3, dip: number): V3[] => [0, 0.2, 0.4, 0.6, 0.8, 1].map((u): V3 => [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u - Math.sin(u * 3.1416) * dip, A[2] + (B[2] - A[2]) * u]);

export function drawBastion(b: Boss, fade: number) {
  const C = look.col,
    R = look.core,
    m = new Solid((p) => bWorld(p[0], p[1], p[2], 0), false, fade),
    lr = (s: number, x0: number, x1: number, z0: number, z1: number): [number, number, number, number] => [Math.min(s * x0, s * x1), Math.max(s * x0, s * x1), z0, z1],
    /* (its reactor gone, its doors hang open on a burnt-out chamber) */
    out = !!b.core.gone,
    o = out ? 0.8 : b.open,
    calm = PS.calm;
  shadow(-20, 20, -18, 18, -(b.hgt ?? 44) + 0.4, fade);

  /* ---- its body: a slab-sided box, bevelled at the shoulders, in two depths so each hides what's behind it ---- */
  for (const [z0, z1] of [[-9, 0], [0, 9]] as const)
    m.box([-11.4, 11.4, z0, z1], -5.9, 7, C, { dark: 0.09, lit: 0.32, lw: 1.3 }, { front: z1 > 1 ? dets(louvres(0.16, 0.84, 0.18, 0.86, 6)) : undefined, left: seams(0.5), right: seams(0.5) });
  m.block([-11.4, 11.4, -9, 9], 7, [-9.6, 9.6, -6.6, 7.6], 10.2, C, { dark: 0.12, lit: 0.38, lw: 1.3, bias: 1 }, { top: dets(seams(0.33, 0.66), cross), back: seams(0.25, 0.5, 0.75) });
  m.box([-9.6, 9.6, -7, 7.4], -7.2, -5.9, STEEL, { dark: 0.06, lit: 0.2 });
  /* armour cowls down its sides */
  for (const s of [-1, 1]) m.block(lr(s, 11.5, 13.6, -7.4, 6.9), -4.6, lr(s, 11.5, 13, -6.4, 5.9), 8.6, EDGE, { dark: 0.1, lit: 0.36, lw: 1.2, bias: 2 }, { left: dets(seams(0.33, 0.66), piping(0.5)), right: dets(seams(0.33, 0.66), piping(0.5)) });
  /* the reactor's chamber, and the doors over it, with its visor and a grille across them */
  m.face([[-8.4, -4, -9.1], [8.4, -4, -9.1], [8.4, 8, -9.1], [-8.4, 8, -9.1]], [0, 2, 0], C, { dark: 0.02, lit: 0.03, bias: 3 });
  if (out) m.glow([0, 2.1, -9.4], 7, EDGE, calm ? 0.25 : 0.22 + 0.08 * Math.sin(b.t * 5), 4);
  else if (o > 0.05) m.glow([0, 2.1, -10], 13, R, 0.4 * o, 4);
  if (out) m.lines([sag([-6, 7, -9.3], [-2, 1, -11], 2), sag([5, 7.4, -9.3], [3.4, -1, -12], 1.4)], GUNS, 1.2, 0.85, 6);
  for (const s of [-1, 1]) {
    const a = o * 1.95,
      ca = Math.cos(a),
      sa = Math.sin(a),
      d = m.sub((p) => [s * (9.5 - (9.5 - p[0]) * ca + (p[2] - 9) * sa), p[1], -(9 + (p[2] - 9) * ca + (9.5 - p[0]) * sa)]),
      /* (drawn as if on the right, opening on its outer edge; z is out from its chest) */
      rect = (x0: number, x1: number, y0: number, y1: number, z: number): V3[] => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]],
      mid: V3 = [4.7, 2, 10];
    d.face(rect(0, 9.5, -4.4, 8.6, 11.2), mid, C, { dark: 0.12, lit: 0.42, lw: 1.4, bias: 6, det: dets(louvres(0.12, 0.72, 0.1, 0.42, 4), seams(0.86)) });
    d.face(rect(0, 9.5, -4.4, 8.6, 9.1), mid, C, { dark: 0.05, lit: 0.2, bias: 5, det: cross });
    d.face([[0, 8.6, 9.1], [9.5, 8.6, 9.1], [9.5, 8.6, 11.2], [0, 8.6, 11.2]], mid, EDGE, { lit: 0.4, bias: 6 });
    d.face([[9.5, -4.4, 9.1], [9.5, 8.6, 9.1], [9.5, 8.6, 11.2], [9.5, -4.4, 11.2]], mid, EDGE, { lit: 0.35, bias: 6 });
    if (o > 0.05) d.face([[0, -4.4, 9.1], [0, 8.6, 9.1], [0, 8.6, 11.2], [0, -4.4, 11.2]], mid, EDGE, { lit: 0.35, bias: 6 });
    d.face(rect(0.3, 6.8, 4.4, 6.5, 11.35), mid, R, { dark: 0.75, lit: 0.25, bias: 8 });
    d.glow([3.4, 5.4, 11.6], 5, R, 0.35, 9);
  }
  /* bolts at the corners of its chest, and hot exhausts behind */
  for (const s of [-1, 1]) {
    m.tube([s * 7, 3, 9], [s * 7, 5.4, 13.4], 2.2, 2.6, 7, STEEL, { dark: 0.07, lit: 0.3, bias: 3 });
    m.glow([s * 7, 5.8, 14], 3.4, C, 0.4, 5);
    /* the arm that carries each shoulder launcher, with its feed pipe and wires looping over */
    m.box(lr(s, 9.6, 14.5, -3.4, 3.4), 6.6, 11, STEEL, { dark: 0.09, lit: 0.3, bias: 4 }, { top: seams(0.5) });
    if (!b.segs[s > 0 ? 1 : 2]?.gone) {
      m.lines([[[s * 9.4, 9, 5.6], [s * 11.6, 14, 4.8], [s * 14.8, 16.4, 3], [s * 17.6, 15.6, 1.4]]], EDGE, 2.6, 0.9, 9);
      for (const q of [0, 1.3]) m.lines([sag([s * (8.6 - q), 10.2, -3 + q], [s * 16.6, 15.4, -5 + q * 2], q ? 1 : 2.2)], q ? C : GUNS, 1.1, 0.85, 9);
    }
    /* a bracket for each grenade launcher, and a cable down to it */
    m.box(lr(s, 11, 14, -6.2, 0.7), -3.2, 0.2, STEEL, { dark: 0.08, lit: 0.28, bias: 3 });
    if (!b.segs[s > 0 ? 3 : 4]?.gone) m.lines([sag([s * 13.4, 6, 3], [s * 15.4, 0.8, 1.6], 2.4)], GUNS, 1.1, 0.8, 8);
    /* Prime and Omega: horns of armour over the shoulders */
    if (b.loop) m.tube([s * 9, 9.6, -6], [s * (12 + b.loop), 19 + b.loop * 3, -14 - b.loop * 2], 2, 0.1, 5, R, { lit: 0.5, bias: 8 });
  }
  /* aerials: a tall whip with a beacon, and a short mast with a dish */
  m.tube([-9, 9.8, 6.9], [-9, 12.4, 6.9], 1.4, 1, 6, STEEL, { lit: 0.35, bias: 4 });
  m.lines([[[-9, 12.4, 6.9], [-9.4, 24, 7.6], [-10, 34.5, 8.6]]], C, 1.5, 0.95, 4);
  m.glow([-10, 34.7, 8.6], 2.2, R, calm ? 0.6 : 0.35 + 0.35 * Math.sin(b.t * 3), 5);
  m.lines([[[9, 10, 6.6], [9.8, 23, 8.6]]], EDGE, 1.4, 0.95, 4);
  m.lines([Array.from({ length: 11 }, (_, k): V3 => [9.4 + Math.cos(k * 0.6283) * 1.9, 15.6 + Math.sin(k * 0.6283) * 1.8, 7.4 - Math.sin(k * 0.6283) * 0.7])], C, 1.3, 0.9, 5);

  /* ---- its hips, which turn under it on a ring ---- */
  const h = m.sub((p) => lower(b, p)),
    ring = (y: number, r: number): V3[] => Array.from({ length: 13 }, (_, k): V3 => [Math.cos(k * 0.5236) * r, y, 0.6 + Math.sin(k * 0.5236) * r]);
  h.tube([0, -11, 0.6], [0, -7, 0.6], 8, 7.3, 10, STEEL, { dark: 0.07, lit: 0.26 });
  h.lines([ring(-8.2, 7.9), ring(-9.8, 8.2)], EDGE, 1.2, 0.8, 5);
  h.block([-7.6, 7.6, -5, 7.4], -18.4, [-8.6, 8.6, -5.9, 8.1], -10.6, C, { dark: 0.1, lit: 0.34, lw: 1.3 }, { back: dets(seams(0.33, 0.66)), front: louvres(0.2, 0.8, 0.25, 0.8, 4), left: cross, right: cross });
  /* a short, broad skid plate under them, vented front and back */
  h.block([-6, 6, -4.4, 6], -21.4, [-7.6, 7.6, -5.6, 7.6], -18.4, EDGE, { dark: 0.1, lit: 0.34, bias: 1 }, { back: louvres(0.12, 0.88, 0.25, 0.8, 3), front: louvres(0.12, 0.88, 0.25, 0.8, 3), left: seams(0.5), right: seams(0.5) });
  /* a bracket out to each of the guns on its hips */
  if (!b.segs[7]?.gone) for (const s of [-1, 1]) h.box(lr(s, 6.6, 9.8, -7.8, -3.4), -16.4, -12.6, STEEL, { dark: 0.09, lit: 0.32, bias: 3 }, { front: seams(0.5) });
  /* hoses from its body down to the hips, hanging slack so they can turn */
  for (const s of [-1, 1]) for (const [z, q] of [[-4, 0], [5, 1]] as const) m.lines([sag([s * 7.6, -6.6, z], lower(b, [s * 6.6, -13, z]), 2.6)], q ? GUNS : EDGE, 1.7, 0.85, 7);

  /* ---- its legs ---- */
  for (const i of [0, 1]) {
    const s = bSide(i),
      l = bLegAt(b, i),
      off = (p: V3, d: V3): V3 => {
        const w = lower(b, d);
        return [p[0] + w[0], p[1] + w[1], p[2] + w[2]];
      },
      mix = (a: V3, c: V3, u: number): V3 => [a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u, a[2] + (c[2] - a[2]) * u];
    m.tube(off(l.hip, [-s * 4.4, 0, 0]), off(l.hip, [s * 3.6, 0, 0]), 4.9, 4.4, 9, STEEL, { dark: 0.1, lit: 0.34, bias: 2 });
    /* thigh: an armoured sleeve over a bone */
    m.tube(l.hip, l.knee, 3.2, 3, 7, STEEL, { dark: 0.06, lit: 0.22 });
    m.tube(mix(l.hip, l.knee, 0.14), mix(l.hip, l.knee, 0.84), 5.3, 4.3, 9, C, { dark: 0.11, lit: 0.36, lw: 1.2, bias: 1 });
    /* knee, shin, and the ram in front of it */
    /* (the knee is the target: a thick armoured drum with a glowing pin, which darkens as it weakens and sparks once it's broken) */
    const kn = b.segs[8 + i],
      dead = !!kn?.gone && b.lame === (i ? -1 : 1),
      pin = dead ? 0 : 0.95;
    m.sub((p) => p, (kn?.hit ?? 0) > 0).tube(off(l.knee, [-4.6, 0, 0]), off(l.knee, [4.6, 0, 0]), 5, 5, 10, dead ? STEEL : R, { dark: 0.14, lit: dead ? 0.2 : 0.46, lw: dead ? 1 : 1.6, bias: 4 });
    for (const e of [-4.7, 4.7]) m.lines([Array.from({ length: 9 }, (_, k): V3 => off(l.knee, [e, Math.cos(k * 0.785) * 2.6, Math.sin(k * 0.785) * 2.6]))], dead ? STEEL : GUNS, 1.8, dead ? 0.5 : 0.95, 8);
    if (pin) m.glow(l.knee, 5, R, 0.35, 9);
    else m.glow(l.knee, 7, '#ff9a4a', calm ? 0.35 : 0.25 + 0.25 * Math.max(0, Math.sin(b.t * 17) * Math.sin(b.t * 5.3)), 9);
    m.tube(l.knee, l.ankle, 2.2, 2, 7, STEEL, { dark: 0.06, lit: 0.22 });
    m.tube(mix(l.knee, l.ankle, 0.18), mix(l.knee, l.ankle, 0.86), 3.7, 2.7, 8, C, { dark: 0.11, lit: 0.36, lw: 1.2, bias: 1 });
    m.tube(off(mix(l.hip, l.knee, 0.72), [0, -4.6, -2]), off(mix(l.knee, l.ankle, 0.6), [0, 3.6, -1]), 1, 0.7, 5, GUNS, { lit: 0.45, bias: 3 });
    m.lines([[...sag(off(l.hip, [s * 4, 1, 3]), off(l.knee, [s * 4.2, 1, 3]), 3), ...sag(off(l.knee, [s * 4.2, 1, 3]), off(l.ankle, [s * 3, 1, 1]), 2.4)]], GUNS, 1.2, 0.8, 7);
    /* ankle and a clawed foot */
    m.tube(off(l.ankle, [-2.9, 0, 0]), off(l.ankle, [2.9, 0, 0]), 2.9, 2.9, 8, EDGE, { dark: 0.12, lit: 0.4, bias: 3 });
    m.tube(l.ankle, off(l.foot, [0, 1.6, 0]), 2.1, 2.6, 7, C, { dark: 0.1, lit: 0.3, bias: 1 });
    /* (its toes drop as it lifts off, and come up to land on its heel) */
    const st = b.legs?.[i].t ?? 1,
      tip = st < 1 ? Math.sin(st * 6.283) * 0.4 : 0,
      ct = Math.cos(tip),
      sn = Math.sin(tip),
      ft = m.sub((p) => off(l.foot, [p[0], p[1] * ct + p[2] * sn, p[2] * ct - p[1] * sn]));
    ft.block([-3.9, 3.9, -4.6, 4.2], 0.1, [-3, 3, -3.4, 3], 2.6, C, { dark: 0.12, lit: 0.38, bias: 2 }, { top: seams(0.5) });
    for (const x of [-2.6, 0, 2.6]) ft.tube([x, 1.2, -4], [x * 1.8, 0.4, -12.4 + Math.abs(x) * 0.5], 1.6, 0.1, 4, GUNS, { lit: 0.5, bias: 3 });
    ft.tube([0, 1.2, 3.8], [0, 0.4, 11], 1.7, 0.1, 4, EDGE, { lit: 0.45, bias: 3 });
  }

  /* ---- its weapons ---- */
  m.tube([0, 9.8, 6.9], [0, 14.6, 6.9], 7, 5.6, 8, STEEL, { dark: 0.09, lit: 0.3, bias: 4 });
  for (const g of b.segs) {
    if (g.gone || isKnee(g.i)) continue;
    const i = g.i,
      hot = g.hit > 0,
      mount = (at: V3, k = 1) => m.sub((p) => swivel(at, bastionYaw(b, i), bastionEl(b, i), [p[0] * k, p[1] * k, p[2] * k]), hot),
      w = mount(bastionPos(i, b)),
      firing = (g.lock ?? 0) > b.t,
      loaded = (k: number) => !((g.empty ?? 0) & (1 << k)),
      lit = (g.mf ?? 0) > 0,
      hole = (x: number, y: number, z: number, r: number, n = 6) => w.face(Array.from({ length: n }, (_, k): V3 => [x + Math.cos((k * 6.283) / n) * r, y + Math.sin((k * 6.283) / n) * r, z]), [x, y, z + 5], C, { dark: 0.02, lit: 0.03, bias: UP + 1 });
    if (!i) {
      /* the turret on its back: two rows of four */
      w.box([-10, 10, -7, 6.6], -4.8, 4.8, C, { dark: 0.13, lit: 0.42, lw: 1.4, bias: UP }, { left: louvres(0.15, 0.85, 0.2, 0.8, 4), right: louvres(0.15, 0.85, 0.2, 0.8, 4), top: dets(seams(0.25, 0.5, 0.75), piping(0.5)), front: dets(louvres(0.08, 0.42, 0.2, 0.8, 4), louvres(0.58, 0.92, 0.2, 0.8, 4)) });
      for (let k = 0; k < 8; k++) {
        const [x, y] = bTube(0, k);
        hole(x, y, -7.1, 1.6);
        if (loaded(k)) w.tube([x, y, -10], [x, y, -7.1], 0.1, 1.15, 5, GUNS, { lit: 0.5, bias: UP + 2 });
        if (lit && g.mk === k) w.glow([x, y, -9.5], 4, '#ff9a4a', 0.6, UP + 4);
      }
    } else if (i < 3) {
      /* a shoulder launcher: a great revolver. Its cylinder turns inside a fixed collar, and a cover over the front leaves one
         bay open, at the top; bracing, the cover draws back from all six */
      const s = bSide(i),
        spn = g.spn ?? 0,
        door = g.door ?? 0,
        round = (x: number, y: number, z: number, r: number, n = 9): V3[] => Array.from({ length: n + 1 }, (_, k): V3 => [x + Math.cos((k * 6.283) / n) * r, y + Math.sin((k * 6.283) / n) * r, z]);
      w.tube([0, 0, 13], [0, 0, 3], 6.4, 6.8, 12, C, { dark: 0.12, lit: 0.4, lw: 1.2, bias: UP - 5 });
      w.tube([0, 0, 3], [0, 0, -10.4], 6.5, 6.5, 12, STEEL, { dark: 0.1, lit: 0.3, bias: UP - 5 });
      /* the cylinder's flutes: these are what you see turning */
      for (let k = 0; k < 6; k++) {
        const a = Math.PI / 2 + spn - (k + 0.5) * CHAMBER,
          at = (d: number, r: number, z: number): V3 => [Math.cos(a + d) * r, Math.sin(a + d) * r, z];
        w.lines([[at(-0.2, 6.75, 2.4), at(-0.2, 6.75, -8.6), at(0, 6.5, -10), at(0.2, 6.75, -8.6), at(0.2, 6.75, 2.4)]], C, 1.7, 0.95, UP - 3);
      }
      w.tube([0, 0, -10.4], [0, 0, -12.6], 7.5, 7.5, 12, EDGE, { dark: 0.14, lit: 0.42, bias: UP - 3 });
      hole(0, 0, -12.7, 6.9, 12);
      w.tube([0, 0, 13], [0, 0, 18.4], 5.4, 4.3, 9, STEEL, { dark: 0.07, lit: 0.3, bias: UP - 4 });
      w.glow([0, 0, 19], 6, C, 0.42, UP);
      for (let k = 0; k < 4; k++) w.lines([[[s * 6.6, -1.6 + k, 5], [s * 6.6, -1.6 + k, 11.5]]], EDGE, 1.1, 0.75, UP - 2);
      /* its chambers, dim behind the cover, and the missile showing in whichever is open */
      for (let k = 0; k < 6; k++) {
        const [x, y] = drumTube(b, i, k),
          open = Math.max(door, y > 4 ? 1 : 0);
        w.lines([round(x, y, -12.8, 1.75)], open > 0.5 ? GUNS : EDGE, open > 0.5 ? 1.8 : 1, open > 0.5 ? 0.95 : 0.4, UP + 2);
        if (loaded(k) && open > 0.5) {
          w.tube([x, y, -15.6], [x, y, -12.8], 0.1, 1.2, 5, GUNS, { lit: 0.5, bias: UP + 3 });
          w.glow([x, y, -15.4], 1.5, '#ff3d2e', 0.7, UP + 4);
        }
        if (lit && (door > 0.5 ? g.mk === k : y > 3)) w.glow([x, y, -15.5], 4.6, '#ff9a4a', 0.6, UP + 5);
      }
      /* the open bay's lip, and the hub it all turns on */
      if (door < 0.5) w.lines([round(0, 4.3, -13, 2.35)], R, 2.2, 0.95, UP + 3);
      w.lines([round(0, 0, -13, 1.3, 6), [[Math.cos(spn) * 1.3, Math.sin(spn) * 1.3, -13], [-Math.cos(spn) * 1.3, -Math.sin(spn) * 1.3, -13]]], EDGE, 1.6, 0.9, UP + 3);
    } else if (!isMini(i)) {
      /* a heat-seeking grenade launcher: four fat tubes in an armoured box */
      w.box([-3.3, 3.3, -5.2, 5.4], -2.8, 2.8, C, { dark: 0.13, lit: 0.42, lw: 1.3, bias: UP - 4 }, { left: louvres(0.2, 0.8, 0.2, 0.8, 3), right: louvres(0.2, 0.8, 0.2, 0.8, 3), top: seams(0.5), front: cross });
      for (let k = 0; k < 4; k++) {
        const [x, y] = bTube(i, k);
        w.tube([x, y, -5.2], [x, y, -8], 1.25, 1.25, 7, GUNS, { dark: 0.08, lit: 0.36, bias: UP - 2 });
        hole(x, y, -8.1, 0.95);
        /* (a seeker's red eye in each loaded tube) */
        if (loaded(k)) w.glow([x, y, -8.3], 1.5, '#ff3d2e', 0.75, UP + 3);
        if (lit && g.mk === k) w.glow([x, y, -9], 3.6, '#ff9a4a', 0.6, UP + 4);
      }
    } else for (const q of i === 7 ? [-1, 1] : [0]) {
      const w = q ? mount(hipGun(b, q), HIP_GUN) : mount(bastionPos(i, b));
      /* a Gatling gun: six thick barrels turning in their clamps, on a round breech with a motor behind */
      const a0 = b.t * (firing && !calm ? 21 : 1.2);
      w.tube([0, 0, 5.4], [0, 0, 2.4], 2, 2.9, 9, STEEL, { dark: 0.1, lit: 0.36, bias: UP - 4 });
      w.tube([0, 0, 2.4], [0, 0, -4.6], 3.1, 3.1, 10, C, { dark: 0.13, lit: 0.42, lw: 1.2, bias: UP - 4 });
      w.tube([0, 0, -4.6], [0, 0, -5.8], 3.4, 2.9, 10, EDGE, { dark: 0.14, lit: 0.42, bias: UP - 3 });
      for (let k = 0; k < 6; k++) {
        const a = a0 + k * 1.047,
          x = Math.cos(a) * 1.75,
          y = Math.sin(a) * 1.75;
        w.tube([x, y, -17.4], [x, y, -5.8], 0.62, 0.62, 5, GUNS, { dark: 0.1, lit: 0.5, bias: UP - 2 });
      }
      for (const z of [-10, -15.4]) w.tube([0, 0, z - 1], [0, 0, z], 2.7, 2.7, 10, EDGE, { dark: 0.14, lit: 0.42, bias: UP - 1 });
      /* its belt of shells, and spent ones dropping away as it fires */
      w.lines([sag([0, 2.9, 0], [q ? -q * 4 : -bSide(i) * 5.6, q ? 3 : 5, 5], 1.6)], EDGE, 2.4, 0.85, UP - 1);
      if (firing && b.rip?.some((q) => q.i === i && q.at < b.t + 0.2) && !calm)
        for (let k = 0; k < 4; k++) {
          const u = (b.t * 3 + k * 0.25) % 1,
            c: V3 = [(q || bSide(i)) * (3 + u * 5), -u * u * 14, -1 + k * 0.6];
          w.lines([[c, [c[0] + 0.7, c[1] + 0.5, c[2]]]], GUNS, 1.8, 0.9 * (1 - u), UP);
        }
      if (lit && (!q || (g.mk ?? 0) % 2 === (q > 0 ? 1 : 0))) {
        const r = calm ? 3 : 2.4 + ((b.t * 61) % 1) * 2.2;
        for (let k = 0; k < 4; k++) w.lines([[[0, 0, -18], [Math.cos(k * 1.571 + b.t * 40) * r, Math.sin(k * 1.571 + b.t * 40) * r, -20.5]]], '#ffc46a', 2, 0.9, UP + 3);
        w.glow([0, 0, -18.6], 4, '#ff9a4a', 0.55, UP + 4);
      }
    }
  }
  m.heart();
  m.paint();
}
