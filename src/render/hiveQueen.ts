/* The Hive Queen in her fight and coming out from among her towers (game/hiveQueen.ts), and the eggs and spines she throws. */
import { bWorld } from '../game/bossShape';
import { FLARE_AT, lift, queenArc, queenDir, STRIDE, U, UP } from '../game/hiveQueenShape';
import { S as PS } from '../settings';
import { G } from '../state';
import type { Boss, Bullet, V3 } from '../types';
import { shadow } from './bossMil';
import { C } from './camera';
import { Solid } from './solid';
import { queen } from './brood';

export function drawQueen(b: Boss, fade: number) {
  const m = new Solid((p) => bWorld(-p[0] * U, p[1] * U - UP, -p[2] * U, 0), b.core.hit > 0 && b.open > 0.5 && b.segs.every((g) => g.gone), fade),
    /* (walking in, her crown is folded back) */
    in_ = b.phase === 'in' && G.wid ? Math.max(0, Math.min(1, ((b.wake ?? 1) - FLARE_AT) / 0.1)) : 1;
  shadow(-34, 34, -44, 72, -UP + 0.1, fade);
  m.size = U;
  queen(m, PS.calm ? 0.6 : b.t, {
    fine: b.d > 330 ? 0 : 2,
    open: b.open,
    flaps: b.flp ?? 0,
    boss: 1,
    flare: in_,
    low: b.low ?? 0,
    step: (b.mv?.[1] ?? 0) / STRIDE,
    dir: Math.atan2(Math.sin((b.hips ?? b.yaw ?? 0) - (b.yaw ?? 0)), Math.cos((b.hips ?? b.yaw ?? 0) - (b.yaw ?? 0))),
    lift: (i) => lift(b, i),
    aim: (i) => (queenArc(i) ? queenDir(b, i) : [0, 0, 1]),
    gone: (i) => !!b.segs[i]?.gone,
    hit: (i) => (b.segs[i]?.hit ?? 0) > 0,
  });
  m.heart();
  m.paint();
}
/** an egg, turning over, with something curled up in it; or a spine */
export function drawEgg(o: Bullet) {
  const n = Math.hypot(o.vx, o.vy, o.vz) || 1,
    f: V3 = [o.vx / n, o.vy / n, o.vz / n],
    r: V3 = [-f[2], 0, f[0]],
    t = PS.calm ? 0.4 : o.t * 4;
  if (o.egg === 2) {
    const m = new Solid((p) => [o.x + r[0] * p[0] + f[0] * p[2], o.y + p[1] + f[1] * p[2], o.z + r[2] * p[0] + f[2] * p[2]], o.hit > 0);
    m.tube([0, 0, -2.4], [0, 0, 0.8], 0.2, 0.7, 5, '#a95cff', { dark: 0.2, lit: 0.5 });
    m.tube([0, 0, 0.8], [0, 0, 3.4], 0.7, 0.05, 5, '#ffb13d', { dark: 0.24, lit: 0.55 });
    m.glow([0, 0, 1], 2.4, '#ff2a75', 0.45);
    return m.paint();
  }
  /* (right in front of you it's drawn smaller, so it never blocks your view) */
  const u = Math.max(0.3, Math.min(1, Math.hypot(o.x - C.x, o.y - C.y, o.z - C.z) / 26)),
    c = Math.cos(t) * u,
    s = Math.sin(t) * u,
    m = new Solid((p) => [o.x + p[0] * u, o.y + p[1] * c - p[2] * s, o.z + p[1] * s + p[2] * c], o.hit > 0),
    R: [number, number][] = [[-2.6, 0.5], [-1.4, 1.5], [0.2, 1.8], [1.6, 1.2], [2.6, 0.3]];
  for (let i = 0; i < 4; i++) m.tube([0, R[i][0], 0], [0, R[i + 1][0], 0], R[i][1], R[i + 1][1], 7, i % 2 ? '#a95cff' : '#ff6fa8', { dark: 0.2, lit: 0.5 });
  m.glow([0, 0, 0], 3.4 * u, '#ffb13d', 0.55);
  m.paint();
}
