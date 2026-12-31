/* The cannons glow red as you keep firing, from the muzzle back, and fade once you let go (from Chris). It's only for show: it does nothing to how they
   fire (heat.ts is what locks them), though auto-fire lets them cool by it. When nothing can overheat them, they never get past a dull red. */
import { S } from '../settings';
import { G } from '../state';
import { fused } from './fusion';

/** seconds of steady fire before any of it shows, from there to its reddest, and to cool right down again */
const FROM = 18,
  FULL = 24,
  COOL = 2.4;
/** they can fire for ever: the Bullet storm fusion, or Cannons overheat turned off */
export const tireless = () => !S.heat || fused('storm');
export const warmth = (i: number) => Math.max(0, ((G.warm?.[i] ?? 0) * (FROM + FULL) - FROM) / FULL) * (tireless() ? 0.5 : 1);
export function stepWarm(dt: number) {
  const w = (G.warm ??= [0, 0]),
    s = (G.warmS ??= [9, 9]);
  for (const i of [0, 1]) {
    s[i] = G.rec[i] > 0.95 ? 0 : s[i] + dt;
    /* (the Mk I fires them in turn, so each has a moment between shots) */
    w[i] = s[i] < 0.55 ? Math.min(1, w[i] + dt / (FROM + FULL)) : Math.max(0, w[i] - dt / COOL);
  }
}
