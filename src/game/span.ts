/* The suspension bridge's shape (drawn in render/bridge.ts), and how everything in the air keeps clear of it: whatever comes down the road at you stays
   between the ropes and under the towers' crossbeams, and whatever circles or sweeps across goes over the top of the cables. */
import { G } from '../state';

/** half the deck's width, how far out the cables hang, the tops of the towers, and the cables' lowest point */
export const DECK = 13,
  CABLE = 15.5,
  TOP = 46,
  SAG = -8;
type Br = { z0: number; z1: number };
/** how far it is from one tower to the next; they stand half-way along each span */
export const spanOf = (b: Br) => (b.z1 - b.z0) / Math.max(2, Math.round((b.z1 - b.z0) / 290));
/** how high the cables are: at the top over each tower, and down to the deck half-way to the next */
export const cableAt = (b: Br, z: number) => {
  const u = Math.abs((((z - b.z0) / spanOf(b)) % 1) - 0.5) * 2;
  return SAG + (TOP - 2 - SAG) * (1 - u) ** 2;
};
const on = (z: number) => {
  const b = G.L.convoy?.br;
  return b && z > b.z0 && z < b.z1 ? b : null;
};
/** the lowest something may fly here to pass over the bridge's cables and towers. It comes down again well outside them */
export function overSpan(x: number, z: number) {
  const b = on(z);
  if (!b) return -Infinity;
  const a = Math.abs(x),
    top = cableAt(b, z) + 7;
  /* (the towers' legs reach 21 out) */
  return a < 27 ? top : top - (a - 27) * 2.6;
}
/** on the road, between the ropes: how far across something is once it's kept clear of them, and the highest it may be, which comes down to pass
    under each tower's first crossbeam */
export function inSpan(x: number, z: number) {
  const b = G.L.convoy?.br;
  if (!b) return x;
  /* (closing in over the last stretch before the bridge, and out again after it) */
  const k = Math.max(0, Math.min(1, (z - b.z0 + 70) / 70, (b.z1 + 70 - z) / 70));
  return x + (9.5 * Math.tanh(x / 9.5) - x) * k;
}
export function roofSpan(z: number) {
  const b = on(z);
  if (!b) return Infinity;
  const s = spanOf(b),
    ahead = (((b.z0 + s / 2 - (z - 8)) % s) + s) % s;
  return z - 8 > b.z1 - s / 2 ? Infinity : 11 + Math.max(0, ahead - 38) * 0.9;
}
/** whether the bridge is here or coming up within d */
export const spanNear = (z: number, d: number) => {
  const b = G.L.convoy?.br;
  return !!b && z + d > b.z0 && z < b.z1;
};
