/* Bosses: Bastion (from the boss-1 concept), Maw, Widow and Reaper, one per sector colour.
   From sector 5 they return bigger and nastier as Prime, then Omega. Each flies backwards down the rail ahead of you. */
import { H, W } from '../config';
import { announce } from '../dom';
import { crunch, tone } from '../audio/sfx';
import { boom, popText } from '../render/fx';
import { X, Y } from '../level/track';
import { P } from '../settings';
import { G, mode } from '../state';
import type { Boss, BossDef, BossKind, BossSeg, Target, V3 } from '../types';
import { makePu, shootAt } from './combat';
import { clear } from '../ui/menu';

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
const BORDER: BossKind[] = ['bastion', 'maw', 'widow', 'reaper'];

export const coreOpen = () => !!G.boss && G.boss.open > 0.6;

export function startBoss() {
  const n = G.sector,
    kind = BORDER[(n - 1) % 4],
    def = BDEF[kind],
    loop = Math.floor((n - 1) / 4);
  look.col = def.col;
  look.core = def.core;
  look.name = def.name + (loop === 1 ? ' Prime' : loop > 1 ? ' Omega' : '');
  const shp = Math.round((8 + n * 2) * Math.min(1, 7 / def.n));
  const segs: BossSeg[] = Array.from({ length: def.n }, (_, i) => ({
    seg: 1,
    i,
    a: (def.ang(i) * Math.PI) / 180,
    hp: shp,
    hit: 0,
    sx: null,
  }));
  const core = { core: 1 as const, hp: 30 + n * 10, max: 30 + n * 10, hit: 0, sx: null };
  const b: Boss = {
    kind,
    def,
    loop,
    S: Math.min(1.45, 1 + 0.15 * loop),
    phase: 'in',
    t: 0,
    d: 210,
    z: G.z + 210,
    ox: 0,
    oy: 0,
    bank: 0,
    lg: 0,
    open: 0,
    rot: 0,
    rot2: 0,
    fireT: 2.5,
    minT: 7,
    wasOpen: 0,
    dieT: 0,
    nextBoom: 0,
    emit: 0,
    segs,
    core,
    total: segs.reduce((s, g) => s + g.hp, 0) + core.max,
  };
  G.boss = b;
  G.en = G.en.filter((e) => e.type === 'pu');
  G.wi = G.L.waves.length;
  G.shield = Math.min(5, G.shield + 1);
  popText(W / 2, H * 0.16, 'Warning: ' + look.name, look.col, 2.4);
  announce(
    `Warning. ${look.name} is ahead: ${def.intro}. Shoot off its armour blocks, then hit the core whenever it opens.`,
  );
  tone(220, 220, 0.5, 'square', 0.06);
  tone(165, 165, 0.5, 'square', 0.06, 0.55);
  tone(220, 220, 0.5, 'square', 0.06, 1.1);
}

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
export function bossLeft() {
  const b = G.boss!;
  return b.segs.reduce((s, g) => s + (g.gone ? 0 : Math.max(0, g.hp)), 0) + Math.max(0, b.core.hp);
}

export function bossStep(dt: number, rdt: number) {
  const b = G.boss!;
  b.t += dt;
  /* every 11 seconds it lunges in close */
  const cyc = b.t % 11,
    lunge = b.phase === 'fight' && cyc > 8 && cyc < 9.8 ? 1 : 0;
  b.lg += (lunge - b.lg) * Math.min(1, dt * 1.6);
  const want = (60 + Math.sin(b.t * 0.5) * 10 - b.lg * 26) * b.def.dist * (b.S || 1);
  if (b.phase === 'in') {
    b.d = Math.max(want, b.d - 45 * dt);
    if (b.d <= want + 0.5) {
      b.phase = 'fight';
      b.t = 0;
      popText(W / 2, H * 0.24, 'Shoot the armour blocks', look.col, 2.6);
      popText(W / 2, H * 0.24 + 22, 'then hit the core when it opens', look.core, 2.6);
    }
  } else b.d += (want - b.d) * Math.min(1, dt * 2);
  b.z = G.z + b.d;
  /* bosses ride above the centre line so their lower armour stays clear of your cannons */
  const ox = Math.sin(b.t * 0.7) * 7,
    oy = 7 * b.def.dist * (b.S || 1) + Math.sin(b.t * 1.1) * 3;
  b.bank = Math.max(-0.35, Math.min(0.35, ((ox - b.ox) / Math.max(dt, 1e-3)) * 0.04));
  b.ox = ox;
  b.oy = oy;
  G.arena += (0.35 - G.arena) * Math.min(1, rdt * 1.5);
  b.rot += dt * 0.12;
  b.rot2 -= dt * 0.35;
  b.tip = (b.tip || 0) - rdt;
  for (const g of [...b.segs, b.core] as Target[]) {
    g.hit = Math.max(0, g.hit - dt);
    g.fl = Math.max(0, (g.fl || 0) - rdt);
    g.flc = (g.flc || 0) - rdt;
  }
  if (b.phase === 'fight') {
    const alive = b.segs.filter((g) => !g.gone),
      bare = !alive.length,
      w = bare || b.t % 5.5 > 2.5 ? 1 : 0;
    b.open += (w - b.open) * Math.min(1, dt * 5);
    if (w && !b.wasOpen && b.core.sx != null) {
      popText(b.core.sx, b.core.sy! - b.core.sr! - 14, 'Core exposed', look.core);
      tone(880, 1320, 0.15, 'triangle', 0.07);
    }
    b.wasOpen = w;
    b.fireT -= dt;
    if (b.fireT <= 0) {
      b.fireT = Math.max(1.6, 2.8 - G.sector * 0.1) * (0.85 + Math.random() * 0.3);
      b.fireT *= Math.pow(0.88, b.loop) * (b.kind === 'reaper' ? 0.85 : 1);
      const rot = b.rot * b.def.spin,
        from = (g: BossSeg) => {
          const p = segPos(g, b, 21.5);
          return bWorld(p[0], p[1], -3, rot);
        };
      if (b.kind === 'maw' && (bare || b.open > 0.6)) {
        /* fire from the throat */
        const c = bWorld(0, 0, -6, 0);
        for (const sp of bare ? [-12, -6, 0, 6, 12] : [-8, 0, 8]) shootAt(c, sp, 2.9, 2.2);
      } else if (bare) {
        const c = bWorld(0, 0, -4, 0);
        const sps = b.kind === 'widow' ? [-15, -9, -3, 3, 9, 15] : [-6, 0, 6];
        for (const sp of sps) shootAt(c, sp, 2.8, 2.5);
      } else if (b.kind === 'widow') {
        /* from the claw tips */
        for (let i = 0; i < 2; i++) {
          const L = Math.floor(Math.random() * 8),
            a = ((22.5 + 45 * L) * Math.PI) / 180 + b.rot * 0.5;
          shootAt(bWorld(Math.cos(a) * 58, Math.sin(a) * 58, -22, 0), (Math.random() - 0.5) * 6, 2.6, 3.5);
        }
      } else if (b.kind === 'reaper') {
        /* spiralling round the blades */
        for (let i = 0; i < 3; i++) {
          const g = alive[b.emit++ % alive.length];
          shootAt(from(g), (i - 1) * 5, 2.8, 3.5);
        }
      } else {
        const g = alive[Math.floor(Math.random() * alive.length)],
          m = from(g);
        shootAt(m, 0, 2.7, 4);
        if (G.sector > 2) shootAt(m, (Math.random() - 0.5) * 8, 3, 4);
      }
    }
    /* dart ships launch once half the armour is gone */
    if (alive.length <= Math.floor(b.def.n / 2)) b.minT -= dt;
    if (b.minT <= 0) {
      b.minT = Math.max(8, 12 - G.sector * 0.4);
      for (const s of [-1, 1])
        G.en.push({
          type: 'imp',
          z: b.z - 4,
          ox: b.ox + s * 30,
          oy: b.oy,
          bx: b.ox + s * 30,
          by: b.oy,
          hp: 1,
          t: Math.random() * 6,
          ph: 0,
          fire: 99,
          hold: 0,
          life: 0,
          hit: 0,
        });
    }
  } else if (b.phase === 'die') {
    /* a chain of explosions, spaced so there are never more than 3 flashes a second */
    b.dieT -= rdt;
    b.nextBoom -= rdt;
    b.open = Math.min(1, b.open + rdt * 3);
    if (b.nextBoom <= 0 && b.dieT > 0.3 && b.core.sx != null) {
      b.nextBoom = 0.34;
      const a = Math.random() * 6.283,
        d = Math.random() * b.core.sr! * 3.2;
      boom(
        b.core.sx + Math.cos(a) * d,
        b.core.sy! + Math.sin(a) * d,
        40,
        [look.col, look.core, '#ff9a2e'][Math.floor(Math.random() * 3)],
        true,
      );
      crunch(0.3, 0.6, 900);
    }
    if (b.dieT <= 0) {
      if (b.core.sx != null) {
        boom(b.core.sx, b.core.sy!, 60, look.core, true);
        boom(b.core.sx, b.core.sy!, 60, look.col, true);
        G.fx.push({ k: 'ring', x: b.core.sx, y: b.core.sy!, r: 30, gr: 900, col: look.core, t: 0, life: 0.7 });
      }
      crunch(0.5, 1.2, 600);
      tone(80, 25, 1.2, 'sine', 0.35);
      G.boss = null;
      G.bul = [];
      clear();
    }
  }
}

/** the "imboring" cheat: jump to this sector's boss */
export function skipToBoss() {
  if (mode !== 'play' || G.boss) return;
  G.z = Math.max(G.z, G.L.len);
  G.wi = G.L.waves.length;
  G.en = G.en.filter((e) => e.type === 'pu');
  G.bul = [];
  popText(W / 2, H * 0.3, 'Fine. Boss time.', P()[0]);
  tone(300, 900, 0.3, 'square', 0.06);
}

/** an armour block or the core was destroyed */
export function bossHit(o: Target) {
  const b = G.boss!;
  if (o.seg) {
    const g = o as BossSeg,
      got = 500;
    G.score += got;
    const kinds = [
      'shield',
      'rapid',
      'shield',
      'nova',
      'shield',
      'spread',
      'shield',
      'rapid',
      'spread',
      'shield',
    ] as const;
    G.en.push(makePu(b.z - 2, b.ox + Math.cos(g.a) * 18, b.oy + Math.sin(g.a) * 12, kinds[g.i % 10]));
    boom(o.sx!, o.sy!, 48, look.col, true);
    popText(o.sx!, o.sy! - 30, '+' + got, '#fff3e6');
    crunch(0.35, 0.7, 800);
    tone(120, 40, 0.4, 'sine', 0.2);
    const left = b.segs.filter((s) => !s.gone).length;
    announce(left ? `Armour block down. ${left} left.` : 'Armour stripped. The core is open for good.');
    return;
  }
  const got = 3000 * G.sector;
  G.score += got;
  popText(o.sx!, o.sy! - 60, '+' + got, look.core);
  b.phase = 'die';
  b.dieT = 2.2;
  b.nextBoom = 0;
  G.bul = [];
  announce(`${look.name} destroyed.`);
}
