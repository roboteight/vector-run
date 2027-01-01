/* The Bastion's entrance. Over the last stretch of its sector a shape as tall as a tower comes marching straight down the track toward you, the
   ground shaking and throwing up dust with every step. It walks over one of its own gun posts without slowing down, and plants itself. The fight starts
   from exactly there. (It uses the same place in the game as the Widow's walk in, game/widowFar.ts: one boss, one sector.) */
import { telling } from './story';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { spdOf } from '../level/rules';
import { dX, groundAt, X, Y } from '../level/track';
import { S as PS } from '../settings';
import { G } from '../state';
import type { AirFight, Boss, BossSeg, Tower } from '../types';
import { radio } from '../ui/radio';
import { bastionFeet } from './bastion';
import { BASTION_H } from './bastionShape';
import { armsOf, BDEF, BORDER, bossLoop } from './bossShape';
import { DUST } from './ironFar';
import { asBoss } from './orb';
import { topple } from './tower';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  /** how many seconds before the end it's first seen, how far past the end it's fought, and how far it has to come: from further off, and a little to
      one side */
  SEEN = 14,
  OFF = 210,
  BACK = 230,
  SIDE = 60,
  /** how much of the way in the gun post is */
  WALL = 0.62;

export const isBastion = (n: number) => BORDER[(n - 1) % BORDER.length] === 'bastion';

function bastionOf(loop: number): Boss {
  const def = BDEF.bastion;
  return {
    kind: 'bastion', def, loop, S: Math.min(1.45, 1 + 0.15 * loop) * (def.sz ?? 1), phase: 'in', t: 0, d: 0, z: 0, ox: 0, oy: 0, bank: 0, lg: 0, open: 0, rot: 0, rot2: 0, fireT: 9, minT: 9, wasOpen: 0, dieT: 0, nextBoom: 0, emit: 0,
    segs: Array.from({ length: armsOf('bastion', loop) }, (_, i): BossSeg => ({ seg: 1, i, a: 0, hp: 1, hit: 0, sx: null })),
    core: { core: 1, hp: 1, max: 1, hit: 0, sx: null },
    total: 1, yaw: 0, hips: 0, ty: 0, mv: [0, 0], hgt: BASTION_H,
  };
}

export function stepBastion(dt: number, on: boolean, clear: () => boolean) {
  const v = spdOf(G.sector),
    end = G.L.len,
    /* (where it's fought, past the end; whatever holds you up, it's never nearer than that) */
    mid = Math.max(end, G.z) + OFF,
    ground = Y(Math.min(end, mid)) + groundAt(end);
  if (!G.wid) {
    if (!on || G.z < end - v * SEEN || !clear()) return;
    const left = (end - G.z) / v,
      side = Math.random() < 0.5 ? -1 : 1,
      late = left < 5;
    G.wid = { b: bastionOf(bossLoop(G.sector)), t: 0, z0: late ? G.z - v * 9 : G.z, side, dust: [] };
    if (!late) {
      const z = mid + BACK * (1 - WALL) - 4,
        w: Tower = { tw: 1, z, d: 12, x: X(mid) + side * SIDE * (1 - WALL) - X(z), hw: 15, h: 9, tall: false, max: 60, hp: 60, hit: 0, seed: 1977, warned: 1, prop: 1 };
      G.L.towers.push(w);
      G.wid.wall = w;
      radio('copilot', 'Something’s walking out there. Straight at us!', 'Feel that? The whole ground is shaking.');
      if (telling(1)) radio('base', 'That’s the Bastion. We built it to guard this city, and the Chitin have turned it.', 'It’s walked straight past every town on its way. It’s looking for something.', 'story');
      announce('Far ahead, a walking fortress as tall as a tower is marching down the track toward you.');
      tone(40, 26, 1.4, 'sine', 0.12);
    }
  }
  const o = G.wid,
    b = o.b,
    S = b.S || 1,
    raw = clamp((G.z - o.z0) / Math.max(1, end - v * 1.5 - o.z0), 0, 1),
    /* (a steady march, easing down over the last few strides) */
    u = raw < 0.8 ? raw * 1.1 : 0.88 + 0.12 * (1 - (1 - (raw - 0.8) / 0.2) ** 1.8),
    was = b.at;
  o.t += dt;
  b.t += dt;
  b.at = [X(mid) + o.side * SIDE * (1 - u), mid + BACK * (1 - u)];
  const step = was ? Math.hypot(b.at[0] - was[0], b.at[1] - was[1]) : 0,
    /* its legs point the way it's walking, and it looks at you from the start */
    you = Math.atan(dX(G.z)),
    go = step > 1e-3 ? Math.atan2(was![0] - b.at[0], was![1] - b.at[1]) : (b.hips ?? you);
  b.hips = was ? wrap(b.hips! + clamp(wrap(go - b.hips!), -0.6 * dt, 0.6 * dt)) : Math.atan2(o.side * SIDE, BACK);
  b.yaw = was ? wrap(b.yaw! + clamp(wrap(you - b.yaw!), -0.5 * dt, 0.5 * dt)) : b.hips;
  b.ty = wrap(b.yaw - b.hips);
  b.mv![0] = dt > 0 ? Math.min(34, step / dt) : 0;
  b.mv![1] += step;
  b.z = b.at[1];
  b.ox = b.at[0] - X(b.z);
  b.d = b.z - G.z;
  /* it dips and leans over the foot it's standing on (they come down in turn: that's when the ground shakes) */
  const air = b.legs?.map((l) => l.t < 1),
    up = PS.calm ? 0 : (b.legs?.reduce((s, l, i) => s + (l.t < 1 ? (i ? -1 : 1) * Math.sin(l.t * Math.PI) : 0), 0) ?? 0);
  b.roll = (b.roll ?? 0) + (up * 0.1 - (b.roll ?? 0)) * Math.min(1, dt * 8);
  b.hgt = BASTION_H - 0.6 - Math.abs(up) * 1.5;
  b.oy = ground + b.hgt * S - Y(b.z);
  asBoss(b, () => bastionFeet(b, { ground } as AirFight, dt));
  const ds = o.dust!;
  for (const p of ds) p.t += dt;
  o.dust = ds.filter((p) => p.t < DUST);
  b.legs!.forEach((l, i) => {
    if (!air?.[i] || l.t < 1) return;
    const near = clamp(1.25 - b.d / 700, 0.15, 1);
    tone(56, 24, 0.34, 'sine', 0.14 * near);
    if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.13 * near);
    for (let q = 0; q < 2; q++) o.dust!.push({ x: l.at[0] + (q ? 7 : -7) * S, y: ground, z: l.at[1], t: 0, r: 8 + q * 3 });
  });
  /* straight over the gun post */
  if (o.wall && !o.wall.gone && u >= WALL - 0.01) {
    topple(o.wall, false, 'foot');
    crunch(0.9, 1.6, 420);
    for (let i = 0; i < 4; i++) o.dust.push({ x: X(o.wall.z) + o.wall.x + (i - 1.5) * 9, y: ground + 4, z: o.wall.z - 4, t: 0, r: 15 + i });
    radio('copilot', 'It walked right over its own gun post!', 'That’s the Bastion. Guns up!');
  }
}
