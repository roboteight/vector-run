/* Drawing the special weapons (missiles, the laser beam) and the deflector shield overlay. */
import { warmth } from '../game/warm';
import { GUN, H, W } from '../config';
import { ctx } from '../dom';
import { S } from '../settings';
import { G, inp } from '../state';
import type { Missile, V2, V3 } from '../types';
import { cs, pj, toScr } from './camera';
import { glow } from './canvas';
import { JET } from '../game/jets';

/** (a missile flying through a dogfight) where it and its trail are on the screen now, if they're in front of you */
function onScreen(m: Missile) {
  const a = m.air!,
    at = (p: V3): V2 | null => {
      const c = cs(...p);
      return c[2] < 1 ? null : toScr(...pj(c));
    },
    h = at(a.p);
  if (!h) return false;
  m.trail = a.tr.map(at).filter((q): q is V2 => !!q);
  const q = m.trail[m.trail.length - 2] ?? h;
  [m.x, m.y] = h;
  m.vx = h[0] - q[0];
  m.vy = h[1] - q[1];
  return true;
}
export function drawMissiles() {
  ctx.lineCap = 'round';
  for (const m of G.ms) {
    if (m.air && !onScreen(m)) continue;
    const tr = m.trail,
      small = m.kind === 'swarm',
      nuke = m.kind === 'nuke',
      col = nuke ? '#ffd23d' : GUN;
    /* exhaust trail, fading toward the tail */
    for (let i = 1; i < tr.length; i++) {
      const a = i / tr.length;
      ctx.globalAlpha = a * (small ? 0.6 : 0.8);
      ctx.strokeStyle = col;
      ctx.lineWidth = (small ? 1.4 : nuke ? 5 : 3) * a;
      ctx.beginPath();
      ctx.moveTo(tr[i - 1][0], tr[i - 1][1]);
      ctx.lineTo(tr[i][0], tr[i][1]);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    /* the warhead: a small dart pointing along its flight */
    const a = Math.atan2(m.vy, m.vx),
      l = small ? 4 : nuke ? 12 : 8,
      w = small ? 1.6 : nuke ? 5 : 3;
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(l, 0);
    ctx.lineTo(-l * 0.6, w);
    ctx.lineTo(-l * 0.6, -w);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
    const g = small ? 10 : nuke ? 34 : 18;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.5;
    ctx.drawImage(glow(col), m.x - g, m.y - g, g * 2, g * 2);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}

/** the gun under your belly, that the laser, Furnace and Cryo lance fire from: where its muzzle is on the screen. It swings toward
    your aim, and drops into view as it fires */
export const belly = (): V2 => [W / 2 + (inp.rx - W / 2) * 0.12, H - 118];
export function drawBelly() {
  const on = G.lz > 0 || G.jet;
  if (!on) return;
  const [x, y] = belly(),
    bx = W / 2,
    by = H + 26,
    a = Math.atan2(y - by, x - bx),
    L = Math.hypot(x - bx, y - by);
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(a);
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#02161b';
  ctx.strokeStyle = GUN;
  ctx.lineWidth = 2;
  for (const [x0, x1, h0, h1] of [[0, L * 0.5, 34, 24], [L * 0.5, L * 0.62, 28, 28], [L * 0.62, L * 0.93, 13, 9], [L * 0.93, L, 14, 14]]) {
    ctx.beginPath();
    ctx.moveTo(x0, -h0);
    ctx.lineTo(x1, -h1);
    ctx.lineTo(x1, h1);
    ctx.lineTo(x0, h0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let k = 0; k < 5; k++) {
    const u = L * (0.12 + k * 0.08);
    ctx.moveTo(u, -20);
    ctx.lineTo(u, 20);
  }
  ctx.stroke();
  ctx.restore();
}
/** the laser: one beam, from the gun under your belly to the reticle */
export function drawLaser() {
  if (G.lz <= 0) return;
  const fade = Math.min(1, G.lz / 0.3, (2.5 - G.lz) / 0.15 + 0.2),
    tx = inp.rx,
    ty = inp.ry;
  ctx.lineCap = 'round';
  {
    const m = belly(),
      j = S.calm ? 0 : Math.sin(performance.now() / 30) * 1.5;
    for (const [w, c, a] of [
      [16 + j, GUN, 0.22],
      [7 + j * 0.5, GUN, 0.7],
      [2.6, '#ffffff', 1],
    ] as const) {
      ctx.globalAlpha = a * fade;
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(m[0], m[1]);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    }
  }
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.8 * fade;
  ctx.drawImage(glow(GUN), tx - 36, ty - 36, 72, 72);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

/** the Furnace's cone of flame or the Cryo lance's beam, from each cannon to the reticle; and the cannons' own glow as
    they heat up */
export function drawJet() {
  if (warmth(0) || warmth(1)) {
    ctx.globalCompositeOperation = 'lighter';
    for (const i of [0, 1]) {
      const k = warmth(i),
        r = 22 + 26 * k;
      ctx.globalAlpha = k * 0.6;
      for (const m of G.mz[i] ?? []) ctx.drawImage(glow('#ff3a1c'), m[0] - r, m[1] - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  const j = G.jet;
  if (!j) return;
  const J = JET[j.k],
    fade = Math.min(1, j.t / 0.25, (J.t - j.t) / 0.12 + 0.15),
    now = S.calm ? 0 : performance.now() / 1000,
    tx = inp.rx,
    ty = inp.ry;
  ctx.lineCap = 'round';
  {
    const [mx, my] = belly(),
      dx = tx - mx,
      dy = ty - my,
      l = Math.hypot(dx, dy) || 1,
      nx = -dy / l,
      ny = dx / l;
    if (j.k === 'flame') {
      /* tongues of fire rolling up the cone, yellow at the nozzle to red at its ragged end */
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 26; i++) {
        const k = (i / 26 + now * 2.2) % 1,
          w = (J.r * 0.75) * k * k + 5,
          o = Math.sin(i * 7.3 + now * 11) * w * 0.7,
          x = mx + dx * k + nx * o,
          y = my + dy * k + ny * o,
          r = 10 + w * 0.95;
        ctx.globalAlpha = fade * (0.75 - k * 0.45);
        ctx.drawImage(glow(k < 0.25 ? '#fff0b0' : k < 0.6 ? '#ffb02e' : '#ff5a1a'), x - r, y - r, r * 2, r * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
      for (const s of [-1, -0.4, 0.4, 1]) {
        ctx.globalAlpha = fade * 0.75;
        ctx.strokeStyle = Math.abs(s) > 0.5 ? J.col : '#ffd23d';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= 9; i++) {
          const k = i / 9,
            o = s * (4 + J.r * 0.8 * k * k) + Math.sin(i * 2.1 + now * 16 + s * 3) * 7 * k;
          ctx.lineTo(mx + dx * k + nx * o, my + dy * k + ny * o);
        }
        ctx.stroke();
      }
    } else {
      for (const [w, c, a] of [[15, J.col, 0.2], [6, J.col, 0.65], [2.4, '#ffffff', 1]] as const) {
        ctx.globalAlpha = a * fade;
        ctx.strokeStyle = c;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }
      /* frost branching off the beam */
      ctx.globalAlpha = 0.8 * fade;
      ctx.strokeStyle = '#d8f8ff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 1; i < 12; i++) {
        const k = (i / 12 + now * 0.35) % 1,
          x = mx + dx * k,
          y = my + dy * k,
          s = i % 2 ? 1 : -1,
          b = 8 + (i % 4) * 4;
        ctx.moveTo(x, y);
        ctx.lineTo(x + ((dx / l) * 0.7 + nx * s) * b, y + ((dy / l) * 0.7 + ny * s) * b);
      }
      ctx.stroke();
    }
  }
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.6 * fade;
  const r = j.k === 'flame' ? J.r : 40;
  ctx.drawImage(glow(J.col), tx - r, ty - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

/** a honeycomb of hexes over the whole view, built once */
let HEX: Path2D | null = null;
function hexes() {
  if (HEX) return HEX;
  const p = new Path2D(),
    r = 22,
    h = r * Math.sqrt(3);
  for (let row = -1, y = 0; y < H + h; row++, y = row * h * 0.5)
    for (let x = (row & 1) * r * 1.5; x < W + r * 2; x += r * 3) {
      for (let i = 0; i <= 6; i++) {
        const a = (i * Math.PI) / 3,
          px = x + Math.cos(a) * r,
          py = y + Math.sin(a) * r;
        if (i) p.lineTo(px, py);
        else p.moveTo(px, py);
      }
    }
  return (HEX = p);
}

export function drawDeflector() {
  if (!G.df && G.dhit <= 0) return;
  const pulse = S.calm ? 0 : Math.sin(performance.now() / 400) * 0.03,
    hit = G.dhit / 0.3;
  if (G.df) {
    ctx.strokeStyle = GUN;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.1 + pulse + hit * 0.15;
    ctx.stroke(hexes());
    /* brighter rim around the edge of the view */
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
    g.addColorStop(0, 'rgba(46,232,255,0)');
    g.addColorStop(1, 'rgba(46,232,255,0.28)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    /* energy left, as a thin bar along the bottom */
    ctx.fillStyle = GUN;
    ctx.globalAlpha = 0.8;
    ctx.fillRect(W / 2 - 80, H - 12, 160 * G.de, 3);
  }
  if (hit > 0) {
    ctx.globalAlpha = hit * 0.6;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, W - 12, H - 12);
  }
  ctx.globalAlpha = 1;
}
