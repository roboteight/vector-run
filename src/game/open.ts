/* A boss fought in the open. On the rail a boss had to back away as fast as you fly just to stay in view; here it holds
   its ground (the Leviathan: its lagoon) and you come to it. As it appears the game holds still and you choose:
     Fly free: you fly round it yourself, and circle it whenever you let go of the controls.
     Stay on the rail: you're carried round it the whole time, and only aim.
   Everything about the boss is still kept in track terms (b.z along the track, b.ox and b.oy off its line), so its model,
   its weapons and your aim work out here as they do on the rail: this only decides where it is and which way it faces.
   Fighters fly in to help it. */
import { whiteMove } from './whiteout';
import { queenMove } from './hiveQueen';
import { pickPlane } from './fliers';
import { planeSpd } from './fliers';
import { isArk, MATRON_H, matronFly, NIGHT_H, nightFly } from './ark';
import { bastionFeet, bastionWalk } from './bastion';
import { BASTION_H } from './bastionShape';
import { FAR, H, TYPES, W } from '../config';
import { howl, tone } from '../audio/sfx';
import { announce } from '../dom';
import { X, Y } from '../level/track';
import { boom, popText } from '../render/fx';
import { G, mode } from '../state';
import type { AirFight, Boss, Bullet, Enemy, V3 } from '../types';
import { vr } from '../vr/flag';
import { side } from './beam';
import { bLocal, bWorld, look } from './bossShape';
import { foeHp } from './carrier';
import { coreOpen } from './boss';
import { kill, live, makePu } from './combat';
import { WATER } from './eel';
import { solids } from './bossBody';
import { gunshipFly } from './gunship';
import { gyreFeet, gyreMove } from './gyre';
import { BALL } from './gyreShape';
import { ironDrive } from './ironclad';
import { krakenMove } from './kraken';
import { HOVER } from './krakenShape';
import { hydraFly } from './hydra';
import { reaperFly } from './reaper';
import { spiderFeet, spiderWalk } from './spider';
import { STAND } from './spiderShape';
import { crowFly } from './crow';
import { vesperFly } from './vesper';
import { warRoam } from './warOpen';
import { wormMove } from './worm';
import { MID } from './wormShape';

/** the bosses fought in the open so far */
export const OPEN: Boss['kind'][] = ['bastion', 'maw', 'widow', 'reaper', 'hydra', 'kraken', 'vesper', 'gyre', 'ironclad', 'stormcrow', 'juggernaut', 'leviathan', 'warmachine', 'nightfall', 'matriarch', 'devourer', 'icebreaker', 'whiteout', 'hivequeen'];
/** the fight in the open, if one is on (past the choice) */
export const inOpen = (): AirFight | null => (G.af?.bs && G.af.ph !== 'offer' ? G.af : null);

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** how far from the middle of the lagoon it wanders, and how fast it cruises, crawls when crippled and runs under water */
const ROAM = 170,
  CRUISE = 10,
  LIMP = 6,
  RUN = 50;
/** the most fighters it has up at once */
const MOST = 6;

/** set the boss down in the middle of the arena, side on to you */
export function placeBoss(f: AirFight) {
  const b = G.boss!;
  b.at = [f.c[0], f.c[2]];
  if (!b.here) b.yaw = wrap(f.yaw + Math.PI / 2);
  b.goal = undefined;
  if (b.kind === 'warmachine') {
    /* (it starts on the far side, facing you, and comes on) */
    b.at = [f.c[0] + Math.sin(f.yaw) * 130, f.c[2] + Math.cos(f.yaw) * 130];
    b.yaw = wrap(f.yaw);
  }
  settle(b, f, b.kind === 'devourer' ? MID : b.kind === 'nightfall' ? NIGHT_H : b.kind === 'matriarch' ? MATRON_H : b.kind === 'gyre' ? BALL * (b.S || 1) : b.kind === 'widow' ? STAND * (b.S || 1) : b.kind === 'bastion' ? BASTION_H * (b.S || 1) : b.kind === 'maw' ? 27 : b.kind === 'stormcrow' ? 46 : b.kind === 'vesper' ? 32 : b.kind === 'reaper' ? 17.5 * (b.S || 1) : b.kind === 'hydra' ? 33 : b.kind === 'kraken' ? HOVER + WATER : b.kind === 'ironclad' ? rides(b) : b.here && b.hgt ? b.hgt : 7);
}
/** how high a vehicle's middle is over the ground */
const rides = (b: Boss) => ((b.def.base ?? 0) - 0.3) * (b.S || 1);
/** how high you ride as you circle it, how far out, and the height you look at */
export function ringFor(b: Boss | null): { y: number; r: number; look: number } {
  if (b?.kind === 'nightfall') return { y: 138, r: 400, look: 146 };
  if (b?.kind === 'matriarch') return { y: 92, r: 162, look: 96 };
  if (b?.kind === 'widow') return b.crip ? { y: 44, r: 135, look: 18 } : { y: 58, r: 175, look: 62 };
  if (b?.kind === 'bastion') return { y: 40, r: 104, look: 33 };
  if (b?.kind === 'gyre') return b.crip ? { y: 40, r: 108, look: 20 } : { y: 48, r: 128, look: 34 };
  if (b?.kind === 'devourer') return { y: 52, r: 175, look: 48 };
  if (b?.kind === 'maw') return { y: 38, r: 105, look: 28 };
  if (b?.kind === 'stormcrow') return { y: 50, r: 140, look: 46 };
  /* (among the towers it climbs over the rooftops and drops back to the streets, and you go with it) */
  if (b?.kind === 'vesper') return b.hgt != null && G.af?.towers ? { y: Math.max(38, Math.min(168, b.hgt + 15)), r: 118, look: b.hgt + 2 } : { y: 48, r: 118, look: 34 };
  if (b?.kind === 'kraken') return { y: b.crip ? 36 : 40, r: 108, look: b.crip ? 28 : 26 };
  if (b?.kind === 'hydra') return { y: 46, r: 150, look: 32 };
  if (b?.kind === 'reaper') return { y: 36, r: 100, look: 16 };
  if (b?.kind === 'ironclad') return { y: 34, r: 98, look: 14 };
  if (b?.kind === 'warmachine') return { y: 60, r: 170, look: 40 };
  if (b?.kind === 'hivequeen') return { y: 54, r: 162, look: 42 };
  if (b?.kind === 'whiteout') return { y: 48, r: 128, look: 42 };
  if (b?.kind === 'icebreaker') return { y: 50, r: 128, look: 22 };
  if (b?.kind === 'juggernaut') return { y: 38, r: 112, look: 15 };
  /* (the Leviathan: clear of its bow as it turns, further out round the bigger ones) */
  if (b?.kind === 'leviathan') return { y: 54, r: Math.min(250, 118 * (b.S || 1)), look: b.crip ? 14 : 28 };
  return { y: 34, r: 125, look: 12 };
}
/** put it at its place in the arena, h above the water in the terms the rail uses */
function settle(b: Boss, f: AirFight, h: number) {
  /* (disarmed, a flying boss stays a little below you, so its own body never hides its open core) */
  if (b.phase === 'fight' && b.hgt != null && (b.kind === 'maw' || b.kind === 'vesper' || b.kind === 'stormcrow') && b.segs.every((g) => g.gone)) {
    const low = Math.max(24, f.p[1] - f.ground - 14);
    if (h > low) h = b.hgt -= Math.min(h - low, 0.6);
  }
  b.z = b.at![1];
  b.ox = b.at![0] - X(b.z);
  b.oy = f.ground - (f.sea ? WATER : 0) + h - Y(b.z);
  b.d = Math.hypot(b.at![0] - f.p[0], b.at![1] - f.p[2]);
  b.bank = 0;
}
/** each frame: it cruises slowly from place to place, turning like the great thing it is. Under water it runs, to come
    up somewhere new, sometimes close by you */
export function moveBoss(b: Boss, h: number, dt: number) {
  const f = inOpen()!;
  if (b.kind === 'maw' || b.kind === 'widow' || b.kind === 'reaper' || b.kind === 'hydra' || b.kind === 'kraken') {
    settle(b, f, b.kind === 'maw' ? gunshipFly(b, f, dt) : b.kind === 'reaper' ? reaperFly(b, f, dt) : b.kind === 'hydra' ? hydraFly(b, f, dt) : b.kind === 'kraken' ? krakenMove(b, f, dt) + WATER : spiderWalk(b, f, dt));
    if (b.kind === 'widow') spiderFeet(b, f, dt);
    strikes(b, dt);
    return;
  }
  if (isArk(b)) {
    settle(b, f, b.kind === 'nightfall' ? nightFly(b, f, dt) : matronFly(b, f, dt));
    strikes(b, dt);
    return;
  }
  if (b.kind === 'vesper' || b.kind === 'stormcrow') {
    settle(b, f, b.kind === 'vesper' ? vesperFly(b, f, dt) : crowFly(b, f, dt));
    strikes(b, dt);
    return;
  }
  if (b.kind === 'devourer') {
    settle(b, f, wormMove(b, f, dt));
    strikes(b, dt);
    return;
  }
  if (b.kind === 'gyre') {
    settle(b, f, gyreMove(b, f, dt));
    gyreFeet(b, f, dt);
    strikes(b, dt);
    return;
  }
  if (b.kind === 'bastion') {
    settle(b, f, bastionWalk(b, f, dt));
    bastionFeet(b, f, dt);
    strikes(b, dt);
    return;
  }
  if (b.kind === 'hivequeen') {
    settle(b, f, queenMove(b, f, dt));
    strikes(b, dt);
    return;
  }
  if (b.kind === 'whiteout') {
    settle(b, f, whiteMove(b, f, dt));
    strikes(b, dt);
    return;
  }
  if (b.kind === 'ironclad' || b.kind === 'juggernaut' || b.kind === 'icebreaker') {
    ironDrive(b, f, dt);
    settle(b, f, rides(b));
    strikes(b, dt);
    return;
  }
  if (b.kind === 'warmachine') {
    settle(b, f, warRoam(b, f, dt));
    strikes(b, dt);
    return;
  }
  const under = b.dv === 'under';
  if (under && !b.ran) {
    b.ran = 1;
    /* (it makes for a place near where you are, never out of the lagoon) */
    const a = Math.random() * 6.283,
      r = 150 + Math.random() * 70;
    b.goal = inside(f, [f.p[0] + Math.sin(a) * r, f.p[2] + Math.cos(a) * r], ROAM * 1.7);
  } else if (!under) b.ran = undefined;
  if (!b.goal || Math.hypot(b.goal[0] - b.at![0], b.goal[1] - b.at![1]) < 40) {
    const a = Math.random() * 6.283,
      r = Math.sqrt(Math.random()) * ROAM;
    if (!under) b.goal = [f.c[0] + Math.sin(a) * r, f.c[2] + Math.cos(a) * r];
  }
  const g = b.goal ?? b.at!,
    dx = g[0] - b.at![0],
    dz = g[1] - b.at![1],
    /* (its bow points down its own -z) */
    want = Math.atan2(-dx, -dz),
    most = (under ? 0.7 : 0.11) * dt,
    top = b.phase === 'die' || b.crip === 'fall' ? 0 : under ? (Math.hypot(dx, dz) > 12 ? RUN * Math.max(0, Math.cos(wrap(want - (b.yaw ?? 0)))) ** 2 : 0) : b.crip ? LIMP : CRUISE;
  b.yaw = wrap((b.yaw ?? 0) + clamp(wrap(want - (b.yaw ?? 0)), -most, most));
  b.way = (b.way ?? 0) + (top - (b.way ?? 0)) * Math.min(1, dt * (under ? 1.2 : 0.5));
  /* (it always goes the way its bow points, under water too, where its wake shows it: it turns first, then runs for it) */
  const dir = [-Math.sin(b.yaw), -Math.cos(b.yaw)];
  b.at = inside(f, [b.at![0] + dir[0] * b.way * dt, b.at![1] + dir[1] * b.way * dt], ROAM * 1.8);
  b.lift = 0;
  settle(b, f, h);
  strikes(b, dt);
}
/** a point pulled in to within r of the arena's middle */
function inside(f: AirFight, p: [number, number], r: number): [number, number] {
  const x = p[0] - f.c[0],
    z = p[1] - f.c[2],
    k = Math.min(1, r / (Math.hypot(x, z) || 1));
  return [f.c[0] + x * k, f.c[2] + z * k];
}

/** you've flown into its hull: you're put back outside it, and told so. (It never costs you a shield: the boss comes up
    out of the water under you, too) */
export function hullPush(p: V3): number | null {
  const b = G.boss;
  if (!inOpen() || !b || b.phase === 'die' || b.dv === 'under' || b.ram || b.grb) return null;
  if (b.kind !== 'leviathan') return partPush(b, p);
  const q = bLocal(p),
    end = Math.max(0, Math.abs(q[2]) - 48),
    /* (its conning tower stands well above the deck) */
    top = q[2] > -30 && q[2] < 6 ? 27 : 14,
    /* (and its turbines stick out either side, below the deck) */
    out = 17 + 17 * Math.max(0, 1 - Math.abs(Math.abs(q[2]) - 38) / 16) * clamp((8 - q[1]) / 6, 0, 1),
    k = Math.hypot(q[0] / out, q[1] / (q[1] > 0 ? top : 14), end / 16);
  if (k >= 1) return null;
  const s = 1 / Math.max(0.2, k),
    /* (over the deck you go up; lower down, out to the side you're on, since there's no room under it) */
    up = q[1] > 8,
    x = up ? q[0] * s : (q[0] < 0 ? -1 : 1) * Math.max(out + 0.5, Math.abs(q[0]) * s),
    w = bWorld(x, up ? q[1] * s : q[1], Math.sign(q[2]) * (Math.min(48, Math.abs(q[2])) + end * s), 0);
  p[0] = w[0];
  p[1] = Math.max(w[1], G.af!.floor);
  p[2] = w[2];
  return Math.atan2(p[0] - b.at![0], p[2] - b.at![1]);
}

/** off whichever part you've flown into: a leg, a wing, the body */
function partPush(b: Boss, p: V3): number | null {
  const S = b.S || 1,
    q = bLocal(p);
  let deep = 0,
    n: V3 | null = null;
  for (const [u, v, r] of solids(b)) {
    const d: V3 = [v[0] - u[0], v[1] - u[1], v[2] - u[2]],
      t = clamp(((q[0] - u[0]) * d[0] + (q[1] - u[1]) * d[1] + (q[2] - u[2]) * d[2]) / (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]), 0, 1),
      o: V3 = [q[0] - u[0] - d[0] * t, q[1] - u[1] - d[1] * t, q[2] - u[2] - d[2] * t],
      m = Math.hypot(...o) || 1e-3,
      /* (and room for your craft) */
      over = r + 2.5 / S - m;
    if (over > deep) {
      deep = over;
      n = [o[0] / m, o[1] / m, o[2] / m];
    }
  }
  if (!n) return null;
  const w = bWorld(q[0] + n[0] * deep, q[1] + n[1] * deep, q[2] + n[2] * deep, 0),
    away: V3 = [w[0] - p[0], 0, w[2] - p[2]];
  p[0] = w[0];
  p[1] = Math.max(w[1], G.af!.floor);
  p[2] = w[2];
  /* (straight up or down: your nose turns away from its middle) */
  return Math.hypot(away[0], away[2]) > 0.02 ? Math.atan2(away[0], away[2]) : Math.atan2(p[0] - b.at![0], p[2] - b.at![1]);
}

/** a fighter or a Screamer flies out into the arena from p, and joins the fight */
export function sendFoe(p: V3, yaw: number, type: Enemy['type'], split?: 1 | 2) {
  if ((G.L.worms || G.L.moon || G.L.hive) && type === 'raider') type = pickPlane('raider');
  const f = inOpen();
  if (!f || (!split && G.en.filter((e) => e.ap && !e.gone).length >= MOST)) return;
  const e: Enemy = {
    type,
    z: p[2],
    ox: p[0] - X(p[2]),
    oy: p[1] - Y(p[2]),
    fx: 0,
    fy: 0,
    bx: 0,
    by: 0,
    hold: 0,
    hp: split === 2 ? 6 : foeHp(type, Math.max(0, G.sector - 3)),
    t: 0,
    ph: Math.random() * 6,
    fire: 2 + Math.random() * 2,
    life: 1,
    hit: 0,
    dog: 1,
    ...(split ? { split } : {}),
    ap: {
      x: p[0],
      y: p[1],
      z: p[2],
      yaw,
      pitch: 0.1,
      bank: 0,
      spd: planeSpd(type) ?? 54 + Math.random() * 8,
      mode: 'break',
      mt: 1.6,
      cx: f.p[0] + (Math.random() - 0.5) * 160,
      cy: f.floor + 30 + Math.random() * 50,
      cz: f.p[2] + (Math.random() - 0.5) * 160,
      lr: 60 + Math.random() * 50,
      dir: Math.random() < 0.5 ? 1 : -1,
    },
  };
  G.en.push(e);
  if (type === 'drone') howl();
  else tone(200, 600, 0.3, 'sawtooth', 0.04);
}
/** n fighters fly in from beyond the edge of the arena, ahead of you or behind */
export function flyIn(n: number, from?: number) {
  const f = inOpen();
  if (!f) return;
  const a = from ?? Math.random() * 6.283;
  for (let i = 0; i < n; i++) {
    const q = a + i * 0.09;
    sendFoe([f.c[0] + Math.sin(q) * (f.R - 70), f.floor + 40 + i * 6, f.c[2] + Math.cos(q) * (f.R - 70)], wrap(q + Math.PI), 'raider');
  }
}

/** a power-up left hanging at w: it flies to you, as those from fighters do */
export function leave(kind: Parameters<typeof makePu>[3], w: V3) {
  const p = makePu(w[2], w[0] - X(w[2]), w[1] - Y(w[2]), kind);
  p.wp = [...w];
  G.en.push(p);
}

/** a turbine thrown at you curves after you as you turn, until it's nearly there. Roll once it's close (when
    the Evade prompt shows) and it loses you and goes by beneath you; or swerve at the last moment, or shoot it down */
const COMMIT = 0.6,
  SHAKE = 1.5;
/** (it's flung on a curve: out and up to c, then down to you from above, u of the way along) */
export function lobAt(a: V3, c: V3, you: V3, u: number): V3 {
  const k = 1 - u,
    w = [k * k * k, 3 * k * k * u, 3 * k * u * u, u * u * u];
  return [0, 1, 2].map((i) => {
    const near = you[i] + (i === 1 ? 30 : (c[i] - you[i]) * 0.3);
    return a[i] * w[0] + c[i] * w[1] + near * w[2] + you[i] * w[3];
  }) as V3;
}
export function chaseYou(b: Bullet) {
  const f = inOpen(),
    left = (b.due ?? 0) - b.t;
  if (!f || b.dec || left < 0.1) return;
  if (G.brl && left < SHAKE) {
    /* (it can come in from any side as you turn, so it passes beneath you as you roll over it; or over you, near the ground) */
    b.vy += ((f.p[1] - f.ground > 24 ? -1 : 1) * 18) / left;
    b.due = undefined;
    return;
  }
  /* (the Ironclad's missile and the Bastion's grenades steer a little longer: you circle that boss closer in, so you curve away faster) */
  if (left <= (b.gr || b.hm ? 0.26 : b.big ? 0.36 : COMMIT)) return;
  const v = f.vel ?? [0, 0, 0];
  /* (then straight at where you'll be, for the last of it) */
  if (b.lob && left > 1) {
    /* (it keeps to its curve, whose far end is where you're heading) */
    const n = 0.12,
      q = lobAt(b.lob[0], b.lob[1], [f.p[0] + v[0] * left, f.p[1] + v[1] * left, f.p[2] + v[2] * left], Math.min(1, (b.t + n) / b.due!));
    b.ay = 0;
    b.vx = (q[0] - b.x) / n;
    b.vy = (q[1] - b.y) / n;
    b.vz = (q[2] - b.z) / n;
    return;
  }
  b.vx = (f.p[0] + v[0] * left - b.x) / left;
  b.vy = (f.p[1] + v[1] * left - b.y) / left - ((b.ay ?? 0) * left) / 2;
  b.vz = (f.p[2] + v[2] * left - b.z) / left;
}

/** where a shot has to go to meet you if you hold your course, and how long it takes: spread is how far to your side */
export function aimYou(p: V3, spread: number, T: number, jit: number): { t: V3; T: number } {
  const f = inOpen()!,
    d = Math.hypot(f.p[0] - p[0], f.p[1] - p[1], f.p[2] - p[2]),
    T2 = T < 0.5 ? T : Math.min(4.5, T * clamp(d / 95, 0.55, 1.5)),
    v = f.vel ?? [0, 0, 0],
    s = side(p, f.p),
    off = spread + (Math.random() - 0.5) * 3 * jit;
  return {
    T: T2,
    t: [f.p[0] + v[0] * T2 + s[0] * off, f.p[1] + v[1] * T2 + (Math.random() - 0.5) * 2 * jit, f.p[2] + v[2] * T2 + s[1] * off],
  };
}
/** the Guard's airstrike out here: a few seconds after you call it, bombs walk along its hull */
export function callOpenStrike() {
  G.boss!.strk = 0;
}
function strikes(b: Boss, dt: number) {
  if (b.strk == null) return;
  const was = b.strk;
  b.strk += dt;
  for (let i = 0; i < 5; i++) {
    const at = 1.6 + i * 0.4;
    if (!(was < at && b.strk >= at)) continue;
    for (const g of [...b.segs, ...(coreOpen() ? [b.core] : [])]) {
      if (g.gone || (g as { hide?: number }).hide || mode !== 'play' || b.phase !== 'fight') continue;
      g.hp -= 2;
      g.hit = 0.2;
      if (g.hp <= 0) {
        if (live(g)) {
          boom(g.sx, g.sy, 24, look.core, true);
          kill(g);
        } else g.hp = 1;
      }
    }
    tone(120, 40, 0.3, 'sine', 0.15);
  }
  if (b.strk > 4) b.strk = undefined;
}

/** the choice has been made and you're there: the fight begins */
export function begin(b: Boss) {
  if (b.t0 != null) b.t0 += b.t;
  b.phase = 'fight';
  b.t = 0;
  const lev = b.kind === 'leviathan',
    wid = b.kind === 'widow';
  popText(W / 2, H * 0.24, b.kind === 'hivequeen' ? 'Shoot off her weapons' : b.kind === 'whiteout' ? 'Take off its arms and racks' : b.kind === 'devourer' ? 'Break its glowing rings' : lev ? 'Shoot off two of its turbines' : wid ? 'Break its legs, bottom joint first' : b.kind === 'kraken' ? 'Shoot off its arms' : b.kind === 'gyre' ? 'Shoot off its two guns' : b.kind === 'warmachine' ? 'Shoot off its weapons' : 'Shoot its weapons', look.col, 2.6);
  popText(W / 2, H * 0.24 + 22, b.kind === 'hivequeen' ? 'then the glowing sac, when its plates part' : b.kind === 'whiteout' ? 'then its reactor, behind its ribs' : b.kind === 'icebreaker' ? 'then its heart. Break its tracks to slow it' : b.kind === 'devourer' ? 'and shoot down its throat when it opens' : lev ? 'Its guns are armoured until it falls' : wid ? 'Lose four legs and it falls' : b.kind === 'bastion' ? 'Break a knee and it falls. Then its reactor opens' : b.kind === 'warmachine' ? 'Then the tower on its back. Its core is underneath' : b.kind === 'gyre' ? 'Then it opens up: break three knees' : b.kind === 'maw' ? 'then its reactor, behind the rotor' : b.kind === 'stormcrow' ? 'then its reactor, on its back, behind the cockpit' : b.kind === 'vesper' ? 'Rotors forward means it’s coming at you' : b.kind === 'reaper' ? 'then its reactor, in the ribs at its back' : b.kind === 'hydra' ? 'Shoot off a side gun and its hull breaks away' : b.kind === 'kraken' ? 'Roll when it reaches for you' : b.kind === 'nightfall' ? 'Its reactor opens after its beam' : b.kind === 'matriarch' ? 'Then her jaws. Her reactor opens after her beam' : 'then its reactor, when it rises', look.core, 2.6);
  const first = b.kind === 'warmachine' ? ' Shoot off its trunk, its tusks, the missile turrets on its back legs and the guns on its knees. Then a gun tower rises out of its back: shoot that off too, and its core is underneath.' : lev ? ' Shoot off two of its turbines first: its guns are armoured until it falls.' : wid ? ' Break its legs one joint at a time, from the bottom up: with four legs gone it falls, and its reactor can open. You can fly between its legs.' : '';
  if (b.kind === 'stormcrow')
    return announce(
      G.af!.bs === 'free'
        ? `${look.name} is flying, and so are you. Get on its tail, and watch for its tail gun.`
        : `${look.name} is flying round you as you circle. Aim and shoot.`,
    );
  announce(
    (G.af!.bs === 'free'
      ? `${look.name} holds its ground. Fly round it: ${vr.on ? 'let go of the left thumbstick' : 'let go of the controls'} and you circle it.`
      : `${look.name} holds its ground, and you circle it. Aim and shoot.`) + first,
  );
}
/** is it near enough to be worth a missile */
export const inReach = (w: V3) => Math.hypot(w[0] - G.af!.p[0], w[2] - G.af!.p[2]) < FAR * 1.6;
export const foeSize = (e: Enemy) => TYPES[e.type].r;
