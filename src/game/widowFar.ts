/* The Widow on the horizon. It's as tall as a tower, so you see it long before you reach it: over the last stretch of its sector it comes
   striding in from one side, far off at first and bigger all the time, to the place where it's fought. The fight starts from exactly there. */
import { stepWhite } from './whiteout';
import { stepQueen } from './hiveQueen';
import { tone } from '../audio/sfx';
import { announce } from '../dom';
import { spdOf } from '../level/rules';
import { dX, groundAt, openSky, X, Y } from '../level/track';
import { S as PS } from '../settings';
import { G } from '../state';
import type { AirFight, Boss } from '../types';
import { radio } from '../ui/radio';
import { isBastion, stepBastion } from './bastionFar';
import { isHydra, stepHydra } from './hydraFar';
import { isIron, stepIron } from './ironFar';
import { isCrow, stepCrow } from './crowFar';
import { isVesper, stepVesper } from './vesperFar';
import { isMaw, stepMaw } from './mawFar';
import { isReaper, stepReaper } from './reaperFar';
import { isLev, stepLev } from './levFar';
import { stepIce } from './iceFar';
import { asBoss } from './orb';
import { armsOf, BDEF, BORDER, bossLoop } from './bossShape';
import { spiderFeet } from './spider';
import { isLeg, STAND } from './spiderShape';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  ease = (t: number) => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  /** how far past the end of the sector it's fought */
  OFF = 250,
  /** how many seconds before the end it can first be seen, if there's no roof in the way, and how long it takes to fade in out of the haze */
  SEEN = 22,
  FADE = 2.5,
  /** how far it has to come: from the side, and from further off */
  SIDE = 150,
  BACK = 105;

const isWidow = (n: number) => BORDER[(n - 1) % BORDER.length] === 'widow';
/** nothing overhead from here to the end of the sector (no tunnel, hall or cave to come) */
function openToEnd() {
  for (let z = G.z - 10; z < G.L.len; z += 15) if (!openSky(z)) return false;
  return true;
}
function widowOf(loop: number): Boss {
  const def = BDEF.widow;
  return {
    kind: 'widow', def, loop, S: Math.min(1.45, 1 + 0.15 * loop) * (def.sz ?? 1), phase: 'in', t: 0, d: 0, z: 0, ox: 0, oy: 0, bank: 0, lg: 0, open: 0, rot: 0, rot2: 0, fireT: 9, minT: 9, wasOpen: 0, dieT: 0, nextBoom: 0, emit: 0,
    segs: Array.from({ length: armsOf('widow', loop) }, (_, i) => ({ seg: 1 as const, i, a: 0, hp: 1, hit: 0, sx: null, ...(i > 13 ? { hide: 1 as const } : {}), ...(isLeg(i) ? { stg: 0 as const } : {}) })),
    core: { core: 1 as const, hp: 1, max: 1, hit: 0, sx: null },
    total: 1, yaw: 0, hgt: STAND,
  };
}

/** each frame on the rail */
export function stepWidow(dt: number, on: boolean) {
  const v = spdOf(G.sector),
    end = G.L.len;
  if (G.boss || G.cave || G.dfOnly) {
    G.wid = null;
    return;
  }
  /* (it waits where it is while you're off in a dogfight) */
  if (G.af) return;
  if (isIron(G.sector)) return stepIron(dt, on, openToEnd);
  if (isBastion(G.sector)) return stepBastion(dt, on, openToEnd);
  if (isVesper(G.sector)) return stepVesper(dt, on, openToEnd);
  if (isCrow(G.sector)) return stepCrow(dt, on, openToEnd);
  if (isMaw(G.sector)) return stepMaw(dt, on, openToEnd);
  if (isReaper(G.sector)) return stepReaper(dt, on, openToEnd);
  if (isHydra(G.sector)) return stepHydra(dt, on, openToEnd);
  if (G.L.cav) return stepWhite(dt, on);
  if (G.L.hive) return stepQueen(dt, on);
  if (G.L.moon) return stepIce(dt, on, openToEnd);
  if (isLev(G.sector)) return stepLev(dt, on, openToEnd);
  if (!G.wid) {
    if (!on || !isWidow(G.sector) || G.z < end - v * SEEN || !openToEnd()) return;
    const left = (end - G.z) / v;
    /* (carrying on from the last checkpoint, it's nearly there already) */
    G.wid = { b: widowOf(bossLoop(G.sector)), t: 0, z0: left > 5 ? G.z : G.z - v * 12, side: Math.random() < 0.5 ? -1 : 1 };
    if (left > 5) {
      radio('copilot', 'What is that on the horizon?', 'It’s walking. Look at the size of it!');
      announce('Far ahead, a giant spider as tall as a tower is walking toward where you are going.');
      tone(44, 30, 1.6, 'sine', 0.1);
    }
  }
  const o = G.wid,
    b = o.b,
    /* (there with a couple of seconds to spare) */
    u = clamp((G.z - o.z0) / Math.max(1, end - v * 2 - o.z0), 0, 1),
    /* (whatever holds you up, it's never nearer than it will be fought) */
    z1 = Math.max(end, G.z) + OFF,
    S = b.S || 1,
    was = b.at,
    k = 1 - u;
  o.t += dt;
  b.t += dt;
  b.at = [X(z1) + o.side * SIDE * k, z1 + BACK * k];
  /* it faces the way it's walking, and turns to you as it stops */
  const you = Math.atan(dX(G.z)),
    go = was && Math.hypot(b.at[0] - was[0], b.at[1] - was[1]) > 1e-3 ? Math.atan2(was[0] - b.at[0], was[1] - b.at[1]) : you,
    want = wrap(go + wrap(you - go) * ease((u - 0.8) / 0.2));
  b.yaw = was ? wrap((b.yaw ?? 0) + clamp(wrap(want - (b.yaw ?? 0)), -0.5 * dt, 0.5 * dt)) : Math.atan2(o.side * SIDE, BACK);
  b.hgt = STAND + (PS.calm ? 0 : Math.sin(b.t * 1.1) * 0.8);
  b.z = b.at[1];
  b.ox = b.at[0] - X(b.z);
  b.d = b.z - G.z;
  /* (it stands on the ground it'll be fought on) */
  const ground = Y(Math.min(end, z1)) + groundAt(end);
  b.oy = ground + b.hgt * S - Y(b.z);
  asBoss(b, () => spiderFeet(b, { ground } as AirFight, dt));
}
/** how clearly it's seen: out of the haze as it comes */
export const widowFade = () => (G.wid ? ease(G.wid.t / FADE) : 0);
/** where it stands, ready to be fought */
export const widowReady = () => (G.wid && !G.wid.pass ? G.wid.b : null);
