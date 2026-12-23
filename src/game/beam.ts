/* Where the Leviathan's laser points in the open. On its own, so the drawing code (and with it the enemy guide's page,
   which has none of the game's display) can use it without bringing the whole game along. */
import type { Boss, V3 } from '../types';

/** across the line from p to q, level: the way "to one side" goes for something firing from p */
export const side = (p: V3, q: V3): [number, number] => {
  const dx = q[0] - p[0],
    dz = q[2] - p[2],
    d = Math.hypot(dx, dz) || 1;
  return [-dz / d, dx / d];
};

/** where its laser is pointing now: across the course you were on as it fired, so turning off it saves you */
export function beamAt(b: Boss, from: V3): V3 {
  const o = b.lzO!,
    t = (b.lzT ?? 0) + 0.3,
    p: V3 = [o.p[0] + o.v[0] * t, o.p[1] + o.v[1] * t, o.p[2] + o.v[2] * t],
    s = side(from, p),
    off = (b.lzB ?? 0) + (b.lzD ?? 1) * (b.lzS ?? 0);
  return [p[0] + s[0] * off, p[1] - 1, p[2] + s[1] * off];
}
