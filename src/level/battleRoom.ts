import type { Level } from '../types';
import { battles } from './rules';
/** whether a to b runs into one of the sector's battles, or the open ground kept for it */
export const fights = (L: Level, a: number, b: number) => battles(L).some((q) => b > q.z - 170 && a < q.open) || (!!L.train && b > L.train.z - 170 && a < L.train.open);
