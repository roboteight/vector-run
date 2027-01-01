/* Nightfall's beams on the way to the War Machine (game/rays.ts): a thinner, shorter one than the full strikes (bossWar.ts), and the ring that warns of it */
import { BURST, RAY_R, rayFoot } from '../game/rays';
import { S } from '../settings';
import { G } from '../state';
import type { Slide, V3 } from '../types';
import { C } from './camera';
import { NIGHT_COL } from './nightfall';
import { Solid } from './solid';

/** the warning's colour: pale gold, which shows up against any of the ground it falls on */
const PALE = '#ffe08a',
  up = [0, 30, 90, 200, 420];
function ray(s: Slide) {
  const t = s.t!,
    [x, y, z] = rayFoot(s),
    m = new Solid((p) => [x + p[0], y + p[1], z + p[2]]),
    at = (a: number, h: number, r: number): V3 => [Math.cos(a) * r, h, Math.sin(a) * r],
    ring = (r: number, h = 0.4) => Array.from({ length: 29 }, (_, i) => at((i / 28) * 6.2832, h, r)),
    lit = s.lit,
    k = Math.min(1, t / 3),
    turn = S.calm ? 0 : t * 0.8;
  /* the ring, closing to just the ground it will burn, and a thread of light down the middle */
  const warn = lit == null ? PALE : NIGHT_COL;
  m.face(ring(RAY_R, 0.2), [0, -40, 0], warn, { dark: 0.5, lit: 0.5, a: 0.2 + 0.25 * k, lw: 0, two: true });
  m.lines([ring(RAY_R)], warn, 3, 1);
  if (lit == null) {
    m.lines([ring(RAY_R + (1 - k) * 26)], PALE, 2.6, 0.95);
    /* (light standing up off it, so it's seen from far back along the track) */
    for (let i = 0; i < 8; i++) m.lines([[at(i * 0.7854 + turn, 0.4, RAY_R), at(i * 0.7854 + turn, 9 + k * 14, RAY_R)]], PALE, 1.8, 0.75);
    m.glow([0, 1, 0], 9 + k * 9, PALE, 0.4 + 0.2 * k);
  }
  for (let i = 0; i < 4; i++) m.lines([[at(i * 1.5708 + turn, 0.4, RAY_R - 1.4), at(i * 1.5708 + turn, 0.4, RAY_R + 3)]], NIGHT_COL, 2.4, 0.9);
  if (lit == null) m.lines([up.map((h): V3 => [0, h, 0])], PALE, 2 + k * 2, 0.5 + 0.4 * k);
  /* (down in a flash, and thinning away) */
  const e = lit == null ? 0 : Math.min(1, lit / 0.1) * Math.max(0, Math.min(1, (BURST - lit) / 0.5));
  if (e > 0) {
    for (let i = 0; i < 8; i++) m.lines([up.map((h) => at(i * 0.7854 + turn, h, RAY_R * 0.9))], NIGHT_COL, 2.2, 0.85 * e);
    for (const [w, a] of [[14, 0.2], [6, 0.45]]) m.lines([up.map((h): V3 => [0, h, 0])], NIGHT_COL, w, a * e);
    for (let i = 0; i < 5; i++) m.lines([ring(RAY_R, (1 - (((S.calm ? 0 : t * 0.9) + i / 5) % 1)) * 150)], '#ffd23d', 1.5, 0.7 * e);
    m.glow([0, 2, 0], 13, NIGHT_COL, 0.55 * e);
  }
  m.paint();
}
/** how far off each is, and how to draw it */
export const rayScenery = (): [number, () => void][] =>
  (G.L.rays ?? []).filter((s) => s.t != null && (s.lit ?? 0) < BURST && s.z > G.z - 2 && !G.boss).map((s) => [s.z - C.z, () => ray(s)]);
