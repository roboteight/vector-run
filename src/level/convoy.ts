/* Where you catch up with a supply convoy (game/convoy.ts): a long enough run of ground to drive on, with nothing else
   big going on: open country, or down a city's avenue. Its road is picked before anything else is laid out, so the rest
   keeps clear of it (busy). */
import type { Biome, Level } from '../types';
import { rng } from './rng';
import { broken, isDry, spdOf } from './rules';
import { FL, floorOf, zoneAt } from './track';
import { fights } from './battleRoom';
import { isCity, trailX } from './city';

/** the shortest and longest it lasts, in seconds */
const LEAST = 10,
  MOST = 20;
/** how far ahead of you the front of the column drives */
const COLUMN = 110;
const ROAD: Biome[] = ['field', 'hall', 'canyon', 'city', 'road'];

/** whether p to q touches a convoy's road */
export const onConvoy = (L: Level, p: number, q: number) => !!L.convoy && q > L.convoy.z - 40 && p < L.convoy.end + COLUMN + 20;

/** whether this sector has one: about two in three do, whichever sector it is. (Sector 3 is short, slow and full, with no
    room for one as well as the train you overtake: one time in three it has the convoy instead) */
export const convoyIn = (seed: number, n: number) => rng(seed + n * 7919 + 2727)() < (n === 3 ? 0.34 : 0.67);

/** whether the convoy is one of your own instead, to be seen over a suspension bridge: about every other time, from sector 4 (never in a city sector) */
export const bridgeIn = (seed: number, n: number) => n >= 4 && !isCity(n) && !isDry(n) && convoyIn(seed, n) && rng(seed + n * 7919 + 2828)() < 0.6;
/** seconds over the bridge, and when you come to each blockade */
const CROSS = 15,
  BLOCKS = [5.5, 9.3, 13];

export function reserveConvoy(L: Level, seed: number, n: number): Level['convoy'] {
  const v = spdOf(n),
    r = rng(seed + n * 7919 + 2626);
  const free = (z: number) => !fights(L, z, z) && !L.hops?.some((h) => z > h.z - v * 3 && z < h.z + h.len + 60),
    clear = (z: number) =>
      ROAD.includes(zoneAt(L, z)) &&
      free(z) &&
      !L.forks.some((f) => z > f.zc - 40 && z < f.zc + FL + 20),
    runs: [number, number][] = [];
  if (bridgeIn(seed, n)) {
    const c = clearRoad(L, v, r, free, CROSS, 'bridge');
    if (c) return { ...c, br: { z0: c.z - 20, z1: c.end + COLUMN + 20, stops: BLOCKS.map((s) => Math.round(c.z + v * s)) } };
  }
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
  if (!runs.length) return clearRoad(L, v, r, free);
  const [a0, b0] = runs[Math.floor(r() * runs.length)],
    T = Math.min(b0 - a0, v * (LEAST + r() * (MOST - LEAST))),
    z = Math.round(a0 + r() * (b0 - a0 - T));
  return { z, end: Math.round(z + T) };
}

/** nowhere to drive: open up a road for it, clear of the battles, in place of whatever tunnel, lagoon or fork was there */
function clearRoad(L: Level, v: number, r: () => number, free: (z: number) => boolean, secs = LEAST, land: Biome = 'field'): Level['convoy'] {
  const T = v * secs,
    need = T + COLUMN + 40,
    at: number[] = [];
  let a = -1;
  for (let z = Math.round(v * 8); z < L.len - 170; z += 10) {
    if (!free(z)) a = -1;
    else if (a < 0) a = z;
    else if (z - a >= need) at.push(z - need);
  }
  if (!at.length) return undefined;
  const z0 = Math.round(at[Math.floor(r() * at.length)]),
    z1 = Math.round(z0 + need),
    after = zoneAt(L, z1);
  L.zones = L.zones.filter((q) => q.z0 < z0 || q.z0 > z1);
  L.zones.push({ z0, b: land }, { z0: z1, b: after });
  L.zones.sort((p, q) => p.z0 - q.z0);
  L.forks = L.forks.filter((f) => f.zc + FL + 20 < z0 || f.zc - 40 > z1);
  return { z: z0 + 20, end: Math.round(z0 + 20 + T) };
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
    if (c.br) for (const q of L.zones) if (q.b === 'bridge') q.b = 'field';
    L.convoy = undefined;
    return;
  }
  if (c.br) {
    /* (a scrap of land beside it may have joined it) */
    const i = L.zones.findIndex((q) => q.b === 'bridge');
    c.br.z0 = L.zones[i].z0;
    c.br.z1 = L.zones[i + 1]?.z0 ?? c.br.z1;
    L.deco = L.deco.filter((d) => d.cr || zoneAt(L, d.z) !== 'bridge');
    L.pylons = L.pylons.filter((p) => zoneAt(L, p.z) !== 'bridge');
  }
  /* (no rocks on its dirt road) */
  L.deco = L.deco.filter((d) => d.cr || !hit(d.z - 5, d.z + 5) || zoneAt(L, d.z) !== 'field' || Math.abs(d.x - trailX(L, d.z)) > 11 + d.r);
  const waves = L.waves;
  L.waves = waves.filter((w) => !(['jeep', 'apc', 'tank', 'heavy', 'hound'].includes(w.type) && hit(w.z - 60, w.z + 40)));
  if (L.waves.length < waves.length && broken(L, n).length) L.waves = waves;
}
