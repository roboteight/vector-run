/* Enemy squadrons still on their way along the rail, for the radar to show before they arrive. Kept apart from the
   game's loop so the drawing can ask without pulling it in. */
import { isArkIn, isOrbit } from '../level/orbit';
import { S } from '../settings';
import { G } from '../state';
import type { Wave } from '../types';
import { openAt } from './support';

/** waves arrive this far ahead */
export const SPAWN = 200;
/** how long before they arrive they show up (seconds), and how fast they close in */
const EARLY = 6,
  CLOSING = 40;

/** part of the enemy fleet's battle, out on the ocean? */
export const overFleet = (w: Wave) => !!G.L.fleet && w.z >= G.L.fleet.z && w.z <= G.L.fleet.end;
/** does this raid circle round you, your squadron with you? Only one a sector, and only where no carrier's dogfight is coming
    (one dogfight a sector); any other flies at you along the track */
export const loops = (w: Wave) => w.type === 'raider' && !G.L.pas && !w.boss && !isOrbit(G.sector) && !isArkIn(G.sector) && !G.looped && !G.boss && !overFleet(w) && openAt(w.z) && !(S.dogfight && G.L.carriers.length);
/** do these fighters come at you head-on (most raids do), or up from behind? Settled the first time anyone
    asks, so the radar and the raid agree */
export const headOn = (w: Wave) => (w.hd ??= !!w.boss || Math.random() < 0.75);

/** the squadrons about to arrive: how far ahead each is (negative: behind), and how many fighters */
export function inbound(): { dz: number; n: number }[] {
  const out: { dz: number; n: number }[] = [];
  if (G.boss || G.cave || G.af || (G.train && G.train.ph !== 'dead')) return out;
  for (let i = G.wi; i < G.L.waves.length; i++) {
    const w = G.L.waves[i],
      eta = (w.z - G.z - SPAWN) / Math.max(1, G.v);
    if (eta > EARLY) break;
    if (w.type !== 'raider') continue;
    const more = Math.max(0, eta) * CLOSING;
    out.push({ dz: loops(w) ? SPAWN + more : headOn(w) ? 260 + more : -22 - more, n: w.offs.length });
  }
  return out;
}
