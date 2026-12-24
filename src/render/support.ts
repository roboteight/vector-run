/* Drawing support from base: the friendly fighters, the satellite strike's targeting beam and the beam itself, and
   supply crates by parachute (the ARMED chest and care packages). */
import { F, GUN, H, HIT, NEAR, W } from '../config';
import { ctx } from '../dom';
import { floorAt, X, Y } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import type { Pack, V3 } from '../types';
import { ALLY, SAT_LOCK, satFront } from '../game/support';
import { CHEST_FALL } from '../game/special';
import { clipN, cs, pj, seg2, toScr } from './camera';
import { flying, AID_COL, packAt } from '../game/drops';
import { glow } from './canvas';
import { boom } from './fx';
import { drawFighter, type FighterLook } from './fighter';
import { polyPart, rec } from './record';

const proj = (p: V3): [number, number] | null => {
  const c = cs(p[0], p[1], p[2]);
  return c[2] < NEAR ? null : [W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F];
};

export const ALLY_LOOK: FighterLook = { line: ALLY, halo: GUN, hull: '#04121a', flare: GUN, core: '#ff9a3d', tip: '#ff3b3b' };


/** friendlies in a dogfight, chasing the raiders round you (and any going down in flames) */
export function drawDog() {
  const d = G.dog;
  if (!d) return;
  for (const s of d.ships) {
    const z = G.z + s.dz;
    if (s.dz < 2) {
      s.sx = null;
      continue;
    }
    const c = drawFighter(X(z) + s.x, Y(z) + s.y, z, s.ang, d.t, s.seed, ALLY_LOOK, 1, 0, s.pit ?? 0);
    s.sx = c ? c[0] : null;
    s.sy = c ? c[1] : undefined;
  }
}

export function drawWing() {
  const w = G.wing;
  if (!w) return;
  for (const s of w.ships) {
    const z = G.z + s.dz,
      /* bank into the sway */
      c = drawFighter(X(z) + s.x, Y(z) + s.y, z, Math.sin(w.t * 0.72 + s.fx) * 0.25, w.t, s.fx, ALLY_LOOK, 1, 0, s.pit ?? 0);
    s.sx = c ? c[0] : null;
    s.sy = c ? c[1] : undefined;
  }
}

/** the satellite strike: a thin targeting beam while it locks on, then a column of light sweeping down the track */
export function drawSat() {
  const s = G.sat;
  if (!s) return;
  const front = satFront();
  if (rec.on) recSat(front);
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

/** the satellite strike in camera space, for the VR view: the targeting line and its closing ring, then the
    column of light and the scorched trail */
function recSat(front: number | null) {
  const s = G.sat!,
    z = front ?? G.z + 40,
    at = (dy: number, zz = z) => cs(X(zz), Y(zz) + dy, zz);
  if (front == null) {
    const r = 6 * (1 - s.t / SAT_LOCK) + 1,
      ring = Array.from({ length: 17 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        return cs(X(z) + Math.cos(a) * r, Y(z) - 6, z + Math.sin(a) * r);
      });
    rec.parts.push(polyPart([at(400), at(-6)], '#ff5a5a', 0.6), polyPart(ring, '#ff5a5a', 0.6));
    return;
  }
  const fade = Math.min(1, (SAT_LOCK + 2.5 - s.t) / 0.5);
  if (fade <= 0) return;
  rec.parts.push(
    polyPart([at(400), at(-6)], '#bff8ff', fade, { tube: 3 }),
    polyPart([at(-6, G.z + 12), at(-6)], '#ff9a3d', fade * 0.5),
  );
}

/* ---------- supply crates under a cyan parachute: the ARMED chest, and care packages (game/drops.ts) ----------
   An ammo crate is gold and stencilled AMMO; a first-aid kit is white with a red cross on every side you see. */
export function drawChest() {
  const out = !!flying();
  for (const p of G.packs) {
    p.sx = null;
    /* (in the open, only the crates hanging out there; on the rail, only the rail's) */
    if (out !== !!p.wp) continue;
    if (p.zw != null && p.zw - G.z > 1) hatch(p.t, p.x, p.zw);
    if (p.gone) continue;
    if (p.wp && p.kind !== 'chest') coin(p);
    else crate(packAt(p), p.t, p.x, p.kind, p.hit, p, p.zw);
  }
}

const HATCH_COL = '#ffb347',
  LIFT_COL = '#9fb4cc',
  /* the hatch's half width across and half depth along the track */
  HW = 2.4,
  HD = 1.9;
/** a crate's floor hatch, under a roof: a dark opening edged in hazard amber, its two doors sliding apart along
    the floor as it opens */
function hatch(t: number, across: number, z: number) {
  const fl = Y(z) + floorAt(z),
    ox = X(z) + across,
    P = (x: number, y: number, w: number): V3 => cs(ox + x, fl + y, z + w),
    k = Math.min(1, t / 0.35),
    hole = [P(-HW, 0, -HD), P(HW, 0, -HD), P(HW, 0, HD), P(-HW, 0, HD)];
  if (rec.on) rec.parts.push({ v: hole, e: [], col: '#05080c', lw: 0, solid: false, faces: [[0, 1, 2, 3]], fill: '#05080c' });
  else {
    const poly = clipN(hole);
    if (poly.length >= 3) {
      ctx.fillStyle = '#05080c';
      ctx.beginPath();
      poly.forEach((q, i) => {
        const s = pj(q);
        if (i) ctx.lineTo(s[0], s[1]);
        else ctx.moveTo(s[0], s[1]);
      });
      ctx.closePath();
      ctx.fill();
    }
  }
  const E: [V3, V3][] = [];
  for (let i = 0; i < 4; i++) E.push([hole[i], hole[(i + 1) % 4]]);
  /* hazard stripes along its front and back lips */
  for (let i = -2; i <= 2; i++) E.push([P(i * 0.9 - 0.3, 0, -HD - 0.5), P(i * 0.9 + 0.3, 0, -HD)], [P(i * 0.9 - 0.3, 0, HD), P(i * 0.9 + 0.3, 0, HD + 0.5)]);
  lineSet(HATCH_COL, E, 1, 2);
  /* the two doors: shut, they meet in the middle; open (k = 1), each has slid out a full width to its side.
     Each is a plate with a raised rim and a diagonal brace */
  const ease = 1 - Math.pow(1 - k, 3),
    D2: [V3, V3][] = [];
  for (const s of [-1, 1]) {
    const x0 = s * HW * ease,
      x1 = s * HW * (1 + ease),
      y = 0.05,
      c = [P(x0, y, -HD), P(x1, y, -HD), P(x1, y, HD), P(x0, y, HD)];
    for (let i = 0; i < 4; i++) D2.push([c[i], c[(i + 1) % 4]]);
    D2.push([c[0], c[2]], [c[1], c[3]]);
  }
  lineSet(LIFT_COL, D2, 0.9, 1.4);
}
/** edges in one colour with a soft glow (and in the VR view, the same edges in camera space) */
function lineSet(col: string, pairs: [V3, V3][], al = 1, lw = 2) {
  if (rec.on) {
    if (al > 0.02) rec.parts.push({ v: pairs.flat(), e: pairs.flatMap((_, i) => [i * 2, i * 2 + 1]), col, lw: (lw / 2) * al, solid: false });
    return;
  }
  ctx.beginPath();
  for (const [a, b] of pairs) seg2(a, b);
  ctx.strokeStyle = col;
  ctx.globalAlpha = 0.3 * al;
  ctx.lineWidth = lw * 3;
  ctx.stroke();
  ctx.globalAlpha = al;
  ctx.lineWidth = lw;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** health or ammo floating in the open: a thick coin turning in the air, as the special weapons' diamonds do. White with a red
    cross for health; gold, with three rounds on it, for ammo */
const COIN = 2.3;
function coin(p: Pack) {
  const w = p.wp!,
    you = G.af?.p ?? [w[0], w[1], w[2] - 1],
    aid = p.kind === 'aid',
    /* (it swings from side to side rather than right round, so you can always see what it is) */
    a = Math.atan2(you[0] - w[0], w[2] - you[2]) + (S.calm ? 0.25 : Math.sin(p.t * 2) * 0.85),
    ca = Math.cos(a),
    sa = Math.sin(a),
    y0 = w[1] + (S.calm ? 0 : Math.sin(p.t * 1.7) * 0.4),
    P = (x: number, y: number, d: number): V3 => cs(w[0] + x * ca - d * sa, y0 + y, w[2] + x * sa + d * ca),
    n = aid ? 16 : 6,
    ring = (r: number, d: number) => Array.from({ length: n }, (_, i) => P(Math.sin(((i + 0.5) / n) * 6.2832) * r, Math.cos(((i + 0.5) / n) * 6.2832) * r, d)),
    front = ring(COIN, -0.35),
    back = ring(COIN, 0.35),
    m = P(0, 0, 0),
    col = p.hit > 0 ? HIT : aid ? AID_COL : ECOL_GOLD;
  if (m[2] <= NEAR * 2) return;
  const fill = (v: V3[], c: string, faces?: number[][]) => {
      if (rec.on) rec.parts.push({ v, e: [], col: c, lw: 0, solid: false, faces: faces ?? [v.map((_, i) => i)], fill: c });
      else {
        const q = clipN(v);
        if (q.length < 3) return;
        ctx.fillStyle = c;
        ctx.beginPath();
        q.forEach((s, i) => (i ? ctx.lineTo(...(pj(s).slice(0, 2) as [number, number])) : ctx.moveTo(...(pj(s).slice(0, 2) as [number, number]))));
        ctx.closePath();
        ctx.fill();
      }
    },
    line = (v: V3[], c: string, lw: number, shut = true) => {
      const k = v.length - (shut ? 0 : 1);
      if (rec.on) rec.parts.push({ v, e: Array.from({ length: k }, (_, i) => [i, (i + 1) % v.length]).flat(), col: c, lw: lw / 2, solid: false });
      else {
        ctx.beginPath();
        for (let i = 0; i < k; i++) seg2(v[i], v[(i + 1) % v.length]);
        ctx.strokeStyle = c;
        ctx.lineWidth = lw;
        ctx.stroke();
      }
    };
  fill(back, aid ? '#9aa8b4' : '#7a5c10');
  for (let i = 0; i < n; i++) fill([back[i], back[(i + 1) % n], front[(i + 1) % n], front[i]], aid ? '#9aa8b4' : '#7a5c10');
  fill(front, aid ? '#e6edf2' : '#2a2006');
  line(back, col, 1.4);
  line(front, col, 2.4);
  if (aid) {
    const s = 0.48,
      b = 1.45,
      v = ([[-s, b], [s, b], [s, s], [b, s], [b, -s], [s, -s], [s, -b], [-s, -b], [-s, -s], [-b, -s], [-b, s], [-s, s]] as const).map(([x, y]) => P(x, y, -0.4));
    fill(v, AID_COL, [[0, 1, 6, 7], [10, 3, 4, 9]]);
  } else
    for (const x of [-1, 0, 1]) {
      const v = ([[-0.32, -1.1], [0.32, -1.1], [0.32, 0.5], [0, 1.25], [-0.32, 0.5]] as const).map(([u, y]) => P(x * 0.95 + u, y, -0.4));
      fill(v, ECOL_GOLD);
    }
  [p.sx, p.sy] = toScr(W / 2 + (m[0] / m[2]) * F, H / 2 - (m[1] / m[2]) * F);
  p.sr = Math.max(24, (COIN * 1.3 * F) / m[2]);
  p.cz = m[2];
}
function crate(dh: [number, number], t: number, across: number, kind: Pack['kind'], hit: number, tgt: Pack | null, zw?: number) {
  const c = { t },
    [d, h] = dh,
    /* a crate rising from a floor hatch, rather than coming down by parachute */
    lift = zw != null,
    /* a roadside crate: standing still on the ground, no parachute */
    still = tgt?.gz != null,
    /* the ammo chest floating out in the open, turned to face you (no parachute, since it isn't falling) */
    wp = tgt?.wp,
    you = G.af?.p,
    z = wp ? wp[2] : G.z + d,
    ox = wp ? wp[0] : X(z) + across,
    oy = wp ? wp[1] : Y(z) + h,
    spin = wp && you ? Math.atan2(you[0] - ox, z - you[2]) + (S.calm ? 0 : Math.sin(c.t * 1.6) * 0.25) : !lift && !still && c.t < CHEST_FALL ? Math.sin(c.t * 2.2) * 0.5 : 0,
    cy = Math.cos(spin),
    sy = Math.sin(spin),
    /* a point on the chest, in its own frame (x across, y up, z along the track) */
    P = (x: number, y: number, w: number): V3 => cs(ox + x * cy - w * sy, oy + y, z + x * sy + w * cy),
    A = 1.7,
    B = 1.1,
    D = 1.2,
    box: V3[] = [];
  for (const y of [-B, B]) for (const [x, w] of [[-A, -D], [A, -D], [A, D], [-A, D]]) box.push(P(x, y, w));
  const lines = (col: string, pairs: [V3, V3][], al = 1, lw = 2) => {
    if (rec.on) {
      /* for the VR view: the same edges in camera space */
      if (al > 0.02)
        rec.parts.push({ v: pairs.flat(), e: pairs.flatMap((_, i) => [i * 2, i * 2 + 1]), col, lw: (lw / 2) * al, solid: false });
      return;
    }
    ctx.beginPath();
    for (const [a, b] of pairs) seg2(a, b);
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.3 * al;
    ctx.lineWidth = lw * 3;
    ctx.stroke();
    ctx.globalAlpha = al;
    ctx.lineWidth = lw;
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.6 * al;
    ctx.lineWidth = lw * 0.4;
    ctx.stroke();
    ctx.globalAlpha = 1;
  };
  const E: [V3, V3][] = [];
  for (let i = 0; i < 4; i++) E.push([box[i], box[(i + 1) % 4]], [box[i + 4], box[((i + 1) % 4) + 4]], [box[i], box[i + 4]]);
  /* the lid line round the front and sides, and metal bands over the top and down the back */
  E.push([P(-A, B * 0.55, -D), P(A, B * 0.55, -D)], [P(A, B * 0.55, -D), P(A, B * 0.55, D)], [P(-A, B * 0.55, -D), P(-A, B * 0.55, D)]);
  for (const x of [-A * 0.55, A * 0.55]) E.push([P(x, B, -D), P(x, B, D)], [P(x, B, D), P(x, -B, D)]);
  const aid = kind === 'aid';
  if (aid) {
    /* a first-aid kit is solid white, so its red crosses stand out against any sector's colours */
    const F6 = [
        [0, 1, 2, 3],
        [4, 5, 6, 7],
        [0, 1, 5, 4],
        [3, 2, 6, 7],
        [0, 3, 7, 4],
        [1, 2, 6, 5],
      ],
      fill = '#e6edf2';
    if (rec.on) rec.parts.push({ v: box, e: [], col: fill, lw: 0, solid: false, faces: F6, fill, flash: hit > 0 ? 0.6 : 0 });
    else {
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (const f of F6) {
        const poly = clipN(f.map((i) => box[i]));
        if (poly.length < 3) continue;
        poly.forEach((v, i) => {
          const s = pj(v);
          if (i) ctx.lineTo(s[0], s[1]);
          else ctx.moveTo(s[0], s[1]);
        });
        ctx.closePath();
      }
      ctx.fill();
    }
  }
  lines(hit > 0 ? HIT : aid ? '#9aa8b4' : ECOL_GOLD, E);
  /* a target: where it is on the screen, to aim at */
  if (tgt) {
    /* (still falling on its parachute: the target takes in the crate and the canopy over it, so it can be shot
       down out of the sky) */
    const air = !wp && !lift && !still && c.t < CHEST_FALL,
      m = P(0, air ? 1.8 : 0, 0);
    if (m[2] > NEAR * 2) {
      [tgt.sx, tgt.sy] = toScr(W / 2 + (m[0] / m[2]) * F, H / 2 - (m[1] / m[2]) * F);
      tgt.sr = Math.max(air ? 30 : 12, ((air ? 4.6 : 2.2) * F) / m[2]);
      tgt.cz = m[2];
    }
  }
  if (aid) {
    /* a red cross on the front, the top and both ends */
    const X3: [V3, V3][] = [],
      polys: V3[][] = [],
      cross = (at: (u: number, v: number) => V3, s: number) => {
        const a = s * 0.22,
          b = s * 0.62,
          pts: [number, number][] = [[-a, b], [a, b], [a, a], [b, a], [b, -a], [a, -a], [a, -b], [-a, -b], [-a, -a], [-b, -a], [-b, a], [-a, a]],
          v = pts.map((q) => at(...q));
        for (let i = 0; i < v.length; i++) X3.push([v[i], v[(i + 1) % v.length]]);
        polys.push(v);
      };
    cross((u, v) => P(u, v, -D - 0.02), B * 1.4);
    cross((u, v) => P(u, B + 0.02, v), D * 1.4);
    cross((u, v) => P(-A - 0.02, v, u), B * 1.4);
    cross((u, v) => P(A + 0.02, v, u), B * 1.4);
    /* filled solid red: in VR as its two bars (the headset fills convex faces), painted whole on the flat view */
    if (rec.on)
      for (const v of polys)
        rec.parts.push({ v, e: [], col: AID_COL, lw: 0, solid: false, faces: [[0, 1, 6, 7], [10, 3, 4, 9]], fill: AID_COL });
    else {
      ctx.fillStyle = AID_COL;
      for (const v of polys) {
        const poly = clipN(v);
        if (poly.length < 3) continue;
        ctx.beginPath();
        poly.forEach((q, i) => {
          const s = pj(q);
          if (i) ctx.lineTo(s[0], s[1]);
          else ctx.moveTo(s[0], s[1]);
        });
        ctx.closePath();
        ctx.fill();
      }
    }
    lines(AID_COL, X3, 1, 2.4);
  }
  /* AMMO stencilled across the front, the face that comes at you */
  const L: [V3, V3][] = [],
    lw = 0.62,
    gap = 0.16,
    lh = 1.15,
    x0 = -(4 * lw + 3 * gap) / 2,
    y0 = -B + 0.25,
    f = -D - 0.02;
  if (!aid) STENCIL.forEach((g, i) => {
    const ax = x0 + i * (lw + gap);
    for (let k = 0; k + 3 < g.length; k += 2)
      if (g[k] >= 0 && g[k + 2] >= 0) L.push([P(ax + g[k] * lw, y0 + g[k + 1] * lh, f), P(ax + g[k + 2] * lw, y0 + g[k + 3] * lh, f)]);
  });
  lines(GUN, L, 1, 2.2);
  if (lift) {
    /* the scissor lift it rides up on: a plate under the crate, and crossed struts down to the hatch */
    const base = Y(z) + floorAt(z) - oy,
      top = -B - 0.12,
      hgt = top - base,
      SL: [V3, V3][] = [];
    if (hgt > 0.2) {
      const n = 3,
        st = hgt / n,
        x = A * 0.8;
      for (const w of [-D * 0.7, D * 0.7])
        for (let i = 0; i < n; i++) {
          const y0 = base + i * st;
          SL.push([P(-x, y0, w), P(x, y0 + st, w)], [P(x, y0, w), P(-x, y0 + st, w)]);
        }
      for (const sx of [-x, x]) SL.push([P(sx, top, -D * 0.7), P(sx, top, D * 0.7)]);
    }
    SL.push([P(-A - 0.2, top, -D - 0.2), P(A + 0.2, top, -D - 0.2)], [P(A + 0.2, top, -D - 0.2), P(A + 0.2, top, D + 0.2)]);
    SL.push([P(A + 0.2, top, D + 0.2), P(-A - 0.2, top, D + 0.2)], [P(-A - 0.2, top, D + 0.2), P(-A - 0.2, top, -D - 0.2)]);
    lineSet(LIFT_COL, SL, 1, 1.6);
    return;
  }
  if (wp) return;
  if (still) {
    /* a beacon on a short mast, blinking (steady with Reduce motion), so you spot it in time to shoot it */
    const on = S.calm || Math.sin(c.t * 7) > -0.2,
      col = kind === 'aid' ? AID_COL : ECOL_GOLD,
      m = B + 1.6,
      BL: [V3, V3][] = [[P(0, B, 0), P(0, m, 0)]];
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2,
        a2 = ((i + 1) * Math.PI) / 2,
        r = 0.45;
      BL.push([P(Math.cos(a) * r, m + Math.sin(a) * r, 0), P(Math.cos(a2) * r, m + Math.sin(a2) * r, 0)]);
    }
    lineSet(on ? col : '#5a5a5a', BL, 1, on ? 2.2 : 1.4);
    if (on && !rec.on) {
      const g = P(0, m, 0);
      if (g[2] > NEAR) {
        const r = Math.min(40, (2.4 * F) / g[2]);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.7;
        ctx.drawImage(glow(col), W / 2 + (g[0] / g[2]) * F - r, H / 2 - (g[1] / g[2]) * F - r, r * 2, r * 2);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    return;
  }
  /* the parachute: a domed canopy on lines to the chest's top corners, folding away once it lands */
  const fold = Math.max(0, Math.min(1, (c.t - CHEST_FALL) / 0.6));
  if (fold < 1) {
    const top = 6.5 - fold * 4,
      R = 4.2 * (1 - fold * 0.7),
      N = 8,
      ring: V3[] = [],
      mid: V3[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      ring.push(P(Math.cos(a) * R, B + top, Math.sin(a) * R));
      mid.push(P(Math.cos(a) * R * 0.62, B + top + 1.6, Math.sin(a) * R * 0.62));
    }
    const apex = P(0, B + top + 2.3, 0),
      Q: [V3, V3][] = [];
    for (let i = 0; i < N; i++) Q.push([ring[i], ring[(i + 1) % N]], [mid[i], mid[(i + 1) % N]], [ring[i], mid[i]], [mid[i], apex]);
    for (const [k, i] of [[0, 1], [1, 3], [2, 5], [3, 7]]) Q.push([box[k + 4], ring[i]]);
    lines(GUN, Q, 1 - fold);
  }
}
const ECOL_GOLD = '#ffd23d';
/** the letters A, M, M, O as polylines in a unit box (x across, y up); -1, -1 lifts the pen */
const LA = [0, 0, 0.5, 1, 1, 0, -1, -1, 0.22, 0.42, 0.78, 0.42],
  LM = [0, 0, 0, 1, 0.5, 0.45, 1, 1, 1, 0],
  LO = [0.22, 0, 0.78, 0, 1, 0.22, 1, 0.78, 0.78, 1, 0.22, 1, 0, 0.78, 0, 0.22, 0.22, 0];
const STENCIL = [LA, LM, LM, LO];
