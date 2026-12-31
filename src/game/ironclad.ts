/* The Ironclad in the open: it drives round the arena like the great truck it is, slowing to turn, its pods and guns turning
   to follow you. Every so often it stops, raises the big missile on its back and launches it: that chases you. */
import { H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { popText } from '../render/fx';
import { S as PS } from '../settings';
import { G } from '../state';
import type { AirFight, Boss, BossSeg, V3 } from '../types';
import { bLocal, bWorld, isWheel, levAim, look } from './bossShape';
import { shootAt } from './combat';
import { ironArc, ironNose, IRON_POS } from './ironShape';
import { aimYou } from './open';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** how far from the middle it ranges, how fast it drives, and how sharply it can turn */
const RANGE = 130,
  DRIVE = 17,
  STEER = 0.32,
  /** seconds to raise the missile, and until the next one's ready */
  RAISE = 2.6,
  NEXT = 17;

export function ironDrive(b: Boss, f: AirFight, dt: number) {
  const at = b.at!,
    y = b.yaw ?? 0,
    v = (b.mv ??= [0, 0]);
  /* (the Icebreaker, torn open, comes after you wherever you go) */
  if (b.xf) b.goal = [f.p[0], f.p[2]];
  if (!b.goal || (!b.xf && Math.hypot(b.goal[0] - at[0], b.goal[1] - at[1]) < 30)) {
    const a = Math.random() * 6.283,
      r = Math.sqrt(Math.random()) * RANGE;
    b.goal = [f.c[0] + Math.sin(a) * r, f.c[2] + Math.cos(a) * r];
  }
  const off = wrap(Math.atan2(at[0] - b.goal[0], at[1] - b.goal[1]) - y),
    /* (parked while the missile goes up) */
    halt = b.phase !== 'fight' || (b.msl ?? 0) > 0,
    near = b.goal && b.xf ? Math.hypot(b.goal[0] - at[0], b.goal[1] - at[1]) : 1e9,
    top = halt || near < 70 ? 0 : DRIVE * (b.xf ? 1.5 : 1) * (Math.abs(off) > 1 ? 0.55 : 1),
    /* (the Juggernaut: slower for every track you've broken, and stuck once they've all gone) */
    go = [1, 0.7, 0.42, 0.18, 0][b.segs.filter((g) => isWheel(b, g.i) && g.gone).length],
    turn = clamp(off, -STEER * go * dt, STEER * go * dt) * Math.min(1, v[0] / 8);
  /* v: its speed, and how far its wheels have rolled */
  v[0] += clamp(top * go - v[0], -14 * dt, 6 * dt);
  v[1] += v[0] * dt;
  b.yaw = wrap(y + turn);
  b.at = [at[0] - Math.sin(b.yaw) * v[0] * dt, at[1] - Math.cos(b.yaw) * v[0] * dt];
  /* it leans out of a turn on its springs, and dips as it brakes */
  const e = Math.min(1, dt * 2);
  b.roll = (b.roll ?? 0) + ((dt ? turn / dt : 0) * -0.1 - (b.roll ?? 0)) * e;
  b.pitch = (b.pitch ?? 0) + ((PS.calm || halt ? 0 : Math.sin(v[1] * 0.12) * 0.008) - (b.pitch ?? 0)) * e;
}

/** the big missile: raised, launched, and a new one slid into place */
/** a big missile leaves p and chases you: roll as it closes in, or shoot it down */
export function bigMissile(p: V3) {
  const T = 3.6;
  shootAt(p, 0, T, 0.4, { rk: true, arc: 12 });
  const m = G.bul[G.bul.length - 1];
  m.big = 1;
  m.hp = 4;
  m.due = aimYou(p, 0, T, 0).T;
  crunch(0.5, 0.9, 700);
}
export function ironMissile(b: Boss, dt: number) {
  b.mslT = (b.mslT ?? 9) - dt;
  if (b.mslT <= 0 && !b.msl) {
    popText(W / 2, H * 0.2, 'Big missile rising!', look.core, 2);
    announce(`${look.name} is raising its big missile. It will chase you: roll as it closes in, or shoot it down.`);
    tone(120, 340, RAISE, 'sawtooth', 0.05);
    b.msl = 0.001;
  }
  if (b.msl == null || b.msl === 0) return;
  if (!b.gone1) {
    b.msl = Math.min(1, b.msl + dt / RAISE);
    if (b.msl < 1) return;
    const n = ironNose(b),
      p = bWorld(n[0], n[1], n[2], 0);
    bigMissile(p);
    (b.smk ??= []).push({ p: [0, 6, 22], t: 0 }, { p: [3, 2, 20], t: 0 }, { p: [-3, 2, 20], t: 0 });
    b.gone1 = 1;
    return;
  }
  /* (the empty arm comes down, and loads again) */
  b.msl = Math.max(0, b.msl - dt / 3);
  if (!b.msl) {
    b.gone1 = undefined;
    b.mslT = NEXT + Math.random() * 5;
  }
}

/** can weapon i be brought to bear on you now */
const bears = (b: Boss, i: number) => {
  const [rest, half] = ironArc(i);
  return Math.abs(wrap(levAim(b, IRON_POS[i]) - rest)) < half;
};
/** its pods and guns turning: onto you just before they fire, otherwise watching their own side */
export function ironAim(b: Boss, f: AirFight, dt: number) {
  for (const g of b.segs) {
    if (g.gone) continue;
    const [rest, half] = ironArc(g.i),
      on = (g.lock ?? 0) > b.t,
      o = IRON_POS[g.i],
      idle = 0.3 * Math.sin(b.t * (0.4 + g.i * 0.06) + g.i * 2),
      want = clamp(on || g.i > 3 ? wrap(levAim(b, o) - rest) : idle, -half, half),
      now = wrap((g.yw ?? rest) - rest),
      sp = (on ? 3.6 : 1.2) * dt,
      q = bLocal(f.p),
      el = g.i < 4 ? (on ? 0.55 : 0.2) : clamp(Math.atan2(q[1] - o[1], Math.hypot(q[0] - o[0], q[2] - o[2])), -0.1, 1);
    g.yw = rest + now + clamp(want - now, -sp, sp);
    g.el = (g.el ?? 0.2) + (el - (g.el ?? 0.2)) * Math.min(1, dt * 3);
  }
}

/** rockets from every pod that can reach you, one pod after another; then its guns */
export function ironFire(b: Boss, alive: BossSeg[], bare: boolean) {
  const rip = (b.rip ??= []),
    up = (...q: number[]) => q.filter((i) => alive.some((g) => g.i === i) && bears(b, i));
  if (bare) {
    for (let k = 0; k < 8; k++) rip.push({ at: b.t + k * 0.16, i: -1, k, sp: (k - 3.5) * 3 });
    return;
  }
  const sets = [up(0, 1, 2, 3), up(4, 5)],
    first = b.emit++ % 2,
    set = sets[first].length ? first : 1 - first;
  if (!sets[set].length) {
    b.fireT *= 0.4;
    return;
  }
  sets[set].forEach((i, j) => {
    const at = b.t + 0.6 + j * 0.45,
      dir = Math.random() < 0.5 ? -1 : 1;
    b.segs[i].lock = at + 1;
    if (set === 0) for (let k = 0; k < 6; k++) rip.push({ at: at + k * 0.09, i, k, sp: (k - 2.5) * 4 });
    else for (let k = 0; k < 8; k++) rip.push({ at: at + k * 0.1, i, k: k % 2, sp: dir * (k - 3.5) * 2.4 });
  });
  b.fireT *= 0.9;
}
