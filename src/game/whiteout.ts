/* The Whiteout: the yeti the Ice caves were hiding. It's frozen into a block of ice at the far end of the lake as you come out over it; its eyes light,
   and it breaks out. In the fight it stalks round the lake, its hips going one way and its body turning to you. It throws boulders of ice, sweeps its
   spinning guns across you, sends missiles up out of its hump, sets its four arms whirling to fling shards, and pounds the lake until ice bursts up
   at you. Worn down, it whips up a blizzard and hides in it, with only its eyes showing (its shots always show). With its weapons gone it breathes ice. */
import { telling } from './story';
import { H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { spdOf } from '../level/rules';
import { groundAt, X, Y } from '../level/track';
import { popText } from '../render/fx';
import { S as PS } from '../settings';
import { G } from '../state';
import type { AirFight, Boss, BossSeg, Bullet } from '../types';
import { radio } from '../ui/radio';
import { armsOf, BDEF, bossLoop, look } from './bossShape';
import { heft, OUT_AT, stance, STRIDE, turnWheels, UP } from './whiteoutShape';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  ease = (u: number) => {
    const k = clamp(u, 0, 1);
    return k * k * (3 - 2 * k);
  },
  RANGE = 95,
  WALK = 13,
  /** how far on past the end of the rail it waits, how long you see it for, and how far through that it breaks out */
  OFF = 205,
  SEEN = 6.5,
  /** the pound: when its fists land, and when it's done; a blizzard: how long, and how long between them */
  HITS = 1.1,
  POUND = 2.1,
  BLOW = 8,
  CALM = 17;

/* ---------- its entrance ---------- */
export function stepWhite(dt: number, on: boolean) {
  const v = spdOf(G.sector),
    end = G.L.len;
  if (!G.wid) {
    if (!on || G.z < end - v * SEEN) return;
    const def = BDEF.whiteout,
      loop = bossLoop(G.sector),
      left = (end - G.z) / v;
    G.wid = {
      b: {
        kind: 'whiteout', def, loop, S: Math.min(1.45, 1 + 0.15 * loop) * (def.sz ?? 1), phase: 'in', t: 0, d: 0, z: 0, ox: 0, oy: 0, bank: 0, lg: 0, open: 0, rot: 0, rot2: 0, fireT: 9, minT: 9, wasOpen: false, dieT: 0,
        nextBoom: 0, emit: 0,
        segs: Array.from({ length: armsOf('whiteout', loop) }, (_, i): BossSeg => ({ seg: 1, i, a: 0, hp: 1, hit: 0, sx: null })),
        core: { core: 1, hp: 1, max: 1, hit: 0, sx: null },
        total: 1, yaw: 0, mv: [0, 0], hgt: UP, wake: 0,
      } as unknown as Boss,
      t: 0, z0: left > 3 ? G.z : G.z - v * 4, side: 1,
    };
    for (const e of G.en) if (e.type !== 'pu') e.life = 99;
  }
  const o = G.wid,
    b = o.b,
    z = Math.max(end, G.z) + OFF,
    was = b.wake ?? 0,
    u = (b.wake = clamp((G.z - o.z0) / Math.max(1, end - v * 0.5 - o.z0), 0, 1));
  o.t += dt;
  b.t += dt;
  b.at = [X(z), z];
  b.z = z;
  b.ox = 0;
  b.d = z - G.z;
  b.yaw = Math.atan2(X(z) - X(G.z), z - G.z);
  b.hips = b.yaw;
  b.oy = Y(end) + groundAt(end) + UP * (b.S || 1) - Y(z);
  /* its jaws open as it breaks out */
  b.open = u < OUT_AT ? 0 : Math.sin(Math.min(1, (u - OUT_AT) / (1 - OUT_AT)) * Math.PI);
  if (was < 0.22 && u >= 0.22) {
    radio('copilot', 'There’s something in that ice.', 'Is it me, or did it just open its eyes?');
    if (telling(13)) radio('copilot', 'That’s not one of theirs. Somebody built it to fight the Chitin.', 'And now they’ve turned it on us.', 'story');
    announce('A frozen lake. At its far end, inside a huge block of ice, a row of eyes lights up.');
    tone(40, 34, 2.4, 'sine', 0.16);
  }
  if (was < OUT_AT && u >= OUT_AT) {
    crunch(1, 2, 600);
    tone(300, 60, 1.6, 'sawtooth', 0.14);
    tone(70, 28, 1.4, 'sine', 0.2);
    if (!PS.calm) G.shake = Math.max(G.shake, 0.5);
    announce('It breaks out of the ice: a towering mech built like a yeti with four arms.');
  }
}

/* ---------- the fight ---------- */
/** where it goes; returns the height of its middle over the ice */
export function whiteMove(b: Boss, f: AirFight, dt: number): number {
  const at = b.at!,
    S = b.S || 1,
    y = b.yaw ?? 0,
    v = (b.mv ??= [0, 0]),
    still = b.phase !== 'fight',
    hid = (b.bzK ?? 0) > 0.5,
    pound = b.pnd != null;
  if (b.phase === 'die') {
    /* (down it goes, through the ice) */
    b.pitch = (b.pitch ?? 0) + (-0.35 - (b.pitch ?? 0)) * Math.min(1, dt * 1.5);
    b.hgt = (b.hgt ?? UP) - 17 * dt;
    return b.hgt * S;
  }
  b.wake = Math.min(1, (b.wake ?? 1) + dt);
  if (!b.goal || Math.hypot(b.goal[0] - at[0], b.goal[1] - at[1]) < 18) {
    const a = Math.random() * 6.283,
      r = Math.sqrt(Math.random()) * RANGE;
    b.goal = [f.c[0] + Math.sin(a) * r, f.c[2] + Math.cos(a) * r];
  }
  b.hips ??= y;
  const off = wrap(Math.atan2(at[0] - b.goal[0], at[1] - b.goal[1]) - b.hips),
    top = still || pound ? 0 : WALK * (hid ? 1.9 : 1) * (Math.abs(off) > 1 ? 0.4 : 1);
  v[0] += clamp(top - v[0], -26 * dt, 12 * dt);
  v[1] += v[0] * dt;
  if (top) b.hips = wrap(b.hips + clamp(off, -0.7 * dt, 0.7 * dt));
  b.at = [at[0] - Math.sin(b.hips) * v[0] * dt, at[1] - Math.cos(b.hips) * v[0] * dt];
  if (!still) b.yaw = wrap(y + clamp(wrap(Math.atan2(at[0] - f.p[0], at[1] - f.p[2]) - y), -0.6 * dt, 0.6 * dt));
  /* it rears back before it pounds, then comes down on its fists */
  const p = b.pnd ?? 0,
    lean = !pound ? 0 : p < HITS ? 0.2 * ease(p / 0.7) - 0.62 * ease((p - 0.85) / (HITS - 0.85)) : -0.42 * (1 - ease((p - HITS) / (POUND - HITS))),
    e = Math.min(1, dt * (pound ? 16 : 5));
  b.pitch = (b.pitch ?? 0) + (lean - (b.pitch ?? 0)) * e;
  const dip = heft(b, PS.calm || pound ? 0 : Math.min(1, v[0] / WALK), Math.min(1, dt * 8));
  /* each foot comes down hard */
  const was = stance((v[1] - v[0] * dt) / STRIDE);
  if (!still && was && !stance(v[1] / STRIDE)) {
    tone(50, 24, 0.34, 'sine', 0.11);
    if (!PS.calm && b.d < 110) G.shake = Math.max(G.shake ?? 0, 0.08);
  }
  b.hgt = UP - (lean < 0 ? -lean * 16 : 0) - dip;
  return b.hgt * S;
}

export function whiteAim(b: Boss, dt: number) {
  turnWheels(b, dt, PS.calm);
  const armed = b.segs.filter((g) => !g.gone).length;
  for (const c of b.crk ?? []) c.t += dt;
  /* the pound */
  if (b.pnd != null) {
    const was = b.pnd;
    b.pnd += dt;
    if (was < HITS && b.pnd >= HITS) {
      const at = b.at!,
        f = G.af,
        p = f ? [f.p[0], f.p[2]] : [X(G.z), G.z],
        [dx, dz] = [p[0] - at[0], p[1] - at[1]],
        d = Math.hypot(dx, dz) || 1,
        crk = (b.crk ??= []);
      /* cracks run out over the lake to where you are, and ice bursts up along them */
      for (let i = 0; i < 4; i++) {
        const k = (22 + ((d - 60) * i) / 3) / d;
        crk.push({ x: at[0] + dx * k + (i % 2 ? 9 : -9), z: at[1] + dz * k, t: -i * 0.16, a: Math.random() * 6 });
        for (let j = 0; j < 2; j++) (b.rip ??= []).push({ at: b.t + 0.25 + i * 0.22 + j * 0.1, i: -2, k: crk.length - 1, sp: (j ? 1 : -1) * (3 + i * 2.5) });
      }
      while (crk.length > 16) {
        crk.shift();
        for (const q of b.rip ?? []) if (q.i === -2) q.k--;
      }
      crunch(1, 1.3, 380);
      tone(64, 24, 0.9, 'sine', 0.28);
      if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.45);
    }
    if (b.pnd > POUND) b.pnd = undefined;
  }
  /* the blizzard */
  b.bzT = (b.bzT ?? 4) - (armed <= 4 ? dt : 0);
  if (b.bzT <= 0) {
    b.blow = !b.blow;
    b.bzT = b.blow ? BLOW : CALM;
    b.goal = undefined;
    if (b.blow) {
      popText(W / 2, H * 0.22, 'It’s gone into the blizzard!', look.core, 2.2);
      announce(`${look.name} whips up a blizzard and hides in it. Look for its eyes, and shoot them.`);
      if (!b.bzS) radio('copilot', 'I’ve lost it! Wait. Its eyes!', 'You can still see its eyes in there. Shoot for those!');
      b.bzS = 1;
      tone(240, 900, 1.8, 'sine', 0.06);
    }
  }
  b.bzK = clamp((b.bzK ?? 0) + (b.blow ? dt / 1.4 : -dt / 1.2), 0, 1);
}

export function whiteFire(b: Boss, alive: BossSeg[], bare: boolean) {
  const rip = (b.rip ??= []),
    has = (i: number) => alive.some((g) => g.i === i),
    dir = Math.random() < 0.5 ? -1 : 1,
    pound = () => {
      b.pnd = 0;
      b.fireT = Math.max(b.fireT, 2.6);
      tone(80, 200, 0.8, 'sawtooth', 0.07);
      if (!b.pnS) radio('copilot', 'It’s going to hit the lake!', 'Ice is coming up at us. Get moving, or roll!');
      b.pnS = 1;
    };
  if (bare) {
    /* a breath of ice swept across you, a wide fan of it, then the lake again */
    const n = b.emit++ % 3;
    if (n === 2) return pound();
    for (let k = 0; k < 11; k++) rip.push({ at: b.t + 0.3 + (n ? 0 : k * 0.11), i: -1, k, sp: dir * (k - 5) * (n ? 3.6 : 2.2) });
    b.fireT *= 0.7;
    return;
  }
  const turns: (() => boolean)[] = [
    /* a boulder from each cannon arm, one after the other */
    () => [0, 1].filter(has).map((i, j) => [0, 1].map((k) => rip.push({ at: b.t + 0.4 + j * 0.45 + k * 0.9, i, k, sp: k * dir * 5 }))).length > 0,
    /* the spinning guns, from opposite sides */
    () => [2, 3].filter(has).map((i, j) => {
      for (let k = 0; k < 12; k++) rip.push({ at: b.t + 0.35 + k * 0.08, i, k, sp: (j ? -dir : dir) * (k - 5.5) * 1.9 });
    }).length > 0,
    () => [4, 5].filter(has).map((i, j) => {
      for (let k = 0; k < 4; k++) rip.push({ at: b.t + 0.3 + j * 0.4 + k * 0.18, i, k, sp: (Math.random() - 0.5) * 18 });
    }).length > 0,
    () => {
      pound();
      return true;
    },
    /* the windmill: shards flung off whatever arms it has */
    () => {
      const arms = [0, 1, 2, 3].filter(has);
      if (!arms.length) return false;
      b.mil = 2.6;
      tone(120, 420, 1.2, 'sawtooth', 0.05);
      for (let k = 0; k < 8; k++) rip.push({ at: b.t + 0.8 + k * 0.2, i: arms[k % arms.length], k: 100 + k, sp: (Math.random() - 0.5) * 16 });
      return true;
    },
  ];
  for (let j = 0; j < turns.length; j++) if (turns[b.emit++ % turns.length]()) break;
  b.fireT *= 0.85;
}

/** what it throws is ice: boulders, and shards */
export function whiteShot(q: { i: number; k: number }, s: Bullet | undefined) {
  if (!s || (q.i > 1 && q.k < 100)) return;
  const big = q.i >= 0 && q.k < 100;
  Object.assign(s, { ice: big ? 1 : 2, hp: big ? 3 : 1 });
}
