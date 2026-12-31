/* The Hive Queen. She comes out from among her towers at the far end of the city, walking to where the way ends, and rears up. In the
   fight she stalks round on six legs, always turning to you: her pincers throw clutches of eggs, her spine guns spit, her crown
   fires in volleys, the flaps down her back open to rain barbs and the lamp on her tail sends seekers. The sac she carries is all she
   has at the end, and it never stops. */
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { spdOf } from '../level/rules';
import { dX, groundAt, X, Y } from '../level/track';
import { G } from '../state';
import type { AirFight, Boss, BossSeg, Bullet } from '../types';
import { radio } from '../ui/radio';
import { armsOf, BDEF, bossLoop } from './bossShape';
import { FLAPS, FLARE_AT, isCrest, isGreat, isNest, isSpine, TAIL, UP } from './hiveQueenShape';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  ease = (t: number) => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t)),
  RANGE = 90,
  WALK = 15,
  /** how far on past the end of the rail she's fought, how long you see her for, and how far she has to come */
  OFF = 215,
  SEEN = 13,
  SIDE = 105,
  BACK = 135;

/* ---------- her entrance ---------- */
export function stepQueen(dt: number, on: boolean) {
  const v = spdOf(G.sector),
    end = G.L.len;
  if (!G.wid) {
    if (!on || G.z < end - v * SEEN) return;
    const def = BDEF.hivequeen,
      loop = bossLoop(G.sector),
      left = (end - G.z) / v;
    G.wid = {
      b: {
        kind: 'hivequeen', def, loop, S: Math.min(1.45, 1 + 0.15 * loop) * (def.sz ?? 1), phase: 'in', t: 0, d: 0, z: 0, ox: 0, oy: 0, bank: 0, lg: 0, open: 0, rot: 0, rot2: 0, fireT: 9, minT: 9, wasOpen: false, dieT: 0,
        nextBoom: 0, emit: 0,
        segs: Array.from({ length: armsOf('hivequeen', loop) }, (_, i): BossSeg => ({ seg: 1, i, a: 0, hp: 1, hit: 0, sx: null })),
        core: { core: 1, hp: 1, max: 1, hit: 0, sx: null },
        total: 1, yaw: 0, mv: [0, 0], hgt: UP, wake: 0,
      } as unknown as Boss,
      t: 0, z0: left > 6 ? G.z : G.z - v * 7, side: Math.random() < 0.5 ? -1 : 1,
    };
    if (left > 6) {
      radio('copilot', 'One of those towers just moved.', 'That’s not a tower. That’s HER.');
      announce('Far ahead, something as tall as the towers walks out from among them on six legs. The Hive Queen.');
      tone(50, 34, 2, 'sine', 0.13);
    }
  }
  const o = G.wid,
    b = o.b,
    z1 = Math.max(end, G.z) + OFF,
    was = b.at,
    u0 = b.wake ?? 0,
    u = (b.wake = clamp((G.z - o.z0) / Math.max(1, end - v * 0.5 - o.z0), 0, 1)),
    far = 1 - Math.min(1, u / FLARE_AT);
  o.t += dt;
  b.t += dt;
  b.at = [X(z1) + o.side * SIDE * far, z1 + BACK * far];
  const you = Math.atan(dX(G.z)),
    d = was ? Math.hypot(b.at[0] - was[0], b.at[1] - was[1]) : 0,
    go = was && d > 1e-3 ? Math.atan2(was[0] - b.at[0], was[1] - b.at[1]) : Math.atan2(o.side * SIDE, BACK);
  (b.mv ??= [0, 0])[1] += Math.min(d, 60 * dt);
  b.hips = go;
  const want = wrap(go + wrap(you - go) * ease((u - 0.6) / 0.22));
  b.yaw = was ? wrap((b.yaw ?? 0) + clamp(wrap(want - (b.yaw ?? 0)), -0.9 * dt, 0.9 * dt)) : go;
  b.hgt = UP;
  b.z = b.at[1];
  b.ox = b.at[0] - X(b.z);
  b.d = b.z - G.z;
  b.oy = Y(Math.min(end, z1)) + groundAt(end) + UP * (b.S || 1) - Y(b.z);
  b.open = u < FLARE_AT ? 0 : Math.sin(Math.min(1, (u - FLARE_AT) / (1 - FLARE_AT)) * Math.PI);
  if (u0 < FLARE_AT && u >= FLARE_AT) {
    tone(1300, 240, 1.5, 'sawtooth', 0.1);
    tone(120, 50, 1.4, 'sawtooth', 0.12);
    crunch(0.5, 1.2, 500);
    announce('She opens her crown and screams.');
  }
}

/* ---------- the fight ---------- */
/** where she goes; returns the height of her middle over the ground */
export function queenMove(b: Boss, f: AirFight, dt: number): number {
  const at = b.at!,
    S = b.S || 1,
    y = b.yaw ?? 0,
    v = (b.mv ??= [0, 0]),
    still = b.phase !== 'fight';
  b.wake = 1;
  if (b.phase === 'die') {
    /* (her legs go, and she comes down on them) */
    b.low = Math.min(1, (b.low ?? 0) + dt * 0.75);
    return UP * S;
  }
  if (!b.goal || Math.hypot(b.goal[0] - at[0], b.goal[1] - at[1]) < 18) {
    const a = Math.random() * 6.283,
      r = Math.sqrt(Math.random()) * RANGE;
    b.goal = [f.c[0] + Math.sin(a) * r, f.c[2] + Math.cos(a) * r];
  }
  b.hips ??= y;
  const off = wrap(Math.atan2(at[0] - b.goal[0], at[1] - b.goal[1]) - b.hips),
    /* (she plants her feet while she's rearing up) */
    top = still || (b.open ?? 0) > 0.5 && b.segs.some((g) => !g.gone) ? 0 : WALK * (Math.abs(off) > 1 ? 0.4 : 1);
  v[0] += clamp(top - v[0], -26 * dt, 12 * dt);
  v[1] += v[0] * dt;
  if (top) b.hips = wrap(b.hips + clamp(off, -0.8 * dt, 0.8 * dt));
  b.at = [at[0] - Math.sin(b.hips) * v[0] * dt, at[1] - Math.cos(b.hips) * v[0] * dt];
  if (!still) b.yaw = wrap(y + clamp(wrap(Math.atan2(at[0] - f.p[0], at[1] - f.p[2]) - y), -0.7 * dt, 0.7 * dt));
  b.hgt = UP;
  return UP * S;
}
export function queenFire(b: Boss, alive: BossSeg[], bare: boolean) {
  const rip = (b.rip ??= []),
    has = (i: number) => alive.some((g) => g.i === i),
    dir = Math.random() < 0.5 ? -1 : 1,
    /* eggs straight out of the sac, thrown high all round you */
    brood = (n: number) => {
      for (let k = 0; k < n; k++) rip.push({ at: b.t + 0.4 + k * 0.17, i: -2, k, sp: k % 3 ? (Math.random() - 0.5) * 44 : (Math.random() - 0.5) * 6 });
      tone(90, 180, 0.8, 'sine', 0.12);
    };
  if (bare) {
    if (b.emit++ % 2) brood(7);
    else for (let k = 0; k < 13; k++) rip.push({ at: b.t + 0.3 + k * 0.1, i: -1, k, sp: dir * (k - 6) * 2.2 });
    b.fireT *= 0.7;
    return;
  }
  const turns: (() => boolean)[] = [
    /* each pincer draws back and throws a clutch of eggs */
    () => [0, 1].filter(has).map((i, j) => {
      const at = 0.65 + j * 0.7;
      (b.thw ??= []).push({ at: b.t + at - 0.65, i });
      for (let k = 0; k < 3; k++) rip.push({ at: b.t + at + k * 0.07, i, k, sp: (k - 1) * 11 * dir });
    }).length > 0,
    () => [2, 3].filter(has).map((i, j) => {
      for (let k = 0; k < 12; k++) rip.push({ at: b.t + 0.35 + k * 0.08, i, k, sp: (j ? -dir : dir) * (k - 5.5) * 1.9 });
    }).length > 0,
    /* the egg launchers on her flanks lob five each, high, to come down round you */
    () => [8, 9].filter(has).map((i, j) => {
      b.segs[i].lock = b.t + 1.6;
      for (let k = 0; k < 5; k++) rip.push({ at: b.t + 0.4 + j * 0.35 + k * 0.16, i, k, sp: k ? (Math.random() - 0.5) * 40 : 0 });
    }).length > 0,
    /* the flaps down her back swing up and let a barb go each, high, to come down round you (gaps between them) */
    () => {
      b.flpT = b.t + 0.5 + FLAPS * 0.13 + 0.7;
      for (let k = 0; k < FLAPS; k++) rip.push({ at: b.t + 0.6 + k * 0.13, i: -3, k, sp: (k - 3.5) * 10 * dir });
      tone(160, 420, 0.5, 'sawtooth', 0.07);
      if (!b.told?.includes('flaps')) {
        (b.told ??= []).push('flaps');
        radio('copilot', 'Her back’s opening up!', 'Barbs, coming down on us! Slip between them!');
      }
      return true;
    },
    /* the spine guns on her knees fire in from both sides, and cross */
    () => [10, 11].filter(has).map((i, j) => {
      const s = j ? -1 : 1;
      for (let k = 0; k < 11; k++) rip.push({ at: b.t + 0.4 + k * 0.1 + j * 0.05, i, k, sp: s * (20 - k * 2.8) });
    }).length > 0,
    () => [4, 5, 6].filter(has).map((i, j) => {
      for (let k = 0; k < 3; k++) rip.push({ at: b.t + 0.4 + j * 0.28 + k * 0.1, i, k, sp: (i - 5) * 9 + (k - 1) * 7 });
    }).length > 0,
    () => {
      if (!has(TAIL)) return false;
      for (let k = 0; k < 2; k++) rip.push({ at: b.t + 0.5 + k * 0.5, i: TAIL, k, sp: 0 });
      return true;
    },
    () => {
      brood(4);
      if (!b.pnS) radio('copilot', 'She’s throwing eggs! They’re hatching in the air!', 'Shoot them, or keep moving!');
      b.pnS = 1;
      return true;
    },
  ];
  for (let j = 0; j < turns.length; j++) if (turns[b.emit++ % turns.length]()) break;
  b.fireT *= 0.85;
}
/** her pincers start their throw when it's their turn */
export function queenThrow(b: Boss) {
  for (const q of b.thw ?? []) if (b.t >= q.at) (b.thr ??= [0, 0])[q.i] = 0.01;
  b.thw = b.thw?.filter((q) => b.t < q.at);
}
/** what she throws: eggs you can shoot, or spines */
export function queenShot(q: { i: number; k: number }, s: Bullet | undefined) {
  if (!s) return;
  if (q.i === -2 || isGreat(q.i) || isNest(q.i)) Object.assign(s, { egg: 1, hp: 1 });
  else if (isCrest(q.i) || isSpine(q.i) || q.i === -3) Object.assign(s, { egg: 2 });
}
