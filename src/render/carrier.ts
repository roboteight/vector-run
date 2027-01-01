/* The enemy carrier where it's met: out of its portal (rings of light that flash open in the sky and spin) and away through another, its body
   (render/carrierHull.ts), its guns and what marks them out, and the smoke as it goes down. Drawn in world space, both from the rail and in the
   dogfight arena; in VR the same faces, lines and glows are recorded for the headset. */
import { nearAim } from './nearAim';
import { F, H, W } from '../config';
import { ctx } from '../dom';
import { CV_RINGS, cvWorld, DECK, deckAt } from '../game/carrierShape';
import { S } from '../settings';
import { G } from '../state';
import { drawGun, drawHull } from './carrierHull';
import { past } from '../game/carrierShape';
import { drawFoeShip, escortsBy } from './flotilla';
import { drawFlatShip } from './flattop';
import { Solid } from './solid';
import { drawThief } from './thief';
import type { Carrier, V3 } from '../types';
import { C, cs, toScr } from './camera';
import { glow } from './canvas';
import { rec } from './record';

const VEIN = '#ff5ac8',
  /* its guns: yellow against the violet hull, and orange (never white) while your shots are landing */
  GUN = '#ffd21a',
  STRUCK = '#ff7a1a',
  NEAR = 1;

/** its guns in view: place, size, strength left and whether just hit */
let marks: [number, number, number, number, boolean][] = [];

const scr = (c: V3): [number, number] => [W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F];

/** (VR) the portal's rings and light, facing you */
function recPortal(cv: Carrier, c: V3) {
  const t = performance.now() / 1000,
    k = cv.portal,
    R = 78 * k,
    d = Math.hypot(...c) || 1,
    /* (a plane square on to you) */
    q = Math.hypot(c[0], c[2]) || 1,
    a: V3 = [c[2] / q, 0, -c[0] / q],
    b: V3 = [(-c[0] * c[1]) / (d * q), q / d, (-c[2] * c[1]) / (d * q)];
  for (let i = 0; i < 5; i++) {
    const r = R * (0.45 + i * 0.14),
      sp = S.calm ? 0 : t * (0.6 + i * 0.35) * (i % 2 ? -1 : 1),
      v: V3[] = [];
    for (let j = 0; j < 9; j++)
      for (let m = 0; m < 4; m++)
        for (const n of [m, m + 1]) {
          const u = sp + j * 0.7 + n * 0.11,
            x = Math.cos(u) * r,
            y = Math.sin(u) * r * 0.92;
          v.push([c[0] + a[0] * x + b[0] * y, c[1] + a[1] * x + b[1] * y, c[2] + a[2] * x + b[2] * y]);
        }
    rec.parts.push({ v, e: v.map((_, n) => n), col: i % 2 ? VEIN : '#9fe8ff', lw: 1, k, solid: false });
  }
  rec.parts.push({ v: [], e: [], col: '#8a6ab0', lw: 0, solid: false, core: { at: c, r: R * 0.55 } });
}
/** the portal: spinning rings of light, flashing as it opens */
function portal(cv: Carrier) {
  if (cv.portal <= 0.01) return;
  const c = cs(cv.pp[0], cv.pp[1], cv.pp[2]);
  if (rec.on) return recPortal(cv, c);
  if (c[2] < NEAR) return;
  const [x, y] = scr(c),
    t = performance.now() / 1000,
    k = cv.portal,
    R = Math.min(900, (78 * k * F) / c[2]),
    calm = S.calm;
  /* the light in its middle, and a flash as it opens */
  ctx.globalCompositeOperation = 'lighter';
  const flash = cv.ph === 'portal' ? Math.max(0, 1 - Math.abs(cv.t - 0.4) * 2.5) : 0;
  ctx.globalAlpha = Math.min(1, 0.55 * k + flash * (calm ? 0.3 : 0.8));
  ctx.drawImage(glow('#d9b8ff'), x - R * 1.4, y - R * 1.4, R * 2.8, R * 2.8);
  /* rings: ellipses spinning at different rates, breaking up and flickering */
  for (let i = 0; i < 5; i++) {
    const rr = R * (0.45 + i * 0.14),
      sp = calm ? 0 : t * (0.6 + i * 0.35) * (i % 2 ? -1 : 1),
      fl = calm ? 1 : 0.6 + 0.4 * Math.sin(t * 9 + i * 2);
    ctx.strokeStyle = i % 2 ? VEIN : '#9fe8ff';
    ctx.lineWidth = 2.5 - i * 0.3;
    ctx.globalAlpha = k * 0.8 * fl;
    ctx.beginPath();
    for (let a = 0; a < 6.283; a += 0.7) {
      ctx.ellipse(x, y, rr, rr * 0.92, sp, a + sp, a + sp + 0.45);
      ctx.moveTo(x + Math.cos(a + 0.7 + sp * 2) * rr, y + Math.sin(a + 0.7 + sp * 2) * rr * 0.92);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

/** smoke and fire pouring off it, far to near: solid, lumpy puffs that swell as they rise, lit orange from below at
    first and then grey, shrinking away at the end */
function puffs(cv: Carrier) {
  const l = (cv.puffs ?? []).map((p) => ({ p, c: cs(...p.p) })).filter((q) => q.c[2] > 8);
  l.sort((a, b) => b.c[2] - a.c[2]);
  for (const { p, c } of l) {
    const k = p.t / p.life,
      r = p.r * Math.min(1, 0.35 + p.t * 2.5) * (k > 0.7 ? (1 - k) / 0.3 : 1),
      N = 11,
      edge = p.hot ? (k < 0.4 ? '#ffe0a0' : '#ff8a2a') : k < 0.14 ? '#ff9a4a' : k < 0.45 ? '#a79fb2' : '#6f687a',
      fill = p.hot ? (k < 0.4 ? '#c8641a' : '#6a2408') : k < 0.14 ? '#4a2a1c' : k < 0.45 ? '#2c2932' : '#1a181f',
      v: V3[] = Array.from({ length: N }, (_, i) => {
        const a = (i / N) * 6.283 + p.life * 9,
          q = r * (0.88 + 0.16 * Math.sin(a * 3 + p.life * 40));
        return [c[0] + Math.cos(a) * q, c[1] + Math.sin(a) * q, c[2]];
      });
    if (rec.on) {
      rec.parts.push({
        v,
        e: v.flatMap((_, i) => [i, (i + 1) % N]),
        col: edge,
        lw: 1,
        k: p.hot ? 0.9 : 0.55,
        solid: false,
        faces: [v.map((_, i) => i)],
        fill,
      });
      continue;
    }
    ctx.beginPath();
    v.forEach((q, i) => {
      const [x, y] = scr(q);
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.closePath();
    /* (close to you it thins out, so it never blots out the view) */
    ctx.globalAlpha = (p.hot ? 0.9 : 0.82) * Math.max(0, Math.min(1, (c[2] - 25) / 110)) * Math.min(1, 95 / ((r / c[2]) * F));
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** the one you shot down, seen from the rail */
/** where its hull is on screen, to shoot at */
function hullTarget(cv: Carrier) {
  /* with its guns gone, its hull is what you shoot: anywhere inside its outline on screen */
  const hl = cv.hull;
  if (hl) {
    hl.sx = null;
    const mid = cs(...cvWorld(cv, [0, 0, 0]));
    if (cv.ph === 'pull' && mid[2] > 30) {
      const xy = (cv.flat ? [-95, -46, 26, 95].map((z): [number, number, number, number] => [z, deckAt(z), DECK / 2, DECK / 2]) : CV_RINGS).flatMap(([z, hw, hh, yc]) =>
        (
          [
            [hw, 0],
            [-hw, 0],
            [0, hh],
            [0, -hh],
          ] as const
        ).map(([x, y]) => cs(...cvWorld(cv, [x * 0.85, yc + y * 0.85, z * 0.92]))),
      )
        .filter((c) => c[2] > 4)
        .map(scr);
      hl.rc = [
        Math.min(...xy.map((p) => p[0])),
        Math.min(...xy.map((p) => p[1])),
        Math.max(...xy.map((p) => p[0])),
        Math.max(...xy.map((p) => p[1])),
      ];
      [hl.sx, hl.sy] = toScr(...scr(mid));
      hl.sr = 40;
      hl.cz = mid[2] - 20;
    }
  }
}
export function drawCarrierWreck() {
  const w = G.wrk,
    was = G.cv;
  if (!w) return;
  G.cv = w.c;
  drawCarrier();
  G.cv = was;
}
export function drawCarrier() {
  const cv = G.cv;
  if (!cv || cv.ph === 'gone') return;
  portal(cv);
  if (cv.em <= 0.02) return;
  const t = performance.now() / 1000,
    calm = S.calm,
    al = Math.min(1, cv.em * 1.6);
  if (cv.thief) {
    const m = new Solid((p) => cvWorld(cv, p), !!cv.hull && cv.hull.hit > 0, al * (cv.ph === 'down' ? 0.8 : 1), undefined, 0.3);
    m.size = 1.1;
    drawThief(m, calm ? 0 : t, cv.ph === 'down' ? 0 : cv.ph === 'crash' ? 0.5 : 1);
    m.paint();
    hullTarget(cv);
    puffs(cv);
    return;
  }
  marks = [];
  const dim = cv.ph === 'down' ? (G.wrk?.c === cv ? 0.8 : 0.3) : cv.ph === 'crash' ? 0.7 : 1,
    /* (its lights gutter as it falls, and go out) */
    lit = cv.ph === 'down' ? 0 : cv.ph === 'crash' ? (calm ? 0.45 : 0.45 + 0.25 * Math.sin(t * 5)) : 1,
    m = new Solid((p) => cvWorld(cv, p), !!cv.hull && cv.hull.hit > 0, al, undefined, 0.3);
  m.size = 1.1;
  /* (its escorts: those beyond it first. On the rail each is sorted in with the scenery instead: render.ts) */
  const esc = cv.flat && (G.af || rec.on) ? escortsBy(cv) : [],
    mid = Math.hypot(cv.p[0] - C.x, cv.p[2] - C.z);
  for (const [d, g] of esc) if (d >= mid) drawFoeShip(g, t);
  if (cv.flat) drawFlatShip(cv, calm ? 0.7 : t);
  else drawHull(m, cv, calm ? 0 : t, lit, dim);
  for (const [d, g] of esc) if (d < mid) drawFoeShip(g, t);
  for (const g of [...cv.guns, ...(cv.esc ?? [])]) {
    const ship = g.kind === 'ship';
    if (g.gone) {
      g.sx = null;
      continue;
    }
    const p = g.l;
    if (!cv.flat) drawGun(m, g);
    /* where the reticle finds it */
    const w = cvWorld(cv, g.l),
      cc = cs(w[0], w[1], w[2]);
    if (cc[2] > NEAR && (cv.ph === 'fight' || (ship ? cv.ph === 'pull' : cv.ph === 'wait'))) {
      /* (only a gun on a side of the hull you can see; its place on screen banks with the view, like every target) */
      const n: V3 = cv.flat ? (g.kind === 'can' ? [0, 1, 0] : [Math.sign(p[0]) * 0.6, 0.8, 0]) : g.kind === 'msl' ? [0, -1, 0] : p[0] ? [Math.sign(p[0]), 0, 0] : [0, 1, 0],
        o = cvWorld(cv, [p[0] + n[0], p[1] + n[1], p[2] + n[2]]),
        e: V3 = [C.x - w[0], C.y - w[1], C.z - w[2]],
        fc = ship ? (past(cv, [C.x, C.y, C.z], w) ? 1 : -1) : ((o[0] - w[0]) * e[0] + (o[1] - w[1]) * e[1] + (o[2] - w[2]) * e[2]) / (Math.hypot(...e) || 1);
      if (fc < -0.35) g.sx = null;
      else {
        const [x, y] = scr(cc),
          r = Math.max(13, ((g.sh?.k === 'destroyer' ? 13 : g.sh?.k === 'corvette' ? 10 : 6.5) * F) / cc[2]);
        [g.sx, g.sy] = toScr(x, y);
        g.sr = r;
        g.cz = cc[2];
        if (rec.on) {
          /* (the same corner brackets, out at the gun, with its strength left underneath) */
          const s = Math.max(7.5, cc[2] * 0.035),
            l = s * 0.45,
            v: V3[] = [],
            put = (dx: number, dy: number) => v.push([cc[0] + dx, cc[1] + dy, cc[2] - 4]);
          for (const i of [-1, 1])
            for (const j of [-1, 1]) {
              put(i * s, j * (s - l));
              put(i * s, j * s);
              put(i * s, j * s);
              put(i * (s - l), j * s);
            }
          put(-s, -s * 1.25);
          put(-s + 2 * s * Math.max(0, g.hp / g.max), -s * 1.25);
          rec.parts.push({
            v,
            e: v.map((_, i) => i),
            col: g.hit > 0 ? STRUCK : GUN,
            lw: 1.6,
            k: 1.6 * al * nearAim(g.sx, g.sy, g.sr),
            solid: false,
          });
        } else marks.push([x, y, r, g.hp / g.max, g.hit > 0]);
      }
    } else g.sx = null;
  }
  hullTarget(cv);
  m.paint();
  puffs(cv);
  /* corner brackets round each gun you can hit, with its strength left underneath, so they stand out */
  for (const [x, y, r, hp, hit] of marks) {
    const q = r * 1.15,
      l = q * 0.45;
    ctx.strokeStyle = hit ? STRUCK : GUN;
    ctx.globalAlpha = 0.85 * al * nearAim(...toScr(x, y), r);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        ctx.moveTo(x + i * q, y + j * (q - l));
        ctx.lineTo(x + i * q, y + j * q);
        ctx.lineTo(x + i * (q - l), y + j * q);
      }
    ctx.moveTo(x - q, y + q + 5);
    ctx.lineTo(x - q + 2 * q * Math.max(0, hp), y + q + 5);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
