/* How much an enemy can take on the rail, sector by sector. Fliers start soft and are half as tough again by sector 3, and
   barely more after that; ground vehicles, strong to begin with, rise more gently. (They were half as strong again as this: with
   more of them about in the later sectors, too many were still there when the next lot came.) Dogfights, the Warden, supply
   convoys, trains and bosses have their own numbers. */
import { TYPES } from '../config';
import { G } from '../state';
import type { EnemyType } from '../types';

export const toughness = (n: number) => (n < 3 ? 1 + (n - 1) * 0.25 : Math.min(1.9, 1.5 + (n - 3) * 0.04));
export const flierHp = (t: EnemyType, n = G.sector) => Math.round(TYPES[t].hp * toughness(n));
export const groundHp = (t: EnemyType, n = G.sector) => Math.round(TYPES[t].hp * Math.min(1.7, 1 + (n - 1) * 0.06));
