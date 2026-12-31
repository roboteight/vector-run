/* The Hive city, laid out by hand like the hive's other worlds: outdoors and huge, all bone and ribs. You come in under its outer ribs, go through
   three doors that open like an iris, run its spitters' streets between towers, and catch the carrier with the firing key low over the
   middle of it (game/hiveCity.ts). The Hive Queen is standing among her own towers at the end. The seed settles where each group of enemies is. */
import { below } from './descend';
import { BORDER } from '../game/bossShape';
import type { Biome, EnemyType, IceForm, Level, V2, Wave } from '../types';
import { makeGate } from './gate';
import { addLand } from './land';
import { rng } from './rng';
import { spdOf } from './rules';

export const isCityOfBone = (n: number) => BORDER[(n - 1) % BORDER.length] === 'hivequeen';
/** when each part comes, in seconds at the sector's own speed */
export const DOORS_AT = [27, 66, 139] as const,
  /** the carrier: from where it's caught to where it comes down at the latest */
  CHASE = [82, 124] as const,
  LONG = 173;

/** a door: round, and its two living knots out on the wall either side */
function doorAt(z: number, n: number) {
  const g = makeGate(z, 'field', Math.max(1, n - 6)),
    R = 17;
  g.iris = 1;
  g.hw = R;
  g.bot = 9 - R;
  g.top = 9 + R;
  g.hex = [];
  g.out = Array.from({ length: 24 }, (_, i): V2 => [Math.cos((i / 24) * 6.2832) * R, 9 + Math.sin((i / 24) * 6.2832) * R]);
  for (const y of g.pyl) (y.u = y.side * (R + 9)), (y.v = 10);
  return g;
}
const ease = (t: number) => ((t = Math.max(0, Math.min(1, t))), t * t * (3 - 2 * t));
/** how high the ground stands this far across from the rail: flat where you fly, then great smooth humps, ribbed like a back */
export const hump = (u: number, z: number) => humpLie(u, z) - below(z);
function humpLie(u: number, z: number) {
  const a = Math.abs(u),
    s = u < 0 ? 1.7 : 0,
    k = ease((a - 20) / 46);
  return k ? k * Math.max(1, 12 + 8 * Math.sin(z * 0.017 + s) + 4 * Math.abs(Math.sin(z * 0.11 + s)) + 4 * Math.sin(u * 0.05 + z * 0.013)) : 0;
}

export function hive(L: Level, seed: number, n: number): Level {
  const v = spdOf(n),
    r = rng(seed + n * 7919 + 1414),
    len = Math.round(v * LONG),
    at = (t: number) => Math.round(t * v);
  Object.assign(L, {
    len,
    zones: [{ z0: -60, b: 'field' as Biome }],
    forks: [], flags: [], gates: DOORS_AT.map((t) => doorAt(at(t), n)),
    towers: [], secrets: [], carriers: [],
    drops: [at(4), at(20), at(40), at(61), at(80), at(97), at(112), at(131), at(153)], allies: [], pylons: [], deco: [], hops: [], slides: [], waves: [],
    city: null, train: undefined, convoy: undefined, mid: undefined, orbs: undefined, kraks: undefined, crash: undefined,
    /* (no airliners here) */
    air: 9,
    sky: undefined,
  });
  const sc: IceForm[] = [];
  const side = r() < 0.5 ? -1 : 1;
  L.hive = { sc, cv: at(CHASE[0]), end: at(CHASE[1]), side };
  const door = (t: number, a = 2.2, b = 1.2) => DOORS_AT.some((d) => t > d - a && t < d + b),
    /* the streets: towers close on both sides, one after another */
    street = (t: number) => (t > 30 && t < 63) || (t > 142 && t < 155);
  for (let t = 3; t < LONG - 15; t += street(t) ? 0.75 + r() * 0.35 : 1.5 + r() * 1.1) {
    if (door(t, 0.8, 0.8)) continue;
    /* (where the carrier comes down, only on the other side) */
    const wreck = t > CHASE[0] - 1 && t < DOORS_AT[2];
    for (const s of street(t) ? [-1, 1] : [wreck ? -side : r() < 0.5 ? -1 : 1])
      sc.push({ z: at(t + (s > 0 ? 0.2 : 0)), k: 'spire', x: s * (street(t) ? 43 + r() * 20 : 60 + r() * 46), s: 0.8 + r() * 0.7, a: r() * 6 });
  }
  /* bridges of bone over the way, that can be shot down onto whatever is under them: none in the carrier's stretch */
  for (let t = 24; t < LONG - 18; t += 7.5 + r() * 3) if (!door(t, 3, 2) && !(t > CHASE[0] - 3 && t < CHASE[1] + 2)) sc.push({ z: at(t), k: 'arch', x: 0, s: 0.9 + r() * 0.35, a: r() * 6 });
  /* (the outer ribs you come in under) */
  for (let i = 0; i < 4; i++) sc.push({ z: at(9 + i * 3.6), k: 'ribs', x: 0, s: 1 + i * 0.08, a: 0 });
  /* (and hers, round where she's waiting: never in the way she comes) */
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) sc.push({ z: at(LONG - 9) + i * 85 + (s > 0 ? 40 : 0), k: 'spire', x: s * ((i > 5 ? 150 : 92) + r() * 60), s: 1.15 + r() * 0.5, a: r() * 6, far: 1 });
  sc.sort((a, b) => a.z - b.z);
  /* what comes at you: about every three seconds. The hive's own on the ground, and its craft from every world overhead */
  const LIST: EnemyType[] = ['stalker', 'raider', 'brood', 'crestguard', 'raider', 'spitter', 'stalker', 'raider', 'brood', 'spitter'],
    W: Wave[] = L.waves;
  for (let t = 5, i = Math.floor(r() * 3), k = 0; t < LONG - 14; t += 3.4 + r() * 0.8) {
    /* (nothing right behind a door: you'd meet it as it opened. And only craft from ahead while you're after the carrier) */
    if (door(t, 0.5, 1.4)) continue;
    const chase = t > CHASE[0] - 2 && t < CHASE[1];
    if (chase && k % 2) {
      k++;
      continue;
    }
    const type = chase ? 'raider' : LIST[i++ % LIST.length],
      z = at(t),
      s = r() < 0.5 ? -1 : 1,
      offs: V2[] =
        type === 'raider' ? [[-8, 3], [8, 4]]
        : type === 'stalker' ? (i % 3 ? [[s * 7, 0]] : [[s * 7, 0], [-s * 12, 14]])
        : type === 'brood' ? [[s * 13, 0], ...(i % 2 ? [[s * 19, 12] as V2] : [])]
        : [[s * 11, 0]];
    if (k++ % 4 === 3) W.push({ z: z - Math.round(v * 0.7), type: 'pu', kind: (['shield', 'rapid', 'nova', 'spread', 'seek'] as const)[Math.floor(k / 4) % 5], offs: [[(r() - 0.5) * 8, (r() - 0.5) * 4]] });
    W.push({ z, type, offs, ...(type === 'raider' ? { hd: true } : {}) });
  }
  /* (her brood, out to the sides, as she comes: never between you and her) */
  W.push({ z: at(163), type: 'stalker', offs: [[13, 0]] }, { z: at(166), type: 'brood', offs: [[-15, 0]] }, { z: at(169), type: 'stalker', offs: [[-13, 0]] });
  W.sort((a, b) => a.z - b.z);
  const F = [at(11), at(24), at(45), at(63), at(CHASE[0] - 2), at(104), at(CHASE[1] + 2), at(142), at(157), len - 40];
  L.flags = F.map((z, i) => ({ z, boss: i === F.length - 1, hit: 0, n: i + 1 }));
  L.nflags = F.length;
  /* (nothing in a street, at a door, or where the carrier swings about and comes down; and nothing in place of her own towers) */
  const near = sc.filter((q) => !q.far);
  L.hive.sc = [...addLand(L, v, seed, 'bone', (t) => !door(t, 3, 3) && !street(t) && !(t > 9 && t < 22) && !(t > CHASE[0] - 3 && t < CHASE[1] + 4) && t < LONG - 20, near), ...sc.filter((q) => q.far)].sort((a, b) => a.z - b.z);
  L.fall = v * 4.6;
  return L;
}
