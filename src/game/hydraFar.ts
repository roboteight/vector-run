/* The Hydra's entrance. Over the last streets of its city three serpent heads come weaving over the rooftops, and they look like three dragons; then it
   banks round and drops between the towers, and they're all one machine. It pulls up in front of you and each head lashes out in turn. The fight starts
   from exactly there. (It uses the same place in the game as the Widow's walk in, game/widowFar.ts: one boss, one sector.) */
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
  SEEN = 12.5,
  OFF = 245,
  HIGH = 36,
  /** where along its way in it has come down among the towers, and you can see what it is */
  TOLD = 0.6;

export const isHydra = (n: number) => BORDER[(n - 1) % BORDER.length] === 'hydra';
/** its way in, from where it's fought (x to the side it comes from, how high, how far beyond): across over the rooftops in front of you, round, and down between the towers */
const WAY: V3[] = [
  [230, 62, -190],
  [70, 112, -215],
  [-245, 104, -120],
  [0, HIGH, 0],
];
const along = (u: number): V3 => {
  const v = 1 - u,
    k = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u];
  return [0, 1, 2].map((n) => k.reduce((t, m, i) => t + m * WAY[i][n], 0)) as V3;
};

function hydraOf(loop: number): Boss {
  const def = BDEF.hydra;
  return {
    kind: 'hydra', def, loop, S: Math.min(1.45, 1 + 0.15 * loop) * (def.sz ?? 1), phase: 'in', t: 0, d: 0, z: 0, ox: 0, oy: 0, bank: 0, lg: 0, open: 0, rot: 0, rot2: 0, fireT: 9, minT: 9, wasOpen: 0, dieT: 0, nextBoom: 0, dead: false, emit: 0,
    segs: Array.from({ length: armsOf('hydra', loop) }, (_, i): BossSeg => ({ seg: 1, i, a: 0, hp: 1, hit: 0, sx: null })),
    core: { core: 1, hp: 1, max: 1, hit: 0, sx: null },
    total: 1, yaw: 0, hgt: WAY[0][1],
  } as Boss;
}

export function stepHydra(dt: number, on: boolean, clear: () => boolean) {
  const v = spdOf(G.sector),
    end = G.L.len,
    /* (where it's fought, past the end; whatever holds you up, it's never nearer than that) */
    mid = Math.max(end, G.z) + OFF,
    ground = Y(Math.min(end, mid)) + groundAt(end);
  if (!G.wid) {
    if (!on || G.z < end - v * SEEN || !clear()) return;
    const left = (end - G.z) / v,
      late = left < 5;
    G.wid = { b: hydraOf(bossLoop(G.sector)), t: 0, z0: late ? G.z - v * 7 : G.z, side: Math.random() < 0.5 ? -1 : 1, dust: [] };
    if (!late) {
      radio('copilot', 'Dragons over the rooftops! Three of them!', 'They’re flying awfully close together.');
      announce('Far ahead, three serpent heads are weaving over the rooftops.');
      tone(210, 70, 1.5, 'sawtooth', 0.05);
    } else G.wid.go = 1;
  }
  const o = G.wid,
    b = o.b,
    raw = clamp((G.z - o.z0) / Math.max(1, end - v * 2 - o.z0), 0, 1),
    /* (quick across the sky, easing in as it pulls up) */
    u = raw < 0.75 ? raw * 1.13 : 0.8475 + 0.1525 * (1 - (1 - (raw - 0.75) / 0.25) ** 1.9),
    was = b.yaw!,
    [x, h, z] = along(u),
    [x2, , z2] = along(Math.min(1, u + 0.01)),
    [x1, , z1] = along(Math.min(1, u + 0.01) - 0.01),
    you = Math.atan(dX(G.z)),
    /* its nose is the way it's flying, then on you as it stops */
    go = Math.atan2(-o.side * (x2 - x1), -(z2 - z1));
  o.t += dt;
  b.t += dt;
  b.at = [X(mid) + o.side * x, mid + z];
  b.yaw = wrap(go + wrap(you - go) * ease((u - 0.72) / 0.26));
  const turn = o.t > dt && dt > 0 ? wrap(b.yaw - was) / dt : 0;
  b.roll = (b.roll ?? 0) + (clamp(-turn * (PS.calm ? 0.12 : 0.45), -0.42, 0.42) - (b.roll ?? 0)) * Math.min(1, dt * 2);
  b.pitch = (b.pitch ?? 0) + ((u > 0.5 && u < 0.88 ? -0.16 : 0) - (b.pitch ?? 0)) * Math.min(1, dt * 1.6);
  b.hgt = h + (PS.calm ? 0 : Math.sin(b.t * 0.6) * 2);
  b.z = b.at[1];
  b.ox = b.at[0] - X(b.z);
  b.oy = ground + b.hgt - Y(b.z);
  b.d = b.z - G.z;
  if (u > TOLD && !o.go) {
    o.go = 1;
    radio('copilot', 'Hold on. That’s not three dragons. That’s one!', 'Three heads, one body. It’s the Hydra!');
    tone(60, 34, 1.6, 'sawtooth', 0.09);
  }
  /* as it pulls up, each head lashes out in turn */
  for (const g of b.segs) {
    if (g.i > 2) continue;
    const k = clamp((u - 0.9 - [1, 0, 2][g.i] * 0.025) / 0.045, 0, 1),
      out = Math.sin(k * Math.PI);
    if (k > 0 && !(g.out! > 0) && k < 0.5) tone(420 - g.i * 60, 110, 0.5, 'sawtooth', 0.05);
    g.out = out;
  }
  /* its lift engines blow the dust up out of the street */
  const ds = o.dust!;
  for (const p of ds) p.t += dt;
  o.dust = ds.filter((p) => p.t < DUST);
  o.next = (o.next ?? 0) - dt;
  if (b.hgt < 62 && o.next <= 0 && o.dust.length < 18) {
    if (!o.dust.length) crunch(0.35, 1.4, 320);
    o.next = 0.2;
    const a = Math.random() * 6.283;
    o.dust.push({ x: b.at[0] + Math.cos(a) * 24, y: ground - 2, z: b.at[1] + Math.sin(a) * 14, t: 0, r: 7 + Math.random() * 5 });
  }
}
