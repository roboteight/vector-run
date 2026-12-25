/* The enemy's navy on the rail: how big each boat is drawn, where its guns are, and where a sea fortress's guns stand. Shared by the battle
   (game/navy.ts), the drawing (render/navy.ts) and the model viewer. */
import { X, Y } from '../level/track';
import type { Enemy, EnemyType, Fort, SeaType, V3 } from '../types';

interface Boat {
  /** times life size; half its width; the middle of what you shoot at, over the water; its muzzles (z is toward its bow) */
  k: number;
  w: number;
  h: number;
  muz: V3[];
}
export const BOAT: Record<Exclude<SeaType, 'mount'>, Boat> = {
  wavebike: { k: 1.7, w: 2, h: 1.8, muz: [[-0.7, 1.6, -1], [0.7, 1.6, -1]] },
  gunboat: { k: 1.4, w: 3, h: 2.6, muz: [[0, 4, -3]] },
  hovercraft: { k: 1.1, w: 4.5, h: 3.4, muz: [[0, 6.4, -2]] },
  hydrofoil: { k: 1.2, w: 4, h: 3.6, muz: [[-2, 4.6, -4], [2, 4.6, -4]] },
  skimmer: { k: 0.9, w: 6, h: 4, muz: [[0, 5, -8]] },
  sub: { k: 0.8, w: 4, h: 3.4, muz: [[-1.5, 4, -10], [1.5, 4, -10]] },
  corvette: { k: 1, w: 5, h: 6, muz: [[-2.5, 7, -10], [2.5, 7, -10], [0, 6, 12]] },
  destroyer: { k: 0.9, w: 8, h: 10, muz: [[0, 9, -30], [0, 9, 28], [-4, 12, -4], [4, 12, -4]] },
};
export const isSea = (t?: EnemyType): t is SeaType => t === 'mount' || (!!t && t in BOAT);
/** a fortress: how far across it is, its deck and its upper deck over the water, and its guns (the last is on top) */
export const FORT = { r: 18, deck: 9, top: 19 };
export const FORT_GUNS: V3[] = [[-11, FORT.deck, -11], [11, FORT.deck, -11], [-11, FORT.deck, 11], [11, FORT.deck, 11], [0, FORT.top, 0]];
/** where a point on a fortress is in the world: it lists as it goes down */
export function fortAt(f: Fort, sea: number) {
  const d = f.dead ?? 0,
    a = Math.min(0.32, d * 0.09) * Math.sign(f.x || 1),
    [c, s] = [Math.cos(a), Math.sin(a)],
    x0 = X(f.z) + f.x,
    y0 = Y(f.z) + sea - Math.min(16, d * d * 0.9);
  return (p: V3): V3 => [x0 + p[0] * c - p[1] * s, y0 + p[0] * s + p[1] * c, f.z + p[2]];
}
/** a mounted gun's turn to face the camera's side of things: its barrels rest toward -z, back along the track at you */
export const gunYaw = (e: Enemy, x: number, z: number) => Math.atan2(X(e.z) + e.ox - x, e.z - z);
