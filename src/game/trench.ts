/* The run down the mothership's back (level/trench.ts): its wall guns, and what's said on the way */
import { mark } from './goals';
import { T as TROPHY } from './trophies';
import { boom, popText } from '../render/fx';
import { crunch, tone } from '../audio/sfx';
import { H, W } from '../config';
import { announce } from '../dom';
import { X, Y } from '../level/track';
import { G } from '../state';
import type { CityBit, V3 } from '../types';
import { radio } from '../ui/radio';
import { maxShots, shootAt } from './combat';

const LINES = [
  ['There’s its tail! It’s turned its back on us.', 'Then we go in over the top. The way in’s at the other end.', 'The mothership is ahead, facing away from you, its engines burning. A trench runs along its back.'],
  ['We’re in! There are guns all down these walls!', 'Stay low, and take them out as they come.', 'You’re in the trench. Guns on both walls are firing at you.'],
  ['That’s its command tower, right across the trench.', 'We’re going under it. Give them something to look at!', 'The mothership’s command tower stands over the trench ahead. You fly beneath it.'],
  ['There’s the nose! Hang on, we’re coming about!', 'Straight round, and in through its mouth.', 'The end of the trench is ahead, and the bow of the mothership.'],
] as const;

export const trenchTargets = (): CityBit[] => (G.L.pas?.tr?.guns ?? []).filter((g) => !g.gone && g.sx != null);
/** the end of a gun's barrel, which follows you */
export const muzzle = (g: CityBit): V3 => [X(g.z) + g.x - Math.sign(g.x) * 1.6, Y(g.z) + g.y, g.z - 3.4];

export function stepTrench(dt: number, on: boolean) {
  const P = G.L.pas,
    T = P?.tr;
  if (!P || !T) return;
  const v = Math.max(1, G.v),
    WHEN = [v * 1.2, T.z0 + v * 0.4, T.tw - v * 4.2, T.z1 - v * 3.2];
  let k = P.said ?? 0;
  if (on && k < WHEN.length && G.z > WHEN[k]) {
    while (k + 1 < WHEN.length && G.z > WHEN[k + 1]) k++;
    P.said = k + 1;
    const [a, b, say] = LINES[k];
    radio('copilot', a, b, true);
    announce(say);
    if (k === 1) popText(W / 2, H * 0.22, 'The trench', '#ff3358', 2.2);
  }
  for (const g of T.guns) {
    const dz = g.z - G.z;
    if (dz < 2 || dz > 330) g.sx = null;
    g.hit = Math.max(0, g.hit - dt);
    g.mf = Math.max(0, (g.mf ?? 0) - dt);
    if (!on || g.gone || dz < 50 || dz > 230) continue;
    g.t -= dt;
    if (g.t > 0) continue;
    g.t = 2.6;
    if (G.bul.filter((b) => !b.gone && !b.dec).length >= maxShots()) continue;
    g.mf = 0.12;
    shootAt(muzzle(g), (Math.random() - 0.5) * 4);
  }
}
export function trenchGunDown(g: CityBit) {
  g.gone = 1;
  g.fall = 0;
  mark('trench');
  TROPHY.trench(G.L.pas?.tr?.guns.length ?? Infinity);
  G.score += 150;
  boom(g.sx ?? W / 2, g.sy ?? H / 2, 34, '#ff7a1a', true);
  popText(g.sx ?? W / 2, (g.sy ?? H / 2) - 14, '+150', '#fff3e6');
  crunch(0.5, 0.7, 700);
  tone(200, 60, 0.3, 'sawtooth', 0.08);
}
