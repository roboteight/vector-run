/* The Hive Queen's shape: where her arms, crest, tail and womb are. The model (render/xeno.ts) faces +z in units of its own and stands on y 0;
   the boss faces -z, in metres before her size, with her middle UP over the ground. */
import type { Boss, V3 } from '../types';

export const U = 8,
  UP = 44,
  /** how high her body rides, and how far she goes in one full stride, in metres */
  RIDE = 3.6,
  STRIDE = 14.2,
  /** how far through her entrance she stops and spreads her crest */
  FLARE_AT = 0.82;
/** 0 and 1 her great arms (her left, her right), 2 and 3 the small pair at her chest, 4 to 6 her petals in three parts, 7 the lure on her stalk */
export const isGreat = (i: number) => i < 2,
  isSmall = (i: number) => i === 2 || i === 3,
  isCrest = (i: number) => i > 3 && i < 7,
  TAIL = 7;
/** a point on the model, in the boss's own terms */
export const queenAt = (x: number, y: number, z: number): V3 => [-x * U, y * U - UP, -z * U];
const side = (i: number) => (i % 2 ? -1 : 1);
/** where a great hand is (s: which side): op how open she is, up how far it has drawn back to throw */
export const hand = (s: number, op: number, up: number): V3 => [s * (5 + op * 0.4 + up * 0.3), RIDE + 0.7 + op * 0.7 + up * 3.2, 5.6 + op * 0.3 - up * 2];
/** the shoulder it hangs from: low and wide, so the arm goes round her petals, not through them (from Chris) */
export const shoulder = (s: number): V3 => [s * 1.35, RIDE + 1.2, 1.7];
export const small = (s: number, op: number): V3 => [s * (0.8 + op * 0.4), RIDE + 0.5, 4.6];
/** her stalk, up off her back and over her, with a lit bulb on the end of it like a lamp */
export const STING: V3[] = [[0, RIDE + 0.4, -2.4], [0, RIDE + 1.6, -5], [0, RIDE + 5, -6], [0, RIDE + 8, -3.4], [0, RIDE + 7.4, -0.4]];
/** the middle of her face, out in front on a low neck */
export const FACE: V3 = [0, RIDE + 2.7, 4];
const CREST = (i: number): V3 => {
  const a = (i - 5) * 1.62;
  return [Math.sin(a) * 2.3, FACE[1] + Math.cos(a) * 2.2, FACE[2] + 0.3];
};
const rise = (b: Boss, i: number) => (b.thr ? Math.sin(Math.min(1, b.thr[i] ?? 0) * Math.PI) : 0);
export const lift = rise;
export const WOMB: V3 = queenAt(0, RIDE - 0.45, 0.35),
  MOUTH: V3 = queenAt(0, FACE[1], FACE[2] + 1.6);
const place = (i: number, b: Boss): V3 => (isGreat(i) ? hand(side(i), b.open ?? 0, rise(b, i)) : isSmall(i) ? small(side(i), b.open ?? 0) : isCrest(i) ? CREST(i) : STING[4]);
export const queenPos = (i: number, b: Boss): V3 => queenAt(...place(i, b));
export const queenBox = (i: number): V3 => (isGreat(i) ? [8, 8, 9] : isSmall(i) ? [4.5, 5, 6] : isCrest(i) ? [8, 9, 7] : [7, 8, 11]);
export const queenMuzzle = (b: Boss, i: number, k: number): V3 => {
  if (i === -1) return MOUTH;
  if (i < -1) return WOMB;
  const p = place(i, b);
  return isCrest(i) ? queenAt(p[0] + ((k % 3) - 1) * 0.6, p[1] + 0.9, p[2]) : queenAt(p[0], p[1], p[2] + (i === TAIL ? 1.8 : 0.9));
};
/** where a foot stands (s: which side, i: front to back) */
export const footAt = (s: number, i: number): V3 => {
  /* (spread wide and low, like a crab's: from Chris) */
  return [s * (6.3 + (i === 1 ? 1.3 : 0)), 0.12, 1.9 - i * 3.4]; // (the front pair stand back from her arms)
};
/** her limbs, as rods you can't shoot or fly through: ends and thickness */
export function queenRods(b: Boss): [V3, V3, number][] {
  const out: [V3, V3, number][] = [[queenAt(0, RIDE + 0.6, 0.6), queenAt(0, FACE[1], 3.4), 7], [queenAt(0, FACE[1], 3.4), queenAt(0, FACE[1], 4.8), 6], [queenAt(0, RIDE + 0.4, -2.4), queenAt(0, RIDE + 1.6, -5), 4]];
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const f = footAt(s, i),
        knee: V3 = [f[0] * 0.66, RIDE + 1.9, (f[2] + 0.85 - i * 1.35) / 2];
      out.push([queenAt(s * 1.2, RIDE - 0.25, 0.85 - i * 1.35), queenAt(...knee), 2.6], [queenAt(...knee), queenAt(...f), 2.4]);
    }
  for (const i of [0, 1]) if (!b.segs[i]?.gone) out.push([queenAt(...shoulder(side(i))), queenAt(...place(i, b)), 2.6]);
  return out;
}
/** her great arms' throws, each frame */
export function queenAim(b: Boss, dt: number) {
  const t = (b.thr ??= [0, 0]);
  for (const i of [0, 1]) if (t[i]) t[i] = t[i] + dt / 1.3 >= 1 ? 0 : t[i] + dt / 1.3;
}
