/* The way into a hidden path over water: a giant open pipe standing in the water on heaps of rock, big enough to fly into, its lights running away
   into the dark inside (from Chris, 2026-12-30: "something that looks like a giant open pipe we could fit in", with rubble round it "so it looks like
   it was built from the bottom"). */
import { FAR } from '../config';
import { groundAt, isPipe, X, Y } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import type { Secret, V3 } from '../types';
import { boulder } from './ice';
import { Solid } from './solid';

/** how big round, how long, how far across from the rail its mouth is, and how high its middle is over the water */
const R = 13,
  LONG = 120,
  OUT = 32,
  UP = 8,
  STEEL = '#5f93a8',
  DARK = '#2f5363',
  RIM = '#9fe6d2',
  AMBER = '#ffb43c',
  ROCK = ['#8d8494', '#6f6878', '#a69a94'],
  TAU = 6.2832;
/** the middle of its mouth: across from the rail, and up */
export const pipeMouth = (s: Secret): [number, number] => [s.side * OUT, groundAt(s.z) + UP];

export function pipeScenery(): [number, () => void][] {
  if (G.af || G.boss) return [];
  return G.L.secrets
    .filter((s) => isPipe(s) && !G.cave && s.z + LONG > G.z - 10 && s.z < G.z + FAR)
    .map((s) => [Math.max(4, s.z + 20 - G.z), () => pipe(s)]);
}
function pipe(s: Secret) {
  const t = S.calm ? 0 : performance.now() / 1000,
    fine = s.z - G.z < 150,
    [mx, my] = pipeMouth(s),
    /* (it lies a little across your way, its mouth turned toward you) */
    lean = s.side * 0.2,
    m = new Solid((p) => [X(s.z) + mx + p[0] + p[2] * lean, Y(s.z) + my + p[1], s.z + 2 + p[2]]),
    ring = (r: number, z: number, n = 16): V3[] => Array.from({ length: n }, (_, i): V3 => [Math.cos((i / n) * TAU) * r, Math.sin((i / n) * TAU) * r, z]),
    N = 16;
  /* the pipe itself: plates in lengths, with a heavy band at every joint */
  for (let k = 0; k < 4; k++) {
    const a = ring(R, (k / 4) * LONG),
      b = ring(R, ((k + 1) / 4) * LONG);
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      if (a[i][1] < -UP - 3 && a[j][1] < -UP - 3) continue;
      m.face([a[i], a[j], b[j], b[i]], [0, 0, ((k + 0.5) / 4) * LONG], i % 4 ? STEEL : DARK, { dark: 0.09, lit: 0.34, lw: 1.2 });
    }
    if (k) band(m, R + 1.1, (k / 4) * LONG, 3, DARK);
  }
  /* its mouth: a thick lip with bolts round it, black inside, and rings of light running away down it */
  band(m, R + 2, 1.5, 5, STEEL);
  const lip = ring(R + 2, -1),
    inner = ring(R - 0.8, -1);
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    m.face([lip[i], lip[j], inner[j], inner[i]], [0, 0, 20], RIM, { dark: 0.24, lit: 0.62, lw: 1.6, two: true, bias: 0.6 });
  }
  m.face(inner, [0, 0, 40], '#020509', { dark: 1, lit: 1, two: true, edge: RIM, lw: 2.2, bias: 0.8 });
  /* (seen down its length: each ring smaller and dimmer, and a light travelling inward) */
  for (let k = 1; k < 7; k++) {
    const r = (R - 0.8) / (1 + k * 0.32),
      on = S.calm ? k % 2 === 0 : Math.floor(t * 2.2) % 6 === k - 1;
    m.lines([[...ring(r, -1.2, 24), ring(r, -1.2, 24)[0]]], on ? AMBER : RIM, on ? 2.6 : 1.4, (on ? 0.95 : 0.6) - k * 0.06, 1.2 + k * 0.05);
  }
  if (fine) for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + 0.13;
    m.tube([Math.cos(a) * (R + 0.7), Math.sin(a) * (R + 0.7), -2], [Math.cos(a) * (R + 0.7), Math.sin(a) * (R + 0.7), -1], 0.55, 0.55, 6, DARK, { dark: 0.3, lit: 0.7, bias: 1 });
  }
  m.glow([0, 0, -1], R * 0.9, AMBER, 0.22, 1);
  /* what it stands on: rock heaped up from the seabed, all along both sides and low round its mouth, with steel ribs footed in it */
  const n = (i: number, j: number) => { const q = Math.sin(i * 127.1 + j * 311.7 + s.z) * 43758.5; return q - Math.floor(q); };
  if (fine) for (const x of [-1, 1]) for (let k = 0; k < 4; k++) {
    const z = 8 + k * 30;
    m.tube([x * (R + 6), -UP - 2, z], [x * (R + 0.4), 2, z], 1.5, 1, 6, STEEL, { dark: 0.2, lit: 0.5 });
  }
  for (const x of [-1, 1])
    for (let k = 0; k < (fine ? 15 : 8); k++) {
      const z = -6 + (k / (fine ? 15 : 8)) * (LONG + 4),
        /* (low beside its mouth, where you turn in, and on the side you fly past) */
        tall = z < 12 ? 0.62 : 1.15,
        rows = x === -s.side ? 2 : 3;
      /* (big ones against the pipe, smaller ones spilling away from it into the water) */
      for (let h = 0; h < rows; h++) {
        const r = (5.4 - h * 1.3) * (0.75 + 0.5 * n(k, h + x * 5)) * (h ? 1 : tall);
        boulder(m, [x * (R - 1 + h * 5.2 + n(k, h + 9) * 2.4), -UP + r * (0.35 - h * 0.12), z + (n(k, h + 20) - 0.5) * 6], r, n(k, h + 30) * 6.3, k * 3 + h, false, ROCK[(k + h) % 3]);
      }
    }
  /* (and across the front, below the lip, so it never hides the way in) */
  for (let k = 0; k < 9; k++) {
    const x = -1 + k / 4,
      r = 1.7 + 1.1 * n(k, 50) + 0.9 * Math.abs(x);
    boulder(m, [x * (R + 3), -UP + r * 0.1 - (1 - Math.abs(x)) * 1.6, -3 - n(k, 51) * 4], r, n(k, 52) * 6.3, k + 60, false, ROCK[k % 3]);
  }
  /* a warning light on top, and foam round the rocks at the front */
  m.tube([0, R + 1.8, 3], [0, R + 7, 3], 0.5, 0.25, 5, STEEL, { dark: 0.3, lit: 0.6 });
  if (S.calm || Math.sin(t * 4) > 0) m.glow([0, R + 7.4, 3], 2.6, AMBER, 0.9, 1);
  m.lines([-1, 1].map((k): V3[] => [[0, -UP + 0.1, -13], [k * (R + 6), -UP + 0.1, -12 + Math.sin(t * 1.4 + k)], [k * (R + 15), -UP + 0.1, 2], [k * (R + 17), -UP + 0.1, 30]]), '#bfeaff', 1.5, 0.6);
  m.paint();
}
function band(m: Solid, r: number, z: number, wide: number, col: string) {
  m.tube([0, 0, z - wide / 2], [0, 0, z + wide / 2], r, r, 16, col, { dark: 0.16, lit: 0.5, lw: 1.4 });
}
