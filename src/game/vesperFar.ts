/* The Vesper's entrance. Near the end of its sector it thunders over you from behind with its rotors tipped forward, flat out like a plane, and is away over
   the rooftops ahead before you've had a good look. Far off it swings round in a hard bank, its rotors tip up to brake, and it hangs there facing you: the
   same warning you get before each of its charges, the other way round. The fight starts from exactly there. (It uses the same place in the game as the
   Widow's walk in, game/widowFar.ts: one boss, one sector.) */
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { spdOf } from '../level/rules';
import { dX, groundAt, X, Y } from '../level/track';
import { S as PS } from '../settings';
import { G } from '../state';
import type { Boss, BossSeg, V3 } from '../types';
import { radio } from '../ui/radio';
import { armsOf, BDEF, BORDER, bossLoop } from './bossShape';
import { DUST } from './ironFar';
import { TILT } from './vesperShape';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  ease = (t: number) => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t)),
  /** how many seconds before the end it comes over, how far past the end it's fought, and how high it hangs there */
  SEEN = 12,
  OFF = 245,
  HIGH = 32,
  /** how far behind you it starts, and how far over the tallest roof under it */
  BACK = 90,
  OVER = 22,
  /** where along its way it's coming round, and its rotors start to tip up */
  ROUND = 0.5,
  BRAKE = 0.66;

export const isVesper = (n: number) => BORDER[(n - 1) % BORDER.length] === 'vesper';

function vesperOf(loop: number): Boss {
  const def = BDEF.vesper;
  return {
    kind: 'vesper', def, loop, S: Math.min(1.45, 1 + 0.15 * loop) * (def.sz ?? 1), phase: 'in', t: 0, d: 0, z: 0, ox: 0, oy: 0, bank: 0, lg: 0, open: 0, rot: 0, rot2: 0, fireT: 9, minT: 9, wasOpen: 0, dieT: 0, nextBoom: 0, dead: false, emit: 0,
    segs: Array.from({ length: armsOf('vesper', loop) }, (_, i): BossSeg => ({ seg: 1, i, a: 0, hp: 1, hit: 0, sx: null })),
    core: { core: 1, hp: 1, max: 1, hit: 0, sx: null },
    total: 1, yaw: Math.PI, hgt: HIGH, tlt: TILT,
  } as unknown as Boss;
}
/** the way it flies, set as it comes over: from behind you, over the roofs, out past where it's fought and round to it */
let way: V3[] = [];
const along = (u: number): V3 => {
  const v = 1 - u,
    k = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u];
  return [0, 1, 2].map((n) => k.reduce((t, m, i) => t + m * way[i][n], 0)) as V3;
};

export function stepVesper(dt: number, on: boolean, clear: () => boolean) {
  const v = spdOf(G.sector),
    end = G.L.len,
    /* (where it's fought, past the end; whatever holds you up, it's never nearer than that) */
    mid = Math.max(end, G.z) + OFF,
    ground = Y(Math.min(end, mid)) + groundAt(end);
  if (!G.wid) {
    if (!on || G.z < end - v * SEEN || !clear()) return;
    const left = (end - G.z) / v,
      late = left < 5,
      side = Math.random() < 0.5 ? -1 : 1,
      b = vesperOf(bossLoop(G.sector)),
      /* clear of every roof on its way */
      top = Math.max(18, ...(G.L.city?.blocks ?? []).filter((q) => q.z > G.z - 80 && q.z < G.z + 420 && q.x0 < 85 && q.x1 > -85).map((q) => q.top)) + OVER;
    way = [[X(G.z), Y(G.z) + top, G.z - BACK], [X(mid), ground + 150, mid - 60], [X(mid) + side * 170, ground + 150, mid + 170], [X(mid), ground + HIGH, mid]];
    /* (from the last checkpoint, it's already coming round) */
    G.wid = { b, t: 0, z0: late ? G.z - v * 7 : G.z, side, dust: [] };
    if (!late) {
      radio('copilot', 'Something big, right behind us! It’s coming over the top!', 'It’s going past. Wait for it.');
      announce('A huge gunship roars over you from behind and races away over the rooftops ahead.');
      tone(70, 150, 1.1, 'sawtooth', 0.09);
      crunch(0.4, 1.6, 260);
    } else G.wid.go = 1;
  }
  const o = G.wid,
    b = o.b;
  /* (the end of its way follows the place it's fought) */
  way[3] = [X(mid), ground + HIGH, mid];
  const raw = clamp((G.z - o.z0) / Math.max(1, end - v * 2 - o.z0), 0, 1),
    /* (flat out across the sky, easing in as it brakes) */
    u = raw < 0.7 ? raw * 1.15 : 0.805 + 0.195 * (1 - Math.max(0, 1 - (raw - 0.7) / 0.3) ** 1.77),
    was = b.yaw!,
    p = along(u),
    q = Math.min(1, u + 0.01),
    [x2, , z2] = along(q),
    [x1, , z1] = along(q - 0.01),
    you = Math.atan(dX(G.z)),
    /* its nose is the way it's flying, then on you as it stops */
    go = Math.atan2(-(x2 - x1), -(z2 - z1));
  o.t += dt;
  b.t += dt;
  b.at = [p[0], p[2]];
  b.yaw = wrap(go + wrap(you - go) * ease((u - 0.74) / 0.24));
  const turn = o.t > dt && dt > 0 ? wrap(b.yaw - was) / dt : 0,
    k = Math.min(1, dt * 2.2);
  b.roll = (b.roll ?? 0) + (clamp(turn * (PS.calm ? 0.15 : 0.5), -0.6, 0.6) - (b.roll ?? 0)) * k;
  /* rotors forward to fly; up, with its nose lifting, to brake */
  b.tlt = TILT * (1 - ease((u - BRAKE) / 0.2));
  b.pitch = (b.pitch ?? 0) + ((u > BRAKE && u < 0.96 ? 0.24 : 0) - (b.pitch ?? 0)) * k;
  b.hgt = p[1] - ground + (PS.calm ? 0 : Math.sin(b.t * 0.7) * 1.5 * ease((u - 0.8) / 0.2));
  b.z = b.at[1];
  b.ox = b.at[0] - X(b.z);
  b.oy = ground + b.hgt - Y(b.z);
  b.d = b.z - G.z;
  if (u > ROUND && !o.go) {
    o.go = 1;
    radio('copilot', 'It’s coming round. Rotors up: it’s stopping!', 'It wants a fight. That’s the Vesper!');
    tone(520, 110, 1.5, 'sawtooth', 0.06);
  }
  /* what its rotors blow up out of the street as it comes to a hover */
  o.dust = o.dust!.filter((d) => (d.t += dt) < DUST);
  o.next = (o.next ?? 0) - dt;
  if (u > 0.86 && o.next <= 0 && o.dust.length < 20) {
    if (!o.dust.length) crunch(0.3, 1.4, 300);
    o.next = 0.18;
    const a = Math.random() * 6.283,
      s = Math.random() < 0.5 ? -44 : 44;
    o.dust.push({ x: b.at[0] + Math.cos(b.yaw) * s + Math.cos(a) * 16, y: ground - 2, z: b.at[1] + Math.sin(a) * 14, t: 0, r: 7 + Math.random() * 5 });
  }
}
