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
};
/** boss order by sector: sector n gets BORDER[(n - 1) % 4], as Prime from sector 5 and Omega from 9 */
export const BORDER: BossKind[] = ['bastion', 'maw', 'widow', 'reaper'];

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
/** the Maw's armour rides on its jaws, which open and close */
export function segOff(g: BossSeg, b: Boss): [number, number] {
  if (b.kind !== 'maw') return [0, 0];
  const o = 4 + b.open * 12 + Math.sin(b.t * 9) * (1 - b.open) * 1.2;
  return [0, g.i < 4 ? o : -o];
}
export function segPos(g: BossSeg, b: Boss, r0: number): [number, number] {
  const rs = b.def.rs,
    o = segOff(g, b);
  return [Math.cos(g.a) * r0 * rs + o[0], Math.sin(g.a) * r0 * rs + o[1]];
}
