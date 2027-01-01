/* Over the Ark Citadel (from Chris): Nightfall is gone, and the mothership behind it has its stern to you. You come in over its engines and drop into
   a trench cut down the middle of its back, fly the whole length of it to the bow, and the next scene brings you about into its mouth (sector 19).
   A flight like the ones between worlds: no number of its own, and no boss. Laid out by hand; the seed settles only where things are within that. */
import type { CityBit, EnemyType, Level, V2, Wave } from '../types';
import { makeTrenchGate } from './gate';
import type { Passage } from './passage';
import { rng } from './rng';
import { spdOf } from './rules';

/** the trench: half its width, its floor, and the top of its walls */
export const TW = 24,
  TB = -11,
  TT = 11;
/** seconds: into the trench, under the command tower, out over the bow, and the end */
const IN = 6.5,
  TOWER = 26.5,
  BOW = 46,
  LEN = 48.5;
/** what the drawing needs to know */
export interface Trench {
  z0: number;
  z1: number;
  /** the command tower that stands across it: where it starts, and how deep it is */
  tw: number;
  td: number;
  guns: CityBit[];
}
export function trench(L: Level, seed: number, n: number): Level {
  const v = spdOf(n),
    r = rng(seed + n * 7919 + 9191),
    at = (t: number) => Math.round(t * v),
    side = () => (r() < 0.5 ? -1 : 1),
    P = L.pas as Passage,
    T: Trench = (P.tr = { z0: at(IN), z1: at(BOW), tw: at(TOWER), td: 150, guns: [] });
  L.len = at(LEN);
  P.belt = [T.z0, T.z1];
  /* (dead straight, from before its stern to past its bow) */
  L.str = { z0: at(IN - 3), z1: at(LEN) + 300 };
  L.drops = [at(3), at(28.8)];
  L.gates = [at(16.5), at(37)].map((z) => makeTrenchGate(z, TW, TB, TT));
  /* walls across it, with guns on: climb over, or shoot them down */
  const low = (t: number) => {
    const max = 34;
    L.towers.push({ tw: 1, z: at(t), d: 12, x: 0, hw: TW - 0.5, h: 9.5, tall: false, dn: -TB - 5, max, hp: max, hit: 0, seed: Math.floor(r() * 1e6) });
  };
  for (const t of [21.5, 32.5, 42]) low(t);
  const clear = (z: number, a: number, b: number) => !L.gates.some((g) => z > g.z - a && z < g.z + b) && !L.towers.some((q) => z > q.z - a && z < q.z + q.d + b);
  /* guns down both walls, first one side and then the other */
  for (let t = IN + 2.4, s = side(); t < BOW - 1.5; t += 1.35 + r() * 0.5, s = -s) {
    const z = at(t);
    if (!clear(z, 26, 14)) continue;
    const hp = 5;
    T.guns.push({ ct: 1, tr: 1, kind: 'flak', foe: 1, x: s * (TW - 2.4), y: -6 + r() * 11, z, hp, max: hp, hit: 0, t: 0.4 + r(), sx: null });
  }
  /* and its fighters, up out of their bays to meet you */
  /* (craft only: nothing drifts or orbits down here, from Chris) */
  const LIST: EnemyType[] = ['raider', 'imp', 'raider', 'wisp', 'raider', 'kami'],
    row = (m: number, gap: number): V2[] => Array.from({ length: m }, (_, i): V2 => [(i - (m - 1) / 2) * gap + (r() - 0.5) * 2, (i % 2) * 2.4 - 0.6]),
    W: Wave[] = L.waves;
  for (let t = 3.8, i = 0; t < BOW - 2; t += 4 + r() * 0.8, i++) {
    let z = at(t);
    while (!clear(z, 50, 26)) z += 6;
    const type = LIST[i % LIST.length];
    if (i % 4 === 2) W.push({ z: z - Math.round(v * 0.7), type: 'pu', kind: (['laser', 'shield', 'swarm'] as const)[Math.floor(i / 4) % 3], offs: [[(r() - 0.5) * 8, 0]] });
    W.push(type === 'raider' ? { z, type, offs: row(2, 9), hd: true } : type === 'kami' ? { z, type, offs: [[(r() - 0.5) * 6, 1]] } : { z, type, offs: row(3, 4.6) });
  }
  W.sort((a, b) => a.z - b.z);
  L.flags = [{ z: at(24.8), boss: false, hit: 0, n: 1 }];
  L.nflags = 1;
  return L;
}
