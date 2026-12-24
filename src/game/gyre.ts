/* The Gyre in the open. It comes at you as a ball, then opens and fights on six legs, its top half turning to follow you. Its two
   Gatling guns come first: they're all that can be hurt while it rolls, and it keeps rolling, shooting from both sides and hurling itself at you, until
   they're gone (or it's been long enough). Then it has to open up. Each time it loses a leg, and every so often anyway, it folds itself up again. Break
   three of its knees and it comes down for good: it can't roll, and its reactor can rise, but its guns fight on. */
import { H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { popText } from '../render/fx';
import { S as PS } from '../settings';
import { G } from '../state';
import type { AirFight, Boss, BossSeg, V2, V3 } from '../types';
import { radio } from '../ui/radio';
import { bLocal, levAim, look } from './bossShape';
import { ramming, startRam } from './gunship';
import { BALL, G_FALL, G_LIES, G_STAND, gRest, gyreArc, gyrePos, isGat, isGLeg, isGPod, podSearch, podsUp, shut } from './gyreShape';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  ease = (t: number) => t * t * (3 - 2 * t);
/** how far from the middle it goes; how fast it walks, turns and rolls */
const RANGE = 95,
  WALK = 11,
  TURN = 0.3,
  ROLL = 50,
  WHEEL = 1.15,
  /** seconds on its legs, folding up, rolling, and opening */
  ON_LEGS = 16,
  FOLD = 1.4,
  ROLLS = 8,
  /** and rolling with a gun left */
  ARMED = 26,
  OPEN = 1.7,
  STRETCH = 13,
  STEP_T = 0.62,
  LIFT = 13;

export const gunsLeft = (b: Boss) => b.segs.filter((g) => isGat(g.i) && !g.gone).length;
export const gLegsLost = (b: Boss) => b.segs.filter((g) => isGLeg(g.i) && g.gone).length;
export const gLegsLeft = (b: Boss) => Math.max(0, G_FALL - gLegsLost(b));

/** where it goes; returns the height of its middle over the ground */
export function gyreMove(b: Boss, f: AirFight, dt: number): number {
  const S = b.S || 1;
  if (b.orb == null) {
    b.orb = 1;
    b.orbP = 'roll';
    b.orbT = 0;
    b.hgt = BALL;
  }
  if (b.phase === 'die') return b.hgt! * S;
  /* (it waits as a ball until you've chosen how to fight it) */
  if (b.phase !== 'fight') return BALL * S;
  b.orbT = (b.orbT ?? 0) + dt;
  const at = b.at!,
    y = b.yaw ?? 0,
    tall = G_STAND - gLegsLost(b) * 2.5 + (PS.calm ? 0 : Math.sin(b.t * 1.3) * 0.7);
  if (b.crip) {
    if (b.crip === 'fall') {
      b.cvy = (b.cvy ?? 0) - 42 * dt;
      b.hgt = b.hgt! + (b.cvy * dt) / S;
      if (b.hgt <= G_LIES) {
        b.hgt = G_LIES;
        b.crip = 'down';
        landed(b);
      }
    }
    return b.hgt! * S;
  }
  if (b.orbP === 'walk') {
    if (!b.goal || Math.hypot(b.goal[0] - at[0], b.goal[1] - at[1]) < 20) b.goal = spot(f, RANGE);
    b.yaw = wrap(y + clamp(wrap(Math.atan2(at[0] - b.goal[0], at[1] - b.goal[1]) - y), -TURN * dt, TURN * dt));
    b.way = (b.way ?? 0) + (WALK * (1 - gLegsLost(b) * 0.15) - (b.way ?? 0)) * Math.min(1, dt * 1.2);
    b.at = [at[0] - Math.sin(b.yaw) * b.way * dt, at[1] - Math.cos(b.yaw) * b.way * dt];
    b.hgt = b.hgt! + (tall - b.hgt!) * Math.min(1, dt * 2);
    if (b.orbT > ON_LEGS * (b.loop ? 0.8 : 1) && !b.rip?.length) fold(b);
  } else if (b.orbP === 'shut') {
    b.orb = Math.min(1, b.orb + dt / FOLD);
    b.way = 0;
    b.tw = wrap((b.tw ?? 0) * Math.max(0, 1 - dt * 5));
    b.hgt = b.from! + (BALL - b.from!) * ease(b.orb);
    if (b.orb >= 1) {
      b.tw = 0;
      b.orbP = 'roll';
      b.orbT = 0;
      b.legs = undefined;
      b.rams = 0;
      b.mv = [0, 0];
      b.goal = spot(f, RANGE);
      crunch(0.5, 0.5, 500);
    }
  } else if (b.orbP === 'roll') return roll(b, f, dt);
  else {
    /* it brakes, comes upright, and opens */
    b.way = (b.way ?? 0) * Math.max(0, 1 - dt * 4);
    const a = wrap(b.rla ?? 0),
      still = Math.abs(a) < 0.03;
    b.rla = still ? 0 : a - clamp(a, -4 * dt, 4 * dt);
    if (still) {
      if (b.orb === 1) tone(90, 380, OPEN, 'sawtooth', 0.06);
      b.orb = Math.max(0, b.orb! - dt / OPEN);
    }
    b.hgt = BALL + (tall - BALL) * ease(1 - b.orb!);
    if (!b.orb) {
      b.orbP = 'walk';
      b.orbT = 0;
      b.goal = undefined;
      b.fireT = Math.min(b.fireT, 1);
    }
  }
  return b.hgt! * S;
}
function fold(b: Boss) {
  b.orbP = 'shut';
  b.orbT = 0;
  b.from = b.hgt;
  b.rip = [];
  popText(W / 2, H * 0.2, 'It’s folding up!', look.core, 1.8);
  announce(`${look.name} is folding into a ball. ${gunsLeft(b) ? 'Only its guns can be hurt while it rolls.' : 'Nothing can hurt it while it rolls.'} Get ready to roll yourself.`);
  tone(420, 90, FOLD, 'sawtooth', 0.06);
}
const spot = (f: AirFight, r: number): V2 => {
  const a = Math.random() * 6.283,
    k = Math.sqrt(0.25 + Math.random() * 0.75) * r;
  return [f.c[0] + Math.sin(a) * k, f.c[2] + Math.cos(a) * k];
};
/** rolling: from place to place, then straight at you off the ground, and down again with a bounce */
function roll(b: Boss, f: AirFight, dt: number): number {
  const S = b.S || 1,
    v = (b.mv ??= [0, 0]);
  if (b.ram) {
    b.hgt = b.hgt! * S;
    ramming(b, f, dt);
    b.hgt /= S;
    if (b.ram === 'aim') b.hgt = BALL;
    else b.air = 1;
    b.cvy = 0;
    /* (once it's past you it comes down and turns, instead of sailing off out of the arena) */
    if (b.ram === 'past' && Math.hypot(b.at![0] - f.c[0], b.at![1] - f.c[2]) > RANGE + 25) {
      b.ram = undefined;
      b.goal = spot(f, RANGE * 0.6);
    }
  } else {
    if (!b.goal || Math.hypot(b.goal[0] - b.at![0], b.goal[1] - b.at![1]) < 30) b.goal = spot(f, RANGE);
    const sp = Math.hypot(...v),
      now = sp > 2 ? Math.atan2(-v[0], -v[1]) : (b.yaw ?? 0),
      want = Math.atan2(b.at![0] - b.goal[0], b.at![1] - b.goal[1]),
      /* (carried out past the edge by a charge, it digs in and comes round) */
      out = Math.hypot(b.at![0] - f.c[0], b.at![1] - f.c[2]) > RANGE + 45,
      wheel = (out ? 3 : WHEEL) * dt,
      a = wrap(now + clamp(wrap(want - now), -wheel, wheel)),
      go = sp + clamp(ROLL - sp, -110 * dt, 34 * dt);
    v[0] = -Math.sin(a) * go;
    v[1] = -Math.cos(a) * go;
    b.yaw = a;
    b.at = [b.at![0] + v[0] * dt, b.at![1] + v[1] * dt];
    if (b.air) {
      b.cvy = (b.cvy ?? 0) - 100 * dt;
      b.hgt = b.hgt! + (b.cvy * dt) / S;
      if (b.hgt <= BALL) {
        b.hgt = BALL;
        crunch(0.5, 0.7, 380);
        tone(58, 30, 0.5, 'sine', 0.16);
        if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.25);
        /* (it bounces until there's nothing left in it) */
        if (b.cvy < -30) b.cvy *= -0.38;
        else b.air = undefined;
      }
    }
    /* (with its guns on, it keeps at it) */
    const armed = gunsLeft(b) > 0 && b.orbT! < ARMED,
      most = armed ? 4 : b.loop ? 2 : 1;
    if (!b.air && (b.rams ?? 0) < most && b.orbT! > 2.6 + (b.rams ?? 0) * 6 && b.t > 6) {
      b.rams = (b.rams ?? 0) + 1;
      startRam(b);
    } else if (!b.air && !armed && (b.rams ?? 0) >= 1 && b.orbT! > ROLLS && !out) {
      b.orbP = 'open';
      b.orbT = 0;
      b.way = 0;
      announce(`${look.name} is opening up. Shoot its knees.`);
    }
  }
  /* (level on its axle, whatever it's doing, and turning as fast as it's moving) */
  b.pitch = b.roll = 0;
  b.rla = (b.rla ?? 0) + (Math.hypot(...v) / (BALL * S)) * dt * (b.ram === 'aim' ? 3 : 1);
  return b.hgt! * S;
}
function landed(b: Boss) {
  crunch(0.8, 1.4, 400);
  tone(55, 28, 1.1, 'sawtooth', 0.18);
  if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.5);
  popText(W / 2, H * 0.2, look.name + ' is down!', look.col, 2.4);
  announce(`${look.name} is down and can’t roll any more. Its guns are still turning. Shoot its reactor whenever it rises.`);
  radio('copilot', 'It’s not rolling anywhere now!', 'Watch those guns, and hit the reactor when it comes up.');
  b.way = 0;
}

/** its feet, once its body is in place: three at a time, planted while the other three step */
export function gyreFeet(b: Boss, f: AirFight, dt: number) {
  if (shut(b) > 0.95) return void (b.legs = undefined);
  const S = b.S || 1,
    c = Math.cos(b.yaw ?? 0),
    s = Math.sin(b.yaw ?? 0),
    rest = (i: number): V2 => {
      const r = gRest(i, b.crip === 'down');
      return [b.at![0] + (r[0] * c + r[1] * s) * S, b.at![1] + (-r[0] * s + r[1] * c) * S];
    },
    legs = (b.legs ??= Array.from({ length: 6 }, (_, i) => ({ now: [0, 0, 0] as V3, at: rest(i), from: rest(i), to: rest(i), t: 1 }))),
    set = (i: number) => ((i >> 1) + i) % 2,
    busy = [0, 1].map((k) => legs.some((l, i) => set(i) === k && l.t < 1 && !b.segs[i].gone));
  for (let i = 0; i < 6; i++) {
    const l = legs[i];
    if (b.segs[i].gone) continue;
    const r = rest(i);
    if (l.t >= 1 && Math.hypot(r[0] - l.at[0], r[1] - l.at[1]) > (b.crip ? 3 : STRETCH * S) && (b.crip || !busy[1 - set(i)])) {
      l.t = 0;
      l.from = [...l.at];
      busy[set(i)] = true;
    }
    let up = 0;
    if (l.t < 1) {
      l.t = Math.min(1, l.t + dt / STEP_T);
      const e = ease(l.t),
        far = b.crip ? 0 : 7 * S;
      l.to = [r[0] - s * far, r[1] - c * far];
      l.at = [l.from[0] + (l.to[0] - l.from[0]) * e, l.from[1] + (l.to[1] - l.from[1]) * e];
      up = Math.sin(e * Math.PI) * (b.crip ? 5 : LIFT) * S;
      if (l.t >= 1 && b.phase === 'fight') tone(74, 38, 0.18, 'sine', 0.06);
    }
    l.now = bLocal([l.at[0], f.ground + up, l.at[1]]);
  }
}

/** its top half turning onto you, and its weapons on it. Shut, nothing's within reach */
export function gyreAim(b: Boss, f: AirFight, dt: number) {
  const ball = shut(b) > 0.35,
    /* (rolling, a turn leaves its guns pointing the old way; then they come round to the front again) */
    swung = wrap((b.yaw ?? 0) - (b.wasY ?? b.yaw ?? 0));
  b.wasY = b.yaw ?? 0;
  if (!ball) {
    const sp = (b.crip ? 1.5 : 1.1) * dt,
      t = b.tw ?? 0;
    b.tw = wrap(t + clamp(wrap(levAim(b, [0, 10, 0]) - t), -sp, sp));
  }
  for (const g of b.segs) {
    if (g.gone) continue;
    /* (its Gatling guns stick out of the ball either side, so they can always be hit) */
    g.hide = !isGat(g.i) && (ball || (!isGLeg(g.i) && podsUp(b) < 0.6)) ? 1 : 0;
    if (isGLeg(g.i)) continue;
    const [rest, half] = gyreArc(b, g.i),
      p = gyrePos(g.i, b),
      now = clamp(wrap((g.yw ?? rest) - rest), -half, half),
      on = (g.lock ?? 0) > b.t,
      want = clamp(wrap(levAim(b, p) + (isGPod(g.i) && !on ? podSearch(b, g.i) : 0) - rest), -half, half),
      sp = (isGPod(g.i) ? (on ? 5 : 1.5) : on ? 3.4 : 1.6) * dt,
      q = bLocal(f.p),
      to = Math.atan2(q[1] - p[1], Math.hypot(q[0] - p[0], q[2] - p[2])),
      el = isGPod(g.i) ? clamp(to + 0.25, 0, 0.8) : clamp(to, -0.35, 1);
    if (ball && isGat(g.i)) {
      const y = wrap((g.yw ?? 0) + swung);
      g.yw = y - clamp(y, -1.6 * dt, 1.6 * dt);
    } else if (isGPod(g.i)) {
      /* (held where it points in the world as the top half turns under it, and round the short way) */
      const to = wrap(rest + want - (g.yw ?? rest));
      g.yw = wrap((g.yw ?? rest) + clamp(to, -sp, sp));
    } else g.yw = wrap(rest + now + clamp(want - now, -sp, sp));
    g.el = (g.el ?? 0) + (el - (g.el ?? 0)) * Math.min(1, dt * 3);
    if (isGat(g.i)) g.spn = (g.spn ?? 0) + dt * ((g.lock ?? 0) > b.t ? 26 : 1);
  }
}

type Rip = NonNullable<Boss['rip']>;
export function gatlingBurst(b: Boss, rip: Rip, i: number, at: number, n: number, wide: number) {
  b.segs[i].lock = at + n * 0.055 + 0.4;
  const dir = i % 2 ? 1 : -1;
  for (let k = 0; k < n; k++) rip.push({ at: at + k * 0.055, i, k, sp: dir * ((k / (n - 1)) * 2 - 1) * wide });
  tone(50, 420, 0.7, 'sawtooth', 0.025);
}
/** its attacks in turn: missiles, guns, both together (and the Prime's grenades). Rolling, only its guns */
export function gyreFire(b: Boss, alive: BossSeg[], bare: boolean) {
  const rip = (b.rip ??= []),
    up = (...q: number[]) => q.filter((i) => alive.some((g) => g.i === i)),
    bears = (i: number) => {
      const [rest, half] = gyreArc(b, i);
      return Math.abs(wrap(levAim(b, gyrePos(i, b)) - rest)) < half + 0.25;
    };
  if (b.orbP !== 'walk' && !b.crip) {
    const on = b.orbP === 'roll' && !b.ram ? up(8, 9).filter(bears) : [];
    on.forEach((i) => gatlingBurst(b, rip, i, b.t + 0.3, 14, 18));
    b.fireT *= on.length ? 0.8 : 0.3;
    return;
  }
  if (bare) {
    for (let k = 0; k < 9; k++) rip.push({ at: b.t + 0.3 + k * 0.11, i: -1, k, sp: (k - 4) * 4 });
    return;
  }
  const sets = [up(6, 7), up(8, 9).filter(bears), up(10, 11)],
    n = b.emit++;
  let set = n % 3;
  for (let k = 0; k < 3 && !sets[set].length; k++) set = (set + 1) % 3;
  if (!sets[set].length) {
    b.fireT *= 0.4;
    return;
  }
  /* (down, or every third time round, two kinds go together) */
  const more = b.crip || n % 4 === 3 ? ([1, 2].map((k) => sets[(set + k) % 3]).find((q) => q.length) ?? []) : [];
  [...sets[set], ...more].forEach((i, j) => {
    const at = b.t + 0.6 + j * 0.35;
    if (isGPod(i)) {
      b.segs[i].lock = at + 1.4;
      for (let k = 0; k < 6; k++) rip.push({ at: at + k * 0.14, i, k, sp: (k - 2.5) * 5 });
    } else if (isGat(i)) gatlingBurst(b, rip, i, at, 22, b.loop ? 15 : 22);
    else for (let k = 0; k < 3; k++) rip.push({ at: at + k * 0.3, i, k, sp: (k - 1) * 12 });
  });
  b.fireT *= b.crip ? 0.75 : 1;
}
/** after a gun goes: with both off, it can't fight as a ball */
export function gyreGun(b: Boss) {
  const n = gunsLeft(b);
  if (b.crip || b.orbP === 'walk') return;
  if (!n) {
    b.orbT = Math.max(b.orbT ?? 0, ROLLS + 0.1);
    b.rams = Math.max(b.rams ?? 0, 1);
  }
  popText(W / 2, H * 0.2 + 22, n ? 'Gun off: one to go' : 'Both guns gone: it has to open up', look.col, 2.2);
  announce(n ? 'Gun off. One more.' : `Both guns gone. ${look.name} has to open up. Then shoot its knees.`);
}
/** after a knee goes: say how it stands, and bring it down once it can't */
export function gyreLeg(b: Boss) {
  if (b.crip) return;
  const n = gLegsLeft(b);
  crunch(0.5, 0.8, 600);
  if (n) {
    announce(`Leg down. ${n} more and ${look.name} falls.`);
    if (b.orbP === 'walk') fold(b);
    popText(W / 2, H * 0.2 + 22, `Leg down: ${n} to go`, look.col, 2);
    return;
  }
  b.crip = 'fall';
  b.cvy = 0;
  b.orb = 0;
  b.rla = 0;
  b.rip = [];
  popText(W / 2, H * 0.2, look.name + ' is coming down!', look.core, 2.4);
  announce(`${look.name} can’t stand. It’s coming down.`);
  tone(420, 60, 1.2, 'sawtooth', 0.08);
}
export const gyreDoing = (b: Boss) =>
  b.crip === 'fall' ? 'going down' : b.crip ? '' : b.orbP === 'roll' || b.orbP === 'shut' ? (gunsLeft(b) ? `shoot its gun${gunsLeft(b) === 1 ? '' : 's'}` : 'rolled up: can’t be hurt') : b.orbP === 'open' ? 'opening' : `break ${gLegsLeft(b)} knee${gLegsLeft(b) === 1 ? '' : 's'}`;
