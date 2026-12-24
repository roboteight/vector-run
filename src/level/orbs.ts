/* Where the Gyre rolls by before you fight it: first far off, then close to, three times, for you to chase. In its own sector that's the
   big battle part-way through: it has the minute of open country a train would have had, with fighters coming at you between passes. */
import { BORDER } from '../game/bossShape';
import type { Level } from '../types';
import { battles, spdOf } from './rules';
import { FL, floorOf, zoneAt } from './track';

/** seconds each lasts, how far ahead it's on the ground for, and seconds between them */
export const FAR_T = 8,
  CHASE_T = 12;
const AHEAD = 170,
  GAP = 9,
  /** in the battle: when each pass begins, in seconds, and when fighters come in between */
  PASSES: [number, 'far' | 'chase'][] = [
    [1, 'far'],
    [10.5, 'chase'],
    [27, 'chase'],
    [44, 'chase'],
  ],
  FIGHTERS = [8, 23, 39.5];
export function orbsIn(L: Level, n: number): NonNullable<Level['orbs']> {
  const k = (n - 1) % BORDER.length,
    g = BORDER.indexOf('gyre');
  if (k !== g) return [];
  const v = spdOf(n),
    t = L.train;
  if (t && !t.pass) {
    L.train = undefined;
    L.chase = { z: t.z, end: t.end, open: t.open };
    /* (nothing else comes at you while it's about, as with a train) */
    L.waves = L.waves.filter((w) => w.type === 'pu' || w.z < t.z - v || w.z > t.end);
    L.waves.push(...FIGHTERS.map((s, i) => ({ z: Math.round(t.z + v * s), type: 'raider' as const, offs: (i % 2 ? [[-9, 3], [-3, 5], [3, 5], [9, 3]] : [[-7, 3], [0, 4.5], [7, 3]]) as [number, number][], boss: 1 as const })));
    L.waves.sort((a, b) => a.z - b.z);
    return PASSES.map(([s, kind]) => ({ z: Math.round(t.z + v * s), kind }));
  }
  const want: ('far' | 'chase')[] = ['far', 'chase', 'chase', 'chase'],
    out: NonNullable<Level['orbs']> = [],
    busy = (z: number) =>
      battles(L).some((b) => z > b.z - v * 3 && z < Math.max(b.end, b.open) + v) ||
      (!!L.convoy && z > L.convoy.z - v * 2 && z < L.convoy.end + 110) ||
      L.carriers.some((c) => z > c - v && z < c + v * 8) ||
      L.forks.some((f) => z > f.zc - 40 && z < f.zc + FL + 20) ||
      !!L.hops?.some((h) => z > h.z - v * 2 && z < h.z + h.len + 60) ||
      !!L.slides?.some((s) => Math.abs(s.z - z) < v * 2),
    /* (seen far off it only needs open sky; close to it needs level ground, or water to go across) */
    ok = (z: number, far: boolean) => {
      const b = zoneAt(L, z);
      return !busy(z) && (far ? ['field', 'lake'].includes(b) : b === 'field' || b === 'lake') && floorOf(b) === -5;
    };
  let from = v * 9;
  for (const kind of want) {
    const T = kind === 'far' ? FAR_T : CHASE_T,
      need = v * T + (kind === 'far' ? 60 : AHEAD);
    let a = -1;
    for (let z = from; z < L.len - v * 4; z += 10) {
      /* (the ground runs on under it ahead of you, but you can meet other things there by then) */
      if (!ok(z, kind === 'far')) a = -1;
      else if (a < 0) a = z;
      if (a >= 0 && z - a >= need) {
        out.push({ z: a, kind });
        from = a + v * (T + GAP);
        break;
      }
    }
  }
  return out;
}
