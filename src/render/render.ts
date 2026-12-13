/* One frame: sky, landscape, enemies and boss inside the rolled and shaken view; then effects, cannons,
   bolts and HUD-like overlays; then the bloom pass; then the reticle on top of everything. */
import { F, GUN, H, PAL, W } from '../config';
import { ctx, cv } from '../dom';
import { dX, dY, X, Y } from '../level/track';
import { P, S } from '../settings';
import { G, mode } from '../state';
import { target } from '../game/combat';
import { bossDraw } from './boss';
import { setCam } from './camera';
import { SC, sm, sm2, sm2x, smx } from './canvas';
import { cockpit, drawBolts, reticle } from './cockpit';
import { drawFx } from './fx';
import { drawObjects } from './objects';
import { drawDeflector, drawLaser, drawMissiles } from './special';
import { backdrop, drawSolid, hills, world } from './world';

/** speed lines streaming past */
function dust() {
  if (S.calm || !G.dust) return;
  ctx.strokeStyle = P()[1];
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (const d of G.dust) {
    const z2 = d.z + G.v * 0.07;
    ctx.moveTo(W / 2 + (d.x / d.z) * F, H / 2 - (d.y / d.z) * F);
    ctx.lineTo(W / 2 + (d.x / z2) * F, H / 2 - (d.y / z2) * F);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

export function render() {
  const z = G.z,
    a = Math.atan(dX(z + 8)),
    pt = Math.atan(dY(z + 8));
  setCam({
    x: X(z) + (G.dx || 0),
    y: Y(z),
    z,
    cy: Math.cos(a),
    sy: Math.sin(a),
    cp: Math.cos(pt),
    sp: Math.sin(pt),
    yaw: a,
    pitch: pt,
  });
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2 + G.shx, H / 2 + G.shy);
  ctx.rotate(G.roll + (G.droll || 0));
  ctx.translate(-W / 2, -H / 2);
  backdrop();
  if (G.sk && G.sk.f > 0.01) {
    ctx.globalAlpha = G.sk.f;
    hills();
    ctx.globalAlpha = 1;
  }
  world();
  drawSolid();
  dust();
  drawObjects();
  if (G.boss) bossDraw();
  ctx.restore();
  drawFx();
  if (mode !== 'title') {
    cockpit();
    drawBolts();
    drawLaser();
    drawMissiles();
  }
  drawDeflector();
  /* dodge and damage edge flashes */
  if (G.dodge > 0) {
    ctx.globalAlpha = (G.dodge / 0.3) * 0.5;
    ctx.strokeStyle = GUN;
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, W - 10, H - 10);
    ctx.globalAlpha = 1;
  }
  if (G.hurt > 0) {
    ctx.globalAlpha = (G.hurt / 0.7) * 0.8;
    ctx.strokeStyle = S.pal === 'bone' ? PAL.bone[0] : PAL.red[0];
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, W - 14, H - 14);
    ctx.globalAlpha = 1;
  }
  /* bloom: downsample the frame twice and add it back */
  smx.clearRect(0, 0, sm.width, sm.height);
  smx.drawImage(cv, 0, 0, sm.width, sm.height);
  sm2x.clearRect(0, 0, sm2.width, sm2.height);
  sm2x.drawImage(sm, 0, 0, sm2.width, sm2.height);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.7;
  ctx.drawImage(sm, 0, 0, W, H);
  ctx.globalAlpha = 0.85;
  ctx.drawImage(sm2, 0, 0, W, H);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  if (mode === 'play') reticle(!!target());
}
