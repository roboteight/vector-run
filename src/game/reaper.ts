/* The Reaper in the open: it hovers round the arena keeping its drum toward you, more slowly than you can circle, so you can
   get behind it. Its gatlings and missile turrets follow you, its scythes wind up and slash, throwing a fan of fire, and it
   charges you, its drum screaming. The more of it you shoot away, the faster and wilder it gets. */
import { tone } from '../audio/sfx';
import { S as PS } from '../settings';
import type { AirFight, Boss, BossSeg, V2 } from '../types';
import { bLocal, levAim } from './bossShape';
import { ramming, startRam } from './gunship';
import { isScythe, reaperArc, reaperPos, REST } from './reaperShape';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** how far from the middle it ranges, how fast, how quickly it turns, how high its middle rides, and a scythe's wind-up */
const RANGE = 135,
  SPEED = 24,
  TURN = 0.3,
  RIDE = 17.5,
  WIND = 0.9;

/** where it goes; returns its height over the ground */
export function reaperFly(b: Boss, f: AirFight, dt: number): number {
  const at = b.at!,
    S = b.S || 1,
    me: V2 = [f.p[0] - at[0], f.p[2] - at[1]],
    d = Math.hypot(...me) || 1,
    still = b.phase !== 'fight',
    lost = b.segs.filter((g) => g.gone).length / b.segs.length;
  if (still) b.ram = undefined;
  if (b.ram) return ramming(b, f, dt);
  /* (after a charge, what you circle eases back to where it is now) */
  if (b.hub) {
    const x = at[0] - b.hub[0],
      z = at[1] - b.hub[1],
      far = Math.hypot(x, z),
      k = Math.min(1, (40 * dt) / (far || 1));
    if (far < 2) b.hub = undefined;
    else b.hub = [b.hub[0] + x * k, b.hub[1] + z * k];
  }
  b.dashN = (b.dashN ?? 9) - dt;
  if (b.dashN <= 0 && !still && d > 70 && Math.abs(wrap(Math.atan2(-me[0], -me[1]) - f.yaw)) < 1) {
    b.dashN = (b.loop ? 8 : 11) + Math.random() * 3 - lost * 4;
    startRam(b);
    return b.hgt!;
  }
  if (!b.goal || Math.hypot(b.goal[0] - at[0], b.goal[1] - at[1]) < 14) {
    const a = Math.random() * 6.283,
      r = Math.sqrt(Math.random()) * RANGE;
    b.goal = [f.c[0] + Math.sin(a) * r, f.c[2] + Math.cos(a) * r];
  }
  const gx = b.goal[0] - at[0],
    gz = b.goal[1] - at[1],
    gd = Math.hypot(gx, gz) || 1,
    sp = still ? 0 : SPEED * (1 + lost * 0.6),
    v = (b.mv ??= [0, 0]),
    k = Math.min(1, dt * 0.9);
  v[0] += ((gx / gd) * sp - v[0]) * k;
  v[1] += ((gz / gd) * sp - v[1]) * k;
  const x = at[0] + v[0] * dt - f.c[0],
    z = at[1] + v[1] * dt - f.c[2],
    most = Math.min(1, 260 / (Math.hypot(x, z) || 1));
  b.at = [f.c[0] + x * most, f.c[2] + z * most];
  const y = b.yaw ?? 0,
    right = Math.cos(y) * v[0] - Math.sin(y) * v[1],
    ahead = -Math.sin(y) * v[0] - Math.cos(y) * v[1],
    e = Math.min(1, dt * 2);
  if (!still) b.yaw = wrap(y + clamp(wrap(Math.atan2(-me[0], -me[1]) - y), -TURN * dt, TURN * dt));
  b.pitch = (b.pitch ?? 0) + (clamp(-ahead * 0.003, -0.08, 0.08) - (b.pitch ?? 0)) * e;
  b.roll = (b.roll ?? 0) + (clamp(-right * 0.005, -0.12, 0.12) - (b.roll ?? 0)) * e;
  const h = b.phase === 'die' ? 13 * S : (RIDE + (PS.calm ? 0 : Math.sin(b.t * 2.2) * 0.8)) * S;
  return (b.hgt = (b.hgt ?? h) + (h - (b.hgt ?? h)) * Math.min(1, dt * 1.8));
}

/** its guns and turrets turning to follow you, and its scythes: resting, wound up high, then down in a slash */
export function reaperAim(b: Boss, f: AirFight, dt: number) {
  const q = bLocal(f.p);
  for (const g of b.segs) {
    if (g.gone || g.i > 5) continue;
    if (isScythe(g.i)) {
      const left = (g.lock ?? -9) - b.t,
        up = b.ram ? 1.1 : left > 0 ? 1.35 : left > -0.35 ? -0.12 : REST + (PS.calm ? 0 : Math.sin(b.t * 1.3 + g.i) * 0.05),
        /* (it swings in as it comes down) */
        inn = left > -0.35 && left <= 0 ? 0.55 : 0.1,
        fast = left > -0.35 && left <= 0 ? 16 : 4;
      g.el = (g.el ?? REST) + (up - (g.el ?? REST)) * Math.min(1, dt * fast);
      g.yw = (g.yw ?? 0.1) + (inn - (g.yw ?? 0.1)) * Math.min(1, dt * fast);
      continue;
    }
    const [rest, half] = reaperArc(g.i),
      o = reaperPos(g.i, b),
      on = (g.lock ?? 0) > b.t,
      now = wrap((g.yw ?? rest) - rest),
      want = clamp(wrap(levAim(b, o) - rest), -half, half),
      sp = (on ? 3 : 1.6) * dt,
      /* (a turret turns whichever way is shorter) */
      step = half > 3 ? wrap(want - now) : want - now,
      el = g.i > 1 ? (on ? 0.5 : 0.12) : clamp(Math.atan2(q[1] - o[1], Math.hypot(q[0] - o[0], q[2] - o[2])), -0.15, 1);
    g.yw = wrap(rest + now + clamp(step, -sp, sp));
    g.el = (g.el ?? 0) + (el - (g.el ?? 0)) * Math.min(1, dt * 3);
  }
}

/** its attacks in turn: gatlings, missiles, scythes. Stripped, it fires from over its drum */
export function reaperFire(b: Boss, alive: BossSeg[], bare: boolean) {
  if (b.ram) return;
  const rip = (b.rip ??= []),
    has = (i: number) => alive.some((g) => g.i === i);
  if (![0, 1, 2, 3, 4, 5].some(has) || bare) {
    for (let k = 0; k < 12; k++) rip.push({ at: b.t + 0.3 + k * 0.09, i: -1, k, sp: (k % 6 - 2.5) * 4 });
    b.fireT *= 0.75;
    return;
  }
  /* (a gatling only fires if it can be brought to bear) */
  const bears = (i: number) => {
      const [rest, half] = reaperArc(i);
      return Math.abs(wrap(levAim(b, reaperPos(i, b)) - rest)) < half;
    },
    sets = [[0, 1].filter((i) => has(i) && bears(i)), [2, 3].filter(has), [4, 5].filter(has)];
  let set = b.emit++ % 3;
  for (let n = 0; n < 3 && !sets[set].length; n++) set = (set + 1) % 3;
  if (!sets[set].length) {
    b.fireT *= 0.4;
    return;
  }
  sets[set].forEach((i, j) => {
    if (set === 0) {
      const at = b.t + 0.5 + j * 0.25,
        dir = Math.random() < 0.5 ? -1 : 1;
      b.segs[i].lock = at + 1.4;
      for (let k = 0; k < 14; k++) rip.push({ at: at + k * 0.075, i, k, sp: dir * (k - 6.5) * 1.6 });
    } else if (set === 1) {
      const at = b.t + 0.6 + j * 0.5;
      b.segs[i].lock = at + 0.8;
      for (let k = 0; k < 6; k++) rip.push({ at: at + k * 0.11, i, k, sp: (k - 2.5) * 5 });
    } else {
      /* one arm, then the other */
      const at = b.t + WIND + j * 0.65;
      b.segs[i].lock = at;
      for (let k = 0; k < 7; k++) rip.push({ at: at + 0.08, i, k, sp: (k - 3) * 4.5 });
    }
  });
  if (set === 2) tone(220, 620, WIND, 'sawtooth', 0.05);
  b.fireT *= 0.85 - 0.25 * (1 - alive.length / b.segs.length);
}
