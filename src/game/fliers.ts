/* The enemy planes, and which of them turn up. Raiders and Screamers from the start; then the rarer, bigger ones. */
import { TYPES } from '../config';
import { isDunes } from '../level/dunes';
import { isCaves } from '../level/caves';
import { isCityOfBone } from '../level/hive';
import { isMoon } from '../level/moon';
import { G } from '../state';
import type { Enemy, EnemyType, UnitType } from '../types';

export const UNITS: UnitType[] = ['lifter', 'hornet', 'vortex', 'rook', 'sandwasp', 'carrion', 'frostmoth', 'shard'];
export const isUnit = (t: EnemyType): t is UnitType => (UNITS as string[]).includes(t);
/** flies like a raider */
export const isFlier = (t: EnemyType) => t === 'raider' || isUnit(t);
export const isPlane = (t: EnemyType) => t === 'drone' || isFlier(t);
/** what it's called, in the middle of a sentence */
export const planeName = (t: EnemyType) => ({ lifter: 'the Broodlifter', hornet: 'the Stinger', vortex: 'the Vortex', rook: 'the Rook', drone: 'the Screamer', sandwasp: 'the Sand wasp', frostmoth: 'the Frost moth', shard: 'the Shard', carrion: 'the Carrion ray' } as Partial<Record<EnemyType, string>>)[t] ?? 'the bandit';
/** how fast each cruises in the open */
export const planeSpd = (t: EnemyType) => ({ lifter: 30, hornet: 62, vortex: 44, rook: 56, sandwasp: 60, carrion: 46, frostmoth: 42, shard: 66 } as Partial<Record<EnemyType, number>>)[t];
/** (the Vortex only ever comes out of the War Machine: warOpen.ts) the first sector each turns up in, how often in place of an ordinary plane, and how many can be up at once */
const MIX: [UnitType, number, number, number][] = [
  ['hornet', 3, 0.2, 4],
  ['lifter', 4, 0.12, 1],
  ['rook', 7, 0.12, 2],
];
/** (testing: ?unit=rook sends mostly that one) */
const ONLY = import.meta.env.DEV ? new URLSearchParams(location.search).get('unit') : null;
/** an ordinary plane, or now and then one of the others. On the rail never the transport, which needs open sky */
export function pickPlane(t: 'raider' | 'drone', rail = false): Enemy['type'] {
  if (ONLY && isUnit(ONLY as EnemyType) && !(rail && ONLY === 'lifter') && G.en.filter((e) => e.type === ONLY && !e.gone).length < (ONLY === 'lifter' ? 1 : 3)) return ONLY as UnitType;
  /* (and so has the Frozen moon) */
  /* (nothing big in the caves) */
  if (isCaves(G.sector)) return 'shard';
  /* (the Hive city has one of everything the hive flies) */
  if (isCityOfBone(G.sector)) {
    const u = Math.random(),
      big = u < 0.1 ? 'carrion' : u < 0.2 ? 'frostmoth' : null;
    return big && !G.en.some((e) => e.type === big && !e.gone) ? big : u < 0.6 ? 'sandwasp' : 'shard';
  }
  if (isMoon(G.sector)) return Math.random() < 0.28 && !G.en.some((e) => e.type === 'frostmoth' && !e.gone) ? 'frostmoth' : 'shard';
  /* (the Dune sea has the hive's own) */
  if (isDunes(G.sector)) return !(G.L.bore && G.z > G.L.bore[0] - 260 && G.z < G.L.bore[1]) && Math.random() < 0.25 && !G.en.some((e) => e.type === 'carrion' && !e.gone) ? 'carrion' : 'sandwasp';
  let u = Math.random();
  for (const [k, from, p, most] of MIX) {
    if (G.sector < from || (rail && k === 'lifter')) continue;
    if ((u -= p) < 0) return G.en.filter((e) => e.type === k && !e.gone).length < most ? k : t;
  }
  return t;
}
/** (testing: ?cameo makes every one of them) */
const CAMEO = import.meta.env.DEV && new URLSearchParams(location.search).has('cameo');
let seen = 0;
/** now and then, never twice in a sector, an ordinary raider or Screamer is something you may have seen before */
export function cameo(t: EnemyType): { old?: 1 } {
  if ((t !== 'raider' && t !== 'drone') || !G.live) return {};
  if (!CAMEO && (G.sector < 2 || seen === G.sector || Math.random() > 0.04)) return {};
  seen = G.sector;
  return { old: 1 };
}
export const unitHp = (t: UnitType, lvl: number) => Math.round(TYPES[t].hp * (1 + lvl * 0.06));
/** does a transport come along to this dogfight? */
export const wantLifter = () => ONLY === 'lifter' || (G.sector > 3 && Math.random() < 0.35);
