/* The Leviathan's entrance. Out on the open sea a huge shadow runs in under the water ahead of you, its wake spreading behind it. Then it breaches:
   bow first in a burst of spray, water streaming off its hull, and up on its turbines to where it hovers, side on to you. The fight starts from exactly
   there. (It uses the same place in the game as the Widow's walk in, game/widowFar.ts: one boss, one sector.) */
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { isOcean } from '../level/ocean';
import { spdOf } from '../level/rules';
import { dX, X, Y } from '../level/track';
import { S as PS } from '../settings';
import { G } from '../state';
import type { Boss, BossSeg } from '../types';
import { radio } from '../ui/radio';
import { WATER } from './eel';
import { armsOf, BDEF, bossLoop, LEV_MSL, waterAt } from './bossShape';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  ease = (t: number) => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t)),
  /** how many seconds before the end its shadow is first seen, how far past the end it's fought, and how much further ahead of you it keeps, and to the side,
      as it runs in */
  SEEN = 13,
  OFF = 255,
  LEAD = 110,
  SIDE = 90,
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  /** how far below its hover it starts (boss units), and how much of the way in it breaks the surface, and is clear of it */
  DEEP = 36,
  BREAK = 0.42,
  CLEAR = 0.84,
  /** how much of its tower is still under then: the height on it the water comes to (boss units) */
  FIN = 13.5,
  /** where along its hull the water bursts as it comes up, how far through the breach, and how much */
  BURST = [[-52, 0.2, 1.3], [-20, 0.35, 1], [20, 0.52, 0.9], [48, 0.7, 0.7]];

export const isLev = isOcean;
/** how high it hovers over the rail at the start of its fight (as in boss.ts) */
const hover = (S: number) => 7 * BDEF.leviathan.dist * S + 6 * (S - 1);

export function levOf(loop: number): Boss {
  const def = BDEF.leviathan;
  return {
    kind: 'leviathan', def, loop, S: Math.min(1.45, 1 + 0.15 * loop) * (def.sz ?? 1), phase: 'in', t: 0, d: 0, z: 0, ox: 0, oy: 0, bank: 0, lg: 0, open: 0, rot: 0, rot2: 0, fireT: 9, minT: 9, wasOpen: 0, dieT: 0, nextBoom: 0, emit: 0,
    segs: Array.from({ length: armsOf('leviathan', loop) }, (_, i): BossSeg => ({ seg: 1, i, a: 0, hp: 1, hit: 0, sx: null })),
    core: { core: 1, hp: 1, max: 1, hit: 0, sx: null },
    total: 1, yaw: 0, dv: 'under', dvT: 0, sink: DEEP, msE: 0, spl: [],
  };
}

export function stepLev(dt: number, on: boolean, clear: () => boolean) {
  const v = spdOf(G.sector),
    end = G.L.len,
    /* (where it's fought, past the end; whatever holds you up, it's never nearer than that) */
    mid = Math.max(end, G.z) + OFF;
  if (!G.wid) {
    if (!on || G.z < end - v * SEEN || !clear()) return;
    const late = (end - G.z) / v < 5;
    G.wid = { b: levOf(bossLoop(G.sector)), t: 0, z0: late ? G.z - v * 9 : G.z, side: Math.random() < 0.5 ? -1 : 1 };
    if (!late) {
      radio('copilot', 'There’s something under the water. Something huge!', 'That’s a tower cutting through the water. There’s a whole ship under it!');
      announce('Ahead, a huge shadow is moving under the sea. A tower cuts through the water, with a wake spreading behind it.');
      tone(38, 30, 1.8, 'sine', 0.12);
    }
  }
  const o = G.wid,
    b = o.b,
    S = b.S || 1,
    u = clamp((G.z - o.z0) / Math.max(1, end - v * 1.5 - o.z0), 0, 1),
    /* (it runs along ahead of you, as fast as you're going, and slows to a stop as it climbs) */
    rem = Math.max(0, end - G.z),
    from = (r: number) => (r * r) / (r + LEAD),
    left = from(rem),
    k = clamp((u - BREAK) / (CLEAR - BREAK), 0, 1),
    was = o.next ?? 0,
    past = (x: number) => was < x && k >= x;
  o.next = k;
  o.t += dt;
  b.t += dt;
  const z = mid - left,
    x = X(z) + o.side * SIDE * (1 - u) ** 1.5,
    was2 = b.at,
    go = was2 && Math.hypot(x - was2[0], z - was2[1]) > 0.02 ? Math.atan2(was2[0] - x, was2[1] - z) : (o.go ?? Math.PI),
    /* under water it goes the way it points; as it comes up it swings round, side on to you, its bow a little your way */
    side = Math.atan(dX(end)) + o.side * (Math.PI / 2 - 0.25),
    turn = ease((u - BREAK) / (0.93 - BREAK));
  o.go = go;
  b.yaw = wrap(go + wrap(side - go) * turn);
  b.at = [x, z];
  b.z = b.at[1];
  b.ox = b.at[0] - X(b.z);
  b.d = b.z - G.z;
  b.hgt = hover(S);
  /* first only its shadow; then the top of its tower cuts through the surface like a fin; then all of it */
  const fin = (b.hgt - WATER) / S + FIN,
    up = ease((u - 0.1) / 0.14);
  b.sink = (DEEP + 8 + (fin - DEEP - 8) * up) * (1 - ease(k));
  b.pitch = 0.42 * Math.sin(k * Math.PI) * (1 - k * 0.3);
  b.oy = Y(Math.min(end, mid)) + b.hgt - b.sink * S - Y(b.z);
  const dv = k <= 0 ? (up > 0 ? 'down' : 'under') : k < 1 ? 'rise' : 'up';
  b.dvT = dv === b.dv ? (b.dvT ?? 0) + dt : 0;
  b.dv = dv;
  /* (its missile turrets rise out of their sponsons once it's clear) */
  b.msE = clamp((u - CLEAR) / 0.12, 0, 1);
  for (const i of LEV_MSL) if (b.segs[i]) b.segs[i].hide = b.msE < 0.3 ? 1 : 0;
  for (const p of b.spl!) p.t += dt;
  b.spl = b.spl!.filter((p) => p.t < 3);
  for (const [lz, at, big] of BURST) {
    if (!past(at)) continue;
    const x = b.at[0] + Math.sin(b.yaw) * lz * S,
      z = b.at[1] + Math.cos(b.yaw) * lz * S;
    b.spl.push({ p: [x - X(b.z) - b.ox, 0, z - b.z], t: 0, big, w: [x, waterAt(z), z] });
    crunch(0.25 * big, 0.5 + big * 0.4, 500);
    if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.16 * big);
  }
  if (past(0.02)) tone(60, 160, 1.6, 'sawtooth', 0.06);
  if (past(0.2)) {
    radio('copilot', 'It’s coming up!', 'That’s no shadow. That’s the Leviathan!');
    announce('The Leviathan bursts up out of the sea and climbs into the air.');
  }
}
