/* The flights between worlds: short stages with no boss and no number of their own, flown between two sectors while you chase the carrier that
   stole the firing key: from our own planet to a desert asteroid, from there to the ice moon, from the moon to the planet the hive has
   overrun, and then the long way home. Each starts in space (game/departFilm.ts shows you leaving), goes through drifting junk, then an asteroid belt with the wrecks of enemy craft caught in it, and
   comes in toward the next world. Laid out by hand; the seed only settles where things are within that. */
import { BORDER } from '../game/bossShape';
import type { Biome, CaveIce, EnemyType, Level, V2, Wave } from '../types';
import { rng } from './rng';
import { spdOf } from './rules';

export type PassTo = 'dunes' | 'moon' | 'hive' | 'home';
/** the boss of the sector each one leads to */
const AT: Record<PassTo, (typeof BORDER)[number]> = { dunes: 'devourer', moon: 'icebreaker', hive: 'hivequeen', home: 'kraken' };
/** the flight that comes before a sector, if one does */
export const passageTo = (n: number): PassTo | null => (n > BORDER.length ? null : ((Object.keys(AT) as PassTo[]).find((k) => AT[k] === BORDER[n - 1]) ?? null));
/** the sector it leads into */
export const passSector = (to: PassTo) => BORDER.indexOf(AT[to]) + 1;

/** seconds: how long each lasts, and when the belt starts and ends */
const TIMES = { dunes: { len: 46, belt: [10, 39] }, moon: { len: 37, belt: [8, 30] }, hive: { len: 41, belt: [9, 34] }, home: { len: 35, belt: [7, 28] } } as const;

/** something adrift out to the side: an asteroid (with a wrecked craft caught on it), or a piece of junk */
export interface Adrift {
  k: 'rock' | 'panel' | 'truss' | 'tank' | 'plate';
  x: number;
  y: number;
  z: number;
  r: number;
  a: number;
  /** what's caught on it: which kind of craft, and how it lies */
  /** (what of it can be shot, once you're near) */
  ice?: CaveIce;
  hulk?: { k: 'raider' | 'dart' | 'carrier'; yaw: number; pitch: number; roll: number };
}
export interface Passage {
  to: PassTo;
  /** where the belt starts and ends */
  belt: [number, number];
  /** asteroids across your way (kept as the caves' ice is, so they're steered round and shot the same way) */
  rocks: CaveIce[];
  drift: Adrift[];
  /** how much has been said, and the carrier you're after */
  said?: number;
  cv?: import('../types').Carrier;
}

/** the way the carrier takes through it all: how far across and up it is at z (what's adrift keeps well clear of it) */
export const lane = (z: number): V2 => [Math.sin(z / 210) * 52, 58 + Math.sin(z / 135 + 1) * 16];
/** half as wide as the carrier, and a bit over */
const CLEAR = 46;
export function passage(L: Level, seed: number, n: number, to: PassTo): Level {
  const v = spdOf(n),
    T = TIMES[to],
    r = rng(seed + n * 7919 + { dunes: 4141, moon: 5151, hive: 6161, home: 7171 }[to]),
    at = (t: number) => Math.round(t * v),
    len = at(T.len),
    side = () => (r() < 0.5 ? -1 : 1);
  Object.assign(L, {
    len,
    zones: [{ z0: -60, b: 'space' as Biome }],
    forks: [], flags: [], gates: [], towers: [], secrets: [], carriers: [], drops: [at(3.4), at(T.belt[1] - 9)], allies: [], pylons: [], deco: [], hops: [], slides: [], waves: [], extras: [],
    city: null, train: undefined, convoy: undefined, crash: undefined, mid: undefined, orbs: undefined, kraks: undefined, sea: undefined, fleet: undefined, chase: undefined, test: undefined, reward: undefined,
    air: 9,
    sky: undefined,
  });
  const P: Passage = (L.pas = { to, belt: [at(T.belt[0]), at(T.belt[1])], rocks: [], drift: [] });
  /* junk first: what's left of satellites and ships, just off the world you've left */
  const JUNK = ['panel', 'truss', 'tank', 'plate'] as const;
  for (let t = 1.4, i = 0; t < T.belt[0] + 6; t += 0.45 + r() * 0.4, i++) P.drift.push({ k: JUNK[i % 4], x: side() * (11 + r() * 38), y: (r() - 0.42) * 40, z: at(t), r: 1 + r() * 1.3, a: r() * 6 });
  /* the belt: great asteroids either side, over and under you, every third or so with a wreck caught on it */
  for (let t = T.belt[0] - 2, i = 0; t < T.belt[1] + 3; t += 0.62 + r() * 0.3, i++) {
    const R = 7 + r() * r() * 26,
      a = r() * 6.283,
      out = R * 1.45 + 13 + r() * 40,
      hulk = i % 3 === 1;
    P.drift.push({
      k: 'rock', z: at(t), r: hulk ? Math.max(11, R) : R, a: r() * 6,
      /* (wrecks sit out to the side, where you see them) */
      x: hulk ? side() * (Math.max(11, R) * 1.35 + 12 + r() * 9) : Math.cos(a) * out,
      y: hulk ? (r() - 0.5) * 12 : Math.sin(a) * out * 0.8,
      ...(hulk ? { hulk: { k: i % 9 === 4 ? 'dart' : 'raider', yaw: r() * 6.283, pitch: (r() - 0.5) * 1.6, roll: (r() - 0.5) * 2.4 } as Adrift['hulk'] } : {}),
    });
  }
  /* and half-way through (but on the short one to the moon), a whole carrier broken on the biggest of them all */
  if (to !== 'moon') {
    const mid = at((T.belt[0] + T.belt[1]) / 2 + 1),
      ms = side();
    P.drift = P.drift.filter((q) => Math.abs(q.z - mid) > 95 || q.x * ms < 0 || Math.abs(q.x) > 190);
    P.drift.push({ k: 'rock', z: mid + 30, x: ms * 118, y: -14, r: 58, a: r() * 6, hulk: { k: 'carrier', yaw: 0.5 * ms, pitch: 0.22, roll: -0.35 * ms } });
  }
  /* (nothing in the carrier's way: whatever is, is moved out past it) */
  for (const q of P.drift)
    for (let i = 0; i < 6; i++) {
      const hit = [-1, -0.5, 0, 0.5, 1].map((k) => lane(q.z + k * (q.r + 30))).find(([x, y]) => Math.hypot(q.x - x, q.y - y) < q.r * 1.15 + CLEAR);
      if (!hit) break;
      const dx = q.x - hit[0] || side(),
        dy = Math.min(-1, q.y - hit[1]),
        d = Math.hypot(dx, dy),
        need = q.r * 1.15 + CLEAR + 2;
      q.x = hit[0] + (dx / d) * need;
      q.y = hit[1] + (dy / d) * need;
      /* (nor in yours) */
      if (Math.hypot(q.x, q.y) < q.r * 1.3 + 9) q.x = Math.sign(q.x || 1) * (q.r * 1.3 + 12);
    }
  P.drift.sort((a, b) => a.z - b.z);
  /* asteroids right across your way, far enough apart for a roll to be ready again each time */
  for (let t = T.belt[0] + 1.5, i = 0; t < T.belt[1] - 1; t += 3.9 + r() * 0.9, i++) P.rocks.push({ way: 1, k: 'rock', z: at(t), x: (i % 2 ? -1 : 1) * (0.9 + r() * 1.6), s: 1 + r() * 0.25, h: 0, a: r() * 6 } as CaveIce);
  /* small stuff to shoot */
  const rock = (z: number, x: number, y: number, rr: number) => L.deco.push({ z, x, y, r: rr, rock: 1, rk: 1, a: r() * 6, sp: 0.4 + r(), hp: Math.max(1, Math.round(rr * 1.2)), hit: 0 });
  for (let t = T.belt[0] - 3; t < T.belt[1] + 2; t += 0.55 + r() * 0.5) rock(at(t), side() * (8 + r() * 14), (r() - 0.5) * 22, 1.2 + r() * 1.8);
  for (let t = 3; t < T.len - 4; t += 6 + r() * 3) for (let i = 0; i < 4; i++) L.deco.push({ z: at(t) + i * 7, x: Math.sin(t + i * 0.6) * 5, y: Math.cos(t * 1.3 + i * 0.5) * 2.6, r: 0.75, a: i, sp: 1.4, cr: 1, hp: 1, hit: 0 });
  L.deco.sort((a, b) => a.z - b.z);
  /* the carrier's rearguard: a small group every three seconds or so, and a power-up now and then */
  const LIST: EnemyType[] = to === 'dunes' ? ['raider', 'imp', 'raider', 'wisp', 'raider', 'kami'] : to === 'moon' ? ['wisp', 'raider', 'imp', 'shard', 'kami', 'raider'] : to === 'home' ? ['raider', 'shard', 'wisp', 'raider', 'kami', 'imp'] : ['shard', 'imp', 'raider', 'wisp', 'shard', 'kami'],
    row = (m: number, gap: number): V2[] => Array.from({ length: m }, (_, i): V2 => [(i - (m - 1) / 2) * gap + (r() - 0.5) * 2, (i % 2) * 2.4 - 1.2]),
    W: Wave[] = L.waves;
  for (let t = 4.5, i = 0; t < T.len - 4; t += (to === 'moon' ? 4 : to === 'hive' || to === 'home' ? 4.6 : 5.4) + r() * 0.8, i++) {
    const type = LIST[i % LIST.length],
      /* (fewer at once among the asteroids: you've those to steer round as well) */
      few = t > T.belt[0] - 2 && t < T.belt[1] - 2;
    if (i % 5 === 3) W.push({ z: at(t - 0.8), type: 'pu', kind: (['swarm', 'shield', 'laser', 'nova'] as const)[Math.floor(i / 5) % 4], offs: [[(r() - 0.5) * 8, (r() - 0.5) * 4]] });
    W.push(type === 'raider' || type === 'shard' ? { z: at(t), type, offs: few ? [[side() * 7, 2]] : row(2, 9), ...(type === 'raider' ? { hd: true } : {}) } : type === 'kami' ? { z: at(t), type, offs: [[(r() - 0.5) * 6, 1]] } : { z: at(t), type, offs: row(few ? 2 : 3, 4.6) });
  }
  W.sort((a, b) => a.z - b.z);
  /* one checkpoint, as the belt starts */
  L.flags = [{ z: at(T.belt[0] - 1), boss: false, hit: 0, n: 1 }];
  L.nflags = 1;
  return L;
}
/** whose sector the ground looks like: on a flight between worlds, the one you're leaving */
export const landOf = (L: Level | undefined, n: number) => (L?.pas ? n - (L.pas.to === 'hive' ? 2 : 1) : n);
