/* Enemies, power-ups and enemy plasma, projected into the scene. Each draw also records where the object
   landed on screen so the reticle can lock on to it. */
import { ECOL, F, FAR, GUN, H, isSpecial, NEAR, TYPES, W } from '../config';
import { ctx } from '../dom';
import { X, Y } from '../level/track';
import { FLARE_COL, FLARE_T, flarePos } from '../game/flares';
import { S } from '../settings';
import { G } from '../state';
import type { Bullet, Enemy, V3 } from '../types';
import { cs, toScr } from './camera';
import { glow } from './canvas';
import { chainMesh, MESH, SPIN } from './meshes';
import { polyPart, rec } from './record';
import { ICON, poly } from './shapes';
import { drawFighter, type FighterLook } from './fighter';

const RAIDER_LOOK: FighterLook = { line: '#ff6b8e', halo: '#ff1744', hull: '#12030a', flare: '#ff1744', core: '#ffb02e', tip: '#ffe14d' },
  RAIDER_HIT: FighterLook = { ...RAIDER_LOOK, line: '#ffffff', halo: '#ffffff' };

const isChain = (t: string): t is 'worm' | 'dragon' | 'eel' => t === 'worm' || t === 'dragon' || t === 'eel';

function drawMesh(o: Enemy, w: V3, k: number, c: V3) {
  const type = o.type as keyof typeof MESH,
    m = isChain(type) ? chainMesh(type, o.idx || 0, o.grp?.n ?? 8) : MESH[type],
    col = ECOL[type],
    far = c[2] > 150,
    s = (o.hit > 0 ? 1.15 : 1) * (o.big ?? 1);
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
  } else if (type === 'dragon') {
    /* dragons coil more slowly and turn three-quarters on, so the wings and whiskers show */
    const s = o.t * 1.1 - (o.idx || 0) * 0.5;
    a = Math.sin(s) * 0.7 + (o.idx ? 0 : 0.25);
    b = 0.25 + Math.cos(s * 1.3) * 0.25;
    r = Math.cos(s) * 0.35;
  } else if (type === 'manta') {
    /* rays glide across three-quarters on, banking into the turn */
    a = -(o.side ?? 1) * 0.9;
    b = 1.15;
    r = Math.sin(o.t * 1.4) * 0.35 * (o.side ?? 1);
  } else if (type === 'eel') {
    a = b = 0;
  } else {
    const sp = SPIN[type] ?? [0.5, 0.3];
    a = o.t * sp[0] + o.ph;
    b = o.t * sp[1];
  }
  const ca = Math.cos(a),
    sa = Math.sin(a),
    cb = Math.cos(b),
    sb = Math.sin(b),
    cr = Math.cos(r),
    sr = Math.sin(r),
    Q: number[] = [],
    CV: V3[] = [];
  /* the eel points along its leap: its nose (-z) follows the arc, its fins (+y) face out of the curve */
  const eel = type === 'eel',
    fa = o.ang ?? 0,
    fc = Math.cos(fa),
    fs = Math.sin(fa),
    flap = type === 'manta' ? Math.sin(o.t * 4.5) * 0.4 : 0;
  for (const p of m.v) {
    if (eel) {
      const x = p[0] * s,
        y = p[1] * s,
        z = -p[2] * s,
        q = cs(w[0] + z * fc - y * fs, w[1] + z * fs + y * fc, w[2] + x);
      if (q[2] < NEAR) return;
      Q.push(W / 2 + (q[0] / q[2]) * F, H / 2 - (q[1] / q[2]) * F);
      CV.push(q);
      continue;
    }
    const x = p[0] * s,
      y = (p[1] + flap * Math.abs(p[0]) * Math.abs(p[0]) * 0.18) * s,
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
    CV.push(q);
  }
  if (rec.on) {
    /* recording for the Three.js look: the posed mesh in camera space, with a glowing heart in solo enemies and
       chain heads */
    rec.parts.push({
      v: CV,
      e: m.e,
      col,
      lw: 1,
      solid: true,
      hot: o.hit > 0,
      core: isChain(type) && o.idx ? undefined : { at: c, r: TYPES[type].r * 0.13 * (o.big ?? 1) },
    });
    if (type === 'jelly') tentacles(o, w, 1, col, far);
    return;
  }
  {
    /* neon halo */
    const hx = W / 2 + (c[0] / c[2]) * F,
      hy = H / 2 - (c[1] / c[2]) * F,
      hr = Math.min(o.big ? 160 : 90, TYPES[type].r * (o.big ?? 1) * k * 1.6);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = far ? 0.08 : type === 'eel' ? 0.06 : 0.14;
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
  /* white edge detail and vertex points only up close, so distant enemies don't blur to white (the giant eel
     is always close and keeps its colour) */
  if (o.hit > 0 || (c[2] < 50 && type !== 'eel')) {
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
  if (type === 'jelly') tentacles(o, w, lw, col, far);
}

/** a lantern jelly's tentacles: eight trailing strands that sway as it drifts */
function tentacles(o: Enemy, w: V3, lw: number, col: string, far: boolean) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.283 + o.t * 0.25 + o.ph,
      r = i % 2 ? 1.2 : 1.9,
      strand: V3[] = [];
    let first = true;
    for (let j = 0; j <= 7; j++) {
      const sw = Math.sin(o.t * 2.2 + j * 0.7 + i) * 0.12 * j,
        q = cs(
          w[0] + Math.cos(a) * r * (1 - j * 0.05) + sw,
          w[1] - 0.3 - j * (i % 2 ? 0.55 : 0.8),
          w[2] + Math.sin(a) * r + sw * 0.5,
        );
      if (q[2] < NEAR) break;
      strand.push(q);
      const x = W / 2 + (q[0] / q[2]) * F,
        y = H / 2 - (q[1] / q[2]) * F;
      if (first) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      first = false;
    }
    if (rec.on) rec.parts.push(polyPart(strand, col, 0.7, { tube: 0.07 }));
  }
  if (rec.on) return;
  ctx.strokeStyle = col;
  ctx.globalAlpha = far ? 0.3 : 0.6;
  ctx.lineWidth = lw * 0.8;
  ctx.stroke();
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

/** how strongly each enemy shot glows this frame: shots are added on top of each other, so a crowd of them
    would stack up to a white blob; the more there are, the fainter each one's glow */
let bulA = 1;
/** orange enemy plasma with a fading tail; capped in size so it never swells to fill the screen */
function drawBullet(o: Bullet, sx: number, sy: number, k: number) {
  const t = cs(o.x - o.vx * 0.18, o.y - o.vy * 0.18, o.z - o.vz * 0.18);
  /* far-off shots all sit near the middle of the screen, so they glow less until they come close */
  const near = Math.min(1, 0.35 + k / 12);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = bulA * near;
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
  const r = Math.min(26, Math.max(5, 1.6 * k * (o.hit > 0 ? 1.4 : 1)));
  ctx.globalAlpha = bulA * near * 0.7;
  ctx.drawImage(glow(ECOL.bul), sx - r, sy - r, r * 2, r * 2);
  /* the spinning core stays solid, so each shot is still easy to pick out however many there are */
  const a = o.t * 9,
    c1 = Math.cos(a) * r * 0.55,
    s1 = Math.sin(a) * r * 0.55;
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#ffb36b';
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
  if (c[2] < NEAR * 2 || c[2] > FAR || (isEnemy && o.sub)) return;
  const sx = W / 2 + (c[0] / c[2]) * F,
    sy = H / 2 - (c[1] / c[2]) * F,
    k = F / c[2];
  [o.sx, o.sy] = toScr(sx, sy);
  o.sr = Math.max(7, (isEnemy ? TYPES[o.type].r * (o.big ?? 1) : 1) * k);
  o.cz = c[2];
  if (!isEnemy) return drawBullet(o, sx, sy, k);
  if (o.type === 'pu') return drawPu(o, c, sx, sy, k);
  if (o.type === 'raider') {
    /* enemy fighters: the allies' airframe in a black hull and hostile red, flashing white when hit */
    drawFighter(w[0], w[1], w[2], o.ang ?? 0, o.t, o.ph, o.hit > 0 ? RAIDER_HIT : RAIDER_LOOK, 1.3);
    return;
  }
  drawMesh(o, w, k, c);
}

/** the glowing spine joining the surviving segments of each worm, dragon and eel */
function wormSpines() {
  const bodies = new Map<object, Enemy[]>();
  for (const e of G.en)
    if (e.grp && e.sx != null && !e.sub && !e.drop) {
      const l = bodies.get(e.grp) || [];
      l.push(e);
      bodies.set(e.grp, l);
    }
  ctx.lineCap = 'round';
  for (const l of bodies.values()) {
    ctx.strokeStyle = ECOL[l[0].type];
    l.sort((u, v) => u.idx! - v.idx!);
    if (rec.on) {
      /* the body as a glowing tube through the segment centres: thick for the eel, slim for worms and dragons */
      const pts = l.map((e) => cs(X(e.z) + e.ox, Y(e.z) + e.oy, e.z)),
        t = l[0].type;
      rec.parts.push(polyPart(pts, ECOL[t], 1, { tube: t === 'eel' ? 0.75 : t === 'dragon' ? 0.22 : 0.16 }));
      continue;
    }
    for (let i = 1; i < l.length; i++) {
      const a = l[i - 1],
        b = l[i];
      /* (a worm split in two leaves a gap; dragons and eels close up over theirs) */
      if (a.type === 'worm' && b.idx! - a.idx! !== 1) continue;
      if (a.type === 'eel') {
        /* the giant eel's body is a hollow tube: two glowing edge rails and a faint belly between them */
        const dx = b.sx! - a.sx!,
          dy = b.sy! - a.sy!,
          d = Math.hypot(dx, dy) || 1,
          h = Math.min(16, (a.sr! + b.sr!) * 0.28),
          nx = (-dy / d) * h,
          ny = (dx / d) * h;
        ctx.globalAlpha = 0.08;
        ctx.lineWidth = h * 2;
        ctx.beginPath();
        ctx.moveTo(a.sx!, a.sy!);
        ctx.lineTo(b.sx!, b.sy!);
        ctx.stroke();
        ctx.globalAlpha = 0.75;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(a.sx! + nx, a.sy! + ny);
        ctx.lineTo(b.sx! + nx, b.sy! + ny);
        ctx.moveTo(a.sx! - nx, a.sy! - ny);
        ctx.lineTo(b.sx! - nx, b.sy! - ny);
        ctx.stroke();
        continue;
      }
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
  const objs: (Enemy | Bullet)[] = [...G.en, ...G.bul].sort((u, v) => v.z - u.z),
    n = G.bul.reduce((c, b) => c + (b.gone ? 0 : 1), 0);
  bulA = Math.min(1, 1.8 / Math.sqrt(Math.max(1, n)));
  for (const o of objs) drawObj(o);
  ctx.globalAlpha = 1;
  drawFlares();
}

/** decoy flares: white-hot sparks with a smoky trail, fading as they burn out (steady with Reduce motion) */
function drawFlares() {
  if (!G.fl?.length || rec.on) return;
  ctx.globalCompositeOperation = 'lighter';
  for (const f of G.fl) {
    const p = flarePos(f),
      c = cs(...p),
      t = cs(p[0] - f.vx * 0.12, p[1] - f.vy * 0.12 + 0.6, p[2] + 0.8);
    if (c[2] < NEAR || t[2] < NEAR) continue;
    const sx = W / 2 + (c[0] / c[2]) * F,
      sy = H / 2 - (c[1] / c[2]) * F,
      tx = W / 2 + (t[0] / t[2]) * F,
      ty = H / 2 - (t[1] / t[2]) * F,
      fade = Math.min(1, (FLARE_T - f.t) / 0.5),
      flick = S.calm ? 1 : 0.85 + 0.15 * Math.sin(f.t * 40 + f.rz),
      r = Math.min(15, Math.max(7, (1.4 * F) / c[2])) * flick;
    /* a trail of smoke puffs back along its path */
    for (let i = 1; i <= 5; i++) {
      const s = i * 0.09,
        q = cs(p[0] - f.vx * s, p[1] - (f.vy + 3.2 * s * 0.5) * s, p[2]);
      if (q[2] < NEAR) break;
      const pr = Math.min(24, Math.max(4, ((0.9 + i * 0.35) * F) / q[2]));
      ctx.globalAlpha = 0.22 * fade * (1 - i / 6);
      ctx.drawImage(glow('#d9d0c4'), W / 2 + (q[0] / q[2]) * F - pr, H / 2 - (q[1] / q[2]) * F - pr, pr * 2, pr * 2);
    }
    ctx.globalAlpha = 0.5 * fade;
    ctx.strokeStyle = FLARE_COL;
    ctx.lineWidth = Math.max(1.5, r * 0.25);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(sx, sy);
    ctx.stroke();
    ctx.globalAlpha = fade;
    ctx.globalAlpha = 0.7 * fade;
    ctx.drawImage(glow(FLARE_COL), sx - r, sy - r, r * 2, r * 2);
    ctx.globalAlpha = fade;
    ctx.drawImage(glow('#ffffff'), sx - r * 0.4, sy - r * 0.4, r * 0.8, r * 0.8);
    /* white-hot star rays, flickering and turning (still with Reduce motion), so a flare never reads as one more
       glow on a bright boss */
    const ra = S.calm ? 0.4 : f.t * 7 + f.rz,
      rl = r * (S.calm ? 1.3 : 1.1 + 0.4 * Math.abs(Math.sin(f.t * 31 + f.rz)));
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = ra + (k * Math.PI) / 4,
        l = k % 2 ? rl * 0.6 : rl;
      ctx.moveTo(sx - Math.cos(a) * l, sy - Math.sin(a) * l);
      ctx.lineTo(sx + Math.cos(a) * l, sy + Math.sin(a) * l);
    }
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(2, r * 0.18), 0, 6.283);
    ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}
