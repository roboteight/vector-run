/* A small kit for solid neon models (ground vehicles, the armoured train, jellies and rays): shaded faces with glowing
   edges and panel detail, sorted far to near within each model. Shapes are given in the model's own frame (x right,
   y up, z forward) and at() takes them to the world. In VR the faces are recorded for the headset instead. */
import { F, H, HIT, NEAR, W } from '../config';
import { ctx } from '../dom';
import { shade } from '../settings';
import type { V3 } from '../types';
import { throughAll } from './bore';
import { clipN, cs } from './camera';
import { glow } from './canvas';
import { lighter } from './pace';
import { polyPart, rec } from './record';

const LIGHT: V3 = [0.35, 0.85, -0.4];
/** detail drawn on a four-sided face: lines from points on it (u across 0 to 1, v up 0 to 1) */
export type Det = (q: (u: number, v: number) => V3) => V3[][];
export interface Look {
  dark?: number;
  lit?: number;
  lw?: number;
  edge?: string;
  a?: number;
  det?: Det;
  /** draw its detail this wide, and clearly (spokes, lettering), instead of faintly */
  dw?: number;
  /** drawn as if this much nearer (a turret on a hull) */
  bias?: number;
  /** seen from both sides (a wing) */
  two?: boolean;
}
/** tiny: a face so small on the screen that its outline covers it, waiting to be painted in one go with its neighbours */
type Item = { d: number; draw: () => void; tiny?: { p: number[]; col: string; a: number; lw: number } };
/** faces smaller than this across and up together, in virtual units, are tiny: more of them once the device has shown it can't keep up (pace.ts) */
const tinyAt = () => (lighter() ? 7 : 4);
/** neighbours in depth that are tiny and the same colour become one: thousands of separate fills and outlines a second, too small to see, are what
    slow a phone down most */
function together(items: Item[]): Item[] {
  const out: Item[] = [],
    /* (on a device that can't keep up, every tiny one between two bigger faces goes in with its own colour, not only its neighbours) */
    loose = lighter(),
    sets = new Map<string, NonNullable<Item['tiny']>[]>();
  let run: NonNullable<Item['tiny']>[] = [];
  for (const it of items) {
    const t = it.tiny;
    if (loose) {
      if (!t) sets.clear();
      else run = sets.get(t.col) ?? [];
    }
    const now = run[0];
    if (t && now && now.col === t.col && (loose || (now.a === t.a && now.lw === t.lw))) {
      run.push(t);
      continue;
    }
    run = t ? [t] : [];
    if (!t) {
      out.push(it);
      continue;
    }
    const mine = run;
    if (loose) sets.set(t.col, run);
    out.push({
      d: it.d,
      draw: () => {
        ctx.beginPath();
        for (const { p } of mine) {
          ctx.moveTo(p[0], p[1]);
          for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
          ctx.closePath();
        }
        ctx.globalAlpha = t.a;
        ctx.fillStyle = ctx.strokeStyle = t.col;
        ctx.fill();
        ctx.lineWidth = t.lw;
        ctx.stroke();
      },
    });
  }
  return out;
}
/** across x0 to x1 and along z0 to z1 */
export type Rect = [number, number, number, number];

/** turn a point about the vertical: z forward swings toward x */
export const rotY = (p: V3, a: number): V3 => {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
};
/** louvres: n slats across a panel; rivets and seams come from the same idea */
export const louvres =
  (u0: number, u1: number, v0: number, v1: number, n: number): Det =>
  (q) => [
    [q(u0, v0), q(u1, v0), q(u1, v1), q(u0, v1), q(u0, v0)],
    ...Array.from({ length: n }, (_, i) => {
      const v = v0 + ((v1 - v0) * (i + 1)) / (n + 1);
      return [q(u0, v), q(u1, v)];
    }),
  ];
/** upright seams across a face */
export const seams =
  (...us: number[]): Det =>
  (q) =>
    us.map((u) => [q(u, 0), q(u, 1)]);
/** a pipe along a face, with clamps */
export const piping =
  (v: number, u0 = 0.05, u1 = 0.95): Det =>
  (q) => [
    [q(u0, v), q(u1, v)],
    [q(u0, v + 0.06), q(u1, v + 0.06)],
    ...[0.2, 0.5, 0.8].map((k) => [q(u0 + (u1 - u0) * k, v - 0.05), q(u0 + (u1 - u0) * k, v + 0.11)]),
  ];
export const dets =
  (...d: Det[]): Det =>
  (q) =>
    d.flatMap((f) => f(q));

/** (flat view) a boss's core, waiting to be sorted in with the faces of its model, so the hull in front of it covers it: see boss.ts */
export const heart: { item: Item | null } = { item: null };

export class Solid {
  private items: Item[];
  /** how much bigger or smaller than life it's drawn: its glows are scaled to match */
  size = 1;
  /** how much sooner than its lines its faces fill in, as it comes out of the haze: 1 is together */
  body = 1;
  /** its engines are off: no glows */
  cold = false;
  constructor(
    private at: (p: V3) => V3,
    private hot = false,
    private al = 1,
    items?: Item[],
    /** (headset) the dimmest its lines get, far off */
    private low = 0.16,
  ) {
    this.items = items ?? [];
  }
  /** a part with a frame of its own (a turret), and whether it's flashing from a hit */
  sub(f: (p: V3) => V3, hot = this.hot) {
    const s = new Solid((p) => this.at(f(p)), hot, this.al, this.items, this.low);
    s.size = this.size;
    s.body = this.body;
    s.cold = this.cold;
    return s;
  }
  private cam(p: V3) {
    return cs(...this.at(p));
  }
  /** can you see a side facing this way (n), at p? */
  sees(p: V3, n: V3) {
    const a = this.cam(p),
      b = this.cam([p[0] + n[0], p[1] + n[1], p[2] + n[2]]);
    return (b[0] - a[0]) * a[0] + (b[1] - a[1]) * a[1] + (b[2] - a[2]) * a[2] < 0;
  }
  /** one face; cen is any point behind it (inside the model) */
  face(pts: V3[], cen: V3, col: string, o: Look = {}) {
    const raw = pts.map((p) => this.cam(p)),
      cam = !rec.all && raw.some((c) => c[2] < NEAR) ? clipN(raw) : raw;
    if (cam.length < 3) return;
    const nrm = (P: V3[], c: V3): [V3, V3] => {
      const u = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]],
        v = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]],
        m = P.reduce((s, p) => [s[0] + p[0] / P.length, s[1] + p[1] / P.length, s[2] + p[2] / P.length] as V3, [0, 0, 0] as V3);
      let n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      if (n[0] * (m[0] - c[0]) + n[1] * (m[1] - c[1]) + n[2] * (m[2] - c[2]) < 0) n = [-n[0], -n[1], -n[2]];
      return [n, m];
    };
    const [cn, cm] = nrm(raw, this.cam(cen));
    if (!o.two && cn[0] * cm[0] + cn[1] * cm[1] + cn[2] * cm[2] >= 0) return;
    const [n] = nrm(pts, cen),
      k = (o.dark ?? 0.1) + (o.lit ?? 0.34) * Math.max(0, (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]) / (Math.hypot(...n) || 1)),
      fill = shade(col, k),
      edge = this.hot ? HIT : (o.edge ?? col),
      lw = o.lw ?? 1,
      a = (o.a ?? 1) * this.al,
      far = cm[2] > 170 * Math.max(1, this.size * 0.6) && !rec.full,
      P = (u: number, v: number): V3 => {
        const l = (i: number, e: number, t: number) => pts[i].map((x, j) => x + (pts[e][j] - x) * t) as V3,
          b = l(0, 1, u),
          t = l(3, 2, u);
        return b.map((x, j) => x + (t[j] - x) * v) as V3;
      },
      det = o.det && !far ? o.det(P).map((l) => l.map((p) => this.cam(p))) : [];
    if (rec.on) {
      const e: number[] = [];
      for (let i = 0; i < cam.length; i++) e.push(i, (i + 1) % cam.length);
      /* (hundreds of short edges close together: no glow, and dimmer with distance, or a column of trucks burns out to white) */
      const k = Math.max(rec.all ? 0.3 : this.low, Math.min(0.75, (24 * Math.max(1, this.size * 0.25)) / Math.max(1, rec.all ? Math.hypot(...cm) : cm[2])));
      rec.parts.push({ v: cam, e, col: edge, lw: lw / 2, k, quiet: 1, solid: false, ...(a > 0.7 ? { faces: [cam.map((_, i) => i)], fill } : {}) });
      for (const l of det) if (rec.all || l.every((c) => c[2] > NEAR)) rec.parts.push(polyPart(l, edge, o.dw ? o.dw / 2 : 0.25, { k: o.dw ? k : k * 0.5, quiet: 1 }));
      return;
    }
    const body = this.body;
    {
      const p: number[] = [];
      let x0 = 1e9,
        x1 = -1e9,
        y0 = 1e9,
        y1 = -1e9;
      for (const c of cam) {
        const x = W / 2 + (c[0] / c[2]) * F,
          y = H / 2 - (c[1] / c[2]) * F;
        p.push(x, y);
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
      if (x1 - x0 + y1 - y0 < tinyAt()) {
        /* (its outline, on both sides of its edge, covered nearly all of it: so it's all in the outline's colour) */
        this.items.push({ d: cm[2] - (o.bias ?? 0), draw: () => {}, tiny: { p, col: edge, a: Math.min(1, a * 1.5 * (0.55 + 0.45 * Math.min(1, body))) * 0.9, lw: lw * 0.8 } });
        return;
      }
    }
    this.items.push({
      d: cm[2] - (o.bias ?? 0),
      draw: () => {
        ctx.beginPath();
        cam.forEach((c, i) => {
          const x = W / 2 + (c[0] / c[2]) * F,
            y = H / 2 - (c[1] / c[2]) * F;
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        });
        ctx.closePath();
        ctx.globalAlpha = Math.min(1, a * body);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.globalAlpha = Math.min(1, a * 1.5);
        ctx.strokeStyle = edge;
        ctx.lineWidth = lw;
        ctx.stroke();
        if (det.length) trace(det, edge, o.dw ?? 0.8, (o.dw ? 0.95 : 0.5) * a);
      },
    });
  }
  /** loose lines (aerials, barrels, struts) */
  lines(pls: V3[][], col: string, lw = 1, a = 0.9, bias = 0) {
    for (const pl of pls) {
      const cam = pl.map((p) => this.cam(p));
      if (!rec.all && cam.some((c) => c[2] < NEAR)) continue;
      if (rec.on) {
        rec.parts.push(polyPart(cam, this.hot ? HIT : col, lw / 2, { k: Math.max(rec.all ? 0.3 : this.low, Math.min(0.75, 24 / Math.max(1, rec.all ? Math.hypot(...cam[0]) : cam[0][2]))), quiet: 1 }));
        continue;
      }
      this.items.push({ d: cam.reduce((s, c) => s + c[2], 0) / cam.length - bias, draw: () => trace([cam], this.hot ? HIT : col, lw, a * this.al) });
    }
  }
  /** a glow at a point, r across in world units */
  glow(p: V3, r: number, col: string, a: number, bias = 0) {
    if (this.cold) return;
    r *= this.size;
    const c = this.cam(p);
    if ((c[2] < NEAR && !rec.all) || a < 0.02) return;
    if (rec.on) {
      rec.parts.push({ v: [], e: [], col, lw: 0, solid: false, core: { at: c, r: (r / 4) * Math.min(1, a * 1.5) } });
      return;
    }
    this.items.push({
      d: c[2] - bias,
      draw: () => {
        const q = Math.min(220, (r * F) / c[2]);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(1, a) * this.al;
        ctx.drawImage(glow(col), W / 2 + (c[0] / c[2]) * F - q, H / 2 - (c[1] / c[2]) * F - q, q * 2, q * 2);
        ctx.globalCompositeOperation = 'source-over';
      },
    });
  }
  /** a block from a rectangle at y0 to another (often smaller) at y1, with detail on any side: back faces you as
      the model drives away */
  block(b: Rect, y0: number, t: Rect, y1: number, col: string, o: Look = {}, d: Partial<Record<'back' | 'front' | 'left' | 'right' | 'top', Det>> = {}) {
    const [x0, x1, z0, z1] = b,
      [a0, a1, c0, c1] = t,
      cen: V3 = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
      f = (pts: V3[], det?: Det) => this.face(pts, cen, col, { ...o, det });
    f([[x0, y0, z0], [x1, y0, z0], [a1, y1, c0], [a0, y1, c0]], d.back);
    f([[x1, y0, z1], [x0, y0, z1], [a0, y1, c1], [a1, y1, c1]], d.front);
    f([[x0, y0, z1], [x0, y0, z0], [a0, y1, c0], [a0, y1, c1]], d.left);
    f([[x1, y0, z0], [x1, y0, z1], [a1, y1, c1], [a1, y1, c0]], d.right);
    f([[a0, y1, c0], [a1, y1, c0], [a1, y1, c1], [a0, y1, c1]], d.top);
    /* (and its underside: you fly under some of these) */
    f([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]);
  }
  /** a plain box */
  box(b: Rect, y0: number, y1: number, col: string, o: Look = {}, d: Parameters<Solid['block']>[6] = {}) {
    this.block(b, y0, b, y1, col, o, d);
  }
  /** a tube from p to q, with its ends closed */
  tube(p: V3, q: V3, r0: number, r1: number, n: number, col: string, o: Look = {}) {
    let ends = true;
    if (!rec.on) {
      /* (a tube a few units thick on the screen looks the same with fewer sides, and one thinner than that without its ends) */
      const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2] as V3,
        c = this.cam(m),
        w = this.cam([m[0], m[1] + Math.max(r0, r1), m[2]]),
        thick = c[2] > NEAR ? (Math.hypot(w[0] - c[0], w[1] - c[1], w[2] - c[2]) * F) / c[2] : 99,
        easy = lighter() ? 1.8 : 1;
      if (thick < 1.3 * easy) {
        n = Math.min(n, 3);
        ends = false;
      } else if (thick < 2.6 * easy) n = Math.min(n, 4);
      else if (thick < 4.5 * easy) n = Math.min(n, 5);
    }
    const dm = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1,
      dir: V3 = [(q[0] - p[0]) / dm, (q[1] - p[1]) / dm, (q[2] - p[2]) / dm],
      up: V3 = Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0],
      a0: V3 = [dir[1] * up[2] - dir[2] * up[1], dir[2] * up[0] - dir[0] * up[2], dir[0] * up[1] - dir[1] * up[0]],
      am = Math.hypot(...a0),
      a = a0.map((x) => x / am) as V3,
      b: V3 = [dir[1] * a[2] - dir[2] * a[1], dir[2] * a[0] - dir[0] * a[2], dir[0] * a[1] - dir[1] * a[0]],
      ring = (c: V3, r: number) =>
        Array.from({ length: n }, (_, i): V3 => {
          const t = ((i + 0.5) / n) * 6.283,
            u = Math.cos(t) * r,
            v = Math.sin(t) * r;
          return [c[0] + a[0] * u + b[0] * v, c[1] + a[1] * u + b[1] * v, c[2] + a[2] * u + b[2] * v];
        }),
      A = ring(p, r0),
      B = ring(q, r1),
      mid: V3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.face([A[i], A[j], B[j], B[i]], mid, col, o);
    }
    if (!ends) return;
    this.face(A, mid, col, o);
    this.face(B, mid, col, o);
  }
  /** its core goes in here, if it has one */
  heart() {
    if (heart.item) this.items.push(heart.item);
    heart.item = null;
  }
  /** paint it, far to near (nothing to do in VR, where each face is already recorded) */
  paint() {
    this.items.sort((u, v) => v.d - u.d);
    ctx.lineJoin = 'bevel';
    throughAll(together(this.items));
    ctx.lineJoin = 'round';
    ctx.globalAlpha = 1;
    this.items.length = 0;
  }
}
function trace(pls: V3[][], col: string, lw: number, a: number) {
  ctx.strokeStyle = col;
  ctx.lineWidth = lw;
  ctx.globalAlpha = Math.min(1, a);
  ctx.beginPath();
  for (const l of pls)
    l.forEach((c, i) => {
      if (c[2] < NEAR) return;
      const x = W / 2 + (c[0] / c[2]) * F,
        y = H / 2 - (c[1] / c[2]) * F;
      if (i && l[i - 1][2] >= NEAR) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
  ctx.stroke();
}
