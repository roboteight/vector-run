/* The Frozen moon, laid out by hand like the Dune sea is: snowfields between ridges of ice, under the great planet it circles. The Icebreaker is seen on the way, going straight through a ridge (game/iceFar.ts). The seed settles where
   each group of enemies is. */
import { below } from './descend';
import { isCaves } from './caves';
import { isCityOfBone } from './hive';
import { BORDER } from '../game/bossShape';
import type { Biome, EnemyType, Level, V2, Wave } from '../types';
import { isDunes } from './dunes';
import { addLand } from './land';
import { rng } from './rng';
import { spdOf } from './rules';

export const isMoon = (n: number) => BORDER[(n - 1) % BORDER.length] === 'icebreaker';
/** any of the hive's worlds: no Base, no Guard, no city, nobody of yours but you */
export const isHive = (n: number) => isDunes(n) || isMoon(n) || isCaves(n) || isCityOfBone(n);

/** when the Icebreaker crosses ahead of you, and for how long */
export const CROSS = 27,
  CROSS_T = 12,
  LONG = 152;

const ease = (t: number) => ((t = Math.max(0, Math.min(1, t))), t * t * (3 - 2 * t));
/** how high the snow stands this far across from the rail: flat where you fly, then banks rising to broken ridges */
export const snow = (u: number, z: number) => snowLie(u, z) - below(z);
function snowLie(u: number, z: number) {
  const a = Math.abs(u),
    s = u < 0 ? 2.3 : 0,
    k = ease((a - 22) / 50);
  return k ? k * Math.max(1, 13 + 7 * Math.sin(z * 0.021 + s) + 6 * Math.abs(Math.sin(z * 0.047 + s * 1.7 + u * 0.02))) : 0;
}

export function moon(L: Level, seed: number, n: number): Level {
  const v = spdOf(n),
    r = rng(seed + n * 7919 + 1212),
    len = Math.round(v * LONG),
    at = (t: number) => Math.round(t * v);
  Object.assign(L, {
    len,
    zones: [{ z0: -60, b: 'field' as Biome }],
    forks: [], flags: [], gates: [], towers: [], secrets: [], carriers: [], /* (an ammo crate almost at once, and before every hard stretch: these are no place for the basic gun) */
    drops: [at(4), at(17), at(24), at(42), at(54), at(66), at(79), at(92), at(104), at(116), at(126), at(135)], allies: [], pylons: [], deco: [], hops: [], slides: [], waves: [],
    city: null, train: undefined, convoy: undefined, mid: undefined, orbs: undefined, kraks: undefined,
    /* (no airliners here) */
    air: 9,
    sky: undefined,
  });
  L.moon = { cross: at(CROSS), side: r() < 0.5 ? -1 : 1, ice: [] };
  /* what stands in the snow: arches of ice you fly through, and clusters of spires out to the sides */
  const big = (t: number) => t > CROSS - 1 && t < CROSS + CROSS_T + 5;
  for (let t = 4; t < LONG - 16; t += 1.7 + r() * 1.5) {
    if (big(t)) continue;
    const arch = r() < 0.34;
    L.moon.ice.push({ z: at(t), k: arch ? 'arch' : 'spire', x: arch ? 0 : (r() < 0.5 ? -1 : 1) * (66 + r() * 34), s: 0.8 + r() * 0.6, a: r() * 6 });
  }
  /* what comes at you: about every three and a half seconds */
  const LIST: EnemyType[] = ['frostfang', 'raider', 'icecrawler', 'raider', 'frostfang', 'raider'],
    W: Wave[] = L.waves;
  for (let t = 5, i = Math.floor(r() * 3), k = 0; t < LONG - 17; t += 3.2 + r() * 0.7) {
    if (t > CROSS - 1 && t < CROSS + 6) continue;
    const type = LIST[i++ % LIST.length],
      z = at(t),
      s = r() < 0.5 ? -1 : 1,
      offs: V2[] = type === 'raider' ? [[-9, 3], [9, 4]] : type === 'frostfang' ? (i % 4 ? [[s * 7, 0]] : [[s * 7, 0], [-s * 12, 0]]) : [[s * 11, 0]];
    if (k++ % 4 === 3) W.push({ z: z - Math.round(v * 0.7), type: 'pu', kind: (['rapid', 'shield', 'nova', 'spread', 'seek'] as const)[Math.floor(k / 4) % 5], offs: [[(r() - 0.5) * 8, (r() - 0.5) * 4]] });
    W.push({ z, type, offs, ...(type === 'raider' && r() < 0.8 ? { hd: true } : {}) });
  }
  /* (its escort: fangs out to the sides while the Icebreaker drives in, never between you and it) */
  W.push({ z: at(142.5), type: 'frostfang', offs: [[11, 0]] }, { z: at(145), type: 'frostfang', offs: [[-11, 0], [15, 0]] }, { z: at(148), type: 'frostfang', offs: [[-13, 0]] });
  /* (more to pick up: Chris) */
  ([[14, 'spread'], [48, 'rapid'], [60, 'seek'], [73, 'nova'], [86, 'spread'], [99, 'rapid'], [110, 'shield'], [122, 'seek'], [131, 'nova'], [138, 'spread']] as const).forEach(([t, kind], i) => W.push({ z: at(t), type: 'pu', kind, offs: [[i % 2 ? 4 : -4, i % 3]] }));
  W.sort((a, b) => a.z - b.z);
  const F = [at(11), at(CROSS - 3), at(43), at(68), at(94), at(118), at(135), len - 40];
  L.flags = F.map((z, i) => ({ z, boss: i === F.length - 1, hit: 0, n: i + 1 }));
  L.nflags = F.length;
  L.moon.ice = addLand(L, v, seed, 'ice', (t) => !big(t) && t < LONG - 17, L.moon.ice);
  L.fall = v * 4.6;
  return L;
}
