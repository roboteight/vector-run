/* Drawing the special weapons (missiles, the laser beam) and the deflector shield overlay. */
import { GUN, H, W } from '../config';
import { ctx } from '../dom';
import { S } from '../settings';
import { G, inp } from '../state';
import { glow } from './canvas';

export function drawMissiles() {
  ctx.lineCap = 'round';
  for (const m of G.ms) {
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

/** twin laser beams from the cannon muzzles to the reticle */
export function drawLaser() {
  if (G.lz <= 0) return;
  const fade = Math.min(1, G.lz / 0.3, (2.5 - G.lz) / 0.15 + 0.2),
    tx = inp.rx,
    ty = inp.ry;
  ctx.lineCap = 'round';
  for (const mz of G.mz) {
    const m = mz[0];
    if (!m) continue;
    const j = S.calm ? 0 : Math.sin(performance.now() / 30) * 1.5;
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
