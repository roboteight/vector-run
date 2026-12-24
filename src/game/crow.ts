/* The Storm Crow in the open: the one boss that flies like a fighter, so you chase it. It flies wide circuits; now and then it
   comes round and makes a gun run straight at you. Sit on its tail and its tail gun opens up, and before long it either breaks
   hard away or swings its nozzles down and stops dead in the air, turning on you as you overshoot. Every one of these is
   called out as it starts. Circling, you ride round the middle and it stays in front of you, flying tighter and slower. */
import { crunch, tone } from '../audio/sfx';
import { H, W } from '../config';
import { announce } from '../dom';
import { popText } from '../render/fx';
import { S as PS } from '../settings';
import type { AirFight, Boss, BossSeg, V2, V3 } from '../types';
import { vr } from '../vr/flag';
import { airVel } from './airfight';
import { G } from '../state';
import { bLocal, bWorld, levAim, look } from './bossShape';
import { crowArc, CROW_POS, isCBox, isCGat, isCPod, isHow } from './crowShape';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** how fast it cruises, runs at you and breaks away, and how far out its circuits go */
const CRUISE = 60,
  RUN = 76,
  BREAK = 88,
  /** its boost, when it has had enough of you following: how fast, for how long, and how soon that shakes you off */
  DASH = 165,
  DASH_T = 3,
  SHAKE_T = 0.8,
  /** how much it takes from you on its tail before it does that early, as a share of one weapon. (Losing a weapon breaks the
      lock there and then, so nobody takes two in one go) */
  SORE = 1.4,
  BAIT_T = 4.2,
  RANGE = 190,
  /** how far out it leads you round when you follow it */
  LED_R = 230,
  /** how long it takes you on its tail, and how long it hangs in the air */
  TAIL = 5,
  HANG = 4.6;

const say = (t: string, a: string) => {
  popText(W / 2, H * 0.2, t, look.core, 1.8);
  announce(`${look.name} ${a}`);
};
function start(b: Boss, f: AirFight, m: NonNullable<Boss['man']>) {
  b.man = m;
  b.manT = 0;
  b.onIt = 0;
  if (m === 'run') {
    say('It’s coming at you!', 'is coming round for a gun run at you.');
    tone(220, 620, 0.9, 'sawtooth', 0.06);
    b.fireT = Math.max(b.fireT, 0.9);
  } else if (m === 'break') {
    say('It’s breaking away!', 'is breaking hard away.');
    b.tack = Math.random() < 0.5 ? -1 : 1;
    b.climb = (b.hgt ?? 45) > 62 ? 30 : 88;
    tone(500, 180, 0.7, 'sawtooth', 0.05);
  } else if (m === 'hang') {
    say('It’s stopping dead!', 'has swung its nozzles down and is stopping in the air. It’s turning on you.');
    crunch(0.35, 0.9, 400);
    b.fireT = Math.max(b.fireT, 1.1);
  } else if (m === 'lead') {
    b.manN = (b.loop ? 8 : 11) + Math.random() * 4;
  } else if (m === 'dash') {
    /* (always behind flares, whether it's hurt or just had enough of you) */
    b.slv ??= { n: b.loop ? 4 : 3, t: 0 };
    say('Flares! It’s boosting away!', 'is dropping flares to fool your reticle and boosting away.');
    tone(120, 900, 1.1, 'sawtooth', 0.07);
    crunch(0.4, 0.9, 700);
  } else if (m === 'loop') {
    b.goal = undefined;
    b.manN = 6 + Math.random() * 3;
    b.climb = 34 + Math.random() * 44;
  }
  if (f.bs === 'ring') b.climb = 48;
}

/** where it goes; returns its height over the ground */
export function crowFly(b: Boss, f: AirFight, dt: number): number {
  const at = b.at!,
    still = b.phase !== 'fight',
    ring = f.bs === 'ring',
    ease = (n: number) => Math.min(1, dt * n),
    me: V2 = [f.p[0] - at[0], f.p[2] - at[1]],
    d = Math.hypot(...me) || 1,
    y = b.yaw ?? 0,
    toYou = Math.atan2(-me[0], -me[1]);
  /* (what you circle: the middle, not the jet) */
  b.hub = [f.c[0], f.c[2]];
  b.hgt ??= 46;
  b.one ??= Math.max(1, ...b.segs.map((g) => g.hp));
  if (b.phase === 'die') {
    /* spiralling down, burning */
    b.hgt = Math.max(12, b.hgt - dt * 13);
    b.yaw = wrap(y + dt * 1.1);
    b.roll = clamp((b.roll ?? 0) + dt * 0.3, -1, 1);
    b.pitch = (b.pitch ?? 0) + (-0.25 - (b.pitch ?? 0)) * ease(1);
    b.at = [at[0] - Math.sin(y) * 18 * dt, at[1] - Math.cos(y) * 18 * dt];
    return b.hgt;
  }
  if (!b.man) start(b, f, 'loop');
  b.manT = (b.manT ?? 0) + dt;
  const t = b.manT;
  /* where it's been, for anyone following */
  const trail = (b.path ??= []),
    end = trail[trail.length - 1],
    here: V3 = [at[0], f.ground + b.hgt, at[1]];
  if (!end || Math.hypot(here[0] - end[0], here[1] - end[1], here[2] - end[2]) > 2) trail.push(here);
  if (trail.length > 150) trail.shift();
  /* you've chosen to follow it: it leads you a chase round the arena, weaving, climbing and diving, with its tail gun on you */
  const led = f.fol === b;
  if (!led) b.led = undefined;
  else {
    const left = b.segs.filter((g) => !g.gone),
      hp = left.reduce((n, g) => n + Math.max(0, g.hp), 0) + Math.max(0, b.core.hp);
    const was = b.led?.at === (f.folAt ?? 0) ? b.led : (b.led = { at: f.folAt ?? 0, n: left.length, hp }),
      one = left.length ? b.one : b.core.max * 0.2,
      lost = left.length < was.n;
    if (!still && (lost || was.hp - hp > one * SORE)) {
      if (b.man !== 'dash') start(b, f, 'dash');
      if (lost) f.shook = 1;
    }
  }
  if (b.man === 'dash') {
    if (led && t > SHAKE_T) f.shook = 1;
    /* (then it comes back round for you: the hunter's turn) */
    if (t > DASH_T) start(b, f, 'run');
  } else if (led && b.man === 'lead' && t > (b.manN ?? 12)) start(b, f, 'dash');
  else if (led !== (b.man === 'lead') && !still) {
    start(b, f, led ? 'lead' : 'loop');
    if (led) b.tack = Math.sin(y) * (at[1] - f.c[2]) - Math.cos(y) * (at[0] - f.c[0]) > 0 ? -1 : 1;
  }
  /* are you on its tail? */
  const behind = Math.abs(wrap(toYou - y)) > 2.3 && d < 215 && Math.abs(wrap(Math.atan2(-me[0], -me[1]) - f.yaw)) < 0.6;
  b.onIt = Math.max(0, (b.onIt ?? 0) + (behind ? dt : -dt * 0.7));
  if (!still && !led && b.man !== 'dash') {
    if (b.man === 'loop') {
      if (!ring && b.onIt > TAIL * (b.loop ? 0.75 : 1)) start(b, f, (b.runs = (b.runs ?? 0) + 1) % 2 ? 'break' : 'hang');
      else if (t > (b.manN ?? 7)) start(b, f, ring || d < 90 ? 'hang' : 'run');
    } else if (b.man === 'run' ? t > 5.5 || d < 52 : t > (b.man === 'hang' ? HANG : 2.4)) {
      start(b, f, 'loop');
      /* (off past you, or on the way it's facing) */
      b.goal = [at[0] - Math.sin(y) * 130, at[1] - Math.cos(y) * 130];
    }
  }
  /* where it's heading */
  const reach = ring ? 48 : RANGE;
  if (b.man === 'loop' && (!b.goal || Math.hypot(b.goal[0] - at[0], b.goal[1] - at[1]) < (ring ? 18 : 34))) {
    const a = Math.atan2(at[0] - f.c[0], at[1] - f.c[2]) + (1.3 + Math.random() * 1.2) * (b.tack ?? 1),
      r = reach * (0.55 + Math.random() * 0.45);
    b.goal = [f.c[0] + Math.sin(a) * r, f.c[2] + Math.cos(a) * r];
    if (!ring) b.climb = 34 + Math.random() * 44;
  }
  const v = airVel(f),
    lead = d / 150,
    /* (a run passes close beside you, not through you) */
    side = 24 * (b.tack ?? 1),
    g: V2 = b.man === 'run' ? [f.p[0] + v[0] * lead - (me[1] / d) * side, f.p[2] + v[2] * lead + (me[0] / d) * side] : (b.goal ?? [f.c[0], f.c[2]]),
    hang = b.man === 'hang' || still,
    rx = at[0] - f.c[0],
    rz = at[1] - f.c[2],
    rr = Math.hypot(rx, rz) || 1,
    inn = clamp((LED_R - rr) / 90, -1.2, 1.2),
    w = b.tack ?? 1,
    chase = Math.atan2(-((-rz / rr) * w + (rx / rr) * inn), -((rx / rr) * w + (rz / rr) * inn)) + Math.sin(t * 0.7) * 0.55,
    out = Math.hypot(at[0] - f.c[0], at[1] - f.c[2]) > f.R - 60,
    want = hang ? toYou : led || b.man === 'dash' ? chase : out && b.man !== 'run' ? Math.atan2(at[0] - f.c[0], at[1] - f.c[2]) : b.man === 'break' ? y + (b.tack ?? 1) : Math.atan2(at[0] - g[0], at[1] - g[1]),
    rate = (hang ? 1.5 : b.man === 'dash' ? 0.95 : led ? 0.6 : b.man === 'break' ? 1.05 : ring ? 1.2 : 0.8) * dt,
    turn = still && !b.t ? 0 : clamp(wrap(want - y), -rate, rate);
  b.yaw = wrap(y + turn);
  /* the nozzles swing down to stop it, and back to go */
  b.noz = (b.noz ?? 1) + ((hang ? 0 : 1) - (b.noz ?? 1)) * ease(3.2);
  const top = hang ? 0 : b.man === 'dash' ? DASH : led ? 64 : ring ? 34 : b.man === 'break' ? BREAK : b.man === 'run' ? RUN : CRUISE;
  b.way = (b.way ?? 0) + (top - (b.way ?? 0)) * ease(hang ? 2.4 : 1.5);
  let nx = at[0] - Math.sin(b.yaw) * b.way * dt,
    nz = at[1] - Math.cos(b.yaw) * b.way * dt;
  const r = Math.hypot(nx - f.c[0], nz - f.c[2]),
    most = f.R - 15;
  if (r > most) {
    nx = f.c[0] + ((nx - f.c[0]) * most) / r;
    nz = f.c[2] + ((nz - f.c[2]) * most) / r;
  }
  b.at = [nx, nz];
  const high = led ? /* (higher when you want to be under it, so there's room) */ 60 + Math.max(0, -(f.rise ?? 0)) * 36 + Math.sin(t * 0.45) * 16 : b.man === 'run' ? clamp(f.p[1] - f.ground + 9, 26, 92) : still ? 46 : (b.climb ?? 46),
    was = b.hgt;
  b.hgt += clamp((high - b.hgt) * (hang ? 0.3 : 0.9), -24, 24) * dt;
  const up = (b.hgt - was) / Math.max(dt, 1e-3);
  b.pitch = (b.pitch ?? 0) + (hang ? 0.1 + clamp(b.way * 0.006, 0, 0.35) - (b.pitch ?? 0) : clamp(up * 0.018, -0.35, 0.35) - (b.pitch ?? 0)) * ease(2.6);
  const bank = hang ? (PS.calm ? 0 : Math.sin(b.t * 1.3) * 0.04) : clamp((turn / Math.max(dt, 1e-3)) * 0.85, -0.95, 0.95);
  b.roll = (b.roll ?? 0) + (bank - (b.roll ?? 0)) * ease(3);
  return b.hgt;
}

/** its flares: when your missiles close in from any side it drops a salvo behind it, and each flare draws one off */
export function crowFlares(b: Boss, dt: number) {
  for (const f of (b.flr ??= [])) {
    f.t += dt;
    f.v[1] -= 5 * dt;
    for (let i = 0; i < 3; i++) {
      f.v[i] *= Math.pow(0.6, dt);
      f.p[i] += f.v[i] * dt;
    }
  }
  b.flr = b.flr.filter((f) => f.t < f.life && !f.hit && !f.gone);
  /* breaking your lock: waves of them, left hanging between you and it, for your reticle to catch on */
  const s = b.slv;
  if (s && b.phase === 'fight' && (s.t -= dt) <= 0) {
    const y = b.yaw ?? 0,
      way = (b.way ?? 0) * 0.45;
    for (let i = 0; i < 4; i++) {
      const o = (i - 1.5) * 13 + (Math.random() - 0.5) * 6,
        u = 5 + (i % 2) * 11 + Math.random() * 5;
      b.flr.push({ p: bWorld(o * 0.4, 0, 36, 0), v: [-Math.sin(y) * way + Math.cos(y) * o, u, -Math.cos(y) * way - Math.sin(y) * o], t: 0, life: BAIT_T, bait: 1, hp: 1, hit: 0, sx: null });
    }
    tone(1500, 350, 0.3, 'sawtooth', 0.045);
    s.t = 0.38;
    if (--s.n <= 0) b.slv = undefined;
  }
  b.flrT = Math.max(0, (b.flrT ?? 0) - dt);
  if (b.phase !== 'fight') return;
  const c = bWorld(0, 0, 0, 0),
    near = G.ms.filter((m) => !m.gone && m.air && !m.air.fl && Math.hypot(m.air.p[0] - c[0], m.air.p[1] - c[1], m.air.p[2] - c[2]) < 95);
  if (near.length && !b.flrT && G.ms.some((m) => m.air && !m.gone && m.air.o && ((m.air.o as { seg?: unknown }).seg || (m.air.o as { core?: unknown }).core))) {
    const n = b.loop ? 6 : 4,
      y = b.yaw ?? 0,
      way = b.way ?? 0;
    b.flrT = b.loop ? 7 : 9;
    for (let i = 0; i < n; i++) {
      const s = i % 2 ? 1 : -1,
        o = 16 + Math.floor(i / 2) * 11;
      b.flr.push({ p: bWorld(s * 8, -4, 34, 0), v: [-Math.sin(y) * way * 0.4 + Math.cos(y) * s * o, 9 - i, -Math.cos(y) * way * 0.4 - Math.sin(y) * s * o], t: 0, life: 2.2, hp: 1, hit: 0 });
    }
    say('Flares!', 'is dropping flares to draw off your missiles.');
    tone(1400, 300, 0.4, 'sawtooth', 0.05);
  }
  for (const m of near) {
    const f = b.flr.find((q) => !G.ms.some((o) => o.air?.fl === q));
    if (!f) break;
    m.air!.fl = f;
  }
}
/** can weapon i be turned on you? (-1: the guns fixed in its nose) Asked again as each shot goes, since it may have flown past
    you by then */
export const bears = (b: Boss, i: number) => {
  if (i < 0) return Math.abs(wrap(levAim(b, [0, -1.6, -58]))) < 0.6;
  const [rest, half] = crowArc(i);
  /* (what it launches curves round to you, so that needs only be roughly in front) */
  return Math.abs(wrap(levAim(b, CROW_POS[i]) - rest)) < half + (isCGat(i) ? 0.28 : 0.75);
};
/** is a round going this way leaving through the front of gun i (or the back, for the tail gun)? */
export function pointed(b: Boss, i: number, vx: number, vz: number): boolean {
  const y = b.yaw ?? 0,
    along = (-Math.sin(y) * vx - Math.cos(y) * vz) / (Math.hypot(vx, vz) || 1);
  return (i === 11 ? -along : along) > (i === 10 ? 0.25 : 0.7);
}
export function crowAim(b: Boss, f: AirFight, dt: number) {
  const q = bLocal(f.p);
  for (const g of b.segs) {
    if (g.gone) continue;
    const [rest, half] = crowArc(g.i),
      o = CROW_POS[g.i],
      on = (g.lock ?? 0) > b.t || b.man === 'hang' || b.man === 'run' || (g.i === 11 && (b.onIt ?? 0) > 0.5),
      want = on ? clamp(wrap(levAim(b, o) - rest), -half, half) : Math.min(half, 0.8) * 0.4 * Math.sin(b.t * (0.5 + g.i * 0.04) + g.i * 2),
      now = wrap((g.yw ?? rest) - rest),
      sp = (on ? 4 : 1.3) * dt,
      el = on ? clamp(Math.atan2(q[1] - o[1], Math.hypot(q[0] - o[0], q[2] - o[2])), g.i === 10 ? -0.8 : -0.12, g.i === 10 ? 0.8 : 0.12) : 0;
    g.yw = rest + now + clamp(want - now, -sp, sp);
    g.el = (g.el ?? 0) + (el - (g.el ?? 0)) * Math.min(1, dt * 4);
    if (isCGat(g.i)) g.spn = (g.spn ?? 0) + dt * (on ? 26 : 1.2);
  }
}

/** its attacks: on a run every forward gun, then rockets; stopped in the air, its missiles and everything else in turn; flying
    its circuits, whatever can be turned on you, and the tail gun if you're behind it */
export function crowFire(b: Boss, alive: BossSeg[], bare: boolean) {
  const rip = (b.rip ??= []),
    up = (is: (i: number) => boolean) => alive.map((g) => g.i).filter((i) => is(i) && bears(b, i)),
    n = b.emit++,
    burst = (i: number, at: number, k: number, wide: number) => {
      const dir = Math.random() < 0.5 ? -1 : 1;
      b.segs[i].lock = at + k * 0.06 + 0.3;
      /* (it walks across you, so there's a way out) */
      for (let j = 0; j < k; j++) rip.push({ at: at + j * 0.06, i, k: j, sp: dir * (j / (k - 1) - 0.5) * wide });
    },
    tubes = (i: number, at: number, k: number) => {
      b.segs[i].lock = at + k * 0.14 + 0.3;
      for (let j = 0; j < k; j++) rip.push({ at: at + j * 0.14, i, k: j, sp: (j - (k - 1) / 2) * 6 });
    };
  if (bare) {
    b.fireT *= 0.45;
    for (let k = 0; k < 14; k++) rip.push({ at: b.t + k * 0.08, i: -1, k, sp: (k - 6.5) * 2.4 });
    return;
  }
  const guns = up((i) => isCGat(i) && i !== 11),
    boxes = up(isCBox),
    pods = up(isCPod),
    lobs = up(isHow),
    tail = up((i) => i === 11),
    some = <T,>(l: T[], k: number) => l.filter((_, j) => (j + n) % Math.max(1, Math.ceil(l.length / k)) === 0);
  let did = false;
  const go = (l: number[], f: (i: number, j: number) => void) => l.forEach((i, j) => ((did = true), f(i, j)));
  if (b.man === 'run') {
    go(some(guns, 3), (i, j) => burst(i, b.t + 0.2 + j * 0.12, 18, 20));
    go(some(pods, 2), (i, j) => tubes(i, b.t + 0.9 + j * 0.2, 4));
    b.fireT *= 0.7;
  } else if (b.man === 'hang') {
    if (n % 2 || !boxes.length) go(some(pods.length ? pods : guns, 2), (i, j) => (isCPod(i) ? tubes(i, b.t + 0.5 + j * 0.2, 7) : burst(i, b.t + 0.4 + j * 0.2, 20, 22)));
    else go(some(boxes, 2), (i, j) => tubes(i, b.t + 0.5 + j * 0.3, 6));
    go(some(guns, 1), (i) => burst(i, b.t + 1, 20, 22));
    b.fireT *= 0.75;
  } else {
    if (n % 3 === 2) go(lobs, (i, j) => { for (let k = 0; k < 3; k++) rip.push({ at: b.t + 0.4 + j * 0.15 + k * 0.3, i, k, sp: (k - 1) * 9 * (j ? -1 : 1) }); b.segs[i].lock = b.t + 1.6; });
    else if (n % 3) go(some(boxes, 1), (i) => tubes(i, b.t + 0.5, 4));
    else go(some(guns, 2), (i, j) => burst(i, b.t + 0.4 + j * 0.2, 18, 22));
    go(tail, (i) => burst(i, b.t + 0.3, 16, 20));
    /* (nothing that can reach you: it tries the next sooner) */
    b.fireT *= did ? 0.7 : 0.25;
  }
  /* (the fewer weapons it has left, the faster it works them) */
  b.fireT *= (b.loop ? 0.95 : 1) * (0.72 + 0.28 * (alive.length / b.segs.length)) * (vr.on ? 1.1 : 1);
}
