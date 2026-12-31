/* The Hive Queen's shape ("The Brood Mother", one of nine drafts, picked by Chris, who asked for more weapons on her): where her pincers, crown, guns, lamp and sac are.
   The model (render/brood.ts) faces +z in units of its own and stands on y 0; the boss faces -z, in metres before her size, with her middle UP
   over the ground. */
import { G } from '../state';
import type { Boss, V3 } from '../types';
import { bLocal, levAim } from './bossShape';
import { swivel } from './gunshipShape';

export const U = 8,
  UP = 44,
  /** how far she goes in one full stride, in metres, and how far each foot swings either side of where it stands */
  STRIDE = 20.6,
  SWING = 0.8,
  /** how far through her entrance she stops and spreads her crown */
  FLARE_AT = 0.82;
/** 0 and 1 her pincers (her left, her right), 2 and 3 the bone guns on her shoulders, 4 to 6 her crown in three parts, 7 the lamp on her tail, 8 and 9 the
    egg launchers on her flanks, 10 and 11 the spine guns on her front knees */
export const isGreat = (i: number) => i < 2,
  isSmall = (i: number) => i === 2 || i === 3,
  isCrest = (i: number) => i > 3 && i < 7,
  TAIL = 7,
  isNest = (i: number) => i === 8 || i === 9,
  isSpine = (i: number) => i === 10 || i === 11;
/** a point on the model, in the boss's own terms */
export const queenAt = (x: number, y: number, z: number): V3 => [-x * U, y * U - UP, -z * U];
const side = (i: number) => (i % 2 ? -1 : 1);
/** where a pincer's wrist is (s: which side): op how open she is, up how far it has drawn back to throw */
export const hand = (s: number, op: number, up: number): V3 => [s * (3.7 + op * 0.7 + up * 0.8), 2.5 + op * 0.8 + up * 3.6, 6.4 - up * 2.4];
export const shoulder = (s: number): V3 => [s * 1.9, 4.6, 2.9];
/** the bone guns, up on her shoulders either side of her crown */
export const small = (s: number): V3 => [s * 2.75, 7.7, 1.2];
/** the egg launchers on her flanks */
export const nest = (s: number): V3 => [s * 4.3, 6.9, -2.9];
/** her tail, up from behind the sac and over it, with a lit bulb on the end of it like a lamp */
export const STING: V3[] = [[0, 6.6, -9], [0, 9.6, -11.2], [0, 13.2, -9.2], [0, 14, -5.4], [0, 12.8, -2.8]];
/** her face, low in front, and the sac's bud, which swells up between her plates as they part */
export const FACE: V3 = [0, 3.5, 4.3],
  BUD: V3 = [0, 9, -2.8];
const CREST = (i: number): V3 => {
  const a = (i - 5) * 0.86;
  return [Math.sin(a) * 1.9, FACE[1] + 0.6 + Math.cos(a) * 1.9, FACE[2] - 0.6];
};
export const lift = (b: Boss, i: number) => (b.thr ? Math.sin(Math.min(1, b.thr[i] ?? 0) * Math.PI) : 0);
export const WOMB: V3 = queenAt(...BUD),
  MOUTH: V3 = queenAt(0, FACE[1] - 0.2, FACE[2] + 2.2);
/* her legs: three a side, up to a high knee and down to a round foot */
export const THIGH = 4.3,
  SHIN = 6.2;
export const hipAt = (s: number, i: number): V3 => [s * (1.8 + i * 0.3), 4, 2.2 - i * 1.9];
/** where a foot stands (s: which side, i: front to back) */
export const footAt = (s: number, i: number): V3 => [s * (6.6 + (i === 1 ? 0.9 : 0)), 0.35, 4.6 - i * 4.3];
/** her step: how far a foot has come from where it stands, w strides on */
export function stepAt(w: number, s: number, i: number): V3 {
  const k = (((w + ((i + (s > 0 ? 0 : 1)) % 2) * 0.5) % 1) + 1) % 1;
  if (k < 0.62) return [0, 0, SWING * (1 - (k / 0.62) * 2)];
  const u = (k - 0.62) / 0.38;
  return [0, Math.sin(u * Math.PI) * 0.9, SWING * (u * 2 - 1)];
}
export function kneeAt(hip: V3, foot: V3): V3 {
  const v: V3 = [foot[0] - hip[0], foot[1] - hip[1], foot[2] - hip[2]],
    far = Math.hypot(...v) || 1,
    d = Math.min(THIGH + SHIN - 0.01, far),
    n = v.map((x) => x / far) as V3,
    k = (THIGH * THIGH - SHIN * SHIN + d * d) / (2 * d),
    h = Math.sqrt(Math.max(0, THIGH * THIGH - k * k)),
    p: V3 = [Math.sign(foot[0]) * 0.55, 1.4, 0],
    dot = p[0] * n[0] + p[1] * n[1] + p[2] * n[2],
    q: V3 = [p[0] - n[0] * dot, p[1] - n[1] * dot, p[2] - n[2] * dot],
    L = Math.hypot(...q) || 1;
  return [hip[0] + n[0] * k + (q[0] * h) / L, hip[1] + n[1] * k + (q[1] * h) / L, hip[2] + n[2] * k + (q[2] * h) / L];
}
/** a leg as it is now: dir which way she's walking from the way she faces */
export function legAt(w: number, dir: number, s: number, i: number, y = 0): { hip: V3; knee: V3; foot: V3 } {
  const h = hipAt(s, i),
    hip: V3 = [h[0], h[1] + y, h[2]],
    f = footAt(s, i),
    g = stepAt(w, s, i),
    foot: V3 = [f[0] + g[2] * Math.sin(dir), f[1] + g[1], f[2] + g[2] * Math.cos(dir)];
  return { hip, knee: kneeAt(hip, foot), foot };
}
const legNow = (b: Boss, s: number, i: number) => legAt((b.mv?.[1] ?? 0) / STRIDE, (b.hips ?? b.yaw ?? 0) - (b.yaw ?? 0), s, i);
const place = (i: number, b: Boss): V3 => {
  const s = side(i);
  if (isGreat(i)) {
    const h = hand(s, b.open ?? 0, lift(b, i));
    return [h[0], h[1], h[2] + 1.8];
  }
  if (isSpine(i)) {
    const k = legNow(b, s, 0).knee;
    return [k[0], k[1] + 0.95, k[2] + 0.2];
  }
  return isSmall(i) ? small(s) : isCrest(i) ? CREST(i) : isNest(i) ? nest(s) : STING[4];
};
export const queenPos = (i: number, b: Boss): V3 => queenAt(...place(i, b));
export const queenBox = (i: number): V3 => (isGreat(i) ? [8, 7, 13] : isSmall(i) ? [5, 5, 8] : isCrest(i) ? [7, 8, 6] : isNest(i) ? [8, 8, 8] : isSpine(i) ? [5, 5, 7] : [7, 8, 9]);
/** which way a gun points at rest, and how far either side it can turn; nothing for what she just throws with */
export const queenArc = (i: number): [number, number] | null => (isSmall(i) ? [0, 1.2] : isSpine(i) ? [0, 1.4] : isNest(i) ? [side(i) > 0 ? -0.35 : 0.35, 0.8] : null);
export const queenYaw = (b: Boss, i: number) => b.segs?.[i]?.yw ?? queenArc(i)?.[0] ?? 0;
export const queenEl = (b: Boss, i: number) => (isNest(i) ? 0.85 : (b.segs?.[i]?.el ?? 0));
/** which way a gun points, on the model */
export const queenDir = (b: Boss, i: number): V3 => {
  const d = swivel([0, 0, 0], queenYaw(b, i), queenEl(b, i), [0, 0, -1]);
  return [-d[0], d[1], -d[2]];
};
/** where each of a launcher's tubes is, across its mouth */
export const TUBES: [number, number][] = [[0, 0], [0.62, 0.36], [-0.62, 0.36], [0.5, -0.5], [-0.5, -0.5]];
/** what the flaps down her back fire: eight of them, front to back, a side at a time */
export const FLAPS = 8;
const flapAt = (k: number): V3 => {
  const z = -1.2 - ((k >> 1) + 1) * 1.7,
    R = 3.7 * Math.sqrt(Math.max(0.2, 1 - ((z + 4.6) / 5.4) ** 2));
  return [(k % 2 ? -1 : 1) * R * 0.68, 5.7 + R * 0.92, z - 0.3];
};
export const queenMuzzle = (b: Boss, i: number, k: number): V3 => {
  if (i === -1) return MOUTH;
  if (i === -3) return queenAt(...flapAt(k));
  if (i < -1) return WOMB;
  const p = place(i, b),
    out = (x: number, y: number, z: number) => swivel(queenAt(...p), queenYaw(b, i), queenEl(b, i), [x * U, y * U, -z * U]);
  if (isSmall(i)) return out(k % 2 ? 0.24 : -0.24, 0, 2.7);
  if (isSpine(i)) return out(0, 0, 1.9);
  if (isNest(i)) return out(TUBES[k % 5][0], TUBES[k % 5][1], 1.9);
  return isCrest(i) ? queenAt(p[0] + ((k % 3) - 1) * 0.6, p[1] + 1.4, p[2]) : queenAt(p[0], p[1], p[2] + (i === TAIL ? 1.8 : 1.2));
};
/** her body and limbs, as rods you can't shoot or fly through: ends and thickness */
export function queenRods(b: Boss): [V3, V3, number][] {
  const out: [V3, V3, number][] = [
    [queenAt(0, 5.7, -3.2), queenAt(0, 5.7, -7), 24],
    [queenAt(0, 5.2, -1), queenAt(0, 5, 2.6), 13],
    [queenAt(0, 3.6, 3.6), queenAt(0, 3.4, 5.4), 6],
    [queenAt(...STING[1]), queenAt(...STING[2]), 3.4],
    [queenAt(...STING[2]), queenAt(...STING[3]), 3],
  ];
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const l = legNow(b, s, i);
      out.push([queenAt(...l.hip), queenAt(...l.knee), 5], [queenAt(...l.knee), queenAt(...l.foot), 4]);
    }
  for (const i of [0, 1]) if (!b.segs[i]?.gone) out.push([queenAt(...shoulder(side(i))), queenAt(...hand(side(i), b.open ?? 0, lift(b, i))), 5]);
  return out;
}
/** her pincers' throws and which way her guns point, each frame */
export function queenAim(b: Boss, dt: number) {
  const t = (b.thr ??= [0, 0]);
  for (const i of [0, 1]) if (t[i]) t[i] = t[i] + dt / 1.3 >= 1 ? 0 : t[i] + dt / 1.3;
  b.flp = Math.max(0, Math.min(1, (b.flp ?? 0) + (b.t < (b.flpT ?? 0) ? dt : -dt) * 3.2));
  if (!G?.af || G.boss !== b) return;
  const q = bLocal(G.af.p);
  for (const g of b.segs) {
    const arc = !g.gone && queenArc(g.i);
    if (!arc) continue;
    const o = queenPos(g.i, b),
      off = Math.atan2(Math.sin(levAim(b, o) - arc[0]), Math.cos(levAim(b, o) - arc[0])),
      want = arc[0] + Math.max(-arc[1], Math.min(arc[1], off)),
      el = Math.max(-0.7, Math.min(0.6, Math.atan2(q[1] - o[1], Math.hypot(q[0] - o[0], q[2] - o[2]))));
    g.yw = (g.yw ?? arc[0]) + Math.max(-2 * dt, Math.min(2 * dt, want - (g.yw ?? arc[0])));
    g.el = (g.el ?? 0) + (el - (g.el ?? 0)) * Math.min(1, dt * 4);
  }
}
