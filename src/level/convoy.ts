/* Where you catch up with a supply convoy (game/convoy.ts): a long enough run of ground to drive on, with nothing else
   big going on: open country, or down a city's avenue. Its road is picked before anything else is laid out, so the rest
   keeps clear of it (busy). */
import type { Biome, Level } from '../types';
import { rng } from './rng';
import { broken, spdOf } from './rules';
import { FL, floorOf, zoneAt } from './track';
import { fights } from './battleRoom';

/** the shortest and longest it lasts, in seconds */
const LEAST = 10,
  MOST = 20;
/** how far ahead of you the front of the column drives */
const COLUMN = 110;
const ROAD: Biome[] = ['field', 'hall', 'canyon', 'city', 'road'];

/** whether p to q touches a convoy's road */
export const onConvoy = (L: Level, p: number, q: number) => !!L.convoy && q > L.convoy.z - 40 && p < L.convoy.end + COLUMN + 20;

export function reserveConvoy(L: Level, seed: number, n: number): Level['convoy'] {
  const v = spdOf(n),
    r = rng(seed + n * 7919 + 2626);
  /* (from sector 3, in about two sectors in three that have the room) */
  if (n < 3 || r() > 0.67) return undefined;
  const clear = (z: number) =>
      ROAD.includes(zoneAt(L, z)) &&
      !fights(L, z, z) &&
      !L.hops?.some((h) => z > h.z - v * 3 && z < h.z + h.len + 60) &&
      !L.forks.some((f) => z > f.zc - 40 && z < f.zc + FL + 20),
    runs: [number, number][] = [];
  let a = -1;
  for (let z = Math.round(v * 8); z < L.len - 150; z += 10) {
    /* (never up or down a step between one kind of ground and the next) */
    const step = a >= 0 && Math.abs(floorOf(zoneAt(L, z)) - floorOf(zoneAt(L, a))) > 2;
    if (clear(z) && z < L.len - 170 && !step) {
      if (a < 0) a = z;
    } else if (a >= 0) {
      if (z - a - COLUMN >= v * LEAST) runs.push([a, z - COLUMN]);
      a = -1;
    }
  }
  if (!runs.length) return undefined;
  const [a0, b0] = runs[Math.floor(r() * runs.length)],
    T = Math.min(b0 - a0, v * (LEAST + r() * (MOST - LEAST))),
    z = Math.round(a0 + r() * (b0 - a0 - T));
  return { z, end: Math.round(z + T) };
}

/** everything else is in place: call it off if something got in its way after all, and clear other ground units off its
    road where the sector can spare them */
export function settleConvoy(L: Level, n: number) {
  const c = L.convoy;
  if (!c) return;
  const hit = (p: number, q: number) => q > c.z && p < c.end + COLUMN;
  if (
    L.gates.some((g) => hit(g.z - 20, g.z + 10)) ||
    L.towers.some((t) => hit(t.z - 20, t.z + t.d)) ||
    L.carriers.some((q) => hit(q - 20, q + spdOf(n) * 4)) ||
    L.secrets.some((q) => q.to > c.z - 20 && q.to < c.end) ||
    (L.reward && hit(L.reward.z, L.reward.end))
  ) {
    L.convoy = undefined;
    return;
  }
  const waves = L.waves;
  L.waves = waves.filter((w) => !(['jeep', 'apc', 'tank', 'heavy'].includes(w.type) && hit(w.z - 60, w.z + 40)));
  if (L.waves.length < waves.length && broken(L, n).length) L.waves = waves;
}
