/* The armoured train: the battle part-way through some sectors. It runs on a railway beside your rail for a whole
   stretch of the level (level/rail.ts). It comes up from behind and settles with its last car just ahead of you. Every
   car has something to knock out: gatling turrets, missile launchers, a heavy cannon, or a flatbed with two or three
   drones parked on it and the hut that launches them (when they're gone, they're gone). Guns, huts and the reactor
   sit behind armour plates, which have to be shot off first. A wrecked car at the back
   comes off and falls behind, bringing the next one closer. With every car wrecked, the engine's reactor is bare:
   destroy that and the whole train goes up. Now and then you pull ahead of it, moving up alongside car by car, then it
   draws away again. Part-way through, your rail crosses right over it: you climb over its roof and come down on its
   other side. In some sectors you catch up with one from behind instead and overtake it: shoot what you can off
   each car as you pass, then you're level with the engine for a few seconds before you leave it behind. Run out of railway and it pulls away. Drawn by render/train.ts. */
import { ECOL, H, KINDS, pickSpecial, TYPES, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { dY, railSide, X, Y } from '../level/track';
import { railX } from '../level/rail';
import { boom, popText } from '../render/fx';
import { rotY } from '../render/solid';
import { S } from '../settings';
import { G } from '../state';
import type { CarKind, Train, TrainCar, TrainPart, V3 } from '../types';
import { radio } from '../ui/radio';
import { blastAt } from './blast';
import { makePu, shootAt } from './combat';
import { aimAt } from './groundShape';
import { T } from './trophies';

/** from one car's middle to the next, and a car's half length */
export const PITCH = 23;
const HALF = 10.4;
/** the railhead, from your rail */
export const BED = -4.6;
export const TRAIN_COL = '#ff8a4d';
/** its cars from the engine back; a later sector's train has more of them */
const ORDER: CarKind[] = ['gat', 'flat', 'msl', 'can', 'gat', 'flat', 'msl', 'can', 'gat', 'msl', 'flat', 'can'];
/** how much of a part's strength is its armour plating */
const PLATING = 0.45;
/** where a flatbed's drones stand: only as many as fit */
const BAYS = [-7.4, -1.4, 4.6];

/** a car's place in the world, and which way it heads */
export function carPose(c: TrainCar) {
  const z = c.z,
    h = Math.atan((railX(z + 8) - railX(z - 8)) / 16),
    b: V3 = [railX(z), Y(z) + BED, z],
    sl = dY(z),
    r = c.roll ?? 0,
    cr = Math.cos(r),
    sr = Math.sin(r);
  return {
    h,
    at: (p: V3): V3 => {
      const q = rotY([p[0] * cr - p[1] * sr + (c.slide ?? 0), p[0] * sr + p[1] * cr, p[2]], h);
      return [b[0] + q[0], b[1] + q[1] + q[2] * sl, b[2] + q[2]];
    },
  };
}
export function partYaw(c: TrainCar, p: TrainPart) {
  const o = carPose(c);
  return aimAt(o.at(p.p), o.h);
}
/** where a gun's barrel k ends, from its pivot and toward -z */
export const MUZ: Record<'gat' | 'msl' | 'can', V3[]> = {
  gat: [[-0.7, 1, -4.4], [0.7, 1, -4.4]],
  msl: [[-0.9, 1.9, -3], [0.9, 1.9, -3], [-0.9, 0.9, -3], [0.9, 0.9, -3], [0, 1.9, -3], [0, 0.9, -3]],
  can: [[0, 1.4, -10.5]],
};
const muzzle = (c: TrainCar, p: TrainPart, k: number): V3 => {
  const m = MUZ[p.kind as 'gat'],
    q = rotY(m[k % m.length], partYaw(c, p));
  return carPose(c).at([p.p[0] + q[0], p.p[1] + q[1], p.p[2] + q[2]]);
};

/** (overtaking it) a car you've already gone past */
const passed = (c: TrainCar) => !!G.train?.pass && c.z < G.z + 8;
/** can the engine's reactor be hit yet? Only with every car behind it wrecked (or passed, when you're overtaking) */
export const engineBare = () => !!G.train && (!!G.train.bare || G.train.cars.every((c) => c.kind === 'loco' || c.wreck != null || passed(c)));
/** everything on it the reticle can lock on to */
export const trainTargets = (): TrainPart[] => {
  const t = G.train;
  if (!t || (t.ph !== 'fight' && t.ph !== 'in')) return [];
  const bare = engineBare();
  return t.cars.flatMap((c) => (c.wreck != null ? [] : c.parts.filter((p) => !p.gone && p.sx != null && (p.kind !== 'eng' || bare))));
};
export const trainLeft = () => G.train?.cars.reduce((s, c) => s + c.parts.reduce((q, p) => q + (p.kind === 'drone' || p.gone || c.wreck != null || passed(c) ? 0 : Math.max(0, p.hp)), 0), 0) ?? 0;

export function startTrain() {
  const n = G.sector,
    pass = !!G.L.train!.pass,
    part = (kind: TrainPart['kind'], p: V3, hp: number): TrainPart => ({ tp: 1, kind, p, hp, max: hp, hit: 0, sx: null, ...(kind === 'drone' ? {} : { arm: hp * (1 - PLATING) }) }),
    /* (its strength stops growing at sector 8: after that it only gets longer) */
    m = Math.min(8, n),
    /* (lighter armour on one you overtake: you've only moments at each car) */
    k = pass ? 0.6 : 0.88,
    gun = (18 + m * 4) * k,
    make: Record<CarKind, () => TrainPart[]> = {
      loco: () => [part('gat', [0, 9.4, 3], gun), part('eng', [0, 5.6, -10.6], (54 + m * 10) * k)],
      gat: () => [part('gat', [0, 7, -5], gun), part('gat', [0, 7, 5], gun)],
      msl: () => [part('msl', [0, 5.6, -5], gun), part('msl', [0, 5.6, 5], gun)],
      can: () => [part('can', [0, 5.8, 1], (31 + m * 5) * k)],
      flat: () => [part('hut', [0, 4.6, 8.4], (16 + m * 4) * k), ...BAYS.slice(0, n < 5 ? 2 : 3).map((z) => part('drone', [0, 7.6, z], TYPES.drone.hp))],
    },
    kinds: CarKind[] = ['loco', ...ORDER.slice(0, pass ? Math.min(8, 3 + Math.ceil(n / 2)) : Math.min(ORDER.length, 6 + Math.floor(n / 2)))],
    /* (one you overtake is far ahead; otherwise it comes up from behind) */
    z0 = pass ? G.z + 235 + (kinds.length - 1) * PITCH : G.z - 30,
    cars = kinds.map((kind, i): TrainCar => ({ kind, z: z0 - i * PITCH, parts: make[kind](), fireT: 1 + (i % 3) * 0.8, launchT: 2 }));
  G.train = { ph: 'in', t: 0, z: z0, v: G.v, adv: 0, sg: 0, surges: 0, ...(pass ? { pass: 1 as const } : {}), side: G.L.train!.side, cars, q: [], boomT: 0, total: 0 };
  G.train.total = trainLeft();
  const left = G.L.train!.side < 0 ? 'left' : 'right';
  if (pass) radio(`Base to Guard Vector One, you are gaining on an armoured train, ${left} side!`, 'Hit each car as you overtake, then the engine.');
  else radio(`Base to Guard Vector One, armoured train on your ${left}!`, 'Wreck its cars from the back, then hit the engine.');
  popText(W / 2, H * 0.16, 'Armoured train!', TRAIN_COL, 2.4);
  /* its horn */
  tone(311, 305, 1, 'sawtooth', 0.06);
  tone(370, 362, 1, 'sawtooth', 0.06);
  tone(311, 305, 1.4, 'sawtooth', 0.06, 1.2);
  tone(370, 362, 1.4, 'sawtooth', 0.06, 1.2);
}

/** one of its guns, drones or huts is shot off (or its reactor) */
export function trainPartDown(p: TrainPart) {
  const t = G.train;
  if (!t || p.gone) return;
  p.gone = 1;
  const c = t.cars.find((q) => q.parts.includes(p))!,
    w = carPose(c).at(p.p);
  blastAt(w[0], w[1], w[2], 6);
  if (p.kind === 'eng') return trainDown();
  const got = p.kind === 'drone' ? TYPES.drone.pts : 400;
  G.score += got;
  if (p.sx != null) popText(p.sx, p.sy! - p.sr! - 8, '+' + got, '#fff3e6');
  T.score();
  /* a flatbed is done for with its hut; any other car once its guns are gone (the engine only with its reactor) */
  if (c.kind !== 'loco' && c.wreck == null && (c.kind === 'flat' ? p.kind === 'hut' : c.parts.every((q) => q.gone))) wreck(c);
}
/** a part's armour plates blow off, leaving it bare */
function platesOff(c: TrainCar, p: TrainPart) {
  const t = G.train!,
    w = carPose(c).at(p.p);
  p.arm = undefined;
  blastAt(w[0], w[1], w[2], 3.5);
  tone(1500, 260, 0.3, 'triangle', 0.06);
  if (p.sx != null) popText(p.sx, p.sy! - p.sr! - 8, 'Armour off', '#c9dcff');
  if (!t.told) announce('Its armour is off. Keep firing to finish it.');
  t.told = 1;
}
const NAME: Record<CarKind, string> = { loco: 'Engine', gat: 'Gun car', msl: 'Missile car', can: 'Cannon car', flat: 'Drone car' };
function wreck(c: TrainCar, quiet = false) {
  c.wreck = 0;
  for (const p of c.parts) p.gone = 1;
  const at = carPose(c).at;
  for (const z of [-6, 1, 7]) {
    const w = at([0, 5, z]);
    blastAt(w[0], w[1], w[2], z === 1 ? 12 : 7);
  }
  if (!S.calm) G.shake = Math.max(G.shake, 0.25);
  if (quiet) return;
  G.score += 600;
  const [x, y] = c.parts[0].sx != null ? [c.parts[0].sx!, c.parts[0].sy!] : [W / 2, H * 0.3];
  popText(x, y - 40, `${NAME[c.kind]} wrecked +600`, '#fff3e6', 1.6);
  G.en.push(makePu(Math.max(G.z + 30, Math.min(G.z + 110, c.z)), G.train!.side * 4, 1, Math.random() < 0.35 ? pickSpecial(Math.random()) : KINDS[Math.floor(Math.random() * 4)]));
  const left = G.train!.cars.filter((q) => q.kind !== 'loco' && q.wreck == null && !passed(q)).length;
  if (left) announce(`${NAME[c.kind]} wrecked. ${left} left.`);
}
/** overtaking it: you close in fast, go along it at a varying pace, hold level with its engine, then leave it behind.
    Returns how much faster than it you are */
function passSpeed(t: Train, n: number, dt: number) {
  const tail = t.z - (n - 1) * PITCH - G.z,
    lead = t.z - G.z;
  if (tail > 48) return Math.min(30, 12 + (tail - 48) * 0.5);
  /* (once level with the engine you stay with it, though the car behind it may draw a little ahead again) */
  if (t.held == null && t.cars.some((c) => c.kind !== 'loco' && c.wreck == null && !passed(c))) return 13 + Math.sin(t.t * 0.9) * 5;
  t.held = (t.held ?? 0) + dt;
  return t.held < 7 ? Math.max(-10, Math.min(14, (lead - 44) * 0.8)) : 26;
}
/** in the main battle: a while at its tail, then you gain on it and move up alongside (further the second time), hold
    there, and it draws ahead again */
function surge(t: Train, n: number, dt: number) {
  const most = Math.max(0, (n - 1) * PITCH - 12),
    /* (with a crossing coming up you move up alongside for it, and stay there until you're over, so the train is
       under you as you go) */
    soon = G.L.train!.cross.some((c) => c - G.z < G.v * 9 && c - G.z > -G.v * 1.5),
    goal = Math.max(n < 4 ? 0 : Math.min(most, (t.surges % 2 ? 4 : 7) * PITCH), soon ? Math.min(most, 3 * PITCH) : 0);
  if (soon && !t.up && most) {
    t.up = true;
    t.sg = 0;
    t.near = 0;
    t.surges++;
  }
  const k = Math.min(1, t.sg / 1.5);
  t.sg += dt;
  if (t.up) {
    if (t.adv < goal) t.adv = Math.min(goal, t.adv + 17 * k * dt);
    else if (t.sg > 3 && goal - t.adv < 1) t.near = (t.near ?? 0) + dt;
    if (!soon && (!goal || (t.near ?? 0) > 3)) {
      t.up = false;
      t.sg = 0;
      t.near = 0;
      if (goal) announce('The train is pulling ahead again.');
    }
  } else {
    t.adv = Math.max(0, t.adv - 15 * k * dt);
    if (goal && !t.adv && t.sg > 8) {
      t.up = true;
      t.sg = 0;
      t.surges++;
      if (t.surges === 1) popText(W / 2, H * 0.2, 'Pulling alongside!', TRAIN_COL, 2);
      announce('You are gaining on the train, moving up alongside it.');
      tone(160, 420, 0.9, 'sawtooth', 0.04);
    }
  }
}
/** the reactor goes: the whole train blows up, one car after another */
function trainDown() {
  const t = G.train!,
    got = 3000 + 500 * G.sector;
  t.ph = 'dead';
  t.t = 0;
  t.q = [];
  G.score += got;
  T.score();
  T.train();
  popText(W / 2, H * 0.24, `Train destroyed +${got}`, ECOL.pu, 2.6);
  announce(`Armoured train destroyed. ${got} bonus points.`);
  boom(W / 2 + t.side * 180, H * 0.5, 80, '#ff9a3d', true);
  crunch(1, 1.6, 500);
  tone(80, 28, 1.4, 'sine', 0.25);
}

export function stepTrain(dt: number, on: boolean) {
  const t = G.train;
  if (!t) return;
  t.t += dt;
  /* crossing over it: a word of warning as you start to climb, and then it's on your other side */
  const tr = G.L.train!,
    xi = tr.cross.filter((c) => G.z > c - tr.clen * 0.85).length;
  if (xi > (t.xs ?? 0)) {
    t.xs = xi;
    if (t.ph === 'in' || t.ph === 'fight') {
      const to = t.side < 0 ? 'right' : 'left';
      popText(W / 2, H * 0.2, 'Crossing over the train!', TRAIN_COL, 2);
      announce(`Climbing over the train. It will be on your ${to}.`);
      tone(240, 620, 0.8, 'sawtooth', 0.04);
    }
  }
  t.side = railSide(G.L, G.z);
  const joined = t.cars.filter((c) => !c.off),
    live = t.cars.filter((c) => c.wreck == null);
  /* its speed: up past you as it arrives, then keeping its last car just ahead; away at the end */
  if (t.ph === 'in' || t.ph === 'fight') {
    let rel: number;
    if (t.pass) {
      rel = -passSpeed(t, joined.length, dt);
      if (t.ph === 'in' && t.z - (joined.length - 1) * PITCH - G.z < 150) t.ph = 'fight';
      if (t.z < G.z - 34) {
        /* overtaken */
        radio('Base to Guard Vector One, you are past the train.', 'Good shooting. Carry on down the track.');
        G.train = null;
        G.trainDone = 1;
        return;
      }
    } else {
      if (t.ph === 'fight') surge(t, joined.length, dt);
      const gap = G.z + 27 + HALF + (joined.length - 1) * PITCH + Math.sin(t.t * 0.5) * 4 - t.adv - t.z;
      rel = Math.max(-24, Math.min(t.ph === 'in' ? 75 : 20, gap * 2));
      if (t.ph === 'in' && gap < 12) t.ph = 'fight';
    }
    t.v += (G.v + rel - t.v) * Math.min(1, dt * 6);
    t.z += t.v * dt;
    if (engineBare() && !t.bare) {
      t.bare = 1;
      popText(W / 2, H * 0.2, 'Engine exposed!', ECOL.pu, 2.2);
      announce('The engine is exposed: hit its reactor.');
      tone(880, 1320, 0.2, 'triangle', 0.07);
    }
    if (G.z > G.L.train!.end && !t.pass) {
      t.ph = 'out';
      t.t = 0;
      t.q = [];
      radio('Base to Guard Vector One, the train is getting away!', 'It has outrun you. Carry on down the track.');
    }
  } else if (t.ph === 'out') t.z += (G.v + 12 + t.t * 40) * dt;
  else {
    /* blown up: it grinds to a halt, and you leave it behind */
    t.z += Math.min(t.v, G.v * Math.max(0.35, 1 - t.t * 0.35)) * dt;
    t.boomT -= dt;
    const next = t.cars.find((c) => c.wreck == null);
    if (next && t.boomT <= 0) {
      t.boomT = 0.28;
      wreck(next, true);
    }
  }
  let k = 0;
  for (const c of t.cars) {
    if (!c.off) c.z = t.z - k++ * PITCH;
    /* (each car rumbles as you go past it) */
    if (!c.by && c.z < G.z + 10 && t.ph === 'fight') {
      c.by = 1;
      crunch(0.12, 0.35, 320);
    } else if (c.by && c.z > G.z + 24) c.by = undefined;
    if (c.wreck != null) c.wreck += dt;
    for (const p of c.parts) {
      p.hit = Math.max(0, p.hit - dt);
      if (p.arm != null && !p.gone && p.hp <= p.arm) platesOff(c, p);
      p.mf = Math.max(0, (p.mf ?? 0) - dt);
      p.rec = Math.max(0, (p.rec ?? 0) - dt * 2.5);
    }
  }
  /* wrecked cars on the end come off: they brake, tip away from you and fall behind */
  for (let i = joined.length - 1; i > 0 && joined[i].wreck != null && joined[i].wreck! > 0.5; i--) {
    joined[i].off = 1;
    joined[i].sd = t.side;
    joined[i].v = t.v;
    t.adv = Math.max(0, t.adv - PITCH);
    tone(700, 200, 0.5, 'sawtooth', 0.04);
  }
  for (const c of t.cars)
    if (c.off) {
      c.v = Math.max(G.v * 0.3, c.v! - G.v * 0.5 * dt);
      c.z += c.v * dt;
      c.roll = Math.max(-0.5, Math.min(0.5, (c.roll ?? 0) - c.sd! * dt * 0.28));
      c.slide = (c.slide ?? 0) + c.sd! * dt * 3;
    }
  t.cars = t.cars.filter((c) => c.z > G.z - 30 || !(c.off || t.ph === 'dead'));
  if ((t.ph === 'out' && t.z - joined.length * PITCH > G.z + 235) || (t.ph === 'dead' && (t.t > 9 || !t.cars.length))) {
    G.train = null;
    G.trainDone = 1;
    return;
  }
  if (!on || t.ph !== 'fight') return;
  /* shots on their way */
  for (const q of t.q) {
    if (q.at > t.t) continue;
    q.done = 1;
    if (q.p.gone || q.c.wreck != null) continue;
    const w = muzzle(q.c, q.p, q.k);
    if (w[2] < G.z + 14) continue;
    q.p.mf = 0.12;
    if (q.p.kind === 'gat') shootAt(w, q.sp, 1.5, 1, { tr: true });
    else if (q.p.kind === 'msl') shootAt(w, q.sp, 2.5, 2, { rk: true, arc: 5 });
    else {
      shootAt(w, 0, 1.2, 0.3, { tr: true, rl: true });
      q.p.rec = 1;
    }
  }
  t.q = t.q.filter((q) => !q.done);
  /* the three nearest cars with fight left in them take turns */
  const hurry = Math.max(0.55, 1 - G.sector * 0.05);
  for (const c of live.filter((q) => q.z > G.z + 18 && q.z < G.z + 140).sort((a, b) => a.z - b.z).slice(0, 3)) {
    if (c.kind === 'flat') {
      launch(c, dt);
      continue;
    }
    c.fireT -= dt;
    if (c.fireT > 0) continue;
    c.fireT = (c.kind === 'can' ? 3 : c.kind === 'msl' ? 3.6 : 2.8) * hurry * (0.85 + Math.random() * 0.3);
    for (const [j, p] of c.parts.filter((q) => !q.gone && q.kind !== 'eng').entries()) {
      if (p.kind === 'gat') for (let i = 0; i < 6; i++) t.q.push({ at: t.t + j * 0.5 + i * 0.09, c, p, k: i, sp: (i - 2.5) * 1.8 * (j ? -1 : 1) });
      else if (p.kind === 'msl') for (let i = 0; i < 3; i++) t.q.push({ at: t.t + j * 0.6 + i * 0.16, c, p, k: i, sp: (Math.random() - 0.5) * 16 });
      else {
        /* the heavy cannon glows for a second before it fires */
        p.chg = t.t + 1;
        t.q.push({ at: t.t + 1, c, p, k: 0, sp: 0 });
        tone(90, 700, 1, 'sawtooth', 0.04);
      }
    }
  }
}
/** a flatbed sends up its next drone: straight up off the deck, then out over the track */
function launch(c: TrainCar, dt: number) {
  const ready = c.parts.filter((p) => p.kind === 'drone' && !p.gone);
  if (!ready.length || G.en.filter((e) => e.type === 'drone').length > 3) return;
  c.launchT -= dt;
  if (c.launchT > 0) return;
  c.launchT = 2.4;
  const p = ready[0],
    w = carPose(c).at(p.p),
    ox = w[0] - X(w[2]),
    oy = w[1] - Y(w[2]);
  p.gone = 1;
  p.sx = null;
  G.en.push({ type: 'drone', z: w[2], ox, oy, fx: ox, fy: oy, bx: -G.train!.side * Math.random() * 6, by: 3 + Math.random() * 5, hold: 40 + Math.random() * 18, hp: p.hp, t: 0, ph: Math.random() * 6, fire: 1.6, life: 0, hit: 0, rise: 1 });
  tone(220, 900, 0.5, 'sawtooth', 0.05);
  if (ready.length === 1) announce('The flatbed has launched its last drone.');
}
