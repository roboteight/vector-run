/* The shape of the Frozen moon's arches of ice, and how their pieces fall (the game's own part is iceArch.ts). Kept apart from the game's screen
   so the enemy guide can load it. */
import { hump } from '../level/hive';
import { snow } from '../level/moon';
import { G } from '../state';
import { groundAt, X, Y } from '../level/track';
import type { IceForm, V3 } from '../types';

/** the lengths an arch is built of */
export const PARTS = 9;
/** how much one length takes, and the whole arch between them: on the moon, a couple of seconds' steady fire (from Chris: not so easily) */
export const lengthHp = () => (G.L?.hive ? 4 : 32),
  wholeHp = () => (G.L?.hive ? 7 : 40),
  FALL = 58,
  /** (it's already dropping as it breaks: flying toward it, anything that hung there a moment would seem to rise) */
  DROP = 14;
/** how far a piece has come down after t seconds, and how long it takes to come down h */
export const downBy = (t: number) => DROP * t + (FALL * t * t) / 2;
export const downIn = (h: number) => (Math.sqrt(DROP * DROP + 2 * FALL * h) - DROP) / FALL;

/** where an arch's foot stands */
export const iceFoot = (q: IceForm): V3 => [X(q.z) + q.x, Y(q.z) + groundAt(q.z) + (G.L?.hive ? hump(q.x, q.z) : snow(q.x, q.z)) - 1, q.z];
/** a point along it, from its foot: k 0 to 1 */
export function archAt(q: IceForm, k: number): V3 {
  const a = Math.PI * k;
  return [-Math.cos(a) * 34 * q.s, (Math.sin(a) * 40 - 3) * q.s, Math.sin(q.a + k * 6) * 3];
}
/** has a crystal something frozen inside it: about one in three */
export const holds = (q: { a: number }) => Math.floor(q.a * 97) % 3 === 0;
/** how cracked an arch is, 0 to 1 */
export const cracked = (q: IceForm) => (q.bits ? Math.min(1, q.bits.reduce((n, b) => n + lengthHp() - Math.max(0, b.hp), 0) / wholeHp()) : 0);
/** how long one of its pieces has been falling, and how far (never past the snow) */
export function iceDrop(q: IceForm, i: number): { t: number; y: number; down: boolean } {
  const t = Math.max(0, (q.fall ?? 0) - Math.abs(i - (q.from ?? 4)) * 0.12),
    h = archAt(q, (i + 0.5) / PARTS)[1],
    y = downBy(t);
  return { t, y: Math.min(h, y), down: y >= h };
}
