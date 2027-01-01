/* Nightfall's ranging shots on the way to the War Machine (the story, from Chris: the key is inside it, and it's finding its range). A full strike needs a
   full charge and a signal held on you, and there's no living through one (kraken.ts, warOpen.ts); these are quick, thin and barely charged, and cost a
   shield. A ring of gold light closes on the ground ahead, to one side of the way; just before you get there the beam stabs down inside it, and is gone.
   Lean to the other side (hold your aim over there, or an arrow key), just as with a rockslide (slide.ts), or barrel roll through. Where they are:
   level/rays.ts */
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { H, W } from '../config';
import { X, Y } from '../level/track';
import { popText } from '../render/fx';
import { S } from '../settings';
import { G } from '../state';
import { hint } from '../ui/hints';
import { radio } from '../ui/radio';
import { blastAt } from './blast';
import { hurt, rolling } from './combat';
import { floor } from './groundShape';

/** the ring shows this long before you get there, and the beam comes down this long before you do */
const SEEN = 3.6,
  EARLY = 0.5;
/** how long the burst lasts, how wide it is, and how far to the side */
export const BURST = 1,
  RAY_R = 3.3,
  RAY_X = 3.5;
/** the foot of one */
export const rayFoot = (s: { z: number; s: number }) => [X(s.z) + s.s * RAY_X, Y(s.z) + floor(s.z), s.z] as const;

export function stepRays(dt: number, on: boolean) {
  const L = G.L.rays;
  if (!L) return;
  /* what they're flying into, once the sector's under way */
  if (on && !G.rayT && G.z > G.v * 4 && L.some((s) => s.z > G.z)) {
    G.rayT = 1;
    if (!G.endless) radio('base', 'They’ve got the key working, and it’s inside the War Machine. Those are only ranging shots.', 'If Nightfall gets a full charge, nobody’s coming home.');
  }
  for (const s of L) {
    if (s.t == null) {
      if (!on || G.boss || G.cave || s.z < G.z || s.z - G.z > G.v * SEEN) continue;
      s.t = 0;
      const way = s.s < 0 ? 'right' : 'left';
      if (s === L[0]) radio('copilot', 'Light on the ground! That’s Nightfall!', 'Get clear before it fires!', 'now');
      popText(W / 2, H * 0.2, 'Ranging shot!', '#ffe08a', 1.5);
      announce(`A ranging shot from Nightfall is about to hit the ground ahead. Lean ${way}, or barrel roll.`);
      hint('ray', `Aim ${way} and hold to lean clear of the beam, or barrel roll`, `Hold the ${way} of the screen to lean clear of the beam, or barrel roll`, () => Math.abs(G.lean ?? 0) > 3 || !G.L.rays?.some((q) => q.t != null && q.z > G.z));
      tone(1300, 500, 1.7, 'sine', 0.05);
      continue;
    }
    if (G.z > s.z + 60) continue;
    s.t += dt;
    if (s.lit != null) s.lit += dt;
    else if (s.z - G.z < G.v * EARLY) {
      s.lit = 0;
      const [x, y, z] = rayFoot(s);
      blastAt(x, y + 1, z, 5);
      tone(1500, 60, 1, 'sawtooth', 0.09);
      crunch(0.7, 1.6, 420);
      if (!S.calm) G.shake = Math.max(G.shake, 0.25);
    }
    if (!on || s.past || s.z > G.z + 1.5) continue;
    s.past = 1;
    const x = (G.off || 0) + (G.lean || 0) * 4.5,
      clear = rolling() || Math.abs(s.s * RAY_X - x) > RAY_R + 0.8;
    if (clear) announce('Clear of the beam.');
    else if (G.inv <= 0 && !(G.pw.inv > 0)) {
      popText(W / 2, H * 0.24, 'Hit by a ranging shot', '#ff3358', 1.4);
      announce('You flew through Nightfall’s ranging shot.');
      hurt();
    }
    if (s === L[0]) radio('copilot', 'That’s our own weapon.', 'Look what it did.');
  }
}
