/* Drawing helpers shared by every boss: project and stroke wireframes in the boss's own coordinates. */
import { F, H, NEAR, W } from '../config';
import { ctx } from '../dom';
import { bWorld } from '../game/bossShape';
import type { V3 } from '../types';
import { cs } from './camera';

/** project vertices to screen; null if any is behind the camera */
export function projV(vs: V3[], f: (v: V3) => V3) {
  const Q: number[] = [];
  for (const v of vs) {
    const q = f(v);
    if (q[2] < NEAR) return null;
    Q.push(W / 2 + (q[0] / q[2]) * F, H / 2 - (q[1] / q[2]) * F);
  }
  return Q;
}
/** stroke mesh edges with a soft glow pass, a solid pass and an optional white core */
export function strokeQ(Q: number[] | null | undefined, e: number[], col: string, lw: number, bright: number, a = 1) {
  if (!Q) return;
  ctx.beginPath();
  for (let i = 0; i < e.length; i += 2) {
    const p = e[i] * 2,
      q = e[i + 1] * 2;
    ctx.moveTo(Q[p], Q[p + 1]);
    ctx.lineTo(Q[q], Q[q + 1]);
  }
  ctx.strokeStyle = col;
  ctx.globalAlpha = 0.3 * a;
  ctx.lineWidth = lw * 3.5;
  ctx.stroke();
  ctx.globalAlpha = a;
  ctx.lineWidth = lw;
  ctx.stroke();
  if (bright) {
    ctx.globalAlpha = bright * a;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = lw * 0.45;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
/** stroke boss-local polylines */
export function bLines(pls: V3[][], rot: number, col: string, lw: number, bright: number, fade: number) {
  const Q: number[] = [],
    e: number[] = [];
  let idx = 0;
  for (const pl of pls) {
    for (let i = 0; i < pl.length; i++) {
      const w = bWorld(pl[i][0], pl[i][1], pl[i][2], rot),
        c = cs(w[0], w[1], w[2]);
      if (c[2] < NEAR) return;
      Q.push(W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F);
      if (i) e.push(idx + i - 1, idx + i);
    }
    idx += pl.length;
  }
  strokeQ(Q, e, col, lw, bright, fade);
}
export const arcP = (r: number, a0: number, a1: number, n: number, dy = 0, z = 0): V3[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    return [Math.cos(a) * r, Math.sin(a) * r + dy, z];
  });
export const diam = (x: number, y: number, z: number, s: number): V3[] => [
  [x, y + s, z],
  [x + s * 0.7, y, z],
  [x, y - s, z],
  [x - s * 0.7, y, z],
  [x, y + s, z],
];
