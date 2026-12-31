/* The tall towers in the Vesper's fight (game/towers.ts), drawn the same for the flat view and the headset. */
import { tint, topAt, towerBetween } from '../game/towerSight';
import { F, H, W } from '../config';
import { S, shade } from '../settings';
import { G } from '../state';
import type { Rubble, Skyscraper, TowerBlock, TowerTop, V3 } from '../types';
import { flatPen, type Pen } from './ark';
import { C, cs } from './camera';

/** neon accents, as the city zone's */
const NEON = ['#ff4fd8', '#a17bff', '#ffe14d', '#4dffb0', '#5fb8ff'];
const depth = (t: Skyscraper) => cs(t.x, G.af!.ground + 30, t.z)[2];
const h01 = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** where each is on the screen, for aiming at. (Nearest under the reticle wins, so one in front takes the shot) */
export function placeTowers() {
  const f = G.af;
  for (const t of f?.towers ?? []) {
    t.sx = null;
    t.rc = null;
    const top = t.h,
      p = [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [0, top].map((y) => cs(t.x + a * t.w, f!.ground + y, t.z + b * t.d))));
    if (p.every((c) => c[2] < 3)) continue;
    for (const c of p) c[2] = Math.max(3, c[2]);
    const x = p.map((c) => W / 2 + (c[0] / c[2]) * F),
      y = p.map((c) => H / 2 - (c[1] / c[2]) * F);
    t.rc = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
    if (t.rc[2] < 0 || t.rc[0] > W) continue;
    t.cz = Math.min(...p.map((c) => c[2]));
    t.sx = (t.rc[0] + t.rc[2]) / 2;
    t.sy = (t.rc[1] + t.rc[3]) / 2;
    t.sr = (t.rc[2] - t.rc[0]) / 2;
  }
}
/** is something out of sight behind one */
export const behindTower = (x: number, y: number, z: number) => !!G.af?.towers && !!towerBetween([C.x, C.y, C.z], [x, y, z]);

/** a stretch of tower from height lo to hi, wherever `at` puts it: its walls with their windows, and the marks where it's been hit. Lights near a mark
    are out. torn: that end (0 the foot, 1 the top) is broken off, all jagged, with its steel sticking out */
function stretch(p: Pen, t: Skyscraper, at: (x: number, h: number, z: number) => V3, lo: number, hi: number, k0: number, torn: 0 | 1 | null) {
  const near = Math.max(0.3, 1 - k0 / 620),
    n5 = Math.floor(t.seed * 5),
    col = t.hit > 0 ? '#ff7a1a' : tint(t.seed),
    /* (as in the city zone, render/city.ts: tall mullions, close floors, or crossed braces up its sides) */
    st = Math.floor(t.seed * 3.99) % 3,
    warm = n5 % 3 ? '#ffd9a0' : '#bfefff',
    fill = shade(col, 0.075),
    mid = at(0, (lo + hi) / 2, 0),
    /* (you see a face when it's turned toward you: its middle is nearer than the block's own middle, along its outward direction) */
    seen = (q: V3[]) => {
      const c = [0, 1, 2].map((i) => (q[0][i] + q[2][i]) / 2);
      return c.reduce((s, v, i) => s + v * (v - mid[i]), 0) < 0;
    },
    box = (w: number, d: number, a: number, b: number) => {
      const m = at(0, (a + b) / 2, 0);
      mid[0] = m[0];
      mid[1] = m[1];
      mid[2] = m[2];
      const C4: [number, number][] = [[-w, -d], [w, -d], [w, d], [-w, d]];
      for (const h of [a, b]) {
        const q = C4.map(([x, z]) => at(x, h, z));
        if (!seen(q)) continue;
        p.poly(q, fill, 1);
        q.forEach((v, i) => p.line(v, q[(i + 1) % 4], col, near));
        /* its roof: seams, vents and lit skylights */
        if (h !== b || torn === 1 || k0 > 260) continue;
        const on = (u: number, v: number) => at(-w + 2 * w * u, h + 0.1, -d + 2 * d * v);
        for (const u of [0.25, 0.5, 0.75]) (p.line(on(u, 0.05), on(u, 0.95), col, near * 0.3), p.line(on(0.05, u), on(0.95, u), col, near * 0.3));
        for (let i = 0; i < 16; i++) {
          const v = h01(i, t.seed * 61);
          if (v > 0.4) continue;
          const [x, z] = [(i % 4) / 4, Math.floor(i / 4) / 4],
            c = [on(x + 0.06, z + 0.06), on(x + 0.19, z + 0.06), on(x + 0.19, z + 0.19), on(x + 0.06, z + 0.19)];
          c.forEach((e, j) => p.line(e, c[(j + 1) % 4], v < 0.16 ? '#ffd9a0' : col, near * 0.8));
        }
      }
      C4.forEach((u, n) => {
        const v = C4[(n + 1) % 4],
          on = (k: number, h: number) => at(u[0] + (v[0] - u[0]) * k, h, u[1] + (v[1] - u[1]) * k),
          q = [on(0, a), on(1, a), on(1, b), on(0, b)];
        if (!seen(q)) return;
        p.poly(q, fill, 1);
        q.forEach((c, i) => p.line(c, q[(i + 1) % 4], col, near));
        const marks = t.scars.filter((s) => Math.abs(n % 2 ? s.p[0] - u[0] : s.p[2] - u[1]) < 0.6),
          along = (s: (typeof marks)[0]) => (n % 2 ? (s.p[2] - u[1]) / (v[1] - u[1]) : (s.p[0] - u[0]) / (v[0] - u[0]));
        /* floors, and windows lit where someone's home, fewer lines the further off it is */
        const step = (st === 1 ? 4 : 5) * (k0 > 300 ? 3 : k0 > 170 ? 2 : 1),
          cols = k0 > 170 ? 3 : 5;
        for (let h = step; h < b - 2; h += step) {
          if (h < a + 1) continue;
          p.line(on(0, h), on(1, h), col, near * (st === 1 ? 0.5 : 0.28));
          for (let c = 0; c < cols; c++) {
            const k = (c + 0.25) / cols,
              e = h + step * 0.5;
            if (h01(h + n * 13, c + t.seed * 97) > 0.46 || e > b - 1 || marks.some((s) => Math.hypot((along(s) - k - 0.1) * w * 2, s.p[1] - e) < s.r + 3)) continue;
            p.line(on(k, e), on(k + 0.5 / cols, e), warm, near);
          }
        }
        if (st === 0 && k0 < 260) for (const u of [0.25, 0.5, 0.75]) p.line(on(u, a), on(u, b), col, near * 0.25);
        if (st === 2 && k0 < 340)
          for (let h = Math.ceil(a / 18) * 18; h + 18 <= b; h += 18) {
            p.line(on(0, h), on(1, h + 18), col, near * 0.45);
            p.line(on(1, h), on(0, h + 18), col, near * 0.45);
          }
        /* a neon billboard, on two of its sides */
        const y0 = t.full * (0.34 + 0.2 * h01(t.seed * 9, 3)),
          hh = 13;
        if (n5 % 5 < 3 && n % 2 === n5 % 2 && y0 > a && y0 + hh < b) {
          const c2 = S.pal === 'bone' ? '#ffffff' : NEON[(n5 + n) % NEON.length],
            r = [on(0.15, y0), on(0.85, y0), on(0.85, y0 + hh), on(0.15, y0 + hh)];
          p.poly(r, '#05060a', 1);
          r.forEach((v, i) => p.line(v, r[(i + 1) % 4], c2, near));
          for (let i = 0; i < 3; i++) p.line(on(0.22, y0 + hh * (0.25 + i * 0.25)), on(0.4 + h01(n5, i + 80) * 0.4, y0 + hh * (0.25 + i * 0.25)), c2, near * 0.8);
        }
        /* a hole punched in it, with cracks running out from it, further the more it has taken there */
        for (const s of marks) {
          if (s.p[1] < a || s.p[1] > b) continue;
          const k = along(s),
            put = (r: number, g: number) => on(Math.max(0, Math.min(1, k + (Math.cos(g) * r) / (w * 2))), Math.max(a, Math.min(b, s.p[1] + Math.sin(g) * r)));
          p.poly(Array.from({ length: 7 }, (_, i) => put(s.r * (0.45 + 0.25 * h01(i, s.p[1])), (i / 7) * 6.283)), '#1d0d06', 1);
          for (let i = 0; i < 6; i++) {
            const g = i * 1.047 + h01(i, s.p[1]) * 0.7,
              r1 = put(s.r * 0.6, g),
              r2 = put(s.r * 1.3, g + 0.25),
              r3 = put(s.r * (1.6 + h01(s.p[1], i)), g - 0.1);
            p.line(r1, r2, '#ff9a3d', near);
            p.line(r2, r3, '#ff9a3d', near * 0.6);
          }
        }
      });
    };
  box(t.w, t.d, lo, hi);
  if (torn == null) return;
  /* the break */
  const h = torn ? hi : lo,
    s = torn ? 1 : -1;
  for (let i = 0; i < 12; i++) {
    const g = (i / 12) * 4,
      n = Math.floor(g),
      u = g - n,
      x = n === 0 ? -1 + 2 * u : n === 1 ? 1 : n === 2 ? 1 - 2 * u : -1,
      z = n === 0 ? -1 : n === 1 ? -1 + 2 * u : n === 2 ? 1 : 1 - 2 * u,
      tall = 1.5 + h01(i, t.seed * 50) * 5,
      a = at(x * t.w, h, z * t.d),
      b = at(x * t.w * 0.9, h + s * tall, z * t.d * 0.9),
      c = at(x * t.w * 0.72, h, z * t.d * 0.72);
    p.poly([a, b, c], '#151826', 1);
    p.line(a, b, i % 3 ? col : '#ff9a3d', near);
    p.line(b, c, col, near * 0.7);
  }
}
/** a tower standing, or its stump */
export function drawTower(p: Pen, t: Skyscraper) {
  const f = G.af!,
    y = f.ground,
    at = (x: number, h: number, z: number) => cs(t.x + x, y + h, t.z + z);
  stretch(p, t, at, 0, t.h, Math.hypot(t.x - C.x, t.z - C.z), t.cut ? 1 : null);
  if (t.cut) return;
  p.line(at(0, t.h, 0), at(0, t.h + 13, 0), '#8fa6d8', 0.7);
  p.glow(at(0, t.h + 13, 0), 5, '#ff5a4a', S.calm || (f.t + t.seed * 2) % 1.6 < 0.8 ? 0.8 : 0.15);
}
/** the top of one on its way down */
const drawTop = (p: Pen, o: TowerTop) => stretch(p, o.t, (x, h, z) => cs(...topAt(o, x, h, z)), o.y0 + o.eat, o.y0 + o.len, Math.hypot(o.t.x - C.x, o.t.z - C.z), 0);
/** a piece of a tower on its way down: a lump of a few floors, its corners broken off, some of its lights still on */
function drawBlock(p: Pen, o: TowerBlock) {
  const [ca, sa, cb, sb] = [Math.cos(o.a[0]), Math.sin(o.a[0]), Math.cos(o.a[1]), Math.sin(o.a[1])],
    k0 = Math.hypot(o.p[0] - C.x, o.p[2] - C.z),
    near = Math.max(0.35, 1 - k0 / 620),
    col = o.col,
    fill = shade(col, 0.09),
    put = (x: number, y: number, z: number) => {
      const y1 = y * ca - z * sa,
        z1 = y * sa + z * ca;
      return cs(o.p[0] + x * cb - y1 * sb, o.p[1] + x * sb + y1 * cb, o.p[2] + z1);
    },
    v = Array.from({ length: 8 }, (_, i) => {
      const q = (n: number) => 0.7 + 0.45 * h01(i * 3 + n, o.seed * 41);
      return put((i & 1 ? 1 : -1) * o.s[0] * q(0), (i & 2 ? 1 : -1) * o.s[1] * q(1), (i & 4 ? 1 : -1) * o.s[2] * q(2));
    }),
    mid = cs(...o.p),
    mix = (a: V3, b: V3, u: number): V3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  for (const [n, f] of [[0, 1, 3, 2], [5, 4, 6, 7], [4, 0, 2, 6], [1, 5, 7, 3], [2, 3, 7, 6], [4, 5, 1, 0]].entries()) {
    const q = f.map((i) => v[i]),
      c = [0, 1, 2].map((i) => (q[0][i] + q[1][i] + q[2][i] + q[3][i]) / 4);
    if (c.reduce((s, w, i) => s + w * (w - mid[i]), 0) >= 0) continue;
    p.poly(q, fill, 1);
    /* (top and bottom are where it broke) */
    q.forEach((a, i) => p.line(a, q[(i + 1) % 4], n > 3 && i % 2 ? '#ff9a3d' : col, near));
    if (k0 > 330) continue;
    for (const u of n > 3 ? [0.5] : [0.33, 0.67]) {
      const a = mix(q[0], q[3], u),
        b = mix(q[1], q[2], u);
      p.line(a, b, col, near * 0.45);
      if (n < 4 && h01(n + u * 10, o.seed * 19) < 0.5) p.line(mix(a, b, 0.3), mix(a, b, 0.55), '#ffd9a0', near);
    }
  }
}
function drawHeap(p: Pen, o: Rubble) {
  const y = G.af!.ground,
    r = Array.from({ length: 9 }, (_, i): [number, number, number] => {
      const a = (i / 9) * 6.283,
        q = o.r * (0.75 + 0.4 * h01(i, o.x));
      return [o.x + Math.cos(a) * q, o.z + Math.sin(a) * q, o.h * (0.3 + 0.5 * h01(o.z, i))];
    }),
    k = Math.max(0.3, 1 - Math.hypot(o.x - C.x, o.z - C.z) / 500),
    top = cs(o.x, y + o.h, o.z);
  r.map((a, i) => [a, r[(i + 1) % 9]] as const)
    .sort(([a], [b]) => Math.hypot(b[0] - C.x, b[1] - C.z) - Math.hypot(a[0] - C.x, a[1] - C.z))
    .forEach(([a, b]) => {
      const lo = [cs(a[0], y, a[1]), cs(b[0], y, b[1])],
        half = (q: readonly [number, number, number]) => cs((q[0] + o.x) / 2, y + q[2] + o.h * 0.25, (q[1] + o.z) / 2),
        hi = [half(a), half(b)];
      p.poly([lo[0], lo[1], hi[1], hi[0]], '#10121b', 1);
      p.poly([hi[0], hi[1], top], '#151826', 1);
      p.line(lo[0], hi[0], '#8d8f9c', k * 0.8);
      p.line(hi[0], hi[1], '#8d8f9c', k * 0.8);
      p.line(hi[0], top, '#8d8f9c', k * 0.6);
    });
}
/** chunks in the air, and the dust: over everything */
export function towerDust(p: Pen) {
  const f = G.af!;
  for (const c of f.chunks ?? []) {
    const q = [0, 2.1, 4.2].map((g, i) => cs(c.p[0] + Math.cos(c.a + g) * c.r, c.p[1] + Math.sin(c.a * 1.3 + i * 2) * c.r, c.p[2] + Math.sin(c.a + g) * c.r));
    p.poly(q, '#1a1d2b', 1);
    q.forEach((v, i) => p.line(v, q[(i + 1) % 3], '#b9bccb', 0.8));
  }
  for (const q of f.dust ?? []) p.glow(cs(q.p[0], q.p[1] + q.t * 5, q.p[2]), q.r * (2 + q.t * 2), '#8a8172', 0.45 * (1 - q.t / 3));
}
/** all of it, furthest first, with how far off each is */
function all() {
  const f = G.af;
  if (!f?.towers) return [];
  const y = f.ground;
  return [
    ...f.towers.map((t) => ({ d: depth(t), draw: (p: Pen) => drawTower(p, t) })),
    ...(f.tops ?? []).map((o) => ({ d: cs(...topAt(o, 0, o.y0 + (o.eat + o.len) / 2, 0))[2] - 1, draw: (p: Pen) => drawTop(p, o) })),
    ...(f.blocks ?? []).map((o) => ({ d: cs(...o.p)[2] - 2, draw: (p: Pen) => drawBlock(p, o) })),
    ...(f.heaps ?? []).map((o) => ({ d: cs(o.x, y, o.z)[2], draw: (p: Pen) => drawHeap(p, o) })),
  ]
    .filter((q) => q.d > -30)
    .sort((a, b) => b.d - a.d);
}
/** the headset's: it sorts them out by itself */
export function towersVR(p: Pen) {
  for (const q of all()) q.draw(p);
  towerDust(p);
}
/** the flat view: those between two depths */
export function towersFlat(from: number, to: number) {
  for (const q of all()) if (q.d <= from && q.d > to) q.draw(flatPen());
}
/** (for painting them in among everything else) those nearer than this */
export const towersNear = (to: number) => all().filter((q) => q.d <= to);
