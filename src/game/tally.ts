/* How much of a sector you shot down. It counts the enemies that really turned up (came into view and into range for a moment), not a fixed
   list, so 100% is always possible: planes, vehicles, boats, creatures, gun posts and the guns on the roofs. One you shoot down is a hit
   and one that gets past you is a miss. Left out altogether: anything a friend shot down, anything taken by the scenery or cleared away
   by the game, whatever is flying while a boss is up, and the escape at the end. Fighters in a dogfight are counted on their own. */
import { BORDER } from './bossShape';
import { W, H } from '../config';
import { G } from '../state';
import type { Enemy, Target, Tally } from '../types';

export const newTally = (): Tally => ({ hit: 0, df: 0, miss: {}, seen: new Map(), done: new WeakSet() });

/** how near something comes before it counts, and for how long you have to have had it in view (seconds) */
const NEAR = 5,
  RANGE = 130,
  VIEW = 0.6;

const NAMES: Partial<Record<Enemy['type'], string>> = {
  grub: 'horned crystal', creeper: 'roof creeper', wisp: 'spike mine', imp: 'dart ship', orb: 'spiked hulk', worm: 'neon worm',
  dragon: 'dragon', eel: 'giant eel', jelly: 'lantern jelly', manta: 'glider ray', raider: 'raider fighter', drone: 'screamer', kami: 'jumper',
  lifter: 'broodlifter', hornet: 'stinger', vortex: 'vortex', rook: 'rook', sandwasp: 'sand wasp', carrion: 'carrion ray', frostmoth: 'frost moth',
  shard: 'shard', jeep: 'gun jeep', apc: 'troop carrier', tank: 'light tank', heavy: 'heavy tank', truck: 'supply truck', hound: 'Buzz Hound',
  stalker: 'stalker', crestguard: 'crestguard', spitter: 'spitter', lamprey: 'lamprey', brood: 'brood pod', skiff: 'dune skiff', trike: 'scorpion trike', barge: 'dune barge', frostfang: 'frost fang', icecrawler: 'glacier crawler', wavebike: 'wave bike',
  gunboat: 'gunboat', hovercraft: 'hovercraft', hydrofoil: 'hydrofoil', skimmer: 'skimmer', sub: 'attack sub', corvette: 'missile corvette',
  destroyer: 'destroyer', mount: 'fortress gun',
};
const PLURAL: Record<string, string> = { 'lantern jelly': 'lantern jellies', vortex: 'vortices', hovercraft: 'hovercraft' };
const nameOf = (o: Target) => {
  if (o.tw) return 'gun post';
  if (o.ct) return 'rooftop gun';
  const e = o as Enemy;
  return e.wd ? 'warden' : e.nest != null ? 'burrower' : (NAMES[e.type] ?? 'enemy');
};
const many = (n: number, s: string) => `${n} ${n === 1 ? s : (PLURAL[s] ?? s + 's')}`;

/** the whole of a long creature counts as one */
const keyOf = (o: Target): object => (o as Enemy).grp ?? o;
/** what counts on the rail: not power-ups, dogfighters and what's under them, craft still racked in the Ark, or anything a boss brought */
const counted = (e: Enemy) => !!e.type && e.type !== 'pu' && !e.ap && !e.wp && e.gw == null && !e.nt && !(e.dk && e.dk.t == null);
const idle = () => !!(G.boss || G.flee || G.cut || G.fin);

let friend = 0;
export const friendly = () => friend > 0;
/** whatever is shot down while this runs was a friend's doing */
export function byFriend(fn: () => void) {
  friend++;
  try {
    fn();
  } finally {
    friend--;
  }
}

/** something has been shot down (called just before a long creature's count goes down) */
export function downed(o: Target) {
  const t = G.tly,
    e = o as Enemy;
  if (!t || idle()) return;
  if (e.ap) {
    if (!friend) t.df++;
    return;
  }
  if (G.af || !(o.tw || (o.ct && o.foe) || counted(e))) return;
  /* (a long one is down with its last piece, or once a dragon's or eel's head is off: the bits that fall are only bits) */
  if (e.grp && e.grp.left > 1 && !((e.type === 'dragon' || e.type === 'eel') && e.idx === 0)) return;
  const k = keyOf(o);
  if (t.done.has(k)) return;
  t.done.add(k);
  t.seen.delete(k);
  if (!friend) t.hit++;
}
/** taken by something that wasn't a shot (the Gyre rolling over it, say): it isn't counted either way */
export function uncount(o: Target) {
  G.tly?.done.add(keyOf(o));
}

/** once a step, before what's gone is cleared away */
export function stepTally(dt: number) {
  const t = G.tly;
  if (!t) return;
  if (idle()) {
    for (const e of G.en) e.nt = 1;
    t.seen.clear();
    return;
  }
  if (G.af) return void t.seen.clear();
  /** long creatures with a piece left, and what has been looked at this step */
  const up = new Set<object>(),
    had = new Set<object>();
  for (const e of G.en) if (e.grp && !e.gone) up.add(e.grp);
  const look = (o: Target & { z: number }, fixed: boolean) => {
    const k = keyOf(o);
    if (t.done.has(k) || had.has(k)) return;
    const s = t.seen.get(k) ?? 0;
    if (!(o.gone ? !up.has(k) : fixed && o.z < G.z)) {
      const d = o.z - G.z;
      if (!o.gone && o.sx != null && d > NEAR && d < RANGE && o.sx > 0 && o.sx < W && o.sy! > 0 && o.sy! < H) t.seen.set(k, s + dt), had.add(k);
      return;
    }
    t.done.add(k);
    t.seen.delete(k);
    /* (one that had to climb away from a tunnel, or flew into the rock, was never yours to miss; nor was a post something else brought down) */
    if (s < VIEW || (o as Enemy).esc || (fixed && o.gone && !(o as { rammed?: 1 }).rammed)) return;
    const n = nameOf(o);
    t.miss[n] = (t.miss[n] ?? 0) + 1;
  };
  for (const e of G.en) if (counted(e)) look(e, false);
  if (!G.cave) {
    for (const o of G.L.towers) if (o.z < G.z + RANGE && o.z > G.z - 40) look(o, true);
    for (const o of G.L.city?.guns ?? []) if (o.foe && o.z < G.z + RANGE && o.z > G.z - 40) look(o, true);
  }
}

const missed = (t: Tally) => Object.values(t.miss).reduce((a, b) => a + b, 0);
/** what a checkpoint keeps, and putting it back when you retry from one (one saved without a count can't give a true one: no best, no trophy) */
export const keepTally = () => (G.tly ? { hit: G.tly.hit, df: G.tly.df, miss: { ...G.tly.miss }, ...(G.tly.part ? { part: 1 as const } : {}) } : undefined);
export const backTally = (s?: ReturnType<typeof keepTally>) => {
  G.tly = { ...newTally(), ...(s ? { ...s, miss: { ...s.miss } } : { part: 1 as const }) };
};

/* ---------- your best for each sector, kept by its boss so that it survives sectors being added ---------- */
const KEY = 'vector-run-shot-down';
const bests = (): Record<string, number> => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
};
export const bestOf = (k: string): number | undefined => bests()[k];
/** the fewest enemies that make a full score worth a trophy */
const ENOUGH = 10;
/** the sector is over: work out the score. True for every single one shot down */
export function endTally(): boolean {
  const t = G.tly;
  if (!t || t.end) return false;
  const all = t.hit + missed(t);
  if (!all) return false;
  /* (only a clean sheet is 100) */
  const pct = Math.floor((100 * t.hit) / all),
    k = BORDER[(G.sector - 1) % BORDER.length],
    b = bests(),
    /* (Endless mode's sectors are never the same twice, so there's no best to beat) */
    was = G.endless ? undefined : (b[k] as number | undefined);
  t.end = { all, pct, was };
  if (!G.endless && !t.part && !G.tr?.cheat && pct > (was ?? -1)) {
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...b, [k]: pct }));
    } catch {
      /* storage blocked */
    }
    t.end.nb = was != null;
  }
  return pct === 100 && all >= ENOUGH && !t.part;
}
/** the lines for the sector clear screen, or nothing if there was nothing to count */
export function tallyText(): string {
  const t = G.tly,
    r = t?.end;
  if (!t || !r) return '';
  const m = Object.entries(t.miss).sort((a, b) => b[1] - a[1]),
    rest = m.slice(3).reduce((a, x) => a + x[1], 0),
    list = m.slice(0, 3).map(([n, k]) => many(k, n));
  if (rest) list.push(`${rest} more`);
  const best = r.nb ? ', a new best' : r.was === r.pct ? ', matching your best' : r.was != null ? `, best ${Math.max(r.was, r.pct)}%` : '';
  return `Enemies shot down: ${t.hit} of ${r.all}, ${r.pct}%${best}.\n${
    list.length ? `Missed: ${list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0]}.\n` : ''
  }${t.df ? `Dogfight: ${many(t.df, 'fighter')} shot down.\n` : ''}`;
}

/** only the percentage, for the results screen */
export const tallyShort = (): string => (G.tly?.end ? `${G.tly.end.pct}% shot down\n` : '');
