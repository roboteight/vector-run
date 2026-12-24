/* 3D wireframe meshes: faceted and spiky, like the concept art. A mesh is vertices plus edge index pairs. */
import { rng } from '../level/rng';
import type { V3 } from '../types';

export interface Mesh {
  v: V3[];
  e: number[];
}
const nrm = (p: V3): V3 => {
  const l = Math.hypot(...p);
  return p.map((c) => c / l) as V3;
};
/** connect every pair of vertices closer than max */
const edgesBy = (v: V3[], max: number) => {
  const e: number[] = [];
  for (let i = 0; i < v.length; i++)
    for (let j = i + 1; j < v.length; j++)
      if (Math.hypot(v[i][0] - v[j][0], v[i][1] - v[j][1], v[i][2] - v[j][2]) < max) e.push(i, j);
  return e;
};
/** roughen a shape so it reads as a cut crystal */
const jit = (v: V3[], amt: number, seed: number) => {
  const r = rng(seed);
  return v.map((p) => {
    const k = 1 + (r() - 0.5) * amt;
    return p.map((c) => c * k) as V3;
  });
};
const GR = (1 + Math.sqrt(5)) / 2;
export function ico(r: number, amt: number, seed: number): Mesh {
  const v = (
    [
      [-1, GR, 0],
      [1, GR, 0],
      [-1, -GR, 0],
      [1, -GR, 0],
      [0, -1, GR],
      [0, 1, GR],
      [0, -1, -GR],
      [0, 1, -GR],
      [GR, 0, -1],
      [GR, 0, 1],
      [-GR, 0, -1],
      [-GR, 0, 1],
    ] as V3[]
  ).map((p) => nrm(p).map((c) => c * r) as V3);
  return { v: jit(v, amt, seed), e: edgesBy(v, r * 1.15) };
}
function octa(r: number, amt: number, seed: number): Mesh {
  const v: V3[] = [
    [r, 0, 0],
    [-r, 0, 0],
    [0, r, 0],
    [0, -r, 0],
    [0, 0, r],
    [0, 0, -r],
  ];
  return { v: jit(v, amt, seed), e: edgesBy(v, r * 1.5) };
}
export function merge(...ms: Mesh[]): Mesh {
  const v: V3[] = [],
    e: number[] = [];
  for (const m of ms) {
    const o = v.length;
    v.push(...m.v);
    e.push(...m.e.map((i) => i + o));
  }
  return { v, e };
}
/** a three-sided spike pointing along d, starting at radius base and ending at len */
export function spike(d: V3, base: number, len: number, w: number): Mesh {
  d = nrm(d);
  const a: V3 = Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = nrm([d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]]),
    q: V3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  const v = [0, 2.094, 4.189].map(
    (t) => [0, 1, 2].map((i) => d[i] * base + (u[i] * Math.cos(t) + q[i] * Math.sin(t)) * w) as V3,
  );
  v.push(d.map((c) => c * len) as V3);
  return { v, e: [0, 1, 1, 2, 2, 0, 0, 3, 1, 3, 2, 3] };
}
/** a mesh from open polylines (each joined point to point) */
export function lines(pls: V3[][]): Mesh {
  const v: V3[] = [],
    e: number[] = [];
  for (const pl of pls) {
    const o = v.length;
    v.push(...pl);
    for (let i = 1; i < pl.length; i++) e.push(o + i - 1, o + i);
  }
  return { v, e };
}
export const ROCK = ico(1, 0.55, 77);
export const BIT = octa(1, 0.6, 5);
