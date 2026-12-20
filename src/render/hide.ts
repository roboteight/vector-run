/* What's hidden behind the city's buildings. The city (render/city.ts) lists its buildings here each frame. */
import { C } from './camera';

/** the buildings near you this frame, boxed in world units, for telling what's hidden behind them */
export const near: { x0: number; x1: number; z0: number; z1: number; top: number }[] = [];
export function hidden(x: number, y: number, z: number) {
  const dz = z - C.z;
  if (dz < 1) return false;
  for (const b of near) {
    if (b.z0 >= z - 0.5 || b.z1 <= C.z) continue;
    const t0 = Math.max(0, (b.z0 - C.z) / dz),
      t1 = Math.min(1, (b.z1 - C.z) / dz);
    for (const t of [t0, (t0 + t1) / 2, t1]) {
      const px = C.x + (x - C.x) * t;
      if (t < 0.995 && px > b.x0 && px < b.x1 && C.y + (y - C.y) * t < b.top) return true;
    }
  }
  return false;
}
