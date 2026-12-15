/* The newer bosses' bodies: the Hydra, Kraken, Vesper and Gyre. Their armour blocks and core are drawn with
   everyone else's in boss.ts; this draws what they are attached to. */
import { F, H, NEAR, W } from '../config';
import { ctx } from '../dom';
import { bWorld, GYRE_R, gyrePt, gyreTh, hydraNeck, krakenPulse, krakenRim, look, vesperFold } from '../game/bossShape';
import { S } from '../settings';
import type { Boss, V3 } from '../types';
import { arcP, bLines, diam } from './bossKit';
import { cs } from './camera';
import { glow } from './canvas';

/** a soft glow at a boss-local point */
function glowAt(p: V3, r: number, col: string, a: number) {
  const c = cs(...bWorld(p[0], p[1], p[2], 0));
  if (c[2] < NEAR) return;
  const x = W / 2 + (c[0] / c[2]) * F,
    y = H / 2 - (c[1] / c[2]) * F,
    rr = Math.min(70, (r * F) / c[2]);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = a;
  ctx.drawImage(glow(col), x - rr, y - rr, rr * 2, rr * 2);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const lerp3 = (a: V3, b: V3, t: number): V3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
/** a shape drawn in a little frame of its own: (u, v) in the plane at p, with v pointing along angle a */
const frame =
  (p: V3, a: number, k: number) =>
  (u: number, v: number, w = 0): V3 => {
    const ca = Math.cos(a - Math.PI / 2),
      sa = Math.sin(a - Math.PI / 2);
    return [p[0] + (u * ca - v * sa) * k, p[1] + (u * sa + v * ca) * k, p[2] + w * k];
  };

/* ---------- Hydra: three serpent necks rising from one body ---------- */
function hydra(b: Boss, fade: number) {
  const C1 = look.col,
    C2 = look.core,
    L: V3[][] = [],
    fine: V3[][] = [];
  /* the body: broad shoulders, a scaled chest and a tail coiled beneath */
  L.push(
    arcP(30, 200, 340, 12, -6),
    arcP(24, 15, 165, 10, 2),
    [
      [-30, -14, 0],
      [-34, -2, 2],
      [-24, 12, 2],
    ],
    [
      [30, -14, 0],
      [34, -2, 2],
      [24, 12, 2],
    ],
  );
  for (let i = 0; i < 4; i++)
    fine.push([
      [-12 + i * 2, -12 - i * 6, -2],
      [0, -16 - i * 6, -3],
      [12 - i * 2, -12 - i * 6, -2],
    ]);
  const coil: V3[] = [];
  for (let i = 0; i <= 40; i++) {
    const a = -Math.PI / 2 + i * 0.32 + Math.sin(b.t * 0.8) * 0.1,
      r = 30 - i * 0.62;
    coil.push([Math.cos(a) * r * 1.3, -44 + Math.sin(a) * r * 0.45, 4 + i * 0.1]);
  }
  L.push(coil);
  /* the necks: two edges with a ridge of spines, tapering toward the head */
  for (let j = 0; j < 3; j++) {
    const n = hydraNeck(j, b),
      /* a curve from the base through the neck's middle to the head */
      half = lerp3(n.base, n.head, 0.5),
      c = add(half, [n.mid[0] - half[0], n.mid[1] - half[1], n.mid[2] - half[2]], 2),
      at = (s: number): V3 => lerp3(lerp3(n.base, c, s), lerp3(c, n.head, s), s),
      E1: V3[] = [],
      E2: V3[] = [];
    for (let i = 0; i <= 12; i++) {
      const s = i / 12,
        p = at(s),
        q = at(Math.min(1, s + 0.02)),
        dx = q[0] - p[0],
        dy = q[1] - p[1],
        d = Math.hypot(dx, dy) || 1,
        w = 6.5 - s * 3;
      E1.push([p[0] - (dy / d) * w, p[1] + (dx / d) * w, p[2]]);
      E2.push([p[0] + (dy / d) * w, p[1] - (dx / d) * w, p[2]]);
      if (i % 2 && i < 12)
        fine.push([
          E1[i],
          [p[0] - (dy / d) * (w + 4), p[1] + (dx / d) * (w + 4) + 1, p[2]],
          [E1[i][0] + dx * 0.3, E1[i][1] + dy * 0.3, p[2]],
        ]);
    }
    L.push(E1, E2);
    /* the head, face on: a horned skull with burning eyes and jaws that gape as it strikes */
    const strike = Math.min(1, -n.head[2] / 12),
      f = frame(n.head, n.a, 1),
      jaw = 2 + strike * 5;
    L.push(
      [f(-7, -2), f(-8, 5), f(-4, 10), f(0, 11), f(4, 10), f(8, 5), f(7, -2)],
      [f(-7, -2), f(-5, -6 - jaw * 0.3), f(-2, -9 - jaw), f(2, -9 - jaw), f(5, -6 - jaw * 0.3), f(7, -2)],
      [f(-6, 7), f(-13, 14, 3), f(-15, 22, 6)],
      [f(6, 7), f(13, 14, 3), f(15, 22, 6)],
    );
    for (let t = 0; t < 3; t++)
      fine.push(
        [f(-4 + t * 4, -2), f(-4 + t * 4 + 0.6, -5 - jaw * 0.4)],
        [f(-3 + t * 3, -8 - jaw), f(-3 + t * 3 + 0.4, -5 - jaw * 0.6)],
      );
    bLines([diam(...f(-3.5, 4), 1.6), diam(...f(3.5, 4), 1.6)], 0, C2, 1.6, 0.9, fade);
    glowAt(f(0, 4), 5, C2, 0.5 * fade);
  }
  bLines(L, 0, C1, 2, 0.3, fade);
  bLines(fine, 0, C1, 1.2, 0.15, fade * 0.8);
}

/* ---------- Kraken: a pulsing bell, frilled arms and a curtain of tentacles ---------- */
function kraken(b: Boss, fade: number) {
  const C1 = look.col,
    C2 = look.core,
    p = krakenPulse(b),
    L: V3[][] = [],
    fine: V3[][] = [],
    rim: V3[] = [];
  /* the bell: a dome over the core, a scalloped rim seen slightly from below, and radial canals */
  L.push(arcP(48 * p, 0, 180, 24, -4), arcP(36 * p, 12, 168, 18, -4, -2));
  for (let i = 0; i <= 32; i++) rim.push(krakenRim((i / 32) * 6.283, b, i % 2 ? 1 : 0.92));
  L.push(rim);
  for (let i = 1; i < 8; i++) {
    const a = (i / 8) * Math.PI;
    fine.push([
      [0, 44 * p - 4, 0],
      [Math.cos(a) * 30 * p, Math.sin(a) * 30 * p - 4, -1],
      [Math.cos(a) * 48 * p, Math.sin(a) * 48 * p - 4, 0],
    ]);
  }
  /* four frilled mouth arms */
  for (let k = 0; k < 4; k++) {
    const x0 = (k - 1.5) * 9,
      A: V3[] = [];
    for (let i = 0; i <= 14; i++) {
      const y = -8 - i * 3.4,
        s = Math.sin(b.t * 2 + k * 1.7 + i * 0.5);
      A.push([x0 + s * (2 + i * 0.25) + (i % 2 ? 2 : -2), y, -4 + Math.cos(b.t * 1.6 + i * 0.4 + k) * 3]);
    }
    fine.push(A);
  }
  /* long tentacles from the rim; in a lunge their tips curl toward you */
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * 6.283 + 0.3,
      T: V3[] = [];
    for (let i = 0; i <= 18; i++) {
      const s = i / 18,
        sw = Math.sin(b.t * 2.4 + k * 1.1 - i * 0.45) * (2 + s * 9);
      T.push([
        Math.cos(a) * 46 * p * (1 - s * 0.35) + sw,
        -6 - s * 90,
        Math.sin(a) * 15 * p - b.lg * s * s * 40 + Math.cos(b.t * 1.8 + k) * s * 6,
      ]);
    }
    L.push(T);
  }
  bLines(L, 0, C1, 1.9, 0.3, fade);
  bLines(fine, 0, C1, 1.1, 0.15, fade * 0.75);
  /* glowing spots around the rim */
  for (let i = 0; i < 16; i += 2) glowAt(rim[i], 3, C2, 0.35 * fade);
}

/* ---------- Vesper: a giant moth that folds its wings over its heart ---------- */
const UW: V3[] = [
    [6, 6, 0],
    [18, 34, 0],
    [36, 50, 0],
    [56, 48, 0],
    [66, 34, 0],
    [58, 16, 0],
    [36, 6, 0],
    [8, 2, 0],
  ],
  LW: V3[] = [
    [6, -4, 0],
    [26, -10, 0],
    [46, -24, 0],
    [44, -40, 0],
    [30, -50, 0],
    [16, -44, 0],
    [8, -22, 0],
  ];
function vesper(b: Boss, fade: number) {
  const C1 = look.col,
    C2 = look.core,
    L: V3[][] = [],
    fine: V3[][] = [],
    spots: V3[][] = [],
    fold = (p: V3) => vesperFold(p, b);
  for (const sd of [1, -1]) {
    const m = (p: V3): V3 => fold([p[0] * sd, p[1], p[2]]);
    for (const W0 of [UW, LW]) {
      L.push([...W0, W0[0]].map(m));
      /* veins from the shoulder to the edge, and a scalloped inner margin */
      for (let i = 2; i < W0.length - 1; i++) fine.push([m(W0[0]), m(lerp3(W0[0], W0[i], 0.55)), m(W0[i])]);
      fine.push(W0.slice(1, -1).map((q) => m(lerp3(W0[0], q, 0.82))));
    }
    /* the wing tips: a hooked lappet on each upper wing and a trailing tail on each lower one */
    L.push([m([56, 48, 0]), m([64, 58, 0]), m([70, 52, 0]), m([66, 34, 0])]);
    L.push([m([30, -50, 0]), m([34, -66, 0]), m([26, -74, 0]), m([22, -62, 0]), m([16, -44, 0])]);
  }
  /* eyespots: rings around each armour block */
  for (const e of [
    [40, 24],
    [22, 38],
    [-22, 38],
    [-40, 24],
    [-34, -22],
    [-18, -36],
    [18, -36],
    [34, -22],
  ])
    spots.push(arcP(11, 0, 360, 16, 0, 0).map((q) => fold([q[0] + e[0], q[1] + e[1], 1])));
  /* the body: a furred thorax around the heart, a ringed abdomen, and feathered antennae */
  L.push(arcP(10, 0, 360, 14, 2, -1));
  for (let i = 0; i < 6; i++) {
    const y = -14 - i * 6.5,
      w = 8 - i * 1.1;
    L.push(arcP(w, 0, 360, 10, y, 0).map(([x, yy, z]): V3 => [x, y + (yy - y) * 0.45, z]));
  }
  for (const sd of [1, -1]) {
    const A: V3[] = [];
    for (let i = 0; i <= 8; i++) {
      const s = i / 8;
      A.push([sd * (3 + s * 16 + Math.sin(b.t * 2) * s * 2), 12 + s * 30, -s * 6]);
      if (i && i < 8)
        fine.push(
          [A[i], [A[i][0] + sd * 3, A[i][1] + 2.5, A[i][2]]],
          [A[i], [A[i][0] - sd * 1.5, A[i][1] + 3, A[i][2]]],
        );
    }
    L.push(A);
  }
  bLines(L, 0, C1, 1.9, 0.3, fade);
  bLines(fine, 0, C1, 1.1, 0.15, fade * 0.8);
  bLines(spots, 0, C2, 1.5, 0.6, fade);
}

/* ---------- Gyre: an orrery of three gimbals around a burning sun ---------- */
function gyre(b: Boss, fade: number) {
  const C1 = look.col,
    C2 = look.core,
    L: V3[][] = [],
    fine: V3[][] = [],
    sun: V3[][] = [];
  for (let k = 0; k < 3; k++) {
    const R: V3[] = [],
      R2: V3[] = [];
    for (let i = 0; i <= 48; i++) {
      const th = (i / 48) * 6.283;
      R.push(gyrePt(k, th, b));
      R2.push(gyrePt(k, th, b, GYRE_R[k] - 2.5));
    }
    L.push(R);
    fine.push(R2);
    /* engraved ticks, and a planet riding opposite the armour */
    for (let i = 0; i < 24; i++) {
      const th = (i / 24) * 6.283;
      fine.push([gyrePt(k, th, b), gyrePt(k, th, b, GYRE_R[k] + (i % 6 ? 2 : 5))]);
    }
    const pl = gyrePt(k, gyreTh(k * 3, b) + Math.PI / 3, b);
    L.push(
      diam(pl[0], pl[1], pl[2], 3.2),
      arcP(4.5, 0, 360, 10, 0, 0).map((q) => add(pl, [q[0], q[1] * 0.3, 0])),
    );
  }
  /* the fixed outer dial: notches and four long pointers */
  const dial: V3[] = [];
  for (let i = 0; i <= 60; i++) {
    const a = (i / 60) * 6.283 + b.rot * 0.2,
      r = i % 5 ? 51 : 54;
    dial.push([Math.cos(a) * r, Math.sin(a) * r, 6]);
  }
  L.push(dial);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4 + b.rot * 0.2;
    L.push([
      [Math.cos(a - 0.06) * 51, Math.sin(a - 0.06) * 51, 6],
      [Math.cos(a) * 64, Math.sin(a) * 64, 6],
      [Math.cos(a + 0.06) * 51, Math.sin(a + 0.06) * 51, 6],
    ]);
  }
  /* the sun's rays turn around the core */
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.283 + b.t * (S.calm ? 0 : 0.5),
      r = i % 2 ? 15 : 19;
    sun.push([
      [Math.cos(a - 0.12) * 10, Math.sin(a - 0.12) * 10, -1],
      [Math.cos(a) * r, Math.sin(a) * r, -1],
      [Math.cos(a + 0.12) * 10, Math.sin(a + 0.12) * 10, -1],
    ]);
  }
  bLines(L, 0, C1, 1.8, 0.35, fade);
  bLines(fine, 0, C1, 1, 0.15, fade * 0.75);
  bLines(sun, 0, C2, 1.6, 0.6, fade * (0.6 + b.open * 0.4));
}

/** draw a newer boss's body; false for the four original bosses, which boss.ts draws itself */
export function newBossExtras(b: Boss, fade: number): boolean {
  if (b.kind === 'hydra') hydra(b, fade);
  else if (b.kind === 'kraken') kraken(b, fade);
  else if (b.kind === 'vesper') vesper(b, fade);
  else if (b.kind === 'gyre') gyre(b, fade);
  else return false;
  return true;
}
