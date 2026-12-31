/* Coming down onto a new world: the ground lies far below where you start, and rises to meet you as you settle onto your way across it. */
import { G } from '../state';
import { ease } from './track';

const DEEP = 62;
/** how much lower than usual the ground is at z (only where you've come down from space, never on the flight away) */
export function below(z: number) {
  const f = G?.L?.fall;
  return f && z < f ? DEEP * (1 - ease(Math.max(0, z / f))) : 0;
}
