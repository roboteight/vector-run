/* What the towers of the Vesper's fight (game/towers.ts) are in the way of. On its own, so the drawing code (and with it the model viewer, which has
   none of the game's display) can use it without bringing the whole game along. */
import { P, S } from '../settings';
import { G } from '../state';
import type { Skyscraper, TowerTop, V3 } from '../types';

/** (every one in the list is still in the way: a tower or a stump) */
export const up = () => G.af?.towers ?? [];
/** is this square of the city taken by one, or by what's left of it */
export const towerCell = (i: number, j: number) => !!G.af?.towers && [...G.af.towers, ...(G.af.heaps ?? [])].some((t) => t.i === i && t.j === j);

/** the first tower on the way from p to q, and how far along (0 to 1) */
export function towerBetween(p: V3, q: V3): [Skyscraper, number] | null {
  const f = G.af;
  if (!f?.towers) return null;
  let best: [Skyscraper, number] | null = null;
  for (const t of up()) {
    let a = 0,
      b = 1;
    for (const [n, lo, hi] of [[0, t.x - t.w, t.x + t.w], [1, f.ground - 5, f.ground + t.h], [2, t.z - t.d, t.z + t.d]]) {
      const v = q[n] - p[n];
      if (Math.abs(v) < 1e-6) {
        if (p[n] < lo || p[n] > hi) b = -1;
        continue;
      }
      const u = (lo - p[n]) / v,
        w = (hi - p[n]) / v;
      a = Math.max(a, Math.min(u, w));
      b = Math.min(b, Math.max(u, w));
    }
    if (a <= b && (!best || a < best[1])) best = [t, a];
  }
  return best;
}
/** where a point of the tower (across, up, along, from its foot) is, now that what's above the break is sinking into it, and leaning */
export function topAt(o: TowerTop, x: number, h: number, z: number): V3 {
  const e = o.dir[0] ? o.t.w : o.t.d,
    s = x * o.dir[0] + z * o.dir[1] - e,
    k = h - o.y0 - o.eat,
    c = Math.cos(o.a),
    n = Math.sin(o.a),
    out = e + s * c + k * n,
    y = o.y0 - s * n + k * c;
  return [o.t.x + (o.dir[0] ? o.dir[0] * out : x), G.af!.ground + y, o.t.z + (o.dir[1] ? o.dir[1] * out : z)];
}

/** a tower's colour */
export const tint = (seed: number) => (S.pal === 'bone' ? '#e9e2d6' : [P()[0], '#5fb8ff', P()[0], '#8f8bff', '#54d6e8'][Math.floor(seed * 5) % 5]);
