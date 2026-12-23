/* The mushroom cloud after the Kraken's satellite strike (game/nuke.ts), and the small one where the Bastion fell, in the game's own look: glowing
   ribs over dark smoke, a fireball rolling up inside, and shock rings racing out over the water. */
import { S as PS } from '../settings';
import { G } from '../state';
import type { V3 } from '../types';
import { Solid } from './solid';

const HOT = '#ffc24a',
  FIRE = '#ff7a2e',
  SMOKE = '#a8503a';
const ease = (u: number) => 1 - (1 - u) ** 3;

/** how strongly the flash fills the view, 0 to 1, and its colour: white, then yellow, then orange as it goes. One swell, one fade */
export function flashNow(): { a: number; col: string } | null {
  const t = G.nk?.t;
  if (t == null || t > 2.4) return null;
  const a = t < 0.22 ? t / 0.22 : t < 0.75 ? 1 : Math.max(0, 1 - (t - 0.75) / 1.6) ** 1.5;
  if (PS.calm) return { a, col: '#3a200c' };
  const u = Math.min(1, Math.max(0, (t - 0.55) / 0.9)),
    c = [255, 250 - 105 * u, 238 - 190 * u].map(Math.round);
  return { a, col: `rgb(${c.join()})` };
}

/** the satellite strike's */
export const drawNuke = () => drawCloud(G.nk!.at, G.nk!.t);
/** a mushroom cloud standing on c, t seconds in: sz times the strike's size, and how solid (it can thin out at the end) */
export function drawCloud(c: V3, t: number, sz = 1, fade = 1) {
  if (t < 0.2) return;
  const age = t - 0.2,
    m = new Solid((p) => [c[0] + p[0] * sz, c[1] + p[1] * sz, c[2] + p[2] * sz], false, fade),
    k = PS.calm ? 1 : ease(Math.min(1, age / 4.6)),
    /* it cools as it climbs */
    cool = Math.min(1, age / 4.8),
    N = 14,
    roll = PS.calm ? 0 : t * 0.9,
    top = 14 + k * 72,
    R = 15 + k * 33,
    ring = (r: number, y: number, tw = 0): V3[] => Array.from({ length: N }, (_, i) => [Math.cos((i / N) * 6.2832 + tw) * r, y, Math.sin((i / N) * 6.2832 + tw) * r]);
  /* one surface swept round its middle, lumpy like smoke */
  const sweep = (prof: [number, number][], mid: V3, col: (j: number) => string, lit: (j: number) => number, bias = 0) => {
    const rs = prof.map(([r, y], j) => ring(r, y).map((p, i): V3 => {
      const q = 1 + 0.09 * Math.sin(i * 2.3 + j * 1.7 + roll);
      return [p[0] * q, p[1] + Math.sin(i * 1.9 + j * 2.1 + roll) * R * 0.035, p[2] * q];
    }));
    for (let j = 0; j + 1 < rs.length; j++)
      for (let i = 0; i < N; i++) {
        const e = (i + 1) % N;
        m.face([rs[j][i], rs[j][e], rs[j + 1][e], rs[j + 1][i]], mid, col(j), { dark: 0.08 + 0.1 * (1 - cool), lit: lit(j), lw: 1.4, two: true, bias });
      }
  };
  /* the cap: a rolling dome with its rim curling under */
  const cap: [number, number][] = [
    [R * 0.4, top - R * 0.2],
    [R * 0.8, top - R * 0.34],
    [R * 1.02, top - R * 0.08],
    [R * 0.96, top + R * 0.26],
    [R * 0.7, top + R * 0.52],
    [R * 0.34, top + R * 0.66],
    [0.5, top + R * 0.7],
  ];
  sweep(cap, [0, top + R * 0.1, 0], (j) => (j < 2 ? HOT : j < 4 ? FIRE : cool > 0.6 ? SMOKE : FIRE), (j) => (j < 2 ? 0.6 : 0.42) * (1 - cool * 0.35));
  /* the stem, flaring where it meets the water and the cap */
  const s = 6 + k * 7;
  sweep([[s * 2.3, 0], [s * 1.25, top * 0.14], [s * 0.85, top * 0.45], [s, top * 0.75], [s * 1.7, top - R * 0.2]], [0, top * 0.4, 0], (j) => (j % 2 ? HOT : FIRE), () => 0.5 * (1 - cool * 0.3));
  /* a collar of steam round the stem, and the skirt of spray at its foot */
  if (age > 1) m.lines([[...ring(s * 1.2 + (age - 1) * 9, top * 0.55), ring(s * 1.2 + (age - 1) * 9, top * 0.55)[0]]], '#e8d6c8', 2.4, Math.max(0, 0.75 - (age - 1) * 0.16), 6);
  const w = 20 + k * 34;
  sweep([[w, 0], [w * 1.08, 5 + k * 5], [w * 0.82, 9 + k * 7], [w * 0.45, 5]], [0, 2, 0], () => SMOKE, () => 0.34, -4);
  /* the fireball glowing through it */
  m.glow([0, top + R * 0.1, 0], R * 1.5 * sz, FIRE, 0.5 * (1 - cool * 0.7), 8);
  m.glow([0, top * 0.35, 0], s * 3.4 * sz, HOT, 0.42 * (1 - cool * 0.7), 8);
  m.glow([0, 4, 0], (34 + k * 26) * sz, FIRE, 0.36 * (1 - cool * 0.6), 4);
  /* shock rings racing out over the water (in pieces, so the ones that pass you don't vanish whole) */
  for (const [d, sp] of [[0, 150], [0.35, 95], [0.8, 60]]) {
    const u = age - d;
    if (u <= 0) continue;
    const r = PS.calm ? 60 + sp * 0.5 : 14 + u * sp,
      a = Math.max(0, 1 - r / 420);
    for (let i = 0; i < 32; i++) m.lines([[[Math.cos(i * 0.19635) * r, 0.5, Math.sin(i * 0.19635) * r], [Math.cos((i + 1) * 0.19635) * r, 0.5, Math.sin((i + 1) * 0.19635) * r]]], HOT, 2.6, 0.9 * a, -8);
  }
  m.paint();
}
