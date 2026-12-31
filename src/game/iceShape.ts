/* The Icebreaker's shape: where its tracks, guns and heart are. The model (render/xenoCraft.ts, breaker) faces +z in units of its own; the boss
   faces -z, in metres before its size, with its middle UP over the ground. */
import type { Boss, V3 } from '../types';

export const U = 8,
  UP = 20;
/** a point on the model, in the boss's own terms */
export const iceAt = (x: number, y: number, z: number): V3 => [-x * U, y * U - UP, -z * U];
/** four tracks; the great gun on its deck; an eye on each watchtower; a launcher in the quills either side at the back; and a rack each side of its prow */
export const isIceTrack = (i: number) => i < 4,
  GUN_AT: V3 = [0, 3.5, 1.7],
  RACK: V3 = [1.95, 2.15, 3.3];
export const ICE_POS: V3[] = [
  iceAt(2.6, 0.78, 2.2), iceAt(-2.6, 0.78, 2.2), iceAt(2.6, 0.78, -2.35), iceAt(-2.6, 0.78, -2.35),
  iceAt(0, 3.6, 2.9),
  iceAt(1.15, 5.1, 3), iceAt(-1.15, 5.1, 3),
  iceAt(1.95, 5.2, -4), iceAt(-1.95, 5.2, -4),
  iceAt(RACK[0], RACK[1], RACK[2] + 0.4), iceAt(-RACK[0], RACK[1], RACK[2] + 0.4),
];
export const ICE_BOX: V3[] = [
  [6, 6.5, 14], [6, 6.5, 14], [6, 6.5, 14], [6, 6.5, 14],
  [4, 4, 10], [4, 4.6, 4], [4, 4.6, 4], [5, 8, 7], [5, 8, 7], [4, 4, 6], [4, 4, 6],
];
export const HEART: V3 = iceAt(0, 3.6, -0.2);
export const iceTorn = (b: Boss) => b.xf ?? 0;
export function iceMuzzle(b: Boss, i: number, k: number): V3 {
  /* (torn open: out of its jaws, or up out of its back) */
  if (i === -1) return iceAt((k % 3 - 1) * 0.3, 1.7, 7);
  if (i < -1) return iceAt(k % 2 ? 0.8 : -0.8, 4.4, -2);
  if (i === 4) {
    const a = b.segs[4]?.yw ?? 0,
      p = iceAt(...GUN_AT);
    return [p[0] + Math.sin(a) * 31, p[1], p[2] - Math.cos(a) * 31];
  }
  const p = ICE_POS[i];
  if (i > 8) return [p[0] + ((k % 2) - 0.5) * 4, p[1] + (k > 1 ? 1.6 : -1.6), p[2] - 6];
  if (i > 6) return [p[0], p[1] + 7, p[2] + (k % 3) * 3];
  return p;
}
