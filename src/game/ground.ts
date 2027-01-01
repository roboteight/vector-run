/* Ground units: jeeps with a machine gun in the bed, troop carriers, light tanks and heavy tanks. They drive on the
   open range, through grid halls and along mountain passes, never in water or a tunnel. You're in a
   plane, so nothing on wheels or tracks is ever as fast as you: they're on the road ahead, you catch them up, and you pass over them. Each keeps
   to its own lane, steering round towers, its turret turned on you, and pulls off to the side if its road runs out. Drawn by render/ground.ts. */
import { flierHp, groundHp } from './tough';
import { biomeAt, X, Y } from '../level/track';
import { airVel } from './airfight';
import { covered, roadX, trailX } from '../level/city';
import { G } from '../state';
import { rotY } from '../render/solid';
import type { Biome, Enemy, GroundType, V3, Wave } from '../types';
import { ECOL, H, W } from '../config';
import { announce } from '../dom';
import { popText } from '../render/fx';
import { crunch, tone } from '../audio/sfx';
import { radio } from '../ui/radio';
import { shootAt } from './combat';
import { convoyAt, convoyOut } from './convoy';
import { floor, GROUND, pose, turretYaw } from './groundShape';

/** how fast they drive, as a share of your own speed; and how far ahead you first see them */
const PACE = 0.6,
  JEEP = 0.7,
  /** a Buzz Hound stops, spins round and crouches this long, this many seconds before you reach it; then it jumps at you */
  SPIN = 0.75,
  POUNCE = 1.9,
  /** and how many seconds its jump takes */
  JUMP = 1.15,
  SEEN = 215,
  /** (a Buzz Hound starts nearer and runs a little slower, so its jump isn't long in coming) */
  DOG = 0.55,
  DOG_SEEN = 150;
/** these jump at you: Buzz Hounds, and the hive's stalkers and lampreys */
const HOPS = (t: string) => t === 'hound' || t === 'stalker' || t === 'lamprey';
const DRIVE = ['field', 'grot', 'hall', 'canyon', 'city', 'bay', 'works'];
/** how far from the middle they keep, between walls */
const ROOM: Partial<Record<Biome, number>> = { hall: 7.5, canyon: 5.6, city: 9, bay: 18, works: 9 };

function muzzle(e: Enemy, k: number): V3 {
  const s = GROUND[e.type as GroundType],
    m = rotY(s.muz[k % s.muz.length], turretYaw(e));
  return pose(e).at([s.piv[0] + m[0], s.piv[1] + m[1], s.piv[2] + m[2]]);
}

/** a group arrives: each offset is its lane and how far behind the first it is */
export function spawnGround(w: Wave) {
  const type = w.type as GroundType,
    s = GROUND[type],
    room = ROOM[biomeAt(w.z)];
  /* (as far off as there's road for them, so there's time to deal with them on the way up to them) */
  let from = w.z;
  while (from < G.z + (HOPS(type) ? DOG_SEEN : SEEN) && biomeAt(from + 10) === biomeAt(w.z)) from += 10;
  w.offs.forEach(([x, dz], i) => {
    const lane = room ? Math.sign(x || 1) * Math.min(room, Math.abs(x)) : x;
    let z = from - (from > w.z + dz ? dz : -dz);
    /* (never inside a building: this side of it) */
    for (const t of G.L.towers) if (z > t.z - s.w - 2 && z < t.z + t.d + s.w && Math.abs(lane - t.x) < t.hw + s.w + 1) z = t.z - s.w - 3;
    G.en.push({
      type,
      z,
      ox: lane,
      oy: floor(z) + s.h,
      bx: lane,
      by: 0,
      hp: groundHp(type),
      t: Math.random() * 6,
      ph: Math.random() * 6.283,
      fire: 0.8 + i * 0.7,
      hold: s.hold + i * 8,
      life: 0,
      hit: 0,
      gv: { yw: 0 },
    });
  });
  if (type === 'jeep') {
    radio('copilot', 'Gun jeeps on the road ahead!', 'They will swing their guns round on you as you catch them up. Take them out.');
    tone(300, 420, 0.3, 'sawtooth', 0.05);
  } else if (type === 'hound') {
    radio('copilot', 'Buzz Hounds on the road ahead!', 'They’ll turn and jump at us. Shoot them down, or roll clear.');
    tone(520, 180, 0.35, 'sawtooth', 0.06);
  } else if (type === 'stalker') {
    if (!G.hvSaid?.stalker) radio('copilot', 'Something on four legs, dead ahead!', 'It’s turning round. It’s going to jump! Shoot it, or roll clear.');
    (G.hvSaid ??= {}).stalker = 1;
    tone(420, 140, 0.4, 'sawtooth', 0.06);
  } else if (type === 'crestguard') {
    if (!G.hvSaid?.crestguard) radio('copilot', 'Big one! Look at the shield on that!', 'It’s armoured like a tank. Keep firing.');
    (G.hvSaid ??= {}).crestguard = 1;
    tone(90, 50, 0.8, 'sawtooth', 0.09);
  } else if (type === 'spitter') {
    if (!G.hvSaid?.spitter) radio('copilot', 'That thing’s swelling up. It’s going to spit!', 'It lobs them high. Shoot them down, or move.');
    (G.hvSaid ??= {}).spitter = 1;
  } else if (type === 'brood') {
    if (!G.hvSaid?.brood) radio('copilot', 'Pods, off to the side. Something’s moving in there.', 'Shoot them before they open!');
    (G.hvSaid ??= {}).brood = 1;
  } else if (type === 'lamprey') {
    /* (called out by the pod that lets it go) */
  } else if (type === 'heavy') {
    radio('copilot', 'Heavy tank on the road ahead!', 'Twin cannons and rockets. Keep dodging and keep firing.');
    tone(90, 60, 0.8, 'sawtooth', 0.1);
  } else announce(type === 'apc' ? 'Troop carrier ahead. It drops mines from its ramp.' : 'Light tank ahead.');
}

/** something standing across a vehicle's way that you fly over or break through (a low building, a forcefield) and it can't: how far ahead of
    its nose, or null. It stops there, still firing (the ones out in the open steer round if they've time) */
function wall(e: Enemy): number | null {
  const s = GROUND[e.type as GroundType];
  let to: number | null = null;
  const at = (z: number, end: number) => {
    const a = z - e.z - s.w - 1.5;
    if (end > e.z && a < 6) to = Math.min(to ?? Infinity, a);
  };
  /* (down as well as up: nothing on wheels gets over a heap of rubble) */
  for (const t of G.L.towers) if (Math.abs(e.ox - t.x) < t.hw + s.w + 0.5) at(t.z, t.z + t.d);
  for (const q of G.L.gates) if (!q.gone && Math.abs(e.ox) < q.hw + s.w) at(q.z, q.z + 1);
  return to;
}

export function stepGround(e: Enemy, dt: number, on: boolean) {
  const z0 = e.z,
    g = e.gv!,
    held = wall(e);
  stepDrive(e, dt, on);
  /* (up against it: it can go no further) */
  if (held != null && !e.gone && g.con == null && e.z > z0 + Math.max(0, held)) {
    e.z = z0 + Math.max(0, held);
    if (!g.up) e.oy = floor(e.z) + GROUND[e.type as GroundType].h;
  }
}
function stepDrive(e: Enemy, dt: number, on: boolean) {
  const s = GROUND[e.type as GroundType],
    g = e.gv!,
    b = biomeAt(e.z),
    d = e.z - G.z,
    pace = e.type === 'jeep' || e.type === 'skiff' || e.type === 'frostfang' ? JEEP : HOPS(e.type) ? DOG : e.type === 'brood' ? 0 : PACE,
    hall = !!ROOM[b];
  /* off the ground it can drive on (it was already out of the way) */
  if (!DRIVE.includes(b) && !(b === 'road' && g.con != null)) {
    g.lost = 1;
    return void (e.gone = 1);
  }
  /* the road runs out ahead, or a forcefield bars it: time to pull off */
  if (
    g.con == null &&
    !g.leave &&
    g.pn == null &&
    d > 0 &&
    ((b === 'city' && (covered(G.L, e.z + 25) || G.L.hops?.some((h) => e.z > h.z - 25 && e.z < h.z + h.len) || G.L.city?.roads.some((r) => !r.done && r.z > e.z && r.z < e.z + 30))) || biomeAt(e.z + 30) !== b || G.L.gates.some((q) => !q.gone && q.z > e.z - 2 && q.z < e.z + 22) || !!G.boss)
  ) {
    /* (a Buzz Hound doesn't: it stops where it is, turns, and waits for you) */
    if (e.type === 'brood') g.leave = undefined;
    else if (HOPS(e.type) && d > 20) g.pn = 0;
    else g.leave = 1;
  }
  const was = e.ox;
  if (g.con != null) {
    /* in a convoy: in its row and lane, all of them at the convoy's speed */
    e.z = G.z + convoyAt(g.con);
    /* (on a winding dirt road over open country, and down the expressway where there is one) */
    const out = convoyOut(g.con),
      lane = e.bx + (b === 'field' ? trailX(G.L, e.z) : b === 'road' ? roadX(G.L, e.z) : 0);
    if (out || !g.on) e.ox = lane + out;
    else e.ox += (lane + Math.sin(e.t * 0.5 + e.ph) * 0.3 - e.ox) * Math.min(1, dt * 6);
    if (!out) g.on = 1;
    if (e.z < G.z - 4) {
      g.lost = 1;
      return void (e.gone = 1);
    }
  } else if (g.pn != null) return pounce(e, dt, on);
  else if (HOPS(e.type) && !g.leave && d > 20 && d < G.v * POUNCE) {
    g.pn = 0;
    tone(240, 700, 0.3, 'square', 0.05);
  } else if (g.leave) {
    /* slows and turns away (in a hall it just brakes, and you pass it) */
    g.lt = (g.lt ?? 0) + dt;
    e.z += G.v * Math.max(hall ? 0 : 0.1, pace - g.lt * 1.2) * dt;
    if (!hall) {
      g.vx = Math.min(30, (g.vx ?? 0) + 26 * dt);
      e.ox += (Math.sign(e.ox) || 1) * g.vx * dt;
    }
    if (Math.abs(e.ox) > 46 || d < -6) return void (e.gone = 1);
  } else {
    e.z += G.v * pace * dt;
    if (d < 180) e.life += dt;
    /* (you've gone over it) */
    if (d < -6) {
      g.lost = 1;
      return void (e.gone = 1);
    }
    /* its lane, with a little weave (jeeps swerve much more); round any tower in the way */
    let lane = e.type === 'brood' ? e.bx : e.bx + Math.sin(e.t * (e.type === 'jeep' ? 1.1 : 0.5) + e.ph) * (e.type === 'jeep' ? (hall ? 1.2 : 5) : hall ? 0.4 : 1.2);
    for (const t of G.L.towers) {
      const ah = t.z - e.z;
      /* (it swings out well before it, and comes back once it's clear past the end) */
      if (ah < 90 && ah > -t.d - s.w - 6) {
        const sd = Math.sign(e.ox - t.x) || 1;
        lane = t.x + sd * Math.max(t.hw + s.w + 3, Math.abs(lane - t.x));
      }
    }
    e.ox += Math.max(-20 * dt, Math.min(20 * dt, (lane - e.ox) * Math.min(1, dt * 3)));
  }
  e.oy = floor(e.z) + s.h;
  if (e.type === 'brood') return pods(e, dt, on);
  const want = Math.atan((e.ox - was) / Math.max(0.001, G.v * pace * dt));
  g.yw += (want - g.yw) * Math.min(1, dt * 5);
  if (!guns(e, dt, on && !g.leave && d >= 16 && d <= 180)) return;
  /* the troop carrier drops its ramp once and lets out three yellow mines */
  if (e.type === 'apc') {
    if (e.life > 2.5) g.ramp = Math.min(1, (g.ramp ?? 0) + dt * 1.6);
    if (g.ramp === 1 && !g.out) {
      g.out = 1;
      for (let i = 0; i < 3; i++)
        G.en.push({ type: 'wisp', z: e.z - 6, ox: e.ox, oy: e.oy, bx: e.ox * 0.5 + (i - 1) * 6, by: i % 2 ? 2.5 : 0, hp: flierHp('wisp'), t: 0, ph: i * 2, fire: 2 + i, hold: 34, life: 0, hit: 0, pop: { x: e.ox, y: e.oy } });
      tone(200, 90, 0.4, 'sawtooth', 0.06);
      announce('The troop carrier has let out three mines.');
    }
  }
}
/** brood pods: they never move. As you come near they open, and lampreys climb out one after another, for as long as the pods are there */
const OPENS = 150,
  YOUNG = 1,
  EVERY = 0.75;
function pods(e: Enemy, dt: number, on: boolean) {
  const g = e.gv!,
    d = e.z - G.z;
  if (!on || d > OPENS || d < 60) return;
  g.ramp = Math.min(1, (g.ramp ?? 0) + dt * 1.8);
  if (g.ramp < 1 || (g.out ?? 0) >= YOUNG) return;
  g.qt = (g.qt ?? 0) - dt;
  if (g.qt > 0) return;
  g.qt = EVERY;
  g.out = (g.out ?? 0) + 1;
  const x = e.ox - Math.sign(e.ox) * 3;
  G.en.push({ type: 'lamprey', z: e.z - 3, ox: x, oy: floor(e.z) + GROUND.lamprey.h, bx: x * 0.6, by: 0, hp: groundHp('lamprey'), t: Math.random() * 6, ph: Math.random() * 6.283, fire: 99, hold: 0, life: 0, hit: 0, gv: { yw: Math.PI } });
  tone(500, 180, 0.25, 'sawtooth', 0.05);
  if (g.out === 1) announce('The pods have opened. Something is climbing out.');
}
/** a Buzz Hound's pounce: it stops, spins round to face you and crouches; then it jumps at where you were as it left the ground, so roll or slide clear */
function pounce(e: Enemy, dt: number, on: boolean) {
  const g = e.gv!,
    t = (g.pn = g.pn! + dt),
    d = e.z - G.z;
  e.life += dt;
  if (!g.to && (t < SPIN || d > G.v * JUMP)) {
    /* (it skids to a halt as it turns) */
    e.z += G.v * DOG * Math.max(0, 1 - t / 0.45) * dt;
    const k = Math.min(1, t / 0.55);
    g.yw = (Math.sign(e.ox) || 1) * Math.PI * k * k * (3 - 2 * k);
    e.oy = floor(e.z) + GROUND[e.type as GroundType].h;
    return void guns(e, dt, on && e.type === 'hound' && t > SPIN && d <= 180);
  }
  if (!g.to) {
    g.to = [G.off || 0, G.lift || 0, Math.max(d, 1)];
    g.vx = e.ox;
    popText(e.sx ?? W / 2, (e.sy ?? H / 2) - 30, 'Roll!', ECOL[e.type], 1);
    tone(500, 1100, 0.25, 'sawtooth', 0.07);
    announce(`${e.type === 'hound' ? 'A Buzz Hound' : e.type === 'stalker' ? 'A stalker' : 'A lamprey'} is jumping at you. Roll!`);
  }
  const k = Math.max(0, Math.min(1, 1 - d / g.to[2])),
    y0 = floor(e.z) + GROUND[e.type as GroundType].h,
    y = y0 + (g.to[1] - y0) * k + Math.sin(k * Math.PI) * 3;
  e.ox = g.vx! + (g.to[0] - g.vx!) * k;
  g.up = Math.max(0.01, y - y0);
  g.pt = 0.35 * (1 - k * 1.6);
  e.oy = y;
}
/** its guns, if it has any and you're in range: a burst or a pair of shells, then a pause. False if it's holding fire */
export function guns(e: Enemy, dt: number, on: boolean) {
  const g = e.gv!;
  g.rec = Math.max(0, (g.rec ?? 0) - dt * 3);
  if (!on || e.type === 'truck' || e.type === 'brood' || e.type === 'lamprey') return false;
  /* shots already on their way out: a burst, or the second barrel */
  if (g.q) {
    g.qt = (g.qt ?? 0) - dt;
    if (g.qt <= 0) {
      g.q--;
      shot(e, g.n = (g.n ?? 0) + 1);
    }
  }
  e.fire -= dt;
  if (e.fire <= 0) {
    const hurry = Math.max(0.5, 1 - G.sector * 0.05) * (0.8 + Math.random() * 0.4);
    g.turn = (g.turn ?? 0) + 1;
    g.q = e.type === 'spitter' ? 2 : e.type === 'jeep' || e.type === 'hound' || e.type === 'skiff' || e.type === 'frostfang' ? 4 + (e.type === 'jeep' ? 1 : 0) : e.type === 'apc' ? 6 : e.type === 'tank' || e.type === 'trike' || e.type === 'icecrawler' ? 1 : g.turn % 2 ? 2 : 6;
    g.qt = 0;
    e.fire = { jeep: 2.6, apc: 3.4, tank: 2.8, heavy: 2.9, truck: 9, hound: 2.6, skiff: 2.5, trike: 2.9, barge: 2.9, frostfang: 2.4, icecrawler: 2.8, stalker: 2.6, crestguard: 2.9, spitter: 2.7, lamprey: 99, brood: 99 }[e.type as GroundType] * hurry + 0.4 + (e.gw != null ? 2.5 : 0);
  }
  return true;
}
function shot(e: Enemy, n: number) {
  const g = e.gv!,
    /* (under a dogfight: up at where you'll be in the arena) */
    f = e.gw != null ? G.af : null,
    T = (t: number) => (f ? Math.max(1.1, Math.hypot(X(e.z) + e.ox - f.p[0], Y(e.z) + e.oy - f.p[1], e.z - f.p[2]) / 95) : t),
    to = (t: number): V3 | undefined => f ? (airVel(f).map((v, i) => f.p[i] + v * T(t) + (Math.random() - 0.5) * 12) as V3) : undefined;
  g.qt = e.type === 'spitter' ? 0.35 : e.type === 'heavy' || e.type === 'barge' || e.type === 'crestguard' ? (g.turn! % 2 ? 0.3 : 0.14) : 0.11;
  if (e.type === 'tank' || e.type === 'trike' || e.type === 'icecrawler') {
    shootAt(muzzle(e, 0), 0, T(1.5), 0.5, undefined, to(1.5));
    crunch(0.1, 0.2, 900);
    g.rec = 1;
  } else if (e.type === 'spitter') {
    /* two gobs of it, thrown high: one at you, one wide of you */
    shootAt(muzzle(e, 0), n % 2 ? 0 : (Math.random() < 0.5 ? -9 : 9), T(2.5), 1.2, { rk: true, arc: 7 }, to(2.5));
    tone(160, 60, 0.3, 'sine', 0.09);
  } else if (e.type === 'heavy' || e.type === 'barge' || e.type === 'crestguard') {
    /* both cannons in turn; then rockets from the racks on its shoulders */
    if (g.turn! % 2) {
      shootAt(muzzle(e, n % 2), n % 2 ? 2 : -2, T(1.5), 0.5, undefined, to(1.5));
      crunch(0.14, 0.3, 700);
      g.rec = 1;
    } else shootAt(muzzle(e, 2 + (n % 2)), (Math.random() - 0.5) * 16, T(2.6), 2, { rk: true, arc: 4 }, to(2.6));
  } else shootAt(muzzle(e, n), (Math.random() - 0.5) * 7, T(1.5), 1.2, { tr: true }, to(1.5));
  g.mf = 0.1;
}
