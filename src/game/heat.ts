/* Overheating: the cannons heat up while they fire and cool when they stop. Fire without a break for about ten seconds and
   they lock for two. The Coolant upgrade slows it; the Bullet storm fusion and the Cannons overheat option stop it.
   Auto-fire lets go just before the limit, so it never locks them. */
import { H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { popText } from '../render/fx';
import { S } from '../settings';
import { G } from '../state';
import { fused } from './fusion';
import { has } from './upgrades';

/** seconds of steady fire to overheat, seconds to cool right down, and how long the cannons lock */
const HEAT_T = 10,
  COOL_T = 2.4,
  LOCK_T = 2;

const cold = () => !S.heat || G.loaded || fused('storm');
/** the cannons are locked */
export const hot = () => (G.lock ?? 0) > 0;
/** so near the limit that auto-fire should let them cool */
export const nearHot = () => !cold() && (G.rest || (G.heat ?? 0) > 0.9);

/** a shot: secs is the share of steady fire it stands for */
export function heatUp(secs: number) {
  if (cold()) return;
  G.heat = (G.heat ?? 0) + secs / (HEAT_T * (1 + 0.35 * has('cool')));
  G.since = 0;
  if (G.heat < 1) return;
  G.heat = 1;
  G.lock = LOCK_T;
  popText(W / 2, H * 0.3, 'Cannons overheated', '#ff6a3d', LOCK_T);
  announce('Cannons overheated. Two seconds to cool.');
  crunch(0.4, 1.2, 5200);
  tone(700, 120, 0.5, 'sawtooth', 0.06);
}
export function stepHeat(dt: number) {
  if (cold()) {
    G.heat = G.lock = 0;
    return;
  }
  if (hot()) {
    G.lock = Math.max(0, G.lock! - dt);
    /* (cooling visibly all the while, cold again as they unlock) */
    G.heat = G.lock! / LOCK_T;
    if (!G.lock) tone(400, 900, 0.14, 'triangle', 0.06);
    return;
  }
  G.since = (G.since ?? 0) + dt;
  if (G.since > 0.35) G.heat = Math.max(0, (G.heat ?? 0) - dt / COOL_T);
  /* auto-fire, once it has let go, waits until they're well cooled */
  if ((G.heat ?? 0) > 0.9) G.rest = 1;
  else if ((G.heat ?? 0) < 0.4) G.rest = 0;
}
