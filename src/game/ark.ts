/* The last two fights. Nightfall, the satellite, in orbit: it turns its whole canopy on you like an open hand, gathers light from its claws,
   fires, and overheats. The Matriarch, in the reactor hall of the Ark Citadel: she prowls round you, lunges, launches the carriers' young, and
   burns from her throat; with her weapons and tail gone her jaws can be broken, and then there's nothing over her reactor.
   Neither is ever without something to attack with. (Shapes: arkShape.ts.) */
import { H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { popText } from '../render/fx';
import { S as PS } from '../settings';
import { G } from '../state';
import type { AirFight, Boss, BossSeg, V2, V3 } from '../types';
import { radio } from '../ui/radio';
import { airVel } from './airfight';
import { isClaw, isJaw, isRack, nightLens, STING, throat } from './arkShape';
import { beamAt } from './beam';
import { bWorld, look } from './bossShape';
import { shootAt } from './combat';
import { ramming, startRam } from './gunship';
import { sendFoe } from './open';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const isArk = (b: Boss | null) => b?.kind === 'nightfall' || b?.kind === 'matriarch';
/** how high they hang over the floor of the arena */
export const NIGHT_H = 150,
  MATRON_H = 96;
/** the beam: how long it gathers, how long it fires (as levBeam draws it), and how long the reactor lies open after */
const GATHER = 2.4,
  FIRE = 1.8,
  HOT = 5;

/** drifting from place to place round the middle, turning to face you: shared by both */
function drift(b: Boss, f: AirFight, dt: number, range: number, speed: number, turn: number) {
  const at = b.at!,
    v = (b.mv ??= [0, 0]);
  if (!b.goal || Math.hypot(b.goal[0] - at[0], b.goal[1] - at[1]) < 12) {
    const a = Math.random() * 6.283,
      r = Math.sqrt(Math.random()) * range;
    b.goal = [f.c[0] + Math.sin(a) * r, f.c[2] + Math.cos(a) * r];
  }
  const d: V2 = [b.goal[0] - at[0], b.goal[1] - at[1]],
    m = Math.hypot(...d) || 1,
    sp = b.phase !== 'fight' || b.lz ? 0 : speed;
  for (const i of [0, 1] as const) {
    v[i] += ((d[i] / m) * sp - v[i]) * Math.min(1, dt);
    at[i] += v[i] * dt;
  }
  const want = Math.atan2(at[0] - f.p[0], at[1] - f.p[2]),
    most = turn * dt;
  if (b.phase === 'fight' && !b.lzK) b.yaw = wrap((b.yaw ?? 0) + clamp(wrap(want - (b.yaw ?? 0)), -most, most));
}
/** how long before she fires the Matriarch settles on her line, and stops turning */
const LOCK = 0.55;
/** the beam, from gathering to burning out. It follows you while it gathers. Nightfall's then sweeps across the course you were on; the
    Matriarch's goes straight out of her throat along the line she locked, and never follows you (Chris, 2026-12-28) */
function beam(b: Boss, f: AirFight, dt: number, from: V3, rest: number, say: [string, string]) {
  if (b.hot) b.hot = Math.max(0, b.hot - dt);
  if (!b.lz) {
    b.lzN = (b.lzN ?? 9) - dt;
    if (b.lzN > 0 || b.ram || b.hot) return;
    b.lz = 'aim';
    b.lzT = 0;
    popText(W / 2, H * 0.2, say[0], look.core, 2.2);
    announce(`${look.name} is gathering its beam. Get ready to dodge. ${say[1]}`);
    tone(140, 1500, GATHER, 'sawtooth', 0.06);
    return;
  }
  b.lzT = (b.lzT ?? 0) + dt;
  const straight = b.kind === 'matriarch';
  if (b.lz === 'aim') {
    if (straight && !b.lzK && b.lzT > GATHER - LOCK) {
      /* (straight ahead of her, as high as you are now) */
      const at = b.at!,
        d = Math.hypot(at[0] - f.p[0], at[1] - f.p[2]),
        y = b.yaw ?? 0;
      b.lzK = 1;
      b.lzO = { p: [at[0] - Math.sin(y) * d, f.p[1], at[1] - Math.cos(y) * d], v: [0, 0, 0] };
      tone(1900, 1900, 0.12, 'square', 0.05);
    }
    if (b.lzT < GATHER) return;
    b.lz = 'fire';
    b.lzT = 0;
    b.lzD = Math.random() < 0.5 ? -1 : 1;
    b.lzB = -b.lzD * 16;
    b.lzS = 0;
    if (straight) b.lzD = b.lzB = 0;
    else b.lzO = { p: [...f.p], v: [...airVel(f)] };
    tone(60, 40, 2, 'sawtooth', 0.14);
    crunch(0.5, 1.9, 900);
    if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.25);
    return;
  }
  const was = b.lzS ?? 0,
    at = bWorld(...from, 0);
  b.lzS = Math.min(32, (b.lzT / FIRE) * 32);
  for (let k = Math.floor(was / 1.6); k < Math.floor(b.lzS / 1.6); k++) shootAt(at, 0, 0.3, 0, { tr: true, quiet: true }, beamAt(b, at));
  if (b.lzT < FIRE) return;
  b.lz = undefined;
  b.lzK = 0;
  b.lzN = rest + Math.random() * 3;
  b.hot = HOT;
  popText(W / 2, H * 0.2, 'It’s overheated: hit the reactor!', look.core, 2);
  announce('It has overheated. Its reactor is open for a few seconds.');
}

/* ---------- Nightfall ---------- */
export function nightFly(b: Boss, f: AirFight, dt: number): number {
  const ease = (n: number) => Math.min(1, dt * n);
  drift(b, f, dt, 34, 9, 0.5);
  /* (its emitter hangs straight down: to fire at you it has to swing the whole canopy round) */
  const at = b.at!,
    up = Math.atan2(f.p[1] - (f.ground + (b.hgt ?? NIGHT_H)), Math.hypot(f.p[0] - at[0], f.p[2] - at[1])),
    want = b.phase !== 'fight' ? 0.1 : b.lz ? clamp(Math.PI / 2 + up, 0.7, 1.75) : b.hot ? 0.95 : 0.34;
  b.pitch = (b.pitch ?? 0) + (want - (b.pitch ?? 0)) * ease(b.lz ? 2 : 0.8);
  /* (it opens as the fight begins, and shuts for good as it dies) */
  const jw = b.phase === 'die' ? 0.35 : b.hot ? 0.82 : 1;
  b.jw = (b.jw ?? 1) + (jw - (b.jw ?? 1)) * ease(b.phase === 'die' ? 0.5 : 1.2);
  if (b.phase === 'die') {
    b.roll = (b.roll ?? 0) + dt * 0.12;
    b.yaw = wrap((b.yaw ?? 0) + dt * 0.2);
    return (b.hgt = (b.hgt ?? NIGHT_H) - dt * 7);
  }
  return (b.hgt = NIGHT_H + (PS.calm ? 0 : Math.sin(b.t * 0.35) * 6));
}
export const nightAim = (b: Boss, f: AirFight, dt: number) => beam(b, f, dt, nightLens(), b.segs.some((g) => !g.gone) ? 9.5 : 5.5, ['It’s turning on you!', 'Its reactor opens once it has fired.']);

export function nightFire(b: Boss, alive: BossSeg[], bare: boolean) {
  const rip = (b.rip ??= []),
    n = b.emit++;
  if (b.lz === 'fire') return;
  if (bare) {
    /* (nothing left but the light itself: a slow sweep of it, side to side) */
    for (let k = 0; k < 14; k++) rip.push({ at: b.t + k * 0.09, i: -1, k, sp: (n % 2 ? 1 : -1) * (k - 6.5) * 2.4 });
    b.fireT *= 0.6;
    return;
  }
  const pods = alive.filter((g) => !isClaw(g.i)).map((g) => g.i),
    claws = alive.filter((g) => isClaw(g.i)).map((g) => g.i);
  if ((n % 2 && claws.length) || !pods.length) {
    /* round the rim, claw after claw, each lets go a bolt that curves in */
    const start = Math.floor(Math.random() * claws.length);
    claws.forEach((_, j) => {
      const i = claws[(start + j) % claws.length];
      b.segs[i].lock = b.t + 1 + j * 0.16;
      rip.push({ at: b.t + 0.5 + j * 0.16, i, k: j % 8 === 0 ? 0 : 1, sp: (j - (claws.length - 1) / 2) * 12 });
    });
    if (!pods.length) b.fireT *= 0.7;
  } else
    [pods[(n >> 1) % pods.length]].forEach((i, j) => {
      const dir = n % 4 ? -1 : 1;
      for (let k = 0; k < 14; k++) rip.push({ at: b.t + 0.4 + j * 0.3 + k * 0.08, i, k, sp: dir * (k / 13 - 0.5) * 34 });
    });
  b.fireT *= 1.05 + 0.3 * (alive.length / b.segs.length);
}

/* ---------- the Matriarch ---------- */
export function matronFly(b: Boss, f: AirFight, dt: number): number {
  const ease = (n: number) => Math.min(1, dt * n),
    fight = b.phase === 'fight';
  /* (she unfolds as you come in, and folds back to lunge) */
  b.fld = (b.fld ?? 1) + ((b.ram ? 0.75 : b.phase === 'die' ? 0.9 : 0) - (b.fld ?? 1)) * ease(b.ram ? 3 : 0.9);
  const jw = b.lz || b.hot ? 1 : b.ram ? 0.9 : b.segs.some((g) => g.i <= STING && !g.gone) ? 0.35 : 0.75;
  b.jw = (b.jw ?? 0) + (jw - (b.jw ?? 0)) * ease(2.4);
  const armed = b.segs.filter((g) => g.i <= STING && !g.gone).length / (STING + 1);
  b.arm = (b.arm ?? 1) + (armed - (b.arm ?? 1)) * ease(1.5);
  if (!fight) b.ram = undefined;
  if (b.ram) return ramming(b, f, dt);
  if (b.hub) b.hub = undefined;
  drift(b, f, dt, 78, 24, 0.55);
  if (!b.lzK) b.pitch = (b.pitch ?? 0) + ((b.phase === 'die' ? -0.35 : clamp((f.p[1] - f.ground - (b.hgt ?? MATRON_H)) / 260, -0.18, 0.18)) - (b.pitch ?? 0)) * ease(1.2);
  b.roll = (b.roll ?? 0) + ((PS.calm ? 0 : Math.sin(b.t * 0.7) * 0.05) - (b.roll ?? 0)) * ease(1);
  if (b.phase === 'die') return (b.hgt = Math.max(30, (b.hgt ?? MATRON_H) - dt * 12));
  b.dashN = (b.dashN ?? 15) - dt;
  if (fight && b.dashN <= 0 && !b.lz && !b.hot) {
    b.dashN = 15 + Math.random() * 5;
    const me: V2 = [f.p[0] - b.at![0], f.p[2] - b.at![1]];
    if (Math.hypot(...me) > 90 && Math.abs(wrap(Math.atan2(-me[0], -me[1]) - f.yaw)) < 1) startRam(b);
  }
  const h = MATRON_H + (PS.calm ? 0 : Math.sin(b.t * 0.45) * 11);
  return (b.hgt = (b.hgt ?? h) + (h - (b.hgt ?? h)) * ease(1.4));
}
export function matronAim(b: Boss, f: AirFight, dt: number) {
  /* (her sting is behind her, where you seldom see it: with everything else gone her tail goes limp, and it doesn't count) */
  const armed = b.segs.some((g) => g.i < STING && !g.gone);
  if (!armed && !b.segs[STING].gone) b.segs[STING].gone = 1 as never;
  for (const g of b.segs) if (isJaw(g.i)) g.hide = armed ? 1 : 0;
  if (!armed && !b.bared) {
    b.bared = 1;
    popText(W / 2, H * 0.24, 'Now her jaws!', look.core, 2.4);
    announce('Her weapons and armour are gone. Shoot off her four jaws.');
    radio('copilot', 'She’s got nothing left but teeth!', 'Break those jaws and there’s nothing over the reactor.');
  }
  beam(b, f, dt, throat(), armed ? 10 : 6, ['Her throat’s lighting up!', 'Her reactor stays open once she has fired.']);
}
export function matronFire(b: Boss, alive: BossSeg[], bare: boolean) {
  const rip = (b.rip ??= []),
    n = b.emit++;
  if (b.ram || b.lz === 'fire') return;
  /* the carriers' young drop out of her belly, two at a time */
  if (n % 4 === 2 && G.en.filter((e) => e.ap && !e.gone).length < 3) {
    for (const s of [-1, 1]) sendFoe(bWorld(s * 9, -20, 6, 0), (b.yaw ?? 0) + Math.PI + s * 0.8, 'hornet');
    announce('She’s launching her young.');
  }
  if (bare || alive.every((g) => isJaw(g.i))) {
    /* she spits fire: a fan of it, wider with every jaw she has left */
    const m = bare ? 9 : 5 + alive.length;
    for (let k = 0; k < m; k++) rip.push({ at: b.t + 0.3 + k * 0.1, i: bare ? -1 : alive[k % alive.length].i, k, sp: (n % 2 ? 1 : -1) * (k - (m - 1) / 2) * 5 });
    b.fireT *= 0.62;
    return;
  }
  const has = (i: number) => alive.some((g) => g.i === i),
    guns = [0, 1].filter(has),
    racks = [2, 3, 4, 5].filter(has);
  if (n % 3 === 0 && guns.length)
    guns.forEach((i, j) => {
      for (let k = 0; k < 15; k++) rip.push({ at: b.t + 0.35 + j * 0.25 + k * 0.08, i, k, sp: (j ? -1 : 1) * (k / 14 - 0.5) * 26 });
    });
  else if (n % 3 === 1 && racks.length)
    racks.slice(0, 2).forEach((_, j) => {
      const i = racks[(n + j * 2) % racks.length];
      for (let k = 0; k < 5; k++) rip.push({ at: b.t + 0.4 + j * 0.35 + k * 0.14, i, k, sp: (k - 2) * 7 });
    });
  else if (has(STING)) for (let k = 0; k < 3; k++) rip.push({ at: b.t + 0.5 + k * 0.5, i: STING, k, sp: 0 });
  else b.fireT *= 0.3;
  b.fireT *= 0.76 + 0.24 * (alive.length / b.segs.length);
}
/** which of their shots curve after you, and which come in an unbroken stream */
export const arkChase = (b: Boss, i: number, k: number) => (b.kind === 'nightfall' ? isClaw(i) && k === 0 : isRack(i) && k === 0);
export const arkGat = (b: Boss, i: number) => (b.kind === 'nightfall' ? i >= 0 && !isClaw(i) : i === 0 || i === 1);
