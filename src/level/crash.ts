/* Where an airliner comes down over a city (game/crash.ts): once in a whole run, in one of the first two big cities, and now and then a second
   time on the way round again. The sector is planned round it, the way it is round a battle: a stretch of one straight avenue with nothing else
   going on, lined with tall buildings where it hits, for it to bring down. */
import type { Level } from '../types';
import { rng } from './rng';

/** seconds from the first call to its hitting the ground, and how far ahead of you that is */
export const FALL_T = 9;
export const aheadOf = (v: number) => Math.min(190, Math.max(115, v * 2.3));
/** how far it slides, and how far either side of that everything comes down */
export const SLIDE = 45;
const BEFORE = 30,
  BEYOND = 80;

/** the sectors it happens in, in this run */
export function crashSectors(seed: number): number[] {
  const r = rng(seed + 4242),
    out = [r() < 0.5 ? 5 : 7];
  if (r() < 0.5) out.push(r() < 0.5 ? 18 : 20);
  return out;
}
/** plan one that starts at z, at speed v */
export function crashAt(z: number, v: number, side: number): NonNullable<Level['crash']> {
  const hit = Math.round(z + v * FALL_T + aheadOf(v)),
    end = hit + SLIDE + BEYOND;
  return { z, end, open: end, pass: 1, side, hit };
}
/** does any of this lie in its stretch? */
export const inCrash = (L: Level, a: number, b = a) => !!L.crash && b > L.crash.z - 20 && a < L.crash.end + 20;
/** and among the buildings it brings down? */
export const inRuins = (L: Level, z: number) => !!L.crash && z > L.crash.hit - BEFORE && z < L.crash.end;
