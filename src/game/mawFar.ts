/* The Maw's entrance. Far ahead something is coming at you flat out, so low that it's throwing up the ground behind it. It swings from side to side over
   the open country, gets bigger and bigger, then hauls its nose up and stops dead in front of you: and it has teeth. The fight starts from exactly there.
   (It uses the same place in the game as the Widow's walk in, game/widowFar.ts: one boss, one sector.) */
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


const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  ease = (t: number) => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t)),
  /** how many seconds before the end it's first seen, how far past the end it's fought, and how high it hangs there */
  SEEN = 12,
  OFF = 245,
  HIGH = 27,
  /** where along its way it hauls its nose up to stop */
  BRAKE = 0.72;

export const isMaw = (n: number) => BORDER[(n - 1) % BORDER.length] === 'maw';
/** its way in, from where it's fought (across, how high, how far beyond): weaving in low from the horizon */
const WAY: V3[] = [
  [190, 17, 60],
  [-330, 15, -190],
  [250, 14, -330],
  [0, HIGH, 0],
];
const along = (u: number): V3 => {
  const v = 1 - u,
    k = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u];
  return [0, 1, 2].map((n) => k.reduce((t, m, i) => t + m * WAY[i][n], 0)) as V3;
};

function mawOf(loop: number): Boss {
  const def = BDEF.maw;
  return {
    kind: 'maw', def, loop, S: Math.min(1.45, 1 + 0.15 * loop) * (def.sz ?? 1), phase: 'in', t: 0, d: 0, z: 0, ox: 0, oy: 0, bank: 0, lg: 0, open: 0, rot: 0, rot2: 0, fireT: 9, minT: 9, wasOpen: 0, dieT: 0, nextBoom: 0, dead: false, emit: 0,
    segs: Array.from({ length: armsOf('maw', loop) }, (_, i): BossSeg => ({ seg: 1, i, a: 0, hp: 1, hit: 0, sx: null })),
    core: { core: 1, hp: 1, max: 1, hit: 0, sx: null },
    total: 1, yaw: 0, hgt: WAY[0][1],
  } as Boss;
}


export function stepMaw(dt: number, on: boolean, clear: () => boolean) {
  const v = spdOf(G.sector),
    end = G.L.len,
    /* (where it's fought, past the end; whatever holds you up, it's never nearer than that) */
    mid = Math.max(end, G.z) + OFF,
    ground = Y(Math.min(end, mid)) + groundAt(end);
  if (!G.wid) {
    if (!on || G.z < end - v * SEEN || !clear()) return;
    const late = (end - G.z) / v < 5;
    /* (from the last checkpoint, it's nearly there already) */
    G.wid = { b: mawOf(bossLoop(G.sector)), t: 0, z0: late ? G.z - v * 7 : G.z, side: Math.random() < 0.5 ? -1 : 1, dust: [] };
    if (!late) {
      radio('copilot', 'Something’s coming at us, low and fast!', 'Look at the dust! It’s nearly touching the ground!');
      announce('Far ahead, something is racing toward you, low over the ground.');
      tone(60, 130, 1.6, 'sawtooth', 0.06);
    } else G.wid.go = 1;
  }
  const o = G.wid,
    b = o.b,
    raw = clamp((G.z - o.z0) / Math.max(1, end - v * 2 - o.z0), 0, 1),
    /* (flat out, easing in as it stops) */
    u = raw < 0.7 ? raw * 1.15 : 0.805 + 0.195 * (1 - Math.max(0, 1 - (raw - 0.7) / 0.3) ** 1.77),
    was = b.yaw!,
    [x, h, z] = along(u),
    q = Math.min(1, u + 0.01),
    [x2, , z2] = along(q),
    [x1, , z1] = along(q - 0.01),
    you = Math.atan(dX(G.z)),
    /* its nose is the way it's going, then on you as it stops */
    go = Math.atan2(-o.side * (x2 - x1), -(z2 - z1));
  o.t += dt;
  b.t += dt;
  b.at = [X(mid) + o.side * x, mid + z];
  b.yaw = wrap(go + wrap(you - go) * ease((u - 0.74) / 0.24));
  const turn = o.t > dt && dt > 0 ? wrap(b.yaw - was) / dt : 0,
    k = Math.min(1, dt * 2.2);
  b.roll = (b.roll ?? 0) + (clamp(-turn * (PS.calm ? 0.15 : 0.5), -0.55, 0.55) - (b.roll ?? 0)) * k;
  /* nose down to fly, right up to stop */
  b.pitch = (b.pitch ?? 0) + ((u < BRAKE ? -0.2 : u < 0.955 ? (PS.calm ? 0.18 : 0.42) : 0) - (b.pitch ?? 0)) * k;
  b.hgt = h + (PS.calm ? 0 : Math.sin(b.t * 0.8) * 1.2);
  b.z = b.at[1];
  b.ox = b.at[0] - X(b.z);
  b.oy = ground + b.hgt - Y(b.z);
  b.d = b.z - G.z;
  if (u > BRAKE && !o.go) {
    o.go = 1;
    radio('copilot', 'It’s got TEETH! That’s the Maw!', 'It’s stopping. It wants us head on!');
    tone(420, 60, 1.4, 'sawtooth', 0.08);
    crunch(0.4, 1.4, 240);
  }
  /* the ground it's tearing up under its rotors */
  o.dust = o.dust!.filter((d) => (d.t += dt) < DUST);
  o.next = (o.next ?? 0) - dt;
  if (o.next <= 0 && o.dust.length < 26) {
    o.next = 0.13;
    const a = Math.random() * 6.283;
    o.dust.push({ x: b.at[0] + Math.cos(a) * 17, y: ground - 2, z: b.at[1] + Math.sin(a) * 15, t: 0, r: 5 + Math.random() * 5 });
  }
}
