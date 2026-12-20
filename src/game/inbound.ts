/* Enemy squadrons still on their way along the rail, for the radar to show before they arrive. Kept apart from the
   game's loop so the drawing can ask without pulling it in. */
import { G } from '../state';
import type { Wave } from '../types';
import { openAt } from './support';

/** waves arrive this far ahead */
export const SPAWN = 200;
/** how long before they arrive they show up (seconds), and how fast they close in */
const EARLY = 6,
  CLOSING = 40;

/** do these fighters come at you head-on (about half of all raids), or up from behind? Settled the first time anyone
    asks, so the radar and the raid agree */
export const headOn = (w: Wave) => (w.hd ??= !!w.boss || Math.random() < 0.5);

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
    out.push({ dz: openAt(w.z) ? SPAWN + more : headOn(w) ? 260 + more : -22 - more, n: w.offs.length });
  }
  return out;
}
