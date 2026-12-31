/* The ground vehicles' sizes, gun positions and pose: shared by the game (ground.ts) and the drawing (render/ground.ts).
   Kept free of the rest of the game, so the enemy viewer page can draw them without it. */
import { blend, dX, dY, floorOf, X, Y } from '../level/track';
import { rotY } from '../render/solid';
import { G } from '../state';
import type { Enemy, EnemyType, GroundType, V3 } from '../types';

interface Spec {
  /** middle of the model above the ground, half its width, how far ahead it holds */
  h: number;
  w: number;
  hold: number;
  /** where the turret turns, and its muzzles (toward -z, from the pivot) */
  piv: V3;
  muz: V3[];
}
export const GROUND: Record<GroundType, Spec> = {
  jeep: { h: 2.2, w: 2.2, hold: 31, piv: [0, 3.3, -1.6], muz: [[-0.35, 0.5, -3.2], [0.35, 0.5, -3.2]] },
  apc: { h: 3, w: 2.9, hold: 40, piv: [0, 4.6, 1], muz: [[0, 0.5, -3.2]] },
  tank: { h: 2.7, w: 3.2, hold: 42, piv: [0, 3.1, 0.4], muz: [[0, 0.9, -7.4]] },
  heavy: { h: 4.4, w: 5, hold: 56, piv: [0, 5, 1], muz: [[-1.3, 1.5, -11.5], [1.3, 1.5, -11.5], [-3.9, 2.4, -1.5], [3.9, 2.4, -1.5]] },
  hound: { h: 3.6, w: 2, hold: 42, piv: [0, 5.5, -0.2], muz: [[-0.45, 0.45, -3], [0.45, 0.45, -3]] },
  skiff: { h: 1.9, w: 2.4, hold: 34, piv: [0, 2.4, 0], muz: [[-0.5, 0.2, -3.4], [0.5, 0.2, -3.4]] },
  trike: { h: 2.6, w: 3, hold: 42, piv: [0, 4.6, 1.4], muz: [[0, 0.4, -3]] },
  frostfang: { h: 1.9, w: 2.4, hold: 36, piv: [0, 1.9, 0], muz: [[0, 0, -3]] },
  icecrawler: { h: 2.8, w: 3.4, hold: 46, piv: [0, 4, 0.5], muz: [[0, 0, -4.4]] },
  stalker: { h: 3.6, w: 2.4, hold: 42, piv: [0, 4, 0], muz: [[-0.4, 0.3, -4], [0.4, 0.3, -4]] },
  crestguard: { h: 4.6, w: 3.8, hold: 54, piv: [0, 5, 0], muz: [[-1.2, 0.2, -5.4], [1.2, 0.2, -5.4], [-2.4, 3.2, -1], [2.4, 3.2, -1]] },
  spitter: { h: 3.2, w: 3.6, hold: 50, piv: [0, 3.4, 0], muz: [[0, 0.6, -5]] },
  lamprey: { h: 1.6, w: 1.6, hold: 36, piv: [0, 1.4, 0], muz: [[0, 0, -2]] },
  brood: { h: 3, w: 5, hold: 60, piv: [0, 3, 0], muz: [[0, 0, 0]] },
  barge: { h: 4.6, w: 5.4, hold: 58, piv: [0, 6.4, 0], muz: [[-2, 0.4, -5], [2, 0.4, -5], [-3.4, 1, -1], [3.4, 1, -1]] },
  truck: { h: 3, w: 2.7, hold: 42, piv: [0, 5, 3], muz: [[0, 0, 0]] },
};
export const isGround = (t?: EnemyType): t is GroundType => !!t && t in GROUND;
/** the ground they drive on, from the rail */
export const floor = (z: number) => blend(z, floorOf);

/** where it stands in the world and which way it heads */
export function pose(e: Enemy) {
  /* (under a dogfight, on the arena's flat ground) */
  if (e.gw != null) {
    const h = e.gw,
      x = X(e.z) + e.ox,
      y = Y(e.z) + e.oy - GROUND[e.type as GroundType].h;
    return {
      h,
      at: (p: V3): V3 => {
        const q = rotY(p, h);
        return [x + q[0], y + q[1], e.z + q[2]];
      },
    };
  }
  const h = Math.atan(dX(e.z)) + (e.gv?.yw ?? 0),
    base: V3 = [X(e.z) + e.ox, Y(e.z) + floor(e.z) + (e.gv?.up ?? 0), e.z],
    /* (nose down a slope) */
    sl = e.gv?.up ? (e.gv.pt ?? 0) : dY(e.z) + floor(e.z + 0.5) - floor(e.z - 0.5);
  return {
    h,
    at: (p: V3): V3 => {
      const q = rotY(p, h);
      return [base[0] + q[0], base[1] + q[1] + q[2] * sl, base[2] + q[2]];
    },
  };
}
/** how far a turret at w (in the world) on something heading h must turn for its guns, which point back along it at
    rest, to face you */
export const aimAt = (w: V3, h: number) => Math.atan2(w[0] - X(G.z) - (G.off || 0), w[2] - G.z) - h;
export function turretYaw(e: Enemy) {
  const p = pose(e),
    f = G.af;
  if (e.gw != null && f) {
    const w = p.at(GROUND[e.type as GroundType].piv);
    return Math.atan2(w[0] - f.p[0], w[2] - f.p[2]) - p.h;
  }
  return aimAt(p.at(GROUND[e.type as GroundType].piv), p.h);
}
