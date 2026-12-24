/* The Gyre: a great armoured sphere that rolls, then opens. Where its parts are, shared by the game (gyre.ts, orb.ts) and the drawing
   (render/bossGyre.ts). Boss frame: x across (its axle), y up, front toward -z, from the middle of the sphere.
   Shut (b.orb 1) it's a ball R across from its middle, a Gatling gun on each end of the axle: those stay level as it turns. Open
   (b.orb 0) its plates have slid over one another toward its waist: six legs out of the bottom half, two missile turrets up out of
   the top half, which turns right round (b.tw) over the legs.
   What you shoot: the knee of each leg (0 to 5), the missile turrets (6, 7), the Gatling guns (8, 9), and the Prime's two grenade
   launchers (10, 11). Shut, nothing can be hit. With three legs gone it's down for good, and its reactor can rise. */
import type { Boss, V3 } from '../types';
import { swivel } from './gunshipShape';

export const BALL = 26,
  /** how high its middle stands on its legs, and lies once it's down */
  G_STAND = 47,
  G_LIES = 18,
  G_FALL = 3;
const COXA = 8,
  THIGH = 29,
  SHIN = 38,
  CLAW = 18;
export const isGLeg = (i: number) => i < 6;
export const isGPod = (i: number) => i === 6 || i === 7;
export const isGat = (i: number) => i === 8 || i === 9;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  ease = (t: number) => t * t * (3 - 2 * t),
  sd = (i: number) => (i % 2 ? 1 : -1);
export const shut = (b: Boss) => clamp(b.orb ?? 0);
/** how far its plates have slid, then its legs are out, then its turrets are up: one after another as it opens */
export const plates = (b: Boss) => ease(clamp((1 - shut(b)) / 0.5));
export const legsOut = (b: Boss) => ease(clamp((0.8 - shut(b)) / 0.6));
export const podsUp = (b: Boss) => ease(clamp((0.5 - shut(b)) / 0.5));
/** a point on its top half, which turns */
export const onTop = (b: Boss, p: V3): V3 => swivel([0, 0, 0], b.tw ?? 0, 0, p);

/** the way each leg points: three on each side */
export const legDir = (i: number): [number, number] => {
  const a = ((i >> 1) - 1) * 0.95;
  return [sd(i) * Math.cos(a), Math.sin(a)];
};
export function gRest(i: number, down: boolean): [number, number] {
  const d = legDir(i),
    r = down ? 66 : 56;
  return [d[0] * r, d[1] * r];
}
/** a leg now: hip, shoulder, the knee you shoot, ankle and claw, as the Widow's are, but shorter */
export function gLegAt(b: Boss, i: number): { hip: V3; root: V3; knee: V3; ankle: V3; foot: V3; side: V3 } {
  const [dx, dz] = legDir(i),
    down = b.crip === 'down',
    hip: V3 = [dx * 15, -14, dz * 15],
    r = gRest(i, down),
    l = b.legs?.[i],
    foot: V3 = l?.now ?? [r[0], -(b.hgt ?? G_STAND), r[1]],
    w = Math.hypot(foot[0] - hip[0], foot[2] - hip[2]) || 1,
    ox = (foot[0] - hip[0]) / w,
    oz = (foot[2] - hip[2]) / w,
    up = l && l.t < 1 ? Math.sin(l.t * Math.PI) : 0,
    e = (down ? 0.7 : 0.3) + up * 0.4,
    q = (down ? 0.55 : 0.28) - up * 0.8,
    root: V3 = [hip[0] + ox * Math.cos(e) * COXA, hip[1] + Math.sin(e) * COXA, hip[2] + oz * Math.cos(e) * COXA],
    ankle: V3 = [foot[0] - ox * Math.sin(q) * CLAW, foot[1] + Math.cos(q) * CLAW, foot[2] - oz * Math.sin(q) * CLAW],
    d: V3 = [ankle[0] - root[0], ankle[1] - root[1], ankle[2] - root[2]],
    raw = Math.hypot(...d) || 1,
    L = clamp(raw, SHIN - THIGH + 1, SHIN + THIGH - 1),
    u: V3 = [d[0] / raw, d[1] / raw, d[2] / raw],
    a = (THIGH * THIGH - SHIN * SHIN + L * L) / (2 * L),
    h = Math.sqrt(Math.max(0, THIGH * THIGH - a * a)),
    n: V3 = [-u[1] * u[0], 1 - u[1] * u[1], -u[1] * u[2]],
    m = Math.hypot(...n) || 1,
    knee: V3 = [root[0] + u[0] * a + (n[0] / m) * h, root[1] + u[1] * a + (n[1] / m) * h, root[2] + u[2] * a + (n[2] / m) * h],
    /* (folding away: all of it draws up into the ball) */
    k = legsOut(b),
    inn: V3 = [dx * 9, -7, dz * 9],
    f = (p: V3): V3 => (k >= 1 ? p : [inn[0] + (p[0] - inn[0]) * k, inn[1] + (p[1] - inn[1]) * k, inn[2] + (p[2] - inn[2]) * k]);
  return { hip: f(hip), root: f(root), knee: f(knee), ankle: f(ankle), foot: f(foot), side: [-oz, 0, ox] };
}
export function gyrePos(i: number, b: Boss): V3 {
  if (isGLeg(i)) return gLegAt(b, i).knee;
  if (isGPod(i)) return onTop(b, [sd(i) * 12.5, 5 + podsUp(b) * 20, 1]);
  if (isGat(i)) return onTop(b, [sd(i) * (BALL + 3.5 + plates(b) * 4), 0, 0]);
  return onTop(b, [0, 5 + podsUp(b) * 14, sd(i) * 14]);
}
export const gyreBox = (i: number): V3 => (isGLeg(i) ? [5.4, 5.4, 5.4] : isGPod(i) ? [5.4, 4.6, 7] : isGat(i) ? [4, 4, 7] : [4.2, 3.6, 4.2]);
/** its reactor, on a column up between the turrets */
export const gyreCore = (b: Boss): V3 => [0, 13 + b.open * 21, 0];
/** which way a weapon rests, and how far either side it turns. Rolling, both guns point the way it's going */
export const gyreArc = (b: Boss, i: number): [number, number] =>
  isGat(i) && shut(b) > 0.5 ? [0, 0.3] : [b.tw ?? 0, isGat(i) ? 0.7 : 3.14];
/** each missile turret turns right round on its own base, whatever the top half under it is doing. Between salvoes they search, one
    each way: this far off you */
export const podSearch = (b: Boss, i: number) => sd(i) * (0.5 + 1.3 * Math.sin(b.t * 0.62 + i * 1.9));
export const gyreYaw = (b: Boss, i: number) => b.segs?.[i]?.yw ?? (b.tw ?? 0);
/** (level for as long as it's a ball) */
export const gyreEl = (b: Boss, i: number) => (isGat(i) && shut(b) > 0.5 ? 0 : (b.segs?.[i]?.el ?? 0) * podsUp(b));
export function gyreMuzzle(b: Boss, i: number, k: number): V3 {
  if (i < 0) return onTop(b, [k % 2 ? 5 : -5, 1, -BALL - 1]);
  const o = gyrePos(i, b);
  if (isGPod(i)) return swivel(o, gyreYaw(b, i), gyreEl(b, i), [((k % 3) - 1) * 3, (Math.floor((k % 6) / 3) - 0.5) * 3.6, -8]);
  if (isGat(i)) return swivel(o, gyreYaw(b, i), gyreEl(b, i), [0, 0, -14]);
  return swivel(o, gyreYaw(b, i), 0.7, [k % 2 ? 1.7 : -1.7, 0, -6]);
}
