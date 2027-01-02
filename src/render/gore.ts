/** alien blood (game/gore.ts): thick venom-green drops with a trail behind them, mist, pools on the sand, and what lands on your glass */
import { H, W } from '../config';
import { ctx as flat } from '../dom';
import { blade, type Drop, GLASS, gore, pivot, type Pool, POOL, type Splat, wiperAt } from '../game/gore';
import type { V3 } from '../types';
import { S } from '../settings';
import { G } from '../state';
import { C } from './camera';
import { Solid } from './solid';

const WET = '#b4ff2a',
  DEEP = '#4fae1c',
  DARK = '#2f6b12';
/** a pool on the ground */
function pool(m: Solid, o: Pool) {
  const k = Math.min(1, (POOL - o.t) / 4),
    N = 20,
    rim = (q: number): V3[] => Array.from({ length: N }, (_, i) => {
      const a = (i / N) * 6.2832,
        r = o.r * q * (0.78 + 0.3 * Math.sin(a * 3 + o.a) + 0.14 * Math.sin(a * 4 + o.a * 2));
      return [o.p[0] + Math.cos(a) * r, o.p[1] + (o.sl ? o.sl[0] * Math.cos(a) * r + o.sl[1] * Math.sin(a) * r : 0), o.p[2] + Math.sin(a) * r];
    });
  m.face(rim(1), [o.p[0], o.p[1] - 9, o.p[2]], DEEP, { dark: 0.2 * k, lit: 0.34 * k, two: true, bias: 2 });
  m.lines([rim(0.55).slice(1, 5)], WET, 1.6, 0.8 * k, 3);
}
/** thrown against a wall: a ragged star flat on it, specks flung out round it, and on anything steep, runs creeping down */
function splat(m: Solid, o: Splat) {
  const k = Math.min(1, (POOL - o.t) / 4),
    on = Math.min(1, 0.35 + o.t * 9),
    at = (x: number, y: number): V3 => [o.p[0] + o.u[0] * x + o.w[0] * y, o.p[1] + o.u[1] * x + o.w[1] * y, o.p[2] + o.w[2] * y],
    N = 18,
    rim = (q: number): V3[] => Array.from({ length: N }, (_, i) => {
      const a = (i / N) * 6.2832,
        r = o.r * q * on * (i % 2 ? 0.52 + 0.1 * Math.sin(i + o.a) : 0.85 + 0.45 * Math.sin(i * 2.3 + o.a * 3) ** 2);
      return at(Math.cos(a) * r, Math.sin(a) * r);
    }),
    c = at(0, 0);
  m.face(rim(1), [c[0], c[1] + 60, c[2]], DEEP, { dark: 0.24 * k, lit: 0.36 * k, two: true, bias: 2 });
  m.lines([rim(0.5).slice(2, 6)], WET, 1.4, 0.8 * k, 3);
  const dn = o.u[1] > 0 ? -1 : 1,
    dots: V3[][] = [];
  for (let i = 0; i < 5; i++) {
    const a = o.a + i * 1.35,
      d = o.r * (1.4 + (i % 3) * 0.35) * on;
    dots.push([at(Math.cos(a) * d, Math.sin(a) * d), at(Math.cos(a) * (d + 0.5), Math.sin(a) * (d + 0.5))]);
  }
  m.lines(dots, DEEP, 2.2, 0.85 * k, 2);
  if (o.steep > 0.5) {
    const run = Math.min(1, o.t / 5) * o.r * 1.5 * o.steep;
    m.lines([-0.45, 0.05, 0.4].map((y, i): V3[] => [at(0, y * o.r), at(dn * (o.r * 0.6 + run * (0.6 + 0.4 * Math.sin(o.a + i * 2) ** 2)), y * o.r)]), DEEP, 2, 0.8 * k, 2);
  }
}
/** a torn lump, turning over */
function lump(m: Solid, q: Drop) {
  const c = Math.cos(q.a ?? 0),
    s = Math.sin(q.a ?? 0),
    P = ([x, y, z]: V3): V3 => {
      const [u, v] = [x * c - y * s, x * s + y * c];
      return [q.p[0] + u * q.r, q.p[1] + v * q.r, q.p[2] + (z * c + u * 0.3) * q.r];
    },
    v = ([[1, 0.1, 0.2], [-0.5, 0.3, 0.9], [-0.7, -0.2, -0.7], [0.4, -0.5, -0.8], [0.1, 0.9, 0], [0, -0.8, 0.3]] as V3[]).map(P);
  for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0]]) for (const t of [4, 5]) m.face([v[a], v[b], v[t]], q.p, q.gib!, { dark: 0.16, lit: 0.4 });
  m.glow(q.p, q.r * 1.2, DEEP, 0.25);
}
/** adrift in space: a round, wobbling bead of it, wet on one side */
function glob(m: Solid, q: Drop) {
  /* (right up close it would fill the view, and look like a boulder: gone before then) */
  const dz = q.p[2] - C.z;
  if (!G.af && dz < 16) return;
  const [, mid, wet] = q.oil ? [OIL[0], '#1b2238', OIL[2]] : BLOOD,
    k = Math.min(1, q.t * 5, (q.life - q.t) / 1.4),
    w = S.calm ? 0 : Math.sin(q.t * 3.1 + (q.a ?? 0)) * 0.16,
    [x, y] = [q.r * k * (1 + w), q.r * k * (1 - w)],
    N = 7,
    ring = (v: number, r: number): V3[] => Array.from({ length: N }, (_, i) => [q.p[0] + Math.cos((i / N) * 6.2832) * x * r, q.p[1] + v * y, q.p[2] + Math.sin((i / N) * 6.2832) * x * r]),
    [a, b, d, c] = [ring(-0.88, 0.45), ring(-0.38, 0.92), ring(0.38, 0.92), ring(0.88, 0.45)];
  for (const [u, v] of [[a, b], [b, d], [d, c]]) for (let i = 0; i < N; i++) m.face([u[i], u[(i + 1) % N], v[(i + 1) % N], v[i]], q.p, mid, { dark: 0.24, lit: 0.6, lw: 0.6 });
  m.face(c, q.p, wet, { dark: 0.3, lit: 0.6, lw: 0.6 });
  m.face(a, q.p, mid, { dark: 0.2, lit: 0.4, lw: 0.6 });
}
function drop(m: Solid, q: Drop) {
  if (q.gib) return lump(m, q);
  if (q.glob) return glob(m, q);
  const k = Math.min(1, (q.life - q.t) * 3);
  if (q.mist) return m.glow(q.p, q.r * (0.6 + q.t), DEEP, 0.16 * (1 - q.t / q.life));
  const n = Math.min(0.09, 5 / Math.max(1, Math.hypot(...q.v))),
    tail: V3 = [q.p[0] - q.v[0] * n, q.p[1] - q.v[1] * n - 0.2, q.p[2] - q.v[2] * n];
  m.lines([[tail, q.p]], q.r > 1.7 ? DEEP : WET, 1 + q.r * 1.3, 0.9 * k);
  if (q.r > 1.6) m.glow(q.p, q.r * 1.1, WET, 0.45 * k);
}
/** all of it at once, over whatever's drawn already (in an open fight, or the headset, which sorts by depth itself) */
export function drawGore() {
  const { drops, pools } = gore;
  if (!drops.length && !pools.length && !gore.splats.length) return;
  const m = new Solid((p) => p);
  for (const o of pools) pool(m, o);
  for (const o of gore.splats) splat(m, o);
  for (const q of drops) drop(m, q);
  m.paint();
}
/** along the track: in among the scenery, in slices, each at its own depth */
export function goreScenery(): [number, () => void][] {
  if (G.af || (!gore.drops.length && !gore.pools.length && !gore.splats.length)) return [];
  const by = new Map<number, (Pool | Drop | Splat)[]>();
  for (const q of [...gore.pools, ...gore.splats, ...gore.drops]) {
    const k = Math.floor((q.p[2] - G.z) / 16);
    if (k < 15) by.set(k, [...(by.get(k) ?? []), q]);
  }
  return [...by].map(([k, l]) => [k * 16 - 2, () => {
    const m = new Solid((p) => p);
    for (const q of l) 'v' in q ? drop(m, q) : 'steep' in q ? splat(m, q) : pool(m, q);
    m.paint();
  }]);
}
/** what comes out of a machine: black oil, steel blue where it catches the light (never brown: Chris) */
const OIL = ['#0c1020', '#4d5c88', '#b9c8ff'],
  BLOOD = [DARK, DEEP, WET];
/** a wiper each side, and what they drag along the glass */
function drawWipers(ctx: CanvasRenderingContext2D) {
  const at = (side: number, a: number, r: number): [number, number] => {
    const x = pivot()[0] - Math.sin(a) * r;
    return [side < 0 ? x : W - x, pivot()[1] - Math.cos(a) * r];
  };
  ctx.lineCap = 'round';
  for (const q of gore.smears) {
    ctx.strokeStyle = (q.oil ? OIL : BLOOD)[1];
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = 0.4 * (1 - q.t / 0.9);
    for (const d of [-7, 0, 6]) {
      ctx.beginPath();
      for (let i = 0; i <= 8; i++) ctx.lineTo(...at(q.side, q.a0 + ((q.a1 - q.a0) * i) / 8, q.r + d));
      ctx.stroke();
    }
  }
  if (gore.wipe == null) return;
  const a = wiperAt(gore.wipe);
  ctx.globalAlpha = 0.9;
  for (const s of [-1, 1]) {
    const line = (r0: number, r1: number, off: number, col: string, w: number) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(...at(s, a + off / r0, r0));
      ctx.lineTo(...at(s, a + off / r1, r1));
      ctx.stroke();
    };
    /* the rubber, the frame that holds it, and the arm */
    line(blade() * 0.34, blade(), 0, '#04090c', 7);
    line(blade() * 0.34, blade(), 0, '#2ee8ff', 1.6);
    line(blade() * 0.5, blade() * 0.86, 9, '#1b8fa3', 1.6);
    line(20, blade() * 0.68, 9, '#04090c', 8);
    line(20, blade() * 0.68, 9, '#2ee8ff', 2.2);
  }
}
/** a splash on the glass, running down it as it fades */
export function drawGlass(ctx: CanvasRenderingContext2D = flat) {
  for (const q of gore.glass) {
    if (q.t < 0) continue;
    const [dark, rim, wet] = q.oil ? OIL : BLOOD;
    const k = Math.min(1, q.t * 8),
      a = Math.min(1, (GLASS - q.t) / 1.6) * (1 - (q.off ?? 0) / 0.12) * 0.62,
      x = q.x * W,
      y = q.y * H,
      run = 10 + Math.min(70, q.t * 26) * (q.r / 16);
    ctx.globalAlpha = a;
    ctx.fillStyle = dark;
    /* a run down the glass, with a bead at its end; then the splash it came from, and specks thrown off it */
    ctx.lineCap = 'round';
    ctx.strokeStyle = dark;
    ctx.lineWidth = q.r * 0.42;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.sin(q.a) * 2, y + q.r * 0.6 + run);
    ctx.stroke();
    const blob = (bx: number, by: number, r: number) => {
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const g = (i / 24) * 6.2832,
          e = r * (0.86 + 0.1 * Math.sin(g * 3 + q.a) + 0.07 * Math.sin(g * 5 + q.a * 3));
        ctx.lineTo(bx + Math.cos(g) * e, by + Math.sin(g) * e);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.2;
    blob(x, y, q.r * k);
    blob(x + Math.sin(q.a) * 2, y + q.r * 0.6 + run, q.r * 0.34);
    for (let i = 0; i < 5; i++) {
      const g = q.a + i * 1.3,
        d = q.r * (1.35 + (i % 3) * 0.4) * k;
      blob(x + Math.cos(g) * d, y + Math.sin(g) * d, q.r * (0.09 + (i % 3) * 0.05));
    }
    /* (wet: a glint) */
    ctx.strokeStyle = wet;
    ctx.beginPath();
    ctx.arc(x, y, q.r * 0.55 * k, 3.5, 4.6);
    ctx.stroke();
  }
  drawWipers(ctx);
  ctx.globalAlpha = 1;
}
