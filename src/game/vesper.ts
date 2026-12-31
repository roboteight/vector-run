/* The Vesper in the open: a tilt-rotor gunship. Hovering, it slides round you with its nose to you and works through its
   weapons. Then its rotors tip forward, and it's a plane: it either sweeps past you with every gun going, or comes
   straight at you. The rotors take a second to tip, so you always see it coming. */
import { H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { popText } from '../render/fx';
import { S as PS } from '../settings';
import type { AirFight, Boss, BossSeg, V2 } from '../types';
import { airVel } from './airfight';
import { beamAt } from './beam';
import { bLocal, bWorld, levAim, look } from './bossShape';
import { shootAt } from './combat';
import { ramming, startRam } from './gunship';
import { vesperBend } from './towers';
import { isVGun, TILT, V_LASER, vesperArc, vesperLens, VESPER_POS } from './vesperShape';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** how far from the middle it ranges, how fast it slides and flies, and how fast it turns hovering and flying */
const RANGE = 95,
  SLIDE = 30,
  FLY = 88,
  TURN = 0.5,
  BANK = 1.5,
  /** how long its rotors take to tip before a pass, and how long the pass lasts */
  TIP = 1.1,
  PASS = 4.2;

/** where it goes; returns its height over the ground */
export function vesperFly(b: Boss, f: AirFight, dt: number): number {
  const at = b.at!,
    still = b.phase !== 'fight',
    ease = (n: number) => Math.min(1, dt * n),
    me: V2 = [f.p[0] - at[0], f.p[2] - at[1]],
    d = Math.hypot(...me) || 1;
  if (still) b.ram = undefined;
  const pass = (b.dash ?? 0) > 0,
    tilt = b.ram || pass ? TILT : 0;
  b.tlt = (b.tlt ?? 0) + (tilt - (b.tlt ?? 0)) * ease(tilt ? 3.2 : 1.6);
  if (b.ram) return ramming(b, f, dt);
  if (b.hub) b.hub = undefined;
  const v = (b.mv ??= [0, 0]),
    y = b.yaw ?? 0;
  if (pass) b.dash! -= dt;
  b.dashN = (b.dashN ?? 7) - dt;
  if (!pass && b.dashN <= 0 && !still && !b.lz) {
    b.dashN = (b.loop ? 9 : 11.5) + Math.random() * 3;
    /* (every other time, if you can see it, it comes straight at you) */
    const off = Math.abs(wrap(Math.atan2(-me[0], -me[1]) - f.yaw));
    if (d > 70 && off < 1 && (b.runs = (b.runs ?? 0) + 1) % 2 === 0) {
      startRam(b);
      return b.hgt!;
    }
    b.dash = TIP + PASS;
    const s = Math.random() < 0.5 ? -1 : 1;
    b.goal = [f.p[0] + (me[0] / d) * 95 - (me[1] / d) * 42 * s, f.p[2] + (me[1] / d) * 95 + (me[0] / d) * 42 * s];
    popText(W / 2, H * 0.2, 'Rotors forward!', look.core, 1.8);
    announce(`${look.name} is tipping its rotors forward for a pass at you.`);
    tone(120, 520, TIP, 'sawtooth', 0.06);
  }
  const flying = (b.dash ?? 0) > 0 && b.dash! < PASS;
  if (!b.goal || Math.hypot(b.goal[0] - at[0], b.goal[1] - at[1]) < (flying ? 22 : 12)) {
    if (flying) b.dash = 0;
    const a = Math.random() * 6.283,
      r = Math.sqrt(Math.random()) * RANGE;
    b.goal = [f.c[0] + Math.sin(a) * r, f.c[2] + Math.cos(a) * r];
  }
  const gx = b.goal[0] - at[0],
    gz = b.goal[1] - at[1],
    gd = Math.hypot(gx, gz) || 1,
    /* (while the rotors tip it hangs there) */
    sp = still || ((b.dash ?? 0) > 0 && !flying) ? 0 : flying ? FLY : SLIDE,
    k = ease(flying ? 1.7 : 1.1);
  /* (between the towers, if it can) */
  const bend = still ? [0, 0] : vesperBend(at, [(gx / gd) * sp, (gz / gd) * sp], b.hgt);
  v[0] += ((gx / gd) * sp + bend[0] - v[0]) * k;
  v[1] += ((gz / gd) * sp + bend[1] - v[1]) * k;
  const x = at[0] + v[0] * dt - f.c[0],
    z = at[1] + v[1] * dt - f.c[2],
    most = Math.min(1, 250 / (Math.hypot(x, z) || 1));
  b.at = [f.c[0] + x * most, f.c[2] + z * most];
  /* hovering its nose follows you; flying it points the way it's going */
  const want = flying ? Math.atan2(-v[0], -v[1]) : Math.atan2(-me[0], -me[1]),
    rate = (flying ? BANK : TURN) * dt,
    turn = clamp(wrap(want - y), -rate, rate);
  if (!still) b.yaw = wrap(y + turn);
  const ahead = -Math.sin(y) * v[0] - Math.cos(y) * v[1],
    right = Math.cos(y) * v[0] - Math.sin(y) * v[1],
    sway = PS.calm ? 0 : Math.sin(b.t * 1.1) * 0.025,
    lean = flying ? clamp((turn / Math.max(dt, 1e-3)) * 0.35, -0.5, 0.5) : clamp(-right * 0.009, -0.24, 0.24) + sway;
  b.pitch = (b.pitch ?? 0) + (clamp(-ahead * (flying ? 0.0015 : 0.006), -0.2, 0.15) - (b.pitch ?? 0)) * ease(2);
  b.roll = (b.roll ?? 0) + (lean - (b.roll ?? 0)) * ease(2.4);
  /* (shot down, it spins slowly to the ground as it burns) */
  if (b.phase === 'die') {
    b.hgt = Math.max(12, (b.hgt ?? 32) - dt * 9);
    b.yaw = wrap(y + dt * 0.9);
    b.roll += dt * 0.12;
    return b.hgt;
  }
  /* over a city it takes the fight up over the rooftops and back down to the streets, in turn */
  if (f.towers && !still && !flying && (b.lvT = (b.lvT ?? 15) - dt) <= 0) {
    b.lvT = 17 + Math.random() * 5;
    b.top = b.top ? undefined : 1;
    popText(W / 2, H * 0.2, b.top ? 'Climbing over the rooftops!' : 'Diving to the streets!', look.core, 1.8);
    announce(b.top ? `${look.name} is climbing over the rooftops.` : `${look.name} is diving back down to the streets.`);
  }
  const h = (f.towers ? (b.top ? 146 : 27) : 32) + Math.sin(b.t * 0.4) * (PS.calm ? 3 : f.towers ? 4 : 9),
    was = b.hgt ?? h,
    rise = (h - was) * ease(1.6);
  /* (never faster than you can comfortably follow) */
  return (b.hgt = was + (f.towers ? clamp(rise, -15 * dt, 15 * dt) : rise));
}

/** can weapon i be brought to bear on you now */
const bears = (b: Boss, i: number) => {
  const [rest, half] = vesperArc(i);
  return Math.abs(wrap(levAim(b, VESPER_POS[i]) - rest)) < half;
};
/** its guns and launchers turning, their barrels spinning up, and its laser */
export function vesperAim(b: Boss, f: AirFight, dt: number) {
  for (const g of b.segs) {
    if (g.gone || g.i === V_LASER) continue;
    const [rest, half] = vesperArc(g.i),
      on = (g.lock ?? 0) > b.t || (b.dash ?? 0) > 0,
      o = VESPER_POS[g.i],
      idle = 0.3 * Math.sin(b.t * (0.5 + g.i * 0.05) + g.i * 2),
      want = on ? clamp(wrap(levAim(b, o) - rest), -half, half) : Math.min(half, 1) * idle,
      now = wrap((g.yw ?? rest) - rest),
      sp = (on ? 4 : 1.4) * dt,
      q = bLocal(f.p),
      el = on ? clamp(Math.atan2(q[1] - o[1], Math.hypot(q[0] - o[0], q[2] - o[2])), g.i > 5 && g.i < 8 ? -0.35 : -0.6, g.i > 5 && g.i < 8 ? 0.2 : 0.7) : 0;
    g.yw = rest + now + clamp(want - now, -sp, sp);
    g.el = (g.el ?? 0) + (el - (g.el ?? 0)) * Math.min(1, dt * 4);
    if (isVGun(g.i)) g.spn = (g.spn ?? 0) + dt * (on ? 26 : 1.2);
  }
  laser(b, f, dt);
}
/** the cannon under its belly: it follows you as it charges, then sweeps across the course you were on */
function laser(b: Boss, f: AirFight, dt: number) {
  const g = b.segs[V_LASER];
  if (g.gone || b.ram || (b.dash ?? 0) > 0) {
    b.lz = undefined;
    b.lzN = Math.max(b.lzN ?? 0, 2.5);
    return;
  }
  const o = VESPER_POS[V_LASER],
    q = bLocal(f.p),
    [, half] = vesperArc(V_LASER),
    sp = (b.lz === 'aim' ? 2.6 : b.lz === 'fire' ? 0.3 : 0.6) * dt,
    y = b.lzY ?? 0,
    e = b.lzE ?? 0;
  b.lzY = clamp(y + clamp(wrap(levAim(b, o) - y), -sp, sp), -half, half);
  b.lzE = e + clamp(clamp(Math.atan2(q[1] - o[1], Math.hypot(q[0] - o[0], q[2] - o[2])), -1, 0.3) - e, -sp, sp);
  if (!b.lz) {
    b.lzN = (b.lzN ?? 6) - dt;
    if (b.lzN > 0 || !bears(b, V_LASER)) return;
    b.lz = 'aim';
    b.lzT = 0;
    popText(W / 2, H * 0.2, 'Laser cannon!', look.core, 1.8);
    announce(`${look.name} is charging its laser cannon. Get ready to dodge.`);
    tone(300, 1400, 1.7, 'sawtooth', 0.05);
    return;
  }
  b.lzT = (b.lzT ?? 0) + dt;
  if (b.lz === 'aim') {
    if (b.lzT < 1.8) return;
    b.lz = 'fire';
    b.lzT = 0;
    b.lzD = Math.random() < 0.5 ? -1 : 1;
    b.lzB = -b.lzD * 16;
    b.lzS = 0;
    b.lzO = { p: [...f.p], v: [...airVel(f)] };
    tone(70, 50, 1.9, 'sawtooth', 0.12);
    crunch(0.4, 1.8, 1200);
    return;
  }
  const was = b.lzS ?? 0;
  b.lzS = Math.min(32, (b.lzT / 1.8) * 32);
  const at = bWorld(...vesperLens(b), 0);
  for (let k = Math.floor(was / 1.6); k < Math.floor(b.lzS / 1.6); k++) shootAt(at, 0, 0.3, 0, { tr: true, quiet: true }, beamAt(b, at));
  if (b.lzT >= 1.8) {
    b.lz = undefined;
    b.lzN = (b.loop ? 8 : 10.5) + Math.random() * 4;
  }
}

/** its attacks in turn: the wing guns in pairs, then its missile launchers; Prime's tail joins in. On a pass, all its
    guns at once */
export function vesperFire(b: Boss, alive: BossSeg[], bare: boolean) {
  const rip = (b.rip ??= []),
    up = (...q: number[]) => q.filter((i) => alive.some((g) => g.i === i) && bears(b, i)),
    run = (b.dash ?? 0) > 0;
  if (b.ram || b.lz === 'fire') return;
  if (bare) {
    b.fireT *= 0.5;
    for (let k = 0; k < 12; k++) rip.push({ at: b.t + k * 0.09, i: -1, k, sp: (k - 5.5) * 2.4 });
    return;
  }
  const guns = up(0, 1, 2, 3, 4, 5, 11),
    pods = up(6, 7, 9, 10),
    burst = (i: number, at: number, n: number, wide: number) => {
      const dir = Math.random() < 0.5 ? -1 : 1;
      b.segs[i].lock = at + n * 0.06 + 0.3;
      /* (it walks across you, so there's a way out) */
      for (let k = 0; k < n; k++) rip.push({ at: at + k * 0.06, i, k, sp: dir * (k / (n - 1) - 0.5) * wide });
    },
    launch = (i: number, at: number) => {
      b.segs[i].lock = at + 1.1;
      for (let k = 0; k < 6; k++) rip.push({ at: at + k * 0.15, i, k, sp: (k - 2.5) * 6 });
    },
    n = b.emit++;
  if (run) {
    guns.filter((_, j) => j % 2 === n % 2 || b.loop).forEach((i, j) => burst(i, b.t + 0.25 + j * 0.1, 16, 20));
    b.fireT *= 0.55;
  } else if ((n % 2 && pods.length) || !guns.length) {
    /* (two launchers at a time at most: Prime's wings, then its tail) */
    const some = pods.length > 2 ? (n % 4 === 1 ? pods.filter((i) => i < 8) : pods.filter((i) => i > 8)) : pods;
    some.forEach((i, j) => launch(i, b.t + 0.6 + j * 0.35));
    if (b.loop && guns.length) burst(guns[n % guns.length], b.t + 0.9, 18, 20);
    if (!pods.length) b.fireT *= 0.4;
  } else {
    /* a pair of guns, one from each wing if it can, a different pair each time */
    const p = [guns[(n >> 1) % guns.length], guns[((n >> 1) + Math.ceil(guns.length / 2)) % guns.length]];
    [...new Set(p)].forEach((i, j) => burst(i, b.t + 0.5 + j * 0.25, 22, b.loop ? 18 : 24));
  }
  /* (the fewer weapons it has left, the faster it works them) */
  b.fireT *= (b.loop ? 0.6 : 0.8) * (0.6 + 0.4 * (alive.length / b.segs.length));
}
