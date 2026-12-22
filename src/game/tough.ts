/* How much an enemy can take on the rail, sector by sector. Fliers start soft and are half as tough again by sector 3 and
   three times as tough by sector 12; ground vehicles, strong to begin with, rise more gently. Dogfights, the Warden, supply
   convoys, trains and bosses have their own numbers. */
import { TYPES } from '../config';
import { G } from '../state';
import type { EnemyType } from '../types';

export const toughness = (n: number) => (n < 3 ? 1 + (n - 1) * 0.25 : Math.min(3, 1.6 + (n - 3) * 0.16));
export const flierHp = (t: EnemyType, n = G.sector) => Math.round(TYPES[t].hp * toughness(n));
export const groundHp = (t: EnemyType, n = G.sector) => Math.round(TYPES[t].hp * Math.min(2.8, 1.05 + (n - 1) * 0.18));
