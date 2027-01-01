/* The last film (strikeCut.ts holds the clock, the words and the skip button): you're out of the Ark Citadel and drawing away. The view leaves your
   cockpit, swings round in front of your craft to look back, and the Ark blows apart behind you; then the flight home (finale.ts).
   In the headset it opens already looking back, so nothing spins you round. With Reduce motion on it's two still views, before and after.
   (Drawn by render/arkFilm.ts.) */
import { crunch, tone } from '../audio/sfx';
import { $ } from '../dom';
import { ease } from '../level/track';
import { C } from '../render/camera';
import { S } from '../settings';
import { G } from '../state';
import type { AirFight, V3 } from '../types';
import { vr } from '../vr/flag';
import { type Cut, type Film, roll } from './strikeCut';

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  E = (a: number, b: number, t: number) => ease(clamp((t - a) / (b - a))),
  mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** when the view has come round, when the reactor goes, and how long it all lasts */
export const ROUND = 3.4,
  GOES = 5.8;
const LEN = 12.6,
  SWAP = 3.2;
/** how fast you're drawing away, and how far behind you its doorway is as it starts */
const V = 62,
  BACK = 520;
/** which way its hull runs on from the doorway */
export const HULL_YAW = Math.PI - 0.62;
/** the time drawn: with Reduce motion on, one of two still moments */
export const arkTime = (c: Cut) => (S.calm ? (c.t < SWAP ? GOES - 1 : GOES + 2.6) : c.t);
/** your craft, how it rolls as the blast reaches it, and the Ark's doorway */
export const shipAt = (c: Cut): V3 => [c.at[0], c.at[1], c.at[2] + V * arkTime(c)];
export const shipRoll = (c: Cut) => {
  const u = arkTime(c) - GOES - 1.5;
  return S.calm || u < 0 ? 0 : 0.3 * Math.exp(-u * 1.3) * Math.sin(u * 7);
};
/** just before it goes, one fighter races out of the doors, close by you, and into a portal that shuts behind it. (Who's in it, and where it went,
    is never said: see the empty ship in game/flee.ts) */
export const OUT = 3.3,
  GONE = 5.1;
export const holeAt = (c: Cut): V3 => [c.at[0] + 58, c.at[1] - 9, c.at[2] + V * 4.4 - 45];
export const doorAt = (c: Cut): V3 => [c.at[0] - 60, c.at[1] + 40, c.at[2] - BACK];

let from = { x: 0, y: 0, yaw: 0, pitch: 0 };
const film: Film = {
  k: 'ark',
  smooth: true,
  len: () => (S.calm ? 7 : LEN),
  dips: () => (S.calm ? [SWAP] : []),
  cam(c) {
    const t = arkTime(c),
      still = S.calm || vr.on,
      k = still ? 1 : E(0, ROUND, t),
      s = shipAt(c),
      d = doorAt(c),
      /* (out to one side as it goes by, then ahead of your craft, a little above it) */
      p: V3 = [s[0] + 13 * k + (still ? 0 : 16 * Math.sin(Math.PI * k)), s[1] + 8.5 * k, s[2] + 40 * k],
      mid: V3 = [d[0] + Math.sin(HULL_YAW) * 560, d[1] - 60 + 230 * E(GOES + 0.6, GOES + 3.4, t), d[2] + Math.cos(HULL_YAW) * 560],
      dx = mid[0] - p[0],
      dz = mid[2] - p[2],
      /* (round to the left, past your craft) */
      to = Math.atan2(dx, dz),
      yaw = to > 0 ? to - Math.PI * 2 : to;
    return {
      x: mix(from.x, p[0], still ? 1 : E(0, 0.8, t)),
      y: mix(from.y, p[1], still ? 1 : E(0, 0.8, t)),
      z: p[2],
      yaw: mix(from.yaw, yaw, k),
      pitch: vr.on ? 0 : mix(from.pitch, Math.atan2(mid[1] - p[1], Math.hypot(dx, dz)), k),
    };
  },
  words(c) {
    const o = S.calm ? 0.4 : OUT + 0.3,
      q = S.calm ? SWAP - 0.3 : GOES + 0.6;
    if (c.t > o && c.t < q) return { as: 'Out of the bow doors', who: 'One fighter got away', more: 'Who was flying it?', k: Math.min(1, (c.t - o) / 0.4, (q - c.t) / 0.3) };
    const a = S.calm ? SWAP + 0.5 : GOES + 2.4,
      b = film.len() - 0.5;
    return c.t < a || c.t > b ? null : { as: 'The Matriarch’s fortress', who: 'The Ark Citadel', more: 'Destroyed', k: Math.min(1, (c.t - a) / 0.6, (b - c.t) / 0.4) };
  },
  step(c, was) {
    const past = (t: number) => was < t && c.t >= t;
    for (const t of [1.2, 2.3, 3.2, 3.9, 4.5, 5]) if (past(t)) crunch(0.2, 0.9, 420);
    if (past(S.calm ? 0.3 : OUT)) tone(140, 520, 1.5, 'sawtooth', 0.05);
    if (past(S.calm ? 1.5 : GONE)) tone(900, 90, 0.5, 'sine', 0.1);
    if (past(S.calm ? SWAP : GOES)) {
      crunch(0.6, 3.6, 240);
      tone(70, 22, 3.8, 'sine', 0.3);
      /* (and the ending's song comes in: audio/tracks.ts) */
      if (G.flee) G.flee.t += 1;
    }
  },
  done() {
    G.af = null;
    /* (straight on into the flight home, on the next step: see update.ts) */
    $('#hud').style.opacity = '0';
    if (G.flee) G.flee.t = 99;
  },
};
/** false if it can't be shown */
export function startArkFilm() {
  const at: V3 = [C.x, C.y, C.z];
  from = { x: C.x, y: C.y, yaw: C.yaw, pitch: C.pitch };
  /* (open space all round) */
  G.af = { ph: 'back', space: true, t: 0, up: 0, z0: G.z, ground: C.y - 150, c: at, R: 900, floor: 0, ceil: 0, p: at, yaw: 0, pitch: 0, bank: 0, tgt: null, warn: 0, allies: [], stash: [] } as AirFight;
  const ok = roll(film, at, 'Clear of the Ark Citadel, the view swings round to look back. One fighter races out of its doors and away through a portal. Fires run along its hull, its reactor goes, and it breaks into three and burns. Press Escape to skip.');
  if (!ok) G.af = null;
  return ok;
}
