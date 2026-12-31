/* Overheating: the cannons heat up while they fire and cool when they stop. Fire without a break for about forty-five seconds (ten,
   then twenty, were too easy to reach, from Chris) and they lock for two. The Coolant upgrade slows it; the Bullet storm fusion and the Cannons overheat option stop it.
   Auto-fire lets go well before the limit, so it never locks them. */
import { speak } from '../audio/voice';
import { buzz } from '../ui/buzz';
import { H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { popText } from '../render/fx';
import { S } from '../settings';
import { G } from '../state';
import { fused } from './fusion';
import { has } from './upgrades';
import { tireless, warmth } from './warm';

/** seconds of steady fire to overheat, seconds to cool right down, and how long the cannons lock */
const HEAT_T = 45,
  COOL_T = 1.6,
  LOCK_T = 2;

const cold = () => !S.heat || G.loaded || fused('storm');
/** the cannons are locked */
export const hot = () => (G.lock ?? 0) > 0;
/** so near the limit that auto-fire should let them cool */
export const nearHot = () => !!G.rest;
/** auto-fire keeps going for about thirty-five seconds, then lets go for a second or so, until the red has gone from them (from Chris) */
function restAuto() {
  const red = Math.max(warmth(0), warmth(1)),
    heat = G.heat ?? 0;
  if (tireless()) G.rest = 0;
  else if (heat > 0.8 || red > 0.9) G.rest = 1;
  else if (heat < 0.12 && red < 0.12) G.rest = 0;
}

/** a shot: secs is the share of steady fire it stands for */
export function heatUp(secs: number) {
  if (cold()) return;
  G.heat = (G.heat ?? 0) + secs / (HEAT_T * (1 + 0.35 * has('cool')));
  G.since = 0;
  if (G.heat > 0.85) speak('ann-22', 2, 20);
  if (G.heat < 1) return;
  G.heat = 1;
  G.lock = LOCK_T;
  buzz('hot');
  popText(W / 2, H * 0.3, 'Cannons overheated', '#ff6a3d', LOCK_T);
  announce('Cannons overheated. Two seconds to cool.');
  crunch(0.4, 1.2, 5200);
  tone(700, 120, 0.5, 'sawtooth', 0.06);
}
export function stepHeat(dt: number) {
  restAuto();
  if (cold()) {
    G.heat = G.lock = 0;
    return;
  }
  if (hot()) {
    G.lock = Math.max(0, G.lock! - dt);
    /* (cooling visibly all the while, cold again as they unlock) */
    G.heat = G.lock! / LOCK_T;
    if (!G.lock) {
      tone(400, 900, 0.14, 'triangle', 0.06);
      speak('ann-24', 1);
    }
    return;
  }
  G.since = (G.since ?? 0) + dt;
  if (G.since > 0.25) G.heat = Math.max(0, (G.heat ?? 0) - dt / COOL_T);
}
