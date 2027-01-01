/* The Hive city: catching the carrier with the firing key. It's flying low over the city ahead of you, its guns empty, and its whole hull can be
   shot. However you do, it comes down beside the way (that never holds you up): sooner if you're quick. But the key has already gone. */
import { mark } from './goals';
import { crunch, tone } from '../audio/sfx';
import { H, W } from '../config';
import { announce } from '../dom';
import { dX, groundAt, X, Y } from '../level/track';
import { popText } from '../render/fx';
import { S } from '../settings';
import { G } from '../state';
import type { Carrier, V3 } from '../types';
import { radio } from '../ui/radio';
import { onSkin, puff, shotDown } from './carrier';
import { cvWorld, makeThief } from './carrierShape';

/** how far ahead it keeps, how high, how much it takes, and how far to the side it comes down */
const AHEAD = 285,
  UP = 34,
  HULL = 270,
  SIDE = 68,
  FALL = 3.4;
/** what's said once its hull gives way (carrier.ts asks) */
export const chased = () => !!G.L.hive && !G.af;

export function stepChase(dt: number, on: boolean) {
  const h = G.L.hive;
  if (!h || G.boss || G.af) return;
  if (!h.met) {
    if (!on || G.z < h.cv || G.z > h.end - G.v * 6) return;
    h.met = 1;
    const z = G.z + AHEAD + 260;
    G.cv = makeThief([X(z), Y(z) + UP + 60, z], Math.atan(dX(z)));
    G.cv.hull = { cg: 1, kind: 'hull', l: [0, 3, 0], hp: HULL, max: HULL, fire: 0, yw: 0, hit: 0, sx: null };
    radio('copilot', 'There’s the carrier that stole our key!', 'It’s got no fighters left to launch. No dogfight: shoot it down from here!');
    announce('The carrier that stole the firing key is just ahead, low over the city. It has no fighters left, so there is no dogfight: shoot its hull from here.');
    popText(W / 2, H * 0.22, 'The key thief! Shoot it down from here', '#ffd23d', 2.6);
    tone(90, 60, 1.2, 'sawtooth', 0.1);
    return;
  }
  const c = G.cv;
  if (!c || h.down) return;
  for (const p of c.puffs!) {
    p.t += dt;
    for (let i = 0; i < 3; i++) p.p[i] += p.v[i] * dt;
    p.r += dt * (p.hot ? 3 : 3.5);
  }
  c.puffs = c.puffs!.filter((p) => p.t < p.life);
  if (c.ph === 'pull') {
    const hurt = 1 - c.hull!.hp / c.hull!.max,
      z = c.p[2] + (G.z + AHEAD - c.p[2]) * Math.min(1, dt * 0.9) + G.v * dt * 0.1,
      /* (the more of its hull is gone, the harder it throws itself about to lose you: wide across the city, up over the towers and down among them) */
      wild = c.hull!.hp < c.hull!.max * 0.33 ? 2 : c.hull!.hp < c.hull!.max * 0.67 ? 1 : 0;
    if (!S.calm) h.sw = (h.sw ?? 0) + dt * (0.55 + wild * 0.14);
    const w = h.sw ?? 0,
      sway = Math.sin(w) * (18 + wild * 9),
      lift = Math.sin(w * 1.6) * (6 + wild * 5);
    if (wild > (h.wild ?? 0)) {
      h.wild = wild;
      radio('copilot', wild === 1 ? 'It’s hurt, and it knows we’re here!' : 'One more push! It’s coming apart!', wild === 1 ? 'It’s trying to shake us. Stay on it!' : 'Don’t let it reach the far side of the city.');
      popText(W / 2, H * 0.24, wild === 1 ? 'Hull breached: stay on it' : 'Nearly down', '#ffd23d', 1.8);
      announce(wild === 1 ? 'The carrier’s hull is breached. A third of it is gone.' : 'The carrier is nearly down.');
      for (let i = 0; i < 6; i++) puff(c, onSkin(0.5), 3 + Math.random() * 2.5, 1.1, i % 2 === 0);
      crunch(0.7, 1.2, 420);
    }
    c.t = Math.max(0, 25 - (h.end - G.z) / Math.max(1, G.v));
    c.p = [X(z) + sway, c.p[1] + (Y(z) + UP + lift - c.p[1]) * Math.min(1, dt * 1.2), z];
    c.yaw = Math.atan(dX(z));
    c.list = Math.cos(w) * (0.1 + wild * 0.06);
    if (Math.random() < dt * (1 + hurt * 9)) puff(c, onSkin(0.5), 3 + hurt * 2.5, 1.3);
    if (hurt > 0.4 && Math.random() < dt * 3 * hurt) puff(c, onSkin(0.5), 5, 0.8, true);
    /* (you didn't finish it: it has been leaking all the way from home, and it goes in by itself) */
    if (G.z > h.end) {
      G.score -= 3000;
      shotDown(c);
    }
    return;
  }
  if (c.ph !== 'crash') return;
  /* down it comes, off to the side you can see it best, and ahead of you */
  const u = Math.min(1, c.t / FALL),
    side = h.side,
    z = (h.z1 ??= c.p[2] + G.v * FALL * 0.75),
    g = Y(z) + groundAt(z);
  h.from ??= [...c.p];
  c.p = [h.from[0] + (X(z) + side * SIDE - h.from[0]) * (u * (2 - u)), h.from[1] + (g + 13 - h.from[1]) * u * u, h.from[2] + (z - h.from[2]) * (u * (1.6 - 0.6 * u))];
  c.tilt = 0.2 * u;
  c.list = side * 0.24 * u;
  if (Math.random() < dt * 14) puff(c, onSkin(0.5), 8 + Math.random() * 6, 3);
  if (Math.random() < dt * 5) puff(c, onSkin(0.5), 7, 0.9, true);
  if (u < 1) return;
  h.down = 1;
  if (c.hull!.hp <= 0) mark('key');
  const w: Carrier = { ...c, ph: 'down', t: 0, hull: undefined, yaw: Math.atan(dX(z)) + side * 0.4, tilt: 0.12, list: side * 0.2 };
  w.p = [X(z) + side * SIDE, 0, z];
  w.p[1] = g - (cvWorld(w, [0, -14, 40])[1] - w.p[1]) - 4;
  for (let i = 0; i < 12; i++) puff(w, onSkin(0.5) as V3, 9 + Math.random() * 8, 4 + Math.random() * 3, i % 4 === 0);
  G.wrk = { c: w, t: 0, told: 1 };
  G.cv = null;
  crunch(0.9, 2, 280);
  tone(70, 24, 2, 'sine', 0.26);
  if (!S.calm) G.shake = Math.max(G.shake, 0.35);
  radio('copilot', 'It’s down! Scanning the wreck. Negative. No, no. The key’s not on it!', 'The hive’s armed it and sent it back to our home. They’re taking it to the Kraken!');
  announce('The carrier has crashed, but the firing key isn’t aboard. It has already been sent back to your home planet. The way out is at the far end of the city.');
}
