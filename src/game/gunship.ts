/* The Maw in the open: an attack helicopter. It hovers and slides from place to place with its nose turned to you, and
   every so often dips its nose and makes a gun run past you. Its guns turn on their own; what's fixed to its wings only
   fires with you ahead of it, so its flanks and tail are the safer side. */
import { H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { popText } from '../render/fx';
import { S as PS } from '../settings';
import { G } from '../state';
import type { AirFight, Boss, BossSeg, V2 } from '../types';
import { radio } from '../ui/radio';
import { rollNow } from '../ui/rollWarn';
import { airVel } from './airfight';
import { bossLeft } from './boss';
import { hurt } from './combat';
import { bLocal, levAim, look } from './bossShape';
import { flyIn } from './open';
import { gunshipArc, GUNSHIP_POS, isChin, swivels } from './gunshipShape';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** how far from the middle it ranges, its speeds, and how fast it can turn */
const RANGE = 150,
  SLIDE = 27,
  RUN = 62,
  /** (a little slower than you circle it, so you can get round to its flanks and tail) */
  TURN = 0.45,
  /** a charge: how long it rears up first, how fast it comes, and how near it gets before it's hit you or missed */
  REAR = 1.2,
  CHARGE = 112,
  REACH = 32,
  /** it breaks off when it's down to these shares of its strength, or after this long without */
  BREAK_AT = [0.72, 0.4],
  BREAK_T = 45,
  /** its speed as it goes and comes back, and the longest it stays away */
  DASH = 105,
  AWAY = 6.5,
  /** how far from the middle it circles meanwhile (a share of the arena), where you can still see it, and how fast */
  FAR_OUT = 0.72,
  PROWL = 70;

/** where it goes; returns its height over the ground */
export function gunshipFly(b: Boss, f: AirFight, dt: number): number {
  const at = b.at!,
    me: V2 = [f.p[0] - at[0], f.p[2] - at[1]],
    d = Math.hypot(...me) || 1,
    still = b.phase !== 'fight';
  if (still) b.ram = undefined;
  if (b.ram) return ramming(b, f, dt);
  const gone = breakOff(b, f, dt, still);
  if (gone != null) return gone;
  /* a gun run: past you on one side and out beyond */
  b.dashN = (b.dashN ?? 6) - dt;
  if ((b.dash ?? 0) > 0) b.dash! -= dt;
  else if (b.dashN <= 0 && !still) {
    b.dashN = (b.loop ? 5 : 7) + Math.random() * 3;
    /* (two times out of three, if you can see it, it comes straight at you) */
    const off = Math.abs(wrap(Math.atan2(-me[0], -me[1]) - f.yaw));
    if (d > 70 && off < 1 && Math.random() < 0.67) {
      startRam(b);
      return b.hgt!;
    }
    b.dash = 3.4;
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
    k = Math.min(1, dt * (run ? 1.6 : 1.1));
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
  const h = 27 + Math.sin(b.t * 0.45) * (PS.calm ? 4 : 13);
  /* (easing back down after a charge) */
  return (b.hgt = (b.hgt ?? h) + (h - (b.hgt ?? h)) * Math.min(1, dt * 1.8));
}

/** a boss is about to charge you: you're warned, and what you circle stays put while it comes */
export function startRam(b: Boss) {
  b.ram = 'aim';
  b.ramT = 0;
  b.ramW = undefined;
  b.hub ??= [...b.at!];
  const how = b.kind === 'widow' ? 'pounce' : 'charge';
  popText(W / 2, H * 0.2, `It’s going to ${how}!`, look.core, 1.6);
  announce(`${look.name} is about to ${how === 'pounce' ? 'pounce on' : 'charge'} you. Barrel roll as it reaches you.`);
  tone(140, 520, REAR, 'sawtooth', 0.06);
}
/** how long until a charging boss reaches you (null: it isn't charging, or it's past) */
export function ramIn(): number | null {
  const b = G.boss,
    f = G.af;
  if (!f || !b?.at || b.ram !== 'go') return null;
  return Math.max(0, Math.hypot(b.at[0] - f.p[0], b.at[1] - f.p[2]) - REACH) / CHARGE;
}
/** a charge: it rears up facing you, then comes straight at you. Rolling as it reaches you gets you clear; if you don't, it
    hits you. Either way it lifts over you, and swings round to where it started */
export function ramming(b: Boss, f: AirFight, dt: number): number {
  const at = b.at!,
    vel = airVel(f),
    v = (b.mv ??= [0, 0]),
    left = ramIn() ?? 0,
    /* (it leads you, until the last moment) */
    x = f.p[0] + vel[0] * left * 0.8 - at[0],
    z = f.p[2] + vel[2] * left * 0.8 - at[1],
    d = Math.hypot(x, z) || 1,
    y = b.yaw ?? 0,
    ease = (n: number) => Math.min(1, dt * n);
  b.ramT = (b.ramT ?? 0) + dt;
  b.ramR = G.brl ? 0 : (b.ramR ?? 9) + dt;
  b.fireT = Math.max(b.fireT, 0.5);
  b.gunT = Math.max(b.gunT ?? 0, 0.5);
  let hgt = b.hgt ?? 27;
  if (b.ram === 'aim') {
    /* (drawing back a little, its nose up) */
    v[0] += ((-x / d) * 14 - v[0]) * ease(2);
    v[1] += ((-z / d) * 14 - v[1]) * ease(2);
    b.yaw = wrap(y + clamp(wrap(Math.atan2(-x, -z) - y), -2.6 * dt, 2.6 * dt));
    b.pitch = (b.pitch ?? 0) + (0.3 - (b.pitch ?? 0)) * ease(3);
    if (b.ramT > REAR) {
      b.ram = 'go';
      b.ramT = 0;
      tone(520, 120, 1.4, 'sawtooth', 0.09);
      crunch(0.35, 1.2, 500);
    }
  } else if (b.ram === 'go') {
    if (left > 0.3) {
      v[0] += ((x / d) * CHARGE - v[0]) * ease(5);
      v[1] += ((z / d) * CHARGE - v[1]) * ease(5);
    }
    b.yaw = wrap(y + clamp(wrap(Math.atan2(-v[0], -v[1]) - y), -2.6 * dt, 2.6 * dt));
    b.pitch = (b.pitch ?? 0) + (-0.28 - (b.pitch ?? 0)) * ease(4);
    hgt += (f.p[1] - f.ground + 12 - hgt) * ease(2.5);
    if (!b.ramW && left < 0.95) {
      b.ramW = 1;
      rollNow(Math.random() < 0.5 ? -1 : 1, 'It’s charging');
    }
    if (left <= 0) {
      if (b.ramR < 0.5) {
        popText(W / 2, H * 0.3, 'Dodged!', '#7dffb0', 1.4);
        announce('You rolled clear of its charge.');
      } else if (G.inv <= 0) {
        popText(W / 2, H * 0.3, 'It hit you!', look.core, 1.4);
        crunch(0.6, 0.6, 300);
        hurt();
      }
      b.ram = 'past';
      b.ramT = 0;
    } else if (b.ramT > 3.5) b.ram = 'past';
  } else {
    /* up over you and beyond, then round to where it was */
    hgt += (b.ramT < 0.7 ? 95 : 0) * dt;
    b.pitch = (b.pitch ?? 0) + (0.35 - (b.pitch ?? 0)) * ease(5);
    if (b.ramT > 1.1) {
      b.ram = undefined;
      b.goal = b.hub ? [...b.hub] : undefined;
    }
  }
  b.roll = (b.roll ?? 0) * Math.max(0, 1 - dt * 3);
  b.at = [at[0] + v[0] * dt, at[1] + v[1] * dt];
  return (b.hgt = hgt);
}

/** now and then it breaks off: it falls back behind a screen of planes and circles far out, always in sight, then comes back with a fresh squadron
    once you've shot them down (or after a few seconds anyway). Returns its height while it's at it */
function breakOff(b: Boss, f: AirFight, dt: number, still: boolean): number | null {
  const at = b.at!,
    foes = () => G.en.filter((e) => e.ap && !e.gone).length;
  if (still) {
    b.ret = b.hub = undefined;
    return null;
  }
  /* (disarmed, it has nowhere to run: it stays, or comes straight back) */
  const bare = b.segs.every((g) => g.gone);
  if (bare && (b.ret === 'out' || b.ret === 'away')) b.ret = 'back';
  if (!b.ret) {
    /* (back in the fight: what you circle eases from the arena's middle to it) */
    if (b.hub) {
      const x = at[0] - b.hub[0],
        z = at[1] - b.hub[1],
        d = Math.hypot(x, z);
      if (d < 4) b.hub = undefined;
      else b.hub = [b.hub[0] + (x / d) * Math.min(d, 40 * dt), b.hub[1] + (z / d) * Math.min(d, 40 * dt)];
    }
    const n = b.retN ?? 0,
      left = bossLeft() / b.total,
      since = b.t - (b.retAt ?? 0);
    if (n >= 3 || since < 12 || left < 0.12 || bare || !((BREAK_AT[n] ?? 0) > left || since > BREAK_T)) return null;
    b.ret = 'out';
    b.retT = 0;
    b.retN = n + 1;
    b.rip = [];
    b.dash = 0;
    b.hub = [...at];
    if (foes() < 3) flyIn(3 - foes());
    popText(W / 2, H * 0.2, look.name + ' is breaking off!', look.core, 2);
    announce(`${look.name} is falling back, and its planes are covering it. Shoot them down: it will be back.`);
    radio('guard', 'It’s breaking off!', 'Take out its planes. It won’t be gone long.');
    tone(420, 160, 1, 'sawtooth', 0.05);
  }
  b.retT = (b.retT ?? 0) + dt;
  b.fireT = Math.max(b.fireT, 0.8);
  b.gunT = Math.max(b.gunT ?? 0, 0.8);
  b.minT = Math.max(b.minT, 5);
  /* (meanwhile you circle the middle of the arena) */
  const hub = b.hub!,
    hx = f.c[0] - hub[0],
    hz = f.c[2] - hub[1],
    hd = Math.hypot(hx, hz) || 1;
  b.hub = [hub[0] + (hx / hd) * Math.min(hd, 25 * dt), hub[1] + (hz / hd) * Math.min(hd, 25 * dt)];
  const edge = f.R * FAR_OUT;
  if (b.ret === 'away') {
    const x = at[0] - f.c[0],
      z = at[1] - f.c[2],
      r = Math.hypot(x, z) || 1,
      a = Math.atan2(x, z);
    if (b.retT < 2.5 || (foes() && b.retT < AWAY)) {
      /* (round whichever way it was already heading, easing out or in to its circle) */
      const mv = (b.mv ??= [0, 0]),
        way = z * mv[0] - x * mv[1] < 0 ? -1 : 1,
        off = clamp((edge - r) / 40, -1, 1),
        k = Math.min(1, dt * 1.6);
      mv[0] += (((z / r) * way + (x / r) * off) * PROWL - mv[0]) * k;
      mv[1] += (((-x / r) * way + (z / r) * off) * PROWL - mv[1]) * k;
      b.at = [at[0] + mv[0] * dt, at[1] + mv[1] * dt];
      const y = b.yaw ?? 0;
      b.yaw = wrap(y + clamp(wrap(Math.atan2(-mv[0], -mv[1]) - y), -1.3 * dt, 1.3 * dt));
      b.pitch = (b.pitch ?? 0) + (-0.14 - (b.pitch ?? 0)) * Math.min(1, dt * 2);
      b.roll = (b.roll ?? 0) * Math.max(0, 1 - dt * 2);
      return (b.hgt = b.hgt! + (55 - b.hgt!) * Math.min(1, dt * 0.8));
    }
    /* back, from where it was circling, with a squadron beside it */
    b.ret = 'back';
    b.retT = 0;
    flyIn(b.loop ? 4 : 3, a);
    popText(W / 2, H * 0.2, look.name + ' is back!', look.core, 2);
    announce(`${look.name} is back, with a new squadron.`);
    tone(160, 420, 1, 'sawtooth', 0.05);
    return b.hgt!;
  }
  const out = b.ret === 'out',
    /* (out: away from you, but never across the middle) */
    dx = out ? at[0] - f.p[0] + (at[0] - f.c[0]) : f.c[0] - at[0],
    dz = out ? at[1] - f.p[2] + (at[1] - f.c[2]) : f.c[2] - at[1],
    d = Math.hypot(dx, dz) || 1,
    v = (b.mv ??= [0, 0]),
    k = Math.min(1, dt * 1.3),
    /* (it slows as it comes in) */
    far = Math.hypot(at[0] - f.c[0], at[1] - f.c[2]),
    sp = out ? DASH : Math.max(24, Math.min(DASH, (far - RANGE * 0.6) * 0.8));
  v[0] += ((dx / d) * sp - v[0]) * k;
  v[1] += ((dz / d) * sp - v[1]) * k;
  b.at = [at[0] + v[0] * dt, at[1] + v[1] * dt];
  const y = b.yaw ?? 0;
  b.yaw = wrap(y + clamp(wrap(Math.atan2(-v[0], -v[1]) - y), -1.3 * dt, 1.3 * dt));
  b.pitch = (b.pitch ?? 0) + ((out ? -0.3 : 0.12) - (b.pitch ?? 0)) * Math.min(1, dt * 2);
  b.roll = (b.roll ?? 0) * Math.max(0, 1 - dt * 2);
  b.hgt = (b.hgt ?? 27) + ((out ? 75 : 30) - (b.hgt ?? 27)) * Math.min(1, dt * 0.8);
  if (out && far > edge) {
    b.ret = 'away';
    b.retT = 0;
  } else if (!out && far < RANGE) {
    b.ret = undefined;
    b.goal = undefined;
    b.retAt = b.t;
    b.fireT = 0.4;
  }
  return b.hgt;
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
      want = clamp(on || isChin(g.i) ? wrap(levAim(b, o) - rest) : idle, -half, half),
      now = wrap((g.yw ?? rest) - rest),
      sp = (on ? 4.5 : 1.6) * dt;
    g.yw = rest + now + clamp(want - now, -sp, sp);
    let el = 0;
    if (on || isChin(g.i)) {
      const q = bLocal(f.p);
      el = clamp(Math.atan2(q[1] - o[1], Math.hypot(q[0] - o[0], q[2] - o[2])), -0.9, 0.5);
    }
    g.el = (g.el ?? 0) + (el - (g.el ?? 0)) * Math.min(1, dt * 4);
  }
}

/** its cannon turrets keep firing short bursts at you between its other attacks (Prime's two take turns) */
export function gunshipHarry(b: Boss, dt: number) {
  if (b.ret || b.ram) return;
  b.gunT = (b.gunT ?? 4) - dt;
  if (b.gunT > 0) return;
  const up = b.segs.filter((g) => isChin(g.i) && !g.gone && bears(b, g.i));
  b.gunT = (b.loop ? 1.3 : 1.9) * (0.85 + Math.random() * 0.3);
  if (!up.length) {
    /* (both turrets gone: a gun in its nose, so it never just hangs there) */
    const dir = Math.random() < 0.5 ? -1 : 1;
    if (Math.abs(wrap(levAim(b, [0, 0, -20]))) < 1) for (let k = 0; k < 7; k++) (b.rip ??= []).push({ at: b.t + 0.3 + k * 0.09, i: -1, k, sp: dir * (k - 3) * 2.6 });
    return;
  }
  const g = up[(b.gunN = (b.gunN ?? 0) + 1) % up.length],
    /* (walked across you from one side, so there's a way out) */
    dir = Math.random() < 0.5 ? -1 : 1;
  g.lock = b.t + 0.9;
  for (let k = 0; k < 5; k++) (b.rip ??= []).push({ at: b.t + 0.4 + k * 0.1, i: g.i, k: k % 2, sp: dir * (k - 2) * 3 });
}

/** its attacks in turn: rocket pods, then its turning guns, then the missile boxes, then a strafe from the wing guns */
export function gunshipFire(b: Boss, alive: BossSeg[], bare: boolean) {
  const rip = (b.rip = b.rip || []),
    up = (...q: number[]) => q.filter((i) => alive.some((g) => g.i === i) && bears(b, i)),
    run = (b.dash ?? 0) > 0;
  if (b.ret || b.ram) return;
  if (bare) {
    b.fireT *= 0.5;
    for (let k = 0; k < 10; k++) rip.push({ at: b.t + k * 0.1, i: -1, k, sp: (k - 4.5) * 2.4 });
    return;
  }
  const sets = [up(2, 3), up(6, 7, 8, 9, 14), up(0, 1, 10, 11), up(4, 5, 12, 13)];
  let step = run ? 3 : b.emit++ % 4;
  for (let k = 0; k < 4 && !sets[step].length; k++) step = (step + 1) % 4;
  const set = sets[step];
  if (!set.length) {
    b.fireT *= 0.4;
    return;
  }
  /* (on a gun run its rockets go with the guns; Prime always fires two kinds together) */
  /* (two weapons of a kind at a time at most, so the sky never fills with shots: which two changes each time) */
  const some = (q: number[]) => (q.length < 3 ? q : q.map((_, i) => q[(i + b.emit) % q.length]).slice(0, 2));
  volley(b, step, some(set));
  if (run || b.loop) {
    const also = run ? 0 : (step + 2) % 4;
    if (also !== step) volley(b, also, some(sets[also]), 0.7);
  }
  /* (the fewer guns it has left, the faster it works them) */
  b.fireT *= (run ? 0.45 : b.loop ? 1.05 : 0.62) * (0.55 + 0.45 * (alive.length / b.segs.length));
}
function volley(b: Boss, step: number, set: number[], late = 0) {
  const rip = b.rip!,
    t = b.t + late;
  set.forEach((i, j) => {
    const g = b.segs[i];
    if (step === 0) for (let k = 0; k < 7; k++) rip.push({ at: t + j * 0.06 + k * 0.12, i, k });
    else if (step === 1) {
      const at = t + 0.5 + j * 0.3;
      g.lock = at + 1;
      for (let k = 0; k < 9; k++) rip.push({ at: at + k * 0.09, i, k: k % 2, sp: (Math.random() - 0.5) * 5 });
    } else if (step === 2) for (let k = 0; k < 4; k++) rip.push({ at: t + 0.3 + j * 0.35 + k * 0.22, i, k, sp: (k - 1.5) * 5 * (j % 2 ? -1 : 1) });
    else {
      const dir = Math.random() < 0.5 ? -1 : 1;
      for (let k = 0; k < 11; k++) rip.push({ at: t + 0.2 + k * 0.085, i, k: k % 2, sp: dir * (k - 5) * 2.6 });
    }
  });
}
