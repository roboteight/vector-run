/* The Ice caves, under the Frozen moon, laid out by hand like the other hive worlds: tight tunnels of ice between huge caverns, stalactites you can
   shoot down onto whatever's below, stalagmites in your way, a cave-in, and at the end the biggest cavern of all, with a frozen lake in it
   (game/caves.ts). The Whiteout is never seen before its fight. */
import { BORDER } from '../game/bossShape';
import { G } from '../state';
import type { Biome, CaveIce, EnemyType, Level, V2, Wave } from '../types';
import { rng } from './rng';
import { spdOf } from './rules';

export const isCaves = (n: number) => BORDER[(n - 1) % BORDER.length] === 'whiteout';

/** when each stretch begins, in seconds at the sector's own speed; and the cave-in, in the last tunnel */
export const ROOMS: [number, Biome][] = [[-1, 'cave'], [11, 'grot'], [41, 'cave'], [53, 'grot'], [83, 'cave'], [104, 'grot']],
  CAVE_IN = [86, 101] as const,
  LONG = 146;
/** how high a cavern's roof is over the rail, and a tunnel's */
export const ROOF = 44,
  ROOF_T = 8.6,
  LAKE = [119, 137] as const;
/** how many times bigger a cavern is here than the usual: the last one opens right out round its frozen lake */
export function grand(z: number) {
  if (!G.L.cav) return 1;
  const v = spdOf(G.sector),
    u = Math.max(0, Math.min(1, (z / v - LAKE[0]) / (LAKE[1] - LAKE[0])));
  return 1 + 2 * u * u * (3 - 2 * u);
}

export function caves(L: Level, seed: number, n: number): Level {
  const v = spdOf(n),
    r = rng(seed + n * 7919 + 1313),
    len = Math.round(v * LONG),
    at = (t: number) => Math.round(t * v),
    grot = (t: number) => [...ROOMS].reverse().find((q) => q[0] <= t)?.[1] === 'grot';
  Object.assign(L, {
    len,
    zones: ROOMS.map(([t, b]) => ({ z0: at(t), b })),
    forks: [], flags: [], gates: [], towers: [], secrets: [], carriers: [],
    drops: [at(4), at(20), at(36), at(57), at(76), at(103), at(128)], allies: [], pylons: [], deco: [], hops: [], slides: [], waves: [],
    city: null, train: undefined, convoy: undefined, mid: undefined, orbs: undefined, kraks: undefined, crash: undefined,
    /* (no airliners down here) */
    air: 9,
    sky: undefined,
  });
  const ice: CaveIce[] = [];
  L.cav = { ice, z0: at(CAVE_IN[0]), z1: at(CAVE_IN[1]) };
  /* in the caverns: one stalagmite after another across your way, never two at once, with room to see each coming */
  for (const [a, b] of [[15, 38], [57, 80], [108, 119]]) {
    let side = r() < 0.5 ? -1 : 1;
    for (let t = a; t < b; t += 5.6 + r() * 1.8) {
      ice.push({ k: 'mite', z: at(t), x: side * 1.4, s: 1, h: 11 + r() * 4, a: r() * 6, way: 1 });
      side = -side;
    }
    /* the rest stand out to the sides */
    for (let t = a - 3; t < b + 4; t += 0.85 + r() * 0.6) ice.push({ k: 'mite', z: at(t), x: (r() < 0.5 ? -1 : 1) * (17 + r() * 22), s: 1 + r() * 0.9, h: 8 + r() * 15, a: r() * 6 });
    /* and what hangs from the roof: some right over where vehicles drive */
    for (let t = a - 3; t < b + 5; t += 1 + r() * 0.5) {
      const low = r() < 0.6;
      ice.push({ k: 'tite', z: at(t), x: (r() < 0.5 ? -1 : 1) * (low ? 5 + r() * 9 : 16 + r() * 20), s: 1 + r() * 0.8, h: 13 + r() * 12, a: r() * 6 });
    }
  }
  /* the cave-in: lumps of the roof, coming down one after another across the tunnel */
  /* one lump at a time, on one side and then the other, far enough apart for a roll to be ready again for each (it takes 1.4 s, and you're
     carried through a fifth faster here); small bits, which can't hurt you, come down between them */
  for (let t = CAVE_IN[0] + 2.4, side = r() < 0.5 ? -1 : 1; t < CAVE_IN[1] - 0.6; t += 2.3 + r() * 0.3, side = -side) {
    ice.push({ k: 'rock', z: at(t), x: side * (2.7 + r() * 0.7), s: 0.9 + r() * 0.3, h: 0, a: r() * 6 });
    for (const q of [0.7, 1.2, 1.7]) ice.push({ k: 'rock', z: at(t + q), x: (r() < 0.5 ? -1 : 1) * (5.4 + r() * 1.4), s: 0.26 + r() * 0.16, h: 0, a: r() * 6 });
  }
  ice.sort((p, q) => p.z - q.z);
  /* what comes at you: creepers in the roof all the way, small planes in the tunnels, and fangs across the floors */
  const W: Wave[] = L.waves,
    HALL: EnemyType[] = ['creeper', 'frostfang', 'wisp', 'creeper', 'shard', 'frostfang'],
    BORE: EnemyType[] = ['wisp', 'creeper', 'shard'];
  for (let t = 5, i = Math.floor(r() * 3), k = 0; t < LONG - 15; t += 3 + r() * 0.6) {
    /* (the cave-in is quite enough on its own) */
    if (t > CAVE_IN[0] - 2.5 && t < CAVE_IN[1] + 0.5) continue;
    /* (a vehicle needs floor under it from where it's first seen) */
    const open = grot(t) && grot(t + 4.5);
    let type = open ? HALL[i++ % HALL.length] : BORE[i++ % BORE.length];
    if (type === 'frostfang' && !open) type = 'wisp';
    const z = at(t),
      s = r() < 0.5 ? -1 : 1,
      offs: V2[] = type === 'creeper' ? (open && i % 3 === 0 ? [[s * 7, 0], [-s * 6, 0]] : [[s * 4.5, 0]]) : type === 'shard' ? [[-5, 1], [5, 2]] : type === 'wisp' ? [[-5, -1], [0, 1.5], [5, -1]] : [[s * 7, 0], [-s * 11, 0]];
    if (k++ % 4 === 3) W.push({ z: z - Math.round(v * 0.7), type: 'pu', kind: (['shield', 'spread', 'rapid', 'nova', 'seek'] as const)[Math.floor(k / 4) % 5], offs: [[(r() - 0.5) * 7, (r() - 0.5) * 3]] });
    W.push({ z, type, offs });
  }
  W.sort((a, b) => a.z - b.z);
  const F = [at(9), at(30), at(51), at(70), at(84), at(103), at(124), len - 40];
  L.flags = F.map((z, i) => ({ z, boss: i === F.length - 1, hit: 0, n: i + 1 }));
  L.nflags = F.length;
  return L;
}
