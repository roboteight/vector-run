/* Enemies, power-ups and enemy plasma, projected into the scene. Each draw also records where the object
   landed on screen so the reticle can lock on to it. */
import { ECOL, F, FAR, GUN, H, isSpecial, NEAR, TYPES, W } from '../config';
import { ctx } from '../dom';
import { X, Y } from '../level/track';
import { G } from '../state';
import type { Bullet, Enemy, V3 } from '../types';
import { cs, toScr } from './camera';
import { glow } from './canvas';
import { MESH, SPIN, WHEAD } from './meshes';
import { ICON, poly } from './shapes';

function drawMesh(o: Enemy, w: V3, k: number, c: V3) {
  const type = o.type as keyof typeof MESH,
    m = type === 'worm' && !o.idx ? WHEAD : MESH[type],
    col = ECOL[type],
    far = c[2] > 150,
    s = o.hit > 0 ? 1.15 : 1;
  let a: number,
    b: number,
    r = 0;
  if (type === 'imp') {
    /* dart ships bank in at a three-quarter angle and roll */
    a = o.ox > 0 ? 0.55 : -0.55;
    b = -0.35;
    r = Math.sin(o.t * 3) * 0.4 + o.t * 1.2;
  } else if (type === 'worm') {
    /* worms face you and sway with the body */
    a = Math.sin(o.t * 1.5 - (o.idx || 0) * 0.6) * 0.5;
    b = 0.1;
    r = Math.cos(o.t * 1.5 - (o.idx || 0) * 0.6) * 0.3;
  } else {
    a = o.t * SPIN[type][0] + o.ph;
    b = o.t * SPIN[type][1];
  }
  const ca = Math.cos(a),
    sa = Math.sin(a),
    cb = Math.cos(b),
    sb = Math.sin(b),
    cr = Math.cos(r),
    sr = Math.sin(r),
    Q: number[] = [];
  for (const p of m.v) {
    const x = p[0] * s,
      y = p[1] * s,
      z = p[2] * s,
      x1 = x * cr - y * sr,
      y1 = x * sr + y * cr,
      x2 = x1 * ca + z * sa,
      z2 = -x1 * sa + z * ca,
      y3 = y1 * cb - z2 * sb,
      z3 = y1 * sb + z2 * cb;
    const q = cs(w[0] + x2, w[1] + y3, w[2] + z3);
    if (q[2] < NEAR) return;
    Q.push(W / 2 + (q[0] / q[2]) * F, H / 2 - (q[1] / q[2]) * F);
  }
  {
    /* neon halo */
    const hx = W / 2 + (c[0] / c[2]) * F,
      hy = H / 2 - (c[1] / c[2]) * F,
      hr = Math.min(90, TYPES[type].r * k * 1.6);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = far ? 0.1 : 0.2;
    ctx.drawImage(glow(col), hx - hr, hy - hr, hr * 2, hr * 2);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.beginPath();
  for (let i = 0; i < m.e.length; i += 2) {
    const p = m.e[i] * 2,
      q = m.e[i + 1] * 2;
    ctx.moveTo(Q[p], Q[p + 1]);
    ctx.lineTo(Q[q], Q[q + 1]);
  }
  const lw = far ? 1.1 : Math.min(2.6, 0.9 + k * 0.04);
  ctx.strokeStyle = col;
  ctx.globalAlpha = far ? 0.18 : 0.28;
  ctx.lineWidth = lw * 3.5;
  ctx.stroke();
  ctx.globalAlpha = far ? 0.7 : 1;
  ctx.lineWidth = o.hit > 0 ? lw * 1.7 : lw;
  ctx.stroke();
  /* white edge detail and vertex points only up close, so distant enemies don't blur to white */
  if (o.hit > 0 || c[2] < 50) {
    ctx.globalAlpha = o.hit > 0 ? 0.9 : 0.4;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = lw * 0.45;
    ctx.stroke();
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = '#ffffff';
    const d = Math.min(3, 1 + k * 0.03);
    for (let i = 0; i < Q.length; i += 2) ctx.fillRect(Q[i] - d / 2, Q[i + 1] - d / 2, d, d);
  }
  ctx.globalAlpha = 1;
}

/** the gold power-up hex, which flips as it spins */
function drawPu(o: Enemy, c: V3, sx: number, sy: number, k: number) {
  /* special weapons are cyan diamonds; ordinary power-ups are gold hexes */
  const sp = isSpecial(o.kind ?? 'shield'),
    col = sp ? GUN : ECOL.pu,
    far = c[2] > 150,
    pulse = o.hit > 0 ? 1.25 : 1,
    lw = (far ? 1.6 : 2.2) / (k * pulse);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(k * pulse, k * pulse);
  ctx.beginPath();
  const sq = 0.55 + 0.45 * Math.abs(Math.cos(o.t * 2)),
    h: number[] = [];
  const nv = sp ? 4 : 6;
  for (let i = 0; i < nv; i++) {
    const a = sp ? (i * Math.PI) / 2 : (i * Math.PI) / 3 + Math.PI / 6;
    h.push(Math.cos(a) * (sp ? 2 : 1.7) * sq, Math.sin(a) * (sp ? 2 : 1.7));
  }
  poly(h, 1);
  ICON[o.kind ?? 'shield']();
  ctx.strokeStyle = col;
  ctx.globalAlpha = far ? 0.2 : 0.35;
  ctx.lineWidth = lw * 3.6;
  ctx.stroke();
  ctx.globalAlpha = far ? 0.65 : 1;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = o.hit > 0 ? lw * 1.7 : lw;
  ctx.stroke();
  if (!far) {
    ctx.globalAlpha = o.hit > 0 ? 0.95 : 0.5;
    ctx.lineWidth = lw * 0.45;
    ctx.stroke();
  }
  ctx.restore();
}

/** orange enemy plasma with a fading tail; capped in size so it never swells to fill the screen */
function drawBullet(o: Bullet, sx: number, sy: number, k: number) {
  const t = cs(o.x - o.vx * 0.18, o.y - o.vy * 0.18, o.z - o.vz * 0.18);
  ctx.globalCompositeOperation = 'lighter';
  if (t[2] > NEAR) {
    const tx = W / 2 + (t[0] / t[2]) * F,
      ty = H / 2 - (t[1] / t[2]) * F;
    const g = ctx.createLinearGradient(tx, ty, sx, sy);
    g.addColorStop(0, '#ff8a2a00');
    g.addColorStop(1, '#ff8a2acc');
    ctx.strokeStyle = g;
    ctx.lineWidth = Math.min(10, Math.max(1.5, 0.9 * k));
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(sx, sy);
    ctx.stroke();
  }
  const r = Math.min(34, Math.max(5, 1.9 * k * (o.hit > 0 ? 1.4 : 1)));
  ctx.drawImage(glow(ECOL.bul), sx - r, sy - r, r * 2, r * 2);
  const a = o.t * 9,
    c1 = Math.cos(a) * r * 0.55,
    s1 = Math.sin(a) * r * 0.55;
  ctx.strokeStyle = '#fff4d8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(sx - c1, sy - s1);
  ctx.lineTo(sx + c1, sy + s1);
  ctx.moveTo(sx + s1, sy - c1);
  ctx.lineTo(sx - s1, sy + c1);
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
}

export function drawObj(o: Enemy | Bullet) {
  const isEnemy = 'ox' in o;
  const w: V3 = isEnemy ? [X(o.z) + o.ox, Y(o.z) + o.oy, o.z] : [o.x, o.y, o.z],
    c = cs(w[0], w[1], w[2]);
  o.sx = null;
  if (c[2] < NEAR * 2 || c[2] > FAR) return;
  const sx = W / 2 + (c[0] / c[2]) * F,
    sy = H / 2 - (c[1] / c[2]) * F,
    k = F / c[2];
  [o.sx, o.sy] = toScr(sx, sy);
  o.sr = Math.max(7, (isEnemy ? TYPES[o.type].r : 1) * k);
  o.cz = c[2];
  if (!isEnemy) return drawBullet(o, sx, sy, k);
  if (o.type === 'pu') return drawPu(o, c, sx, sy, k);
  drawMesh(o, w, k, c);
}

/** the glowing spine joining each worm's surviving segments */
function wormSpines() {
  const bodies = new Map<object, Enemy[]>();
  for (const e of G.en)
    if (e.type === 'worm' && e.grp && e.sx != null) {
      const l = bodies.get(e.grp) || [];
      l.push(e);
      bodies.set(e.grp, l);
    }
  ctx.strokeStyle = ECOL.worm;
  ctx.lineCap = 'round';
  for (const l of bodies.values()) {
    l.sort((u, v) => u.idx! - v.idx!);
    for (let i = 1; i < l.length; i++) {
      const a = l[i - 1],
        b = l[i];
      if (b.idx! - a.idx! !== 1) continue;
      const w = Math.max(1, Math.min(6, (a.sr! + b.sr!) * 0.12));
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = w * 3;
      ctx.beginPath();
      ctx.moveTo(a.sx!, a.sy!);
      ctx.lineTo(b.sx!, b.sy!);
      ctx.stroke();
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = w;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

/** enemies and plasma, far to near */
export function drawObjects() {
  wormSpines();
  const objs: (Enemy | Bullet)[] = [...G.en, ...G.bul].sort((u, v) => v.z - u.z);
  for (const o of objs) drawObj(o);
}
