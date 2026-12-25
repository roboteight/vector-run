/* The ending's own drawing (game/finale.ts): fireworks behind the landscape, you and your squadron from outside, and sparks falling past the camera.
   In the headset the same shapes are recorded for its scene. */
import { F, H, NEAR, W } from '../config';
import { ctx } from '../dom';
import { type Burst, guardAt } from '../game/finale';
import { X, Y } from '../level/track';
import { S, shade } from '../settings';
import { G } from '../state';
import type { V3 } from '../types';
import { cs } from './camera';
import { glow } from './canvas';
import { drawCraft } from './craft';
import { drawGuard } from './fighter';
import { rec } from './record';

const at2 = (c: V3): [number, number] => [W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F];
/** evenly spread directions on a ball */
const ball = (n: number, spin: number): V3[] =>
  Array.from({ length: n }, (_, i) => {
    const y = 1 - ((i + 0.5) / n) * 2,
      r = Math.sqrt(1 - y * y),
      a = i * 2.39996 + spin;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  });

function firework(b: Burst) {
  const [x, y, z] = b.at,
    segs: [V3, V3, string, number][] = [];
  if (b.t < b.up) {
    /* on its way up, a short streak */
    const u = b.t / b.up,
      h = (v: number) => y - 58 * (1 - v) ** 2;
    segs.push([[x, h(Math.max(0, u - 0.13)), z], [x, h(u), z], '#ffd9a0', 0.7 * u]);
  } else {
    const t = b.t - b.up,
      u = t / b.life,
      out = (s: number) => b.r * (1 - Math.exp(-3 * Math.max(0, s))),
      k = (1 - u) ** 1.3 * Math.min(1, t / 0.12);
    ball(b.n, b.spin).forEach((d, i) => {
      const P = (s: number): V3 => {
        const r = out(s) * (i % 3 ? 1 : 0.62);
        return [x + d[0] * r, y + d[1] * r - b.drop * s * s, z + d[2] * r];
      };
      segs.push([P(t - 0.16 - u * 0.12), P(t), i % 3 ? b.col : b.col2, k]);
    });
  }
  if (rec.on) {
    /* (one part for each colour) */
    for (const col of new Set(segs.map((s) => s[2]))) {
      const v: V3[] = [],
        e: number[] = [];
      let k = 0;
      for (const [p, q, c, a] of segs) {
        if (c !== col) continue;
        e.push(v.length, v.length + 1);
        v.push(cs(...p), cs(...q));
        k = a;
      }
      rec.parts.push({ v, e, col, lw: 1, k, solid: false });
    }
    return;
  }
  ctx.lineCap = 'round';
  for (const [p, q, col, a] of segs) {
    const c = cs(...p),
      d = cs(...q);
    if (c[2] < NEAR || d[2] < NEAR) continue;
    const [x0, y0] = at2(c),
      [x1, y1] = at2(d);
    ctx.globalAlpha = a;
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(1.3, Math.min(3.6, 300 / d[2]));
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  const t = b.t - b.up,
    c = cs(x, y, z);
  if (t > 0 && c[2] > 20) {
    /* a soft light round it, swelling and fading: never a flash */
    const r = (b.r * 1.5 * F) / c[2],
      [px, py] = at2(c);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.2 * Math.max(0, 1 - t / b.life) * Math.min(1, t / 0.2);
    ctx.drawImage(glow(b.col), px - r, py - r, r * 2, r * 2);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = 1;
}
export function drawFireworks() {
  for (const b of G.fin?.fw ?? []) firework(b);
}

export function drawSquad() {
  const f = G.fin;
  if (!f) return;
  const put = (x: number, y: number, dz: number): V3 => [X(G.z + dz) + x, Y(G.z + dz) + y, G.z + dz],
    all: [number, () => void][] = f.guard.map((g, i) => {
      const [x, y, dz] = guardAt[i] ?? [0, 0, -9];
      return [dz, () => dz > 5 && drawGuard(put(x, y, dz), g.roll, f.t, i * 2.1, g.yaw, g.pitch)];
    });
  const y = f.you;
  all.push([y.dz, () => drawCraft(put(y.x, y.y, y.dz), Math.PI - y.yaw, f.t, y.roll, y.pitch)]);
  for (const [, d] of all.sort((a, b) => b[0] - a[0])) d();
}

export function drawBits() {
  const f = G.fin;
  if (!f) return;
  for (const b of f.bits) {
    const c = Math.cos(b.a),
      s = Math.sin(b.a),
      w = b.s * (0.35 + 0.65 * Math.abs(Math.cos(b.a * 0.7 + b.ph))),
      q = [[-w, -b.s], [w, -b.s], [w, b.s], [-w, b.s]].map(([u, v]): V3 => [b.x + u * c - v * s, b.y + u * s + v * c, b.z]),
      k = Math.min(1, (b.z - 2) / 2, (58 - b.z) / 14);
    if (k <= 0) continue;
    if (rec.on) rec.parts.push({ v: q, e: [0, 1, 1, 2, 2, 3, 3, 0], col: shade(b.col, k), lw: 0.6, k: 0.6 * k, quiet: 1, solid: false, faces: [[0, 1, 2, 3]], fill: shade(b.col, 0.75 * k) });
    else {
      ctx.globalAlpha = 0.9 * k;
      ctx.fillStyle = S.pal === 'bone' ? '#efe7da' : b.col;
      ctx.beginPath();
      q.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](...at2(p)));
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
