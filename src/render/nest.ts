/* The Matriarch's nest: eggs in clusters on the floor of the engine works, along the way out of the Ark Citadel. Leathery, lit from inside, with
   something curled up in each. They only sit there; you can shoot them as you go by. */
import { FAR, SP } from '../config';
import { biomeAt, X, Y } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import type { V2, V3 } from '../types';
import { C } from './camera';
import type { Walls } from './inner';
import { Solid } from './solid';

const SKIN = '#b06a94',
  ROOT = '#a9a2c4',
  LIT = '#ffb13d',
  SEE = Math.min(240, FAR);

/** the floor's height at x, across these walls */
function floorAt(pr: V2[], x: number) {
  let y = Infinity;
  for (let i = 0; i < pr.length; i++) {
    const a = pr[i],
      b = pr[(i + 1) % pr.length];
    if (a[0] === b[0] || (a[0] - x) * (b[0] - x) > 0) continue;
    y = Math.min(y, a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]));
  }
  return y === Infinity ? Math.min(...pr.map((p) => p[1])) : y;
}
/** every egg in sight, standing on the floor */
export function nest(out: [number, () => void][], walls: Walls) {
  const t = S.calm ? 0 : performance.now() / 1000;
  for (const d of G.L.deco) {
    const dz = d.z - C.z;
    if (!d.egg || dz < -3 || dz > SEE) continue;
    const pr = walls(biomeAt(d.z), Math.round(d.z / SP), d.z),
      x = d.x > 0 ? d.x : -1;
    /* (once: how far across comes from how wide the floor is here) */
    if (Math.abs(d.x) === 1) {
      const low = Math.min(...pr.map((p) => p[1])),
        wide = Math.max(...pr.filter((p) => p[1] < low + 1).map((p) => p[0]));
      d.x = Math.sign(x) * d.egg * wide;
      d.y = floorAt(pr, d.x) + d.r * 1.15;
    }
    if (d.gone) continue;
    out.push([dz, () => {
      const m = new Solid((p) => [X(d.z) + d.x + p[0] * d.r, Y(d.z) + d.y - d.r * 1.15 + p[1] * d.r, d.z + p[2] * d.r], d.hit > 0),
        near = dz < 90,
        k = near ? 8 : 5,
        b = 1 + 0.02 * Math.sin(t * 1.7 + d.a * 3),
        o = { dark: 0.16, lit: 0.5 };
      m.tube([0, 0, 0], [0, 0.85, 0], 0.62, 1 * b, k, SKIN, o);
      m.tube([0, 0.85, 0], [0, 1.75, 0], 1 * b, 0.72, k, SKIN, o);
      m.tube([0, 1.75, 0], [0, 2.3, 0], 0.72, 0.16, k, LIT, { dark: 0.3, lit: 0.55 });
      if (near) for (let i = 0; i < 3; i++) {
        const a = d.a + (i / 3) * Math.PI * 2,
          at = (r: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
        m.tube(at(0.7, 0.3), at(1.9, 0), 0.2, 0.05, 5, ROOT, o);
      }
      m.glow([0, 1.5, 0], 1.5 * d.r, LIT, 0.3 + 0.12 * Math.sin(t * 1.7 + d.a * 3));
      m.paint();
    }]);
  }
}
