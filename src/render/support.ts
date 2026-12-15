/* Drawing support from base: the friendly fighters, and the satellite strike's targeting beam and the beam itself. */
import { F, GUN, H, NEAR, W } from '../config';
import { ctx } from '../dom';
import { X, Y } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import type { V3 } from '../types';
import { ALLY, SAT_LOCK, satFront } from '../game/support';
import { cs } from './camera';
import { glow } from './canvas';
import { boom } from './fx';

/** a friendly fighter, seen from behind: a delta wing with a tail fin and twin engines (x right, y up, z forward) */
const SHIP: V3[] = [
  [0, 0, 3.2],
  [-3, -0.2, -1.2],
  [-1, 0, -1.4],
  [1, 0, -1.4],
  [3, -0.2, -1.2],
  [0, 1.3, -1.2],
  [0, 0, -1.4],
  [-0.6, -0.4, -1.4],
  [0.6, -0.4, -1.4],
];
const EDGES = [0, 1, 1, 2, 2, 3, 3, 4, 4, 0, 0, 5, 5, 6, 0, 7, 0, 8, 7, 8, 2, 7, 3, 8];

const proj = (p: V3): [number, number] | null => {
  const c = cs(p[0], p[1], p[2]);
  return c[2] < NEAR ? null : [W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F];
};

export function drawWing() {
  const w = G.wing;
  if (!w) return;
  for (const s of w.ships) {
    const z = G.z + s.dz,
      cx = X(z) + s.x,
      cy = Y(z) + s.y,
      /* bank into the sway */
      roll = Math.sin(w.t * 0.72 + s.fx) * 0.25,
      cr = Math.cos(roll),
      sr = Math.sin(roll),
      P = SHIP.map(([x, y, zz]) => proj([cx + x * cr - y * sr, cy + x * sr + y * cr, z + zz]));
    const c = proj([cx, cy, z]);
    s.sx = c ? c[0] : null;
    s.sy = c ? c[1] : undefined;
    if (!c) continue;
    const k = F / Math.max(NEAR, cs(cx, cy, z)[2]);
    /* engine glow */
    const e = proj([cx, cy - 0.2, z - 1.5]);
    if (e) {
      const r = Math.min(40, k * 1.4);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.6;
      ctx.drawImage(glow(GUN), e[0] - r, e[1] - r, r * 2, r * 2);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.beginPath();
    for (let i = 0; i < EDGES.length; i += 2) {
      const a = P[EDGES[i]],
        b = P[EDGES[i + 1]];
      if (!a || !b) continue;
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
    }
    const lw = Math.min(2.4, 0.8 + k * 0.03);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = GUN;
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = lw * 3.5;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = ALLY;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

/** the satellite strike: a thin targeting beam while it locks on, then a column of light sweeping down the track */
export function drawSat() {
  const s = G.sat;
  if (!s) return;
  const front = satFront();
  ctx.globalCompositeOperation = 'lighter';
  if (front == null) {
    /* targeting: a flickering thin line from the sky onto the track ahead, with a closing ring where it lands */
    const z = G.z + 40,
      foot = proj([X(z), Y(z) - 6, z]),
      sky = proj([X(z), Y(z) + 400, z]);
    if (foot && sky) {
      const u = s.t / SAT_LOCK,
        fl = S.calm ? 1 : 0.6 + 0.4 * Math.sin(s.t * 40);
      ctx.globalAlpha = 0.8 * fl;
      ctx.strokeStyle = '#ff5a5a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sky[0], Math.max(-10, sky[1]));
      ctx.lineTo(foot[0], foot[1]);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(foot[0], foot[1], 60 * (1 - u) + 8, (60 * (1 - u) + 8) * 0.35, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    const fade = Math.min(1, (SAT_LOCK + 2.5 - s.t) / 0.5),
      z = front,
      foot = proj([X(z), Y(z) - 6, z]),
      sky = proj([X(z), Y(z) + 400, z]);
    if (foot && sky) {
      const k = F / Math.max(NEAR, cs(X(z), Y(z), z)[2]),
        wd = Math.max(10, k * 7);
      /* the column: a wide soft glow, then a white-hot core */
      const g = ctx.createLinearGradient(foot[0] - wd, 0, foot[0] + wd, 0);
      g.addColorStop(0, '#2ee8ff00');
      g.addColorStop(0.5, '#bff8ffcc');
      g.addColorStop(1, '#2ee8ff00');
      ctx.globalAlpha = fade;
      ctx.fillStyle = g;
      ctx.fillRect(foot[0] - wd, Math.max(-10, sky[1]), wd * 2, foot[1] - Math.max(-10, sky[1]));
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2, wd * 0.25);
      ctx.beginPath();
      ctx.moveTo(foot[0], Math.max(-10, sky[1]));
      ctx.lineTo(foot[0], foot[1]);
      ctx.stroke();
      /* where it hits the ground, throwing up fire as it goes */
      if (s.t > s.fx) {
        s.fx = s.t + 0.09;
        boom(foot[0] + (Math.random() - 0.5) * wd, foot[1], Math.min(50, wd * 1.5), '#ffb36b', false);
      }
      const r = Math.min(160, wd * 3.2);
      ctx.drawImage(glow('#bff8ff'), foot[0] - r, foot[1] - r * 0.6, r * 2, r * 1.2);
      /* a scorched glowing trail back toward you */
      const near = proj([X(G.z + 12), Y(G.z + 12) - 6, G.z + 12]);
      if (near) {
        ctx.globalAlpha = fade * 0.5;
        ctx.strokeStyle = '#ff9a3d';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(near[0], near[1]);
        ctx.lineTo(foot[0], foot[1]);
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}
