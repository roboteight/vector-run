/* Leaving one world for the next (from Chris): what you see before each flight. Three views: your craft climbing out of the sky after the carrier;
   the world you've left falling away behind you both; and what's ahead, the asteroids, and the far worlds beyond them. Then you're in your seat, and
   flying it (level/passage.ts). With Reduce motion on, three still views. (Drawn by render/departFilm.ts.) */
import { crunch, tone } from '../audio/sfx';
import { ease } from '../level/track';
import type { PassTo } from '../level/passage';
import { S } from '../settings';
import type { V3 } from '../types';
import { type Leg, looking } from './arriveFilm';
import { type Cut, type Film, roll } from './strikeCut';

/** the world each flight leaves, as the arrival scenes know them (launch: our own) */
export const FROM: Record<PassTo, Leg> = { dunes: 'launch', moon: 'dunes', hive: 'moon', home: 'hive', ark: 'launch' };
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  E = (a: number, b: number, t: number) => ease(clamp((t - a) / (b - a))),
  mix = (a: number, b: number, k: number) => a + (b - a) * k,
  /** when each view starts, and the end; with Reduce motion on, how long each still is and which moment it shows */
  AT = [0, 3.1, 7.2, 11.2],
  HOLD = 2.2,
  STILL = [1.9, 5.2, 9];
export const outTime = (c: Cut) => (S.calm ? STILL[Math.min(2, Math.floor(c.t / HOLD))] : c.t);
/** which view it is, and how far through it: 0 to 1 */
export function view(c: Cut): [number, number] {
  const t = outTime(c),
    i = t < AT[1] ? 0 : t < AT[2] ? 1 : 2;
  return [i, clamp((t - AT[i]) / (AT[i + 1] - AT[i]))];
}
/** where the world behind you is, in the second view, and the one you're bound for, in the third */
export const BEHIND: V3 = [150, -40, 1080],
  AHEAD: V3 = [20, -10, 1500];
/** your craft, and the carrier it's after: where each is, and how it leans (in the second view they come toward you) */
export function outCraft(c: Cut): { p: V3; pitch: number; roll: number } {
  const [i, k] = view(c),
    q = k * (0.55 + 0.45 * k);
  if (i === 0) return { p: [0, 0, 0], pitch: 0.16 + 0.42 * E(0.05, 0.75, k), roll: 0.06 * Math.sin(k * 9) };
  if (i === 1) return { p: [mix(64, 7, q), mix(-26, -5, q), mix(520, -14, q)], pitch: 0.04, roll: -0.3 * Math.sin(Math.PI * k) };
  return { p: [mix(-5, 9, E(0, 1, k)), mix(-3.5, -1, k), mix(17, 150, k ** 1.7)], pitch: 0.02, roll: -0.35 * Math.sin(Math.PI * E(0.1, 0.9, k)) };
}
export function outCarrier(c: Cut): V3 {
  const [i, k] = view(c);
  if (i === 0) return [mix(70, 40, k), mix(100, 190, k), mix(330, 520, k)];
  if (i === 1) return [mix(-10, -90, k), mix(2, 34, k), mix(420, -260, k)];
  return [mix(70, 34, k), mix(24, 12, k), mix(330, 640, k)];
}
/** (climbing) how high it is, and how much air is left round it */
export const outHeight = (c: Cut) => mix(46, 620, view(c)[1] ** 1.8);
const air = (c: Cut) => { const [i, k] = view(c); return i ? 0 : 1 - E(0.35, 1, k); };

/** (every flight but the last: the mothership is right behind Nightfall, so there's nowhere to leave) */
type Away = Exclude<PassTo, 'ark'>;
const NAMES: Record<Away, [string, string, string]> = {
  dunes: ['Leaving home', 'Into space', 'After the carrier, and the firing key'],
  moon: ['Leaving the Dune sea', 'On to the Frozen moon', 'The carrier is running again'],
  hive: ['Leaving the Frozen moon', 'On to the hive’s planet', 'It’s taking the key home'],
  home: ['Leaving the hive', 'The way home', 'The Kraken has the key, and it’s a long way back'],
};
const SAID: Record<Away, string> = {
  dunes: 'Your craft climbs after the carrier until the sky turns black. Home falls away behind you. Ahead are asteroids, a desert world, an ice moon, and a strange planet far beyond.',
  moon: 'Your craft climbs away from the desert after the carrier. The desert asteroid falls away behind you. Ahead are more asteroids, the ice moon, and the strange planet beyond it.',
  hive: 'Your craft climbs away from the ice after the carrier. The moon falls away behind you. Ahead, past the asteroids, is a planet overgrown with bone.',
  home: 'Your craft climbs away from the towers of the hive. Its planet falls away behind you. Ahead, past the asteroids, is home.',
};
const film = (to: Away): Film => ({
  k: 'arrive',
  back: air,
  len: () => (S.calm ? HOLD * 3 : AT[3]),
  dips: () => (S.calm ? [HOLD, HOLD * 2] : [AT[1], AT[2]]),
  cam(c) {
    const [i, k] = view(c),
      q = outCraft(c).p;
    if (i === 0) {
      const a = mix(2.25, 2.95, E(0, 0.95, k)),
        d = mix(24, 38, k);
      return looking([Math.sin(a) * d, mix(3, -6, k), Math.cos(a) * d], [0, mix(0, 6, k), 0]);
    }
    /* (they go by close on your left, and over you) */
    if (i === 1) return looking([mix(-16, -8, k), mix(6, 3, k), mix(-70, -46, k)], [mix(q[0], BEHIND[0], 0.6), mix(q[1], BEHIND[1], 0.45), 900]);
    return looking([mix(3, 0, k), mix(4, 6, k), mix(-14, 30, E(0, 1, k))], [16, 130, 1500]);
  },
  words(c) {
    const a = S.calm ? HOLD * 2 + 0.3 : AT[2] + 0.5,
      b = S.calm ? HOLD * 3 - 0.2 : AT[3] - 0.5,
      [as, who, more] = NAMES[to];
    return c.t < a || c.t > b ? null : { as, who, more, k: Math.min(1, (c.t - a) / 0.5, (b - c.t) / 0.4) };
  },
  step(c, was) {
    c.out = to;
    const hit = (t: number) => (t === 0.02 || !S.calm) && was < t && c.t >= t;
    if (hit(0.02)) tone(60, 230, 3.2, 'sawtooth', 0.08), crunch(0.5, 2.8, 320);
    if (hit(AT[1] + 1.7)) tone(130, 46, 2.4, 'sawtooth', 0.07), crunch(0.4, 1.9, 260);
    if (hit(AT[2] + 0.1)) tone(90, 180, 3, 'sine', 0.08);
  },
  done: () => {},
});
/** play it, over the start of the flight */
export function depart(to: PassTo) {
  if (to === 'ark') return;
  roll(film(to), [0, 0, 0], SAID[to]);
}
