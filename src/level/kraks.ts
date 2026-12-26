/* Where the Kraken is seen before you fight it: under the water of its sector's lagoons, on its way up the line to where it's calling the satellite
   down. First only its shadow and the tips of its arms; the last time it comes right up and smashes the boats fleeing it. */
import { BORDER } from '../game/bossShape';
import type { Level } from '../types';
import { battles, broken, spdOf } from './rules';
import { FL, zoneAt } from './track';

export const isKraken = (n: number) => BORDER[(n - 1) % BORDER.length] === 'kraken';
/** seconds each lasts, and how long before the end of the sector its beam comes into sight */
export const SHADOW_T = 7.5,
  SMASH_T = 9.5,
  BEAM_T = 5;
/** the water has to reach from here to here ahead of you, all the way through */
const NEAR = 90,
  FARTHEST = { shadow: 130, smash: 190 };
/** is it seen as it should be: its shadow first, then coming right up */
export const krakGood = (L: Level, n: number) => ((q) => q.length > 1 && q.at(-1)!.kind === 'smash')(kraksIn(L, n));
export const krakTime = (k: 'shadow' | 'smash') => (k === 'smash' ? SMASH_T : SHADOW_T);
export function kraksIn(L: Level, n: number): NonNullable<Level['kraks']> {
  if (!isKraken(n)) return [];
  const v = spdOf(n),
    out: NonNullable<Level['kraks']> = [],
    busy = (z: number) =>
      battles(L).some((b) => z > b.z - v * 2 && z < Math.max(b.end, b.open)) ||
      (!!L.convoy && z > L.convoy.z - v * 2 && z < L.convoy.end + 110) ||
      L.carriers.some((c) => z > c - v && z < c + v * 7.5) ||
      L.forks.some((f) => z > f.zc - 40 && z < f.zc + FL + 20) ||
      !!L.hops?.some((h) => z > h.z - v && z < h.z + h.len + 60),
    fits = (z: number, k: 'shadow' | 'smash') => {
      const end = z + v * krakTime(k);
      if (end > L.len - v * (BEAM_T + 0.5)) return false;
      for (let q = z; q <= end; q += 15) if (busy(q)) return false;
      for (let q = z + NEAR; q <= end + FARTHEST[k]; q += 15) if (zoneAt(L, q) !== 'lake') return false;
      return true;
    };
  /* the smash as late as there's room, then its shadow wherever else it can be, well apart */
  let last = -1;
  for (let z = Math.round(L.len - v * (BEAM_T + 0.5 + SMASH_T)); z > v * 12 && last < 0; z -= 10) if (fits(z, 'smash')) last = z;
  /* (with no room for that at all, its shadow alone) */
  const to = last < 0 ? L.len : last;
  for (let z = Math.round(v * 3); z < to - v * (SHADOW_T + 3) && out.length < 2; z += 10)
    if (fits(z, 'shadow') && (!out.length || z > out[0].z + v * (SHADOW_T + 8))) out.push({ z, kind: 'shadow' });
  if (last > 0) out.push({ z: last, kind: 'smash' });
  return out;
}
/** put them in, with nothing shooting at you while it's up (as far as the rules allow) */
export function placeKraks(L: Level, n: number) {
  L.kraks = kraksIn(L, n);
  const v = spdOf(n);
  for (const q of L.kraks) {
    const was = L.waves,
      wrong = broken(L, n).length,
      end = q.z + v * krakTime(q.kind);
    L.waves = was.filter((w) => w.type === 'pu' || w.z < q.z - v * (w.type === 'eel' ? 9 : 3) || w.z > end);
    if (broken(L, n).length > wrong) L.waves = was.filter((w) => w.type !== 'eel' || w.z < q.z - v * 9 || w.z > end);
    /* (nor a forcefield to spoil the view) */
    const gates = L.gates;
    L.gates = gates.filter((g) => g.z < q.z + 30 || g.z > end + (q.kind === 'smash' ? 190 : 0));
    if (broken(L, n).length > wrong) L.gates = gates;
    /* (nor the building a hidden path is in) */
    const secrets = L.secrets;
    L.secrets = secrets.filter((s) => s.z < q.z || s.z > end + 200);
    if (broken(L, n).length > wrong) L.secrets = secrets;
    /* (nor a building: none belong in the water anyway) */
    const towers = L.towers;
    L.towers = towers.filter((t) => t.z + t.d < q.z || t.z > end + 220);
    if (broken(L, n).length > wrong) L.towers = towers;
    if (L.boats) L.boats = L.boats.filter((b) => b.z < q.z - 60 || b.z > end + 260);
  }
}
