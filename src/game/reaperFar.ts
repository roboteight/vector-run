/* The Reaper's entrance. It's harvesting: out of the haze on one side it comes right across in front of you, its drum tearing up the ground and
   everything standing on it. Then it sees you. It swings round, its scythes go up one after the other, and it slashes the air. The fight starts there.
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
import { REST } from './reaperShape';


const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  ease = (t: number) => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t)),
  /** how many seconds before the end it's first seen, how far past the end it's fought, and how high it rides */
  SEEN = 12.5,
  OFF = 245,
  HIGH = 17.5 * (BDEF.reaper.sz ?? 1),
  /** where along its way it has seen you, and how near its drum anything standing is cut down */
  TOLD = 0.62,
  CUT = 40;

export const isReaper = (n: number) => BORDER[(n - 1) % BORDER.length] === 'reaper';
/** its way in, from where it's fought (across, how high, how far beyond): straight across in front of you, and round */
const WAY: V3[] = [
  [260, HIGH, -130],
  [-20, HIGH, -360],
  [-260, HIGH, -190],
  [0, HIGH, 0],
];
const along = (u: number): V3 => {
  const v = 1 - u,
    k = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u];
  return [0, 1, 2].map((n) => k.reduce((t, m, i) => t + m * WAY[i][n], 0)) as V3;
};

function reaperOf(loop: number): Boss {
  const def = BDEF.reaper;
  return {
    kind: 'reaper', def, loop, S: Math.min(1.45, 1 + 0.15 * loop) * (def.sz ?? 1), phase: 'in', t: 0, d: 0, z: 0, ox: 0, oy: 0, bank: 0, lg: 0, open: 0, rot: 0, rot2: 0, fireT: 9, minT: 9, wasOpen: 0, dieT: 0, nextBoom: 0, dead: false, emit: 0,
    segs: Array.from({ length: armsOf('reaper', loop) }, (_, i): BossSeg => ({ seg: 1, i, a: 0, hp: 1, hit: 0, sx: null })),
    core: { core: 1, hp: 1, max: 1, hit: 0, sx: null },
    total: 1, yaw: 0, hgt: WAY[0][1],
  } as Boss;
}


export function stepReaper(dt: number, on: boolean, clear: () => boolean) {
  const v = spdOf(G.sector),
    end = G.L.len,
    /* (where it's fought, past the end; whatever holds you up, it's never nearer than that) */
    mid = Math.max(end, G.z) + OFF,
    ground = Y(Math.min(end, mid)) + groundAt(end);
  if (!G.wid) {
    if (!on || G.z < end - v * SEEN || !clear()) return;
    const late = (end - G.z) / v < 5;
    /* (from the last checkpoint, it's nearly there already) */
    G.wid = { b: reaperOf(bossLoop(G.sector)), t: 0, z0: late ? G.z - v * 7 : G.z, side: Math.random() < 0.5 ? -1 : 1, dust: [] };
    if (!late) {
      radio('copilot', 'What’s that? It’s cutting down everything in its path!', 'It’s going straight across. It hasn’t seen us yet.');
      announce('Far ahead, a huge harvester is driving across in front of you, cutting down everything in its way.');
      tone(70, 55, 1.8, 'sawtooth', 0.08);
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
  b.roll = (b.roll ?? 0) + (clamp(-turn * (PS.calm ? 0.06 : 0.16), -0.16, 0.16) - (b.roll ?? 0)) * k;
  b.pitch = 0;
  b.hgt = h + (PS.calm ? 0 : Math.sin(b.t * 2.2) * 0.8);
  b.z = b.at[1];
  b.ox = b.at[0] - X(b.z);
  b.oy = ground + b.hgt - Y(b.z);
  b.d = b.z - G.z;
  /* whatever is standing in its way is cut down */
  for (const y of G.L.pylons as (typeof G.L.pylons[number] & { fallT?: number })[])
    if (!y.gone && Math.hypot(y.x + X(y.z) - b.at[0], y.z - b.at[1]) < CUT) (y.gone = 1), (y.fallT = 0), crunch(0.15, 0.4, 1200);
  if (u > TOLD && !o.go) {
    o.go = 1;
    radio('copilot', 'It’s seen us. It’s turning round!', 'Look at those scythes! That’s the Reaper!');
    tone(320, 50, 1.5, 'sawtooth', 0.08);
  }
  /* each scythe goes up in turn, then both come down */
  for (const g of b.segs) {
    if (g.i !== 4 && g.i !== 5) continue;
    const up = ease((u - 0.76 - (g.i - 4) * 0.05) / 0.08),
      cut = ease((u - 0.93) / 0.025),
      back = ease((u - 0.965) / 0.03);
    g.el = REST + (1.35 - REST) * up * (1 - cut) - (REST + 0.12) * cut * (1 - back);
    if (cut > 0 && !(g.out! > 0)) (g.out = 1), tone(900 - (g.i - 4) * 200, 120, 0.35, 'sawtooth', 0.05);
  }
  /* what its drum throws up */
  o.dust = o.dust!.filter((d) => (d.t += dt) < DUST);
  o.next = (o.next ?? 0) - dt;
  if (o.next <= 0 && o.dust.length < 26) {
    o.next = u < 0.95 ? 0.12 : 0.4;
    const s = (Math.random() - 0.5) * 50;
    /* (in front of it, where the drum is) */
    o.dust.push({ x: b.at[0] - Math.sin(b.yaw) * 27 + Math.cos(b.yaw) * s, y: ground - 2, z: b.at[1] - Math.cos(b.yaw) * 27 - Math.sin(b.yaw) * s, t: 0, r: 4 + Math.random() * 5 });
  }
}
