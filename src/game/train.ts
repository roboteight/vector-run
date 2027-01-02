/* The armoured train: the battle part-way through some sectors. It runs on a railway beside your rail for a whole
   stretch of the level (level/rail.ts). It comes up from behind and settles with its last car just ahead of you. Every
   car has something to knock out: gatling turrets and missile launchers, a heavy cannon with a gatling behind it, or a flatbed with two or three
   drones parked on it and the hut that launches them (when they're gone, they're gone). Guns, huts and the reactor
   sit behind armour plates, which have to be shot off first. A wrecked car at the back
   comes off and falls behind, bringing the next one closer. With every car wrecked and the engine's own guns gone, its reactor is bare:
   destroy that and the whole train goes up. Now and then you pull ahead of it, moving up alongside car by car, then it
   draws away again. Part-way through, your rail crosses right over it: you climb over its roof and come down on its
   other side. In some sectors you catch up with one from behind instead and work your way
   along it, held beside each car until its weapons are gone, up to the engine. Run out of railway and it pulls away. Drawn by render/train.ts. */
import { telling } from './story';
import { mark } from './goals';
import { ECOL, H, KINDS, pickSpecial, TYPES, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { openSky, railSide, X, Y } from '../level/track';
import { boom, popText } from '../render/fx';
import { rotY } from '../render/solid';
import { S } from '../settings';
import { G } from '../state';
import type { CarKind, Train, TrainCar, TrainPart, V3 } from '../types';
import { radio, tooLate } from '../ui/radio';
import { blastAt } from './blast';
import { SPAWN } from './inbound';
import { makePu, maxShots, shootAt } from './combat';
import { PITCH, backTo, halfOf, roomOf, TRAIN_COL, carPose, partYaw, MUZ, passed, engineAlone, engineBare, makeCars, makeHaul, trainFull, armed, gunsLeft } from './trainShape';
import { T } from './trophies';
import { crowdRoom, spawnWave } from './update';

/** calls that say it's coming */
const TRAIN = /armoured train|^Desert train/i;
/** how long you run beside sector 8's before it outruns you, seconds */
const HAUL_T = 50;
const muzzle = (c: TrainCar, p: TrainPart, k: number): V3 => {
  const m = MUZ[p.kind as 'gat'],
    q = rotY(m[k % m.length], partYaw(c, p));
  return carPose(c).at([p.p[0] + q[0], p.p[1] + q[1], p.p[2] + q[2]]);
};

/** everything on it the reticle can lock on to */
export const trainTargets = (): TrainPart[] => {
  const t = G.train;
  if (!t || (t.ph !== 'fight' && t.ph !== 'in')) return [];
  const bare = engineBare();
  return t.cars.flatMap((c) => (c.wreck != null ? [] : c.parts.filter((p) => !p.gone && p.sx != null && (p.kind !== 'eng' || bare))));
};
export const trainLeft = () => G.train?.cars.reduce((s, c) => s + c.parts.reduce((q, p) => q + (p.kind === 'drone' || (G.train!.haul && p.kind === 'eng') || p.gone || c.wreck != null || passed(c) ? 0 : Math.max(0, p.hp)), 0), 0) ?? 0;

export function startTrain() {
  /* (sector 8's is the War Machine on its way to be built: you can shoot the guns off it, but nothing stops it. Chris) */
  const haul = telling(8),
    pass = !haul && !!G.L.train!.pass,
    /* (one you overtake is far ahead; otherwise it comes up from behind) */
    from = (span: number) => (pass ? G.z + 235 + span : G.z - 30),
    cars = haul ? makeHaul(from) : makeCars(G.sector, pass, from),
    z0 = cars[0].z;
  G.train = { ph: 'in', t: 0, z: z0, v: G.v, adv: 0, sg: 0, surges: 0, ...(pass ? { pass: 1 as const } : {}), ...(haul ? { haul: { t: 3.5, n: 0 } } : {}), side: G.L.train!.side, cars, q: [], boomT: 0, total: 0 };
  G.train.total = trainLeft();
  const left = G.L.train!.side < 0 ? 'left' : 'right';
  if (haul) {
    radio('base', 'Guard Vector One, armoured train coming up beside you, and it’s hauling something huge!', 'Find out what it is!', 'now');
    announce(`Armoured train on your ${left}. Shoot the guns off it.`);
  } else if (pass) radio('base', `Base to Guard Vector One, you are gaining on an armoured train, ${left} side!`, 'Shoot the weapons off every car to reach the engine.');
  else if (G.L.worms) radio('copilot', `Desert train, on our ${left}! It’s supplying whatever’s out here.`, 'Wreck its cars from the back. Then the engine: guns first, then its reactor.');
  else radio('base', `Base to Guard Vector One, armoured train on your ${left}!`, 'Wreck its cars from the back. Then the engine: guns first, then its reactor.');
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
  /* (sector 8's: its armour holds, so a car that has lost its guns rolls on. Every few guns gives you something back) */
  if (t.haul) {
    mark('trGun');
    const n = gunsLeft();
    if (n % 4 === 0) G.en.push(makePu(Math.max(G.z + 30, Math.min(G.z + 110, c.z)), t.side * 4, 1, n % 8 ? pickSpecial(Math.random(), G.sector) : KINDS[Math.floor(Math.random() * 4)]));
    if (n) return;
    G.score += 3000;
    popText(W / 2, H * 0.24, 'Every gun shot off +3000', ECOL.pu, 2.6);
    announce('Every gun is off the train. 3000 bonus points.');
    t.t = Math.max(t.t, HAUL_T - 3);
    return;
  }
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
const NAME: Record<CarKind, string> = { loco: 'Engine', gat: 'Gun car', msl: 'Missile car', can: 'Cannon car', flat: 'Drone car', haul: 'Flatbed' };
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
  G.en.push(makePu(Math.max(G.z + 30, Math.min(G.z + 110, c.z)), G.train!.side * 4, 1, Math.random() < 0.35 ? pickSpecial(Math.random(), G.sector) : KINDS[Math.floor(Math.random() * 4)]));
  /* (the first one to go shows you what's inside) */
  if (!quiet && G.train!.cars.filter((q) => q.wreck != null).length === 1) {
    if (telling(2)) radio('copilot', 'There’s no troops on that train.', 'Look at it! It’s all scanners!', 'story');
  }
  const left = G.train!.cars.filter((q) => q.kind !== 'loco' && q.wreck == null && !passed(q)).length;
  if (left) announce(`${NAME[c.kind]} wrecked. ${left} left.`);
}
/** one you catch up with: you close in fast, then work along it from the back. You're held beside the last car that still
    has weapons, so you never get near the engine until every one of them is gone; then you stay level with the engine.
    Returns how much faster than it you are */
function passSpeed(t: Train) {
  const back = Math.min(t.z, ...t.cars.filter((c) => c.kind !== 'loco' && c.wreck == null).map((c) => c.z)),
    lead = back - G.z,
    keep = back === t.z ? 44 : 34;
  return lead > keep + 20 ? Math.min(30, 12 + (lead - keep - 14) * 0.5) : Math.max(-10, Math.min(14, (lead - keep) * 0.8));
}
/** in the main battle: a while at its tail, then you gain on it and move up alongside (further the second time), hold
    there, and it draws ahead again */
function surge(t: Train, n: number, span: number, dt: number) {
  /* (never nearer than three cars to the engine: that waits until all the others are wrecked) */
  const most = Math.max(0, span - (t.haul ? 18 : 3 * PITCH + 12)),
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
/** sector 8's escort: a few fighters from ahead now and then while you shoot at the train's guns */
function stepEscorts(t: Train, dt: number) {
  const h = t.haul!,
    z = G.z + SPAWN;
  h.t -= dt;
  if (h.t > 0 || G.cave || !openSky(G.z) || !openSky(z) || !openSky(z + 40)) return;
  const room = crowdRoom() + 1;
  /* (none while the last ones are still about: the train's the fight) */
  if (room < 2 || G.en.filter((e) => e.type !== 'pu').length > 2) return;
  h.t = 8;
  h.n++;
  const n = Math.min(room, 3),
    /* (on the side away from the train, so they come across its front at you) */
    x = -t.side * [5, 13, -3][h.n % 3],
    y = [3, 7, 10][h.n % 3];
  spawnWave({ z, type: h.n % 3 ? 'raider' : 'drone', offs: Array.from({ length: n }, (_, i): [number, number] => [x + (i - (n - 1) / 2) * 6, y + (i % 2) * 2]), hd: true, boss: 1 });
  if (h.n === 2) radio('copilot', 'Those are machine parts on that train. Big ones.', 'What are they building?', 'story');
  if (h.n === 3) radio('guard', 'Break, break! Its escort’s all over us!', 'All callsigns, stay on those fighters!', 'story');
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
  tooLate(TRAIN);
  mark('train');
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
    span = backTo(joined, joined.length - 1),
    live = t.cars.filter((c) => c.wreck == null);
  /* its speed: up past you as it arrives, then keeping its last car just ahead; away at the end */
  if (t.ph === 'in' || t.ph === 'fight') {
    let rel: number;
    if (t.pass) {
      rel = -passSpeed(t);
      if (t.ph === 'in' && t.z - span - G.z < 150) t.ph = 'fight';
    } else {
      if (t.ph === 'fight') surge(t, joined.length, span, dt);
      const gap = G.z + 27 + (joined.length ? halfOf(joined[joined.length - 1]) : 0) + span + Math.sin(t.t * 0.5) * 4 - t.adv - t.z;
      rel = Math.max(-24, Math.min(t.ph === 'in' ? 75 : 20, gap * 2));
      if (t.ph === 'in' && gap < 12) t.ph = 'fight';
    }
    t.v += (G.v + rel - t.v) * Math.min(1, dt * 6);
    t.z += t.v * dt;
    if (t.ph === 'fight' && !t.alone && engineAlone() && !engineBare()) {
      t.alone = 1;
      popText(W / 2, H * 0.2, 'Take out the engine\'s guns!', TRAIN_COL, 2.2);
      announce('Only the engine is left. Shoot off its guns to expose the reactor.');
    }
    if (engineBare() && !t.bare) {
      t.bare = 1;
      popText(W / 2, H * 0.2, 'Engine exposed!', ECOL.pu, 2.2);
      announce('The engine is exposed: hit its reactor.');
      tone(880, 1320, 0.2, 'triangle', 0.07);
    }
    if (t.haul && t.ph === 'fight' && on) stepEscorts(t, dt);
    if (G.z > G.L.train!.end - (t.pass ? G.v * 3 : 0) || (t.haul && t.t > HAUL_T)) {
      t.ph = 'out';
      tooLate(TRAIN);
      t.t = 0;
      t.q = [];
      if (t.haul) {
        radio('copilot', 'Negative, Base, it’s pulling away!', 'Whatever they’re building, they’ve got the parts for it.', 'now');
        announce('The train has got away.');
      } else if (G.L.worms) radio('copilot', 'The train’s getting away!', 'Let it go. The worm’s still out here somewhere.');
      else radio('base', 'Base to Guard Vector One, the train is getting away!', 'It has outrun you. Carry on down the track.');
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
  joined.forEach((c, i) => (c.z = t.z - backTo(joined, i)));
  for (const c of t.cars) {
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
    t.adv = Math.max(0, t.adv - roomOf(joined[i]));
    tone(700, 200, 0.5, 'sawtooth', 0.04);
  }
  for (const c of t.cars)
    if (c.off) {
      c.v = Math.max(G.v * 0.3, c.v! - G.v * 0.5 * dt);
      c.z += c.v * dt;
      c.roll = Math.max(-0.5, Math.min(0.5, (c.roll ?? 0) - c.sd! * dt * 0.28));
      c.slide = (c.slide ?? 0) + c.sd! * dt * 3;
    }
  t.cars = t.cars.filter((c) => c.z > G.z - 20 - halfOf(c) || !(c.off || t.ph === 'dead'));
  if ((t.ph === 'out' && t.z - span - PITCH > G.z + 235) || (t.ph === 'dead' && (t.t > 9 || !t.cars.length))) {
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
    if (G.bul.length >= maxShots() + 3) continue;
    q.p.mf = 0.12;
    if (q.p.kind === 'gat') shootAt(w, q.sp, 1.5, 1, { tr: true });
    else if (q.p.kind === 'msl') shootAt(w, q.sp, 2.5, 2, { rk: true, arc: 5 });
    else {
      shootAt(w, 0, 1.2, 0.3, { tr: true, rl: true });
      q.p.rec = 1;
    }
  }
  t.q = t.q.filter((q) => !q.done);
  /* the nearest cars with fight left in them take turns: one at first, two from sector 5 */
  const full = trainFull(G.sector),
    hurry = Math.max(0.42, (t.pass ? 0.9 : 0.82) - G.sector * 0.05) * (1.9 - 0.5 * full),
    burst = Math.round(3 + full);
  for (const c of live.filter((q) => (q.kind === 'flat' || armed(q)) && q.z > G.z + 18 && q.z < G.z + 140).sort((a, b) => a.z - b.z).slice(0, Math.min(2, 1 + Math.floor((G.sector - 1) / 4)))) {
    if (c.kind === 'flat') {
      launch(c, dt);
      continue;
    }
    c.fireT -= dt;
    if (c.fireT > 0) continue;
    c.fireT = (c.kind === 'can' ? 3 : c.kind === 'msl' ? 3.6 : c.kind === 'loco' ? 1.9 : 2.8) * hurry * (0.85 + Math.random() * 0.3);
    for (const [j, p] of c.parts.filter((q) => !q.gone && q.kind !== 'eng').entries()) {
      if (p.kind === 'gat') for (let i = 0; i < burst; i++) t.q.push({ at: t.t + j * 0.5 + i * 0.09, c, p, k: i, sp: (i - (burst - 1) / 2) * 1.8 * (j ? -1 : 1) });
      else if (p.kind === 'msl') for (let i = 0; i < (full < 0.5 ? 2 : 3); i++) t.q.push({ at: t.t + j * 0.6 + i * 0.16, c, p, k: i, sp: (Math.random() - 0.5) * 16 });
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
