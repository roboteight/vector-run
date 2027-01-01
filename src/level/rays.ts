/* Where Nightfall fires on the way to the War Machine (game/rays.ts): up to five beams, well apart, in open country with nothing else to dodge. Some come
   while you're alongside the armoured train, as that's most of the sector, but never where the rail crosses over its line */
import { BORDER } from '../game/bossShape';
import type { Level } from '../types';
import { fights } from './battleRoom';
import { onConvoy } from './convoy';
import { rng } from './rng';
import { spdOf } from './rules';
import { zoneAt } from './track';

const ROOFED = ['tube', 'hall', 'cave', 'grot', 'bldg', 'under', 'bay', 'coil', 'works', 'city', 'bridge'];
export function placeRays(L: Level, seed: number, n: number) {
  if (BORDER[(n - 1) % BORDER.length] !== 'warmachine' || L.sky) return;
  const v = spdOf(n),
    r = rng(seed + n * 7919 + 4747),
    spots: number[] = [];
  const open = (a: number, b: number) => {
    for (let z = a; z <= b; z += 10) if (ROOFED.includes(zoneAt(L, z))) return false;
    return true;
  };
  /* (beside the train, once it has settled in; never at a crossing) */
  const train = (z: number) => !!L.train && z > L.train.z + v * 9 && z < L.train.end - v * 4 && !L.train.cross.some((c) => Math.abs(c - z) < L.train!.clen / 2 + v * 3);
  for (let z = Math.round(v * 11); z < L.len - 260; z += 10)
    if (
      open(z - v * 2.5, z + 50) &&
      (train(z) || !fights(L, z - 40, z + 40)) &&
      !onConvoy(L, z - 40, z + 40) &&
      !L.slides?.some((s) => Math.abs(s.z - z) < v * 5) &&
      !L.hops?.some((h) => z > h.z - v * 4 && z < h.z + h.len + 90) &&
      !L.gates.some((g) => Math.abs(g.z - z) < 170) &&
      !L.towers.some((t) => z > t.z - 90 && z < t.z + t.d + 60) &&
      !L.forks.some((f) => z > f.zc - v * 4 && z < f.zc + 320) &&
      !L.secrets.some((q) => (z > q.z - v * 4 && z < q.z + 90) || (z > q.to - 20 && z < q.to + v * 4)) &&
      !L.carriers.some((c) => z > c - 40 && z < c + v * 5) &&
      !(L.reward && z > L.reward.z - 20 && z < L.reward.end + 20)
    )
      spots.push(z);
  L.rays = [];
  while (L.rays.length < 5) {
    const ok = spots.filter((z) => L.rays!.every((s) => Math.abs(s.z - z) > v * 7));
    if (!ok.length) break;
    L.rays.push({ z: ok[Math.floor(r() * ok.length)], s: r() < 0.5 ? -1 : 1, seed: 0, night: 1 });
  }
  L.rays.sort((a, b) => a.z - b.z);
}
