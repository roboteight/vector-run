/* The enemy carrier: a huge, bulbous, almost living airship. Its hull swells and narrows in lobes along its
   length, ribbed like a spine, with glowing veins that pulse along its skin and a row of fins down its back. Six
   launch tubes (each wide enough for a fighter) jut from its flanks, flaring at the mouth and lighting up as they
   launch; gatling turrets sit round its middle and a heat-seeker turret hangs underneath. It comes out of a portal:
   rings of light that flash open in the sky and spin, and it leaves through another. Drawn in world space,
   both from the rail and in the dogfight arena; in VR the same faces, lines and glows are recorded for the headset. Faces are
   sorted far to near, since its hull isn't convex. */
import { nearAim } from './nearAim';
import { F, H, W } from '../config';
import { ctx } from '../dom';
import { CV_RINGS, CV_TUBES, cvAt, cvWorld } from '../game/carrierShape';
import { S, shade } from '../settings';
import { G } from '../state';
import { Solid } from './solid';
import { drawThief } from './thief';
import type { Carrier, V3 } from '../types';
import { C, cs, toScr } from './camera';
import { glow } from './canvas';
import { rec } from './record';

const HULL = '#b04dff',
  VEIN = '#ff5ac8',
  /* its guns: yellow against the violet hull, and orange (never white) while your shots are landing */
  GUN = '#ffd21a',
  STRUCK = '#ff7a1a',
  NEAR = 1;
const LIGHT: V3 = [0.35, 0.85, -0.4];

type Poly = { cam: V3[]; d: number; fill: string; edge: string; lw: number; a: number };
let polys: Poly[] = [];
/** its guns in view: place, size, strength left and whether just hit */
let marks: [number, number, number, number, boolean][] = [];

const scr = (c: V3): [number, number] => [W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F];
const gunCol = (c: string) => c === GUN || c === STRUCK;
/** how much dimmer its lines are drawn in VR the further off it is */
const thin = (d: number) => Math.max(0.35, Math.min(1, 90 / Math.max(1, d)));
/** a solid face (its corners in the carrier's own frame), shaded by how it faces the light, kept if it faces you */
function face(
  cv: Carrier,
  pl: V3[],
  cen: V3,
  col: string,
  o: { dark?: number; lit?: number; lw?: number; edge?: string; a?: number } = {},
) {
  const w = pl.map((p) => cvWorld(cv, p)),
    cam = w.map((p) => cs(p[0], p[1], p[2]));
  if (!rec.on && cam.some((c) => c[2] < NEAR)) return;
  /* outward normal (away from cen), in its own frame for the light and in camera space for facing */
  const u = [pl[1][0] - pl[0][0], pl[1][1] - pl[0][1], pl[1][2] - pl[0][2]],
    v = [pl[2][0] - pl[0][0], pl[2][1] - pl[0][1], pl[2][2] - pl[0][2]],
    m = pl.reduce((s, p) => [s[0] + p[0] / pl.length, s[1] + p[1] / pl.length, s[2] + p[2] / pl.length] as V3, [
      0, 0, 0,
    ] as V3);
  let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  if (n[0] * (m[0] - cen[0]) + n[1] * (m[1] - cen[1]) + n[2] * (m[2] - cen[2]) < 0) n = n.map((x) => -x);
  const cu = [cam[1][0] - cam[0][0], cam[1][1] - cam[0][1], cam[1][2] - cam[0][2]],
    cv2 = [cam[2][0] - cam[0][0], cam[2][1] - cam[0][1], cam[2][2] - cam[0][2]],
    cc = cs(...cvWorld(cv, cen)),
    fc = cam.reduce((s, p) => [s[0] + p[0] / cam.length, s[1] + p[1] / cam.length, s[2] + p[2] / cam.length] as V3, [
      0, 0, 0,
    ] as V3);
  let cn = [cu[1] * cv2[2] - cu[2] * cv2[1], cu[2] * cv2[0] - cu[0] * cv2[2], cu[0] * cv2[1] - cu[1] * cv2[0]];
  if (cn[0] * (fc[0] - cc[0]) + cn[1] * (fc[1] - cc[1]) + cn[2] * (fc[2] - cc[2]) < 0) cn = cn.map((x) => -x);
  if (cn[0] * fc[0] + cn[1] * fc[1] + cn[2] * fc[2] >= 0) return;
  const nm = Math.hypot(n[0], n[1], n[2]) || 1,
    k = (o.dark ?? 0.1) + (o.lit ?? 0.34) * Math.max(0, (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]) / nm);
  if (rec.on) {
    rec.parts.push({
      v: cam,
      e: cam.flatMap((_, i) => [i, (i + 1) % cam.length]),
      col: shade(o.edge ?? col, dim),
      lw: o.lw ?? 1,
      /* (far off, the hull's lines crowd together and add up: dimmer, and with no glow) */
      k: (gunCol(col) ? 1.1 : 0.6 * thin(fc[2])) * (o.a ?? 1),
      ...(gunCol(col) ? {} : { quiet: 1 as const }),
      solid: false,
      faces: [cam.map((_, i) => i)],
      fill: shade(col, k),
    });
    return;
  }
  polys.push({ cam, d: fc[2], fill: shade(col, k), edge: shade(o.edge ?? col, dim), lw: o.lw ?? 1, a: o.a ?? 1 });
}
/** a ring of points round a centre c, in the plane of a and b */
const ring = (c: V3, a: V3, b: V3, r: number, n: number, r2 = r): V3[] =>
  Array.from({ length: n }, (_, i) => {
    const q = (i / n) * 6.283;
    return [
      c[0] + a[0] * Math.cos(q) * r + b[0] * Math.sin(q) * r2,
      c[1] + a[1] * Math.cos(q) * r + b[1] * Math.sin(q) * r2,
      c[2] + a[2] * Math.cos(q) * r + b[2] * Math.sin(q) * r2,
    ];
  });
/** a tube from p to q, radius r0 to r1, as faces round it */
function tube(cv: Carrier, p: V3, q: V3, r0: number, r1: number, n: number, col: string, o = {}) {
  const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
    dm = Math.hypot(d[0], d[1], d[2]) || 1,
    dir: V3 = [d[0] / dm, d[1] / dm, d[2] / dm],
    up: V3 = Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0],
    a0: V3 = [dir[1] * up[2] - dir[2] * up[1], dir[2] * up[0] - dir[0] * up[2], dir[0] * up[1] - dir[1] * up[0]],
    am = Math.hypot(a0[0], a0[1], a0[2]),
    a: V3 = [a0[0] / am, a0[1] / am, a0[2] / am],
    b: V3 = [dir[1] * a[2] - dir[2] * a[1], dir[2] * a[0] - dir[0] * a[2], dir[0] * a[1] - dir[1] * a[0]],
    A = ring(p, a, b, r0, n),
    B = ring(q, a, b, r1, n),
    mid: V3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    face(cv, [A[i], A[j], B[j], B[i]], mid, col, o);
  }
  return { A, B, a, b, dir };
}
/** a glow at a point in the carrier's frame */
function glowW(cv: Carrier, p: V3, r: number, col: string, al: number) {
  const w = cvWorld(cv, p),
    c = cs(w[0], w[1], w[2]);
  if (rec.on) {
    if (al > 0.01)
      rec.parts.push({ v: [], e: [], col, lw: 0, solid: false, core: { at: c, r: (r / 2) * Math.min(1, al) } });
    return;
  }
  if (c[2] < NEAR || al <= 0.01) return;
  const [x, y] = scr(c),
    rr = Math.min(260, (r * F) / c[2]);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, al);
  ctx.drawImage(glow(col), x - rr, y - rr, rr * 2, rr * 2);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}
/** lines (in its frame), each piece drawn only if the hull's skin under it faces you */
function lines(cv: Carrier, pls: V3[][], col: string, lw: number, al: number, onSkin = true) {
  const eye = (() => {
    /* (the camera, in its frame, for the facing test) */
    const c = G.cv!,
      k = 0.12 + 0.88 * c.em,
      dx = camW[0] - c.p[0],
      dy = camW[1] - c.p[1],
      dz = camW[2] - c.p[2],
      co = Math.cos(c.yaw),
      si = Math.sin(c.yaw);
    return [(dx * co - dz * si) / k, dy / k, (dx * si + dz * co) / k] as V3;
  })();
  const v: V3[] = [];
  ctx.strokeStyle = col;
  ctx.lineWidth = lw;
  ctx.globalAlpha = al;
  ctx.beginPath();
  for (const pl of pls)
    for (let i = 1; i < pl.length; i++) {
      const p = pl[i - 1],
        q = pl[i];
      if (onSkin) {
        const m: V3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2],
          [, , yc] = cvAt(m[2]),
          n: V3 = [m[0], m[1] - yc, 0];
        if (n[0] * (eye[0] - m[0]) + n[1] * (eye[1] - m[1]) < 0) continue;
      }
      const a = cs(...cvWorld(cv, p)),
        b = cs(...cvWorld(cv, q));
      if (rec.on) {
        v.push(a, b);
        continue;
      }
      if (a[2] < NEAR || b[2] < NEAR) continue;
      const [ax, ay] = scr(a),
        [bx, by] = scr(b);
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
    }
  ctx.stroke();
  ctx.globalAlpha = 1;
  if (v.length)
    rec.parts.push({ v, e: v.map((_, i) => i), col, lw, k: al * 0.7 * thin(v[0][2]), quiet: 1, solid: false });
}
let camW: V3 = [0, 0, 0];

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

/** how brightly it's drawn: dimmer as it falls, and dark once it's a wreck */
let dim = 1;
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
      const xy = CV_RINGS.flatMap(([z, hw, hh, yc]) =>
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
  camW = [C.x, C.y, C.z];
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
  polys = [];
  marks = [];
  dim = cv.ph === 'down' ? (G.wrk?.c === cv ? 0.8 : 0.3) : cv.ph === 'crash' ? 0.7 : 1;
  /* the hull: lobed rings along its length */
  const N = 16,
    rings = CV_RINGS.map(([z, hw, hh, yc]) => ring([0, yc, z], [1, 0, 0], [0, 1, 0], hw, N, hh));
  for (let k = 0; k < rings.length - 1; k++)
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      face(
        cv,
        [rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]],
        [0, CV_RINGS[k][3], (CV_RINGS[k][0] + CV_RINGS[k + 1][0]) / 2],
        HULL,
        { dark: 0.08, lit: 0.3, lw: 0.9, a: al },
      );
    }
  /* fins down its back, like a spine */
  for (let z = -44; z <= 40; z += 10) {
    const [, hh, yc] = cvAt(z),
      top = yc + hh - 0.6,
      h = 5 + 3 * Math.sin(z * 0.08 + 1);
    face(
      cv,
      [
        [-0.6, top, z - 3.5],
        [0, top + h, z + 1.5],
        [0.6, top, z - 3.5],
      ],
      [0, top - 4, z],
      HULL,
      { dark: 0.12, lit: 0.4, lw: 0.8, a: al },
    );
    face(
      cv,
      [
        [0.6, top, z - 3.5],
        [0, top + h, z + 1.5],
        [0, top, z + 3.5],
      ],
      [-2, top - 4, z],
      HULL,
      { dark: 0.12, lit: 0.4, lw: 0.8, a: al },
    );
    face(
      cv,
      [
        [-0.6, top, z - 3.5],
        [0, top + h, z + 1.5],
        [0, top, z + 3.5],
      ],
      [2, top - 4, z],
      HULL,
      { dark: 0.12, lit: 0.4, lw: 0.8, a: al },
    );
  }
  /* engine pods at its tail */
  for (const s of [-1, 0, 1]) {
    const y = s ? -2 : 6,
      x = s * 9;
    tube(cv, [x, y, -52], [x * 1.3, y, -70], 4.5, 3.5, 8, HULL, { dark: 0.1, lit: 0.36, lw: 0.9, a: al });
  }
  /* the launch tubes: each from its root on the hull out to a flared mouth, dark inside */
  CV_TUBES.forEach((tb, i) => {
    const { B, a, b, dir } = tube(cv, tb.root, tb.mouth, tb.r * 0.9, tb.r, 10, HULL, {
      dark: 0.1,
      lit: 0.38,
      lw: 1,
      a: al,
    });
    const lip = ring(
      [tb.mouth[0] + dir[0] * 1.5, tb.mouth[1] + dir[1] * 1.5, tb.mouth[2] + dir[2] * 1.5],
      a,
      b,
      tb.r * 1.3,
      10,
    );
    for (let q = 0; q < 10; q++) {
      const j = (q + 1) % 10;
      face(cv, [B[q], B[j], lip[j], lip[q]], tb.mouth, HULL, { dark: 0.14, lit: 0.44, lw: 0.9, a: al });
    }
    /* its dark mouth (lit inside as it launches) */
    face(
      cv,
      lip,
      [tb.mouth[0] - dir[0] * 8, tb.mouth[1] - dir[1] * 8, tb.mouth[2] - dir[2] * 8],
      cv.tf[i] > 0 ? '#ffd0f0' : '#140018',
      { dark: cv.tf[i] > 0 ? 0.9 : 0.6, lit: 0, lw: 1.2, edge: VEIN, a: al },
    );
  });
  /* its guns: a gatling turret is a dome with a pair of barrels; the heat-seeker turret underneath is a squat
     drum with a ring of tubes */
  for (const g of cv.guns) {
    if (g.gone) {
      g.sx = null;
      continue;
    }
    const col = g.hit > 0 ? STRUCK : GUN,
      p = g.l;
    if (g.kind === 'gat') {
      const side = Math.sign(p[0]),
        up = p[0] === 0,
        n: V3 = up ? [0, 1, 0] : [side, 0, 0],
        c: V3 = [p[0] + n[0] * 1.5, p[1] + n[1] * 1.5, p[2]];
      tube(cv, p, [p[0] + n[0] * 3.5, p[1] + n[1] * 3.5, p[2]], 3.2, 2.4, 8, col, {
        dark: 0.14,
        lit: 0.5,
        lw: 1,
        a: al,
      });
      /* barrels toward you (along its aim, out from the hull) */
      const yw = g.yw,
        dx = Math.sin(yw),
        dz = Math.cos(yw),
        ok = up || dx * side > -0.2,
        bx = ok ? dx : side * 0.2,
        b0: V3 = [c[0] + n[0] * 2, c[1] + n[1] * 2, c[2]];
      for (const s of [-1, 1])
        tube(
          cv,
          [b0[0] - dz * s * 0.9, b0[1], b0[2] + bx * s * 0.9],
          [b0[0] + bx * 8 - dz * s * 0.9, b0[1] - 1, b0[2] + dz * 8 + bx * s * 0.9],
          0.7,
          0.6,
          6,
          col,
          { dark: 0.16, lit: 0.5, lw: 0.9, a: al },
        );
      if (g.mf) glowW(cv, [b0[0] + bx * 9, b0[1] - 1, b0[2] + dz * 9], 4, '#ffe14d', (g.mf / 0.15) * al);
    } else {
      tube(cv, p, [p[0], p[1] - 5, p[2]], 5, 4.4, 10, col, { dark: 0.12, lit: 0.46, lw: 1, a: al });
      const C: V3 = [p[0], p[1] - 5.2, p[2]];
      for (let k = 0; k < 6; k++) {
        const q = (k / 6) * 6.283,
          r0: V3 = [C[0] + Math.cos(q) * 2.6, C[1], C[2] + Math.sin(q) * 2.6];
        tube(cv, r0, [r0[0] + Math.cos(q) * 0.8, r0[1] - 3, r0[2] + Math.sin(q) * 0.8], 0.8, 0.8, 6, col, {
          dark: 0.14,
          lit: 0.46,
          lw: 0.8,
          a: al,
        });
      }
      if (g.mf) glowW(cv, [C[0], C[1] - 3, C[2]], 6, '#ff7a1a', (g.mf / 0.3) * al);
    }
    /* where the reticle finds it */
    const w = cvWorld(cv, g.l),
      cc = cs(w[0], w[1], w[2]);
    if (cc[2] > NEAR && (cv.ph === 'fight' || cv.ph === 'wait')) {
      /* (only a gun on a side of the hull you can see; its place on screen banks with the view, like every target) */
      const n: V3 = g.kind === 'msl' ? [0, -1, 0] : p[0] ? [Math.sign(p[0]), 0, 0] : [0, 1, 0],
        o = cvWorld(cv, [p[0] + n[0], p[1] + n[1], p[2] + n[2]]),
        e: V3 = [C.x - w[0], C.y - w[1], C.z - w[2]],
        fc = ((o[0] - w[0]) * e[0] + (o[1] - w[1]) * e[1] + (o[2] - w[2]) * e[2]) / (Math.hypot(...e) || 1);
      if (fc < -0.35) g.sx = null;
      else {
        const [x, y] = scr(cc),
          r = Math.max(13, (6.5 * F) / cc[2]);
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
  /* far to near */
  polys.sort((u, v) => v.d - u.d);
  for (const q of polys) {
    ctx.beginPath();
    q.cam.forEach((c, i) => {
      const [x, y] = scr(c);
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.closePath();
    ctx.globalAlpha = q.a;
    ctx.fillStyle = q.fill;
    ctx.fill();
    ctx.strokeStyle = q.edge;
    ctx.lineWidth = q.lw;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  /* ribs round its skin, and veins pulsing along it */
  const ribs: V3[][] = [];
  for (let z = -50; z <= 50; z += 7) {
    const [hw, hh, yc] = cvAt(z);
    ribs.push(
      Array.from({ length: 21 }, (_, i): V3 => [
        Math.cos((i / 20) * 6.283) * (hw + 0.3),
        yc + Math.sin((i / 20) * 6.283) * (hh + 0.3),
        z,
      ]),
    );
  }
  lines(cv, ribs, shade(HULL, 0.85 * dim), 1, 0.55 * al);
  const veins: V3[][] = [];
  for (let k = 0; k < 8; k++) {
    const a0 = (k / 8) * 6.283 + 0.2;
    veins.push(
      Array.from({ length: 30 }, (_, i): V3 => {
        const z = -56 + i * 3.8,
          [hw, hh, yc] = cvAt(z),
          a = a0 + Math.sin(z * 0.09 + k) * 0.25;
        return [Math.cos(a) * (hw + 0.4), yc + Math.sin(a) * (hh + 0.4), z];
      }),
    );
  }
  /* (its lights gutter as it falls, and go out) */
  const lit = cv.ph === 'down' ? 0.12 : cv.ph === 'crash' ? (calm ? 0.45 : 0.45 + 0.25 * Math.sin(t * 5)) : 1,
    pulse = (calm ? 0.7 : 0.45 + 0.4 * Math.sin(t * 2.2)) * lit;
  lines(cv, veins, shade(VEIN, dim), 1.4, pulse * al);
  /* its eye at the nose, the engines' glow, and the tubes lighting up as they launch */
  glowW(cv, [0, 3, 60], 9, VEIN, (0.6 + (calm ? 0 : 0.3 * Math.sin(t * 3))) * al * lit);
  for (const s of [-1, 0, 1]) glowW(cv, [s * 11.7, s ? -2 : 6, -71], 7, '#ffb0ff', 0.6 * al * lit);
  CV_TUBES.forEach((tb, i) => cv.tf[i] > 0 && glowW(cv, tb.mouth, 10, '#ffd0f0', (cv.tf[i] / 0.6) * al));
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
