/* The traffic in the streets under the Vesper's fight (game/below.ts). */
import { carAt } from '../game/below';
import { S } from '../settings';
import { G } from '../state';
import type { StreetCar } from '../types';
import type { Pen } from './ark';
import { C, cs } from './camera';
import { civCol, drawCiv } from './civ';
import { rec } from './record';
import { Solid } from './solid';

const COLS = ['#58c8ff', '#ff5fae', '#ffd25a', '#8dff9a', '#b69bff', '#ff8a4d'],
  /** (a little bigger than life, so you can make them out from up here) */
  BIG = 1.35;
/** how far off one is, or null out of view */
export function carFar(c: StreetCar): number | null {
  const [x, z] = carAt(c),
    p = cs(x, G.af!.ground, z),
    d = Math.hypot(x - C.x, z - C.z);
  return d > 300 || p[2] < 3 || Math.abs(p[0]) > p[2] * 1.3 + 10 ? null : d;
}
export function drawStreetCar(c: StreetCar, d: number) {
  const [x, z] = carAt(c),
    s = Math.sin(c.h) * BIG,
    k = Math.cos(c.h) * BIG,
    /* (crushed, it's half as high) */
    up = c.out == null ? BIG : BIG * 0.45,
    y = G.af!.ground + 0.2,
    m = new Solid((p) => [x + p[0] * k + p[2] * s, y + p[1] * up, z + p[2] * k - p[0] * s]),
    [near2, near1] = rec.on ? [24, 60] : [45, 95];
  drawCiv(m, c.k, c.out == null ? (civCol(c.k) ?? COLS[c.col]) : '#6a5a50', d < near2 ? 2 : d < near1 ? 1 : 0, S.calm || c.out != null ? 0 : c.s * c.dir, c.t);
  m.paint();
}
/** those in view, on their own (the headset) */
export function streetCars() {
  for (const c of G.af?.cars ?? []) {
    const d = carFar(c);
    if (d != null) drawStreetCar(c, d);
  }
}
/** smoke off the crushed ones */
export function carSmoke(p: Pen) {
  for (const c of G.af?.cars ?? []) {
    if (c.out == null) continue;
    const [x, z] = carAt(c);
    for (let i = 0; i < 3; i++) {
      const t = S.calm ? i / 3 : (c.t * 0.35 + i / 3) % 1;
      p.glow(cs(x, G.af!.ground + 2 + t * 13, z), 5 + t * 9, i || t > 0.3 ? '#77706a' : '#ff9a3d', 0.45 * (1 - t));
    }
  }
}
