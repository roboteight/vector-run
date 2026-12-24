/* Drawing helpers shared by every boss: project and stroke wireframes in the boss's own coordinates. */
import { F, H, NEAR, W } from '../config';
import { ctx } from '../dom';
import { bWorld, waterAt } from '../game/bossShape';
import { shade } from '../settings';
import type { V3 } from '../types';
import { clipN, cs } from './camera';
import { glow } from './canvas';
import { rec } from './record';

/** a boss going into the water (the Leviathan): while on, plates, lines and glows are cut off at the lagoon's
    surface in the world, before they are projected, so the flat view and VR both show only what's above it */
export const water = { on: false };
/** a boss with a solid body you can't see through (the Leviathan): while test is set, the flat view skips plates,
    line pieces and glows that its body hides from the camera (tested at their middle, in the boss's own frame).
    There's no depth buffer on the flat screen, so without this whatever is drawn after the hull shows through it.
    (VR has real depth, so it isn't needed there.) */
export const occ: { test: ((p: V3) => boolean) | null } = { test: null };
const hidden = (p: V3) => !rec.on && !!(layers.on ? layers.tower?.(p) : occ.test?.(p));
/** a boss with a solid body, painted in layers on the flat view, so nothing round the far side shows through it, however
    little of it the body covers: everything on the side turned away from you first, then the body, then the near side.
    far says which side a boss-local point is on; tower, whether something standing on the body hides it */
export const layers = {
  on: false,
  body: false,
  far: null as ((p: V3) => boolean) | null,
  tower: null as ((p: V3) => boolean) | null,
  /** how far off the thing standing on the body is that this point belongs to (Infinity: part of the body's own skin) */
  stands: null as ((p: V3) => number) | null,
  q: [[], [], []] as { k: number; draw: () => void }[][],
};
/** paint now, or in its layer's turn */
export function paint(p: V3 | null, draw: () => void) {
  if (!layers.on || rec.on) return draw();
  layers.q[layers.body ? 1 : p && layers.far?.(p) ? 0 : 2].push({ k: p ? (layers.stands?.(p) ?? Infinity) : -1, draw });
}
/** paint everything waiting: the far side, the body, then the near side, whatever stands on it furthest first */
export function flushLayers() {
  const q = layers.q;
  layers.q = [[], [], []];
  for (const l of q) for (const o of l.sort((a, b) => (a.k === b.k ? 0 : b.k - a.k))) o.draw();
}
/** how far a world point is above the lagoon's surface (negative under it) */
export const aboveWater = (w: V3) => w[1] - waterAt(w[2]);
/** cut a polygon (world points) at the water's surface, keeping the part above it */
function clipPoly(P: V3[]): V3[] {
  const out: V3[] = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i],
      b = P[(i + 1) % P.length],
      da = aboveWater(a),
      db = aboveWater(b);
    if (da >= 0) out.push(a);
    if (da >= 0 !== db >= 0) {
      const u = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]);
    }
  }
  return out;
}
/** project vertices to screen; null if any is behind the camera */
export function projV(vs: V3[], f: (v: V3) => V3) {
  const Q: number[] = [],
    cv: V3[] = [];
  for (const v of vs) {
    const q = f(v);
    if (q[2] < NEAR && !rec.all) return null;
    Q.push(W / 2 + (q[0] / q[2]) * F, H / 2 - (q[1] / q[2]) * F);
    cv.push(q);
  }
  /* recording for the Three.js look: keep the camera-space mesh for the stroke that follows */
  if (rec.on) rec.last = cv;
  return Q;
}
/** stroke mesh edges with a soft glow pass, a solid pass and an optional white core */
export function strokeQ(Q: number[] | null | undefined, e: number[], col: string, lw: number, bright: number, a = 1) {
  if (!Q) return;
  if (rec.on) {
    /* a projected boss mesh (armour block, core, horns, pods): solid, hot while it flashes from a hit */
    if (rec.last) rec.parts.push({ v: rec.last, e, col, lw: lw / 2, solid: true, hot: bright > 0.8 && lw > 2.5 });
    rec.last = null;
    return;
  }
  ctx.beginPath();
  for (let i = 0; i < e.length; i += 2) {
    const p = e[i] * 2,
      q = e[i + 1] * 2;
    ctx.moveTo(Q[p], Q[p + 1]);
    ctx.lineTo(Q[q], Q[q + 1]);
  }
  ctx.strokeStyle = col;
  ctx.globalAlpha = 0.3 * a;
  ctx.lineWidth = lw * 3.5;
  ctx.stroke();
  ctx.globalAlpha = a;
  ctx.lineWidth = lw;
  ctx.stroke();
  if (bright) {
    ctx.globalAlpha = bright * a;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = lw * 0.45;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
/** stroke boss-local polylines */
const mid3 = (a: V3, b: V3): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
export function bLines(pls: V3[][], rot: number, col: string, lw: number, bright: number, fade: number, split = false) {
  /* (painted in layers: the pieces on the far side apart from those on the near side) */
  if (layers.on && !rec.on && !layers.body && layers.far && !split) {
    const side = new Map<string, V3[][]>();
    for (const pl of pls)
      for (let i = 1; i < pl.length; i++) {
        const m = mid3(pl[i - 1], pl[i]),
          k = `${layers.far(m)} ${layers.stands?.(m)}`;
        if (!side.has(k)) side.set(k, []);
        side.get(k)!.push([pl[i - 1], pl[i]]);
      }
    for (const s of side.values()) bLines(s, rot, col, lw, bright, fade, true);
    return;
  }
  const Q: number[] = [],
    e: number[] = [];
  let idx = 0;
  const cv: V3[] = [];
  const put = (w: V3) => {
    const c = cs(w[0], w[1], w[2]);
    cv.push(c);
    Q.push(W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F);
    return rec.all || c[2] >= NEAR;
  };
  for (const pl of pls) {
    if (water.on || occ.test) {
      /* each piece cut at the water: only the parts above it (and only the pieces the body doesn't hide) */
      const ws = pl.map((p) => bWorld(p[0], p[1], p[2], rot));
      for (let i = 1; i < ws.length; i++) {
        if (hidden(mid3(pl[i - 1], pl[i]))) continue;
        let a = ws[i - 1],
          b = ws[i];
        const da = water.on ? aboveWater(a) : 1,
          db = water.on ? aboveWater(b) : 1;
        if (da < 0 && db < 0) continue;
        if (da < 0 || db < 0) {
          const u = da / (da - db),
            m: V3 = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
          if (da < 0) a = m;
          else b = m;
        }
        /* (a piece reaching behind you is left out, not the whole shape with it) */
        const seen = [put(a), put(b)];
        if (seen[0] && seen[1]) e.push(idx, idx + 1);
        idx += 2;
      }
      continue;
    }
    let was = false;
    for (let i = 0; i < pl.length; i++) {
      const now = put(bWorld(pl[i][0], pl[i][1], pl[i][2], rot));
      if (i && was && now) e.push(idx + i - 1, idx + i);
      was = now;
    }
    idx += pl.length;
  }
  if (!e.length) return;
  if (rec.on) {
    /* open lines: necks, rings, arcs, tentacles; thin glowing tubes in the Three.js look */
    rec.parts.push({ v: cv, e, col, lw: lw / 2, solid: false, tube: 0.12 * lw });
    return;
  }
  paint(split ? mid3(pls[0][0], pls[0][1]) : null, () => strokeQ(Q, e, col, lw, bright, fade));
}
export const arcP = (r: number, a0: number, a1: number, n: number, dy = 0, z = 0): V3[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    return [Math.cos(a) * r, Math.sin(a) * r + dy, z];
  });
export const diam = (x: number, y: number, z: number, s: number): V3[] => [
  [x, y + s, z],
  [x + s * 0.7, y, z],
  [x, y - s, z],
  [x - s * 0.7, y, z],
  [x, y + s, z],
];

/** a soft glow at a boss-local point */
export function glowAt(p: V3, r: number, col: string, a: number) {
  if (hidden(p)) return;
  const w = bWorld(p[0], p[1], p[2], 0);
  if (water.on && aboveWater(w) < 0) return;
  const c = cs(w[0], w[1], w[2]);
  if (c[2] < NEAR && !rec.all) return;
  /* in VR, a glow at the same point (its brightness folded into its size) */
  if (rec.on) {
    if (a > 0.02) rec.parts.push({ v: [], e: [], col, lw: 0, solid: false, core: { at: c, r: (r / 4) * Math.min(1, a * 1.5) } });
    return;
  }
  const x = W / 2 + (c[0] / c[2]) * F,
    y = H / 2 - (c[1] / c[2]) * F,
    rr = Math.min(70, (r * F) / c[2]);
  paint(p, () => {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = a;
    ctx.drawImage(glow(col), x - rr, y - rr, rr * 2, rr * 2);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  });
}

const LIGHT: V3 = (() => {
  const l: V3 = [0.35, 0.8, -0.5],
    n = Math.hypot(...l);
  return [l[0] / n, l[1] / n, l[2] / n];
})();
/** Solid plates in boss-local space (each a flat convex polygon), drawn in order: filled with the colour shaded
    by how the plate faces the light, then outlined. Plates turned away from you are skipped: cen is a point inside
    the solid they belong to, which tells which way is out. In VR each one is a solid face. */
export function plates(
  P: V3[][],
  cen: V3,
  col: string,
  fade: number,
  o: { lw?: number; dark?: number; lit?: number; edge?: string; a?: number } = {},
) {
  const lw = o.lw ?? 1.4,
    dark = o.dark ?? 0.1,
    lit = o.lit ?? 0.32,
    edge = o.edge ?? col,
    a = (o.a ?? 1) * fade,
    cc = cs(...bWorld(cen[0], cen[1], cen[2], 0));
  for (const pl of P) {
    if (occ.test && hidden(pl.reduce((s, c) => [s[0] + c[0] / pl.length, s[1] + c[1] / pl.length, s[2] + c[2] / pl.length] as V3, [0, 0, 0] as V3))) continue;
    let ws = pl.map((v) => bWorld(v[0], v[1], v[2], 0));
    if (water.on) {
      ws = clipPoly(ws);
      if (ws.length < 3) continue;
    }
    const raw = ws.map((w) => cs(w[0], w[1], w[2])),
      cam = !rec.all && raw.some((c) => c[2] < NEAR) ? clipN(raw) : raw;
    if (cam.length < 3) continue;
    /* the plate's normal, turned outward (away from cen) */
    const u = [raw[1][0] - raw[0][0], raw[1][1] - raw[0][1], raw[1][2] - raw[0][2]],
      v = [raw[2][0] - raw[0][0], raw[2][1] - raw[0][1], raw[2][2] - raw[0][2]],
      fc = raw.reduce((s, c) => [s[0] + c[0] / raw.length, s[1] + c[1] / raw.length, s[2] + c[2] / raw.length] as V3, [0, 0, 0] as V3);
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (n[0] * (fc[0] - cc[0]) + n[1] * (fc[1] - cc[1]) + n[2] * (fc[2] - cc[2]) < 0) n = n.map((x) => -x);
    const facing = n[0] * fc[0] + n[1] * fc[1] + n[2] * fc[2] < 0;
    /* shading from the same normal in the boss's own space */
    const lu = [pl[1][0] - pl[0][0], pl[1][1] - pl[0][1], pl[1][2] - pl[0][2]],
      lv = [pl[2][0] - pl[0][0], pl[2][1] - pl[0][1], pl[2][2] - pl[0][2]],
      lc = pl.reduce((s, c) => [s[0] + c[0] / pl.length, s[1] + c[1] / pl.length, s[2] + c[2] / pl.length] as V3, [0, 0, 0] as V3);
    let ln = [lu[1] * lv[2] - lu[2] * lv[1], lu[2] * lv[0] - lu[0] * lv[2], lu[0] * lv[1] - lu[1] * lv[0]];
    if (ln[0] * (lc[0] - cen[0]) + ln[1] * (lc[1] - cen[1]) + ln[2] * (lc[2] - cen[2]) < 0) ln = ln.map((x) => -x);
    const lm = Math.hypot(ln[0], ln[1], ln[2]) || 1,
      k = dark + lit * Math.max(0, (ln[0] * LIGHT[0] + ln[1] * LIGHT[1] + ln[2] * LIGHT[2]) / lm),
      fill = shade(col, k);
    if (rec.on) {
      const e: number[] = [];
      for (let i = 0; i < cam.length; i++) e.push(i, (i + 1) % cam.length);
      rec.parts.push({ v: cam, e, col: edge, lw: lw / 2, solid: false, faces: [cam.map((_, i) => i)], fill: shade(col, k * fade) });
      continue;
    }
    if (!facing) continue;
    paint(lc, () => {
      ctx.beginPath();
      cam.forEach((c, i) => {
        const x = W / 2 + (c[0] / c[2]) * F,
          y = H / 2 - (c[1] / c[2]) * F;
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      });
      ctx.closePath();
      ctx.globalAlpha = a;
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = edge;
      ctx.lineWidth = lw;
      ctx.stroke();
      ctx.globalAlpha = 1;
    });
  }
}
/** a prism: a flat convex profile in the y-z plane (points [y, z]) run across from x0 to x1, as plates */
export function prism(prof: [number, number][], x0: number, x1: number): V3[][] {
  const L = prof.map(([y, z]): V3 => [x0, y, z]),
    R = prof.map(([y, z]): V3 => [x1, y, z]),
    out: V3[][] = [L, R];
  for (let i = 0; i < prof.length; i++) {
    const j = (i + 1) % prof.length;
    out.push([L[i], L[j], R[j], R[i]]);
  }
  return out;
}
/** a prism along z: a convex profile in the x-y plane (points [x, y]) run from z0 to z1 */
export function prismZ(prof: [number, number][], z0: number, z1: number): V3[][] {
  const A = prof.map(([x, y]): V3 => [x, y, z0]),
    B = prof.map(([x, y]): V3 => [x, y, z1]),
    out: V3[][] = [A, B];
  for (let i = 0; i < prof.length; i++) {
    const j = (i + 1) % prof.length;
    out.push([A[i], A[j], B[j], B[i]]);
  }
  return out;
}
/** the middle of a solid's plates (a point inside it, for plates' cen) */
export const centre = (P: V3[][]): V3 => {
  const all = P.flat();
  return all.reduce((s, c) => [s[0] + c[0] / all.length, s[1] + c[1] / all.length, s[2] + c[2] / all.length] as V3, [0, 0, 0] as V3);
};
