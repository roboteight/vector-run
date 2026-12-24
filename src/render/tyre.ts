/* The one tyre everything on wheels rolls on, after Chris's civilian showroom: a treaded drum, a sidewall ring, and a
   lighter rim with six spokes and a hub. Tracks and railway wheels are something else. */
import type { V3 } from '../types';
import type { Solid } from './solid';

export const SPOKE = '#ffb52e';
/** from x0 (the inner side) to x1 (the outer), its axle at y, z. n: how round (less far away) */
export function tyre(m: Solid, x0: number, x1: number, y: number, z: number, r: number, col: string, spin: number, o: { n?: number; rim?: string; bias?: number } = {}) {
  const n = o.n ?? 14,
    s = Math.sign(x1 - x0),
    /* (its near side is drawn over the bodywork beside it; the far wheels stay behind) */
    bias = m.sees([x1, y, z], [s, 0, 0]) ? (o.bias ?? r * 4) : 0,
    c: V3 = [(x0 + x1) / 2, y, z],
    at = (x: number, a: number, q: number): V3 => [x, y + Math.cos(a) * q, z + Math.sin(a) * q],
    ring = (x: number, q: number, k = n): V3[] => Array.from({ length: k }, (_, i) => at(x, spin + (i / k) * 6.2832, q)),
    round = (x: number, q: number, k = n): V3[] => [...ring(x, q, k), at(x, spin, q)],
    A = ring(x0, r),
    B = ring(x1, r),
    rim = o.rim ?? SPOKE,
    out = x1 + s * r * 0.03;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    m.face([A[i], A[j], B[j], B[i]], c, col, { dark: 0.05, lit: 0.13, lw: 0.8, bias });
  }
  m.face(A, c, col, { dark: 0.04, lit: 0.08, lw: 0.8, det: () => [round(x0, r * 0.62)] });
  m.face(B, c, col, { dark: 0.05, lit: 0.12, lw: 1, bias: bias + 0.01, det: () => [round(x1, r * 0.82), round(x1, r * 0.76)] });
  m.face(ring(out, r * 0.62, 10), c, rim, {
    dark: 0.05,
    lit: 0.12,
    lw: 0.9,
    bias: bias + 0.02,
    dw: 0.9,
    det: () => [...[0, 1, 2].map((k): V3[] => [at(out, spin + k * 1.0472, r * 0.6), at(out, spin + k * 1.0472 + 3.1416, r * 0.6)]), round(out, r * 0.18, 6)],
  });
}
/** a spare on a tailgate at z: the same tyre, facing back. on: how far forward it's painted */
export function spareTyre(m: Solid, x: number, y: number, z: number, r: number, w: number, col: string, rim = SPOKE, on = 0.8) {
  const bias = m.sees([x, y, z], [0, 0, -1]) ? on : 0,
    c: V3 = [x, y, z - w / 2],
    ring = (d: number, q: number, n = 14): V3[] => Array.from({ length: n + 1 }, (_, i) => [x + Math.cos((i / n) * 6.2832) * q, y + Math.sin((i / n) * 6.2832) * q, z - d]),
    out = w + r * 0.03;
  m.tube([x, y, z], [x, y, z - w], r, r, 14, col, { dark: 0.05, lit: 0.13, lw: 0.8, bias });
  m.face(ring(w + 0.005, r).slice(0, 14), c, col, { dark: 0.05, lit: 0.12, lw: 0.8, bias: bias + 0.05, det: () => [ring(w + 0.005, r * 0.82), ring(w + 0.005, r * 0.76)] });
  m.face(ring(out, r * 0.62, 10).slice(0, 10), c, rim, {
    dark: 0.05,
    lit: 0.12,
    lw: 0.9,
    bias: bias + 0.1,
    dw: 0.9,
    det: () => [...[0, 1, 2].map((k): V3[] => [0, 3.1416].map((e): V3 => [x + Math.cos(k * 1.0472 + e) * r * 0.6, y + Math.sin(k * 1.0472 + e) * r * 0.6, z - out])), ring(out, r * 0.18, 6)],
  });
}
