/* The story's films (game/storyCut.ts): the carrier getting away with the firing key, the Icebreaker going through the ice, the key sinking to where the
   Leviathan lies, and the carrier taking it off the Leviathan's deck. */
import { H, W } from '../config';
import { ctx } from '../dom';
import { BELOW, CAVERN, FLOOR, HOLE, HOOK, iceCrack, iceHole, iceTime, keyNow, keyTime, lair, LAND, lifted, LIGHTS, sinkAt, sinkTime, snatchTime, wayOn } from '../game/storyCut';
import { bWorld, look } from '../game/bossShape';
import { asBoss } from '../game/orb';
import type { Cut } from '../game/strikeCut';
import { S } from '../settings';
import { G } from '../state';
import type { V3 } from '../types';
import { bossDraw } from './boss';
import { cs, pj } from './camera';
import { drawCarrier } from './carrier';
import { rec } from './record';
import { Solid } from './solid';

const ICE = '#a9a4ff',
  WHITE = '#e2dfff',
  BRONZE = '#d99a55',
  DARK = '#6b4a3a',
  VIOLET = '#a86bff',
  N = 14,
  TAU = 6.2832,
  /** (a fixed roll of the dice for each piece) */
  n = (i: number, j = 0) => { const q = Math.sin(i * 127.1 + j * 311.7) * 43758.5; return q - Math.floor(q); };
const SHOW: Record<string, (c: Cut) => void> = { ice: iceStory, key: keyStory, sink: sinkStory, snatch: snatchStory };
export const drawStory = (c: Cut) => SHOW[c.film!.k]?.(c);

function iceStory(c: Cut) {
  const t = iceTime(c);
  if (t < BELOW) above(c, t);
  else below(c, t - BELOW);
}
const edge = (i: number) => HOLE * (0.82 + 0.3 * n(i % N, 1));
function above(c: Cut, t: number) {
  const g = G.af!.ground,
    at = (p: V3): V3 => [c.at[0] + p[0], g + p[1], c.at[2] + p[2]],
    P = (a: number, r: number, y = 0): V3 => [Math.sin(a) * r, y, Math.cos(a) * r],
    A = (i: number) => (i / N) * TAU,
    ck = iceCrack(t),
    op = iceHole(t);
  /* cracks running out across the ice, forking as they go */
  const m = new Solid(at),
    cr: V3[][] = [];
  for (let i = 0; i < 22; i++) {
    let a = (i / 22) * TAU + n(i, 2) * 0.2,
      r = 14;
    const l: V3[] = [P(a, r, 0.4)],
      far = 14 + (HOLE * 1.1 + n(i, 3) * 130) * ck;
    for (let j = 0; r < far && j < 9; j++) {
      a += (n(i, 4 + j) - 0.5) * 0.28;
      r = Math.min(far, r + 26);
      l.push(P(a, r, 0.4));
      if (j === 2 && ck > 0.5) cr.push([P(a, r, 0.4), P(a + 0.24, r + 34 * ck, 0.4)]);
    }
    cr.push(l);
  }
  m.lines(cr, WHITE, 2.4, 0.95);
  m.paint();
  /* the plates of ice between them: they tip in toward the middle and slide under */
  const plate = (i: number) => {
    const k = Math.max(0, Math.min(1, (op * 1.5 - n(i, 20) * 0.5))),
      w = Math.max(0, t - 2 - n(i, 21) * 1.1),
      mid = A(i + 0.5),
      a = 0.75 * k + 0.4 * Math.min(1, w),
      drop = 5 * k + 26 * w * w,
      q = (ang: number, r: number): V3 => {
        const d = edge(i) - r;
        return P(ang, edge(i) - d * Math.cos(a), -d * Math.sin(a) - drop);
      };
    return { mid, gone: drop > 95, k, pts: [q(A(i) + 0.02, edge(i)), q(A(i + 1) - 0.02, edge(i)), q(A(i + 1) - 0.06, 22), q(A(i) + 0.06, 22)] };
  };
  const plates = (near: boolean) => {
    const s = new Solid(at),
      cam = c.film!.cam(c),
      dir = Math.atan2(cam.x - c.at[0], cam.z - c.at[2]);
    for (let i = 0; i < N; i++) {
      const q = plate(i);
      if (q.gone || q.k <= 0 || Math.cos(q.mid - dir) > 0 !== near) continue;
      s.face(q.pts, [0, -400, 0], '#5c5ab8', { dark: 0.3, lit: 0.55, edge: WHITE, lw: 1.6, two: true });
      const lo = q.pts.map((p): V3 => [p[0], p[1] - 6, p[2]]);
      s.face([q.pts[2], q.pts[3], lo[3], lo[2]], [0, 0, 0], ICE, { dark: 0.4, lit: 0.6, two: true });
    }
    s.paint();
  };
  if (op <= 0) return bossDraw();
  const rim = Array.from({ length: N }, (_, i) => P(A(i), (edge(i) + edge(i + N - 1)) / 2 * op, 0.15));
  /* (flat: nothing under the ice shows through the ice in front of the hole. The headset's own depth sees to it there) */
  if (!rec.on) {
    const s = rim.map((p) => pj(cs(...at(p)))),
      xs = s.map((p) => p[0]),
      l = xs.indexOf(Math.min(...xs)),
      r = xs.indexOf(Math.max(...xs)),
      side = (d: number) => { const o = [s[l]]; for (let i = l; i !== r; ) o.push(s[(i = (i + d + N) % N)]); return o; },
      a = side(1),
      b = side(-1),
      low = (q: typeof a) => q.reduce((u, p) => u + p[1], 0) / q.length,
      near = low(a) > low(b) ? a : b;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-W, -H * 2);
    ctx.lineTo(-W, near[0][1]);
    for (const p of near) ctx.lineTo(...p);
    ctx.lineTo(W * 2, near[near.length - 1][1]);
    ctx.lineTo(W * 2, -H * 2);
    ctx.closePath();
    ctx.clip();
  }
  const h = new Solid(at);
  /* (the headset: a floor of dark far down instead, and the ground itself is left open) */
  if (rec.on) h.face(Array.from({ length: N }, (_, i) => P(A(i), HOLE * 1.05, -95)), [0, -200, 0], '#030309', { dark: 1, lit: 1, lw: 0, two: true });
  else h.face(rim, [0, -50, 0], '#05050f', { dark: 1, lit: 1, edge: WHITE, lw: 2.4, two: true });
  h.paint();
  {
    /* the broken edge of the ice, going down into the dark */
    const w = new Solid(at),
      cam = c.film!.cam(c);
    for (let i = 0; i < N; i++) {
      const p = rim[i],
        q = rim[(i + 1) % N];
      if (!rec.on && (p[0] + q[0]) * (cam.x - c.at[0]) + (p[2] + q[2]) * (cam.z - c.at[2]) > 0) continue;
      w.face([p, q, [q[0] * 0.95, -26 - n(i, 30) * 14, q[2] * 0.95], [p[0] * 0.95, -26 - n(i + 1, 30) * 14, p[2] * 0.95]], [0, 0, 0], '#4a48a0', { dark: 0.25, lit: 0.5, edge: ICE, two: true });
    }
    w.paint();
  }
  plates(false);
  bossDraw();
  plates(true);
  /* snow and splinters thrown up round it */
  const sp = new Solid(at),
    u = Math.max(0, t - 1.5);
  if (!S.calm) for (let i = 0; i < 30; i++) {
    const v = u - n(i, 40) * 1.6;
    if (v < 0 || v > 2) continue;
    const y = (16 + n(i, 41) * 26) * v - 15 * v * v,
      r = HOLE * (0.55 + 0.4 * n(i, 42)) + v * 10;
    if (y > 0) i % 3 ? sp.lines([[P(i * 2.4, r, y), P(i * 2.4 + 0.02, r + 1, y + 3 + n(i, 43) * 4)]], WHITE, 2, 0.9) : sp.glow(P(i * 2.4, r, y), 9 + v * 9, '#c9c6ff', 0.22 * (1 - v / 2));
  }
  sp.paint();
  if (!rec.on) ctx.restore();
}
function below(c: Cut, u: number) {
  const g = G.af!.ground,
    at = (p: V3): V3 => [c.at[0] + p[0], g + p[1], c.at[2] + p[2]],
    top = CAVERN.up + 34,
    w = wayOn(c),
    P = (a: number, r: number, y: number): V3 => [Math.sin(a) * r, y, Math.cos(a) * r],
    R = CAVERN.R + 22;
  /* the hole it came through, and the daylight falling in */
  const m = new Solid(at),
    ring = (r: number, y: number) => Array.from({ length: N }, (_, i) => P((i / N) * TAU, r * (0.8 + 0.3 * n(i, 1)), y));
  m.face(ring(50, top), [0, top + 40, 0], '#cfcfff', { dark: 0.75, lit: 0.75, edge: WHITE, lw: 2.6, two: true });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.3;
    m.face([P(a, 40, top), P(a + 0.4, 40, top), P(a + 0.4, 66, 1), P(a, 66, 1)], [0, 0, 0], '#8f8aff', { dark: 0.5, lit: 0.5, a: 0.1, lw: 0, two: true });
  }
  m.glow([0, top - 6, 0], 80, '#cfcfff', 0.4);
  m.paint();
  /* the way on: a tunnel in the far wall, with the carrier's engine light still in it */
  const d = new Solid(at),
    s: V3 = [Math.cos(w), 0, -Math.sin(w)],
    f: V3 = [Math.sin(w), 0, Math.cos(w)],
    arch = (k: number, r: number): V3[] => Array.from({ length: 11 }, (_, i): V3 => {
      const a = -0.35 + (i / 10) * (Math.PI + 0.7),
        q = k * (0.92 + 0.14 * n(i, 50));
      return [f[0] * r + s[0] * Math.cos(a) * 40 * q, 14 + Math.sin(a) * 46 * q, f[2] * r + s[2] * Math.cos(a) * 40 * q];
    });
  d.face(arch(1.16, R - 26), [f[0] * R * 2, 30, f[2] * R * 2], '#2a2a62', { dark: 0.9, lit: 0.9, edge: WHITE, lw: 2.6, two: true });
  d.face(arch(1, R - 28), [f[0] * R * 2, 30, f[2] * R * 2], '#04040c', { dark: 1, lit: 1, edge: ICE, lw: 2, two: true, bias: 2 });
  for (let i = 1; i < 5; i++) d.lines([arch(1 - i * 0.17, R - 28 - i * 0.4)], i % 2 ? '#6f78ff' : ICE, 1.8, 0.8 - i * 0.1, 3 + i);
  d.glow([f[0] * (R - 31), 24, f[2] * (R - 31)], 26, '#ff8a4a', 0.55, 9);
  d.paint();
  bossDraw();
  /* great lumps of the roof coming down with it, and lying where they fell */
  const k = new Solid(at);
  for (let i = 0; i < 26; i++) {
    const v = u - 0.1 - n(i, 60) * 1.7,
      size = 2.5 + n(i, 61) * 6,
      T = Math.sqrt(top / 92),
      a = i * 2.4,
      r = 30 + n(i, 62) * 74;
    if (v < 0) continue;
    const y = Math.max(size * 0.45, top - 92 * v * v),
      spin = Math.min(v, T) * (2 + n(i, 63) * 3) + i,
      x: V3 = [Math.cos(spin) * size, Math.sin(spin) * size * 0.6, Math.sin(spin * 0.7) * size],
      p = P(a, r, y);
    k.tube([p[0] - x[0], p[1] - x[1], p[2] - x[2]], [p[0] + x[0], p[1] + x[1], p[2] + x[2]], size * 0.8, size * 0.45, 5, i % 3 ? ICE : WHITE, { dark: 0.16, lit: 0.5 });
  }
  /* the snow it threw up as it hit */
  const v = u - LAND;
  if (v > 0 && v < 3) for (let i = 0; i < 16; i++) k.glow(P(i * 0.393, 40 + 50 * (1 - Math.exp(-v * 2.4)), 6 + v * 5), 24 + v * 12, '#c9c6ff', 0.13 * (1 - v / 3));
  k.paint();
}

function keyStory(c: Cut) {
  const v = G.cv;
  if (!v) return;
  const t = keyTime(c);
  drawCarrier();
  if (v.em < 0.35) return;
  hungKey(t, 1);
}
/** the key on its cables under the carrier, drawn up this far (1: all the way) */
function hungKey(t: number, k: number, p?: V3) {
  const v = G.cv!,
    sn = Math.sin(v.yaw),
    cn = Math.cos(v.yaw),
    sway = S.calm ? 0 : Math.sin(t * 1.7) * 1.6 * k,
    fade = Math.min(1, (v.em - 0.35) * 3),
    o = p ?? [v.p[0], v.p[1] - 34, v.p[2]],
    m = new Solid((q) => [o[0] + (q[0] + sway) * cn + q[2] * sn, o[1] + q[1], o[2] - (q[0] + sway) * sn + q[2] * cn], false, fade),
    top = v.p[1] - 18 - o[1];
  for (let i = 0; i < 4; i++) {
    const a = 0.785 + i * 1.5708;
    m.lines([[[-sway + Math.cos(a) * 5, top, Math.sin(a) * 9], [Math.cos(a) * 5.4, 5.6, Math.sin(a) * 5.4]]], '#c9c6ff', 1.4, 0.8);
  }
  firingKey(m, t, 0);
}
/** the firing key: no key at all to look at, but an instrument from somewhere else. A ribbed bronze drum set with rows of lit studs, and under it
    crowns of tuning prongs that turn against each other round a light. (Its middle is y up from where m is) */
function firingKey(m: Solid, t: number, y: number) {
  const turn = S.calm ? 0.3 : t * 1.5,
    at = (a: number, r: number, h: number): V3 => [Math.cos(a) * r, y + h, Math.sin(a) * r];
  /* the cap the cables hold, and the drum below it, pinched at the waist */
  const drum: [number, number][] = [[7, 2.6], [5.4, 6.2], [2.4, 7.2], [-3.5, 5.2], [-9, 7.6], [-11.5, 6.4]];
  for (let i = 1; i < drum.length; i++) m.tube(at(0, 0, drum[i - 1][0]), at(0, 0, drum[i][0]), drum[i - 1][1], drum[i][1], 12, i % 2 ? BRONZE : DARK, { dark: 0.16, lit: 0.6, lw: 1.3, edge: BRONZE });
  /* ribs down its sides, like the backs of beetles */
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.26;
    for (let k = 1; k < 4; k++) m.tube(at(a, drum[k][1] + 0.7, drum[k][0]), at(a, drum[k + 1][1] + 0.7, drum[k + 1][0]), 0.9, 0.9, 5, BRONZE, { dark: 0.24, lit: 0.7, bias: 0.6 });
  }
  /* the studs you play it by: two rows round the shoulder and one round the hip, lighting in turn */
  for (const [h, r, c] of [[3.6, 7.3, 0], [0.4, 6.9, 5], [-7.2, 7.5, 9]])
    for (let i = 0; i < 12; i++) {
      const a = ((i + (h < 1 ? 0.5 : 0)) / 12) * TAU,
        lit = S.calm ? i % 3 === 0 : (Math.floor(t * 2.5) + c + i * 5) % 12 < 4;
      m.tube(at(a, r - 0.3, h), at(a, r + 0.7, h), 0.85, 0.6, 6, lit ? '#ffd9a0' : VIOLET, { dark: lit ? 0.8 : 0.3, lit: 0.5, bias: 1 });
    }
  /* three crowns of prongs, each bowed out and back in to a point, turning one way and the other */
  for (const [n, r, h, len, way] of [[10, 6.6, -11.5, 9, 1], [7, 4.4, -12.5, 13, -1.4], [5, 2.2, -13, 17, 2]]) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + turn * way,
        P = (k: number): V3 => at(a + k * 0.35 * Math.sign(way), r + Math.sin(k * 2.6) * r * 0.75, h - len * k);
      for (let k = 0; k < 4; k++) m.tube(P(k / 4), P((k + 1) / 4), 0.8 - k * 0.16, 0.64 - k * 0.16, 5, r > 5 ? BRONZE : r > 3 ? '#e8c9a0' : VIOLET, { dark: 0.26, lit: 0.7 });
      m.glow(P(1), 1.8, VIOLET, 0.7, 0.6);
    }
    m.tube(at(0, 0, h + 0.6), at(0, 0, h - 0.6), r + 1, r + 1, 14, DARK, { dark: 0.2, lit: 0.5, edge: BRONZE, bias: 0.3 });
  }
  m.glow(at(0, 0, -19), 11, '#c58bff', 0.8, 2);
  m.glow(at(0, 0, -14), 34, VIOLET, 0.3);
  m.paint();
}

/* --- the key sinking, and what's waiting for it --- */
const DEEP_SEA = '#0d3a5c',
  LAMP = '#ff9a3d';
function sinkStory(c: Cut) {
  const t = sinkTime(c),
    p = sinkAt(t),
    still = S.calm,
    lit = (i: number, n: number) => Math.max(0, Math.min(1, (t - LIGHTS - (i / n) * 1.7) * 3)),
    w = new Solid((q) => q);
  /* daylight reaching down from the surface, fading as it goes */
  /* (a headset draws the outline of everything, and these have none) */
  for (let i = 0; i < (rec.on ? 0 : 7); i++) {
    const a = i * 0.9 + 0.4,
      x = Math.cos(a) * (30 + n(i, 70) * 60),
      z = 70 + Math.sin(a) * 60,
      r = 7 + n(i, 71) * 8;
    for (let k = 0; k < 4; k++) w.face([[x - r + k * 9, 70 - k * 42, z], [x + r + k * 9, 70 - k * 42, z], [x + r + 9 + k * 9, 28 - k * 42, z], [x - r + 9 + k * 9, 28 - k * 42, z]], [0, 0, -400], '#3f9fd0', { dark: 0.5, lit: 0.5, a: 0.09 * (1 - k / 4), lw: 0, two: true });
  }
  /* the sea floor: long low ridges, just to be made out */
  for (let i = 0; i < 9; i++) w.lines([Array.from({ length: 17 }, (_, j): V3 => [(j - 8) * 34, FLOOR - 6 + n(i, 80 + (j % 16)) * 12, -60 + i * 46])], DEEP_SEA, 1.6, 0.75);
  w.paint();
  /* the Leviathan lying on the bottom: next to nothing to see, until its lights come on along it */
  const L = lair;
  if (L) {
    const was = [look.col, look.core] as const;
    look.col = L.def.col;
    look.core = L.def.core;
    asBoss(L, () => {
      bossDraw();
      const h = new Solid((q) => bWorld(q[0], q[1], q[2], 0)),
        row = 12,
        eye = lit(1, 1);
      for (let i = 0; i < row; i++) {
        const k = lit(i, row);
        if (k > 0) for (const s of [-1, 1]) h.glow([s * 7, 7, -46 + i * 8], 1.3, '#ffe0b0', 0.95 * k, 4), h.glow([s * 7, 7, -46 + i * 8], 7, LAMP, 0.35 * k, 4);
      }
      /* the lamp in its tower, and the light from it finding the key */
      if (eye > 0) {
        const e: V3 = bWorld(0, 23, 4, 0),
          b = new Solid((q) => q);
        h.glow([0, 23, 4], 22, LAMP, 0.55 * eye, 5);
        if (rec.on) b.lines([[e, [e[0] + (p[0] - e[0]) * eye, e[1] + (p[1] - e[1]) * eye, e[2] + (p[2] - e[2]) * eye]]], LAMP, 4, 0.7 * eye);
        else b.tube(e, [e[0] + (p[0] - e[0]) * eye, e[1] + (p[1] - e[1]) * eye, e[2] + (p[2] - e[2]) * eye], 2, 2 + 15 * eye, 12, LAMP, { dark: 0.5, lit: 0.5, a: 0.13 * eye, lw: 0 });
        b.paint();
      }
      h.paint();
    });
    [look.col, look.core] = was;
  }
  /* the key, turning over as it goes, with its air streaming up off it */
  const a = still ? 0.5 : t * 0.35,
    b = still ? 0.4 : 0.35 + Math.sin(t * 0.8) * 0.4,
    m = new Solid((q) => {
      const x = q[0] * Math.cos(b) - q[1] * Math.sin(b),
        y = q[0] * Math.sin(b) + q[1] * Math.cos(b);
      return [p[0] + x * Math.cos(a) + q[2] * Math.sin(a), p[1] + y, p[2] - x * Math.sin(a) + q[2] * Math.cos(a)];
    });
  firingKey(m, t, 4);
  const air = new Solid((q) => q);
  for (let i = 0; i < 34; i++) {
    const u = (n(i, 90) + (still ? 0 : t * (0.35 + n(i, 91) * 0.3))) % 1,
      g = n(i, 92) * 6.28 + u * 3,
      r = 4 + n(i, 93) * 9 + u * 8;
    air.glow([p[0] + Math.cos(g) * r, p[1] + 6 + u * 74, p[2] + Math.sin(g) * r], 0.7 + n(i, 94) * 1.3, '#bfe9ff', 0.75 * (1 - u));
  }
  air.paint();
}
function snatchStory(c: Cut) {
  const v = G.cv;
  if (!v) return;
  const t = snatchTime(c),
    k = lifted(t),
    p = keyNow(c);
  bossDraw();
  drawCarrier();
  /* (on the deck it lies loose; the cables only take it as the carrier comes over) */
  if (t > HOOK - 0.3) return hungKey(t, k, p);
  const m = new Solid((q) => [p[0] + q[0], p[1] + q[1], p[2] + q[2]]);
  firingKey(m, t, 6);
}
