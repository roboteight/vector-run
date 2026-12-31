/* The Icebreaker before its fight. Part way over the Frozen moon it crosses far ahead of you, straight through a ridge of ice, and goes off to one
   side. At the end of the sector it comes back from that side, breaks through a last ridge, and drives at you out of the distance: the fight starts
   from where it stops. (It uses the same place in the game as the Widow's walk in, game/widowFar.ts.) */
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { CROSS_T, snow } from '../level/moon';
import { spdOf } from '../level/rules';
import { groundAt, X, Y } from '../level/track';
import { S as PS } from '../settings';
import { G } from '../state';
import type { Boss, BossSeg, V2 } from '../types';
import { radio } from '../ui/radio';
import { armsOf, BDEF, bossLoop } from './bossShape';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  SEEN = 13,
  OFF = 225,
  DUST = 2.6,
  /** across, on from the middle of where it's fought (x to the side it comes from), and where on the way its ridge is */
  IN: V2[] = [[330, 420], [120, 330], [0, 0]],
  IN_AT = 0.42,
  /** how far ahead of you it crosses */
  AHEAD = 390;

function make(): Boss {
  const def = BDEF.icebreaker,
    loop = bossLoop(G.sector);
  return {
    kind: 'icebreaker', def, loop, S: Math.min(1.45, 1 + 0.15 * loop) * (def.sz ?? 1), phase: 'in', t: 0, d: 0, z: 0, ox: 0, oy: 0, bank: 0, lg: 0, open: 0, rot: 0, rot2: 0, fireT: 9, minT: 9, wasOpen: 0, dieT: 0,
    nextBoom: 0, emit: 0,
    segs: Array.from({ length: armsOf('icebreaker', loop) }, (_, i): BossSeg => ({ seg: 1, i, a: 0, hp: 1, hit: 0, sx: null })),
    core: { core: 1, hp: 1, max: 1, hit: 0, sx: null },
    total: 1, yaw: 0, mv: [0, 0], msl: 0,
  };
}
/** a ridge across its path, in lumps, through (x, z) */
const ridge = (x: number, z: number, ang: number) =>
  Array.from({ length: 7 }, (_, i) => {
    const u = (i - 3) * 26;
    return { x: x + Math.cos(ang) * u, z: z + Math.sin(ang) * u, s: 1.15 + 0.35 * Math.sin(i * 2.1), a: i * 1.3 };
  });
const along = (u: number): V2 => [0, 1].map((n) => (1 - u) ** 2 * IN[0][n] + 2 * u * (1 - u) * IN[1][n] + u * u * IN[2][n]) as V2;

export function stepIce(dt: number, on: boolean, clear: () => boolean) {
  const M = G.L.moon;
  if (!M) return;
  const v = spdOf(G.sector),
    end = G.L.len;
  if (!G.wid) {
    if (!on) return;
    if (!M.crossed && G.z > M.cross && G.z < M.cross + v * 5) {
      M.crossed = 1;
      const zc = G.z + AHEAD + v * CROSS_T * 0.5;
      G.wid = { b: make(), t: 0, z0: G.z, side: M.side, dust: [], pass: zc, ridge: ridge(X(zc), zc, Math.PI / 2) };
      for (const e of G.en) if (e.type !== 'pu') e.life = Math.max(e.life, 12);
      radio('copilot', 'Something big, dead ahead! Look at that ridge!', 'It went straight through solid ice. Let’s hope it doesn’t turn round.');
      announce('Far ahead a huge tracked machine crosses the snowfield and smashes straight through a ridge of ice.');
      tone(38, 50, 2.6, 'sawtooth', 0.08);
    } else if (G.z > end - v * SEEN && clear()) {
      const left = (end - G.z) / v,
        mid = end + OFF,
        [x, z] = along(IN_AT);
      G.wid = { b: make(), t: 0, z0: left < 4 ? G.z - v * 8 : G.z, side: M.side, dust: [], ridge: left < 4 ? [] : ridge(X(mid) + M.side * x, mid + z, M.side * 0.75) };
      /* (nothing between you and it) */
      for (const e of G.en) if (e.type !== 'pu') e.life = 99;
      if (left >= 4) {
        radio('copilot', 'It’s coming back!', 'It’s coming right for us this time. Get ready!');
        announce('The great tracked machine comes back, through another ridge, and drives straight at you.');
        tone(38, 60, 2.6, 'sawtooth', 0.09);
      }
    } else return;
  }
  const o = G.wid!,
    b = o.b,
    S = b.S || 1,
    was = b.at;
  o.t += dt;
  b.t += dt;
  let yaw: number, u: number;
  if (o.pass) {
    u = o.t / CROSS_T;
    if (u >= 1) {
      G.wid = null;
      return;
    }
    const x = -o.side * 330 + o.side * 660 * u;
    b.at = [X(o.pass) + x, o.pass + Math.sin(u * 3.1) * 30];
    yaw = Math.atan2(-o.side, -Math.cos(u * 3.1) * 0.14);
  } else {
    const mid = Math.max(end, G.z) + OFF,
      raw = clamp((G.z - o.z0) / Math.max(1, end - v * 1.2 - o.z0), 0, 1);
    u = raw < 0.8 ? raw * 1.1 : 0.88 + 0.12 * (1 - (1 - (raw - 0.8) / 0.2) ** 1.8);
    const [x, z] = along(u),
      [x2, z2] = along(Math.min(1, u + 0.01)),
      [x1, z1] = along(Math.min(1, u + 0.01) - 0.01);
    b.at = [X(mid) + o.side * x, mid + z];
    yaw = Math.atan2(-o.side * (x2 - x1), -(z2 - z1));
  }
  const step = was ? Math.hypot(b.at[0] - was[0], b.at[1] - was[1]) : 0,
    sp = dt > 0 ? step / dt : 0;
  b.roll = PS.calm ? 0 : clamp((b.roll ?? 0) * 0.92 + wrap(yaw - (b.yaw ?? yaw)) * -0.9, -0.07, 0.07);
  b.yaw = yaw;
  b.mv![0] = Math.min(sp, 40);
  b.mv![1] += step;
  b.z = b.at[1];
  b.ox = b.at[0] - X(b.z);
  b.d = b.z - G.z;
  /* (far off, past the land that's drawn, it stands at the horizon you see; nearer, on the snow itself) */
  const k = clamp((u - 0.8) / 0.18, 0, 1),
    w = clamp((b.d - 240) / 110, 0, 1),
    lie = (z: number, x: number) => (Y(z) + groundAt(z) + snow(x - X(z), z) * 0.4) * (1 - w) + (Y(G.z) + groundAt(G.z) - 4) * w,
    land = lie(b.z, b.at[0]),
    fit = o.pass ? land : Y(end) + groundAt(end);
  b.oy = land + (fit - land) * k * k * (3 - 2 * k) + ((b.def.base ?? 0) - 0.3) * S - Y(b.z);
  /* the ridge: each lump of it goes as the prow reaches it */
  const ds = o.dust!;
  /* (and once it's through, the rest comes down after it, from the gap outwards: none of it is left standing on your way) */
  if (o.wall0) o.fell = (o.fell ?? 0) + dt;
  for (const [i, q] of (o.ridge ?? []).entries()) {
    q.y = lie(q.z, q.x);
    if (q.t != null) q.t += dt;
    else if (Math.hypot(q.x - b.at[0], q.z - b.at[1]) < 46 || (o.fell ?? 0) > 0.25 + Math.abs(i - 3) * 0.3) {
      q.t = 0;
      if (!o.wall0) {
        o.wall0 = 1;
        crunch(0.9, 1.6, 420);
        tone(80, 26, 1.2, 'sine', 0.16);
      }
      for (let j = 0; j < 3; j++) ds.push({ x: q.x + (Math.random() - 0.5) * 24, y: q.y + 8 + j * 9, z: q.z - 6, t: 0, r: 13 + Math.random() * 8 });
    }
  }
  /* snow thrown up behind its tracks */
  for (const p of ds) p.t += dt;
  o.dust = ds.filter((p) => p.t < DUST);
  o.next = (o.next ?? 0) - step;
  if (o.next <= 0 && sp > 4 && o.dust.length < 30) {
    o.next = 13;
    const s = Math.sin(yaw),
      c = Math.cos(yaw),
      q = (Math.random() - 0.5) * 40;
    o.dust.push({ x: b.at[0] + s * 38 + c * q, y: Y(b.z) + b.oy - 17 * S, z: b.z + c * 38 - s * q, t: 0, r: 11 + Math.random() * 9 });
  }
}
