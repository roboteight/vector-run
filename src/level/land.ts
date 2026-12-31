/* What else stands on the hive's three open worlds (from Chris: more detail, other kinds of building, and great crashed ships): scenery only, laid out after
   everything else so that nothing you fight is moved by it. Each thing keeps to stretches where nothing big is going on. */
import type { Level } from '../types';
import { railOff } from './rail';
import { rng } from './rng';

export type LandKind =
  /** any world: a great ship that came down, broken in two; and one you fly right through, what's left of its hull arching over the way */
  | 'ship' | 'hull'
  /** the Dune sea: stepped temples, colonnades either side of the way, and the skulls of things bigger than the worm */
  | 'temple' | 'columns' | 'skull'
  /** the Frozen moon: a ring as tall as a tower that you fly through, standing stones with light in them, and geysers */
  | 'ring' | 'stones' | 'geyser'
  /** the Hive city: stalks hung with glowing sacs, and vents that breathe */
  | 'sacs' | 'vent'
  /** small things lying about */
  | 'bits';
export interface Land { k: LandKind; z: number; x: number; s: number; a: number }
export type World = 'sand' | 'ice' | 'bone';
/** half how long each is along the way, for keeping things out of each other */
const LONG: Partial<Record<LandKind, number>> = { ship: 78, hull: 62, temple: 40, skull: 24, stones: 20, sacs: 20, vent: 16, ring: 14, geyser: 12, columns: 6 };

/** quiet: is there nothing big going on t seconds in; mine: the scenery that's there already, thinned where something new goes */
export function addLand<T extends { z: number; x: number; k: string }>(L: Level, v: number, seed: number, w: World, quiet: (t: number) => boolean, mine: T[]): T[] {
  const r = rng(seed * 31 + { sand: 77, ice: 78, bone: 79 }[w]),
    end = L.len / v,
    out: Land[] = (L.land = []),
    side = () => (r() < 0.5 ? -1 : 1),
    room = (z: number, x: number, h: number) => out.every((q) => q.k === 'bits' || Math.abs(q.z - z) > h + (LONG[q.k] ?? 5) + 8 || (x !== 0 && q.x !== 0 && q.x * x < 0)),
    put = (k: LandKind, t: number, x: number, s: number) => {
      const z = Math.round(t * v),
        h = (LONG[k] ?? 5) * s;
      if (!quiet(t) || !quiet(t - h / v) || !quiet(t + h / v) || !room(z, x, h)) return false;
      out.push({ k, z, x, s, a: r() * 6 });
      return true;
    },
    /** n of these, spread out over the whole way */
    some = (k: LandKind, n: number, x: () => number, s: () => number) => {
      for (let i = 0; i < n; i++) for (let go = 0; go < 60; go++) if (put(k, 5 + ((i + r()) / n) * (end - 24), x(), s())) break;
    };
  /* the ones you fly through first, then the big ships, then the rest round them */
  some('hull', 1, () => 0, () => 1);
  if (w === 'ice') some('ring', 3, () => 0, () => 0.95 + r() * 0.25);
  if (w === 'sand')
    /* (rows of five) */
    for (let i = 0, n = 0; i < 40 && n < 2; i++) {
      const t = 5 + r() * (end - 30);
      if (![0, 1, 2, 3, 4].every((j) => quiet(t + j * 0.75) && room((t + j * 0.75) * v, 0, 6))) continue;
      for (let j = 0; j < 5; j++) out.push({ k: 'columns', z: Math.round((t + j * 0.75) * v), x: 0, s: 1, a: r() * 6 });
      n++;
    }
  some('ship', w === 'bone' ? 2 : 3, () => side() * (92 + r() * 22), () => (w === 'bone' ? 0.9 + r() * 0.2 : 1.05 + r() * 0.45));
  if (w === 'sand') {
    some('temple', 4, () => side() * (84 + r() * 30), () => 0.9 + r() * 0.5);
    some('skull', 3, () => side() * (50 + r() * 16), () => 1 + r() * 0.7);
    /* where the railway runs, only far off, on the other side from it */
    const tr = L.train;
    if (tr) for (let t = tr.z / v + 4, i = 0; t < tr.end / v - 3; t += 7 + r() * 3, i++) {
      const o = [-3, 0, 3].map((d) => railOff(L, (t + d) * v));
      if (o.some((q) => q * o[0] <= 0) || !room(t * v, -o[0], 70)) continue;
      out.push({ k: i % 3 === 1 ? 'ship' : 'temple', z: Math.round(t * v), x: -Math.sign(o[0]) * (112 + r() * 26), s: 1.2 + r() * 0.4, a: r() * 6 });
    }
  } else if (w === 'ice') {
    some('stones', 7, () => side() * (48 + r() * 22), () => 0.9 + r() * 0.7);
    some('geyser', 7, () => side() * (40 + r() * 30), () => 0.8 + r() * 0.6);
  } else {
    some('sacs', 9, () => side() * (42 + r() * 20), () => 0.9 + r() * 0.5);
    some('vent', 8, () => side() * (48 + r() * 30), () => 0.9 + r() * 0.6);
    some('skull', 2, () => side() * (56 + r() * 12), () => 1.2 + r() * 0.6);
  }
  for (let t = 3; t < end - 4; t += 1 + r() * 0.8) out.push({ k: 'bits', z: Math.round(t * v), x: side() * (16 + r() * 20), s: 0.8 + r() * 0.8, a: r() * 6 });
  out.sort((a, b) => a.z - b.z);
  /* (what was there already gives way) */
  return mine.filter((m) => out.every((q) => q.k === 'bits' || Math.abs(q.z - m.z) > (LONG[q.k] ?? 5) * q.s + 14 || (q.x !== 0 && m.x !== 0 && (q.x * m.x < 0 || (q.k === 'columns' ? false : Math.abs(Math.abs(q.x) - Math.abs(m.x)) > 60)))));
}
