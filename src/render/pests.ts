/* Four small enemies, built solid like the planes: the horned crystal, the spike mine, the spiked hulk and the Warden.
   Kept free of game logic, so the model viewer can draw them too. */
import { ECOL } from '../config';
import { S } from '../settings';
import type { V3 } from '../types';
import { skin } from './bossGunship';
import { cs } from './camera';
import { rec } from './record';
import { dets, louvres, seams, Solid } from './solid';

const STEEL = '#b4c6d8',
  AMBER = '#ffc05a',
  RED = '#ff3b30',
  TAU = 6.2832;

/** a model at a place in the world, its front toward -z: turned a about the vertical, tipped b, after rolling r */
const frame = (at: V3, a: number, b: number, r: number, hit: boolean) => {
  const [ca, sa, cb, sb, cr, sr] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(r), Math.sin(r)];
  return new Solid((p) => {
    const x = p[0] * cr - p[1] * sr,
      y = p[0] * sr + p[1] * cr,
      X = x * ca + p[2] * sa,
      Z = -x * sa + p[2] * ca;
    return [at[0] + X, at[1] + y * cb - Z * sb, at[2] + y * sb + Z * cb];
  }, hit, 1, undefined, 0.36);
};
const fineAt = (at: V3, d: number) => rec.full || Math.hypot(...cs(...at)) < d;
/** a ring of n points round the upright axis, and round the axis along the track */
const flat = (r: number, y: number, n: number, off = 0): V3[] => Array.from({ length: n }, (_, i) => [Math.cos(((i + off) / n) * TAU) * r, y, Math.sin(((i + off) / n) * TAU) * r]);
const round = (r: number, z: number, n: number, off = 0.5): V3[] => Array.from({ length: n }, (_, i) => [Math.cos(((i + off) / n) * TAU) * r, Math.sin(((i + off) / n) * TAU) * r, z]);
const along = (d: V3, k: number): V3 => [d[0] * k, d[1] * k, d[2] * k];
const unit = (d: V3): V3 => along(d, 1 / Math.hypot(...d));

/** the horned crystal: a little drone run by the cut gem clamped in its middle, a long curved horn above and another below */
export function drawCrystal(at: V3, t: number, ph: number, hit: boolean, col = ECOL.grub) {
  const w = S.calm ? 0 : t,
    m = frame(at, Math.sin(w * 0.9 + ph) * 0.55, Math.sin(w * 0.7 + ph) * 0.18, Math.sin(w * 0.6 + ph) * 0.35, hit).sub((p) => [p[0] * 0.8, p[1] * 0.8, p[2] * 0.8]),
    fine = fineAt(at, 80),
    beat = S.calm ? 0.6 : 0.6 + Math.sin(t * 5 + ph) * 0.2,
    G = { dark: 0.24, lit: 0.5, lw: 1.3 };
  /* the gem: a table, a crown, a girdle and a long pavilion, top and bottom */
  skin(m, [flat(0.36, -1.18, 6), flat(1.02, -0.3, 6), flat(1.02, 0.3, 6), flat(0.36, 1.18, 6)], col, G, (i) => (fine && i !== 1 ? (q) => [[q(0, 0), q(1, 0.5)], [q(0, 1), q(1, 0.5)]] : undefined));
  m.glow([0, 0, 0], 2.3, col, 0.5 * beat, 1.2);
  /* the clamp: a steel collar above and below, and four struts gripping the gem at its corners */
  for (const s of [-1, 1]) {
    m.tube([0, s * 1.02, 0], [0, s * 1.36, 0], 0.62, 0.46, 8, STEEL, { lit: 0.42, bias: 0.15, det: fine ? seams(0.5) : undefined });
    /* a horn, curving back, banded where it leaves the collar, bright at its tip */
    const H: [number, number, number][] = [[1.34, 0, 0.36], [1.85, 0.02, 0.29], [2.4, 0.2, 0.2], [2.85, 0.52, 0.1], [3.15, 0.92, 0.015]];
    for (let i = 0; i + 1 < H.length; i++) m.tube([0, s * H[i][0], H[i][1]], [0, s * H[i + 1][0], H[i + 1][1]], H[i][2], H[i + 1][2], 6, i === 3 ? '#eafff2' : col, { dark: 0.12, lit: 0.42, bias: 0.1, det: fine && i < 2 ? seams(0.4, 0.8) : undefined });
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.785,
      x = Math.cos(a),
      z = Math.sin(a);
    m.tube([x * 0.55, 1.12, z * 0.55], [x * 1.2, 0.34, z * 1.2], 0.1, 0.12, 5, STEEL, { lit: 0.46, bias: 0.3 });
    m.tube([x * 1.2, 0.34, z * 1.2], [x * 1.2, -0.34, z * 1.2], 0.15, 0.15, 6, STEEL, { lit: 0.5, bias: 0.35 });
    m.tube([x * 1.2, -0.34, z * 1.2], [x * 0.55, -1.12, z * 0.55], 0.12, 0.1, 5, STEEL, { lit: 0.46, bias: 0.3 });
  }
  /* one red eye in front of the gem, a gun slung under it, and a thruster each side */
  m.tube([0, 0.02, -1], [0, 0.02, -1.45], 0.44, 0.36, 8, STEEL, { lit: 0.44, bias: 0.5 });
  m.face(round(0.27, -1.47, 7).map(([x, y, z]): V3 => [x, y + 0.02, z]), [0, 0, 0], RED, { dark: 0.6, lit: 0.3, bias: 0.8 });
  m.glow([0, 0.02, -1.55], 0.7, RED, 0.6, 1);
  m.tube([0, -0.5, -0.9], [0, -0.5, -2.05], 0.13, 0.1, 6, STEEL, { lit: 0.5, bias: 0.6 });
  for (const s of [-1, 1]) {
    m.tube([s * 1.3, 0, -0.35], [s * 1.3, 0, 0.75], 0.3, 0.2, 7, col, { dark: 0.12, lit: 0.44, bias: 0.4, det: fine ? seams(0.35) : undefined });
    m.glow([s * 1.3, 0, 0.9], 0.6, '#9dffc6', 0.7, 0.4);
  }
  m.paint();
}

/** the spike mine: an old sea mine hanging in the air, its horns all round it, a lamp blinking and its broken chain trailing below */
export function drawMine(at: V3, t: number, ph: number, hit: boolean, col = ECOL.wisp) {
  const w = S.calm ? 0 : t,
    m = frame(at, w * 0.5 + ph, Math.sin(w * 0.8 + ph) * 0.1, Math.sin(w * 0.65 + ph * 2) * 0.12, hit),
    fine = fineAt(at, 80),
    n = fine ? 10 : 8,
    on = S.calm || (t * 1.6 + ph) % 1 < 0.35;
  /* the ball: riveted plates either side of a belt */
  const R: [number, number][] = [[0.42, -1.18], [0.96, -0.83], [1.24, -0.2], [1.24, 0.2], [0.96, 0.83], [0.42, 1.18]];
  skin(m, R.map(([r, y]) => flat(r, y, n)), col, { dark: 0.1, lit: 0.36 }, (i, j) => (fine && (i === 1 || i === 3) && j % 2 ? louvres(0.18, 0.82, 0.2, 0.8, 0) : undefined));
  m.tube([0, -0.16, 0], [0, 0.16, 0], 1.33, 1.33, n, STEEL, { lit: 0.4, bias: 0.1, det: fine ? seams(0.2, 0.8) : undefined });
  /* contact horns: a collar, a stalk and a soft red cap */
  const horn = (d: V3) => {
    const q = (k: number) => along(d, k);
    m.tube(q(1.12), q(1.36), 0.3, 0.24, 7, STEEL, { lit: 0.46, bias: 0.25 });
    m.tube(q(1.36), q(1.86), 0.13, 0.11, 6, col, { dark: 0.2, lit: 0.5, bias: 0.3 });
    m.tube(q(1.86), q(2.12), 0.17, 0.07, 6, RED, { dark: 0.4, lit: 0.42, bias: 0.35 });
  };
  for (let i = 0; i < 6; i++) horn([Math.cos((i / 6) * TAU), 0, Math.sin((i / 6) * TAU)]);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) horn(unit([Math.cos((i / 4) * TAU + 0.6), s * 1.05, Math.sin((i / 4) * TAU + 0.6)]));
  /* the lifting eye on top, with a lamp in it */
  m.tube([0, 1.16, 0], [0, 1.36, 0], 0.46, 0.36, 8, STEEL, { lit: 0.44, bias: 0.2 });
  const ring = (y: number, r: number, turn: number, c = STEEL, lw = 2.2) =>
    m.lines([Array.from({ length: 11 }, (_, i): V3 => { const a = (i / 10) * TAU, x = Math.cos(a) * r * 0.62; return [turn ? 0 : x, y + Math.sin(a) * r, turn ? x : 0]; })], c, lw, 1, 0.2);
  ring(1.62, 0.3, 0);
  m.glow([0, 1.62, 0], on ? 1.1 : 0.5, RED, on ? 0.95 : 0.25, 0.6);
  /* the chain it broke loose from, link by link, swinging a little */
  m.tube([0, -1.16, 0], [0, -1.4, 0], 0.4, 0.24, 7, STEEL, { lit: 0.42, bias: 0.2 });
  const links = fine ? 6 : 4;
  for (let i = 0; i < links; i++) {
    const y = -1.62 - i * 0.44,
      sw = Math.sin(w * 1.7 + ph - i * 0.35) * 0.05 * i * i * 0.5,
      c = Array.from({ length: 9 }, (_, k): V3 => { const a = (k / 8) * TAU, x = Math.cos(a) * 0.17; return [sw + (i % 2 ? 0 : x), y + Math.sin(a) * 0.29, i % 2 ? x : 0]; });
    /* (the last one is snapped open) */
    m.lines([i === links - 1 ? c.slice(1, 7) : c], i === links - 1 ? AMBER : STEEL, 2.2, 1, 0.1);
  }
  m.paint();
}

/** the spiked hulk: an armoured gun ball. Four rams on a ring turn slowly round it while its face, with three barrels, stays on you */
export function drawHulk(at: V3, t: number, ph: number, hit: boolean, col = ECOL.orb) {
  const w = S.calm ? 0 : t,
    m = frame(at, Math.sin(w * 0.5 + ph) * 0.22, Math.sin(w * 0.4 + ph) * 0.1, 0, hit),
    fine = fineAt(at, 110),
    a0 = w * 0.45 + ph,
    c = Math.cos(a0),
    s = Math.sin(a0),
    r = m.sub((p) => [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]),
    A = { dark: 0.1, lit: 0.36 };
  /* the ball: plates over plates, vents at the back */
  skin(m, ([[0.95, -1.5], [1.45, -0.95], [1.62, -0.35]] as const).map(([q, z]) => round(q, z, 10)), col, A, (i, j) => (!fine ? undefined : i ? seams(0.5) : j % 2 ? louvres(0.2, 0.8, 0.2, 0.8, 0) : undefined));
  skin(m, ([[1.62, 0.35], [1.42, 1], [0.86, 1.6]] as const).map(([q, z]) => round(q, z, 10)), col, A, (i, j) => (!fine ? undefined : i ? louvres(0.15, 0.85, 0.2, 0.8, 3) : j % 2 ? seams(0.33, 0.67) : undefined));
  /* the turning ring and its rams: a socket, an armoured shaft in two steps, and a bright point with grooves */
  r.tube([0, 0, -0.42], [0, 0, 0.42], 1.8, 1.8, 12, STEEL, { lit: 0.36, bias: 0.05, det: fine ? seams(0.25, 0.75) : undefined });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.785,
      q = (k: number): V3 => [Math.cos(a) * k, Math.sin(a) * k, 0];
    r.tube(q(1.6), q(2.02), 0.72, 0.64, 8, STEEL, { lit: 0.44, bias: 0.2 });
    r.tube(q(2.02), q(2.5), 0.5, 0.44, 7, col, { ...A, bias: 0.25, det: fine ? louvres(0.2, 0.8, 0.2, 0.8, 0) : undefined });
    r.tube(q(2.5), q(2.62), 0.5, 0.5, 7, AMBER, { dark: 0.3, lit: 0.42, bias: 0.3 });
    r.tube(q(2.62), q(3.55), 0.4, 0.02, 7, '#e4d6ff', { dark: 0.16, lit: 0.5, bias: 0.3 });
    /* hydraulics from the ring to each shaft */
    if (fine) for (const z of [-0.42, 0.42]) r.tube([Math.cos(a - 0.3) * 1.78, Math.sin(a - 0.3) * 1.78, z], [q(2.35)[0], q(2.35)[1], z * 0.6], 0.08, 0.06, 5, STEEL, { lit: 0.5, bias: 0.3 });
  }
  /* the face: a dark socket, a heavy brow, and three barrels round a hot core */
  m.tube([0, 0, -1.42], [0, 0, -1.72], 1.04, 0.92, 10, STEEL, { lit: 0.4, bias: 0.4 });
  m.face(round(0.82, -1.74, 10), [0, 0, 0], '#ff6a2a', { dark: 0.2, lit: 0.06, bias: 0.6 });
  m.glow([0, 0, -1.8], 1.5, '#ff6a2a', 0.55 + (S.calm ? 0 : Math.sin(t * 6 + ph) * 0.15), 0.7);
  for (const [x, y] of [[-0.42, -0.2], [0.42, -0.2], [0, 0.3]] as const) {
    m.tube([x, y, -1.6], [x, y, -2.4], 0.19, 0.16, 7, STEEL, { lit: 0.5, bias: 0.9, det: fine ? seams(0.5) : undefined });
    m.tube([x, y, -2.4], [x, y, -2.62], 0.23, 0.23, 7, AMBER, { dark: 0.3, lit: 0.42, bias: 1 });
  }
  for (const k of [-1, 1]) m.face([[0, 1.02, -1.62], [k * 0.95, 0.72, -1.55], [k * 0.72, 0.42, -2.02], [0, 0.72, -2.1]], [0, 0, 0], col, { dark: 0.16, lit: 0.5, bias: 1.1, two: true });
  /* its lifters, burning at the back */
  for (const k of [-1, 1]) {
    m.tube([k * 0.62, -0.3, 1.4], [k * 0.62, -0.3, 2], 0.3, 0.36, 8, STEEL, { lit: 0.42, bias: 0.2 });
    m.glow([k * 0.62, -0.3, 2.15], 0.9, '#cfa8ff', 0.75, 0.3);
  }
  m.paint();
}

/** the Warden: a small attack drone, all warhead, a heavier cousin of the dart ship. arm (0 to 1): how near it is to diving; dive: it's on its way */
export function drawWarden(at: V3, a: number, b: number, r: number, t: number, hit: boolean, arm = 0, dive = false, col = ECOL.orb) {
  const m = frame(at, a, b, r, hit),
    fine = fineAt(at, 80),
    A = { dark: 0.12, lit: 0.4 },
    PALE = '#e4d6ff',
    /* (flashing faster and faster as it winds up; steady with Reduced motion) */
    hot = dive ? 1 : arm > 0 ? (S.calm ? arm : Math.sin(t * (10 + arm * 22)) > 0 ? 1 : 0.25) : 0.3,
    slice = (z: number, w: number, y0: number, y1: number): V3[] => [[-w, 0, z], [-w * 0.55, y1, z], [w * 0.55, y1, z], [w, 0, z], [w * 0.5, y0, z], [-w * 0.5, y0, z]];
  /* the warhead: a blunt nose with a contact pin, hazard bands behind it */
  m.tube([0, 0.05, -2.75], [0, 0.05, -3.35], 0.09, 0.05, 5, STEEL, { lit: 0.5, bias: 0.3 });
  skin(m, ([[0.3, -2.75], [0.62, -2.35], [0.74, -1.6]] as const).map(([q, z]) => round(q, z, 8).map(([x, y, v]): V3 => [x, y + 0.05, v])), RED, { dark: 0.24 + hot * 0.4, lit: 0.36, bias: 0.15 }, () => undefined);
  m.tube([0, 0.05, -1.62], [0, 0.05, -1.3], 0.82, 0.82, 8, AMBER, { dark: 0.24, lit: 0.42, bias: 0.2, det: fine ? seams(0.3, 0.7) : undefined });
  m.glow([0, 0.05, -2.5], 1.1 + hot, RED, 0.25 + hot * 0.6, 0.5);
  /* the body, broad at the shoulders and cut off square at the back */
  skin(m, [slice(-1.35, 0.66, -0.5, 0.56), slice(-0.5, 0.95, -0.56, 0.74), slice(0.7, 0.88, -0.48, 0.66), slice(1.5, 0.6, -0.34, 0.46)], col, A, (i, j) => (!fine ? undefined : j === 1 ? louvres(0.25, 0.75, 0.15, 0.85, i === 2 ? 4 : 1) : j % 2 ? undefined : seams(0.5)));
  /* a sentry's visor: one slit of an eye across its brow */
  m.block([-0.62, 0.62, -1.3, -0.1], 0.6, [-0.4, 0.4, -0.85, -0.2], 0.98, STEEL, { lit: 0.42, bias: 0.25 });
  m.face([[-0.5, 0.68, -1.24], [0.5, 0.68, -1.24], [0.4, 0.86, -1.02], [-0.4, 0.86, -1.02]], [0, 0.6, 0], '#ffe14d', { dark: 0.7, lit: 0.3, bias: 0.6 });
  for (const s of [-1, 1]) {
    const wing = (x: number, y: number, z0: number, z1: number, h: number): V3[] => [[s * x, y, z0], [s * x, y + h, z0 + (z1 - z0) * 0.4], [s * x, y, z1], [s * x, y - h, z0 + (z1 - z0) * 0.4]];
    /* short cranked wings with blunt ends, folded back as it dives */
    const k = dive ? 0.7 : 0;
    skin(m, [wing(0.8, 0.1, -0.5, 1.2, 0.2), wing(1.65, 0.34, 0.05 + k * 0.6, 1.3 + k * 0.4, 0.13), wing(2.35 - k * 0.5, -0.12, 0.35 + k, 1.35 + k, 0.07)], col, A, (i, j) => (fine && j < 2 ? (i ? seams(0.5) : louvres(0.2, 0.8, 0.2, 0.8, 1)) : undefined));
    m.lines([[[s * 0.8, 0.12, -0.52], [s * 1.65, 0.36, 0.03 + k * 0.6], [s * (2.35 - k * 0.5), -0.1, 0.33 + k]]], PALE, 1.6, 1, 0.3);
    /* a booster under each wing, and a fin leaning out over it */
    m.tube([s * 1.45, -0.18, -0.5], [s * 1.45, -0.18, 1.5], 0.3, 0.26, 8, STEEL, { lit: 0.42, bias: 0.2, det: fine ? seams(0.3, 0.75) : undefined });
    m.tube([s * 1.45, -0.18, -0.5], [s * 1.45, -0.18, -0.95], 0.28, 0.05, 7, col, { dark: 0.16, lit: 0.44, bias: 0.25 });
    m.glow([s * 1.45, -0.18, 1.65], dive ? 1.4 : 0.8, '#cfa8ff', 0.85, 0.4);
    m.face([[s * 0.5, 0.5, 0.5], [s * 0.5, 0.45, 1.5], [s * 1, 1.45, 2], [s * 0.92, 1.4, 1.5]], [0, 0, 1], col, { ...A, two: true, bias: 0.2, det: fine ? dets(seams(0.5)) : undefined });
  }
  m.tube([0, 0.06, 1.45], [0, 0.06, 1.95], 0.42, 0.5, 9, STEEL, { lit: 0.42, bias: 0.2 });
  m.glow([0, 0.06, 2.1], dive ? 2.4 : 1.2, '#cfa8ff', 0.9, 0.4);
  if (dive) m.lines([[[0, 0.06, 2.2], [0, 0.06, 7]], [[-1.45, -0.18, 1.7], [-1.45, -0.18, 5]], [[1.45, -0.18, 1.7], [1.45, -0.18, 5]]], '#cfa8ff', 2, 0.6, 0);
  m.paint();
}
