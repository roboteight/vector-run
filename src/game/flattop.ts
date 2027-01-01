/* The aircraft carrier: the last of the enemy's fleet, out on the ocean between the fleet's battle and the great bridge (from Chris). It has to be
   sunk to go on, and is fought like a boss: fly free round it, or stay on the rail and circle it (airfight.ts's offerShip). It has eight guns: Gatling
   mounts, missile launchers and two great cannons, and it launches fighters off its deck till the last is gone. Then its hull can be hit, and it
   sinks, and its planes come down with it. The rest of what it does it shares with the carriers that fly (game/carrier.ts). */
import { crunch, tone } from '../audio/sfx';
import { H, W } from '../config';
import { announce } from '../dom';
import { dX, X, Y } from '../level/track';
import { popText } from '../render/fx';
import { S } from '../settings';
import { G } from '../state';
import type { Carrier, V3 } from '../types';
import { radio } from '../ui/radio';
import { blast } from './airfight';
import { puff, onSkin } from './carrier';
import { cvWorld, makeFlat } from './carrierShape';
import { startEscorts } from './flotilla';
import { SEA } from './sea';

/** how far beside your way it lies, and how far under the sea it's gone when it's out of sight */
const BESIDE = 74,
  DEEP = 64;

export function startFlat() {
  const q = G.L.flat!,
    z = Math.min(G.z + 540, G.L.sea!.br - 150);
  G.cv = makeFlat([X(z) + q.side * BESIDE, Y(z) + SEA, z], Math.atan(dX(z)) + Math.PI, Math.max(0, Math.min(8, G.sector - 8)));
  startEscorts(G.cv, q.side);
  radio('guard', 'Tally one aircraft carrier, dead ahead!', 'Eight guns, and a deck full of fighters. It’s all yours, Guard Vector One.', 'now');
  announce('Warning: an enemy aircraft carrier is on the water ahead.');
  popText(W / 2, H * 0.2, 'Aircraft carrier ahead!', '#ff5a8a', 2.6);
  tone(70, 110, 1, 'sawtooth', 0.09);
}
/** going down: slowly by the bow and over on its side, burning, till the sea closes over it */
export function sinkFlat(c: Carrier, dt: number, air: boolean) {
  const often = (per: number) => Math.random() < dt * per,
    up = (): V3 => {
      const l = onSkin();
      return [l[0] * 0.7, 18, l[2]];
    },
    dry = (l: V3) => cvWorld(c, l)[1] > c.pp[1];
  c.vy = Math.min(5.2, (c.vy ?? 0) + 0.9 * dt);
  c.p[1] -= c.vy * dt;
  c.tilt = Math.min(0.24, (c.tilt ?? 0) + 0.022 * dt);
  c.list = Math.min(0.42, (c.list ?? 0) + 0.04 * dt);
  for (const [per, r, life, hot] of [[8, 6, 3.4, false], [5, 6, 0.9, true]] as const) {
    if (!often(per)) continue;
    const l = up();
    if (dry(l)) puff(c, l, r + Math.random() * 4, life, hot);
  }
  if (often(1.8)) {
    const l = up();
    if (dry(l)) {
      const w = cvWorld(c, l);
      if (air) blast(...w);
      else if (!S.calm) crunch(0.3, 0.6, 500);
    }
  }
  if (c.ph === 'crash' && c.p[1] < c.pp[1] - 21) {
    c.ph = 'down';
    c.t = 0;
    crunch(0.8, 2, 220);
    tone(60, 24, 2.2, 'sine', 0.25);
    popText(W / 2, H * 0.22, 'Aircraft carrier sunk!', '#ff9a3d', 2.6);
    announce('The aircraft carrier has sunk.');
    return true;
  }
  if (c.p[1] < c.pp[1] - DEEP) c.guns.forEach((g) => (g.gone = 1));
  return false;
}
/** nothing of it left to see */
export const under = (c: Carrier) => c.p[1] < c.pp[1] - DEEP;
