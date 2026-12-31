/* The Ice caves' ice. Stalactites hang from the caverns' roofs: shoot one and it drops point first on whatever is under it. Stalagmites stand up out
   of the floor, one after another across your way: steer round them, roll, or shoot them down. And in the last tunnel the roof gives way: you're
   carried along faster while lumps of it come down ahead of you. Drawn by render/caves.ts. */
import { mark } from './goals';
import { crunch, tone } from '../audio/sfx';
import { H, W } from '../config';
import { announce } from '../dom';
import { grand, ROOF, ROOF_T } from '../level/caves';
import { biomeAt, X, Y } from '../level/track';
import { boom, popText } from '../render/fx';
import { S } from '../settings';
import { G, mode } from '../state';
import type { CaveBit, CaveIce, V3 } from '../types';
import { hint } from '../ui/hints';
import { radio } from '../ui/radio';
import { hurt, kill, live } from './combat';
import { isGround } from './groundShape';

const HP = { tite: 3, mite: 9, rock: 4 },
  GRAV = 30,
  CRUSH = 10,
  FLOOR = -5,
  /** (a lump no bigger than this just bounces off you) */
  SMALL = 0.5;
/** how wide a stalagmite is at its foot, how big a lump of the roof is, and where those come to rest */
export const FOOT = 3.1,
  LUMP = 3.4,
  REST = -3;

/** the roof over (x across, z along), above the rail */
export const roofAt = (x: number, z: number) => (biomeAt(z) === 'grot' ? ROOF * grand(z) * Math.sqrt(Math.max(0.2, 1 - (x / (50 * grand(z))) ** 2)) : ROOF_T);
/** how far it has to fall */
const drop = (q: CaveIce) => (q.k === 'rock' ? ROOF_T - REST : roofAt(q.x, q.z) - q.h * 0.75 - FLOOR);
const bitOf = (q: CaveIce) => (q.bit ??= { ct: 1, kind: 'ice', x: q.x, y: 0, z: q.z, hp: HP[q.k], max: HP[q.k], hit: 0, t: 0, sx: null, cave: q });
/** where its middle is, as an offset from the rail */
export const middle = (q: CaveIce): number =>
  q.k === 'mite' ? Math.min(0, FLOOR + q.h * 0.5) : q.k === 'rock' ? ROOF_T - (q.dy ?? 0) : roofAt(q.x, q.z) - q.h * 0.5 - (q.dy ?? 0);
export const caveTargets = (): CaveBit[] => (G.L.cav?.ice ?? []).flatMap((q) => (q.bit && !q.bit.gone && q.bit.sx != null ? [q.bit] : []));

/** the stalagmite or fallen lump you have to get round next, if you're nearly at one */
export function caveWay(): CaveIce | null {
  if (!G.L.cav || G.af || G.cave || G.boss || mode !== 'play') return null;
  return G.L.cav.ice.find((q) => !q.bit?.gone && !q.past && (q.way || (q.k === 'rock' && q.fall != null)) && q.z - G.z > -2 && q.z - G.z < G.v * (q.k === 'rock' ? 2.75 : 1.7) && q.s > SMALL && Math.abs(q.x) < 5.5) ?? null;
}

/** it goes to pieces, which tumble down and lie there */
const crumble = (q: CaveIce, land = false) => {
  q.crum ??= { t: 0, dy: q.dy ?? 0, land };
};
/** how many pieces it breaks into */
export const CHUNKS = 15;
/** where piece i has got to, from the middle of the track at its place; r: how big it is; a: how far it has turned */
export function chunkAt(q: CaveIce, i: number): { p: V3; r: number; a: number } {
  const c = q.crum!,
    n = (k: number) => {
      const s = Math.sin((i + 1) * 91.7 + k * 47.3 + q.a * 13.1) * 43758.5;
      return s - Math.floor(s);
    },
    rock = q.k === 'rock',
    /* how far along the spike it was, from its root */
    u = rock ? n(1) : ((i + 0.5) / CHUNKS) ** 0.8,
    wide = rock ? LUMP * q.s : (q.k === 'mite' ? FOOT : 2.7) * q.s * (1 - u * 0.85),
    r = rock ? (0.7 + n(2) * 0.9) * q.s : Math.max(0.45, wide * (0.5 + n(2) * 0.3)),
    ang = n(3) * 6.283,
    from = rock ? ROOF_T - c.dy + (n(1) - 0.5) * LUMP * 1.4 : q.k === 'mite' ? FLOOR + q.h * u : roofAt(q.x, q.z) + 2 - c.dy - q.h * u,
    rest = (rock ? REST : FLOOR) + r * 0.45,
    y0 = Math.max(rest, from),
    /* broken on the floor, it gives way from the tip up; shot, from where the pieces are loosest */
    t = Math.max(0, c.t - (c.land ? (1 - u) * 0.3 : q.k === 'mite' ? (1 - u) * 0.22 : n(4) * 0.14)),
    fall = Math.sqrt((2 * (y0 - rest)) / GRAV),
    /* (one small bounce, then it slides to a stop) */
    after = Math.max(0, t - fall),
    hop = Math.min(0.42, 0.1 + 0.05 * Math.sqrt(y0 - rest)),
    y = t < fall ? y0 - (GRAV * t * t) / 2 : rest + (after < hop ? (GRAV * after * (hop - after)) / 2 : 0),
    out = wide * 0.45 * n(5) + (2.5 + n(6) * 6) * (1 - Math.exp(-Math.min(t, fall + 0.8) * 1.6)),
    turn = Math.min(t, fall + hop);
  return { p: [q.x + Math.cos(ang) * out, y, Math.sin(ang) * out], r, a: n(7) * 6 + (S.calm ? 0 : turn * (2 + n(8) * 4)) };
}

/** shot through: a stalactite comes down, anything else goes to pieces */
export function caveDown(b: CaveBit) {
  const q = b.cave,
    x = b.sx ?? W / 2,
    y = b.sy ?? H / 2;
  if (q.k === 'tite' && q.fall == null) {
    q.fall = 0;
    q.dy = 0;
    b.hp = 2;
    /* (too close to get clear of: it comes down behind you) */
    q.safe = q.z - G.z < G.v * 0.6;
    G.score += 100;
    popText(x, y - 12, '+100', '#fff3e6');
    crunch(0.5, 0.6, 1500);
    tone(1900, 700, 0.3, 'triangle', 0.05);
    return;
  }
  b.gone = 1;
  b.hp = 0;
  G.score += 75;
  popText(x, y - 12, '+75', '#fff3e6');
  crumble(q);
  crunch(0.6, 0.9, 1100);
}

/** a falling stalactite goes through whatever is below it */
function spear(q: CaveIce, b: CaveBit) {
  for (const e of G.en) {
    const drives = isGround(e.type);
    if (e.type === 'pu' || !live(e) || Math.abs(e.z - q.z) > (drives ? 10 : 7) || Math.abs(e.ox - q.x) > 6 || Math.abs(e.oy - b.y) > 7) continue;
    if ((q.struck = (q.struck ?? 0) + 1) > 2) return;
    e.hp -= CRUSH;
    e.hit = 0.2;
    popText(e.sx, e.sy - 26, 'Speared!', '#c9c6ff', 1.2);
    crunch(0.5, 0.6, 700);
    mark('spear');
    if (e.hp <= 0) kill(e);
  }
}
function struck(q: CaveIce, say: string) {
  q.bit!.gone = 1;
  crumble(q);
  boom(W / 2, H / 2, 46, '#a9a4ff', true);
  crunch(0.8, 0.8, 1100);
  if (G.inv > 0 || G.pw.inv > 0) return;
  if (!S.calm) G.shake = Math.max(G.shake, 0.35);
  announce(say);
  hurt();
}

/** the last tunnel comes down round you: how fast you're carried through it */
export const caveRush = () => (G.L.cav && !G.boss && G.z > G.L.cav.z0 && G.z < G.L.cav.z1 ? 1.22 : 1);

export function stepCaves(dt: number, on: boolean) {
  const V = G.L.cav;
  if (!V) return;
  const v = Math.max(1, G.v);
  if (on && !G.boss) {
    if (!V.say && G.z > V.z0 - v * 0.6 && G.z < V.z1) {
      V.say = 1;
      radio('copilot', 'The roof’s coming down! Go, go!', 'Steer clear of the ice, or blast it. Don’t stop!');
      announce('Cave-in. Ice is falling across the tunnel ahead. Steer round it, roll, or shoot it.');
      crunch(0.9, 2, 260);
      tone(46, 26, 2.6, 'sawtooth', 0.12);
    }
    if (V.say === 1 && G.z > V.z1) {
      V.say = 2;
      mark('caveOut');
      popText(W / 2, H * 0.24, 'You made it out', '#c9c6ff', 2);
      announce('You’re clear of the cave-in.');
      crunch(1, 2.2, 200);
      G.score += 1000;
    }
    /* (it groans and shakes all the way) */
    V.next = (V.next ?? 0) - dt;
    if (V.say === 1 && V.next <= 0) {
      V.next = 0.7;
      crunch(0.3, 0.7, 240);
      if (!S.calm) G.shake = Math.max(G.shake, 0.12);
    }
  }
  for (const q of V.ice) {
    const dz = q.z - G.z,
      b = bitOf(q);
    if (dz > 270 || dz < -20) {
      b.sx = null;
      continue;
    }
    b.hit = Math.max(0, b.hit - dt);
    if (q.crum) q.crum.t += dt;
    b.y = middle(q);
    if (dz < 1) b.sx = null;
    if (q.way && on && dz < v * 2.2 && dz > 0)
      hint('mite', 'Aim to the side the arrow shows and hold to steer round the ice, or shoot it', 'Hold the side of the screen the arrow shows to steer round the ice, or shoot it', () => Math.abs(G.lean ?? 0) > 0.5);
    if (q.k === 'rock' && q.fall == null && on && dz < v * 2.9 && dz > 0) {
      q.fall = 0;
      q.dy = 0;
      tone(200, 60, 0.4, 'sawtooth', 0.05);
    }
    if (q.fall != null && !q.down) {
      q.fall += dt;
      const far = drop(q);
      q.dy = Math.min(far, (GRAV * q.fall * q.fall) / 2);
      b.y = middle(q);
      if (q.k === 'tite' && on) {
        spear(q, b);
        if (!b.gone && !q.safe && Math.abs(dz) < 2.5 && Math.abs(q.x - (G.off || 0)) < 3 && Math.abs(b.y - (G.lift || 0)) < q.h * 0.5) struck(q, 'A falling icicle hit you.');
      }
      if (q.dy >= far) {
        q.down = 1;
        if (!S.calm && q.k === 'rock') G.shake = Math.max(G.shake, 0.15);
        if (q.k === 'tite') {
          if (!b.gone) {
            b.gone = 1;
            crumble(q, true);
            crunch(0.8, 1.1, 700);
            if (!S.calm && dz < 90) G.shake = Math.max(G.shake, 0.12);
          }
        } else crunch(0.4, 0.4, 500);
      }
    }
    /* flown into it */
    if (on && !G.boss && !b.gone && !q.past && dz < 1.2 && (q.way || (q.k === 'rock' && q.s > SMALL))) {
      q.past = 1;
      const x = (G.off || 0) + (G.lean || 0) * 4.5;
      if (Math.abs(q.x - x) < (q.k === 'rock' ? LUMP * q.s : FOOT * 0.55) + 1.1) struck(q, 'You flew into the ice.');
    }
  }
}
/** where a piece of ice is rooted: a stalactite's on the roof, a stalagmite's on the floor */
export const rootOf = (q: CaveIce): V3 => [X(q.z) + q.x, Y(q.z) + (q.k === 'mite' ? FLOOR - 0.6 : q.k === 'rock' ? ROOF_T - (q.dy ?? 0) : roofAt(q.x, q.z) + 2 - (q.dy ?? 0)), q.z];
