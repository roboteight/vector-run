/* The tall towers in the Vesper's fight over a city (from Chris, 2026-12-29). They stand on the city's own blocks in a wide ring round where it hovers, with
   gaps to fly through. They're cover: nothing gets through one, its shots or yours. Hits wear them down where they land, and after a good many a tower snaps
   there: what's above sinks into the break and crumbles, floor after floor, raining blocks into the street, and the stump still stands. The Vesper shoots down whatever you hide behind, now and then brings one down near you on purpose, and goes straight through one in its way. Fly
   into one yourself and it costs a shield, but you're told it's coming. */
import { mark } from './goals';
import { crunch, tone } from '../audio/sfx';
import { F, H, W } from '../config';
import { announce } from '../dom';
import { C, fromScr, wsOf } from '../render/camera';
import { boom, popText } from '../render/fx';
import { S as PS } from '../settings';
import { G } from '../state';
import type { AirFight, AirPilot, Boss, Skyscraper, TowerTop, V2, V3 } from '../types';
import { over } from '../ui/menu';
import { radio } from '../ui/radio';
import { vr } from '../vr/flag';
import { crushed, fillStreets, stepStreets } from './below';
import { X } from '../level/track';
import { bWorld } from './bossShape';
import { hurt, shootAt } from './combat';
import { tint, topAt, towerBetween, up } from './towerSight';
import { vesperLens } from './vesperShape';

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** the city's grid under the arena, how many stand, how far out, how far apart, and the shortest a stump can be */
const CELL = 30,
  MANY = 18,
  NEAR = 168,
  FAR = 365,
  APART = 72,
  STUMP = 15,
  /** half its wingspan, and half its length, with a little room */
  SPAN = 66,
  LONG = 34,
  /** what its own shots, and its laser, do to one (yours do what they'd do to anything) */
  ROUND = 2,
  LASER = 9;
/** the enemy bringing down this many of them loses you the city, and you start again at the boss (the ones you bring down don't count) */
export const CITY_LOST = 10;

/** they go up as the fight begins */
export function raiseTowers(f: AirFight) {
  const L: Skyscraper[] = [],
    hold = fillStreets(f),
    from = Math.atan2(f.p[0] - f.c[0], f.p[2] - f.c[2]);
  const add = (i: number, j: number, tough = 1) => {
    const hp = (70 + Math.random() * 90) * tough;
    const h = 78 + Math.random() * 62;
    L.push({ sk: 1, x: i * CELL + 15, z: j * CELL + 15, i, j, w: 10 + Math.random() * 3, d: 10 + Math.random() * 3, h, full: h, hp, max: hp, hit: 0, seed: Math.random(), scars: [], dw: 0, dy: 0, dir: [0, 0], sx: null });
  };
  /* (one always stands right beside the blockade, and it's a weak one) */
  if (hold) add(Math.floor(hold[0] / CELL) + 1, Math.floor(hold[1] / CELL), 0.6);
  for (let n = 0; n < 900 && L.length < MANY; n++) {
    const a = Math.random() * 6.283,
      r = NEAR + Math.random() * (FAR - NEAR);
    /* (none on your way in) */
    if (Math.abs(wrap(a - from)) < 0.42) continue;
    const i = Math.floor((f.c[0] + Math.sin(a) * r) / CELL),
      j = Math.floor((f.c[2] + Math.cos(a) * r) / CELL);
    /* (the streets stay clear) */
    if (i % 4 === 0 || j % 5 === 0) continue;
    const x = i * CELL + 15,
      z = j * CELL + 15,
      out = Math.hypot(x - f.c[0], z - f.c[2]);
    if (out < NEAR || L.some((t) => Math.hypot(t.x - x, t.z - z) < APART)) continue;
    add(i, j);
  }
  f.towers = L;
}
/** put p outside any tower it's in; returns which way that was */
export function towerPush(p: V3, room: number): number | null {
  const f = G.af;
  for (const t of up()) {
    const x = p[0] - t.x,
      z = p[2] - t.z,
      ox = t.w + room - Math.abs(x),
      oz = t.d + room - Math.abs(z);
    if (ox <= 0 || oz <= 0 || p[1] > f!.ground + t.h + room * 0.6) continue;
    if (ox < oz) p[0] += (Math.sign(x) || 1) * ox;
    else p[2] += (Math.sign(z) || 1) * oz;
    return ox < oz ? Math.atan2(Math.sign(x) || 1, 0) : Math.atan2(0, Math.sign(z) || 1);
  }
  return null;
}

/** damage to a tower, where it lands: enough, and it snaps there */
export function hitTall(t: Skyscraper, dmg: number, at: V3 | null, foe = false) {
  const f = G.af;
  if (!f?.towers?.includes(t)) return;
  t.hp -= dmg;
  t.hit = 0.12;
  if (at) {
    const h = clamp(at[1] - f.ground, 3, t.h - 2),
      x = clamp((at[0] - t.x) / t.w, -1, 1),
      z = clamp((at[2] - t.z) / t.d, -1, 1),
      side: V2 = Math.abs(x) > Math.abs(z) ? [Math.sign(x), 0] : [0, Math.sign(z) || 1];
    t.dy = (t.dy * t.dw + h * dmg) / (t.dw + dmg);
    t.dw += dmg;
    t.dir = [t.dir[0] + side[0] * dmg, t.dir[1] + side[1] * dmg];
    /* (a mark where it landed; the same place again just makes it bigger) */
    const p: V3 = [side[0] ? side[0] * t.w : x * t.w, h, side[1] ? side[1] * t.d : z * t.d],
      by = t.scars.find((s) => Math.hypot(s.p[0] - p[0], s.p[1] - p[1], s.p[2] - p[2]) < 6);
    if (by) by.r = Math.min(9, by.r + dmg * 0.12);
    else if (t.scars.length < 9) t.scars.push({ p, r: 2 + dmg * 0.3 });
    if (Math.random() < 0.4) bits(f, [t.x + p[0], f.ground + h, t.z + p[2]], 1, 5, side);
  }
  if (t.hp > 0) return;
  const whole = !t.cut;
  snap(t);
  if (foe && whole) lost();
}
/** the enemy has brought one down */
function lost() {
  const f = G.af!,
    n = (f.lostN = (f.lostN ?? 0) + 1),
    left = CITY_LOST - n;
  if (G.boss?.phase !== 'fight') return;
  mark('lost');
  /* (nothing is lost for good with the Unstoppable cheat, nor in Endless mode, where you have only one life) */
  const safe = G.unstop || !!G.endless;
  if (left <= 0 && !safe) return over(`The Vesper brought down ${CITY_LOST} towers, and the city is lost. Its missile launchers do the damage: shoot those first.`);
  popText(W / 2, H * 0.28, `Tower lost: ${n} of ${CITY_LOST}`, left <= 2 ? '#ff8a8a' : '#ffd23d', 2);
  announce(`The enemy has brought down ${n} of ${CITY_LOST} towers.`);
  if (safe) return;
  if (n === 1) radio('base', 'It’s tearing the city apart!', `Take out its missile launchers. Lose ${CITY_LOST} towers and we’ve lost the city.`);
  else if (left === 1) radio('base', 'One more tower and the city is lost!', 'Stop those missiles, Guard Vector One!');
}
/** chunks thrown out of a wall */
function bits(f: AirFight, at: V3, n: number, sp: number, dir: V2 = [0, 0]) {
  const L = (f.chunks ??= []);
  for (let i = 0; i < n && L.length < 110; i++)
    L.push({ p: [at[0] + (Math.random() - 0.5) * sp, at[1] + (Math.random() - 0.5) * sp, at[2] + (Math.random() - 0.5) * sp], v: [(Math.random() - 0.5) * sp * 2 + dir[0] * sp, Math.random() * sp, (Math.random() - 0.5) * sp * 2 + dir[1] * sp], r: 0.7 + Math.random() * 1.8, a: Math.random() * 6, t: 0 });
}
const puff = (f: AirFight, p: V3, r: number) => (f.dust ??= []).length < 60 && f.dust!.push({ p, r, t: 0 });

/** it gives way where it was hit most, and what's above starts to go */
function snap(t: Skyscraper, why = 'A tower gives way where it was hit, and crumbles.') {
  const f = G.af!,
    near = Math.hypot(t.x - f.p[0], t.z - f.p[2]) < 170,
    y0 = clamp(t.dw ? t.dy : t.h * 0.4, STUMP, t.h * 0.88);
  let dir: V2 = Math.abs(t.dir[0]) + Math.abs(t.dir[1]) < 0.01 ? [Math.random() < 0.5 ? 1 : -1, 0] : Math.abs(t.dir[0]) > Math.abs(t.dir[1]) ? [Math.sign(t.dir[0]), 0] : [0, Math.sign(t.dir[1])];
  /* (the one beside the blockade goes over onto it) */
  if (f.hold && Math.hypot(t.x - f.hold[0], t.z - f.hold[1]) < 50) dir = [Math.sign(f.hold[0] - t.x), 0];
  (f.tops ??= []).push({ t: { ...t, hit: 0, scars: t.scars.map((s) => ({ ...s })) }, y0, len: t.h - y0, dir, a: 0, eat: 0, v: 0, next: 0, age: 0 });
  for (let k = 0; k < 4; k++) puff(f, [t.x + (k % 2 ? 1 : -1) * t.w, f.ground + y0, t.z + (k > 1 ? 1 : -1) * t.d], 9);
  bits(f, [t.x + dir[0] * t.w, f.ground + y0, t.z + dir[1] * t.d], 12, 9, dir);
  /* what's left: a stump, which can be brought down in its turn, or if it broke low, only rubble */
  if (y0 <= STUMP + 4) {
    f.towers = f.towers!.filter((o) => o !== t);
    (f.heaps ??= []).push({ x: t.x, z: t.z, r: 17, h: 9, i: t.i, j: t.j });
    t.gone = 1;
  } else {
    t.h = y0;
    t.cut = 1;
    t.hp = t.max = Math.max(30, (t.max * y0) / t.full);
    t.scars = t.scars.filter((s) => s.p[1] < y0 - 3);
    t.dw = t.dy = 0;
    t.dir = [0, 0];
  }
  crunch(near ? 0.7 : 0.35, 2.4, 240);
  tone(80, 28, 2.2, 'sawtooth', near ? 0.12 : 0.06);
  if (near && !PS.calm && !vr.on) G.shake = Math.max(G.shake ?? 0, 0.25);
  announce(why);
}
/** how many metres of it burst at a time */
const FLOORS = 8;
/** the next few floors, crushed in the break, burst out of it as four big pieces */
function burst(f: AirFight, o: TowerTop, tall: number) {
  const { t, dir } = o,
    hold = f.hold && Math.hypot(t.x - f.hold[0], t.z - f.hold[1]) < 50 ? f.hold : null,
    L = (f.blocks ??= []);
  for (const [i, sx, sz] of [[0, -1, -1], [1, 1, -1], [2, 1, 1], [3, -1, 1]]) {
    const big = 0.6 + Math.random() * 0.4,
      p = topAt(o, sx * t.w * 0.8, o.y0 + o.eat + tall * (0.35 + Math.random() * 0.4), sz * t.d * 0.8),
      out = 5 + Math.random() * 7,
      over = 2 + Math.random() * 9,
      v: V3 = [sx * out + dir[0] * over, 1 + Math.random() * 5, sz * out + dir[1] * over];
    /* (half of the one beside the blockade comes down on it) */
    if (hold && i % 2 === 0) {
      const e = f.block?.[(Math.round(o.next / FLOORS) * 2 + i / 2) % f.block.length],
        to = e ? [X(e.z) + e.ox, e.z] : hold,
        T = Math.sqrt((2 * Math.max(4, p[1] - f.ground)) / 24) + v[1] / 24;
      v[0] = (to[0] + (Math.random() - 0.5) * 8 - p[0]) / T;
      v[2] = (to[1] + (Math.random() - 0.5) * 8 - p[2]) / T;
    }
    if (L.length < 70)
      L.push({ p, v, s: [t.w * 0.5 * big, tall * 0.5 * big, t.d * 0.5 * big], a: [0, 0], va: [(Math.random() - 0.5) * (PS.calm ? 0.8 : 3), (Math.random() - 0.5) * (PS.calm ? 0.8 : 3)], col: tint(t.seed), seed: t.seed + Math.random() });
  }
  const at: V3 = [t.x + dir[0] * t.w * 0.6, f.ground + o.y0, t.z + dir[1] * t.d * 0.6];
  bits(f, at, 9, 12, dir);
  puff(f, at, 11);
  puff(f, [t.x - dir[0] * t.w * 0.6, f.ground + o.y0, t.z - dir[1] * t.d * 0.6], 9);
  /* cracks run up what's still coming down */
  const h = o.y0 + o.eat + tall;
  if (o.y0 + o.len - h > 6)
    for (let k = 0; k < 2; k++) {
      const s = Math.random() < 0.5 ? -1 : 1,
        u = Math.random() * 1.6 - 0.8,
        y = h + 3 + Math.random() * Math.min(26, o.y0 + o.len - h - 5);
      t.scars.push({ p: Math.random() < 0.5 ? [s * t.w, y, u * t.d] : [u * t.w, y, s * t.d], r: 3 + Math.random() * 4 });
    }
}
/** a piece reaches the street, and goes to rubble */
function landed(f: AirFight, x: number, z: number, r: number) {
  const L = (f.heaps ??= []),
    by = L.find((o) => Math.hypot(o.x - x, o.z - z) < 9);
  if (by) {
    if (by.i == null) by.r = Math.min(15, by.r + 0.8);
    by.h = Math.min(10, by.h + 0.9);
  } else if (L.length < 70) L.push({ x, z, r: r + 3 + Math.random() * 2, h: 2.5 + Math.random() * 2.5 });
  puff(f, [x, f.ground + 3, z], 9);
  bits(f, [x, f.ground + 4, z], 4, 10);
  (f.fell ??= []).push([x, z]);
}
/** the falling tops, the pieces, the chunks and the dust */
function stepTops(f: AirFight, dt: number) {
  for (const o of f.tops ?? []) {
    o.age += dt;
    if (Math.random() < dt * 22) bits(f, [o.t.x + o.dir[0] * o.t.w, f.ground + o.y0 + 1, o.t.z + o.dir[1] * o.t.d], 1, 8, o.dir);
    /* (a moment while the wall goes, then it drops, faster and faster) */
    if (o.age < 0.45) continue;
    o.a = Math.min(0.24, o.a + dt * 0.11);
    o.v = Math.min(23, o.v + 13 * dt);
    o.eat = Math.min(o.len, o.eat + o.v * dt);
    const near = Math.hypot(o.t.x - f.p[0], o.t.z - f.p[2]) < 190;
    while (o.next < o.eat && o.next < o.len - 1) {
      const tall = Math.min(FLOORS, o.len - o.next);
      burst(f, o, tall);
      o.next += tall;
      crunch(near ? 0.45 : 0.2, 0.7, 200);
    }
    if (o.eat < o.len) continue;
    o.age = 99;
    crunch(near ? 0.8 : 0.4, 1.6, 180);
    if (near && !PS.calm && !vr.on) G.shake = Math.max(G.shake ?? 0, 0.35);
  }
  f.tops = f.tops?.filter((o) => o.age < 90);
  for (const b of f.blocks ?? []) {
    b.v[1] -= 24 * dt;
    for (let i = 0; i < 3; i++) b.p[i] += b.v[i] * dt;
    b.a[0] += b.va[0] * dt;
    b.a[1] += b.va[1] * dt;
    if (b.p[1] < f.ground + b.s[1] * 0.6) landed(f, b.p[0], b.p[2], Math.max(b.s[0], b.s[2]));
  }
  f.blocks = f.blocks?.filter((b) => b.p[1] >= f.ground + b.s[1] * 0.6);
  /* (whatever was under them: told a few pieces at a time) */
  f.fellT = (f.fellT ?? 0) - dt;
  if (f.fell?.length && f.fellT <= 0) {
    f.fellT = 0.6;
    crushed(f.fell, 13);
    f.fell = [];
  }
  for (const c of f.chunks ?? []) {
    c.t += dt;
    c.a += dt * 4;
    c.v[1] -= 24 * dt;
    for (let i = 0; i < 3; i++) c.p[i] += c.v[i] * dt;
  }
  f.chunks = f.chunks?.filter((c) => c.t < 6 && c.p[1] > f.ground);
  for (const p of f.dust ?? []) p.t += dt;
  f.dust = f.dust?.filter((p) => p.t < 3);
}
/** are you in the way of one coming down */
function under(f: AirFight): boolean {
  const [x, y, z] = f.p;
  return (
    !!f.tops?.some((o) => Math.abs(x - o.t.x) < o.t.w + 3 && Math.abs(z - o.t.z) < o.t.d + 3 && y > f.ground + o.y0 - 2 && y < f.ground + o.y0 + o.len - o.eat + 3) ||
    !!f.blocks?.some((b) => Math.hypot(x - b.p[0], y - b.p[1], z - b.p[2]) < Math.max(...b.s) + 3)
  );
}
/** a shot in flight: true if a tower stopped it */
export function towerStops(b: { x: number; y: number; z: number; vx: number; vy: number; vz: number; tr?: 1 | boolean }): boolean {
  if (!G.af?.towers) return false;
  /* (where it was a moment ago to where it is) */
  const s = 0.018,
    got = towerBetween([b.x - b.vx * s, b.y - b.vy * s, b.z - b.vz * s], [b.x, b.y, b.z]);
  if (!got) return false;
  hitTall(got[0], b.tr ? LASER : ROUND, [b.x, b.y, b.z], true);
  return true;
}

/** a plane's way round: how hard to turn from the course it's on (0: nothing in the way) */
export function roundTower(a: AirPilot): number {
  const f = G.af!;
  if (!f.towers) return 0;
  const s = Math.sin(a.yaw),
    c = Math.cos(a.yaw);
  let most = 0,
    near = 95;
  for (const t of up()) {
    const x = t.x - a.x,
      z = t.z - a.z,
      on = x * s + z * c,
      off = x * c - z * s;
    if (on < 0 || on > near || Math.abs(off) > 26 || a.y > f.ground + t.h + 6) continue;
    near = on;
    most = off > 0 ? -1 : 1;
  }
  return most;
}

/** carried round the boss: how far out to slide to clear a tower on the ring (at: what you're circling; r: the ring) */
export function ringClear(at: [number, number], r: number): number {
  const f = G.af!;
  let want = r,
    near = 95;
  for (const t of up()) {
    const d = Math.hypot(t.x - f.p[0], t.z - f.p[2]),
      q = Math.hypot(t.x - at[0], t.z - at[1]);
    /* (over the top of it, it isn't in the way) */
    if (d > near || Math.abs(q - r) > 40 || f.ground + t.h < f.p[1] - 7) continue;
    near = d;
    want = q >= r ? q - 40 : q + 40;
  }
  return want;
}
/** and for the Vesper, flying: which way to bend its course so it goes between them (it isn't always enough) */
export function vesperBend(at: [number, number], v: [number, number], hgt = 0): [number, number] {
  const sp = Math.hypot(...v);
  if (!G.af?.towers || sp < 8) return [0, 0];
  const u = [v[0] / sp, v[1] / sp];
  for (const t of up().sort((p, q) => Math.hypot(p.x - at[0], p.z - at[1]) - Math.hypot(q.x - at[0], q.z - at[1]))) {
    const x = t.x - at[0],
      z = t.z - at[1],
      on = x * u[0] + z * u[1],
      off = x * u[1] - z * u[0];
    if (t.h < hgt - 14 || on < 0 || on > 190 || Math.abs(off) > SPAN + 14) continue;
    const k = (off > 0 ? -1 : 1) * 0.8 * (1 - on / 240);
    return [u[1] * k * sp, -u[0] * k * sp];
  }
  return [0, 0];
}

/** each step of the fight; free: you're the one steering */
export function stepTowers(dt: number, free: boolean, fight: boolean) {
  const f = G.af!,
    L = f.towers;
  if (!L) return;
  for (const t of L) t.hit = Math.max(0, t.hit - dt);
  stepTops(f, dt);
  stepStreets(dt, fight);
  const b = G.boss;
  if (b?.at && b.kind === 'vesper' && b.phase !== 'die') bossAmong(b, f, dt, fight);
  you(f, dt, free && fight);
}
/** the Vesper among them */
function bossAmong(b: Boss, f: AirFight, dt: number, fight: boolean) {
  const at = b.at!,
    y = b.yaw ?? 0,
    S = b.S || 1;
  for (const t of up()) {
    const x = t.x - at[0],
      z = t.z - at[1],
      across = Math.abs(x * Math.cos(y) - z * Math.sin(y)),
      along = Math.abs(x * Math.sin(y) + z * Math.cos(y));
    if (across > SPAN * S + t.w * 0.6 || along > LONG * S + t.d * 0.6 || t.h < (b.hgt ?? 0) - 14) continue;
    /* (through the middle of it, and the top goes the way it was flying) */
    const v = b.mv ?? [0, 0];
    t.dy = clamp((b.hgt ?? 40) - 6, STUMP, t.h);
    t.dw = 1;
    t.dir = Math.hypot(...v) > 4 ? [v[0], v[1]] : [x, z];
    const whole = !t.cut;
    snap(t, 'The Vesper smashes straight through a tower.');
    if (whole) lost();
    popText(W / 2, H * 0.24, 'It went right through a tower!', '#ff9a3d', 1.8);
  }
  if (!fight || b.phase !== 'fight') return;
  /* you're behind something: it shoots your cover down */
  const eye = bWorld(...vesperLens(b), 0),
    cover = towerBetween(eye, f.p);
  f.hidT = cover ? (f.hidT ?? 0) + dt : 0;
  if (f.hidT > 1.2 && !f.hidTold) {
    f.hidTold = 1;
    radio('copilot', 'It can’t see us behind this tower!', 'But it’s shooting the tower to bits. Don’t stay long.');
  }
  f.wreckT = (f.wreckT ?? 11) - dt * (cover ? 2.5 : 1);
  if (f.wreckT > 0 || b.ram || (b.dash ?? 0) > 0 || b.lz || !b.segs.some((g) => (g.i === 6 || g.i === 7) && !g.gone)) return;
  /* rockets into the one you're behind, or one near you */
  const t = cover?.[0] ?? up().filter((q) => Math.hypot(q.x - f.p[0], q.z - f.p[2]) < 190).sort((p, q) => Math.hypot(p.x - f.p[0], p.z - f.p[2]) - Math.hypot(q.x - f.p[0], q.z - f.p[2]))[0];
  f.wreckT = 14 + Math.random() * 6;
  if (!t) return;
  popText(W / 2, H * 0.24, 'It’s bringing that tower down!', '#ffd23d', 1.8);
  announce('The Vesper is firing its missiles into a tower near you.');
  t.hp = Math.min(t.hp, ROUND * 5);
  const mark = t.h * (0.35 + Math.random() * 0.3);
  for (let k = 0; k < 8; k++) shootAt(eye, 5, 1.5 + k * 0.12, 0, { rk: true }, [t.x, f.ground + mark + (k % 3) * 3, t.z]);
}
/** you among them */
function you(f: AirFight, dt: number, free: boolean) {
  f.tallT = Math.max(0, (f.tallT ?? 0) - dt);
  const v = f.vel ?? [0, 0, 0],
    sp = Math.hypot(v[0], v[2]),
    ahead: V3 = [f.p[0] + v[0] * 1.5, f.p[1] + v[1] * 1.5, f.p[2] + v[2] * 1.5];
  if (free && sp > 15 && !f.tallT && towerBetween(f.p, ahead)) {
    f.tallT = 3;
    popText(W / 2, H * 0.36, 'Tower ahead: turn!', '#ffd23d', 1.3);
    announce('Tower ahead. Turn.');
    tone(660, 660, 0.09, 'square', 0.05);
    tone(660, 660, 0.09, 'square', 0.05, 0.16);
  }
  if (under(f) && !(f.safe! > 0)) {
    f.safe = 2.4;
    popText(W / 2, H * 0.3, 'Falling tower hit you!', '#ff9a3d', 1.6);
    announce('A falling tower hit you.');
    crunch(0.6, 0.5, 300);
    if (free && G.inv <= 0) hurt();
  }
  const off = towerPush(f.p, 3.5);
  if (off == null || !free || (f.safe ?? 0) > 0) return;
  /* (brushing along a wall is only that: it takes flying into one) */
  if (-(Math.sin(off) * v[0] + Math.cos(off) * v[2]) < sp * 0.45 || sp < 12) return;
  f.safe = 2.4;
  f.bump = 0.9;
  f.away = off;
  popText(W / 2, H * 0.3, 'You hit a tower!', '#ff9a3d', 1.6);
  boom(W / 2, H * 0.55, 70, '#ff9a3d', false);
  crunch(0.6, 0.4, 350);
  if (!PS.calm && !vr.on) G.shake = Math.max(G.shake ?? 0, 0.3);
  if (G.inv <= 0) hurt();
}
/** where a shot at this place on the screen meets a tower */
export function onTower(sx: number, sy: number): V3 | null {
  const [x, y] = fromScr(sx, sy),
    far = wsOf([((x - W / 2) / F) * 700, ((H / 2 - y) / F) * 700, 700]),
    from: V3 = [C.x, C.y, C.z],
    got = towerBetween(from, far);
  return got ? [0, 1, 2].map((i) => from[i] + (far[i] - from[i]) * got[1]) as V3 : null;
}
