/* The Whiteout's shape: where its arms, racks and heart are. The model (render/yeti.ts) faces +z in units of its own and stands on y 0; the boss
   faces -z, in metres before its size, with its middle UP over the ice. */
import type { Boss, V3 } from '../types';

export const U = 7,
  UP = 48,
  /** the middle of its shoulder wheels, and the lengths of its arms */
  SH: V3 = [3, 7, 0.2],
  UPPER = 2.2,
  FORE = 2.2;
/** 0 and 1 its cannon arms (its left, its right), 2 and 3 the spinning guns, 4 and 5 the missile racks in its hump */
export const isArm = (i: number) => i < 4,
  isSpin = (i: number) => i === 2 || i === 3;
/** a point on the model, in the boss's own terms */
export const whiteAt = (x: number, y: number, z: number): V3 => [-x * U, y * U - UP, -z * U];

const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** an arm on a shoulder wheel (s: which shoulder), in the model's terms. a: which way it's turned; w: 0 aims its forearm ahead, 1 flings it
    straight out. Its shoulder end, its elbow, and the way its forearm points */
export function armAt(s: number, a: number, w: number): { c: V3; d: V3; e: V3; dir: V3 } {
  const d: V3 = [0, -Math.cos(a), -Math.sin(a)],
    c: V3 = [s * (SH[0] + 0.35), SH[1], SH[2]],
    e: V3 = [c[0] + s * 0.5, c[1] + d[1] * UPPER, c[2] + d[2] * UPPER],
    /* (held low, it reaches down and ahead; held high, it aims over the shoulder) */
    f = mix([-s * 0.08, -0.18 - 0.34 * Math.max(0, -d[1]), 1], [s * 0.06, d[1], d[2]], w),
    n = Math.hypot(...f);
  return { c, d, e, dir: [f[0] / n, f[1] / n, f[2] / n] };
}
/** its shoulder wheels in a fight: how far round each has turned, and how much of a windmill it is */
export const wheels = (b: Boss) => (b.whl ??= [{ a: 0, w: 0, to: 0 }, { a: Math.PI, w: 0, to: Math.PI }]);
const mine = (b: Boss, i: number) => {
  const q = wheels(b)[i % 2];
  return armAt(i % 2 ? -1 : 1, q.a + (isSpin(i) ? Math.PI : 0), q.w);
};
/** a place along its forearm, out from the elbow */
const along = (b: Boss, i: number, k: number): V3 => {
  const { e, dir } = mine(b, i);
  return whiteAt(e[0] + dir[0] * k, e[1] + dir[1] * k, e[2] + dir[2] * k);
};
export const HEART: V3 = whiteAt(0, 6.8, 1.4),
  MOUTH: V3 = whiteAt(0, 8, 4.4);
const RACK = (i: number): V3 => whiteAt(i === 4 ? 1.05 : -1.05, 9.55, 0.7);
export const whitePos = (i: number, b: Boss): V3 => (isArm(i) ? along(b, i, 1.7) : RACK(i));
export const whiteBox = (i: number): V3 => (isSpin(i) ? [6, 6, 11] : isArm(i) ? [7.5, 7.5, 10] : [5, 5, 6]);
export const whiteMuzzle = (b: Boss, i: number, k: number): V3 => {
  if (i === -1) return MOUTH;
  if (i > 3) {
    const p = RACK(i);
    return [p[0] + ((k % 3) - 1) * 2.2, p[1] + (k > 2 ? 1.6 : -1.2), p[2] - 6];
  }
  return along(b, i, isSpin(i) ? 4 : 3.2);
};
/** its limbs, as rods you can't shoot or fly through: ends and thickness */
export function whiteRods(b: Boss): [V3, V3, number][] {
  const out: [V3, V3, number][] = [[whiteAt(0, 8.4, 2), whiteAt(0, 8.2, 4), 8]];
  for (const s of [-1, 1]) out.push([whiteAt(s * 1.9, 4.5, 0), whiteAt(s * 1.95, 0.6, 0.5), 6]);
  for (let i = 0; i < 4; i++) {
    if (b.segs[i]?.gone) continue;
    const { c, e } = mine(b, i);
    out.push([whiteAt(...c), whiteAt(...e), 4], [whiteAt(...e), along(b, i, 3), 5]);
  }
  return out;
}
/** how far through its entrance it breaks out of the ice, and a full stride, in metres */
export const OUT_AT = 0.55,
  STRIDE = 25;
/** which foot it's standing on as it walks: 0 with both down, up to 1 with all its weight on its left, -1 on its right (step: how far through a
    stride it is, as xeno.ts's stride() counts it) */
export function stance(step: number): number {
  const air = (ph: number) => {
    const k = (((step + ph) % 1) + 1) % 1;
    return k < 0.62 ? 0 : Math.sin(((k - 0.62) / 0.38) * Math.PI);
  };
  return air(0.5) - air(0);
}
/** its weight going over from foot to foot (from Chris: like the Bastion): how far it leans to the side and sinks, for how fast it's walking, 0 to 1 */
export function heft(b: Boss, walk: number, e: number): number {
  const on = stance((b.mv?.[1] ?? 0) / STRIDE) * walk,
    ty = (b.yaw ?? 0) - (b.hips ?? b.yaw ?? 0);
  b.roll = (b.roll ?? 0) + (on * 0.13 * Math.cos(ty) - (b.roll ?? 0)) * e;
  b.pitch = (b.pitch ?? 0) - on * 0.13 * Math.sin(ty) * e;
  /* (its head drops a moment after the rest of it, and comes back up last) */
  b.nod = (b.nod ?? 0) + (Math.abs(stance((b.mv?.[1] ?? 0) / STRIDE - 0.05)) * walk - (b.nod ?? 0)) * Math.min(1, e * 1.3);
  return Math.abs(on) * 3;
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** its shoulder wheels: each now and then turns half way to swap its arms over, and both whirl when it means them to */
export function turnWheels(b: Boss, dt: number, calm: boolean) {
  const mill = (b.mil = Math.max(0, (b.mil ?? 0) - dt)) > 0;
  wheels(b).forEach((q, i) => {
    if (mill) {
      q.w = Math.min(1, q.w + dt * 3);
      q.a += dt * (calm ? 3 : 7) * q.w;
      q.to = Math.ceil(q.a / Math.PI) * Math.PI;
      return;
    }
    q.w = Math.max(0, q.w - dt * 2.5);
    q.next = (q.next ?? 5 + i * 3.5) - dt;
    if (q.next <= 0) {
      q.next = 8;
      q.to += Math.PI;
    }
    q.a += clamp(q.to - q.a, 0, dt * 3.4);
  });
}
