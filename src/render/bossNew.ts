/* The newer bosses' bodies: the Vesper and Gyre. Their armour blocks and core are drawn with
   everyone else's in boss.ts; this draws what they are attached to. */
import { GYRE_R, gyrePt, gyreTh, look, vesperFold } from '../game/bossShape';
import { S } from '../settings';
import type { Boss, V3 } from '../types';
import { arcP, bLines, diam } from './bossKit';
import { milExtras } from './bossMil';

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const lerp3 = (a: V3, b: V3, t: number): V3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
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
  if (b.kind === 'vesper') vesper(b, fade);
  else if (b.kind === 'gyre') gyre(b, fade);
  else if (!milExtras(b, fade)) return false;
  return true;
}
