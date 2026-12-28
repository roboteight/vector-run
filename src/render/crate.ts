/* A supply crate: a banded chest, or a white first-aid kit with red crosses, under its parachute, on its floor lift or standing free. Kept free of game
   logic, so the model viewer can draw one too. */
import { AID_COL, CHEST_FALL, F, GUN, H, NEAR, W } from '../config';
import { ctx } from '../dom';
import { floorAt, X, Y } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import type { Pack, V3 } from '../types';
import { cs, seg2, toScr } from './camera';
import { glow } from './canvas';
import { rec } from './record';
import { louvres, seams, Solid } from './solid';

/** the letters A, M, M, O as polylines in a unit box (x across, y up); -1, -1 lifts the pen */
const LA = [0, 0, 0.5, 1, 1, 0, -1, -1, 0.22, 0.42, 0.78, 0.42],
  LM = [0, 0, 0, 1, 0.5, 0.45, 1, 1, 1, 0],
  LO = [0.22, 0, 0.78, 0, 1, 0.22, 1, 0.78, 0.78, 1, 0.22, 1, 0, 0.78, 0, 0.22, 0.22, 0];
const STENCIL = [LA, LM, LM, LO];
export const LIFT_COL = '#9fb4cc';
const ECOL_GOLD = '#ffd23d';
export function crate(dh: [number, number], t: number, across: number, kind: Pack['kind'], hit: number, tgt: Pack | null, zw?: number) {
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
    /* a point on the chest, in its own frame (x across, y up, z along the track): in the world, and as you see it */
    at = (p: V3): V3 => [ox + p[0] * cy - p[2] * sy, oy + p[1], z + p[0] * sy + p[2] * cy],
    P = (x: number, y: number, w: number): V3 => cs(...at([x, y, w])),
    A = 1.7,
    B = 1.1,
    D = 1.2,
    aid = kind === 'aid',
    m = new Solid(at, hit > 0, 1, undefined, 0.3),
    fine = rec.full || cs(ox, oy, z)[2] < 70,
    /* (a first-aid kit is white all over, so its red crosses stand out against any sector's colours) */
    col = aid ? '#e9f1f6' : ECOL_GOLD,
    trim = aid ? '#93a6b5' : '#b4c6d8',
    skinO = aid ? { dark: 0.5, lit: 0.82 } : { dark: 0.14, lit: 0.42 },
    trimO = { dark: 0.16, lit: 0.42, bias: 0.4 };
  /* the case, and its lid, overhanging a little */
  m.box([-A, A, -D, D], -B, B * 0.5, col, skinO, aid || !fine ? {} : { left: seams(0.33, 0.67), right: seams(0.33, 0.67), front: seams(0.25, 0.5, 0.75) });
  m.block([-A - 0.08, A + 0.08, -D - 0.08, D + 0.08], B * 0.5, [-A + 0.12, A - 0.12, -D + 0.12, D - 0.12], B, col, { ...skinO, bias: 0.2 }, fine && !aid ? { top: louvres(0.1, 0.9, 0.15, 0.85, 1) } : {});
  /* corner posts, and two skids under it */
  for (const x of [-A, A]) for (const w of [-D, D]) m.box([x - 0.13, x + 0.13, w - 0.13, w + 0.13], -B - 0.05, B * 0.52, trim, trimO);
  for (const x of [-A * 0.62, A * 0.62]) m.box([x - 0.18, x + 0.18, -D - 0.1, D + 0.1], -B - 0.22, -B, trim, trimO);
  if (fine) {
    /* two latches on the front and back, and a carrying handle at each end */
    for (const w of [-1, 1]) for (const x of [-A * 0.72, A * 0.72]) m.box([x - 0.16, x + 0.16, w * (D + 0.1) - 0.07, w * (D + 0.1) + 0.07], B * 0.28, B * 0.68, trim, { ...trimO, bias: 0.9 });
    for (const s of [-1, 1]) m.lines([[[s * (A + 0.08), 0, -0.45], [s * (A + 0.32), -0.02, -0.4], [s * (A + 0.32), -0.02, 0.4], [s * (A + 0.08), 0, 0.45]]], trim, 2, 1, m.sees([s * A, 0, 0], [s, 0, 0]) ? 1 : -1);
  }
  if (aid) {
    /* a red cross on the front, the back, the lid and both ends */
    const cross = (q: (u: number, v: number) => V3, cen: V3, r: number) => {
      const a = r * 0.3;
      for (const [w, h] of [[r, a], [a, r]]) m.face([q(-w, -h), q(w, -h), q(w, h), q(-w, h)], cen, AID_COL, { dark: 0.85, lit: 0.15, lw: 0.6, bias: 1.2 });
    };
    for (const w of [-1, 1]) cross((u, v) => [u, v - 0.28, w * (D + 0.04)], [0, 0, 0], 0.7);
    for (const s of [-1, 1]) cross((u, v) => [s * (A + 0.04), v - 0.28, u], [0, 0, 0], 0.66);
    cross((u, v) => [u, B + 0.03, v], [0, 0, 0], 0.74);
  } else {
    /* AMMO stencilled on the front, the face that comes at you, over a dark panel; rounds in racks along both ends */
    const lw = 0.5,
      gap = 0.14,
      lh = 0.86,
      x0 = -(4 * lw + 3 * gap) / 2,
      f = -D - 0.05,
      L: V3[][] = [];
    m.face([[-1.12, -0.86, f + 0.02], [1.12, -0.86, f + 0.02], [1.12, 0.32, f + 0.02], [-1.12, 0.32, f + 0.02]], [0, 0, 0], '#ff9a2e', { dark: 0.05, lit: 0.1, lw: 0.8, bias: 0.8 });
    STENCIL.forEach((g, i) => {
      const ax = x0 + i * (lw + gap);
      for (let k = 0; k + 3 < g.length; k += 2)
        if (g[k] >= 0 && g[k + 2] >= 0) L.push([[ax + g[k] * lw, -0.7 + g[k + 1] * lh, f], [ax + g[k + 2] * lw, -0.7 + g[k + 3] * lh, f]]);
    });
    if (m.sees([0, 0, -D], [0, 0, -1])) m.lines(L, GUN, 2.2, 1, 1.4);
    if (fine)
      for (const s of [-1, 1])
        if (m.sees([s * A, 0, 0], [s, 0, 0]))
          for (const w of [-0.66, -0.22, 0.22, 0.66]) {
            m.tube([s * (A + 0.1), -0.85, w], [s * (A + 0.1), -0.15, w], 0.15, 0.15, 7, '#ff9a2e', { lit: 0.44, bias: 0.6 });
            m.tube([s * (A + 0.1), -0.15, w], [s * (A + 0.1), 0.2, w], 0.15, 0.03, 7, trim, { lit: 0.5, bias: 0.6 });
          }
  }
  m.paint();
  /* a target: where it is on the screen, to aim at */
  if (tgt) {
    /* (still falling on its parachute: the target takes in the crate and the canopy over it, so it can be shot
       down out of the sky) */
    const air = !wp && !lift && !still && c.t < CHEST_FALL,
      q = P(0, air ? 1.8 : 0, 0);
    if (q[2] > NEAR * 2) {
      [tgt.sx, tgt.sy] = toScr(W / 2 + (q[0] / q[2]) * F, H / 2 - (q[1] / q[2]) * F);
      tgt.sr = Math.max(air ? 30 : 12, ((air ? 4.6 : 2.2) * F) / q[2]);
      tgt.cz = q[2];
    }
  }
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
  /* (out in orbit there's no air to hold one open: it just drifts in) */
  const fold = tgt?.bare ? 1 : Math.max(0, Math.min(1, (c.t - CHEST_FALL) / 0.6));
  if (fold < 1) {
    /* twelve gores in the Guard's cyan and white, scalloped round the hem, with a vent at the top, on lines down to the four corners */
    const top = B + 6.5 - fold * 4,
      R = 4.2 * (1 - fold * 0.7),
      N = 12,
      k = new Solid(at, false, 1 - fold, undefined, 0.3),
      ring = (i: number, r: number, y: number): V3 => [Math.cos((i / N) * Math.PI * 2) * R * r, top + y, Math.sin((i / N) * Math.PI * 2) * R * r],
      TIERS = [[1, 0], [0.86, 1.05], [0.52, 1.95], [0.14, 2.3]];
    for (let i = 0; i < N; i++) {
      const g = i % 2 ? '#e4fdff' : GUN;
      for (let j = 0; j < 3; j++) {
        const [[r0, y0], [r1, y1]] = [TIERS[j], TIERS[j + 1]],
          hem: V3[] = j ? [] : [ring(i + 0.5, 0.97, 0.28)];
        k.face([ring(i, r0, y0), ...hem, ring(i + 1, r0, y0), ring(i + 1, r1, y1), ring(i, r1, y1)], [0, top, 0], g, { dark: 0.1, lit: 0.3, two: true, a: 0.9 });
      }
      const [x, w] = [Math.cos(((i + 0.01) / N) * Math.PI * 2) < 0 ? -A : A, Math.sin(((i + 0.01) / N) * Math.PI * 2) < 0 ? -D : D];
      k.lines([[[x, B * 0.52, w], ring(i, 1, 0)]], '#b4c6d8', 0.9, 0.7);
    }
    k.paint();
  }
}
/** plain lines with a faint glow round them */
export function lineSet(col: string, pairs: [V3, V3][], al = 1, lw = 2) {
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
