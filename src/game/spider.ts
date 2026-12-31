/* The Widow in the open: a spider as tall as a tower, walking on eight legs with room to fly between them. Its feet stay
   planted and step one set at a time as its body moves over them. Break a leg's joints from the bottom up and it comes off;
   with four gone it can't stand, and comes down on its belly. That crushes its laser, and lets its reactor open. But it
   fights on: missile turrets rise from its back, it spits fire, and it pounces on you with the legs it has left. */
import { H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { boom, popText } from '../render/fx';
import { S as PS } from '../settings';
import { G } from '../state';
import type { AirFight, Boss, BossSeg, V2, V3 } from '../types';
import { radio } from '../ui/radio';
import { airVel } from './airfight';
import { beamAt } from './beam';
import { bLocal, bWorld, levAim, look } from './bossShape';
import { shootAt } from './combat';
import { ramming, startRam } from './gunship';
import { bigMissile } from './ironclad';
import { heightOf, isLeg, isTurret, spiderMuzzle, legAt, LEGS_TO_FALL, LIES, restAt, spiderLens, spiderPos, STAND } from './spiderShape';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const RANGE = 90,
  WALK = 11,
  TURN = 0.15,
  DRAG = 0.2,
  /** a foot this far from where it should rest takes a step, lasting this long, this high */
  STRETCH = 17,
  STEP_T = 0.75,
  LIFT = 17,
  /** how long its missile turrets take to rise */
  RISE = 2.4;

export const legsLost = (b: Boss) => b.segs.filter((g) => isLeg(g.i) && g.gone).length;
/** how many more knees until it falls */
export const kneesLeft = (b: Boss) => Math.max(0, LEGS_TO_FALL - legsLost(b));

/** where it goes; returns the height of its middle over the ground */
export function spiderWalk(b: Boss, f: AirFight, dt: number): number {
  const S = b.S || 1,
    at = b.at!,
    down = !!b.crip || b.phase !== 'fight';
  if ((b.ram || b.air) && b.phase === 'fight') return leap(b, f, dt);
  if (!b.goal || Math.hypot(b.goal[0] - at[0], b.goal[1] - at[1]) < 20) {
    const a = Math.random() * 6.283,
      r = Math.sqrt(Math.random()) * RANGE;
    b.goal = [f.c[0] + Math.sin(a) * r, f.c[2] + Math.cos(a) * r];
  }
  const y = b.yaw ?? 0,
    /* (on the ground it drags itself round on the legs it has left, to face you: slower with each one gone, and not at all
       for a moment after it lands, which is your chance to get behind it) */
    drag = b.t < (b.stun ?? 0) ? 0 : DRAG * Math.min(1, (8 - legsLost(b)) / 4),
    turn =
      b.crip === 'down' && b.phase === 'fight'
        ? clamp(wrap(Math.atan2(at[0] - f.p[0], at[1] - f.p[2]) - y), -drag * dt, drag * dt)
        : down
          ? 0
          : clamp(wrap(Math.atan2(at[0] - b.goal[0], at[1] - b.goal[1]) - y), -TURN * dt, TURN * dt),
    /* (slower on fewer legs) */
    top = down ? 0 : WALK * (1 - legsLost(b) * 0.15);
  b.yaw = wrap(y + turn);
  b.way = (b.way ?? 0) + (top - (b.way ?? 0)) * Math.min(1, dt * 0.8);
  b.at = [at[0] - Math.sin(b.yaw) * b.way * dt, at[1] - Math.cos(b.yaw) * b.way * dt];
  /* standing, sagging a little with each leg gone, or falling */
  if (b.crip === 'fall') {
    b.cvy = (b.cvy ?? 0) - 38 * dt;
    b.hgt = (b.hgt ?? STAND) + (b.cvy * dt) / S;
    if (b.hgt <= LIES) {
      b.hgt = LIES;
      b.crip = 'down';
      landed(b);
    }
  } else if (b.crip) b.hgt = LIES;
  else {
    const want = STAND - legsLost(b) * 3 + (PS.calm ? 0 : Math.sin(b.t * 1.1) * 0.8);
    b.hgt = (b.hgt ?? STAND) + (want - (b.hgt ?? STAND)) * Math.min(1, dt * 2);
  }
  /* it leans toward the side that's short of legs */
  let rl = 0,
    pt = 0;
  if (b.crip !== 'down')
    for (const g of b.segs)
      if (isLeg(g.i) && g.gone) {
        rl += g.i % 2 ? -0.07 : 0.07;
        pt += g.i < 4 ? -0.04 : 0.04;
      }
  b.roll = (b.roll ?? 0) + (rl - (b.roll ?? 0)) * Math.min(1, dt * 2);
  b.pitch = (b.pitch ?? 0) + (pt - (b.pitch ?? 0)) * Math.min(1, dt * 2);
  return b.hgt * S;
}

/** how long between pounces, and how far from the middle one may end */
const POUNCE = 10,
  EDGE = 125;
/** on the ground, it gathers its legs and throws itself at you: roll as it reaches you. It comes down with a crash that
    sends fire out at you */
function leap(b: Boss, f: AirFight, dt: number): number {
  const S = b.S || 1;
  if (b.ram) {
    b.hgt = (b.hgt ?? LIES) * S;
    ramming(b, f, dt);
    b.hgt /= S;
    if (b.ram === 'aim') b.hgt = LIES;
    else b.air = 1;
    b.cvy = 0;
  } else {
    const v = (b.mv ??= [0, 0]),
      slow = Math.max(0, 1 - dt * 1.6);
    v[0] *= slow;
    v[1] *= slow;
    b.at = [b.at![0] + v[0] * dt, b.at![1] + v[1] * dt];
    b.cvy = (b.cvy ?? 0) - 90 * dt;
    b.hgt = (b.hgt ?? LIES) + (b.cvy * dt) / S;
    b.pitch = (b.pitch ?? 0) * Math.max(0, 1 - dt * 3);
    if (b.hgt <= LIES) {
      b.hgt = LIES;
      b.air = undefined;
      b.stun = b.t + 3.5;
      b.pitch = 0;
      b.mv = [0, 0];
      b.pncT = POUNCE * (b.loop ? 0.75 : 1) + Math.random() * 3;
      crunch(0.7, 1.1, 400);
      tone(60, 30, 0.8, 'sawtooth', 0.14);
      if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.4);
      for (let k = 0; k < 10; k++) (b.rip ??= []).push({ at: b.t + 0.15 + k * 0.03, i: -1, k, sp: (k - 4.5) * 7 });
    }
  }
  /* (never out of the arena) */
  const x = b.at![0] - f.c[0],
    z = b.at![1] - f.c[2],
    d = Math.hypot(x, z);
  if (d > EDGE && b.ram !== 'go') {
    const k = 1 - Math.min(1, dt * 3) * (1 - EDGE / d);
    b.at = [f.c[0] + x * k, f.c[2] + z * k];
  }
  return b.hgt! * S;
}

/** its feet, once its body is in place: planted ones stay put in the world, and those left behind step */
export function spiderFeet(b: Boss, f: AirFight, dt: number) {
  const S = b.S || 1,
    c = Math.cos(b.yaw ?? 0),
    s = Math.sin(b.yaw ?? 0),
    rest = (i: number): V2 => {
      const r = restAt(i, b.crip === 'down');
      return [b.at![0] + (r[0] * c + r[1] * s) * S, b.at![1] + (-r[0] * s + r[1] * c) * S];
    },
    legs = (b.legs ??= Array.from({ length: 8 }, (_, i) => ({ now: [0, 0, 0] as V3, at: rest(i), from: rest(i), to: rest(i), t: 1 }))),
    /* (two sets take turns: neighbours are never both in the air) */
    set = (i: number) => (i + (i >> 1)) % 2,
    busy = [0, 1].map((k) => legs.some((l, i) => set(i) === k && l.t < 1 && !b.segs[i].gone));
  for (let i = 0; i < 8; i++) {
    const l = legs[i];
    if (b.segs[i].gone) continue;
    const r = rest(i);
    /* (in the air, its legs hang under it, ready to land on) */
    if (b.air) {
      l.at = r;
      l.t = 1;
      l.now = bLocal([r[0], f.ground + Math.max(0, (b.hgt ?? LIES) - 30) * S, r[1]]);
      continue;
    }
    if (l.t >= 1) {
      const off = Math.hypot(r[0] - l.at[0], r[1] - l.at[1]);
      if (off > (b.crip ? 3 : STRETCH * S) && (b.crip || !busy[1 - set(i)])) {
        l.t = 0;
        l.from = [...l.at];
        busy[set(i)] = true;
      }
    }
    let up = 0;
    if (l.t < 1) {
      l.t = Math.min(1, l.t + dt / STEP_T);
      const e = l.t * l.t * (3 - 2 * l.t),
        /* (a bit past where it should rest, the way it's walking) */
        far = b.crip ? 0 : 9 * S;
      l.to = [r[0] - s * far, r[1] - c * far];
      l.at = [l.from[0] + (l.to[0] - l.from[0]) * e, l.from[1] + (l.to[1] - l.from[1]) * e];
      up = Math.sin(e * Math.PI) * (b.crip ? 5 : LIFT) * S;
      if (l.t >= 1 && b.phase === 'fight') {
        tone(62, 30, 0.25, 'sine', 0.08);
        if (!PS.calm && Math.hypot(l.at[0] - f.p[0], l.at[1] - f.p[2]) < 70) G.shake = Math.max(G.shake ?? 0, 0.06);
      }
    }
    l.now = bLocal([l.at[0], f.ground + up, l.at[1]]);
  }
  for (const w of b.wreck ?? []) w.t += dt;
}

/** a joint has been shot out. The lower two leave the leg on, limp below the break, with the next joint up to go for: true
    then. The top one takes the leg off */
export function jointOff(g: BossSeg): boolean {
  if (!isLeg(g.i) || (g.stg ?? 0) > 1) return false;
  const next = (g.more ?? 0) / (2 - (g.stg ?? 0));
  g.stg = (g.stg ?? 0) + 1;
  g.gone = undefined;
  g.hp = next;
  g.more = (g.more ?? 0) - next;
  G.score += 150;
  if (g.sx != null) {
    boom(g.sx, g.sy!, 24, look.core, true);
    popText(g.sx, g.sy! - 26, g.stg === 1 ? 'Now its knee' : 'Now its shoulder', '#fff3e6');
  }
  announce(g.stg === 1 ? 'Bottom joint broken. Shoot the knee next.' : 'Knee broken. The top joint takes the leg off.');
  crunch(0.3, 0.6, 700);
  return true;
}
/** the top joint has been shot out: the shin comes down where it stood. Called before the leg is marked gone */
export function legOff(b: Boss, i: number) {
  const l = legAt(b, i);
  (b.wreck ??= []).push({ a: bWorld(...l.knee, 0), m: bWorld(...l.ankle, 0), b: bWorld(...l.foot, 0), t: 0 });
  crunch(0.6, 1, 500);
}
/** after a leg goes: say how it stands, and bring it down once it can't */
export function legCheck(b: Boss) {
  if (b.crip) return;
  const n = kneesLeft(b);
  if (n) {
    popText(W / 2, H * 0.2, 'Leg down!', look.col, 2);
    announce(`Leg down. ${n} more and ${look.name} falls.`);
    return;
  }
  b.crip = 'fall';
  b.cvy = 0;
  b.lz = undefined;
  b.rip = [];
  popText(W / 2, H * 0.2, look.name + ' is coming down!', look.core, 2.4);
  announce(`${look.name} can’t stand. It’s coming down.`);
  tone(420, 60, 1.5, 'sawtooth', 0.08);
}
function landed(b: Boss) {
  /* (its laser is under it: crushed, so it's never the one weapon you can't reach) */
  const g = b.segs[13];
  if (!g.gone) {
    g.gone = 1;
    if (g.sx != null) boom(g.sx, g.sy!, 30, look.core, true);
  }
  crunch(0.8, 1.6, 400);
  tone(55, 28, 1.2, 'sawtooth', 0.18);
  if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.6);
  popText(W / 2, H * 0.2, look.name + ' is down!', look.col, 2.4);
  announce(`${look.name} is down, and its laser is crushed. Shoot the reactor in its tail whenever it opens.`);
  radio('copilot', 'It’s down, but its back is opening! Missile turrets!', 'Take them out, and hit the reactor in its tail whenever it opens.');
}

/** once it's down, two big missile turrets rise out of its back, and take turns sending a missile after you */
function turrets(b: Boss, dt: number) {
  if (b.crip !== 'down') return;
  const was = b.tur ?? 0;
  if (!was) {
    tone(90, 260, RISE, 'sawtooth', 0.06);
    b.mslT = RISE + 1.8;
    b.pncT = RISE + 6;
  }
  b.tur = Math.min(1, was + dt / RISE);
  const up = b.segs.filter((g) => isTurret(g.i) && !g.gone);
  for (const g of up) g.hide = b.tur < 0.6 ? 1 : 0;
  if (was < 1 && b.tur >= 1) {
    popText(W / 2, H * 0.2, 'Missile turrets!', look.core, 2);
    announce('Two missile turrets have risen from its back. Their missiles chase you: roll as one closes in, or shoot it down.');
  }
  if (b.ram || b.air) return;
  b.mslT = (b.mslT ?? 2) - dt;
  if (!up.length || b.tur < 1) return;
  const g = up[(b.turN ?? 0) % up.length];
  /* (it swings onto you and lifts its box first, so you see it coming) */
  if (b.mslT < 1.4) g.lock = b.t + 0.3;
  if (b.mslT > 0) return;
  const k = (g.empty ?? 0) & 1 ? 1 : 0;
  bigMissile(bWorld(...spiderMuzzle(b, g.i, k), 0));
  g.empty = (g.empty ?? 0) | (1 << k);
  g.reload = 6;
  g.mf = 0.2;
  b.turN = (b.turN ?? 0) + 1;
  b.mslT = (up.length > 1 ? 4.2 : 6) * (b.loop ? 0.8 : 1) + Math.random() * 1.5;
}

/** its weapons turning */
export function spiderAim(b: Boss, f: AirFight, dt: number) {
  for (const g of b.segs) {
    if (g.gone || g.i < 8 || g.i === 12 || g.i === 13 || g.hide) continue;
    const o = spiderPos(g.i, b),
      on = (g.lock ?? 0) > b.t,
      side = g.i % 2 ? 1 : -1,
      want = on ? levAim(b, o) : side * 0.7 + 0.6 * Math.sin(b.t * (0.35 + g.i * 0.03) + g.i),
      y = g.yw ?? side * 0.5,
      sp = (on ? 4 : 1) * dt;
    g.yw = wrap(y + clamp(wrap(want - y), -sp, sp));
    const q = bLocal(f.p),
      el = g.i < 10 || isTurret(g.i) ? (on ? 1 : 0) : on ? clamp(Math.atan2(q[1] - o[1], Math.hypot(q[0] - o[0], q[2] - o[2])), -0.6, 1) : 0;
    g.el = (g.el ?? 0) + (el - (g.el ?? 0)) * Math.min(1, dt * 4);
  }
  legGuns(b, f, dt);
  turrets(b, dt);
  spit(b, dt);
  laser(b, f, dt);
}
/** the miniguns either side of the joint to shoot on each leg: they all follow you, and the legs nearest you fire a burst together */
function legGuns(b: Boss, f: AirFight, dt: number) {
  const q = bLocal(f.p),
    legs = b.segs.filter((g) => isLeg(g.i) && !g.gone);
  for (const g of legs) {
    const o = spiderPos(g.i, b),
      sp = ((g.lock ?? 0) > b.t ? 3.5 : 1.8) * dt,
      y = g.yw ?? 0;
    g.yw = wrap(y + clamp(wrap(levAim(b, o) - y), -sp, sp));
    g.el = (g.el ?? 0) + (clamp(Math.atan2(q[1] - o[1], Math.hypot(q[0] - o[0], q[2] - o[2])), -0.9, 1.1) - (g.el ?? 0)) * Math.min(1, dt * 4);
    g.spn = (g.spn ?? 0) + dt * ((g.lock ?? 0) > b.t ? 26 : 1);
  }
  /* (a burst as its laser charges, to keep you moving, but never as the beam sweeps, nor over a pounce or a fall) */
  if (b.lz === 'fire' || b.ram || b.air || b.crip === 'fall') return;
  b.kgT = (b.kgT ?? 6) - dt;
  if (b.kgT > 0) return;
  b.kgT = (b.loop ? 3.6 : 4.4) + Math.random() * 1.6;
  const far = (g: BossSeg) => {
    const o = spiderPos(g.i, b);
    return Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]);
  };
  legs
    .sort((u, v) => far(u) - far(v))
    .slice(0, b.loop + 2)
    .forEach((g, j) => {
      const at = b.t + 0.6 + j * 0.35,
        n = b.loop ? 14 : 12,
        dir = Math.random() < 0.5 ? -1 : 1;
      g.lock = at + n * 0.075 + 0.3;
      for (let k = 0; k < n; k++) (b.rip ??= []).push({ at: at + k * 0.075, i: g.i, k, sp: dir * ((k / (n - 1)) * 2 - 1) * 14 });
    });
  tone(60, 420, 0.7, 'sawtooth', 0.025);
}
/** the laser under its belly: it follows you as it charges, then sweeps across the course you were on */
function laser(b: Boss, f: AirFight, dt: number) {
  const g = b.segs[13];
  if (g.gone || b.crip) {
    b.lz = undefined;
    return;
  }
  const o = spiderPos(13, b),
    q = bLocal(f.p),
    sp = (b.lz === 'aim' ? 2.6 : b.lz === 'fire' ? 0.3 : 0.6) * dt,
    y = b.lzY ?? 0,
    e = b.lzE ?? -0.5;
  b.lzY = wrap(y + clamp(wrap(levAim(b, o) - y), -sp, sp));
  b.lzE = e + clamp(clamp(Math.atan2(q[1] - o[1], Math.hypot(q[0] - o[0], q[2] - o[2])), -1.4, 0.45) - e, -sp, sp);
  if (!b.lz) {
    b.lzN = (b.lzN ?? 5) - dt;
    if (b.lzN > 0) return;
    b.lz = 'aim';
    b.lzT = 0;
    b.kgT = Math.min(b.kgT ?? 6, 0.2);
    popText(W / 2, H * 0.2, 'Belly laser!', look.core, 1.8);
    announce(`${look.name} is charging the laser under its belly. Get ready to dodge.`);
    tone(300, 1400, 1.9, 'sawtooth', 0.05);
    return;
  }
  b.lzT = (b.lzT ?? 0) + dt;
  if (b.lz === 'aim') {
    if (b.lzT < 2) return;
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
  const at = bWorld(...spiderLens(b), 0);
  for (let k = Math.floor(was / 1.6); k < Math.floor(b.lzS / 1.6); k++) shootAt(at, 0, 0.3, 0, { tr: true, quiet: true }, beamAt(b, at));
  if (b.lzT >= 1.8) {
    b.lz = undefined;
    b.lzN = 8 + Math.random() * 3;
  }
}

/** down, it spits a fan of fire from its jaws between its other attacks, whenever you're in front of it */
function spit(b: Boss, dt: number) {
  if (b.crip !== 'down' || (b.tur ?? 0) < 1 || b.ram || b.air) return;
  b.pncT = (b.pncT ?? 5) - dt;
  if (b.pncT <= 0 && legsLost(b) < 8) return startRam(b);
  b.gunT = (b.gunT ?? 1.5) - dt;
  if (b.gunT > 0 || Math.abs(wrap(levAim(b, [0, 0, 0]))) > 1.5) return;
  b.gunT = 2.6 + Math.random();
  const dir = Math.random() < 0.5 ? -1 : 1;
  for (let k = 0; k < 9; k++) (b.rip ??= []).push({ at: b.t + 0.3 + k * 0.09, i: -1, k, sp: dir * (k - 4) * 3.2 });
  tone(260, 90, 0.35, 'sawtooth', 0.05);
}

/** its attacks in turn: the missile racks, the gun turrets, the mortar */
export function spiderFire(b: Boss, alive: BossSeg[], bare: boolean) {
  const rip = (b.rip = b.rip || []),
    up = (...q: number[]) => q.filter((i) => alive.some((g) => g.i === i)),
    guns = [up(8, 9), up(10, 11), up(12)];
  if (bare || !guns.some((g) => g.length)) {
    /* (nothing left on its back: it spits from its jaws) */
    for (let k = 0; k < 8; k++) rip.push({ at: b.t + k * 0.12, i: -1, k, sp: (k - 3.5) * 3 });
    return;
  }
  let step = b.emit++ % 3;
  for (let k = 0; k < 3 && !guns[step].length; k++) step = (step + 1) % 3;
  guns[step].forEach((i, j) => {
    const g = b.segs[i];
    if (step === 0) {
      const at = b.t + 0.8 + j * 0.7;
      g.lock = at + 1.1;
      for (let k = 0; k < 6; k++) rip.push({ at: at + k * 0.14, i, k, sp: (k - 2.5) * 3.5 });
    } else if (step === 1) {
      const at = b.t + 0.6 + j * 0.4;
      g.lock = at + 1;
      for (let k = 0; k < 9; k++) rip.push({ at: at + k * 0.09, i, k: k % 2, sp: (Math.random() - 0.5) * 5 });
    } else for (let k = 0; k < 5; k++) rip.push({ at: b.t + 0.2 + k * 0.24, i, k: k % 4, sp: (Math.random() - 0.5) * 24 });
  });
  /* (on the ground it fires faster, not slower) */
  b.fireT *= b.crip === 'down' ? 0.8 : 1.1;
}
export const spiderTall = (b: Boss) => heightOf(b) * (b.S || 1);
