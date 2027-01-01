/* Joining two copies of a player's progress, one from this browser and one from their account, so that nothing either of them earned is lost. */
import { BORDER } from './bossShape';

type Nums = Record<string, number>;
export interface Progress {
  best?: number;
  /** the furthest sector, by its boss; and whether the last one's been beaten */
  reached?: string;
  won?: 1;
  /** by boss: the best percentage shot down, and the goals done (a bit for each) in Story mode and in Level select */
  shot?: Nums;
  stars?: Nums;
  solo?: Nums;
  trophies?: { got: Nums; stats: Nums };
  endless?: { d: number; s: number };
  /** the checkpoint (null: there isn't one), and when that last changed */
  cp?: { sector: number; n?: number; [k: string]: unknown } | null;
  cpAt?: number;
}
const join = (a: Nums | undefined, b: Nums | undefined, f: (x: number, y: number) => number): Nums => {
  const o: Nums = { ...a };
  for (const [k, v] of Object.entries(b ?? {})) o[k] = k in o ? f(o[k], v) : v;
  return o;
};
const or = (x: number, y: number) => x | y;

/** `first`: this browser and the account haven't met before. Then the checkpoint that's further on is kept; afterwards, the one used last */
export function merge(a: Progress, b: Progress, first = false): Progress {
  const far = (p: Progress) => (p.cp ? p.cp.sector * 1000 + (p.cp.n ?? 0) : -1),
    when = (p: Progress) => p.cpAt ?? 0,
    lead = first ? far(b) - far(a) || when(b) - when(a) : when(b) - when(a) || far(b) - far(a),
    cp = lead > 0 ? b : a,
    at = (p: Progress) => BORDER.indexOf(p.reached as (typeof BORDER)[number]),
    ends = [a.endless, b.endless].filter((e) => !!e).sort((x, y) => y.d - x.d || y.s - x.s);
  return {
    best: Math.max(a.best ?? 0, b.best ?? 0),
    reached: at(b) > at(a) ? b.reached : a.reached,
    won: a.won || b.won,
    shot: join(a.shot, b.shot, Math.max),
    stars: join(a.stars, b.stars, or),
    solo: join(a.solo, b.solo, or),
    /* (each trophy from when it was first won) */
    trophies: { got: join(a.trophies?.got, b.trophies?.got, Math.min), stats: join(a.trophies?.stats, b.trophies?.stats, Math.max) },
    endless: ends[0],
    cp: cp.cp ?? null,
    cpAt: first && cp.cp ? Math.max(when(a), when(b)) : when(cp),
  };
}
