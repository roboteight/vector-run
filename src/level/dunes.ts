/* The Dune sea, laid out by hand like orbit is: rolling dunes under a low moon, half-buried wrecks and giant ribs, and the worm that hunts you all
   the way across it (game/worm.ts). The seed settles where each group of enemies is, so no two crossings are quite alike. */
import { below } from './descend';
import { BORDER } from '../game/bossShape';
import { railOff } from './rail';
import { G } from '../state';
import type { Biome, EnemyType, Level, V2, Wave } from '../types';
import { addLand } from './land';
import { rng } from './rng';
import { spdOf } from './rules';

export const isDunes = (n: number) => BORDER[(n - 1) % BORDER.length] === 'devourer';
/** when each part of the crossing comes, in seconds at the sector's own speed: the worm's four appearances, the train between the third and the last, and the end */
export const PASS = { far: 13, swim: 34, leap: 72, maw: 151 } as const,
  WORM_T = { far: 12, swim: 18, leap: 12.5, maw: 15 } as const,
  TRAIN = { z: 89, end: 143, open: 149 } as const,
  LONG = 179,
  /** the tunnel the worm has bored through the dunes */
  BORE = { in: 54.5, out: 67.5 } as const;
export type WormKind = keyof typeof PASS;

const ease = (t: number) => t * t * (3 - 2 * t);
/** how high the sand stands this far across from the rail, over the flat you fly along */
/** Burrowers lie in threes in the sand beside the track, one side and then the other; they never move */
export const burrows = (i: number, close = false): V2[] => {
  const s = i % 4 < 2 ? 1 : -1;
  return (close ? [5.2, 5.8, 5.2] : [9.5, 15, 11]).map((x) => [s * x, 0]);
};
export const dune = (u: number, z: number) => duneLie(u, z) - below(z);
function duneLie(u: number, z: number) {
  const a = Math.abs(u),
    s = u < 0 ? 1.9 : 0,
    t = G?.L?.worms && G.L.train;
  let k = ease(Math.max(0, Math.min(1, (a - 24) / 60)));
  /* (a cutting through the dunes, where the railway swings in and out) */
  if (k && t && z > t.z - 170 && z < t.open + 20) k *= ease(Math.max(0, Math.min(1, (Math.abs(u - railOff(G.L, z)) - 9) / 26)));
  const h = k ? k * Math.max(0, 9 + 8 * Math.sin(z * 0.019 + s) + 5 * Math.sin(z * 0.043 + u * 0.03 + s * 2)) : 0,
    /* (the great dune the worm's tunnel goes through: it rises either side as you come to the mouth, and falls away beyond) */
    c = G?.L?.worms && G.L.bore;
  if (!c || a < 13) return h;
  const by = z < c[0] ? c[0] - z : z > c[1] ? z - c[1] : 0,
    m = ease(Math.max(0, 1 - by / 130)) * ease(Math.min(1, (a - 13) / 40));
  return h * (1 - m) + (52 + 6 * Math.sin(u * 0.05 + s)) * m;
}

export function dunes(L: Level, seed: number, n: number): Level {
  const v = spdOf(n),
    r = rng(seed + n * 7919 + 1111),
    len = Math.round(v * LONG),
    at = (t: number) => Math.round(t * v);
  Object.assign(L, {
    len,
    zones: [{ z0: -60, b: 'field' as Biome }, { z0: at(BORE.in), b: 'cave' as Biome }, { z0: at(BORE.out), b: 'field' as Biome }],
    bore: [at(BORE.in), at(BORE.out)],
    forks: [], flags: [], gates: [], towers: [], secrets: [], carriers: [], drops: [at(5), at(26), at(52), at(70), at(86), at(122), at(147)], allies: [], pylons: [], deco: [], hops: [], slides: [], waves: [],
    city: null, train: { z: at(TRAIN.z), end: at(TRAIN.end), open: at(TRAIN.open), side: r() < 0.5 ? -1 : 1, cross: [at(TRAIN.z + 17 + r() * 5), at(TRAIN.z + 36 + r() * 5)], clen: Math.round(v * 3.6) }, convoy: undefined, crash: undefined, mid: undefined, sea: undefined, fleet: undefined, chase: undefined, extras: [], test: undefined, reward: undefined,
    /* (no airliners on this world) */
    air: 9,
    sky: undefined,
  });
  L.worms = (Object.keys(PASS) as WormKind[]).map((kind) => ({ z: at(PASS[kind]), kind }));
  /* what stands in the sand: ribs you fly between, and wrecks out to the sides, never where the worm comes up */
  L.sand = [];
  const rails = (t: number) => t > TRAIN.z - 5 && t < TRAIN.open + 1,
    clear = (t: number) => !rails(t) && !(t > BORE.in - 3 && t < BORE.out + 2) && !(['swim', 'leap', 'maw'] as const).some((k) => t > PASS[k] - 2 && t < PASS[k] + WORM_T[k] + 3);
  for (let t = 5; t < LONG - 8; t += 3 + r() * 2.5) {
    if (!clear(t)) continue;
    const ribs = r() < 0.45;
    L.sand.push({ z: at(t), k: ribs ? 'ribs' : 'wreck', x: ribs ? 0 : (r() < 0.5 ? -1 : 1) * (46 + r() * 34), s: 0.85 + r() * 0.5, a: r() * 6 });
  }
  /* what comes at you: about every three seconds, thinned right out while the worm is close */
  const LIST: EnemyType[] = ['skiff', 'raider', 'wisp', 'trike', 'raider', 'skiff', 'barge', 'wisp'],
    W: Wave[] = L.waves,
    close = (t: number) => (['swim', 'leap', 'maw'] as const).some((k) => t > PASS[k] - 2.5 && t < PASS[k] + WORM_T[k]);
  for (let t = 5, i = Math.floor(r() * 3), k = 0; t < LONG - 14; t += 2.8 + r() * 0.7) {
    /* (the train has its stretch to itself, and there's a breather after it) */
    if (close(t) || (t > TRAIN.z - 3 && t < TRAIN.end + 5)) continue;
    /* (in the worm's tunnel: only what lies in wait there, and small planes) */
    const under = t > BORE.in - 1 && t < BORE.out,
      type = under ? (i++ % 2 ? 'wisp' : 'raider') : LIST[i++ % LIST.length],
      z = at(t),
      s = r() < 0.5 ? -1 : 1,
      offs: V2[] =
        type === 'raider' ? under ? [[-5, 1], [5, 2]] : [[-7, 3], [0, 5], [7, 3]] : type === 'wisp' ? burrows(i, under) : type === 'skiff' ? [[s * 7, 0], [-s * 12, 0]] : [[s * 11, 0]];
    if (k++ % 4 === 3) W.push({ z: z - Math.round(v * 0.7), type: 'pu', kind: (['shield', 'rapid', 'spread', 'seek', 'nova'] as const)[Math.floor(k / 4) % 5], offs: [[(r() - 0.5) * 8, (r() - 0.5) * 4]] });
    W.push({ z, type, offs, ...(type === 'raider' && r() < 0.8 ? { hd: true } : {}) });
  }
  /* (after the worm lets you go, vehicles keep at you, low and to the sides, while the carrier gets away high ahead) */
  W.push({ z: at(168.5), type: 'skiff', offs: [[8, 0], [-13, 0]] }, { z: at(171.5), type: 'trike', offs: [[-11, 0]] }, { z: at(174.5), type: 'skiff', offs: [[-8, 0], [13, 0]] });
  W.sort((a, b) => a.z - b.z);
  /* checkpoints: before each time it appears, before the train, and one just short of the boss */
  const F = [at(PASS.far - 3), at(PASS.swim - 3), at(BORE.in - 2), at(PASS.leap - 3), at(TRAIN.z - 2), at(PASS.maw - 3), len - 40];
  L.flags = F.map((z, i) => ({ z, boss: i === F.length - 1, hit: 0, n: i + 1 }));
  L.nflags = F.length;
  L.sand = addLand(L, v, seed, 'sand', (t) => clear(t) && t < LONG - 12, L.sand);
  L.fall = v * 4.6;
  return L;
}
