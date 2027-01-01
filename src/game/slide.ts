/* Rockslides in a crevasse: a couple of seconds before you get there, boulders come bouncing down one wall and pile up
   in the middle and on that side of the way. Lean to the other side (hold your aim over there, or an arrow key), roll
   clear, or shoot them apart: each is a rock like any other (Deco), so everything that hits a rock hits these. */
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { rng } from '../level/rng';
import { FALL_T, SLIDE_T } from '../level/slideTime';
import { boom, popText } from '../render/fx';
import { H, W } from '../config';
import { S } from '../settings';
import { G, mode } from '../state';
import type { Deco, Slide } from '../types';
import { radio } from '../ui/radio';
import { hurt } from './combat';
import { hint } from '../ui/hints';

/** the rockslide (or one of Nightfall's beams) you have to get round now, if any of it is in your way, or about to be */
export const slideNow = (): Slide | null =>
  G.af || G.cave || G.boss || mode !== 'play' ? null : (G.L.slides?.find((s) => s.t != null && s.z - G.z > -4 && s.rocks!.some((d) => !d.gone && Math.abs(d.roll ? d.roll.to[0] : d.x) < 4.5)) ?? G.L.rays?.find((s) => s.t != null && !s.past) ?? null);

function start(s: Slide) {
  const r = rng(s.seed);
  s.t = 0;
  /* two in the middle, the rest piled up on the side they came from */
  s.rocks = [0.4, 1.6, 4.6, 5.4, 7.8, 8.6].map((x, i) => {
    const big = 1.9 + r() * 0.8,
      to: [number, number] = [s.s * x, i % 2 ? 0.6 + r() * 1.2 : -3 + r() * 0.8],
      d: Deco = { z: s.z + (i % 3) * 3.5 + r() * 2, x: s.s * (24 + r() * 8), y: 26 + r() * 10, r: big, rock: 1, rk: 1, sl: 1, a: r() * 6, sp: 0, hp: 3 + Math.floor(G.sector / 4), hit: 0 };
    d.roll = { from: [d.x, d.y], to, at: r() * 0.35 };
    return d;
  });
  G.L.deco.push(...s.rocks);
  const way = s.s < 0 ? 'right' : 'left';
  radio('copilot', 'Rockslide!', `Lean ${way}, or blast the rocks apart!`);
  hint('slide', `Aim ${way} and hold to lean clear of the rocks, or shoot them`, `Hold the ${way} of the screen to lean clear of the rocks, or shoot them`, () => Math.abs(G.lean ?? 0) > 3 || !G.L.slides?.some((q) => q.t != null && G.z <= q.z + 40));
  crunch(0.6, 1.8, 300);
  tone(70, 30, 1.6, 'sawtooth', 0.1);
}

export function stepSlides(dt: number, on: boolean) {
  for (const s of G.L.slides ?? []) {
    if (s.t == null) {
      if (on && !G.boss && !G.cave && s.z > G.z && s.z - G.z < G.v * SLIDE_T) start(s);
      continue;
    }
    if (G.z > s.z + 40) continue;
    const was = s.t;
    s.t += dt;
    for (const d of s.rocks!) {
      const q = d.roll;
      if (!q) continue;
      /* down the wall in shrinking bounces, turning over as it comes */
      const k = Math.max(0, Math.min(1, (s.t - q.at) / FALL_T)),
        hop = Math.abs(Math.sin(k * Math.PI * 2.5)) * 7 * (1 - k);
      d.x = q.from[0] + (q.to[0] - q.from[0]) * k;
      d.y = q.from[1] + (q.to[1] - q.from[1]) * k * k + (S.calm ? 0 : hop);
      d.a += dt * 7 * (1 - k);
      if (k === 1) d.roll = undefined;
    }
    if (was < FALL_T && s.t >= FALL_T) {
      crunch(0.5, 0.8, 500);
      if (!S.calm) G.shake = Math.max(G.shake, 0.2);
    }
    if (!on) continue;
    /* flown into one: it bursts, and you take the hit */
    const x = (G.off || 0) + (G.lean || 0) * 4.5;
    for (const d of s.rocks!) {
      if (d.gone || d.past || d.z > G.z + 1.5) continue;
      d.past = 1;
      if (Math.abs(d.x - x) > d.r + 1.4 || Math.abs(d.y - (G.lift || 0)) > d.r + 2.6) continue;
      d.gone = 1;
      boom(W / 2, H / 2, 40, '#ffe9c4', true);
      crunch(0.5, 0.6, 700);
      if (G.inv <= 0 && !(G.pw.inv > 0)) {
        popText(W / 2, H * 0.24, 'Hit by the rockslide', '#ffe9c4', 1.4);
        announce('You flew into the rocks.');
        hurt();
      }
    }
  }
}
