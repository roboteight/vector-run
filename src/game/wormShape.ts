/* The Devourer's body: its head goes where it's sent, and the rest follows along the line the head took, so it swims, arches and dives as one
   animal. Shared by the rail (game/worm.ts), the fight and the drawing. All in world coordinates. */
import type { Boss, V3 } from '../types';
import { X, Y } from '../level/track';

export interface Worm {
  /** the way its head has come, newest first, and its body laid along it: its head, then the end of each segment */
  trail: V3[];
  sp: V3[];
  /** how wide its jaws are, and how high the sand is anywhere */
  jaw: number;
  /** how far its ridge of sand has risen (0 to 1), and when that was last worked out */
  up?: number;
  upT?: number;
  g: (x: number, z: number) => number;
}
/** segments, its length, and metres to a unit of its model */
export const SEGS = 46,
  LONG = 430,
  K = 6,
  /** how high its middle is counted from the sand */
  MID = 40;
/** its glowing rings: which segments they're on, from the head down */
export const RINGS = [3, 6, 9, 12, 15, 18, 21, 24];
export const wide = (i: number) => 2.75 * K * (1 - (i / SEGS) ** 2.2 * 0.86);
const add = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** lay its body along the trail (and straight down into the sand, past the end of it) */
export function lay(w: Worm) {
  const step = LONG / SEGS,
    out: V3[] = [w.trail[0]];
  let left = step;
  for (let i = 0; i + 1 < w.trail.length && out.length <= SEGS; i++) {
    let p = w.trail[i];
    const q = w.trail[i + 1];
    let d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    while (d >= left && out.length <= SEGS) {
      p = add(p, [q[0] - p[0], q[1] - p[1], q[2] - p[2]], left / d);
      out.push(p);
      d -= left;
      left = step;
    }
    left -= d;
  }
  const end = out[out.length - 1];
  for (let i = 1; out.length <= SEGS; i++) out.push([end[0], end[1] - step * i, end[2]]);
  w.sp = out;
}
/** its head moves on to here */
export function lead(w: Worm, p: V3) {
  const t = w.trail,
    q = t[1] ?? t[0];
  if (t.length < 2 || Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 4) t.unshift(p);
  else t[0] = p;
  let far = 0;
  for (let i = 1; i < t.length; i++) if ((far += Math.hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1], t[i][2] - t[i - 1][2])) > LONG + 20) t.length = i + 1;
  lay(w);
}
export const newWorm = (p: V3, g: Worm['g']): Worm => {
  const w: Worm = { trail: [p, [p[0], p[1] - LONG - 30, p[2]]], sp: [], jaw: 0, g };
  lay(w);
  return w;
};
/** a point along it, 0 its head to 1 its tail */
export function along(w: Worm, k: number): V3 {
  const f = Math.max(0, Math.min(SEGS - 1e-4, k * SEGS)),
    i = Math.floor(f);
  return add(w.sp[i], [w.sp[i + 1][0] - w.sp[i][0], w.sp[i + 1][1] - w.sp[i][1], w.sp[i + 1][2] - w.sp[i][2]], f - i);
}
/** is this segment showing above the sand? */
export const shows = (w: Worm, i: number, by = 0.6) => {
  const p = along(w, (i + 0.5) / SEGS);
  return p[1] + wide(i) * by > w.g(p[0], p[2]);
};
/** the way its head points */
export function heading(w: Worm): V3 {
  const a = w.sp[0],
    b = w.sp[1],
    d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) || 1;
  return [(a[0] - b[0]) / d, (a[1] - b[1]) / d, (a[2] - b[2]) / d];
}
/** its open mouth, a little in front of its head */
export const mouth = (w: Worm): V3 => add(w.sp[0], heading(w), 1.2 * K);

/** reared up out of the sand at h, leaning over the way dir points: e is how far up it has come (0 to 1), tall and far how high and how far its head
    reaches, and sway how far to one side it's leaning */
export function rear(w: Worm, h: V3, dir: number, e: number, tall: number, far: number, sway = 0) {
  const P: [number, number][] = [[0, -30], [-0.12, 0.3 * tall], [-0.02, 0.72 * tall], [0.38, 0.98 * tall], [0.8, 0.86 * tall], [1, 0.62 * tall]],
    s = Math.sin(dir),
    c = Math.cos(dir),
    at = (u: number): V3 => {
      const f = Math.max(0, Math.min(P.length - 1.0001, u * (P.length - 1))),
        i = Math.floor(f),
        t = f - i,
        g = (n: number) => P[Math.max(0, Math.min(P.length - 1, n))],
        cr = (j: 0 | 1) => {
          const [a, b, q, d] = [g(i - 1)[j], g(i)[j], g(i + 1)[j], g(i + 2)[j]];
          return b + 0.5 * t * (q - a + t * (2 * a - 5 * b + 4 * q - d + t * (3 * (b - q) + d - a)));
        },
        o = cr(0) * far,
        x = sway * u * u;
      return [h[0] + s * o + c * x, h[1] + cr(1), h[2] + c * o - s * x];
    },
    N = 26,
    t: V3[] = [];
  for (let i = N; i >= 0; i--) t.push(at((e * i) / N));
  t.push([h[0], h[1] - LONG - 30, h[2]]);
  w.trail = t;
  lay(w);
}

/** a point in the world, in the boss's own terms (it's never turned: its body does all the turning) */
const own = (b: Boss, p: V3): V3 => {
  const S = b.S || 1;
  return [(p[0] - X(b.z) - b.ox) / S, (p[1] - Y(b.z) - b.oy) / S, (p[2] - b.z) / S];
};
export const ringPos = (i: number, b: Boss): V3 => (b.wm ? own(b, along(b.wm, (RINGS[i] + 0.5) / SEGS)) : [0, -i * 8, 0]);
export const throatPos = (b: Boss): V3 => (b.wm ? own(b, mouth(b.wm)) : [0, 0, 0]);
/** how far its spikes stand out from its skin */
const SKIN = 6;
/** its body, as rods you can't fly into: its skin, spikes and all */
export function wormRods(b: Boss): [V3, V3, number][] {
  const w = b.wm;
  if (!w) return [];
  const o: [V3, V3, number][] = [];
  for (let i = 0; i < SEGS; i += 2) if (shows(w, i)) o.push([own(b, w.sp[i]), own(b, w.sp[Math.min(SEGS, i + 2)]), wide(i) + SKIN]);
  return o;
}
/** is this ring (or its throat) above the sand? */
export const ringUp = (b: Boss, i: number) => !!b.wm && shows(b.wm, RINGS[i], 0.2);
export const headUp = (b: Boss) => {
  const w = b.wm;
  return !!w && w.sp[0][1] > w.g(w.sp[0][0], w.sp[0][2]) + 4;
};
