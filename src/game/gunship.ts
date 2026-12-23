/* The Maw in the open: an attack helicopter. It hovers and slides from place to place with its nose turned to you, and
   every so often dips its nose and makes a gun run past you. Its guns turn on their own; what's fixed to its wings only
   fires with you ahead of it, so its flanks and tail are the safer side. */
import { H, W } from '../config';
import { tone } from '../audio/sfx';
import { announce } from '../dom';
import { popText } from '../render/fx';
import { S as PS } from '../settings';
import type { AirFight, Boss, BossSeg, V2 } from '../types';
import { bLocal, levAim, look } from './bossShape';
import { gunshipArc, GUNSHIP_POS, swivels } from './gunshipShape';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** how far from the middle it ranges, its speeds, and how fast it can turn */
const RANGE = 120,
  SLIDE = 17,
  RUN = 46,
  /** (slower than you circle it, so you can get round to its flanks and tail) */
  TURN = 0.24;

/** where it goes; returns its height over the ground */
export function gunshipFly(b: Boss, f: AirFight, dt: number): number {
  const at = b.at!,
    me: V2 = [f.p[0] - at[0], f.p[2] - at[1]],
    d = Math.hypot(...me) || 1,
    still = b.phase !== 'fight';
  /* a gun run: past you on one side and out beyond */
  b.dashN = (b.dashN ?? 13) - dt;
  if ((b.dash ?? 0) > 0) b.dash! -= dt;
  else if (b.dashN <= 0 && !still) {
    b.dash = 4;
    b.dashN = 15 + Math.random() * 5;
    const s = Math.random() < 0.5 ? -1 : 1;
    b.goal = [f.p[0] + (me[0] / d) * 60 - (me[1] / d) * 45 * s, f.p[2] + (me[1] / d) * 60 + (me[0] / d) * 45 * s];
    popText(W / 2, H * 0.2, 'Gun run!', look.core, 1.6);
    announce(`${look.name} is making a gun run at you.`);
    tone(180, 420, 0.9, 'sawtooth', 0.05);
  }
  const run = (b.dash ?? 0) > 0;
  if (!b.goal || Math.hypot(b.goal[0] - at[0], b.goal[1] - at[1]) < 14) {
    b.dash = 0;
    const a = Math.random() * 6.283,
      r = Math.sqrt(Math.random()) * RANGE;
    b.goal = [f.c[0] + Math.sin(a) * r, f.c[2] + Math.cos(a) * r];
  }
  const gx = b.goal[0] - at[0],
    gz = b.goal[1] - at[1],
    gd = Math.hypot(gx, gz) || 1,
    sp = still ? 0 : run ? RUN : SLIDE,
    v = (b.mv ??= [0, 0]),
    k = Math.min(1, dt * (run ? 1.4 : 0.7));
  v[0] += ((gx / gd) * sp - v[0]) * k;
  v[1] += ((gz / gd) * sp - v[1]) * k;
  const x = at[0] + v[0] * dt - f.c[0],
    z = at[1] + v[1] * dt - f.c[2],
    most = Math.min(1, 260 / (Math.hypot(x, z) || 1));
  b.at = [f.c[0] + x * most, f.c[2] + z * most];
  /* nose to you */
  const y = b.yaw ?? 0;
  if (!still) b.yaw = wrap(y + clamp(wrap(Math.atan2(-me[0], -me[1]) - y), -TURN * dt, TURN * dt));
  /* it leans into the way it's going, as a helicopter does */
  const ahead = -Math.sin(y) * v[0] - Math.cos(y) * v[1],
    right = Math.cos(y) * v[0] - Math.sin(y) * v[1],
    e = Math.min(1, dt * 2),
    sway = PS.calm ? 0 : Math.sin(b.t * 0.9) * 0.02;
  b.pitch = (b.pitch ?? 0) + (clamp(-ahead * 0.007, -0.3, 0.2) - (b.pitch ?? 0)) * e;
  b.roll = (b.roll ?? 0) + (clamp(-right * 0.011, -0.3, 0.3) + sway - (b.roll ?? 0)) * e;
  /* (shot down, it sinks as it burns) */
  if (b.phase === 'die') {
    b.hgt = Math.max(12, (b.hgt ?? 27) - dt * 9);
    b.yaw = wrap(y + dt * 1.2);
    return b.hgt;
  }
  return (b.hgt = 27 + Math.sin(b.t * 0.35) * (PS.calm ? 4 : 8));
}

/** can weapon i be brought to bear on you now */
const bears = (b: Boss, i: number) => {
  const [rest, half] = gunshipArc(i);
  return Math.abs(wrap(levAim(b, GUNSHIP_POS[i]) - rest)) < half;
};
/** its guns turning */
export function gunshipAim(b: Boss, f: AirFight, dt: number) {
  for (const g of b.segs) {
    if (g.gone || !swivels(g.i)) continue;
    const [rest, half] = gunshipArc(g.i),
      on = (g.lock ?? 0) > b.t,
      o = GUNSHIP_POS[g.i],
      idle = 0.35 * Math.sin(b.t * (0.5 + g.i * 0.07) + g.i * 2),
      want = clamp(on || g.i === 6 ? wrap(levAim(b, o) - rest) : idle, -half, half),
      now = wrap((g.yw ?? rest) - rest),
      sp = (on ? 4.5 : 1.6) * dt;
    g.yw = rest + now + clamp(want - now, -sp, sp);
    let el = 0;
    if (on || g.i === 6) {
      const q = bLocal(f.p);
      el = clamp(Math.atan2(q[1] - o[1], Math.hypot(q[0] - o[0], q[2] - o[2])), -0.9, 0.5);
    }
    g.el = (g.el ?? 0) + (el - (g.el ?? 0)) * Math.min(1, dt * 4);
  }
}

/** its attacks in turn: rocket pods, then its turning guns, then the missile boxes, then a strafe from the wing guns */
export function gunshipFire(b: Boss, alive: BossSeg[], bare: boolean) {
  const rip = (b.rip = b.rip || []),
    up = (...q: number[]) => q.filter((i) => alive.some((g) => g.i === i) && bears(b, i)),
    run = (b.dash ?? 0) > 0;
  if (bare) {
    for (let k = 0; k < 10; k++) rip.push({ at: b.t + k * 0.1, i: -1, k, sp: (k - 4.5) * 2.4 });
    return;
  }
  const sets = [up(2, 3), up(6, 7, 8, 9), up(0, 1), up(4, 5)];
  let step = run ? 3 : b.emit++ % 4;
  for (let k = 0; k < 4 && !sets[step].length; k++) step = (step + 1) % 4;
  const set = sets[step];
  if (!set.length) {
    b.fireT *= 0.4;
    return;
  }
  set.forEach((i, j) => {
    const g = b.segs[i];
    if (step === 0) for (let k = 0; k < 7; k++) rip.push({ at: b.t + j * 0.06 + k * 0.12, i, k });
    else if (step === 1) {
      const at = b.t + 0.5 + j * 0.3;
      g.lock = at + 1;
      for (let k = 0; k < 9; k++) rip.push({ at: at + k * 0.09, i, k: k % 2, sp: (Math.random() - 0.5) * 5 });
    } else if (step === 2) for (let k = 0; k < 4; k++) rip.push({ at: b.t + 0.3 + j * 0.35 + k * 0.22, i, k, sp: (k - 1.5) * 5 * (j ? -1 : 1) });
    else {
      const dir = Math.random() < 0.5 ? -1 : 1;
      for (let k = 0; k < 11; k++) rip.push({ at: b.t + 0.2 + k * 0.085, i, k: k % 2, sp: dir * (k - 5) * 2.6 });
    }
  });
  b.fireT *= run ? 0.5 : 0.9;
}
