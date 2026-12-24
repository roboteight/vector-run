/* Enemies, power-ups and enemy plasma, projected into the scene. Each draw also records where the object
   landed on screen so the reticle can lock on to it. */
import { isUnit } from '../game/fliers';
import { drawUnit } from './units';
import { drawSplit } from './bossHydra';
import { drawDrone, SCREAMER, FAN_THROWN, fanShape } from './drone';
import { ECOL, F, FAR, GUN, H, HIT, isSpecial, NEAR, TYPES, W } from '../config';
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
import { drawJelly, drawManta } from './cosmic';
import { drawGround } from './ground';
import { drawJumper } from './jumper';
import { drawFighter, type FighterLook } from './fighter';

export const RAIDER_LOOK: FighterLook = { line: '#ff6b8e', halo: '#ff1744', hull: '#12030a', flare: '#ff1744', core: '#ffb02e', tip: '#ffe14d' };
const RAIDER_HIT: FighterLook = { ...RAIDER_LOOK, line: HIT, halo: HIT };

const isChain = (t: string): t is 'worm' | 'dragon' | 'eel' => t === 'worm' || t === 'dragon' || t === 'eel';

function drawMesh(o: Enemy, w: V3, k: number, c: V3) {
  const type = o.type as keyof typeof MESH,
    m = isChain(type) ? chainMesh(type, o.idx || 0, o.grp?.n ?? 8) : MESH[type],
    col = o.hit > 0 ? HIT : ECOL[type],
    far = c[2] > 150,
    s = o.big ?? 1;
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
    fs = Math.sin(fa);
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
  ctx.lineWidth = lw;
  ctx.stroke();
  /* white edge detail and vertex points only up close, so distant enemies don't blur to white (the giant eel
     is always close and keeps its colour) */
  if (!(o.hit > 0) && c[2] < 50 && type !== 'eel') {
    ctx.globalAlpha = 0.4;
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
    pulse = (o.hit > 0 ? 1.25 : 1) * (o.wp ? 1.8 : 1),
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

/** a boss's rocket: a smoke trail left hanging in the air along the path it has flown (so you can follow each
    one from its pod up and over toward you), a flickering flame, and a pale body with a red nose */
function drawRocket(o: Bullet, sx: number, sy: number, k: number) {
  const pj2 = (p: V3) => {
      const c = cs(p[0], p[1], p[2]);
      return c[2] > NEAR ? ([W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F, c[2]] as const) : null;
    },
    hot = o.hit > 0,
    n = o.trail?.length ?? 0;
  /* the trail: older puffs bigger and fainter (grey smoke, laid over the scene) */
  for (let i = n - 1; i >= 0; i--) {
    const q = pj2(o.trail![i]);
    if (!q) continue;
    const age = (i + 1) / 16,
      r = Math.min(40, Math.max(3, ((0.5 + age * 2.2) * F) / q[2]));
    ctx.globalAlpha = 0.34 * (1 - age);
    ctx.drawImage(glow('#5c5856'), q[0] - r, q[1] - r, r * 2, r * 2);
  }
  /* the body: a fixed length along the way it's flying */
  const sp = Math.hypot(o.vx, o.vy, o.vz) || 1,
    L = o.big ? 9 : o.gr ? 1.5 : 2.4,
    tail = pj2([o.x - (o.vx / sp) * L, o.y - (o.vy / sp) * L, o.z - (o.vz / sp) * L]);
  if (tail) {
    ctx.globalCompositeOperation = 'lighter';
    const r = Math.min(30, Math.max(7, ((1.3 + Math.sin(o.t * 60) * 0.3) * F) / tail[2]));
    ctx.globalAlpha = 0.8;
    ctx.drawImage(glow('#ff7a1a'), tail[0] - r, tail[1] - r, r * 2, r * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.strokeStyle = hot ? HIT : o.gr ? '#ff9a4a' : '#e8c3a0';
    ctx.lineWidth = Math.min(o.big ? 26 : o.gr ? 15 : 7, Math.max(o.gr ? 4 : 2.5, (o.gr ? 1.9 : 0.8) * k));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tail[0], tail[1]);
    ctx.lineTo(sx, sy);
    ctx.stroke();
    ctx.lineCap = 'butt';
    ctx.fillStyle = '#ff3d2e';
    ctx.beginPath();
    ctx.arc(sx, sy, Math.min(o.big ? 13 : o.gr ? 7 : 4, Math.max(o.gr ? 2.4 : 1.6, (o.gr ? 0.85 : 0.4) * k)), 0, 6.283);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}
/** a boss's gun round: a short white-yellow streak (a rail cannon slug: a longer, thicker, white-hot one) */
function drawTracer(o: Bullet, sx: number, sy: number, k: number) {
  const s = o.rl ? 0.09 : 0.05,
    c = cs(o.x - o.vx * s, o.y - o.vy * s, o.z - o.vz * s);
  ctx.globalCompositeOperation = 'lighter';
  const r = Math.min(o.rl ? 34 : 16, Math.max(o.rl ? 8 : 3, k * (o.rl ? 2 : 0.9)));
  ctx.globalAlpha = o.rl ? 0.9 : 0.6;
  ctx.drawImage(glow(o.rl ? '#ffb020' : '#ffe14d'), sx - r, sy - r, r * 2, r * 2);
  if (c[2] > NEAR) {
    ctx.globalAlpha = 1;
    ctx.strokeStyle = o.hit > 0 ? HIT : o.rl ? '#ffe9b0' : '#ffe37a';
    ctx.lineWidth = Math.min(o.rl ? 9 : 5, Math.max(o.rl ? 3 : 1.5, (o.rl ? 0.8 : 0.4) * k));
    ctx.beginPath();
    ctx.moveTo(W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F);
    ctx.lineTo(sx, sy);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

/** how strongly each enemy shot glows this frame: shots are added on top of each other, so a crowd of them
    would stack up to a white blob; the more there are, the fainter each one's glow */
let bulA = 1;
/** orange enemy plasma with a fading tail; capped in size so it never swells to fill the screen */
/** a lift fan hurled by the crippled Leviathan: a brass-rimmed disc tumbling at you, its blades still spinning, a
    trail of smoke behind it */
function drawFan(o: Bullet, k: number) {
  const pj = (p: V3) => {
      const c = cs(p[0], p[1], p[2]);
      return c[2] > NEAR ? ([W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F, c[2]] as const) : null;
    },
    f = fanShape(o),
    hot = o.hit > 0;
  for (let i = (o.trail?.length ?? 0) - 1; i >= 0; i--) {
    const q = pj(o.trail![i]);
    if (!q) continue;
    const age = (i + 1) / 16,
      r = Math.min(60, Math.max(4, ((1.2 + age * 3.5) * F) / q[2]));
    ctx.globalAlpha = 0.5 * (1 - age);
    ctx.drawImage(glow('#7a7068'), q[0] - r, q[1] - r, r * 2, r * 2);
  }
  /* solid: the far face first, then the casing panels from the back round to the front, then the near face */
  const C = (p: V3) => cs(p[0], p[1], p[2])[2],
    [nearF, farF] = C(f.faces[0].mid) < C(f.faces[1].mid) ? f.faces : [f.faces[1], f.faces[0]],
    fillPoly = (P: V3[], col: string, a: number) => {
      const q = P.map(pj);
      if (q.some((x) => !x)) return;
      ctx.globalAlpha = a;
      ctx.fillStyle = col;
      ctx.beginPath();
      q.forEach((x, i) => (i ? ctx.lineTo(x![0], x![1]) : ctx.moveTo(x![0], x![1])));
      ctx.closePath();
      ctx.fill();
    },
    path = (pts: (readonly [number, number, number] | null)[]) =>
      pts.forEach((p, i) => p && (i && pts[i - 1] ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))),
    rimC = hot ? HIT : '#ffb44a',
    bladeC = hot ? HIT : '#4ff0d0',
    lw = Math.min(5, Math.max(1.5, 0.35 * k));
  ctx.lineJoin = 'round';
  fillPoly(farF.rim, '#0c1a1a', 0.95);
  /* the casing, lit on the panels turned toward you (nearer panels drawn last) */
  const order = f.sides.map((P, i) => ({ P, i, d: C([(P[0][0] + P[2][0]) / 2, (P[0][1] + P[2][1]) / 2, (P[0][2] + P[2][2]) / 2]) })).sort((x, y) => y.d - x.d);
  for (const { P, i } of order) {
    fillPoly(P, i % 2 ? '#183434' : '#1f4440', 1);
    const q = P.map(pj);
    if (q.every(Boolean)) {
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = rimC;
      ctx.lineWidth = lw * 0.5;
      ctx.beginPath();
      ctx.moveTo(q[0]![0], q[0]![1]);
      ctx.lineTo(q[3]![0], q[3]![1]);
      ctx.stroke();
    }
  }
  /* the near face: dark, its blades spinning behind the rim */
  fillPoly(nearF.rim, '#0a1414', 0.88);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = bladeC;
  ctx.lineWidth = Math.min(3, Math.max(1, 0.2 * k));
  ctx.beginPath();
  path(nearF.hub.map(pj));
  for (const [a, b] of nearF.spokes) path([pj(a), pj(b)]);
  ctx.stroke();
  ctx.strokeStyle = rimC;
  ctx.lineWidth = lw;
  ctx.beginPath();
  path(nearF.rim.map(pj));
  path(nearF.inner.map(pj));
  path(farF.rim.map(pj));
  ctx.stroke();
  ctx.lineWidth = lw * 0.6;
  ctx.globalAlpha = 0.8;
  ctx.beginPath();
  path(f.seam.map(pj));
  ctx.stroke();
  ctx.globalAlpha = 1;
  /* sparks off the torn mounting */
  const c = pj(f.mid);
  if (c && !S.calm) {
    ctx.globalCompositeOperation = 'lighter';
    const r = Math.min(40, (1.6 * F) / c[2]) * (0.7 + 0.3 * Math.sin(o.t * 40));
    ctx.drawImage(glow('#ff9a4a'), c[0] - r, c[1] - r, r * 2, r * 2);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = 1;
}
function drawBullet(o: Bullet, sx: number, sy: number, k: number) {
  if (o.fan) return drawFan(o, k);
  if (o.rkt) return drawRocket(o, sx, sy, o.big ? k * 2.8 : k);
  if (o.tr) return drawTracer(o, sx, sy, k);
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

/** how far a plane has wound up its attack, 0 to 1 */
const wound = (o: Enemy) => (o.chg ? Math.min(1, 1 - o.chg / 1.8 + 0.15) : o.type === 'lifter' && o.brood != null && o.brood < 2 ? 1 - o.brood / 2 : 0);
export function drawObj(o: Enemy | Bullet) {
  const isEnemy = 'ox' in o;
  const w: V3 = isEnemy ? [X(o.z) + o.ox, Y(o.z) + o.oy, o.z] : [o.x, o.y, o.z],
    c = cs(w[0], w[1], w[2]);
  o.sx = null;
  if (c[2] < NEAR * 2 || c[2] > FAR || (isEnemy && o.sub)) {
    /* (in a dogfight in VR, bandits beside and behind you are still there when you turn your head) */
    if (!rec.on || !isEnemy || !o.ap || Math.hypot(...c) > FAR * 1.6) return;
    if (isUnit(o.type)) drawUnit(o.type, w, o.ang ?? 0, o.t, o.hit > 0, o.ap.yaw, o.ap.pitch, wound(o));
    else if (o.split) drawSplit(w, o.ang ?? 0, o.t, o.hit > 0, o.ap.yaw, o.ap.pitch);
    else if (o.type === 'drone') drawDrone(w[0], w[1], w[2], o.ang ?? 0, o.t, o.hit > 0, SCREAMER, o.ap.yaw, o.ap.pitch);
    else if (o.type === 'raider') drawFighter(w[0], w[1], w[2], o.ang ?? 0, o.t, o.ph, o.hit > 0 ? RAIDER_HIT : RAIDER_LOOK, 1.3, o.ap.yaw, o.ap.pitch);
    return;
  }
  const sx = W / 2 + (c[0] / c[2]) * F,
    sy = H / 2 - (c[1] / c[2]) * F,
    k = F / c[2];
  [o.sx, o.sy] = toScr(sx, sy);
  o.sr = Math.max(7, (isEnemy ? TYPES[o.type].r * (o.big ?? 1) : 'fan' in o && o.fan ? FAN_THROWN : 'vx' in o && o.big ? 3.5 : 1) * k);
  o.cz = c[2];
  if (!isEnemy) return drawBullet(o, sx, sy, k);
  if (o.type === 'pu') return drawPu(o, c, sx, sy, k);
  if (o.split && o.ap) return drawSplit(w, o.ang ?? 0, o.t, o.hit > 0, o.ap.yaw, o.ap.pitch);
  if (isUnit(o.type)) return drawUnit(o.type, w, o.ang ?? 0, o.t, o.hit > 0, o.ap?.yaw ?? 0, o.ap?.pitch ?? o.pit ?? 0, wound(o));
  if (o.type === 'drone') {
    /* the Leviathan's drones: ball cockpit, long hexagonal wings */
    /* (launching, it starts small inside the bay and grows to full size as it comes out) */
    drawDrone(w[0], w[1], w[2], o.ang ?? 0, o.t, o.hit > 0, o.ap ? SCREAMER : SCREAMER * Math.min(1, 0.3 + (o.life / 0.6) * 0.7), o.ap?.yaw ?? (o.esc ? 0 : undefined), o.ap?.pitch ?? o.pit ?? 0);
    return;
  }
  if (o.type === 'raider') {
    /* enemy fighters: the allies' airframe in a black hull and hostile red, outlined in orange when hit */
    drawFighter(w[0], w[1], w[2], o.ang ?? 0, o.t, o.ph, o.hit > 0 ? RAIDER_HIT : RAIDER_LOOK, 1.3, o.ap?.yaw ?? 0, o.ap?.pitch ?? o.pit ?? 0);
    return;
  }
  if (o.type === 'jelly') return drawJelly(w, o.t, o.ph, o.hit > 0);
  if (o.type === 'manta') return drawManta(w, o.t, o.side ?? 1, o.hit > 0);
  if (o.gv) return drawGround(o);
  if (o.type === 'kami') return drawJumper(o);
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
  /* far to near: down the track on the rail; by distance from the camera in a dogfight, where you can face any way */
  const depth = (o: Enemy | Bullet) => ('ox' in o ? cs(X(o.z) + o.ox, Y(o.z) + o.oy, o.z) : cs(o.x, o.y, o.z))[2],
    objs: (Enemy | Bullet)[] = G.af && G.af.ph !== 'offer' ? [...G.en, ...G.bul].sort((u, v) => depth(v) - depth(u)) : [...G.en, ...G.bul].sort((u, v) => v.z - u.z),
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
      ctx.globalAlpha = 0.2 * fade * (1 - i / 6);
      ctx.drawImage(glow('#6a6562'), W / 2 + (q[0] / q[2]) * F - pr, H / 2 - (q[1] / q[2]) * F - pr, pr * 2, pr * 2);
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
      rl = 0.75 * r * (S.calm ? 1.3 : 1.1 + 0.4 * Math.abs(Math.sin(f.t * 31 + f.rz)));
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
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
