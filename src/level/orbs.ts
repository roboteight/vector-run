/* Where the Gyre turns up before you fight it: glimpses far off early on, then the big battle part-way through its sector (it has the minute of open
   country a train would have had, with fighters coming at you between passes), then again and again, closer together, all the way to the fight. */
import { BORDER } from '../game/bossShape';
import type { Level } from '../types';
import { battles, broken, spdOf } from './rules';
import { FL, zoneAt } from './track';

/** seconds each lasts, how far ahead it's on the ground for, and seconds between them */
export const FAR_T = 7,
  CHASE_T = 12,
  CROSS_T = 6;
export type OrbKind = 'far' | 'chase' | 'cross';
export const orbTime = (k: OrbKind) => (k === 'far' ? FAR_T : k === 'chase' ? CHASE_T : CROSS_T);
/** (how far ahead of you it still is as it goes: the ground has to be open all that way, for it can't roll into a tunnel or a city) */
const AHEAD = { far: 360, chase: 350, cross: 270 },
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
    return more(L, n, PASSES.map(([s, kind]) => ({ z: Math.round(t.z + v * s), kind })));
  }
  return more(L, n, []);
}
type Orbs = NonNullable<Level['orbs']>;
/** seconds it stays away, at least: a good while early on, and hardly any time near the fight */
const away = (at: number) => 6 - 3.5 * Math.min(1, at / 0.8);
/** fit it in wherever else there's room, before the battle and after it */
function more(L: Level, n: number, out: Orbs): Orbs {
  const v = spdOf(n),
    /* (a glimpse is only something to see: it can cross while you're busy with a convoy or a jump) */
    busy = (z: number, far: boolean) =>
      battles(L).some((b) => z > b.z - v * 3 && z < (b === L.chase ? b.z + v * (PASSES[3][0] + CHASE_T) : Math.max(b.end, b.open) + v)) ||
      (!far && !!L.convoy && z > L.convoy.z - v * 2 && z < L.convoy.end + 110) ||
      L.carriers.some((c) => z > c - v && z < c + v * 8) ||
      L.forks.some((f) => z > f.zc - 40 && z < f.zc + FL + 20) ||
      (!far && !!L.hops?.some((h) => z > h.z - v * 2 && z < h.z + h.len + 60)) ||
      (!far && !!L.slides?.some((s) => Math.abs(s.z - z) < v * 2)),
    /* (it rolls, so it needs solid, level ground; seen far off, there can be a road beside you) */
    ok = (z: number, far: boolean) => {
      const b = zoneAt(L, z);
      return b === 'field' || (far && b === 'road');
    },
    fits = (z: number, kind: OrbKind) => {
      const T = orbTime(kind),
        end = z + v * T,
        gap = v * away(z / L.len);
      if (end > L.len - v * 1.5) return false;
      /* (clear of the times it's already due) */
      if (out.some((o) => z < o.z + v * orbTime(o.kind) + gap && end + gap > o.z)) return false;
      for (let q = z; q <= end; q += 15) if (busy(q, kind === 'far')) return false;
      for (let q = z; q <= end + AHEAD[kind]; q += 15) if (q < L.len && !ok(q, kind === 'far')) return false;
      return true;
    },
    first = out[0]?.z ?? L.len * 0.3;
  for (let z = Math.round(v * 5); z < L.len; z += 10) {
    /* (only glimpses at first; after that the longest there's room for) */
    const kind = (z < first ? ['far'] : ['chase', 'cross', 'far']).find((k) => fits(z, k as OrbKind)) as OrbKind | undefined;
    if (!kind) continue;
    out.push({ z, kind });
    /* (close to, it's enough on its own) */
    if (kind === 'far') continue;
    const was = L.waves,
      wrong = broken(L, n).length;
    L.waves = was.filter((w) => w.type === 'pu' || w.z < z - v || w.z > z + v * (orbTime(kind) - 2));
    if (broken(L, n).length > wrong) L.waves = was;
  }
  return out.sort((a, b) => a.z - b.z);
}
