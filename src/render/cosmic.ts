/* The lantern jelly and the glider ray, as living spacecraft. The jelly is a glassy bell of starlight over a humming
   core, circled by a tilted ring, and held up by a ducted turbine underneath with its thrust streaming down. The ray is
   a solid wing that really flaps: a wave runs out along each wing from the root to the tip, lifting its whole body,
   with engines in its tail. */
import { ECOL } from '../config';
import { S } from '../settings';
import type { V3 } from '../types';
import { Solid } from './solid';

const ring = (n: number, r: number, y: number, a0 = 0): V3[] => Array.from({ length: n + 1 }, (_, i) => [Math.cos(a0 + (i / n) * 6.283) * r, y, Math.sin(a0 + (i / n) * 6.283) * r]);
/** tip a model: pitch (its top toward you when positive), then roll, then turn */
function tilt(w: V3, pitch: number, roll: number, yaw: number, k = 1) {
  const cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    cr = Math.cos(roll),
    sr = Math.sin(roll),
    cy = Math.cos(yaw),
    sy = Math.sin(yaw);
  return (p: V3): V3 => {
    const x = p[0] * cy + p[2] * sy,
      z = -p[0] * sy + p[2] * cy,
      y1 = p[1] * cp + z * sp,
      z1 = -p[1] * sp + z * cp;
    return [w[0] + (x * cr - y1 * sr) * k, w[1] + (x * sr + y1 * cr) * k, w[2] + z1 * k];
  };
}

export function drawJelly(w: V3, t: number, ph: number, hit: boolean) {
  const col = ECOL.jelly,
    beat = S.calm ? 0 : Math.sin(t * 2.4 + ph),
    /* leaning back, so you can see up into the turbine */
    m = new Solid(tilt(w, -0.42, Math.sin(t * 0.6 + ph) * 0.14, 0), hit),
    N = 12,
    wide = 1 + beat * 0.07,
    /* the bell's rings from the crown down: radius and height */
    prof: [number, number][] = [
      [0.35, 2.15],
      [1.25, 1.8],
      [1.95, 1.05],
      [2.25 * wide, 0.1],
      [2.05 * wide, -0.35],
    ],
    R = prof.map(([r, y]) => ring(N, r, y));
  for (let k = 0; k < prof.length - 1; k++)
    for (let i = 0; i < N; i++)
      m.face([R[k + 1][i], R[k + 1][i + 1], R[k][i + 1], R[k][i]], [0, 0.4, 0], k === 3 ? '#ffd0f4' : col, { dark: 0.12, lit: 0.5, a: 0.5, lw: 0.9 });
  /* a galaxy inside: a core with two arms of stars turning round it */
  m.glow([0, 0.8, 0], 2.3 + beat * 0.25, '#b48cff', 0.75, -0.5);
  m.glow([0, 0.8, 0], 1, '#ffffff', 0.85, 1.6);
  const spin = S.calm ? 0 : t * 0.9;
  for (let a = 0; a < 2; a++)
    for (let i = 1; i < 7; i++) {
      const q = spin + a * Math.PI + i * 0.55,
        r = i * 0.25;
      m.glow([Math.cos(q) * r, 0.8 + Math.sin(i * 1.7) * 0.2, Math.sin(q) * r], 0.34, i % 2 ? '#8fe8ff' : '#ffe9fb', 0.9, 1.8);
    }
  /* the tilted ring round it, with a moon running along it */
  const orbit = (q: number, r: number): V3 => [Math.cos(q) * r, 0.5 + Math.sin(q + 0.6) * 0.8, Math.sin(q) * r];
  for (const r of [3, 3.25]) for (let h = 0; h < 12; h++) m.lines([[0, 1, 2].map((j) => orbit(((h + j / 2) / 12) * 6.283, r))], '#b48cff', 1, 0.75);
  m.glow(orbit(spin * 1.6 + ph, 3.12), 0.6, '#8fe8ff', 1, 0.3);
  /* the turbine: a thick duct on three struts under the bell, its fan spinning inside */
  const y0 = -0.95,
    y1 = -1.85,
    D = 1.35;
  const top = ring(N, D, y0),
    bot = ring(N, D * 0.92, y1),
    lip = ring(N, D * 0.74, y1);
  for (let i = 0; i < N; i++) {
    m.face([bot[i], bot[i + 1], top[i + 1], top[i]], [0, -1.4, 0], '#b48cff', { dark: 0.16, lit: 0.4, bias: 0.3 });
    m.face([lip[i], lip[i + 1], bot[i + 1], bot[i]], [0, -1, 0], '#b48cff', { dark: 0.3, lit: 0.2, bias: 0.4 });
  }
  for (let k = 0; k < 3; k++) {
    const a = k * 2.094 + 0.5;
    m.lines([[[Math.cos(a) * 1.8, -0.3, Math.sin(a) * 1.8], [Math.cos(a) * D, y0, Math.sin(a) * D]]], '#b48cff', 1.8);
  }
  const fan = S.calm ? 0.3 : t * 13 + ph;
  for (let k = 0; k < 6; k++) {
    const a = fan + (k * 6.283) / 6,
      p = (q: number, r: number, y: number): V3 => [Math.cos(q) * r, y, Math.sin(q) * r];
    m.face([p(a, 0.2, y1 + 0.2), p(a, 0.95, y1 + 0.1), p(a + 0.5, 0.95, y1 + 0.3), p(a + 0.5, 0.2, y1 + 0.3)], [0, 3, 0], '#8fe8ff', { dark: 0.4, lit: 0.2, bias: 0.8, two: true });
  }
  m.glow([0, y1 + 0.1, 0], 0.7, '#ffffff', 0.8, 1.2);
  /* its thrust: rings and light streaming down */
  for (let i = 0; i < 4; i++) {
    const k = S.calm ? (i + 0.5) / 4 : (t * 1.7 + i / 4) % 1;
    m.glow([0, y1 - 0.4 - k * 3, 0], 1.3 * (1 - k * 0.5), '#8fe8ff', 0.5 * (1 - k), -0.4);
    m.lines([ring(10, 0.9 - k * 0.45, y1 - 0.3 - k * 3)], '#8fe8ff', 1, 0.7 * (1 - k));
  }
  /* long light-filaments from the rim, swept by the wash */
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283 + 0.3;
    m.lines(
      [
        Array.from({ length: 8 }, (_, j): V3 => {
          const r = 2 + Math.sin(j * 0.55) * 0.55,
            s = S.calm ? 0 : Math.sin(t * 2.6 - j * 0.8 + i) * 0.07 * j;
          return [Math.cos(a) * r + s, -0.35 - j * 0.62, Math.sin(a) * r + s];
        }),
      ],
      i % 2 ? col : '#b48cff',
      1.1,
      0.7,
    );
  }
  m.paint();
}

/** side: the way it's crossing the track (1 right, -1 left) */
export function drawManta(w: V3, t: number, side: number, hit: boolean) {
  const col = ECOL.manta,
    amp = S.calm ? 0.35 : 1,
    /* banked into its turn, showing you its back, heading across the track; the body rises as the wings push down */
    beat = Math.sin(t * 4.5),
    m = new Solid(tilt([w[0], w[1] - beat * 0.35 * amp, w[2]], 0.75, -side * 0.28 + Math.sin(t * 1.1) * 0.08, side * 0.75, 1.12), hit),
    N = 6,
    /* a station u along a wing (0 root, 1 tip): the beat reaches the tip last, and bends it most */
    wing = (s: number, u: number, v: number): V3 => {
      const lead = 2.3 - u * u * 2.6,
        trail = -1.5 + u * 0.2 - Math.sin(u * 3.1) * 0.3,
        lag = Math.sin(t * 4.5 - u * 1.5 - (1 - v) * 0.5);
      return [s * (0.55 + u * 4.3), lag * u ** 1.4 * 1.75 * amp + u * 0.25, trail + (lead - trail) * v * (1 - u * 0.15)];
    };
  for (const s of [-1, 1]) {
    for (let i = 0; i < N; i++)
      for (let j = 0; j < 2; j++) {
        const a = i / N,
          b = (i + 1) / N;
        m.face([wing(s, a, j / 2), wing(s, b, j / 2), wing(s, b, (j + 1) / 2), wing(s, a, (j + 1) / 2)], [s * (0.55 + (a + b) * 2.15), -6, 0], j ? col : '#5fd8c0', { dark: 0.12 + (j ? 0 : 0.03), lit: 0.42, two: true, lw: 0.8, a: 0.92 });
      }
    /* a bright leading edge, with light running out along it, and stars in its skin */
    m.lines([Array.from({ length: N + 1 }, (_, i) => wing(s, i / N, 1))], '#f2ffd0', 1.8, 1, 0.5);
    const run = S.calm ? 0.6 : (t * 0.8) % 1;
    m.glow(wing(s, run, 1), 0.8, '#ffffff', 0.9, 1);
    for (let i = 0; i < 9; i++) m.glow(wing(s, 0.12 + ((i * 0.37) % 0.8), 0.15 + ((i * 0.53) % 0.7)), 0.22, i % 3 ? '#ffffff' : '#8fe8ff', S.calm ? 0.8 : 0.55 + 0.4 * Math.sin(t * 3 + i * 2), 0.8);
    m.glow(wing(s, 1, 0.5), 0.8, col, 0.9, 0.5);
    /* the curled fins at its head, and an engine in each side of its tail */
    m.lines([[[s * 0.5, 0, 2.2], [s * 0.85, 0.05, 3.1], [s * 0.55, -0.25, 3.6], [s * 0.4, -0.35, 3.2]]], col, 1.6);
    m.tube([s * 0.5, 0.1, -1], [s * 0.5, 0.1, -2], 0.36, 0.3, 8, '#5fd8c0', { dark: 0.14, lit: 0.45, bias: 0.4 });
    for (let k = 0; k < 4; k++) m.glow([s * 0.5, 0.1, -2.1 - k * 0.55], 0.75 - k * 0.12, k ? '#5fd8c0' : '#ffffff', 0.8 - k * 0.18, 0.2);
  }
  /* the body: a ridged, faceted hull, with eyes and a glowing spine */
  const hull: V3[] = [[0, 0.1, 2.9], [0.75, 0, 1.6], [0.8, 0, -0.6], [0.25, 0, -2.1], [-0.25, 0, -2.1], [-0.8, 0, -0.6], [-0.75, 0, 1.6]],
    ridge: V3[] = [[0, 0.75, 1.3], [0, 0.85, -0.2], [0, 0.35, -1.9]],
    skin = (a: V3, b: V3, c: V3, d?: V3) => m.face(d ? [a, b, c, d] : [a, b, c], [0, -0.3, 0.2], col, { dark: 0.16, lit: 0.5, bias: 0.6 });
  for (const s of [0, 1]) {
    const h = (i: number): V3 => (s ? hull[(7 - i) % 7] : hull[i]);
    skin(hull[0], h(1), ridge[0]);
    skin(h(1), h(2), ridge[1], ridge[0]);
    skin(h(2), h(3), ridge[2], ridge[1]);
    m.glow([s ? -0.5 : 0.5, 0.35, 1.9], 0.4, '#8fe8ff', 1, 1.2);
  }
  ridge.forEach((r) => m.glow([r[0], r[1] + 0.05, r[2]], 0.5, '#f2ffd0', 0.8, 1));
  /* its tail whips a beat behind the wings */
  m.lines([Array.from({ length: 9 }, (_, i): V3 => [Math.sin(t * 2 - i * 0.5) * 0.06 * i * amp, 0.1 - Math.sin(t * 4.5 - i * 0.55) * 0.09 * i * amp, -2 - i * 0.6])], col, 1.6, 0.95);
  m.paint();
}
