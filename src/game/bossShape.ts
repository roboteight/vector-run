/* Boss definitions and geometry, kept apart from the boss's behaviour so the renderer (and the enemy
   viewer, bestiary.html) can draw a boss without pulling in the game's menus and HUD. */
import { X, Y } from '../level/track';
import { G } from '../state';
import type { Boss, BossDef, BossKind, BossSeg, V3 } from '../types';

/** the current boss's colours and display name */
export const look = { col: '#ff3d7f', core: '#ffe9a8', name: 'Bastion' };

export const BDEF: Record<BossKind, BossDef> = {
  bastion: {
    dist: 1,
    name: 'Bastion',
    col: '#ff3d7f',
    core: '#ffe9a8',
    n: 6,
    ang: (i) => i * 60 + 30,
    rs: 1,
    spin: 1,
    intro: 'a ring fortress',
  },
  maw: {
    dist: 1.35,
    name: 'Maw',
    col: '#b6ff3d',
    core: '#ff3030',
    n: 8,
    ang: (i) => [40, 75, 105, 140, 220, 255, 285, 320][i],
    rs: 0.85,
    spin: 0,
    intro: 'a fanged head whose jaws open to bare its throat',
  },
  widow: {
    dist: 1.25,
    name: 'Widow',
    col: '#c04dff',
    core: '#ff2a4a',
    n: 8,
    ang: (i) => 22.5 + 45 * i,
    rs: 0.7,
    spin: 0.5,
    intro: 'an eight-legged hunter that reaches for you',
  },
  reaper: {
    dist: 1.45,
    name: 'Reaper',
    col: '#ff1f3d',
    core: '#ffffff',
    n: 10,
    ang: (i) => i * 36,
    rs: 1.15,
    spin: 1,
    intro: 'a horned crown of spinning blades around a single eye',
  },
  hydra: {
    dist: 1.55,
    name: 'Hydra',
    col: '#2dff9e',
    core: '#ff8a3d',
    n: 6,
    ang: (i) => [132, 132, 90, 90, 48, 48][i],
    rs: 1,
    spin: 0,
    intro: 'a three-headed serpent, its armour on the necks and heads',
  },
  kraken: {
    dist: 1.6,
    name: 'Kraken',
    col: '#4d8dff',
    core: '#ffb03d',
    n: 8,
    ang: (i) => 22.5 + 45 * i,
    rs: 1.25,
    spin: 0.3,
    intro: 'a giant jellyfish whose tentacles lash and spray fire',
  },
  vesper: {
    dist: 1.6,
    name: 'Vesper',
    col: '#ffb43d',
    core: '#ff3dd0',
    n: 8,
    ang: (i) => [30, 60, 120, 150, 210, 240, 300, 330][i],
    rs: 1,
    spin: 0,
    intro: 'a giant moth that folds its wings over its heart and spreads them to strike',
  },
  gyre: {
    dist: 1.8,
    name: 'Gyre',
    col: '#ffd84d',
    core: '#ff3355',
    n: 9,
    ang: (i) => i * 40,
    rs: 1,
    spin: 0,
    intro: 'an orrery of three gimbal rings turning on different axes around a burning sun',
  },
};
/** boss order by sector: sector n gets BORDER[(n - 1) % 8], each one new; they return as Prime from sector 9
    and Omega from 17 */
export const BORDER: BossKind[] = ['bastion', 'maw', 'widow', 'reaper', 'hydra', 'kraken', 'vesper', 'gyre'];
/** which version a sector's boss is: 0 the first meeting, 1 Prime, 2 Omega */
export const bossLoop = (sector: number) => Math.floor((sector - 1) / BORDER.length);

/** boss-local point → world, following the boss's weave, bank and size */
export function bWorld(lx: number, ly: number, lz: number, rot: number): V3 {
  const b = G.boss!,
    S = b.S || 1;
  lx *= S;
  ly *= S;
  lz *= S;
  rot += b.bank;
  const c = Math.cos(rot),
    s = Math.sin(rot);
  return [X(b.z) + b.ox + lx * c - ly * s, Y(b.z) + b.oy + lx * s + ly * c, b.z + lz];
}
/* ---------- the newer bosses' moving anatomy, shared by the renderer and the boss's guns ---------- */
/** a Hydra neck: its base on the body, and where the neck's middle and the head are now */
export function hydraNeck(j: number, b: Boss): { base: V3; mid: V3; head: V3; a: number } {
  const a = ((90 + (1 - j) * 42) * Math.PI) / 180 + Math.sin(b.t * 1.3 + j * 2.1) * 0.16,
    L = 34 + Math.sin(b.t * 0.9 + j) * 3,
    /* each head strikes toward you in turn, and all of them during a lunge */
    strike = Math.max(0, Math.sin(b.t * 1.7 - j * 2.1)) ** 6 * 14 + b.lg * 10,
    base: V3 = [(j - 1) * 12, 4, 0],
    head: V3 = [base[0] + Math.cos(a) * L, base[1] + Math.sin(a) * L, -strike],
    bend = Math.sin(b.t * 1.3 + j * 2.1 + 1) * 6;
  return {
    base,
    head,
    mid: [
      base[0] + Math.cos(a) * L * 0.5 - Math.sin(a) * bend,
      base[1] + Math.sin(a) * L * 0.5 + Math.cos(a) * bend,
      -strike * 0.4,
    ],
    a,
  };
}
/** the Kraken's bell pulses */
export const krakenPulse = (b: Boss) => 1 + Math.sin(b.t * 2.2) * 0.08;
/** a point on the rim of the Kraken's bell (seen slightly from below, so the rim is an ellipse) */
export const krakenRim = (a: number, b: Boss, k = 1): V3 => {
  const p = krakenPulse(b) * k;
  return [Math.cos(a) * 50 * p, -6 + Math.sin(a) * 3, Math.sin(a) * 16 * p];
};
/** how far the Vesper's wings are spread: folded over its heart while the core is shut, wide open to strike */
export const vesperSpread = (b: Boss) => 0.42 + 0.58 * b.open + Math.sin(b.t * 5) * 0.05;
/** the Vesper's eight eyespots, two on each wing, before the wings are folded */
const VEYE: V3[] = [
  [40, 24, 0],
  [22, 38, 0],
  [-22, 38, 0],
  [-40, 24, 0],
  [-34, -22, 0],
  [-18, -36, 0],
  [18, -36, 0],
  [34, -22, 0],
];
/** fold a point on the Vesper's wings: x pulls in and the wing tips swing toward you */
export function vesperFold(p: V3, b: Boss): V3 {
  const s = vesperSpread(b);
  return [p[0] * s, p[1], p[2] - (1 - s) * Math.abs(p[0]) * 0.75];
}
/** the Gyre's three gimbal rings: their radius, and a point at angle th on ring k as they turn */
export const GYRE_R = [27, 35, 43];
export function gyrePt(k: number, th: number, b: Boss, r = GYRE_R[k]): V3 {
  const x = Math.cos(th) * r,
    y = Math.sin(th) * r,
    p = b.t * (0.45 + k * 0.2) + k * 1.3;
  if (k === 0) return [x, y, 0];
  if (k === 1) return [x * Math.cos(p), y, x * Math.sin(p)];
  return [x, y * Math.cos(p), y * Math.sin(p)];
}
/** a Gyre armour block's angle on its ring */
export const gyreTh = (i: number, b: Boss) =>
  ((i % 3) * 2.094 + b.t * 0.35 * (1 + Math.floor(i / 3) * 0.4)) * (i % 2 ? -1 : 1);

/** where an armour block actually sits, as an offset from its place on the plain ring: the Maw's ride on its
    jaws, the Hydra's on its necks and heads, the Vesper's on its folding wings, the Gyre's on its gimbals */
export function segOff(g: BossSeg, b: Boss): V3 {
  const ring = (): V3 => [Math.cos(g.a) * 21.5 * b.def.rs, Math.sin(g.a) * 21.5 * b.def.rs, 0],
    to = (p: V3): V3 => {
      const r = ring();
      return [p[0] - r[0], p[1] - r[1], p[2]];
    };
  switch (b.kind) {
    case 'maw': {
      const o = 4 + b.open * 12 + Math.sin(b.t * 9) * (1 - b.open) * 1.2;
      return [0, g.i < 4 ? o : -o, 0];
    }
    case 'hydra': {
      const n = hydraNeck(Math.floor(g.i / 2), b);
      return to(g.i % 2 ? n.head : n.mid);
    }
    case 'kraken':
      /* the blocks ride the rim of the bell as it pulses */
      return to(krakenRim(g.a, b));
    case 'vesper':
      return to(vesperFold(VEYE[g.i], b));
    case 'gyre':
      return to(gyrePt(Math.floor(g.i / 3), gyreTh(g.i, b), b));
    default:
      return [0, 0, 0];
  }
}
export function segPos(g: BossSeg, b: Boss, r0: number): V3 {
  const rs = b.def.rs,
    o = segOff(g, b);
  return [Math.cos(g.a) * r0 * rs + o[0], Math.sin(g.a) * r0 * rs + o[1], o[2]];
}
