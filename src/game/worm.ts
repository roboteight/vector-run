/* The Devourer: a worm as long as five football pitches. All the way across the Dune sea it hunts you, a ridge of sand giving away where it is: seen
   far off first, then swimming beside you, then arching right over the track, then waiting ahead with its jaws open. Break its rings and they stay
   broken. At the end the ridge runs on ahead and it rears up to be fought: from its hole it spits rock and spines, then throws itself over you and
   comes up somewhere else. It always goes off on the side it's next seen on. */
import { mark } from './goals';
import { H, W } from '../config';
import { crunch, howl, tone } from '../audio/sfx';
import { announce } from '../dom';
import { dune, WORM_T, type WormKind } from '../level/dunes';
import { dX, groundAt, X, Y } from '../level/track';
import { boom, popText } from '../render/fx';
import { S as PS } from '../settings';
import { G } from '../state';
import type { AirFight, Boss, BossSeg, Target, V3 } from '../types';
import { runOn } from './passage';
import { burstRing, stepGore } from './gore';
import { radio } from '../ui/radio';
import { rollNow } from '../ui/rollWarn';
import { airVel } from './airfight';
import { makeThief } from './carrierShape';
import { bossHits, look } from './bossShape';
import { hurt, shootAt } from './combat';
import { isUnit } from './fliers';
import { along, headUp, lead, MID, mouth, newWorm, rear, ringUp, SEGS, type Worm } from './wormShape';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  ease = (t: number) => t * t * (3 - 2 * t),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** how far under the sand it runs */
const UNDER = -24;
/** rail: the sand's height anywhere */
const sand = (x: number, z: number) => Y(z) + groundAt(z) + dune(x - X(z), z);
/** which rings can be broken in each of its attacks */
const OPENS: Record<WormKind, number[]> = { far: [], swim: [0, 1], leap: [2, 3], maw: [] };
/** seconds into the leap that it bursts out, and that its head takes to go over; how wide and high its arch is */
const OUT = 2.2,
  OVER = 4,
  SPAN = 88,
  PEAK = 104;
/** the end: seconds for the ridge to run on ahead, to rear up, and to hold still while you close on it; how far off it stands */
const RUN = 2.2,
  RISE = 2.4,
  SIT = 0.9,
  OFF = 245;

/** on the rail */
export const wormT = (): Target[] => (G.wrm ? G.wrm.tg : []);
function ringHp() {
  return Math.max(4, Math.round(bossHits('devourer', G.sector)[0] * 0.55));
}
function call(kind: WormKind | 'arrive') {
  const o = G.wrm!,
    where = o.side < 0 ? 'left' : 'right';
  if (kind === 'far') {
    radio('copilot', 'The sand is moving.', 'Something’s under it. Something huge!');
    announce('Far ahead a giant worm swims across the dunes in long humps.');
  } else if (kind === 'swim') {
    radio('copilot', `It’s coming alongside, on the ${where}!`, 'Shoot the glowing rings on its flank!');
    announce(`The worm surfaces beside you on the ${where}, throwing rocks. Shoot the two glowing rings.`);
  } else if (kind === 'leap') {
    radio('copilot', 'It’s going for that barge!', 'It’s going to come right over us. Hit the rings on its belly!');
    announce(`The worm is about to burst out of the sand on the ${where} and arch over you. Shoot the glowing rings on its belly.`);
  } else if (kind === 'maw') {
    radio('copilot', 'It’s dropped behind us!', 'It’s right underneath. Hold on!');
    announce('The worm is underneath you.');
  } else {
    radio('copilot', 'It’s gone on ahead.', 'This is it. It’s done running!');
    announce('The ridge of sand races on ahead of you, and the worm rears up to fight.');
  }
  tone(46, 62, 2.6, 'sawtooth', 0.1);
  if (kind !== 'far') howl();
}
function begin(kind: WormKind | 'arrive') {
  const o = G.wrm!;
  o.kind = kind;
  o.t = 0;
  o.go = 0;
  o.fire = 2;
  o.from = [o.rx, o.d, o.h];
  o.hole = undefined;
  o.told = 0;
  const off = (G.wormOff ??= []);
  o.tg = kind === 'arrive' ? [] : OPENS[kind].filter((i) => !off.includes(i)).map((i) => ({ wm: 1 as const, i, hp: ringHp(), hit: 0, sx: null }) as Target);
  /* (whatever's still in the air breaks off: nothing between you and its entrance) */
  if (kind === 'arrive') for (const e of G.en) if (isUnit(e.type) || e.type === 'raider') e.life = 99;
  if (kind === 'maw') o.tg = [{ wm: 1 as const, i: -1, hp: Math.round(ringHp() * 1.7), hit: 0, sx: null } as Target];
  call(kind);
}
/** the ground shakes harder the nearer it breaks out */
function burst(at: V3, big = 1) {
  crunch(0.5 * big, 0.9, 380);
  tone(70, 26, 0.9, 'sine', 0.18 * big);
  if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.3 * big);
  (G.wrm?.puffs ?? G.boss?.puffs ?? []).push({ p: at, t: 0 });
}
const rock = (p: V3, sp: number, T: number, arc: number) => shootAt(p, sp, T, 0.8, { rk: true, arc });

/** what happens around it: down on the desert asteroid after the carrier, and at the far end it climbs away into space */
function story() {
  const L = G.L;
  if (!L.said && G.z > G.v * 0.6 && G.z < G.v * 9) {
    L.said = 1;
    radio('copilot', 'There it goes, over the dunes!', 'A whole desert on an asteroid. No Base, no Guard. Just us, and that carrier with our key.');
    announce('You’re down on a huge asteroid covered in sand, the Dune sea, far out of radio range. Far ahead, the carrier with the firing key is getting away over the dunes.');
  }
  const c = L.bore;
  if (c && !L.bored && G.z > c[0] - G.v * 3 && G.z < c[1]) {
    L.bored = 1;
    radio('copilot', 'That hole. The worm dug that!', 'Straight through the dune. It’s the only way on. Let’s hope it’s not coming back.');
    announce('Ahead is a tunnel the worm has bored through a great dune.');
  }
  /* (it's away over the dunes as you come down after it) */
  runOn(9);
  const u = G.cv;
  if (u && L.said === 2) {
    const zc = G.z + 400 + u.t * 45;
    u.p = [X(zc), Y(zc) + 45 + 11 * u.t ** 2, zc];
    if (u.t > 6.5 || G.z > L.len - G.v) G.cv = null;
  }
  const z = L.len - G.v * 10;
  if ((L.said ?? 0) < 2 && G.z > z && G.z < L.len - G.v * 5 && !G.cv) {
    L.said = 2;
    const zc = G.z + 400;
    /* (nose up and climbing: carried on up below) */
    G.cv = { ...makeThief([X(zc), Y(zc) + 45, zc], Math.atan(dX(zc))), tilt: -0.3 };
    tone(60, 240, 3, 'sawtooth', 0.08);
    radio('copilot', 'There’s the carrier! It’s climbing!', 'It’s heading for space. We’re not losing it now. Stay on it!');
    announce('Far ahead the enemy carrier points its nose up and climbs for space.');
  }
}

export function stepWorm(dt: number, on: boolean) {
  const list = G.L.worms;
  if (!list) return;
  if (G.boss || G.af || G.cave) {
    G.wrm = null;
    return;
  }
  let o = G.wrm;
  stepGore(o?.w ?? null, o?.tg);
  if (!o) {
    if (on) story();
    if (!on || G.z < list[0].z || G.z > G.L.len + 200) return;
    /* (first seen far off; or, started from a checkpoint, already keeping pace with you) */
    const first = G.z < list[0].z + G.v * 2,
      side = Math.random() < 0.5 ? -1 : 1,
      d = first ? 430 : 170,
      z = G.z + d,
      x = X(z) + side * (first ? 330 : 90);
    o = G.wrm = { w: newWorm([x, sand(x, z) + UNDER, z], sand), kind: 'ridge', t: 0, side, rx: x - X(z), d, h: UNDER, go: 0, fire: 2, tg: [], puffs: [] };
  }
  if (!dt) return;
  const next = list.find((q) => !q.done && G.z >= q.z && G.z < q.z + G.v * 3);
  if (o.kind === 'ridge' && next && on) {
    next.done = 1;
    begin(next.kind);
  }
  if (on) story();
  o.t += dt;
  for (const g of o.tg) g.hit = Math.max(0, g.hit - dt);
  for (const p of o.puffs) p.t += dt;
  o.puffs = o.puffs.filter((p) => p.t < 1.8);
  const was = headUpR(o.w);
  if (o.kind === 'ridge') glide(o.side * 88 + Math.sin(o.t * 0.7) * 10, 165, UNDER, dt);
  else if (o.kind === 'far') {
    const k = clamp(o.t / WORM_T.far, 0, 1);
    o.go += Math.hypot(660 / WORM_T.far, G.v) * dt;
    o.rx = o.side * (330 - 660 * k);
    o.d = 430 - 50 * k;
    o.h = -6 + 46 * (0.5 - 0.5 * Math.cos((o.go / 185) * 6.283)) - 30 * ease(clamp((k - 0.9) * 10, 0, 1));
    head();
    if (k >= 1) {
      o.side = -o.side;
      end('It’s gone under.', `Watch that ridge of sand on the ${o.side < 0 ? 'left' : 'right'}. That’s it, and it’s turning after us!`);
    }
  } else if (o.kind === 'swim') swim(o, dt, on);
  else if (o.kind === 'leap') leap(o, dt, on);
  else if (o.kind === 'maw') maw(o, dt, on);
  else arriving(o, dt);
  if (G.wrm) wreckage(o.w, dt);
  if (G.wrm && headUpR(o.w) !== was && o.kind !== 'far') burst([...o.w.sp[0]], was ? 0.6 : 1);
  if (!PS.calm && o.kind === 'ridge') G.shake = Math.max(G.shake ?? 0, 0.02);
}
/** nothing in the sand stands in its way: whatever its body reaches is thrown aside and goes down */
function wreckage(w: Worm, dt: number) {
  for (const q of G.L.sand ?? []) {
    if (q.t != null) {
      q.t += dt;
      continue;
    }
    if (q.z < G.z - 60 || q.z > G.z + 520) continue;
    const x = X(q.z) + q.x,
      out = q.k === 'wreck' ? 30 * q.s : 0;
    for (let i = 0; i < w.sp.length; i += 2) {
      const p = w.sp[i],
        dx = p[0] - x,
        dz = p[2] - q.z;
      /* (deep down it passes underneath; and it can arch clean over the top) */
      if (p[1] < w.g(p[0], p[2]) - 22 || p[1] > w.g(p[0], p[2]) + 62 * q.s) continue;
      const near = q.k === 'wreck' ? Math.hypot(dx, dz) < out + 10 : Math.abs(dz) < 36 * q.s + 10 && Math.abs(Math.abs(dx) - 26 * q.s) < 18;
      if (!near) continue;
      q.t = 0;
      q.go = dx > 0 ? -1 : 1;
      burst([x, w.g(x, q.z), q.z], 0.7);
      break;
    }
  }
}
const headUpR = (w: Worm) => w.sp[0][1] > w.g(w.sp[0][0], w.sp[0][2]);
/** its head where rx, d and h say */
function head() {
  const o = G.wrm!,
    z = G.z + o.d,
    x = X(z) + o.rx;
  lead(o.w, [x, sand(x, z) + o.h, z]);
}
/** ease its head over to a place beside the track, keeping pace with you */
function glide(x: number, d: number, h: number, dt: number, k = 1.4) {
  const o = G.wrm!,
    e = Math.min(1, dt * k);
  o.rx += clamp((x - o.rx) * e, -150 * dt, 150 * dt);
  o.d += clamp((d - o.d) * e, -110 * dt, 150 * dt);
  o.h += (h - o.h) * Math.min(1, dt * 3);
  head();
}
/** back under the sand, to keep pace with you until next time */
function end(a: string, b: string) {
  const o = G.wrm!;
  o.kind = 'ridge';
  o.t = 0;
  o.tg = [];
  o.w.jaw = 0;
  radio('copilot', a, b);
}
type Rail = NonNullable<typeof G.wrm>;
/** alongside you, in and out of the sand, throwing rocks: until both its rings are gone, or its time is up */
function swim(o: Rail, dt: number, on: boolean) {
  const T = WORM_T.swim,
    done = o.t > T - 1.6 || (o.t > 4 && !o.tg.some((g) => !g.gone));
  if (done && !o.told) {
    o.told = 1;
    o.t = Math.max(o.t, T - 1.6);
    if (!o.tg.some((g) => !g.gone)) popText(W / 2, H * 0.22, 'It’s hurt!', look.core, 1.6);
  }
  o.go += G.v * dt;
  const out = o.told ? 1 : 0;
  glide(o.side * (56 + out * 50), 145 + Math.sin(o.t * 0.6) * 14, out ? UNDER : 6 + 17 * (0.5 - 0.5 * Math.cos((o.go / 150) * 6.283)), dt, 1.8);
  o.w.jaw = 0.35 + 0.3 * Math.sin(o.t * 2);
  if (o.t > T) return end('It’s gone under again.', 'Still with us. It’s not finished!');
  o.fire -= dt;
  if (on && !out && o.t > 2 && o.fire <= 0) {
    /* (two rocks from its jaws, or a spray off its back: one at you, one wide) */
    o.fire = 1.7;
    const p = mouth(o.w);
    rock(p, 0, 2, 5);
    rock(p, (Math.random() < 0.5 ? -1 : 1) * 9, 2.3, 7);
    tone(120, 60, 0.3, 'sawtooth', 0.06);
  }
}
/** it runs ahead, bursts out under a barge, and goes right over the track and down the other side: you fly under it */
function leap(o: Rail, dt: number, on: boolean) {
  if (!o.hole) {
    const z = G.z + G.v * (WORM_T.leap - 1.9),
      x = X(z) + o.side * SPAN;
    o.hole = [x, sand(x, z), z];
    o.barge = { x: x - o.side * 4, z, t: 0 };
  }
  const h = o.hole,
    u = o.t - OUT,
    far = X(h[2]) - o.side * SPAN;
  if (o.barge) o.barge.t += dt;
  if (u < 0) {
    /* (under the sand, to right beneath it) */
    const k = ease(clamp(o.t / OUT, 0, 1)),
      p = o.w.sp[0];
    o.fromW ??= [...p];
    const x = o.fromW[0] + (h[0] - o.fromW[0]) * k,
      z = o.fromW[2] + (h[2] - o.fromW[2]) * k;
    lead(o.w, [x, sand(x, z) + UNDER, z]);
  } else {
    if (o.barge) {
      boom(W / 2, H / 2, 0, '#ffb347', false);
      popText(W / 2, H * 0.2, 'It ate the barge!', '#ffb347', 1.8);
      crunch(0.6, 0.8, 900);
      o.barge = undefined;
    }
    const a = (u / OVER) * Math.PI;
    if (a < Math.PI) lead(o.w, [h[0] + (far - h[0]) * (0.5 - 0.5 * Math.cos(a)), h[1] + UNDER + (PEAK - UNDER) * Math.sin(a), h[2] + 10 * Math.sin(a)]);
    /* (and on under the sand, drawing the rest of it after) */
    else lead(o.w, [far - o.side * 6, sand(far, h[2]) + UNDER - 6, h[2] + (u - OVER) * 82]);
    o.w.jaw = u < 1 ? 1 : 0.4;
  }
  o.fire -= dt;
  if (on && u > 0.8 && o.fire <= 0 && G.z < h[2] - 90) {
    /* (rocks shaken off its belly as it goes over) */
    o.fire = 1.15;
    const i = [6, 9, 12, 15, 18].filter((q) => along(o.w, q / SEGS)[1] > h[1] + 45)[0];
    if (i) for (const sp of [0, (Math.random() - 0.5) * 16]) shootAt(along(o.w, i / SEGS), sp, 1.9, 1, { rk: true, arc: 1 });
  }
  if (o.t > WORM_T.leap) {
    o.side = -o.side;
    const p = o.w.sp[0];
    o.d = p[2] - G.z;
    o.rx = p[0] - X(p[2]);
    o.h = UNDER;
    o.fromW = undefined;
    end('We went right under it!', `It’s gone down on the ${o.side < 0 ? 'left' : 'right'}. It’ll be back.`);
  }
}
/** it drops back underneath you, then comes up ahead, hanging over the track with its jaws open: hit its throat and it lets you by */
function maw(o: Rail, dt: number, on: boolean) {
  const T = WORM_T.maw,
    UP = 4.2;
  if (o.t < UP - 1) {
    glide(o.side * 30 * Math.max(0, 1 - o.t / 2), 20 + 40 * Math.sin(o.t), UNDER - 8, dt, 2.2);
    if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.12);
    return;
  }
  if (!o.hole) {
    /* (where you'll be as its time runs out) */
    const z = G.z + G.v * (T - UP + 1) + 40,
      x = X(z) + o.side * 62;
    o.hole = [x, sand(x, z), z];
    o.fromW = [...o.w.sp[0]];
  }
  const h = o.hole;
  if (o.t < UP) {
    const k = ease(o.t - UP + 1),
      x = o.fromW![0] + (h[0] - o.fromW![0]) * k,
      z = o.fromW![2] + (h[2] - o.fromW![2]) * k;
    return lead(o.w, [x, sand(x, z) + UNDER - 8 * (1 - k), z]);
  }
  const u = o.t - UP,
    g = o.tg[0],
    /* (over the track, leaning back up the line at you) */
    dir = Math.atan2(X(h[2] - 34) - h[0], -34);
  if (o.go === 0) {
    o.go = 1;
    radio('copilot', 'It’s in front of us!', 'Shoot down its throat when it opens up!');
    announce('The worm rears up ahead, hanging over the track with its jaws open. Shoot its throat.');
  }
  const beat = !g || g.gone,
    left = (h[2] - 40 - G.z) / G.v;
  if (o.go === 1 && !beat && left > 2) {
    rear(o.w, h, dir, ease(clamp(u / 1.7, 0, 1)), 78, 72, PS.calm ? 0 : Math.sin(o.t * 1.1) * 7);
    const c = u % 2.6;
    o.w.jaw += ((c > 0.7 ? 1 : 0.15) - o.w.jaw) * Math.min(1, dt * 7);
    o.fire -= dt;
    if (on && u > 2 && c > 1 && o.fire <= 0) {
      o.fire = 0.85;
      rock(mouth(o.w), (Math.random() < 0.55 ? 0 : 1) * (Math.random() - 0.5) * 22, 1.7, 3);
      tone(110, 55, 0.25, 'sawtooth', 0.06);
    }
    return;
  }
  if (o.go === 1) {
    o.go = 2;
    o.told = o.t;
    o.fromW = [...o.w.sp[0]];
    if (beat) {
      popText(W / 2, H * 0.22, 'It’s choking! Go!', look.core, 1.8);
      radio('copilot', 'Right down its throat!', 'It’s letting go. Get under it!');
    } else radio('copilot', 'It’s diving!', 'Stay low and go under it!');
    howl();
  }
  /* (its head goes down on the other side, well before you get there, and the rest follows over your head) */
  const k = clamp((o.t - (o.told as number)) / 1.5, 0, 1),
    f = o.fromW!,
    tx = X(h[2]) - o.side * 84;
  o.w.jaw = 0.1;
  if (k < 1) lead(o.w, [f[0] + (tx - f[0]) * k, f[1] + 34 * Math.sin(k * 3.1416) + (sand(tx, h[2]) + UNDER - f[1]) * k * k, f[2] + 26 * k]);
  else {
    const p = o.w.sp[0];
    lead(o.w, [p[0], sand(p[0], p[2]) + UNDER, p[2] + 110 * dt]);
  }
  if (G.z > h[2] + 60 || o.t > T + 5) {
    o.side = -o.side;
    const p = o.w.sp[0];
    o.d = p[2] - G.z;
    o.rx = p[0] - X(p[2]);
    o.h = UNDER;
    o.fromW = undefined;
    end('Still alive.', 'It’s heading for open sand. That’s where it’ll finish this.');
  }
}
/** the end of the sand: the ridge runs on ahead, and it rears up just where it'll be fought */
export function wormReady(): Boss | null {
  const o = G.wrm;
  if (!o) {
    const side = Math.random() < 0.5 ? -1 : 1,
      z = G.z + 170,
      x = X(z) + side * 90;
    G.wrm = { w: newWorm([x, sand(x, z) + UNDER, z], sand), kind: 'ridge', t: 0, side, rx: side * 90, d: 170, h: UNDER, go: 0, fire: 2, tg: [], puffs: [] };
  }
  const q = G.wrm!;
  if (q.kind !== 'arrive') {
    begin('arrive');
    const z = G.z + G.v * (RUN + RISE + SIT) + OFF;
    q.hole = [X(z), sand(X(z), z), z];
    q.fromW = [...q.w.sp[0]];
    return null;
  }
  if (q.t < RUN + RISE + SIT) return null;
  const h = q.hole!;
  return { kind: 'devourer', at: [h[0], h[2]], z: h[2], ox: h[0] - X(h[2]), oy: h[1] + MID - Y(h[2]), wm: q.w, puffs: q.puffs, yaw: 0 } as unknown as Boss;
}
function arriving(o: Rail, _dt: number) {
  const h = o.hole!,
    f = o.fromW!;
  if (o.t < RUN) {
    const k = ease(o.t / RUN),
      x = f[0] + (h[0] - f[0]) * k,
      z = f[2] + (h[2] - f[2]) * k;
    return lead(o.w, [x, sand(x, z) + UNDER, z]);
  }
  const e = ease(clamp((o.t - RUN) / RISE, 0, 1));
  rear(o.w, h, Math.PI + Math.atan2(h[0] - X(G.z), h[2] - G.z), e, TALL, REACH);
  o.w.jaw = e;
}
/** one of its rings, or its throat, has been shot out on the rail */
export function wormHit(t: Target) {
  const i = (t as Target & { i: number }).i,
    o = G.wrm;
  G.score += i < 0 ? 1500 : 800;
  if (o) burstRing(o.w, i);
  popText(t.sx!, t.sy! - 30, i < 0 ? '+1500' : '+800', '#fff3e6');
  crunch(0.4, 0.7, 700);
  tone(200, 60, 0.6, 'sawtooth', 0.09);
  if (i < 0 || !o) return;
  (G.wormOff ??= []).push(i);
  mark('ring');
  const left = o.tg.filter((g) => !g.gone).length;
  announce(left ? 'Ring broken. One left.' : 'Both rings broken. They stay broken for the final fight.');
  if (!left) radio('copilot', 'You hurt it!', 'It won’t grow those back.');
}

/* ---------- the fight ---------- */
/** how tall it stands and how far its head leans out */
const TALL = 104,
  REACH = 62,
  /** seconds up at each hole, throwing itself over you, and under the sand */
  STAY = 13,
  AIM = 1.1,
  THROW = 2.1,
  DIG = 2.4,
  /** thrown at you, its middle goes this far over your head: close enough to hit you unless you roll, never so close you end up inside it */
  CLEAR = 36;

/** how long it takes to die */
export const WORM_DIES = 4;
/** where it is; returns the height of its middle over the ground */
export function wormMove(b: Boss, f: AirFight, dt: number): number {
  const w = b.wm!;
  /* (the arena's sand is flat) */
  w.g = () => f.ground;
  stepGore(w, [...b.segs, b.core], b);
  b.yaw = 0;
  b.bank = 0;
  b.puffs = (b.puffs ?? []).filter((p) => (p.t += dt) < 1.8);
  const at = b.at!,
    h: V3 = b.hole ?? (b.hole = [at[0], f.ground, at[1]]);
  h[1] = f.ground;
  const to = Math.atan2(f.p[0] - h[0], f.p[2] - h[2]);
  if (b.wp == null) {
    b.wp = 'up';
    b.wpT = 0;
    b.lean = b.here ? Math.atan2(w.sp[0][0] - h[0], w.sp[0][2] - h[2]) : to;
    b.wpE = b.here ? 1 : 0;
  }
  if (b.phase === 'die') {
    /* (it comes down full length on the sand) */
    if (b.wp === 'up' && b.wpE! > 0) rear(w, h, b.lean!, b.wpE!, TALL * Math.max(0.12, (b.dieT / WORM_DIES) ** 0.7), REACH + (WORM_DIES - b.dieT) * 16);
    w.jaw = 1;
    return MID;
  }
  if (b.phase !== 'fight') return MID;
  b.wpT = (b.wpT ?? 0) + dt;
  if (b.wp === 'up') {
    /* swaying at you from its hole, turning to keep you in front of its jaws */
    b.wpE = Math.min(1, (b.wpE ?? 0) + dt / 1.6);
    b.lean = wrap(b.lean! + clamp(wrap(to - b.lean!), -0.75 * dt, 0.75 * dt));
    rear(w, h, b.lean, ease(b.wpE), TALL, REACH, PS.calm ? 0 : Math.sin(b.t * 0.9) * 12);
    w.jaw += (Math.max(b.open, b.chg ? 0.7 : 0.12) - w.jaw) * Math.min(1, dt * 6);
    if (b.wpT > STAY * (b.loop ? 0.8 : 1)) {
      b.wp = 'aim';
      b.wpT = 0;
      popText(W / 2, H * 0.2, 'It’s going to throw itself at you!', look.core, 1.5);
      announce(`${look.name} is rearing back to throw itself at you. Barrel roll as it reaches you.`);
      tone(140, 560, AIM, 'sawtooth', 0.07);
      b.rip = [];
    }
  } else if (b.wp === 'aim') {
    /* (it draws back, jaws wide) */
    const k = ease(Math.min(1, b.wpT / AIM));
    b.lean = wrap(b.lean! + clamp(wrap(to - b.lean!), -1.6 * dt, 1.6 * dt));
    rear(w, h, b.lean, 1, TALL * (1 + 0.1 * k), REACH * (1 - 0.7 * k));
    w.jaw = Math.max(w.jaw, k);
    if (k >= 1) {
      const v = airVel(f),
        p: V3 = [f.p[0] + v[0] * THROW * 0.5, f.p[1] + CLEAR, f.p[2] + v[2] * THROW * 0.5],
        s = w.sp[0],
        dx = p[0] - s[0],
        dz = p[2] - s[2],
        n = Math.hypot(dx, dz) || 1;
      let e: V3 = [p[0] + (dx / n) * 120, f.ground + UNDER, p[2] + (dz / n) * 120];
      /* (never out of the ring you're fighting in) */
      const r = Math.hypot(e[0] - f.c[0], e[2] - f.c[2]),
        most = f.R * 0.86;
      if (r > most) e = [f.c[0] + ((e[0] - f.c[0]) * most) / r, e[1], f.c[2] + ((e[2] - f.c[2]) * most) / r];
      b.arc = { a: [...s], p, b: e };
      b.wp = 'over';
      b.wpT = 0;
      b.bit = undefined;
      howl();
      rollNow(Math.random() < 0.5 ? -1 : 1, 'It’s coming at you');
    }
  } else if (b.wp === 'over') {
    /* over you, jaws first, and down into the sand beyond: roll as it reaches you */
    const q = b.arc!,
      k = b.wpT / THROW;
    if (k < 1) {
      const lead0 = 0.5;
      /* (it follows you until halfway) */
      if (k < lead0 * 0.7) q.p = [f.p[0], f.p[1] + CLEAR, f.p[2]];
      const m = (i: 0 | 1 | 2) => 2 * q.p[i] - 0.5 * (q.a[i] + q.b[i]);
      lead(w, [0, 1, 2].map((i) => (1 - k) ** 2 * q.a[i] + 2 * k * (1 - k) * m(i as 0 | 1 | 2) + k * k * q.b[i]) as V3);
      const s = w.sp[0];
      if (!b.bit && Math.hypot(s[0] - f.p[0], s[1] - f.p[1], s[2] - f.p[2]) < CLEAR + 14) {
        b.bit = 1;
        if (!G.brl && G.inv <= 0) hurt();
        else if (G.brl) popText(W / 2, H * 0.3, 'Clear!', '#7fffd4', 1);
      }
    } else {
      /* (the rest of it pours down after its head) */
      const s = w.sp[0];
      if (k - dt / THROW < 1) digs(b, s);
      lead(w, [s[0], s[1] - 190 * dt, s[2]]);
      if (b.wpT > THROW + 2.1) {
        b.wp = 'under';
        b.wpT = 0;
        /* (never right beside you: the best of a few places, or the first with room enough) */
        for (let i = 0, far = -1; i < 10 && far < 130; i++) {
          const a = Math.random() * 6.283,
            r = 40 + Math.random() * 80,
            q: V3 = [f.c[0] + Math.sin(a) * r, f.ground, f.c[2] + Math.cos(a) * r],
            d = Math.hypot(q[0] - f.p[0], q[2] - f.p[2]);
          if (d > far) {
            far = d;
            b.next = q;
          }
        }
        b.hole = [b.arc!.b[0], f.ground, b.arc!.b[2]];
        w.trail = [[b.hole[0], f.ground + UNDER, b.hole[2]], [b.hole[0], f.ground + UNDER - 460, b.hole[2]]];
        b.fireT = 0.7;
      }
    }
  } else {
    /* a ridge of sand running to where it'll come up next */
    const k = ease(Math.min(1, b.wpT / DIG)),
      n = b.next!,
      p = b.hole!;
    lead(w, [p[0] + (n[0] - p[0]) * k, f.ground + UNDER, p[2] + (n[2] - p[2]) * k]);
    w.jaw = 0.1;
    if (k >= 1) {
      b.hole = [...n];
      b.wp = 'up';
      b.wpT = 0;
      b.wpE = 0;
      b.lean = Math.atan2(f.p[0] - n[0], f.p[2] - n[2]);
      digs(b, n);
    }
  }
  /* (what you circle moves over with it) */
  const s = b.wp === 'up' || b.wp === 'aim' ? b.hole! : w.sp[0],
    e = Math.min(1, dt * 1.2);
  b.at = [at[0] + (s[0] - at[0]) * e, at[1] + (s[2] - at[1]) * e];
  return MID;
}
function digs(b: Boss, p: V3) {
  crunch(0.6, 1, 360);
  tone(66, 24, 1, 'sine', 0.2);
  if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.35);
  b.puffs!.push({ p: [...p], t: 0 });
}
/** rocks from its jaws, spines off its rings, or a ring of sand thrown up round its hole; from under the sand, rocks thrown up where it's running */
export function wormFire(b: Boss, alive: BossSeg[], bare: boolean) {
  const rip = (b.rip ??= []),
    up = alive.filter((g) => ringUp(b, g.i));
  if (b.wp === 'aim' || b.wp === 'over') return;
  if (b.wp === 'under') {
    for (const sp of [-10, 0, 10]) rock([b.wm!.sp[0][0], b.wm!.g(0, 0) + 3, b.wm!.sp[0][2]], sp, 2.6, 12);
    return;
  }
  if (!headUp(b)) return;
  const step = (b.wpN = ((b.wpN ?? -1) + 1) % (up.length ? 3 : 2));
  if (step === 0) {
    b.chg = 0.6;
    tone(90, 320, 0.6, 'sawtooth', 0.06);
    for (let k = 0; k < (bare ? 5 : 4); k++) rip.push({ at: b.t + 0.6 + k * 0.28, i: -1, k, sp: k % 2 ? (Math.random() - 0.5) * 20 : 0 });
  } else if (step === 1) {
    /* (a fan of rocks, with a way through) */
    b.chg = 0.5;
    const gap = Math.floor(Math.random() * 5);
    for (let k = 0; k < 6; k++) if (k !== gap) rip.push({ at: b.t + 0.6, i: -1, k, sp: (k - 2.5) * 9 });
  } else {
    const dir = Math.random() < 0.5 ? -1 : 1;
    up.slice(0, 2).forEach((g, j) => {
      for (let k = 0; k < 11; k++) rip.push({ at: b.t + 0.3 + j * 0.8 + k * 0.08, i: g.i, k, sp: dir * (k - 5) * 2.6 });
    });
  }
}
export const wormDoing = (b: Boss) => (b.wp === 'aim' || b.wp === 'over' ? 'throwing itself at you: roll' : b.wp === 'under' ? 'under the sand' : '');
