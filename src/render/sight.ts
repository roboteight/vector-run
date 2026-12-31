/* What stands in front of what. The rules for everything in the air on the rail:
   1. The backdrop: airliners and private jets are always far off, small and dim, behind the whole scene, two at most a sector (game/city.ts
      `overhead`). News helicopters may hold station over a city's roofs, near enough to see.
   2. The scene: a building, bridge or mountainside nearer than an aircraft always covers it, whoever's it is.
   3. A tunnel hides whatever is behind its walls or its mountain, in the air or on the ground, and you can't shoot it through them. An aircraft behind a building can't be aimed at, marked or locked on to until it's out in the open again.
   4. Up front, at full brightness: enemies, their fire, pickups, and the Guard, never more than three of them (game/support.ts).
   The headset has real depth and does 1 and 2 by itself; the flat view paints far to near, so it asks here. */
import { FAR } from '../config';
import { isFlier } from '../game/fliers';
import { biomeAt, forkAt, openSky, X, Y } from '../level/track';
import { G } from '../state';
import type { Biome, Enemy, V2, V3 } from '../types';
import { C } from './camera';
import { near } from './hide';

/** how much of something r across at w the scenery hides: 0 nothing near the line of sight, 1 some of it may be, 2 a building covers its middle */
export function screened(w: V3, r: number): 0 | 1 | 2 {
  const far = w[2] - C.z,
    shape = prof;
  if (!shape || far < 6 || far > FAR * 1.6) return 0;
  let some: 0 | 1 = 0;
  for (const b of near) {
    const z0 = Math.max(b.z0, C.z + 2),
      z1 = Math.min(b.z1, w[2]);
    if (z1 < z0) continue;
    for (const z of [z0, (z0 + z1) / 2, z1]) {
      const u = (z - C.z) / far,
        x = C.x + (w[0] - C.x) * u,
        y = C.y + (w[1] - C.y) * u;
      if (x > b.x0 && x < b.x1 && y < b.top) return 2;
      if (x > b.x0 - r * u && x < b.x1 + r * u && y < b.top + r * u) some = 1;
    }
  }
  if (!some)
    for (let z = C.z + 5; z < w[2]; z += 15) {
      const k = biomeAt(z);
      if (k === 'canyon' || k === 'bridge' || !openSky(z)) return 1;
    }
  return some;
}
/** a tunnel's cross-section: render/world.ts hands it over when the game loads (the model viewer has no tunnels, and must not load the game) */
type Prof = (b: Biome, r: number, z: number) => V2[];
let prof: Prof | null = null;
export const tunnelShape = (f: Prof) => void (prof = f);
const SHUT: Biome[] = ['tube', 'hall', 'cave', 'grot', 'bldg', 'under', 'bay', 'coil', 'works'];
/** is there a tunnel wall, or the mountain round it, between you and w: 0 there's no tunnel on the way, 1 there is but you can see along it, 2 it hides w.
    (Every enemy, on the ground or in the air.) */
export function walled(w: V3): 0 | 1 | 2 {
  const far = w[2] - C.z,
    shape = prof;
  if (!shape || far < 6 || far > FAR * 1.6) return 0;
  let on: 0 | 1 = 0;
  for (let z = C.z + 3; z < w[2] + 8; z += 8) {
    const at = Math.min(z, w[2]),
      b = biomeAt(at);
    if (!SHUT.includes(b)) continue;
    on = 1;
    /* (in a fork there are two ways on, and you can see into both) */
    if (forkAt(at)) continue;
    const u = (at - C.z) / far,
      x = C.x + (w[0] - C.x) * u - X(at),
      y = C.y + (w[1] - C.y) * u - Y(at);
    let x0 = 0, x1 = 0, y1 = 0;
    for (const [px, py] of shape(b, 0, at)) (x0 = Math.min(x0, px)), (x1 = Math.max(x1, px)), (y1 = Math.max(y1, py));
    if (x < x0 - 1 || x > x1 + 1 || y > y1 + 1 || (b === 'tube' && Math.hypot(x, y) > Math.max(x1, y1) + 1.5)) return 2;
  }
  return on;
}
/** the enemies these rules are for */
export const inAir = (e: Enemy) => !G.af && !e.sub && (isFlier(e.type) || e.type === 'drone' || e.type === 'manta');
/** flat view: what's been painted among the scenery already this frame */
export const early = new Set<object>();
