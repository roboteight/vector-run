/* The ships with the enemy's aircraft carrier (game/flotilla.ts), and the planes parked on its deck: the real Rooks, Raiders and Screamers. */
import { BOAT } from '../game/navyShape';
import { sunk } from '../game/carrierShape';
import { HIT } from '../config';
import { S } from '../settings';
import type { Carrier, CarrierGun, V3 } from '../types';
import { BOATS, boatAtSea } from './boats';
import { C } from './camera';
import { rec } from './record';
import { Solid } from './solid';

export function drawFoeShip(g: CarrierGun, t: number) {
  const q = g.sh!,
    u = sunk(g);
  if (u >= 1) return;
  const k = BOAT[q.k].k,
    d = Math.hypot(q.p[0] - C.x, q.p[2] - C.z),
    li = u * 0.7,
    co = Math.cos(q.yaw),
    si = Math.sin(q.yaw),
    down = u * u * 30,
    at = (p: V3): V3 => {
      const x = (p[0] * Math.cos(li) - p[1] * Math.sin(li)) * k,
        y = (p[1] * Math.cos(li) + p[0] * Math.sin(li)) * k - down - p[2] * k * u * 0.15,
        z = p[2] * k;
      return [q.p[0] + x * co + z * si, q.p[1] + (u ? Math.max(-0.3, y) : y), q.p[2] - x * si + z * co];
    };
  boatAtSea(q.k, g.hit > 0 ? HIT : BOATS[q.k].col, rec.full || d < 110 ? 2 : d < 260 ? 1 : 0, S.calm ? 0.7 : t, 'foe', at, () => 0, k, g.hit > 0);
  if (g.mf) {
    const m = new Solid((p) => p);
    m.glow([q.p[0], q.p[1] + BOAT[q.k].h * 2, q.p[2]], 8, '#ffe14d', g.mf * 5, 6);
    m.paint();
  }
}
/** those there are to draw, farthest first, with how far off each is */
export const escortsBy = (c: Carrier): [number, CarrierGun][] =>
  (c.esc ?? []).filter((g) => sunk(g) < 1).map((g): [number, CarrierGun] => [Math.hypot(g.sh!.p[0] - C.x, g.sh!.p[2] - C.z), g]).sort((a, b) => b[0] - a[0]);
