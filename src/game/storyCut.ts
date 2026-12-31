/* Two more short films, shown as the Kraken's is (strikeCut.ts holds the clock, the words and the skip button), each between beating a boss and the
   next sector:
   - key: the Storm Crow is down, and the carrier it was covering for runs for space with the Guard's firing key. This is why you go after it.
   - ice: the Icebreaker goes down through the ice. Then from below: it drops out of the roof of the caves, and you come down after it.
   With Reduce motion on, each is still views, one out of the dark after another. (Drawn by render/storyCut.ts.) */
import { crunch, tone } from '../audio/sfx';
import { ease, Y } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import type { Boss, V3 } from '../types';
import { vr } from '../vr/flag';
import { makeThief } from './carrierShape';
import { type Cut, type Film, roll } from './strikeCut';

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  E = (a: number, b: number, t: number) => ease(clamp((t - a) / (b - a))),
  mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** a camera at p looking at q (level in the headset, where you look about for yourself) */
function looking(p: V3, q: V3) {
  const dx = q[0] - p[0],
    dz = q[2] - p[2];
  return { x: p[0], y: p[1], z: p[2], yaw: Math.atan2(dx, dz), pitch: vr.on ? 0 : clamp(Math.atan2(q[1] - p[1], Math.hypot(dx, dz)), -1.1, 1.1) };
}
/** (words that come up at a and are gone by b) */
const words = (t: number, a: number, b: number, as: string, who: string, more: string) =>
  t < a || t > b ? null : { as, who, more, k: Math.min(1, (t - a) / 0.5, (b - t) / 0.4) };

/* --- the ice --- */
/** when the view goes below, how wide the hole is, the cavern's size, and when it hits the floor there */
export const BELOW = 5.2,
  HOLE = 78,
  CAVERN = { R: 190, up: 170 },
  LAND = 1.5;
const ICE_T = 10.4,
  /** (Reduce motion) the two moments shown */
  STILL_A = 3.1,
  STILL_B = BELOW + 3.2;
/** the time drawn: with Reduce motion on, one of two still moments */
export const iceTime = (c: Cut) => (S.calm ? (c.t < 3 ? STILL_A : STILL_B) : c.t);
/** how far the ice has cracked, and how far the hole is open */
export const iceCrack = (t: number) => E(0.1, 1.7, t);
export const iceHole = (t: number) => E(1.3, 2.7, t);
/** (the headset) the hole in the ice, while it's open: its middle and how wide */
export function holeNow(): V3 | null {
  const c = G.cut;
  if (c?.film?.k !== 'ice') return null;
  const t = iceTime(c),
    k = iceHole(t);
  return t < BELOW && k > 0.02 ? [c.at[0], c.at[2], HOLE * 0.95 * k] : null;
}
/** which way the tunnel on is, from the middle of the cavern */
export const wayOn = (c: Cut) => c.brg + Math.PI + 0.5;
let y0 = 0,
  home = 0;
/** where the machine is, and how it lies */
function sink(b: Boss, t: number) {
  const g = G.af!.ground;
  if (t < BELOW) {
    const k = clamp((t - 1.5) / 3.3);
    /* its stern breaks through first; it hangs there, bow in the air, and goes */
    b.pitch = 0.62 * E(1.2, 2.9, t) + 0.35 * E(3, 4.4, t);
    b.roll = 0.2 * E(1.6, 3.6, t);
    b.oy = y0 - 26 * E(1.2, 2.6, t) - 150 * k ** 3.2;
    return;
  }
  const u = t - BELOW,
    d = clamp(u / LAND),
    after = u - LAND;
  b.pitch = after > 0 ? -0.14 + 0.05 * Math.exp(-after * 4) * Math.cos(after * 14) : mix(0.9, -0.2, d);
  b.roll = after > 0 ? 0.24 : mix(0.2, 0.34, d);
  b.oy = g + home - 5 - Y(b.z) + (CAVERN.up + 60) * (1 - d * d) + (after > 0 ? 5 * Math.exp(-after * 3.5) * Math.abs(Math.sin(after * 6)) : 0);
}
const iceFilm = (b: Boss, done: () => void): Film => ({
  k: 'ice',
  len: () => (S.calm ? 6.4 : ICE_T),
  dips: () => (S.calm ? [3] : [BELOW]),
  cam(c) {
    const t = iceTime(c),
      g = G.af!.ground,
      [x, , z] = c.at;
    if (t < BELOW) {
      const a = c.brg + 0.3 * E(0, BELOW, t),
        d = mix(205, 160, E(0, BELOW, t));
      return looking([x + Math.sin(a) * d, g + mix(46, 84, E(0.6, 4, t)), z + Math.cos(a) * d], [x, g + mix(14, -44, E(0.9, 3.6, t)), z]);
    }
    /* down after it: from up under the roof to the floor, then past the wreck to the way on */
    const u = t - BELOW,
      w = wayOn(c),
      s: V3 = [Math.cos(w), 0, -Math.sin(w)],
      down = E(0.5, 3, u),
      go = E(2.5, 5.4, u),
      f = mix(-165, 95, go),
      o = mix(70, 34, E(2.8, 4.8, u)) + 34 * Math.sin(Math.PI * go),
      p: V3 = [x + Math.sin(w) * f + s[0] * o, g + mix(118, 24, down), z + Math.cos(w) * f + s[2] * o],
      k = E(2, 4, u),
      q: V3 = [mix(x, x + Math.sin(w) * CAVERN.R, k), g + mix(mix(110, 26, E(0.1, 1.5, u)), 30, k), mix(z, z + Math.cos(w) * CAVERN.R, k)];
    return looking(p, q);
  },
  words: (c) => (S.calm ? words(c.t, 3.6, 6.1, 'Under the Frozen moon', 'The Ice caves', 'The carrier with the firing key came this way') : words(c.t, BELOW + 1.9, ICE_T - 0.5, 'Under the Frozen moon', 'The Ice caves', 'The carrier with the firing key came this way')),
  step(c, was) {
    const f = G.af!,
      t = iceTime(c),
      hit = (at: number) => !S.calm && was < at && c.t >= at;
    if (t >= BELOW && !f.grot) {
      /* (the cavern under it, right below where it went through) */
      f.grot = true;
      f.R = CAVERN.R;
      f.ceil = f.ground + CAVERN.up;
      f.c = [c.at[0], f.c[1], c.at[2]];
    }
    b.core.hit = 0;
    sink(b, t);
    for (const at of [0.15, 0.75, 1.3]) if (hit(at)) crunch(0.3, 0.7, 1500);
    if (hit(1.6)) crunch(0.5, 1.8, 500);
    if (hit(1.6)) tone(90, 26, 3.2, 'sine', 0.24);
    if (hit(BELOW + LAND)) crunch(0.6, 1.8, 380), tone(64, 22, 1.8, 'sine', 0.32);
  },
  done,
});
export function startIceFilm(done: () => void) {
  const b = G.boss!,
    f = G.af;
  if (!f || !b.at) return done();
  b.dieT = 2.2;
  y0 = b.oy;
  home = b.oy + Y(b.z) - f.ground;
  const ok = roll(iceFilm(b, done), [b.at[0], f.ground, b.at[1]], 'The ice cracks right across under the Icebreaker. Its stern drops, its bow rears up, and it slides through. You follow it down into caves under the moon, where a tunnel leads on. Press Escape to skip.');
  if (!ok) done();
}

/* --- the key --- */
const KEY_T = 9.4,
  RUN = 560,
  IN = 6.9;
/** (Reduce motion) one still view of it */
export const keyTime = (c: Cut) => (S.calm ? 3.4 : c.t);
/** where it has got to: flat out for open space, and away from you at the end */
const keyAt = (v: { pp: V3 }, n: V3, t: number): V3 => {
  const k = clamp(t / IN),
    on = Math.max(0, t - IN),
    off = RUN * (1 - k * (0.55 + 0.45 * k)) - on * 150 - on * on * 60;
  return [v.pp[0] - n[0] * off, v.pp[1], v.pp[2] - n[2] * off];
};
const keyFilm = (done: () => void): Film => ({
  k: 'key',
  len: () => (S.calm ? 6 : KEY_T),
  dips: () => [],
  cam(c) {
    const t = keyTime(c),
      v = G.cv!,
      n: V3 = [Math.sin(v.yaw), 0, Math.cos(v.yaw)],
      s: V3 = [n[2], 0, -n[0]],
      k = E(3.4, 6.2, t),
      /* close in under it, where the key hangs; then dropping back behind it as it goes; then in after it */
      /* (where the carrier was when you stopped keeping up: from there it goes on without you) */
      b0 = keyAt(v, n, Math.min(t, IN)),
      a = mix(-30, -215, k),
      o = mix(172, 20, k),
      p: V3 = [b0[0] + n[0] * a + s[0] * o, b0[1] + mix(-42, 22, k), b0[2] + n[2] * a + s[2] * o],
      ahead = mix(6, 190, k),
      q: V3 = [v.p[0] + n[0] * ahead, v.p[1] + mix(-2, 6, k), v.p[2] + n[2] * ahead];
    return looking(p, q);
  },
  words: (c) =>
    c.t < 4.3 || S.calm
      ? words(c.t, 0.6, S.calm ? 5.6 : 4.2, 'Stolen from the Guard', 'The firing key', 'Nightfall can’t fire without it')
      : words(c.t, 4.5, 8.6, 'Only their hive can arm it', 'Get it back', 'Follow that carrier'),
  step(c, was) {
    const v = G.cv!,
      t = keyTime(c),
      n: V3 = [Math.sin(v.yaw), 0, Math.cos(v.yaw)];
    v.p = keyAt(v, n, t);
    v.em = 1;
    v.portal = 0;
    if (!S.calm && was < IN - 0.6 && c.t >= IN - 0.6) tone(70, 260, 2.2, 'sawtooth', 0.09), crunch(0.3, 1.6, 400);
  },
  done() {
    G.cv = null;
    done();
  },
});
export function startKeyFilm(done: () => void) {
  const f = G.af;
  if (!f) return done();
  /* (the Storm Crow's gone; the fight's own planes too) */
  G.boss = null;
  G.en = [];
  const yaw = Math.atan2(f.c[0] - f.p[0], f.c[2] - f.p[2]) || 0,
    pp: V3 = [f.c[0] + Math.sin(yaw) * 300, f.ground + 150, f.c[2] + Math.cos(yaw) * 300];
  G.cv = { ...makeThief(pp, yaw), ph: 'leave', em: 1, t: 9 };
  const ok = roll(keyFilm(done), pp, 'Beyond the falling Storm Crow, an enemy carrier runs for space with the Guard’s firing key slung beneath it. Nightfall can’t fire without that key, and only the enemy’s own hive can arm it. You go after it. Press Escape to skip.');
  if (!ok) {
    G.cv = null;
    done();
  }
}
