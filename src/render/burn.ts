/* What streams off a boss: fire, smoke and sparks from a side you've stripped, and the flares it drops for your missiles. */
import { F, H, W } from '../config';
import { S } from '../settings';
import { G } from '../state';
import type { Boss, V3 } from '../types';
import { through } from './bore';
import { C, cs, toScr } from './camera';
import { glow } from './canvas';
import { ctx } from '../dom';

const NEAR = 4,
  at = (p: V3): [number, number, number] | null => {
    const c = cs(...p);
    return c[2] < NEAR ? null : [W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F, F / c[2]];
  };
/** where its decoys are on screen, for the reticle to catch on */
export function placeBaits() {
  for (const f of G.boss?.flr ?? []) {
    f.sx = null;
    const c = f.bait && G.af ? cs(...f.p) : null;
    if (!c || c[2] < NEAR) continue;
    [f.sx, f.sy] = toScr(W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F);
    f.sr = Math.max(9, (4 * F) / c[2]);
    f.cz = c[2];
  }
}

/** crackling arcs jumping between the wrecked mounts (one still line each, with Reduce motion on) */
function arcs(b: Boss) {
  const hot = (b.wr ?? []).filter((w) => w.k === 'fire' && w.t < 0.12).slice(-3);
  for (let i = 1; i < hot.length; i++) {
    const [p, q] = [at(hot[i - 1].p), at(hot[i].p)];
    if (!p || !q || (!S.calm && Math.random() < 0.45)) continue;
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    for (let k = 1; k <= 6; k++) {
      const u = k / 6,
        j = k < 6 && !S.calm ? 5 * q[2] : 0;
      ctx.lineTo(p[0] + (q[0] - p[0]) * u + (Math.random() - 0.5) * j, p[1] + (q[1] - p[1]) * u + (Math.random() - 0.5) * j);
    }
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#bff4ff';
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
}
/** the smoke, then (over = false) the fire, arcs and sparks on top of it */
export function drawBurn(under: boolean) {
  if (under) placeBaits();
  const b = G.boss as Boss | null,
    wr = b?.wr ?? G.crash?.wr ?? [];
  if (!wr.length && !b?.flr?.length) return;
  ctx.save();
  if (under) {
    for (const w of wr) {
      if (w.k !== 'smoke') continue;
      const q = at(w.p);
      if (!q) continue;
      const k = w.t / w.life,
        r = Math.min(190, (w.r + k * 20) * q[2] * 1.3);
      /* (lit orange from below at first, then ash grey, so it shows against a dark sky) */
      ctx.globalAlpha = 0.5 * (1 - k) * Math.min(1, w.t * 6);
      through(w.p[2] - C.z, () => ctx.drawImage(glow(k < 0.18 ? '#a0522d' : '#8d8480'), q[0] - r, q[1] - r, r * 2, r * 2));
    }
    ctx.restore();
    return;
  }
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (const w of wr) {
    const q = at(w.p);
    if (!q || w.k === 'smoke') continue;
    const k = w.t / w.life;
    if (w.k === 'fire') {
      const r = Math.min(110, w.r * (1 - k * 0.6) * q[2]);
      ctx.globalAlpha = 0.7 * (1 - k);
      through(w.p[2] - C.z, () => ctx.drawImage(glow(k < 0.35 ? '#ffd27a' : '#ff6a1f'), q[0] - r, q[1] - r, r * 2, r * 2));
      continue;
    }
    const e = at([w.p[0] - w.v[0] * 0.05, w.p[1] - w.v[1] * 0.05, w.p[2] - w.v[2] * 0.05]);
    if (!e) continue;
    ctx.globalAlpha = 1 - k;
    ctx.strokeStyle = k < 0.4 ? '#fff1c4' : '#ff9a3d';
    ctx.lineWidth = Math.min(4, Math.max(1.8, 0.5 * q[2]));
    ctx.beginPath();
    ctx.moveTo(q[0], q[1]);
    ctx.lineTo(e[0], e[1]);
    through(w.p[2] - C.z, () => ctx.stroke());
  }
  if (b) arcs(b);
  for (const f of b?.flr ?? []) {
    const q = at(f.p);
    if (!q) continue;
    const fade = Math.min(1, (f.life - f.t) / 0.5),
      r = Math.min(34, Math.max(8, 3.6 * q[2])) * (S.calm ? 1 : 0.88 + 0.12 * Math.sin(f.t * 37 + f.v[0]));
    for (let i = 1; i <= 6; i++) {
      const s = i * 0.07,
        e = at([f.p[0] - f.v[0] * s, f.p[1] - f.v[1] * s + s * s * 5, f.p[2] - f.v[2] * s]);
      if (!e) break;
      ctx.globalAlpha = 0.4 * fade * (1 - i / 7);
      ctx.drawImage(glow('#ff9a3d'), e[0] - r * 0.6, e[1] - r * 0.6, r * 1.2, r * 1.2);
    }
    ctx.globalAlpha = fade;
    ctx.drawImage(glow('#ffe9b0'), q[0] - r, q[1] - r, r * 2, r * 2);
  }
  ctx.restore();
}
