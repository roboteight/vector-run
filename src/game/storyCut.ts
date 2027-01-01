/* More short films, shown as the Kraken's is (strikeCut.ts holds the clock, the words and the skip button), each between beating a boss and the
   next sector:
   - key: the Storm Crow is down, and the carrier it was covering for runs for space with the Guard's firing key. This is why you go after it.
   - ice: the Icebreaker goes down through the ice. Then from below: it drops out of the roof of the caves, and you come down after it.
   - sink: the Kraken is down, and the key goes down with it, to where the Leviathan is waiting.
   - snatch: as the Leviathan founders, a flying carrier takes the key off its deck.
   With Reduce motion on, each is still views, one out of the dark after another. (Drawn by render/storyCut.ts.) */
import { crunch, tone } from '../audio/sfx';
import { ease, X, Y } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import type { Boss, V3 } from '../types';
import { vr } from '../vr/flag';
import { radio } from '../ui/radio';
import { bWorld } from './bossShape';
import { levOf } from './levFar';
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

/* --- the key, sinking --- */
const SINK_T = 9.6;
/** the sea floor, and when the lights down there start to come on */
export const FLOOR = -335,
  LIGHTS = 5;
export const sinkTime = (c: Cut) => (S.calm ? (c.t < 3 ? 2.6 : 8.6) : c.t);
/** where the key has sunk to: in with a rush, then slower and slower */
export const sinkAt = (t: number): V3 => [Math.sin(t * 0.9) * 5, 46 - 30 * (1 - Math.exp(-t * 1.6)) - 13 * t, 0];
/** the Leviathan, lying on the bottom */
export let lair: Boss | null = null;
function lie(t: number) {
  const b = lair!;
  b.at = [58, 170];
  b.z = b.at[1];
  b.ox = b.at[0] - X(b.z);
  b.oy = FLOOR + 34 - Y(b.z);
  b.yaw = -Math.PI / 2 + 0.42;
  b.dv = 'up';
  b.sink = b.pitch = b.roll = 0;
  /* (it comes up out of the dark as its lights do) */
  b.phase = 'die';
  b.dieT = 2.2 * (0.1 + 0.9 * E(LIGHTS, LIGHTS + 2, t));
}
const sinkFilm = (done: () => void): Film => ({
  k: 'sink',
  back: () => 0,
  len: () => (S.calm ? 6.4 : SINK_T),
  dips: () => (S.calm ? [3] : []),
  cam(c) {
    const t = sinkTime(c),
      p = sinkAt(t),
      k = E(3.6, 6.6, t),
      a = mix(0.5, 0.15, E(0, SINK_T, t));
    /* beside it as it falls, then above it, looking on down to what's under it */
    return looking([Math.sin(a) * 74 + 6, vr.on ? mix(p[1] + 4, FLOOR + 126, k) : p[1] + mix(6, 62, k), -Math.cos(a) * mix(74, 116, k)], [p[0] * 0.5, mix(p[1] + 15, FLOOR + 190, k), mix(0, 90, k)]);
  },
  words: (c) => {
    const b = S.calm ? 3.5 : LIGHTS + 0.6;
    return c.t < b - 0.6
      ? words(c.t, 0.5, S.calm ? 2.7 : 4.4, 'Gone down with the Kraken', 'The firing key', 'Too deep for anyone to reach')
      : words(c.t, b, S.calm ? 6.1 : SINK_T - 0.5, 'Almost anyone', 'Something is down there', 'And its lights are coming on');
  },
  step(c, was) {
    const hit = (at: number) => was < at && c.t >= at;
    lie(sinkTime(c));
    if (hit(0.05)) {
      crunch(0.35, 1.4, 500);
      tone(160, 50, 2.4, 'sine', 0.12);
      radio('base', 'The Kraken’s gone, and the key’s gone down with it. That’s too deep for us.', 'Wait. Something’s moving down there.', 'now');
    }
    const at = S.calm ? 3.1 : LIGHTS;
    for (let i = 0; i < 4; i++) if (hit(at + i * 0.45)) tone(70 + i * 9, 64 + i * 9, 0.5, 'triangle', 0.1);
    if (hit(at + 2)) tone(42, 36, 2.2, 'sawtooth', 0.1);
  },
  done() {
    lair = null;
    done();
  },
});
export function startSinkFilm(done: () => void) {
  lair = levOf(0);
  if (!roll(sinkFilm(done), [0, 0, 0], 'The firing key sinks away from the wreck of the Kraken, down into the dark. On the sea floor, one after another, the lights of something enormous come on.')) done();
}

/* --- the key, taken --- */
/** over the deck, and away again */
export const HOOK = 3.3;
const SNATCH_T = 9.8,
  AWAY = 5,
  /** how far under the carrier the key hangs (as in the film above) */
  HANG = 34;
/** (Reduce motion) the two moments shown */
export const snatchTime = (c: Cut) => (S.calm ? (c.t < 3 ? 3.9 : 7) : c.t);
/** where the key lies on the Leviathan's deck */
const onDeck = (): V3 => bWorld(0, 15, -24, 0);
/** how far the key is from the deck (0) to hanging under the carrier (1) */
export const lifted = (t: number) => E(HOOK, AWAY, t);
/** where the key is now */
export function keyNow(c: Cut): V3 {
  const v = G.cv!,
    k = lifted(snatchTime(c)),
    up: V3 = [v.p[0], v.p[1] - HANG, v.p[2]];
  if (k >= 1 || !G.boss) return up;
  const d = onDeck();
  return [mix(d[0], up[0], k), mix(d[1], up[1], k), mix(d[2], up[2], k)];
}
const snatchFilm = (sinkOn: (t: number) => void, done: () => void): Film => ({
  k: 'snatch',
  len: () => (S.calm ? 6.4 : SNATCH_T),
  dips: () => (S.calm ? [3] : []),
  cam(c) {
    const t = snatchTime(c),
      v = G.cv!,
      [x, g, z] = c.at,
      k = E(AWAY, 7.4, t),
      a = c.brg + 0.18 * E(0, SNATCH_T, t),
      d = mix(250, 215, E(0, AWAY, t)),
      key = keyNow(c);
    return looking([x + Math.sin(a) * d, g + mix(30, 58, k), z + Math.cos(a) * d], [mix(mix(x, key[0], 0.5), v.p[0], k), mix(g + 84, v.p[1] + 14, k), mix(mix(z, key[2], 0.5), v.p[2], k)]);
  },
  words: (c) => {
    const b = S.calm ? 3.5 : AWAY + 0.7;
    return c.t < b - 0.5
      ? words(c.t, 0.5, S.calm ? 2.7 : AWAY - 0.1, 'Brought up off the sea floor', 'The firing key', 'That’s what the fleet was guarding')
      : words(c.t, b, S.calm ? 6.1 : SNATCH_T - 0.5, 'Snatched off the deck', 'It’s getting away', 'Find out where they’re taking it');
  },
  step(c, was) {
    const t = snatchTime(c),
      v = G.cv!,
      b = G.boss!,
      hit = (at: number) => was < at && c.t >= at,
      n: V3 = [Math.sin(v.yaw), 0, Math.cos(v.yaw)];
    b.core.hit = 0;
    /* (slowly while the key's still aboard, then all at once) */
    sinkOn(1 + Math.min(t, AWAY) * 0.36 + Math.max(0, t - AWAY) * 0.85);
    /* in fast over the sea, a moment right above the deck, and off with it, climbing */
    const over = t < AWAY ? onDeck() : [v.pp[0], v.pp[1], v.pp[2]],
      on = Math.max(0, t - AWAY),
      off = -760 * (1 - E(-1.2, HOOK, t)) + on * 34 + on * on * 34;
    if (t < AWAY) v.pp = [over[0], over[1], over[2]];
    v.p = [over[0] + n[0] * off, c.at[1] + 78 + 90 * (1 - E(0.4, HOOK, t)) + on * on * 9, over[2] + n[2] * off];
    v.em = 1;
    v.portal = 0;
    if (hit(0.6)) tone(50, 110, 2.6, 'sawtooth', 0.09);
    if (hit(HOOK)) crunch(0.35, 0.5, 900), tone(300, 620, 1.4, 'triangle', 0.07);
    if (hit(S.calm ? 3.2 : AWAY)) {
      tone(90, 300, 2.4, 'sawtooth', 0.09);
      radio('copilot', 'That carrier just took the key right off its deck!', 'It’s getting away!', 'now');
    }
  },
  done() {
    G.cv = null;
    done();
  },
});
/** sinkOn: the Leviathan, this many seconds into going down */
export function startSnatchFilm(sinkOn: (t: number) => void, done: () => void) {
  const f = G.af,
    b = G.boss;
  if (!f || !b?.at) return done();
  const d = onDeck(),
    brg = Math.atan2(f.p[0] - b.at[0], f.p[2] - b.at[1]);
  G.en = [];
  G.cv = { ...makeThief([d[0], d[1], d[2]], brg + Math.PI * 0.64), ph: 'leave', em: 1, t: 9 };
  const ok = roll(snatchFilm(sinkOn, done), [b.at[0], f.ground, b.at[1]], 'The Leviathan is going down by the stern, with the firing key still on its deck. An enemy carrier flies in low over the sea, lifts the key off it, and climbs away.');
  if (!ok) {
    G.cv = null;
    done();
  }
}
