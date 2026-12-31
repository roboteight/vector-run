/* The Whiteout in its fight and coming out of its block of ice (game/whiteout.ts), and the frozen lake in the biggest cavern, where it's fought. */
import { bWorld } from '../game/bossShape';
import { OUT_AT, STRIDE, U, UP, wheels } from '../game/whiteoutShape';
import { S as PS } from '../settings';
import { G } from '../state';
import type { Boss, V3 } from '../types';
import type { Pen } from './ark';
import { cs } from './camera';
import { crystal, lump } from './ice';
import { Solid } from './solid';
import { drawYeti } from './yeti';

const ICE = '#a9a4ff',
  WHITE = '#e2dfff',
  EYE = '#ff62c8',
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function drawWhite(b: Boss, fade: number) {
  const W3 = (p: V3) => bWorld(-p[0] * U, p[1] * U - UP, -p[2] * U, 0),
    wake = b.wake ?? 1,
    k = b.bzK ?? 0,
    t = PS.calm ? 0.6 : b.t,
    f = G.af,
    ground = b.at ? b.at : null;
  /* cracks in the lake, spreading out from where each lump of ice burst up */
  if (f && b.crk?.length) {
    const m = new Solid((p) => p);
    for (const c of b.crk) {
      if (c.t < 0) continue;
      const r = 26 * Math.min(1, c.t * 3),
        y = f.ground + 0.5;
      m.lines(Array.from({ length: 7 }, (_, i): V3[] => {
        const a = c.a + i * 0.9,
          q = r * (0.6 + 0.4 * Math.sin(i * 2.3 + c.a));
        return [[c.x, y, c.z], [c.x + Math.cos(a) * q * 0.5, y, c.z + Math.sin(a) * q * 0.5], [c.x + Math.cos(a + 0.35) * q, y, c.z + Math.sin(a + 0.35) * q]];
      }), WHITE, 1.6, 0.8, 0.2);
      /* the ice standing up out of it, sinking back */
      const up = Math.min(1, c.t * 5) * Math.max(0, 1 - c.t / 5);
      if (up > 0.02) for (let i = 0; i < 4; i++) crystal(m, [c.x + Math.cos(c.a + i * 1.6) * 4, y - 1, c.z + Math.sin(c.a + i * 1.6) * 4], [c.x + Math.cos(c.a + i * 1.6) * 9, y + (13 + 5 * Math.sin(i * 2)) * up, c.z + Math.sin(c.a + i * 1.6) * 9], 2.6 * up, false, i);
    }
    m.paint();
  }
  if (wake < 1 && G.wid) block(W3, wake, b.t);
  if (wake < OUT_AT * 0.98 && G.wid) return;
  const m = new Solid(W3, false, fade * (1 - k * 0.9));
  m.size = U;
  drawYeti(m, t, {
    fine: b.d > 330 ? 0 : 2,
    open: Math.max(b.open ?? 0, b.pnd != null ? 0.8 : 0),
    step: (b.mv?.[1] ?? 0) / STRIDE,
    /* (hidden in its blizzard, its eyes hold still, so its head does too) */
    nod: (b.nod ?? 0) * (1 - k),
    /* (its feet stay flat on the ice while the rest of it leans over them) */
    flat: b.phase === 'die' || (!b.roll && !b.pitch) ? undefined : (p) => {
      let [x, y, z] = [-p[0] * U, p[1] * U - (b.hgt ?? UP), -p[2] * U];
      const [cr, sr, cp, sp] = [Math.cos(b.roll ?? 0), Math.sin(b.roll ?? 0), Math.cos(b.pitch ?? 0), Math.sin(b.pitch ?? 0)];
      [x, y] = [x * cr + y * sr, y * cr - x * sr];
      [y, z] = [y * cp + z * sp, z * cp - y * sp];
      return [-x / U, (y + UP) / U, -z / U];
    },
    hips: -wrap((b.hips ?? b.yaw ?? 0) - (b.yaw ?? 0)),
    wheel: (s) => wheels(b)[s > 0 ? 0 : 1],
    gone: (i) => !!b.segs[i]?.gone,
    hit: (i) => (b.segs[i]?.hit ?? 0) > 0,
  });
  m.heart();
  m.paint();
  if (k > 0.02 && ground) blizzard(W3, k, fade, b.t);
}

/** the snow it hides in, going round it, and its eyes shining through */
function blizzard(W3: (p: V3) => V3, k: number, fade: number, time: number) {
  const m = new Solid(W3, false, fade),
    t = PS.calm ? 0.5 : time,
    L: V3[][] = [];
  for (let i = 0; i < 80; i++) {
    const h = (n: number) => { const q = Math.sin(i * 12.9 + n * 78.2) * 43758.5; return q - Math.floor(q); },
      r = 3 + h(1) * 5.5,
      a = h(2) * 6.283 + t * (1.5 + h(3) * 1.6),
      y = (h(4) * 13 + t * (0.5 + h(5))) % 13,
      len = 0.22 + h(6) * 0.3;
    L.push([0, 0.5, 1].map((u): V3 => [Math.cos(a - len * u) * r, y - u * 0.25, Math.sin(a - len * u) * r]));
  }
  m.lines(L, WHITE, 1.5, 0.75 * k, 0.12);
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + t * 0.5;
    m.glow([Math.cos(a) * 4, 1.5 + ((i * 1.37) % 9.5), Math.sin(a) * 4], 6, '#c9c6ff', 0.2 * k);
  }
  for (const x of [-0.85, -0.43, 0.43, 0.85]) m.glow([x, 9.1, 4.2], 1.6, EYE, k);
  m.paint();
}

/** the block of ice it's frozen into: its eyes light, it cracks, and it flies apart */
function block(W3: (p: V3) => V3, wake: number, t: number) {
  const gone = wake - OUT_AT,
    m = new Solid(W3);
  if (gone > 0) {
    if (gone > 0.4) return;
    const u = gone / 0.4;
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4,
        r = 3 + u * (9 + (i % 4) * 3),
        y = 1 + ((i * 1.7) % 11) + u * 6 - u * u * 18;
      if (y > -0.5) lump(W3([Math.cos(a) * r, y, Math.sin(a) * r + 1]), (6 + (i % 3) * 3) * (1 - u * 0.55), i + (PS.calm ? 0 : u * 5), false, false);
    }
    return;
  }
  /* (it shudders before it goes) */
  const j = PS.calm || wake < 0.4 ? 0 : Math.sin(t * 46) * 0.05 * ((wake - 0.4) / 0.15);
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * 6.283 + 0.3,
      r = 2.6 + (i % 3) * 1.1,
      x = Math.cos(a) * r + j,
      z = Math.sin(a) * r;
    crystal(m, [x, -0.3, z], [x * 0.72 + Math.sin(i * 2) * 0.5, 8 + ((i * 5) % 7) * 0.75, z * 0.72], 1.9 + (i % 2) * 0.4, true, i);
  }
  crystal(m, [j, -0.3, 0], [j, 12.8, 0], 3, true, 0);
  const lit = Math.max(0, Math.min(1, (wake - 0.2) / 0.08));
  if (lit) {
    for (const x of [-0.85, -0.43, 0.43, 0.85]) m.glow([x + j, 8.6, 5], 1.5, EYE, lit);
    const c = Math.max(0, Math.min(1, (wake - 0.38) / 0.15));
    if (c) m.lines(Array.from({ length: 9 }, (_, i): V3[] => {
      const a = -0.9 + i * 0.24;
      return [[Math.sin(a) * 0.8, 6.6, 4.9], [Math.sin(a * 2.2) * 2.6 * c, 6.6 + Math.cos(i * 1.9) * 2.8 * c, 4.6], [Math.sin(a * 2.6) * 3.6 * c, 6.6 + Math.cos(i * 1.9 + 0.4) * 5.4 * c, 3.9]];
    }), EYE, 2, c, 0.25);
  }
  m.paint();
}

/** the biggest cavern: a sheet of ice to fly over, walls of broken ice all round it, and a roof hung with icicles */
export function iceHall(p: Pen) {
  const f = G.af!,
    N = 32,
    R = f.R + 40,
    y0 = f.ground,
    top = f.ceil + 46,
    n = (i: number, j: number) => { const q = Math.sin((i % N) * 127.1 + j * 311.7) * 43758.5; return q - Math.floor(q); },
    at = (a: number, r: number, y: number): V3 => cs(f.c[0] + Math.sin(a) * r, y, f.c[2] + Math.cos(a) * r),
    A = (i: number) => (i / N) * 6.2832,
    LV: [number, number][] = [[y0, R], [y0 + (top - y0) * 0.22, R + 24], [y0 + (top - y0) * 0.5, R + 10], [y0 + (top - y0) * 0.76, R * 0.82], [y0 + (top - y0) * 0.94, R * 0.45], [top + 8, 0]],
    V = (i: number, j: number): V3 => (j === LV.length - 1 ? at(0, 0, LV[j][0]) : at(A(i) + (j ? (n(i, j) - 0.5) * 0.09 : 0), LV[j][1] * (1 + (n(i, j + 9) - 0.5) * 0.12), LV[j][0] + (j ? (n(i, j + 20) - 0.5) * 22 : 0)));
  const RG = [0.5, 45, 110, 200, R + 12];
  for (let j = 1; j < RG.length; j++) for (let i = 0; i < N; i++) p.poly([at(A(i), RG[j - 1], y0), at(A(i + 1), RG[j - 1], y0), at(A(i + 1), RG[j], y0), at(A(i), RG[j], y0)], ['#1c1d48', '#17183e', '#131433', '#0e0f28'][j - 1], 1);
  for (let j = 1; j < LV.length; j++)
    for (let i = 0; i < N; i++) {
      const a = V(i, j - 1),
        b = V(i + 1, j - 1),
        c = V(i + 1, j),
        d = V(i, j);
      if ((i + j) % 2) p.poly([a, b, c], '#17173a', 1), p.poly([a, c, d], '#101029', 1);
      else p.poly([a, b, d], '#131332', 1), p.poly([b, c, d], '#1c1c44', 1);
    }
  for (let j = 0; j < LV.length; j++)
    for (let i = 0; i < N; i++) {
      if (j < LV.length - 1) p.line(V(i, j), V(i + 1, j), j ? '#8f8aff' : WHITE, j ? 0.42 : 0.6);
      if (j) p.line(V(i, j - 1), V(i, j), ICE, j > 3 ? 0.25 : 0.4), p.line((i + j) % 2 ? V(i, j - 1) : V(i + 1, j - 1), (i + j) % 2 ? V(i + 1, j) : V(i, j), '#6f78ff', 0.28);
    }
  /* icicles all over the roof, and spikes of ice round the shore */
  for (let i = 0; i < 46; i++) {
    const a = i * 2.39996,
      r = Math.sqrt((i + 1) / 47) * R * 0.86,
      u = r / R,
      y = y0 + (top - y0) * (u < 0.45 ? 1 - u * 0.13 : u < 0.82 ? 0.94 - (u - 0.45) * 0.49 : 0.72),
      h = 18 + n(i, 3) * 38,
      w = 3 + n(i, 5) * 3.5,
      c = at(a, r, y - h),
      ring = [0, 1, 2, 3].map((q): V3 => cs(f.c[0] + Math.sin(a) * r + Math.cos(q * 1.571) * w, y + 6, f.c[2] + Math.cos(a) * r + Math.sin(q * 1.571) * w));
    for (let q = 0; q < 4; q++) p.poly([ring[q], ring[(q + 1) % 4], c], q % 2 ? '#2a2a62' : '#1d1d48', 1), p.line(ring[q], c, q ? '#8f8aff' : WHITE, 0.55);
  }
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * 6.2832 + n(i, 7) * 0.1,
      r = R - 6 - n(i, 8) * 22,
      h = 14 + n(i, 9) * 34,
      s = 0.02 + n(i, 10) * 0.014,
      c = at(a + 0.01, r + 5, y0 + h),
      l = at(a - s, r, y0),
      m = at(a, r - 7, y0),
      q = at(a + s, r, y0);
    p.poly([l, m, c], '#2a2a62', 1);
    p.poly([m, q, c], '#1d1d48', 1);
    p.line(m, c, WHITE, 0.6);
    p.line(l, c, '#8f8aff', 0.5);
    p.line(q, c, '#8f8aff', 0.5);
  }
  /* the lake: long fractures frozen into it, and light coming up from under the middle */
  for (let i = 0; i < 26; i++) {
    let a = n(i, 11) * 6.283,
      r = 14 + n(i, 12) * R * 0.75;
    let q = at(a, r, y0 + 0.4);
    for (let j = 0; j < 4; j++) {
      a += (n(i, 13 + j) - 0.5) * (50 / Math.max(30, r));
      r += (n(i, 17 + j) - 0.4) * 46;
      const w = at(a, Math.min(R, Math.abs(r)), y0 + 0.4);
      p.line(q, w, j % 2 ? ICE : '#6f78ff', 0.5);
      q = w;
    }
  }
  p.glow(cs(f.c[0], y0 + 2, f.c[2]), 150, '#6f78ff', 0.3);
  /* how near the wall you may go, as a line of lamps */
  for (let i = 0; i < N * 2; i++) p.glow(at(A(i / 2), f.R, f.floor + 6), 9, '#ffd23d', 0.3 + 0.6 * f.warn);
}
