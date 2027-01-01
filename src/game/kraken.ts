/* The Kraken in the open: it hovers over its lagoon on turbines, slaps the water with its arms, fires rockets and guns, and
   between times does one of three things: reaches out to grab you and drag you into its beak, dives and sends torpedoes up out of
   the water, or charges with its arms swinging. Its two front arms are the last to go. With them gone it falls into the lagoon,
   comes back up and splits open, and the drone inside flies round and round it, guiding a satellite onto the spot: shoot the
   drone down before the beam locks on, or everything there is wiped out. */
import { H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { boom, popText } from '../render/fx';
import { S as PS } from '../settings';
import { G } from '../state';
import type { AirFight, Boss, BossSeg, V2, V3 } from '../types';
import { radio } from '../ui/radio';
import { rollNow } from '../ui/rollWarn';
import { bLocal, ARMOURED, bWorld, levAim, look, WORN } from './bossShape';
import { hurt, shootAt } from './combat';
import { ramming, startRam } from './gunship';
import { guideFor, BEAK, FRONT, armRoot, grabbers, HOVER, isArm, krakenPos, spared } from './krakenShape';
import { levSplash } from './boss';
import { flyIn } from './open';
import { detonate } from './nuke';
import { startCut } from './strikeCut';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const RANGE = 95,
  SPEED = 17,
  TURN = 0.4,
  /** how fast it swings its next arm round to you while you circle it */
  SHOW = 0.85,
  /** how deep it goes, and how long it stays under */
  DEEP = -34,
  UNDER = 7,
  /** the grab: how long it reaches before it closes, how long it takes to drag you in, and how far off it can reach you */
  REACH_T = 1.7,
  DRAG_T = 5,
  LONG = 170,
  /** a roll this recent slips its arms */
  FRESH = 0.65,
  STRIKE = 1.1;

const armsLeft = (b: Boss) => b.segs.filter((g) => isArm(g.i) && !g.gone).length;
/** it has hold of you */
export const krakenHolds = () => (G.boss?.kind === 'kraken' && G.boss.grb === 'held' ? G.boss : null);

export function krakenDoing(b: Boss): string {
  if (b.grb === 'aim') return 'reaching for you: roll';
  if (b.grb === 'held') return 'shoot its arms to break free';
  if (b.sky) return b.sky.hit != null ? 'satellite strike!' : `shoot its drone: ${Math.ceil(guideFor(b) - b.sky.t)} s`;
  if (b.crip) return 'splitting open';
  const n = armsLeft(b),
    front = b.segs.filter((g) => FRONT.includes(g.i) && !g.gone).length;
  return n > front ? `${n - front} arm${n - front === 1 ? '' : 's'}, then the front two` : `destroy ${n === 1 ? 'its last arm' : 'its front arms'}`;
}


/** which way it turns to bring the nearest of the arms that have to go first round to you (facing: the way that has its beak to you). Null: only
    the front two are left */
function offer(b: Boss, facing: number): number | null {
  let best: number | null = null,
    near = 9;
  for (const g of b.segs) {
    if (!isArm(g.i) || g.gone || FRONT.includes(g.i)) continue;
    const r = armRoot(g.i),
      to = wrap(facing - Math.atan2(-r[0], -r[2])),
      d = Math.abs(wrap(to - (b.yaw ?? 0)));
    if (d < near) {
      near = d;
      best = to;
    }
  }
  return best;
}
/** where it goes; returns its height over the water */
export function krakenMove(b: Boss, f: AirFight, dt: number): number {
  const at = b.at!,
    me: V2 = [f.p[0] - at[0], f.p[2] - at[1]],
    near = Math.hypot(...me),
    still = b.phase !== 'fight';
  b.ramR = G.brl ? 0 : (b.ramR ?? 9) + dt;
  for (const p of b.spl ?? []) p.t += dt;
  if (b.spl) b.spl = b.spl.filter((p) => p.t < 3);
  if (still) {
    b.ram = b.grb = undefined;
    b.gr = 0;
    if (b.phase === 'die') return b.hgt ?? 3;
  }
  /* dev only: ?film=1 takes its arms off as the fight starts */
  if (import.meta.env.DEV && !b.crip && b.phase === 'fight' && b.t > 2 && new URLSearchParams(location.search.replace(/\?/g, '&')).get('film') === '1') {
    for (const g of b.segs) if (isArm(g.i)) g.gone = 1;
    armOff(b);
  }
  if (b.crip) return wreck(b, f, dt);
  if (b.ram) return ramming(b, f, dt);
  b.hub = undefined;
  if (!still) special(b, near, dt);
  if (b.ram) return b.hgt ?? HOVER;
  dive(b, dt);
  const under = b.dv === 'under',
    hold = !!b.grb;
  if (!b.goal || Math.hypot(b.goal[0] - at[0], b.goal[1] - at[1]) < 14) {
    const a = Math.random() * 6.283,
      r = Math.sqrt(Math.random()) * RANGE;
    b.goal = [f.c[0] + Math.sin(a) * r, f.c[2] + Math.cos(a) * r];
  }
  const gx = b.goal[0] - at[0],
    gz = b.goal[1] - at[1],
    gd = Math.hypot(gx, gz) || 1,
    sp = still || hold ? 0 : under ? 42 : SPEED,
    v = (b.mv ??= [0, 0]),
    k = Math.min(1, dt * 1.2),
    y = b.yaw ?? 0,
    /* (circling it, you can't get round behind it yourself: it turns its other arms to you one after another) */
    side = !hold && f.bs === 'ring' ? offer(b, Math.atan2(-me[0], -me[1])) : null,
    most = (hold ? 1.6 : side != null ? SHOW : TURN) * dt;
  v[0] += ((gx / gd) * sp - v[0]) * k;
  v[1] += ((gz / gd) * sp - v[1]) * k;
  b.at = [at[0] + v[0] * dt, at[1] + v[1] * dt];
  if (!still) b.yaw = wrap(y + clamp(wrap((side ?? Math.atan2(-me[0], -me[1])) - y), -most, most));
  b.roll = (PS.calm ? 0 : Math.sin(b.t * 0.9) * 0.05) + (b.roll ?? 0) * Math.max(0, 1 - dt * 3) * 0.5;
  b.pitch = (b.pitch ?? 0) * Math.max(0, 1 - dt * 2);
  const want = b.dv === 'down' || under ? DEEP : HOVER + Math.sin(b.t * 0.8) * (PS.calm ? 1 : 3);
  b.hgt = (b.hgt ?? HOVER) + clamp(want - (b.hgt ?? HOVER), -45 * dt, 45 * dt);
  return b.hgt;
}

/** choosing its next big move, and the grab while it lasts */
function special(b: Boss, near: number, dt: number) {
  b.gr = clamp((b.gr ?? 0) + (b.grb ? 1.1 : -1.6) * dt, 0, 1);
  b.bk = clamp((b.bk ?? 0) + (b.grb ? 1.5 : -2) * dt, 0, 1);
  if (b.grb) return grab(b, dt);
  if (b.dv && b.dv !== 'up') return;
  b.actT = (b.actT ?? 8) - dt;
  if (b.actT > 0) return;
  b.actT = (b.loop ? 4.5 : 6) + Math.random() * 2;
  const w = (b.actN = (b.actN ?? -1) + 1) % 3;
  if (w === 0 && near < LONG) {
    b.grb = 'aim';
    b.grT = 0;
    for (const g of b.segs) {
      g.full ??= g.hp;
      g.last = g.hp;
    }
    b.rip = [];
    popText(W / 2, H * 0.2, 'It’s reaching for you!', look.core, 1.8);
    announce(`${look.name} is reaching out to grab you. Barrel roll as its arms close.`);
    tone(110, 330, REACH_T, 'sawtooth', 0.07);
  } else if (w === 2 && near > 60) startRam(b);
  else {
    b.dv = 'down';
    b.dvT = 0;
    b.goal = undefined;
    announce(`${look.name} is diving. Watch for its shadow, and for torpedoes.`);
    popText(W / 2, H * 0.2, 'It’s diving!', look.col, 1.6);
    tone(200, 60, 1.4, 'sine', 0.12);
  }
}
function grab(b: Boss, dt: number) {
  const was = b.grT ?? 0,
    t = (b.grT = was + dt);
  b.fireT = Math.max(b.fireT, 1);
  /* (what you do to its arms counts toward getting free, but the front two only wear down while others are left) */
  for (const g of b.segs) {
    if (!isArm(g.i)) continue;
    const last = g.last ?? (g.full ??= g.hp),
      lost = Math.max(0, last - Math.max(0, g.hp));
    b.grH = (b.grH ?? 0) + lost;
    if (!g.gone && spared(b, g.i)) g.hp = Math.max((g.full ?? g.hp) * WORN, last - lost * ARMOURED);
    g.last = Math.max(0, g.hp);
  }
  if (b.grb === 'aim') {
    if (was < REACH_T - 0.7 && t >= REACH_T - 0.7) rollNow(Math.random() < 0.5 ? -1 : 1, 'It’s grabbing');
    if (t < REACH_T) return;
    if ((b.ramR ?? 9) < FRESH || G.inv > 0) {
      popText(W / 2, H * 0.3, 'It missed you!', '#7dffb0', 1.4);
      announce('You slipped its grab.');
      return letGo(b);
    }
    b.grb = 'held';
    b.grT = 0;
    b.grH = 0;
    popText(W / 2, H * 0.24, 'Caught! Shoot its arms!', look.core, 2.4);
    announce('It has you, and it’s dragging you toward its beak. Shoot its arms to break free.');
    crunch(0.6, 0.5, 400);
    if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.3);
    return;
  }
  /* (a fair bite out of one arm frees you: less, once it has few left) */
  const need = Math.max(2, (b.total / 11) * 0.5);
  if (!grabbers(b).length || (b.grH ?? 0) >= need) {
    popText(W / 2, H * 0.3, 'You broke free!', '#7dffb0', 1.8);
    announce('You broke free.');
    return letGo(b);
  }
  if (t < DRAG_T) return;
  popText(W / 2, H * 0.3, 'It bit you!', look.core, 1.6);
  crunch(0.9, 0.7, 260);
  hurt();
  letGo(b);
}
function letGo(b: Boss) {
  const f = G.af;
  if (f && b.at && b.grb === 'held') {
    /* thrown back out the way you came */
    const x = f.p[0] - b.at[0],
      z = f.p[2] - b.at[1],
      d = Math.hypot(x, z) || 1;
    f.cv = [(x / d) * 60, 8, (z / d) * 60];
  }
  b.grb = undefined;
  b.actT = Math.max(b.actT ?? 0, 5);
}
/** while it holds you: you're drawn in toward the beak, facing it, still able to aim and shoot. (Reduce motion: it holds you where
    you are instead) */
export function heldStep(b: Boss, f: AirFight, dt: number, slow: boolean) {
  const u = clamp((b.grT ?? 0) / DRAG_T, 0, 1),
    q = bLocal(f.p),
    off = Math.hypot(q[0], q[2]),
    want = PS.calm ? off : Math.max(46, 100 - 54 * u),
    to = bWorld((q[0] / (off || 1)) * want, BEAK[1] + 4, (q[2] / (off || 1)) * want, 0),
    k = Math.min(1, dt * (slow ? 0.8 : 1.4)),
    x = b.at![0] - f.p[0],
    z = b.at![1] - f.p[2],
    most = (slow ? 0.6 : 1.6) * dt;
  for (let i = 0; i < 3; i++) f.p[i] += (to[i] - f.p[i]) * k;
  f.p[1] = clamp(f.p[1], f.floor, f.ceil);
  f.yaw = wrap(f.yaw + clamp(wrap(Math.atan2(x, z) - f.yaw), -most, most));
  f.pitch += (Math.atan2(f.ground + (b.hgt ?? HOVER) - f.p[1], Math.hypot(x, z)) - f.pitch) * Math.min(1, dt * 2);
  f.bank *= Math.max(0, 1 - dt * 3);
  f.warn = f.yr = 0;
}

/** down, under, and up again: under water there's only its shadow, and torpedoes bursting up at you */
function dive(b: Boss, dt: number) {
  if (!b.dv || b.dv === 'up') return;
  const was = b.dvT ?? 0;
  b.dvT = was + dt;
  b.fireT = Math.max(b.fireT, 1);
  if (b.dv === 'down') {
    if (was < 0.6 && b.dvT >= 0.6) wash(b, 1.1);
    if ((b.hgt ?? 0) > DEEP + 1) return;
    b.dv = 'under';
    b.dvT = 0;
    b.tpT = 0.6;
  } else if (b.dv === 'under') {
    b.tpT = (b.tpT ?? 1) - dt;
    if (b.tpT <= 0 && b.dvT < UNDER - 0.8) {
      b.tpT = b.loop ? 1.2 : 1.7;
      for (const s of [-1, 1]) {
        const w = bWorld(s * 11, 0, -14, 0);
        w[1] = G.af!.ground + 0.4;
        shootAt(w, s * 4 + (Math.random() - 0.5) * 8, 2.8, 0.8, { rk: true, arc: 7 });
        G.bul[G.bul.length - 1].trp = 1;
      }
      tone(90, 300, 0.4, 'sine', 0.1);
    }
    if (b.dvT < UNDER) return;
    b.dv = 'rise';
    b.dvT = 0;
    wash(b, 1.2);
    tone(60, 220, 1.2, 'sine', 0.12);
  } else if ((b.hgt ?? 0) > HOVER - 4) b.dv = 'up';
}

/** an arm has been shot off */
export function armOff(b: Boss) {
  const n = armsLeft(b);
  if (n) {
    popText(W / 2, H * 0.2, 'Arm down!', look.col, 1.6);
    announce(`Arm down. ${n} left.`);
    return;
  }
  b.crip = 'fall';
  b.cvy = 0;
  b.ram = b.grb = undefined;
  b.dv = undefined;
  b.rip = [];
  popText(W / 2, H * 0.2, look.name + ' is going down!', look.core, 2.4);
  announce(`That was its last arm. ${look.name} is going down.`);
  tone(420, 60, 1.5, 'sawtooth', 0.08);
}
/** water thrown up all round it */
function wash(b: Boss, big: number) {
  for (const z of [-14, 0, 14]) levSplash(b, z, big * (z ? 0.8 : 1.3));
}
/** falling into the lagoon, bobbing back up, then splitting open to let the drone out */
function wreck(b: Boss, f: AirFight, dt: number): number {
  b.gr = b.bk = 0;
  b.fireT = Math.max(b.fireT, b.dr ? 0 : 1);
  if (b.crip === 'fall') {
    b.cvy = (b.cvy ?? 0) - 40 * dt;
    b.hgt = (b.hgt ?? HOVER) + b.cvy * dt;
    if (b.hgt > 6) return b.hgt;
    b.crip = 'down';
    b.cleft = 0;
    /* (the launcher and guns tear off as it goes in) */
    for (const g of b.segs)
      if (!g.gone) {
        g.gone = 1;
        if (g.sx != null) boom(g.sx, g.sy!, 30, look.core, true);
      }
    wash(b, 1.9);
    crunch(0.5, 2.4, 900);
    tone(300, 70, 1.6, 'sine', 0.16);
    popText(W / 2, H * 0.2, 'It’s in the water!', look.col, 1.8);
    announce(`${look.name} has fallen into the lagoon.`);
  }
  /* afloat: it plunges under, comes back up and settles, rocking */
  const v = (b.cvy = (b.cvy ?? 0) + ((3 - b.hgt!) * 9 - (b.cvy ?? 0) * 2.6) * dt);
  b.hgt = Math.max(-16, b.hgt! + v * dt);
  b.roll = (b.roll ?? 0) * Math.max(0, 1 - dt * 2) + (PS.calm ? 0 : Math.sin(b.t * 1.3) * 0.09 * Math.min(1, dt * 2));
  b.pitch = PS.calm ? 0 : Math.sin(b.t * 0.9) * 0.05;
  if (Math.abs(v) > 5 || b.hgt < 0) return b.hgt;
  const was = b.cleft ?? 0;
  b.cleft = Math.min(1, was + dt / 2.4);
  if (was < 1 && b.cleft >= 1) release(b);
  if (b.dr && b.phase === 'fight') {
    drone(b, f, dt);
    /* (a beat to see it get out; then the film, with the countdown waiting) */
    if (b.film != null) {
      if ((b.film -= dt) <= 0) {
        b.film = undefined;
        startCut(b.at![0], f.ground, b.at![1]);
      }
    } else guide(b, dt);
  }
  return b.hgt;
}
function release(b: Boss) {
  const p = bWorld(0, 22, 0, 0),
    /* (it's lightly built: just over a quarter of what the reactor would have taken, or an eighth of a Prime's) */
    less = b.loop ? b.core.hp * 0.88 : Math.max(0, b.core.hp - 30);
  b.core.hp -= less;
  b.core.max -= less;
  b.total -= less;
  b.dr = { p, v: [0, 14, 0], yaw: b.yaw ?? 0, pitch: 0, bank: 0, a: b.yaw ?? 0, t: 0 };
  b.sky = { t: 0, said: guideFor(b) };
  b.film = 1.3;
  flyIn(b.loop ? 4 : 3);
  popText(W / 2, H * 0.2, 'Shoot down the drone!', look.core, 2.8);
  announce(`It has split open and launched a drone, which is guiding a satellite strike onto this spot. Shoot the drone down within ${guideFor(b)} seconds.`);
  radio('copilot', 'He’s using the satellite targeting system!', 'We’re gonna get nuked! Shoot that drone down!');
  tone(200, 1200, 1.2, 'sawtooth', 0.06);
}
/** the drone: round and round the wreck, swinging in and out and up and down, its marker on it all the while. It's hard to hold on to: it doubles back
    without warning, breaks away hard when you hit it, and shoots back. Half-way through, more planes come to cover it */
function drone(b: Boss, f: AirFight, dt: number) {
  const d = b.dr!;
  d.t += dt;
  /* (flown free it ranges wider; on the rail it stays where you can keep it in view) */
  const r = f.bs === 'free' ? 62 + 28 * Math.sin(d.t * 0.31) : 42 + 13 * Math.sin(d.t * 0.37),
    y = f.ground + 42 + 17 * Math.sin(d.t * 0.53);
  d.dir ??= -(f.way ?? 1);
  d.brk = Math.max(0, (d.brk ?? 0) - dt);
  d.turn = (d.turn ?? 2.5) - dt;
  /* (hit, it breaks away up or down, now and then doubling back; never twice in a row, so you can get back on it) */
  if (b.core.hit > 0 && d.turn < 1.6 && !d.brk) {
    d.brk = 0.7;
    d.up = d.p[1] > f.ground + 44 ? -1 : 1;
    d.turn = Math.random() < 0.3 ? 0 : 2.8;
  }
  if (d.turn <= 0) {
    d.dir = -d.dir;
    d.turn = 2.8 + Math.random() * 1.8;
  }
  if (!d.more && b.sky && b.sky.t > guideFor(b) / 2) {
    d.more = 1;
    flyIn(2);
    announce('More planes are flying in to cover the drone.');
  }
  d.a += ((d.brk ? 62 : 44) / r) * dt * d.dir;
  const g: V3 = [b.at![0] + Math.sin(d.a) * r - d.p[0], y + (d.brk ? d.up! * 20 : 0) - d.p[1], b.at![1] + Math.cos(d.a) * r - d.p[2]],
    n = Math.hypot(...g) || 1,
    sp = Math.min(d.brk ? 76 : 64, n * 2.6),
    k = Math.min(1, dt * 3.6);
  for (let i = 0; i < 3; i++) {
    d.v[i] += ((g[i] / n) * sp - d.v[i]) * k;
    d.p[i] += d.v[i] * dt;
  }
  d.p[1] = Math.max(d.p[1], f.ground + 8);
  const flat = Math.hypot(d.v[0], d.v[2]),
    turn = clamp(wrap(Math.atan2(-d.v[0], -d.v[2]) - d.yaw), -3 * dt, 3 * dt);
  d.yaw = wrap(d.yaw + turn);
  d.bank += (clamp((turn / Math.max(dt, 1e-3)) * 0.6, -0.7, 0.7) - d.bank) * Math.min(1, dt * 3);
  d.pitch += (clamp(Math.atan2(d.v[1], flat || 1), -0.6, 0.6) - d.pitch) * Math.min(1, dt * 3);
}
/** the satellite homing in: warnings as time runs out, then the strike */
function guide(b: Boss, dt: number) {
  const s = b.sky!;
  if (s.hit == null) {
    s.t += dt;
    const left = guideFor(b) - s.t;
    for (const n of [5, 3])
      if (left <= n && s.said > n) {
        s.said = n;
        popText(W / 2, H * 0.2, `Satellite strike in ${n}!`, look.core, 1.6);
        announce(`Satellite strike in ${n} seconds. Shoot the drone.`);
        tone(520, 780, 0.35, 'square', 0.05);
        if (n === 5) radio('copilot', 'Five seconds!', 'Take out that drone!');
      }
    if (left > 0) return;
    s.hit = 0;
    popText(W / 2, H * 0.2, 'Satellite strike!', look.core, 1.6);
    tone(1600, 60, STRIKE, 'sawtooth', 0.12);
    return;
  }
  const was = s.hit;
  s.hit += dt;
  if (was >= STRIKE || s.hit < STRIKE) return;
  /* everything there goes, you included, and it's back to the checkpoint */
  detonate(b);
}

/** its launcher and guns following you; an arm rears up just before it slaps the water */
export function krakenAim(b: Boss, f: AirFight, dt: number) {
  const q = bLocal(f.p);
  for (const g of b.segs) {
    if (g.gone) continue;
    const on = (g.lock ?? 0) > b.t;
    if (isArm(g.i)) {
      g.out = (g.out ?? 0) + ((on ? 1 : 0) - (g.out ?? 0)) * Math.min(1, dt * (on ? 3.5 : 11));
      continue;
    }
    const o = krakenPos(g.i, b),
      y = g.yw ?? 0,
      sp = (on ? 3 : 1.4) * dt,
      el = clamp(Math.atan2(q[1] - o[1], Math.hypot(q[0] - o[0], q[2] - o[2])) + (g.i === 8 ? 0.25 : 0), -0.5, 1);
    g.yw = y + clamp(clamp(wrap(levAim(b, o)), -1.7, 1.7) - y, -sp, sp);
    g.el = (g.el ?? 0) + (el - (g.el ?? 0)) * Math.min(1, dt * 3);
  }
}

/** its attacks in turn: rockets, guns, arms slapping the water up at you. The drone: short bursts at you */
export function krakenFire(b: Boss, alive: BossSeg[]) {
  const rip = (b.rip ??= []);
  if (b.crip) {
    if (!b.dr) return;
    for (let k = 0; k < (b.loop ? 6 : 5); k++) rip.push({ at: b.t + 0.2 + k * 0.12, i: -1, k, sp: (k - 2) * 4 });
    b.fireT *= 0.95;
    return;
  }
  const has = (i: number) => alive.some((g) => g.i === i),
    arms = alive.filter((g) => isArm(g.i)),
    can = [has(8), has(9), arms.length > 0];
  let s = b.emit++ % 3;
  for (let n = 0; n < 3 && !can[s]; n++) s = (s + 1) % 3;
  if (s === 0) {
    b.segs[8].lock = b.t + 1.8;
    for (let k = 0; k < 6; k++) rip.push({ at: b.t + 0.6 + k * 0.17, i: 8, k, sp: k ? (k - 2.5) * 7 : 0 });
  } else if (s === 1) {
    b.segs[9].lock = b.t + 2;
    const dir = Math.random() < 0.5 ? -1 : 1;
    for (let k = 0; k < 14; k++) rip.push({ at: b.t + 0.5 + k * 0.08, i: 9, k: k % 3, sp: dir * (k - 6.5) * 2.6 });
  } else {
    /* the two arms nearest you rear up and slam down: each throws a sheet of shots */
    const q = bLocal(G.af!.p),
      off = (g: BossSeg) => {
        const p = krakenPos(g.i, b);
        return Math.hypot(p[0] - q[0], p[2] - q[2]);
      },
      two = [...arms].sort((x, y) => off(x) - off(y)).slice(0, 2);
    two.forEach((g, j) => {
      const at = b.t + 1 + j * 0.45;
      g.lock = at - 0.12;
      for (let k = 0; k < 6; k++) rip.push({ at: at + 0.1 + k * 0.02, i: g.i, k, sp: (k - 2.5) * 6 });
    });
    tone(120, 60, 0.7, 'sine', 0.12);
  }
  b.fireT *= (b.loop ? 0.42 : 0.52) + 0.13 * (arms.length / 8);
}
