/* The Kraken on its way through its sector before you fight it (level/kraks.ts). It's after something, not you: a great shadow under the lagoon,
   the tips of its arms breaking the surface, always ahead of you and heading up the line. The last time it comes up under some boats that can't
   get away from it. Then, where the sector ends, there it is: split open under a beam from orbit, calling a satellite in. As you reach it the beam
   cuts out, it closes up, and the fight starts from exactly there. */
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { BEAM_T, isKraken, krakTime } from '../level/kraks';
import { spdOf } from '../level/rules';
import { dX, X, Y, zoneAt } from '../level/track';
import { boom } from '../render/fx';
import { toScr, cs } from '../render/camera';
import { F, H, W } from '../config';
import { S as PS } from '../settings';
import { shootAt } from './combat';
import { G } from '../state';
import type { Boss, V3 } from '../types';
import { radio } from '../ui/radio';
import { armsOf, BDEF, bossLoop } from './bossShape';
import { WATER } from './eel';
import { HOVER } from './krakenShape';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  ease = (t: number) => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t)),
  mix = (a: number, b: number, k: number) => a + (b - a) * k,
  /** how far ahead of you it's fought, and how long it takes to close up */
  OFF = 250,
  CLOSE = 3.2,
  /** seconds to a stroke as it swims */
  STROKE = 2.1,
  /** how deep it runs */
  DEEP = -34;
/** the boats it smashes: which, how far across, how far ahead, and when an arm comes down on each */
const BOATS_ = [
  { k: 'speedboat', x: -17, d: 122, at: 4 },
  { k: 'racer', x: 20, d: 134, at: 4.7 },
  { k: 'speedboat', x: 2, d: 146, at: 5.4 },
] as const;
/** the arm tips that break the surface as its shadow goes by: how far round it, how far out, when, and for how long */
const TIPS: [number, number, number, number][] = [
  [2.6, 27, 1.2, 2.4],
  [0.5, 30, 2, 2.6],
  [4, 27, 2.9, 2.4],
  [5.6, 29, 3.8, 2.4],
];

function krakenOf(loop: number): Boss {
  const def = BDEF.kraken;
  return {
    kind: 'kraken', def, loop, S: Math.min(1.45, 1 + 0.15 * loop) * (def.sz ?? 1), phase: 'in', t: 0, d: 0, z: 0, ox: 0, oy: DEEP, bank: 0, lg: 0, open: 0, rot: 0, rot2: 0, fireT: 9, minT: 9, wasOpen: 0, dieT: 0, nextBoom: 0, emit: 0,
    segs: Array.from({ length: armsOf('kraken', loop) }, (_, i) => ({ seg: 1 as const, i, a: 0, hp: 1, hit: 0, sx: null })),
    core: { core: 1 as const, hp: 1, max: 1, hit: 0, sx: null },
    total: 1, yaw: 0, hgt: DEEP, dv: 'under',
  };
}
const splash = (b: Boss, w: V3, big: number) => (b.spl ??= []).push({ p: [w[0] - X(b.z) - b.ox, 0, w[2] - b.z], t: 0, big, w });
const wet = (x: number, z: number): V3 => [X(z) + x, Y(z) + WATER, z];
/** a burst of fire and wreckage at a place in the world */
function burst(w: V3, big: number) {
  const c = cs(w[0], w[1] + 2, w[2]);
  if (c[2] < 8) return;
  const [x, y] = toScr(W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F);
  boom(x, y, (big * F) / c[2], '#ff9a3d', true);
}
/** how far it has carried you up to look down on it as it goes by, 0 to 1: a gentle climb, and back down before it's gone */
export const krakenHigh = () => {
  const o = G.kr;
  return o && o.kind !== 'arrive' && !G.af ? ease(o.t / 1.8) * ease((o.T - o.t) / 2) : 0;
};
/** where it's been brought to, ready to be fought: hand it over just as it is */
export const krakenReady = () => (G.kr?.kind === 'arrive' && G.kr.shut != null && G.kr.shut >= CLOSE ? G.kr.b : null);

/** each frame on the rail */
export function stepKrak(dt: number, on: boolean) {
  const L = G.L,
    v = spdOf(G.sector);
  if (!G.kr) {
    /* (the flight home counts as its sector too, but that's out in space: it waits for its lagoons) */
    if (!on || G.boss || G.af || G.cave || G.dfOnly || L.pas || !isKraken(G.sector)) return;
    if (G.z >= L.len - v * BEAM_T) return arrive();
    const at = L.kraks?.find((q) => !q.done && G.z >= q.z && G.z < q.z + v * 2);
    if (!at || G.train) return;
    at.done = 1;
    const again = L.kraks!.some((q) => q !== at && q.done),
      smash = at.kind === 'smash';
    G.kr = { b: krakenOf(bossLoop(G.sector)), kind: at.kind, t: 0, T: krakTime(at.kind), side: Math.random() < 0.5 ? -1 : 1, d: 0, fade: 0, tips: [], boats: [] };
    if (smash) {
      G.kr.boats = BOATS_.map((q) => ({ k: q.k, x: q.x * -G.kr!.side, z: G.z + q.d, at: q.at }));
      radio('copilot', 'Contacts, dead ahead! Boats, running flat out!', 'What are they running from?');
      announce('Three boats ahead are fleeing something under the water.');
    } else {
      radio('copilot', again ? 'There’s that shadow again!' : 'There’s something under the water!', again ? 'Still going the same way we are.' : 'Look at the size of it! It’s not after us. It’s heading up the line.');
      announce(again ? 'The huge shadow passes under the water ahead again.' : 'A huge shadow with long arms passes under the water ahead of you.');
    }
    tone(38, 52, 3, 'sine', 0.14);
    return;
  }
  const o = G.kr,
    b = o.b,
    pass = o.kind !== 'arrive';
  if (G.boss || (pass && (G.af || G.train)) || G.cave) {
    G.kr = null;
    return;
  }
  /* (it waits where it is while you're off in a dogfight) */
  if (G.af) return;
  o.t += dt;
  b.t += dt;
  for (const s of b.spl ?? []) s.t += dt;
  if (b.spl) b.spl = b.spl.filter((s) => s.t < 3);
  if (o.kind === 'arrive') return waiting(dt, on);
  if (o.t >= o.T) {
    G.kr = null;
    return;
  }
  const k = o.t / o.T,
    z0 = b.z,
    x0 = b.ox;
  if (o.kind === 'shadow') {
    /* across in front of you from one side, then off up the line */
    o.d = k < 0.45 ? mix(185, 84, ease(k / 0.45)) : mix(84, 215, ease((k - 0.45) / 0.55));
    b.ox = o.side * mix(26, -8, ease(k / 0.7)) + Math.sin(o.t * 1.1) * 5;
  } else {
    /* up from behind the boats, under them, and on its way again */
    o.d = o.t < 3.6 ? mix(74, 124, ease(o.t / 3.6)) : o.t < 6.4 ? 124 : mix(124, 215, ease((o.t - 6.4) / 3));
    b.ox = Math.sin(o.t * 0.7) * 4;
    b.hgt = mix(DEEP, 5, ease((o.t - 3) / 1.3) * (1 - ease((o.t - 6.1) / 1.4)));
    b.dv = b.hgt > DEEP + 0.5 ? 'rise' : 'under';
    if (on && o.t >= 3.2 && o.t - dt < 3.2) {
      crunch(0.5, 1.2, 300);
      if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.3);
      for (const [x, z] of [[-16, 0], [15, 8], [0, -14]]) splash(b, wet(b.ox + x, G.z + o.d + z), 1.6);
    }
  }
  /* each stroke: its arms open slowly, then snap shut and it surges ahead */
  const beat = PS.calm ? 0.35 : (o.t / STROKE) % 1,
    open = beat < 0.62 ? ease(beat / 0.62) : 1 - ease((beat - 0.62) / 0.2),
    up = o.kind === 'smash' && b.hgt! > DEEP + 0.5;
  b.swim = up ? undefined : open;
  if (!PS.calm && !up && o.kind === 'shadow') o.d += (beat < 0.62 ? mix(9, -9, beat / 0.62) : mix(-9, 9, ease((beat - 0.62) / 0.38)));
  b.z = G.z + o.d;
  b.d = o.d;
  b.oy = b.hgt!;
  /* (it comes up out of the deep and goes back down into it, always well before the shore) */
  let shore = 0;
  while (shore < 90 && zoneAt(L, b.z + shore) === 'lake') shore += 15;
  o.fade = ease(o.t / 1.2) * ease((o.T - o.t) / 1.3) * ease(shore / 80);
  if (z0 && dt) {
    const face = Math.atan2(-(b.ox - x0) / dt, -Math.max(20, (b.z - z0) / dt)),
      w = Math.atan2(Math.sin(face - (b.yaw ?? 0)), Math.cos(face - (b.yaw ?? 0)));
    b.yaw = (b.yaw ?? 0) + clamp(w, -1.2 * dt, 1.2 * dt);
  } else b.yaw = Math.PI;
  if (on) torpedoes(dt);
  o.tips = [];
  if (o.kind === 'shadow')
    for (const [a, r, t, T] of TIPS) {
      const u = (o.t - t) / T;
      if (u <= 0 || u >= 1) continue;
      const base = wet(b.ox + Math.cos(a) * r, b.z + Math.sin(a) * r),
        up = Math.sin(u * Math.PI),
        way = Math.cos(a) < 0 ? -1 : 1;
      if (o.t - dt < t || (u > 0.93 && u - dt / T <= 0.93)) splash(b, [...base], 0.7);
      o.tips.push({ base, h: up * 17, tip: [base[0] - way * (3 + up * 5), base[1] + up * 13 - (1 - up) * 3, base[2] - 3] });
    }
  else boats(dt, on);
}
/** it doesn't stop for you, but it doesn't leave you alone either: as it goes by, pairs of torpedoes burst up out of the water over its back and
    come at you. Shoot them down or roll as they close in */
const SALVOES = { shadow: [2.4, 5], smash: [4.6, 7.2] };
function torpedoes(dt: number) {
  const o = G.kr!,
    b = o.b,
    due = SALVOES[o.kind as 'shadow' | 'smash'].findIndex((t) => o.t >= t && o.t - dt < t);
  if (due < 0 || o.d < 70) return;
  for (const s of [-1, 1]) {
    const w = wet(b.ox + s * 9, b.z - 6);
    w[1] += 0.4;
    splash(b, [...w], 0.8);
    shootAt(w, s * 4 + (Math.random() - 0.5) * 4, 2.8, 0.8, { rk: true, arc: 7 });
    G.bul[G.bul.length - 1].trp = 1;
  }
  tone(220, 90, 0.5, 'sawtooth', 0.05);
  if (due) return announce('More torpedoes.');
  announce('Torpedoes breaking the surface. Shoot them down, or roll as they reach you.');
  radio('copilot', 'It’s firing on us! Torpedoes!', 'Shoot them down or roll clear.');
}
/** the boats run; an arm rears up over each, and comes down */
function boats(dt: number, on: boolean) {
  const o = G.kr!,
    b = o.b;
  for (const q of o.boats) {
    if (q.hit == null) {
      /* (nearly as fast as you: you slowly catch them up) */
      q.z += (G.v - 5) * dt;
      q.x += Math.sin(o.t * 2.1 + q.at) * 3 * dt;
    } else q.hit += dt;
    const rear = ease((o.t - q.at + 1.5) / 1.1),
      down = clamp((o.t - q.at + 0.25) / 0.25, 0, 1) ** 2,
      back = 1 - ease((o.t - q.at - 0.7) / 0.9);
    if (rear > 0.01 && back > 0.01) {
      const s = Math.sign(q.x - b.ox) || 1,
        base = wet(b.ox + s * 17, b.z + (q.z - b.z) * 0.5),
        over = wet(q.x, q.hit == null ? q.z : (q.z0 ?? q.z));
      if (o.t - q.at + 1.5 < dt) splash(b, [...base], 1);
      o.tips.push({ base, h: (26 - down * 16) * rear * back, tip: [mix(base[0], over[0], rear), over[1] + mix(22, -1, down) * rear * back - (1 - back) * 5, mix(base[2], over[2], rear)] });
    }
    if (q.hit == null && o.t >= q.at) {
      q.hit = 0;
      q.z0 = q.z;
      const w = wet(q.x, q.z);
      splash(b, w, 1.5);
      burst(w, 9);
      crunch(0.45, 0.8, 500);
      if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.2);
      if (on && q === o.boats.at(-1)) {
        radio('copilot', 'It smashed them to pieces!', 'And it’s not stopping. It’s still heading up the line!');
        announce('A giant mechanical octopus came up and smashed the boats. It has gone back under, heading up the line.');
      }
    }
  }
}
/** the end of its sector: there it is, open under the beam */
function arrive() {
  const b = krakenOf(bossLoop(G.sector));
  Object.assign(b, { cleft: 1, hgt: 15, dv: undefined, sky: { t: 5, said: 0, off: 1 }, z: Math.max(G.L.len, G.z) + OFF, yaw: 1 });
  b.d = b.z - G.z;
  for (const g of b.segs) if (g.i < 8) g.out = 0.55;
  G.kr = { b, kind: 'arrive', t: 0, T: 99, side: 0, d: b.d, fade: 0, tips: [], boats: [] };
  radio('base', 'Base to Guard Vector One, there’s a beam coming down from orbit!', 'It’s right ahead of you. Something is calling a satellite in!');
  announce('Ahead, a beam of light from the sky is shining down on the Kraken. It has split open to guide the satellite.');
  tone(180, 260, 2.5, 'sine', 0.08);
}
function waiting(dt: number, on: boolean) {
  const o = G.kr!,
    b = o.b;
  /* (whatever holds you up, it's never nearer than it will be fought: it draws back ahead of you) */
  b.z = Math.max(b.z, G.z + OFF);
  o.d = b.d = b.z - G.z;
  o.fade = ease(o.t / 1.4);
  if (on && o.shut == null && o.t > 1.8 && b.d < OFF + G.v * CLOSE) {
    o.shut = 0;
    radio('copilot', 'It’s seen us!', 'The beam’s gone. It’s closing up. Get ready!');
    announce('The beam cuts out. The Kraken is closing up and turning to face you.');
    tone(240, 50, 1.2, 'sawtooth', 0.09);
  }
  const s = o.shut;
  b.sky!.off = s == null ? 1 - o.fade : clamp(s / 0.7, 0, 1);
  if (s != null) {
    o.shut = s + dt;
    const was = b.cleft!;
    b.cleft = 1 - ease((s - 0.4) / 1.5);
    if (was > 0.02 && b.cleft <= 0.02) crunch(0.5, 0.6, 380);
    /* its arms come down on the water, and it rises to its fighting height */
    const slam = 1 - clamp((s - 1.9) / 0.35, 0, 1) ** 2;
    for (const g of b.segs) if (g.i < 8) g.out = 0.55 * slam;
    if (s >= 2.2 && s - dt < 2.2) {
      crunch(0.6, 1, 320);
      if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.3);
      for (let i = 0; i < 6; i++) splash(b, [X(b.z) + b.ox + Math.cos(i * 1.047) * 40, Y(b.z) + WATER, b.z + Math.sin(i * 1.047) * 40], 1.1);
    }
  }
  b.hgt = mix(15, HOVER, s == null ? 0 : ease((s - 0.6) / 2.4)) + (PS.calm || s != null ? 0 : Math.sin(o.t * 0.8) * 1.5);
  /* (the height it's fought at is over the water where you'll be) */
  b.oy = Y(G.z) + b.hgt - Y(b.z);
  const face = Math.atan(dX(G.z));
  b.yaw = mix(face + 1, face, s == null ? 0 : ease((s - 0.3) / 2.2));
}
