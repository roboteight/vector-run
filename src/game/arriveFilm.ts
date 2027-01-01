/* The short scenes between one world and the next (from Chris). Each is two views: your craft out in space with the world ahead of it, then from
   beside it as it burns down through the air, and in behind it until you're in your seat again, coming down onto the rail.
   - dunes, moon, hive: at the end of each flight after the carrier;
   - home: back from the hive, and down to the sea where the Kraken is;
   - ark: at the far end of the mothership's trench, out over its bow, round, and in toward its open mouth;
   - launch: the War Machine is beaten, and you climb out of the sky to meet Nightfall (the same two views, the other way about).
   With Reduce motion on, each is two still views. (Drawn by render/arriveFilm.ts.) */
import { crunch, tone } from '../audio/sfx';
import { ease } from '../level/track';
import { S } from '../settings';
import type { V3 } from '../types';
import { vr } from '../vr/flag';
import { BORDER } from './bossShape';
import { type Cut, type Film, roll } from './strikeCut';

export type Leg = 'dunes' | 'moon' | 'hive' | 'home' | 'launch' | 'ark';
/** the scene on the way into a sector, if it has one (n: which boss's sector it is) */
export const legTo = (n: number): Leg | null => (n > BORDER.length ? null : ({ devourer: 'dunes', icebreaker: 'moon', hivequeen: 'hive', kraken: 'home', nightfall: 'launch', matriarch: 'ark' } as Record<string, Leg>)[BORDER[n - 1]] ?? null);

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  E = (a: number, b: number, t: number) => ease(clamp((t - a) / (b - a))),
  mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** when the first view gives way to the second, and how long it all is */
export const SWAP = 3.7,
  LEN = 9;
const STILL = [2, 6.1];
export const legTime = (c: Cut) => (S.calm ? STILL[+(c.t > 2.6)] : c.t);
/** out in space or down in the air, which comes first */
export const inSpace = (c: Cut) => c.leg === 'ark' || (c.leg === 'launch') !== legTime(c) < SWAP;
/** how far through the view you're in: 0 to 1 */
export const through = (c: Cut) => { const t = legTime(c); return t < SWAP ? t / SWAP : (t - SWAP) / (LEN - SWAP); };
/** where the world's middle is in the first view */
export const WORLD: V3 = [40, -60, 1050];
/** your craft: where it is, which way it's going (up is positive) and how it leans */
/* over the mothership's bow, whose mouth is at the middle of it all and faces -z: one unbroken line, out along the ship and well clear of it, a
   half circle, and dead straight at the mouth (from Chris: it has to look like the way in) */
const LOOP = 75,
  OUT = -800,
  OFF: [V3, V3, V3, V3] = [[0, 132, 330], [0, 132, -160], [LOOP * 2, 96, -440], [LOOP * 2, 78, OUT]],
  END = -600;
/** a point along it, 0 to 1 */
function along(u: number): V3 {
  const A = 1150,
    B = Math.PI * LOOP,
    d = u * (A + B + (END - OUT));
  if (d < A) {
    const k = d / A,
      i = 1 - k,
      w = [i * i * i, 3 * i * i * k, 3 * i * k * k, k * k * k];
    return [0, 1, 2].map((x) => OFF.reduce((t, p, n) => t + p[x] * w[n], 0)) as V3;
  }
  const a = Math.min(1, (d - A) / B),
    y = mix(78, 0, E(0, 1.12, (d - A) / B));
  if (a < 1) return [LOOP + LOOP * Math.cos(a * Math.PI), y, OUT - LOOP * Math.sin(a * Math.PI)];
  return [0, y, OUT + d - A - B];
}
/** how far along: quick out over the bow, easing off for the turn */
const gone = (c: Cut) => (legTime(c) < SWAP ? 0.54 * through(c) : mix(0.54, 1, through(c)));
const heads = (u: number) => {
  const a = along(Math.max(0, u - 0.004)),
    b = along(Math.min(1, u + 0.004)),
    h = Math.atan2(b[0] - a[0], b[2] - a[2]);
  return { h: h < 0 ? h + 2 * Math.PI : h, up: Math.atan2(b[1] - a[1], Math.hypot(b[0] - a[0], b[2] - a[2])) };
};
/** which way your craft is heading */
export const turnTo = (c: Cut) => heads(gone(c)).h;
function rounds(c: Cut): { p: V3; pitch: number; roll: number } {
  const u = gone(c),
    bend = (v: number) => { const d = heads(Math.min(0.99, v + 0.03)).h - heads(Math.max(0.01, v - 0.03)).h; return Math.atan2(Math.sin(d), Math.cos(d)); };
  return { p: along(u), pitch: heads(u).up, roll: clamp(bend(u) * 1.25, -1, 1) };
}
export function craftAt(c: Cut): { p: V3; pitch: number; roll: number } {
  if (c.leg === 'ark') return rounds(c);
  const k = through(c);
  if (inSpace(c)) {
    if (c.leg === 'launch') return { p: [mix(60, 6, E(0, 1, k)), mix(-120, 0, E(0, 0.9, k)), mix(-40, 330, k * k * 0.6 + k * 0.4)], pitch: 0.3 * (1 - k), roll: 0.35 * Math.sin(k * 3) };
    return { p: [mix(-13, 22, E(0, 1, k)), mix(7, -26, E(0, 1, k)), mix(-24, 420, k ** 1.7)], pitch: -0.12 * E(0.1, 0.8, k), roll: -0.4 * Math.sin(Math.PI * E(0, 0.8, k)) };
  }
  if (c.leg === 'launch') return { p: [0, 0, 0], pitch: 0.16 + 0.4 * E(0.05, 0.7, k), roll: 0.06 * Math.sin(k * 9) };
  return { p: [0, 0, 0], pitch: -0.42 + 0.3 * E(0.55, 1, k), roll: S.calm ? 0 : 0.05 * Math.sin(k * 31) * (1 - k) };
}
/** (in the air) how high over the ground it is, how thick the air has got, and how hot it's burning */
export const height = (c: Cut) => (c.leg === 'launch' ? mix(50, 560, through(c) ** 1.8) : mix(430, 74, E(0, 1, through(c))));
export const air = (c: Cut) => (c.leg === 'launch' ? 1 - E(0.35, 1, through(c)) : E(0.02, 0.62, through(c)));
export const burning = (c: Cut) => (c.leg === 'launch' ? 0 : E(0.02, 0.2, through(c)) * (1 - E(0.5, 0.78, through(c))));

const NAMES: Record<Leg, [string, string, string]> = {
  dunes: ['Down through the dust', 'The Dune sea', 'A desert on an asteroid. The carrier went in here'],
  moon: ['Down through the ice haze', 'The Frozen moon', 'The carrier is running for the ice'],
  hive: ['Down onto the hive’s planet', 'The Hive city', 'Where the firing key can be armed'],
  home: ['Down through the clouds', 'Home', 'The Kraken already has the key'],
  ark: ['Round the bow', 'The Ark Citadel', 'In through its mouth'],
  launch: ['Leaving home', 'Into orbit', 'Nightfall has to come down'],
};
const SAID: Record<Leg, string> = {
  dunes: 'Your craft leaves space, burns down through the dust round a desert asteroid, and levels out over the dunes.',
  moon: 'Your craft leaves space, burns down through the thin air of the frozen moon, and levels out over the ice.',
  hive: 'Your craft leaves space and burns down toward a planet overgrown with bone towers, and levels out over the hive.',
  home: 'Your craft leaves space above your home planet, burns down through the sky, and levels out over the sea.',
  ark: 'Your craft shoots out over the bow of the mothership, banks hard round, and lines up on its open mouth.',
  launch: 'Your craft climbs away from the ground until the sky turns black, and comes out into orbit.',
};
export function looking(p: V3, q: V3) {
  const dx = q[0] - p[0],
    dz = q[2] - p[2];
  return { x: p[0], y: p[1], z: p[2], yaw: Math.atan2(dx, dz), pitch: vr.on ? 0 : clamp(Math.atan2(q[1] - p[1], Math.hypot(dx, dz)), -1.1, 1.1) };
}
const film = (leg: Leg): Film => ({
  k: 'arrive',
  len: () => (S.calm ? 5.6 : LEN),
  dips: () => [S.calm ? 2.6 : SWAP],
  cam(c) {
    const k = through(c),
      q = craftAt(c).p;
    if (leg === 'ark') {
      /* (from out ahead of its bow, as you come over the top and past; then from beyond the turn, with the mouth in the distance, and in behind you) */
      if (legTime(c) < SWAP) return looking([mix(-70, 0, k), mix(190, 120, k), mix(-430, -800, k)], [mix(q[0], 0, 0.4), mix(q[1], 40, 0.4), mix(q[2], 0, 0.4)]);
      const g = E(0.5, 1, k),
        back = vr.on ? 17 : 3;
      return looking([mix(66, 0, g), mix(64, q[1] + 1.6, g), mix(-1000, q[2] - back, g)], [mix(q[0] * 0.8, 0, g), mix(q[1] * 0.5 - 14, 0, g), 0]);
    }
    if (inSpace(c)) {
      if (leg === 'launch') return looking([mix(-34, -10, k), mix(16, 9, k), mix(-90, -30, k)], [mix(q[0], 24, 0.5), mix(q[1], 18, 0.3 + 0.4 * k) + 72, q[2] + 200]);
      return looking([mix(-4, 8, k), mix(4, 12, k), mix(-62, -20, k)], [mix(q[0], WORLD[0], 0.35), mix(q[1], WORLD[1], 0.35), mix(q[2] + 60, WORLD[2], 0.35)]);
    }
    /* from beside its nose, round behind it, and in */
    const a = leg === 'launch' ? mix(2.3, 3.0, E(0, 0.9, k)) : mix(0.75, Math.PI, E(0.12, 0.72, k)),
      d = leg === 'launch' ? mix(26, 40, k) : mix(29, vr.on ? 17 : 3, E(0.6, 1, k)),
      y = leg === 'launch' ? mix(3, -5, k) : mix(4, 1.6, E(0.6, 1, k)) + 4 * Math.sin(Math.PI * E(0.2, 0.9, k));
    return looking([Math.sin(a) * d, y, Math.cos(a) * d], [0, mix(0, -3, E(0.6, 1, k)), mix(0, 14, E(0.5, 0.9, k))]);
  },
  words(c) {
    const a = S.calm ? 3.1 : SWAP + 0.9,
      b = S.calm ? 5.3 : LEN - 0.9,
      [as, who, more] = NAMES[leg];
    return c.t < a || c.t > b ? null : { as, who, more, k: Math.min(1, (c.t - a) / 0.5, (b - c.t) / 0.4) };
  },
  step(c, was) {
    c.leg = leg;
    const hit = (t: number) => (t === 0.02 || !S.calm) && was < t && c.t >= t;
    if (hit(0.02)) tone(70, 150, 2.6, 'sine', 0.1);
    if (hit(SWAP + 0.1)) leg === 'launch' ? tone(60, 240, 4, 'sawtooth', 0.06) : leg === 'ark' ? tone(90, 160, 3.4, 'sawtooth', 0.05) : (crunch(0.55, 3.6, 420), tone(150, 48, 4, 'sawtooth', 0.05));
  },
  done: () => {},
});
/** play it, over the start of the sector it leads into; nothing happens if there isn't one */
export function arrive(leg: Leg | null) {
  if (leg) roll({ ...film(leg), back: air0 }, [0, 0, 0], SAID[leg]);
}
/** how much of the sky's own colour there is, over the black of space */
const air0 = (c: Cut) => (inSpace(c) ? 0 : air(c));
