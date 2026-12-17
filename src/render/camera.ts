/* The first-person camera: world → camera space → screen, with near-plane clipping. */
import { F, FAR, H, NEAR, W } from '../config';
import { ctx } from '../dom';
import { G } from '../state';
import type { V2, V3 } from '../types';

export interface Camera {
  x: number;
  y: number;
  z: number;
  cy: number;
  sy: number;
  cp: number;
  sp: number;
  yaw: number;
  pitch: number;
}
export let C: Camera = null!;
export const setCam = (c: Camera) => (C = c);

/** world point → camera space (x right, y up, z forward) */
export function cs(x: number, y: number, z: number): V3 {
  const dx = x - C.x,
    dy = y - C.y,
    dz = z - C.z,
    x1 = dx * C.cy - dz * C.sy,
    z1 = dx * C.sy + dz * C.cy;
  return [x1, dy * C.cp - z1 * C.sp, dy * C.sp + z1 * C.cp];
}
/** camera space → world point (the reverse of cs) */
export function wsOf(v: V3): V3 {
  const dy = v[1] * C.cp + v[2] * C.sp,
    z1 = -v[1] * C.sp + v[2] * C.cp;
  return [C.x + v[0] * C.cy + z1 * C.sy, C.y + dy, C.z - v[0] * C.sy + z1 * C.cy];
}
/** the point where segment a→b crosses the near plane */
export function clip(a: V3, b: V3): V3 {
  const t = (NEAR - a[2]) / (b[2] - a[2]);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR];
}
/** clip a polygon to the near plane */
export function clipN(poly: V3[]): V3[] {
  const out: V3[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length],
      ia = a[2] >= NEAR,
      ib = b[2] >= NEAR;
    if (ia) out.push(a);
    if (ia !== ib) out.push(clip(a, b));
  }
  return out;
}
/** camera space → screen */
export const pj = (v: V3): V2 => [W / 2 + (v[0] / v[2]) * F, H / 2 - (v[1] / v[2]) * F];
/** add a clipped camera-space segment to the current path */
export function seg2(a: V3, b: V3) {
  if ((a[2] < NEAR && b[2] < NEAR) || (a[2] > FAR + 20 && b[2] > FAR + 20)) return;
  if (a[2] < NEAR) a = clip(a, b);
  else if (b[2] < NEAR) b = clip(b, a);
  const u = pj(a),
    v = pj(b);
  ctx.moveTo(u[0], u[1]);
  ctx.lineTo(v[0], v[1]);
}
/** the reverse of toScr: a point on the rolled, shaken screen → where it is on the unrolled view */
export function fromScr(x: number, y: number): V2 {
  const R = G.roll + (G.droll || 0),
    dx = x - W / 2 - G.shx,
    dy = y - H / 2 - G.shy,
    c = Math.cos(R),
    s = Math.sin(R);
  return [W / 2 + dx * c + dy * s, H / 2 - dx * s + dy * c];
}
/** screen point → where it lands after the view's roll and shake (for hit-testing the reticle) */
export function toScr(x: number, y: number): V2 {
  const R = G.roll + (G.droll || 0),
    dx = x - W / 2,
    dy = y - H / 2,
    c = Math.cos(R),
    s = Math.sin(R);
  return [W / 2 + dx * c - dy * s + G.shx, H / 2 + dx * s + dy * c + G.shy];
}
