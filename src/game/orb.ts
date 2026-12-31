/* The Gyre rolling through a sector before you fight it, shut tight: nothing hurts it. Far off, it crosses your path on the
   horizon: the first few times that's all it does, to be seen and wondered at. Close to,
   it comes at you from ahead, weaving, both guns firing and flattening whatever's in its way, then breaks off to one side. Later on it also
   cuts straight across in front of you. It's one path all the way: it's always ahead of you, and whichever side it goes off, it comes back on that
   side; until the last time, when it pulls away ahead, to where you'll fight it. */
import { mark as goal } from './goals';
import { uncount } from './tally';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { orbTime } from '../level/orbs';
import { dX, groundAt, X, Y, zoneAt } from '../level/track';
import { boom } from '../render/fx';
import { S as PS } from '../settings';
import { G } from '../state';
import type { Boss, Target, V2 } from '../types';
import { cs, toScr } from '../render/camera';
import { F, H, W } from '../config';
import { radio } from '../ui/radio';
import { BDEF, BORDER, bWorld, levAim } from './bossShape';
import { shootAt } from './combat';
import { shatter } from './gate';
import { topple } from './tower';
import { scramble } from './support';
import { isGround } from './groundShape';
import { BALL, gyreArc, gyreMuzzle, gyrePos } from './gyreShape';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  ease = (t: number) => t * t * (3 - 2 * t),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  /** how far ahead it comes from, and holds; how long it takes to come in, and to pull away */
  FROM = 340,
  HOLD = 135,
  PASS = 3.4,
  AWAY = 2.6,
  /** or, when it means to come back, to break off to one side: how long */
  LOOP = 3.4,
  /** how far out to the side it comes in from and goes off to, well out of view at that distance (in a headset too) */
  WIDE = 520,
  /** arriving to be fought: how long it rolls in for, then sits there facing you, and how far off it is when the fight is offered */
  IN = 4,
  SIT = 1.3,
  OFF = 250;
/** how far across it has to be from the track there to be `x` to the side of straight ahead of you. (On a bend, the track itself may be well off
    to one side, and then it would seem to go off one way and come back the other) */
const across = (z: number, x: number) => x - cs(X(z), Y(z), z)[0];

/** it, shut, somewhere down the track */
export function ballOf(loop: number): Boss {
  const def = BDEF.gyre;
  return {
    kind: 'gyre', def, loop, S: (1 + 0.15 * loop) * (def.sz ?? 1), phase: 'fight', t: 0, d: 0, z: 0, ox: 0, oy: 0, bank: 0, lg: 0, open: 0, rot: 0, rot2: 0, fireT: 9, minT: 9, wasOpen: 0, dieT: 0, nextBoom: 0, emit: 0,
    segs: Array.from({ length: def.n }, (_, i) => ({ seg: 1 as const, i, a: 0, hp: 1, max: 1, hit: 0, sx: null })),
    core: { core: 1 as const, hp: 1, max: 1, hit: 0, sx: null },
    total: 1, orb: 1, rla: 0, tw: 0, yaw: 0,
  };
}
/** run fn as if it were the boss (its shape and shots are worked out in the boss's frame) */
export function asBoss<T>(b: Boss, fn: () => T): T {
  const was = G.boss;
  G.boss = b;
  try {
    return fn();
  } finally {
    G.boss = was;
  }
}
/** something for your own side to shoot at while it's out: the front of the ball, as it's seen from where you are. Null: it isn't there, or it's
    still behind you or beside you. (Shut, it takes no harm from any of it: see `glance`) */
const mark = { hp: 1, hit: 0, sx: null } as unknown as Target;
export function orbMark(): Target | null {
  const o = G.orb;
  if (!o || !o.b.z || o.d < 60 || G.boss || G.af) return null;
  const b = o.b,
    c = cs(X(b.z) + b.ox, Y(b.z) + b.oy, b.z - BALL * (b.S || 1) * 0.8);
  if (c[2] < 20) return null;
  const px = W / 2 + (c[0] / c[2]) * F;
  if (px < -200 || px > W + 200) return null;
  [mark.sx, mark.sy] = toScr(px, H / 2 - (c[1] / c[2]) * F);
  mark.sr = (BALL * (b.S || 1) * F) / c[2];
  mark.cz = c[2];
  return mark;
}
export const isOrb = (o: Target) => o === mark;
/** a shot from your side bursting on its armour, somewhere on the side toward you */
export function glance(big: number, col: string): [number, number] {
  const a = Math.random() * 6.283,
    r = Math.sqrt(Math.random()) * (mark.sr ?? 20) * 0.6,
    x = mark.sx! + Math.cos(a) * r,
    y = mark.sy! + Math.sin(a) * r;
  boom(x, y, big, col, false);
  return [x, y];
}
const openTo = (z: number) => {
  for (let q = G.z; q < z; q += 20) if (zoneAt(G.L, q) !== 'field') return false;
  return true;
};
/** the end of its sector: it rolls in to be fought, from the side it last went off to (or from up the line, if that's where it went), brakes, and
    swings round to face you. The boss fight starts from exactly there: see `arrived` */
export function arrive() {
  const z1 = G.z + G.v * (IN + SIT),
    yaw = Math.atan(dX(z1)),
    end: V2 = [X(z1) + Math.sin(yaw) * OFF, z1 + Math.cos(yaw) * OFF],
    side = G.orbSide ?? (Math.random() < 0.5 ? -1 : 1),
    z = side ? G.z + 430 : end[1] + 270,
    from: V2 = [X(z) + (side ? across(z, side * 560) : 30), z],
    where = side < 0 ? 'on the left' : side > 0 ? 'on the right' : 'dead ahead';
  G.orb = { b: ballOf(Math.min(2, Math.floor((G.sector - 1) / BORDER.length))), kind: 'arrive', t: 0, T: IN + SIT, side, d: z - G.z, fire: 99, q: [], x: 0, to: 0, way: [from, end] };
  radio('copilot', `Here it comes, ${where}!`, 'It’s not running this time. Get ready!');
  announce(`The giant armoured ball is rolling in ${where} to face you.`);
  tone(44, 66, IN, 'sawtooth', 0.1);
}
/** it has rolled in and stopped: hand it over to the boss fight just as it stands */
export const arrived = () => (G.orb?.kind === 'arrive' && G.orb.t >= G.orb.T ? G.orb.b : null);
export function stepOrb(dt: number, on: boolean) {
  const list = G.L.orbs ?? [];
  if (!G.orb) {
    if (!on || G.boss || G.af || G.cave || G.train) return;
    const at = list.find((o) => !o.done && G.z >= o.z && G.z < o.z + G.v * 2);
    if (!at || (G.con && at.kind !== 'far')) return;
    at.done = 1;
    const far = at.kind === 'far',
      chase = at.kind === 'chase',
      side = G.orbSide || (Math.random() < 0.5 ? -1 : 1),
      again = G.orbSide != null,
      /* (it only goes off up the line if that's open ground all the way) */
      last = !far && !list.some((o) => !o.done && o.z > G.z) && openTo(G.z + G.v * orbTime(at.kind) + 620),
      where = side < 0 ? 'left' : 'right';
    /* (in on one side, off on the other) */
    G.orbSide = last ? 0 : -side;
    G.orb = { b: ballOf(Math.min(2, Math.floor((G.sector - 1) / BORDER.length))), kind: at.kind, t: 0, T: orbTime(at.kind), side, d: far ? 420 : chase ? FROM : 260, fire: chase ? 2.2 : 1.3, q: [], x: 0, last, to: last ? 0 : -side };
    if (far) {
      const seen = list.filter((q) => q !== at && q.done && q.kind === 'far').length;
      /* (said once each, in order; these are for the story: it isn't after you yet) */
      if (!again) radio('copilot', 'What is that thing?', 'Something huge, rolling across the horizon!');
      else if (seen === 1) radio('copilot', 'There it is again!', `Out on the horizon, coming from the ${where}. It’s flattening everything in its way!`);
      else radio('copilot', 'It’s still out there.', `Off to the ${where}, and heading the same way we are.`);
      announce(`Far ahead a giant armoured ball rolls across your path from the ${side < 0 ? 'left' : 'right'}.`);
    } else if (!chase) {
      radio('copilot', `It’s cutting across us from the ${where}!`, 'Watch those guns!');
      announce(`The giant armoured ball is rolling across in front of you from the ${where}.`);
    } else {
      radio('copilot', 'It’s coming straight at us!', `In from the ${where}, rolled up tight. Nothing will get through. Watch those guns!`);
      announce(`A giant armoured ball is rolling at you from ahead on the ${where}. You can’t hurt it while it’s shut. Dodge its guns.`);
    }
    tone(48, 60, 3, 'sawtooth', 0.09);
    return;
  }
  const o = G.orb,
    b = o.b,
    S = b.S || 1;
  o.t += dt;
  b.t += dt;
  if ((o.t > o.T && o.kind !== 'arrive') || G.boss || G.af || G.cave || G.train) {
    if (G.orb!.kind === 'chase') goal('chased');
    G.orb = null;
    return;
  }
  const z0 = b.z,
    x0 = b.ox,
    first = !z0;
  if (o.way) {
    /* in from the side in a long curve, slowing all the way, then stock still while you close on it */
    const k = Math.min(1, o.t / IN),
      e = 1 - (1 - k) ** 2,
      [p, q] = o.way,
      wz = p[1] + (q[1] - p[1]) * e + Math.sin(k * 3.1416) * (o.side ? 50 : 0);
    o.d = wz - G.z;
    b.ox = p[0] + (q[0] - p[0]) * e + (o.side ? 0 : Math.sin(k * 6.283) * 22 * (1 - k)) - X(wz);
  } else if (o.kind === 'cross') {
    /* right across in front of you, closing as it goes, and off the other side */
    const k = o.t / o.T,
      /* (the last time, it turns up the line instead) */
      up = o.last ? ease(clamp((k - 0.4) / 0.6, 0, 1)) : 0;
    o.d = 260 - 100 * Math.sin(k * 3.1416) + up * 330;
    b.ox = across(G.z + o.d, o.side * (400 - 800 * k)) * (1 - up);
    if (on && o.last && k >= 0.55 && k - dt / o.T < 0.55) radio('copilot', 'It’s pulling away!', 'It’s heading up the line. That’s where we’ll have to fight it.');
  } else if (o.kind === 'far') {
    /* (always well ahead of you, from one side to the other) */
    const k = o.t / o.T;
    o.d = 420 - 80 * k;
    b.ox = across(G.z + o.d, o.side * (540 - 1080 * k));
    if (on && o.t >= o.T - 1.2 && o.t - dt < o.T - 1.2) {
      const next = list.find((q) => !q.done && q.z > G.z);
      if (next?.kind === 'far') radio('copilot', `It’s gone off to the ${o.to < 0 ? 'left' : 'right'}.`, 'I don’t think it’s seen us.');
      else radio('copilot', 'I think it’s seen us!', `It’s gone off to the ${o.to < 0 ? 'left' : 'right'}. Watch that side. It’ll be back.`);
    };
  } else {
    /* (whatever happens it never rolls at a tunnel, a city or water: if the open ground ahead of it runs out, it breaks off to the side) */
    if (!o.last && b.z && o.t > PASS && o.t < o.T - LOOP && zoneAt(G.L, b.z + 90) !== 'field') o.t = o.T - LOOP;
    const inn = ease(clamp(o.t / PASS, 0, 1)),
      out = o.last ? Math.max(0, o.t - (o.T - AWAY)) : 0,
      /* (off to the side, the way it came in) */
      off = o.last ? 0 : ease(clamp((o.t - (o.T - LOOP)) / LOOP, 0, 1)),
      keep = 1 - off;
    o.d = FROM + (HOLD - FROM) * (inn - off) + Math.sin(o.t * 0.9) * 14 * inn * keep + out * out * 45;
    /* (in from the side, weaving across the road ahead, then out to the other side) */
    const side = 1 - inn + off;
    b.ox = across(G.z + o.d, (o.side * (1 - inn) + o.to * off) * WIDE) * side + Math.sin(o.t * 1.15) * 26 * ease(clamp((o.t - PASS) / 2, 0, 1)) * keep;
    const bye = o.T - (o.last ? AWAY : LOOP);
    if (on && o.t >= bye && o.t - dt < bye)
      if (o.last) radio('copilot', 'It’s pulling away!', 'It’s heading up the line. That’s where we’ll have to fight it.');
      else radio('copilot', `It’s breaking off to the ${o.to < 0 ? 'left' : 'right'}!`, list.some((q) => !q.done && q.z > G.z) ? 'Watch that side. It’ll be back.' : 'It’ll be waiting for us at the end of the line.');
  }
  b.z = G.z + o.d;
  /* (over a dip or a rise in the ground it rides up smoothly) */
  const h = groundAt(b.z) + BALL * S;
  b.oy = first ? h : b.oy + (h - b.oy) * Math.min(1, dt * 5);
  if (first && o.way) b.yaw = Math.atan2(o.way[0][0] - o.way[1][0], o.way[0][1] - o.way[1][1]);
  if (first || !dt) return;
  const vx = (b.ox - x0) / dt,
    vz = (b.z - z0) / dt;
  /* it points the way it's going, and turns as fast as it's moving */
  const face = o.way && o.t > IN - 0.3 ? Math.atan(dX(G.z)) : Math.atan2(-vx, -vz);
  b.yaw = wrap((b.yaw ?? 0) + clamp(wrap(face - (b.yaw ?? 0)), -4 * dt, 4 * dt));
  b.rla = (b.rla ?? 0) + (Math.hypot(vx, vz) / (BALL * S)) * dt;
  crush(b, z0, on);
  if (o.kind === 'far') return;
  /* the Guard comes in after it */
  if (on && o.kind === 'chase' && o.t >= 2.4 && o.t - dt < 2.4) scramble();
  if (o.way) {
    /* (it slams to a stop) */
    if (o.t >= IN && o.t - dt < IN) {
      crunch(0.5, 0.8, 420);
      tone(58, 30, 0.6, 'sine', 0.16);
      if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.25);
    }
  }
  if (!PS.calm && Math.abs(o.d) < 60) G.shake = Math.max(G.shake ?? 0, 0.08);
  asBoss(b, () => guns(dt, on));
}
/** its two guns, turning on the ends of its axle: level, whatever the ball is doing */
function guns(dt: number, on: boolean) {
  const o = G.orb!,
    b = o.b;
  for (const i of [8, 9]) {
    const g = b.segs[i],
      [rest, half] = gyreArc(b, i),
      /* (it's driving away from you, so they swing right round to look back) */
      want = rest + clamp(wrap(levAim(b, gyrePos(i, b)) - rest), -half * 2.4, half * 2.4);
    g.yw = wrap((g.yw ?? rest) + clamp(wrap(want - (g.yw ?? rest)), -4 * dt, 4 * dt));
    g.mf = Math.max(0, (g.mf ?? 0) - dt);
    g.spn = (g.spn ?? 0) + dt * 20;
  }
  o.fire -= dt;
  if (on && o.fire <= 0 && o.t < o.T - (o.kind === 'cross' ? 1.6 : o.last ? AWAY : LOOP) && o.d > 70) {
    const i = o.x++ % 2 ? 9 : 8,
      dir = i === 9 ? 1 : -1,
      n = 12;
    for (let k = 0; k < n; k++) o.q.push({ at: o.t + 0.25 + k * 0.06, i, sp: dir * ((k / (n - 1)) * 2 - 1) * 10 });
    o.fire = 1.5;
    tone(60, 380, 0.4, 'sawtooth', 0.025);
  }
  for (const q of o.q)
    if (q.at <= o.t) {
      const p = gyreMuzzle(b, q.i, 0);
      shootAt(bWorld(p[0], p[1], p[2], 0), q.sp, 1.6, 0.8, { tr: true, quiet: true });
      G.bul[G.bul.length - 1].gt = 1;
      b.segs[q.i].mf = 0.08;
      tone(190, 80, 0.05, 'square', 0.02);
    }
  o.q = o.q.filter((q) => q.at > o.t);
}
/** whatever's in its way is flattened, and nothing slows it: it goes straight through buildings and forcefields, and rocks, trees, poles, towers, cars, and its own side's vehicles. It scores you nothing */
function crush(b: Boss, was: number, on: boolean) {
  const r = BALL * (b.S || 1) * 0.75,
    under = (z: number, x: number, w: number) => Math.abs(z - b.z) < r + 6 && Math.abs(x - b.ox) < r + w;
  let hit = 0;
  const burst = (o: { sx?: number | null; sy?: number; sr?: number }, col: string, big: number) => {
    hit++;
    if (o.sx != null) boom(o.sx, o.sy!, Math.max(big, (o.sr || 0) * 1.2), col, false);
  };
  for (const d of G.L.deco) if (!d.gone && under(d.z, d.x, d.r || 0)) (d.gone = 1), burst(d, '#ffd84d', 14);
  for (const y of G.L.pylons) if (!y.gone && y.fallT == null && under(y.z, y.x, 1)) (y.gone = 1), (y.fallT = 0), burst(y, '#bff8ff', 10);
  /* (all the way from where it was last frame, so nothing slips by) */
  const lo = Math.min(was, b.z) - r,
    hi = Math.max(was, b.z) + r;
  let through = '';
  for (const t of G.L.towers)
    if (!t.gone && t.z < hi && t.z + t.d > lo && Math.abs(t.x - b.ox) < r + t.hw) {
      topple(t, false, true);
      through = 'building';
    }
  for (const g of G.L.gates)
    if (!g.gone && g.z < hi && g.z > lo && Math.abs(b.ox) < r + g.hw) {
      shatter(g, false, true);
      through = 'forcefield';
    }
  if (through && on) radio('copilot', `It went straight through that ${through}!`, 'Nothing slows it down!');
  for (const a of G.traf?.cars ?? []) if (!a.gone && under(a.z, a.x, 2)) (a.gone = 1), burst(a, '#ff9a3d', 12);
  for (const e of G.en) if (!e.gone && isGround(e.type) && under(e.z, e.ox, 3)) uncount(e), (e.gone = 1), burst(e, '#ff9a3d', 24);
  if (hit) crunch(0.35, 0.7, 600);
}
