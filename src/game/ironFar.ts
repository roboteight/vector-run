/* The Ironclad's entrance. Over the last stretch of its sector a wall of dust crosses the horizon: it comes tearing in from one side, goes straight
   through an enemy gun post, swings round to face you and raises its big missile. The fight starts from exactly there, missile and all.
   (It uses the same place in the game as the Widow's walk in, game/widowFar.ts: one boss, one sector.) */
import { midTalk } from './story';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { spdOf } from '../level/rules';
import { groundAt, X, Y } from '../level/track';
import { S as PS } from '../settings';
import { G } from '../state';
import type { Boss, BossSeg, Tower, V2 } from '../types';
import { radio } from '../ui/radio';
import { armsOf, BDEF, BORDER, bossLoop } from './bossShape';
import { topple } from './tower';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  /** how many seconds before the end it's first seen, and how far past the end it's fought */
  SEEN = 17,
  OFF = 215,
  /** how much of the way in the gun post is, and how far a puff of dust lasts */
  WALL = 0.38,
  DUST = 2.6;

export const isIron = (n: number) => BORDER[(n - 1) % BORDER.length] === 'ironclad';
/** its way in, from the middle of where it's fought (x to the side it comes from): right across in front of you and through the gun post, on ahead of you
    the way you're going, then round to stop side on */
const IN: V2[] = [
    [245, -510],
    [160, -475],
    [70, -445],
    [0, -430],
  ],
  ON: V2[] = [
    [0, -430],
    [-80, -412],
    [-125, -20],
    [-6, 0],
  ];
function along(u: number): V2 {
  const w = u < WALL ? IN : ON,
    q = u < WALL ? u / WALL : (u - WALL) / (1 - WALL),
    v = 1 - q,
    k = [v * v * v, 3 * v * v * q, 3 * v * q * q, q * q * q];
  return [0, 1].map((n) => k.reduce((t, m, i) => t + m * w[i][n], 0)) as V2;
}

function ironOf(loop: number): Boss {
  const def = BDEF.ironclad;
  return {
    kind: 'ironclad', def, loop, S: Math.min(1.45, 1 + 0.15 * loop) * (def.sz ?? 1), phase: 'in', t: 0, d: 0, z: 0, ox: 0, oy: 0, bank: 0, lg: 0, open: 0, rot: 0, rot2: 0, fireT: 9, minT: 9, wasOpen: 0, dieT: 0, nextBoom: 0, emit: 0,
    segs: Array.from({ length: armsOf('ironclad', loop) }, (_, i): BossSeg => ({ seg: 1, i, a: 0, hp: 1, hit: 0, sx: null })),
    core: { core: 1, hp: 1, max: 1, hit: 0, sx: null },
    total: 1, yaw: 0, mv: [0, 0], msl: 0,
  };
}

export function stepIron(dt: number, on: boolean, clear: () => boolean) {
  const v = spdOf(G.sector),
    end = G.L.len,
    /* (its middle, past the end; whatever holds you up, it's never nearer than it's fought) */
    mid = Math.max(end, G.z) + OFF;
  if (!G.wid) {
    if (!on || G.z < end - v * SEEN || midTalk() || !clear()) return;
    const left = (end - G.z) / v,
      side = Math.random() < 0.5 ? -1 : 1,
      b = ironOf(bossLoop(G.sector)),
      late = left < 5;
    G.wid = { b, t: 0, z0: late ? G.z - v * 9 : G.z, side, dust: [] };
    if (!late) {
      const [x, z] = along(WALL),
        w: Tower = { tw: 1, z: mid + z - 6, d: 12, x: X(mid) + side * x - X(mid + z - 6), hw: 13, h: 9, tall: false, max: 60, hp: 60, hit: 0, seed: 4711, warned: 1, prop: 1 };
      G.L.towers.push(w);
      G.wid.wall = w;
      radio('copilot', 'Dust on the horizon. Something big, moving fast!', 'It’s not stopping for anything.');
      announce('Far ahead, an enormous armoured truck is racing across the horizon in a cloud of dust.');
      tone(38, 52, 2.4, 'sawtooth', 0.08);
    }
  }
  const o = G.wid,
    b = o.b,
    S = b.S || 1,
    raw = clamp((G.z - o.z0) / Math.max(1, end - v * 1.5 - o.z0), 0, 1),
    /* (flat out most of the way, then hard on the brakes) */
    u = raw < 0.8 ? raw * 1.1 : 0.88 + 0.12 * (1 - (1 - (raw - 0.8) / 0.2) ** 1.8),
    was = b.at,
    [x, z] = along(u);
  o.t += dt;
  b.t += dt;
  b.at = [X(mid) + o.side * x, mid + z];
  const step = was ? Math.hypot(b.at[0] - was[0], b.at[1] - was[1]) : 0,
    /* (which way it's pointing, from the line of its way in: its nose is toward -z) */
    [x2, z2] = along(Math.min(1, u + 0.01)),
    [x1, z1] = along(Math.min(1, u + 0.01) - 0.01),
    yaw = Math.atan2(-o.side * (x2 - x1), -(z2 - z1)),
    sp = dt > 0 ? step / dt : 0;
  b.roll = PS.calm ? 0 : clamp((b.roll ?? 0) * 0.92 + wrap(yaw - (b.yaw ?? yaw)) * -0.9, -0.09, 0.09);
  b.yaw = yaw;
  b.mv![0] = Math.min(sp, 40);
  b.mv![1] += step;
  b.z = b.at[1];
  b.ox = b.at[0] - X(b.z);
  b.d = b.z - G.z;
  /* (its wheels on the ground, always: the land it's crossing, and then the ground it'll be fought on) */
  const k = clamp((u - 0.8) / 0.18, 0, 1),
    fit = Y(Math.min(end, mid)) + groundAt(end),
    land = Y(b.z) + groundAt(b.z);
  b.oy = land + (fit - land) * k * k * (3 - 2 * k) + ((b.def.base ?? 0) - 0.3) * S - Y(b.z);
  /* stopped, or nearly: the big missile goes up */
  if (u > 0.93) {
    if (!b.msl) tone(120, 300, 1.8, 'sawtooth', 0.05);
    b.msl = Math.min(0.8, (b.msl ?? 0) + dt / 2.6);
  }
  /* dust off its back wheels */
  const ds = o.dust!;
  for (const p of ds) p.t += dt;
  o.dust = ds.filter((p) => p.t < DUST);
  o.next = (o.next ?? 0) - step;
  if (o.next <= 0 && sp > 4 && o.dust.length < 26) {
    o.next = 13;
    const s = Math.sin(b.yaw),
      c = Math.cos(b.yaw),
      q = (Math.random() - 0.5) * 34 * S;
    o.dust.push({ x: b.at[0] + s * 42 * S + c * q, y: Y(b.z) + b.oy - 17 * S, z: b.z + c * 42 * S - s * q, t: 0, r: 13 + Math.random() * 9 });
  }
  /* straight through the gun post */
  if (o.wall && !o.wall.gone && u >= WALL - 0.025) {
    topple(o.wall, false, 'iron');
    crunch(0.9, 1.6, 420);
    for (let i = 0; i < 5; i++) o.dust.push({ x: X(o.wall.z) + o.wall.x + (i - 2) * 8, y: Y(o.wall.z) + groundAt(o.wall.z) + 4, z: o.wall.z - 4, t: 0, r: 16 + i });
    radio('copilot', 'It drove straight through its own gun post!', 'That’s the Ironclad. Here it comes.');
  }
}
export { DUST };
