/* Friendly artillery: two Sledges, the Guard's mobile guns, wait up the road and drive with you for a while as you reach them, one on each side of the
   road. Keep your aim on something (an enemy, a gun, a roadblock, a tower in the way) for a moment and they shell it.
   There's nothing else to press. Once a sector, from sector 2, on open ground or city streets, and where a roadblock
   is coming up if there is one. (Drawing: render/artillery.ts.) */
import { byFriend } from './tally';
import { isArkIn, isOrbit } from '../level/orbit';
import { F, H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { covered } from '../level/city';
import { biomeAt, blend, floorOf, X, Y } from '../level/track';
import { wsOf } from '../render/camera';
import { boom, popText } from '../render/fx';
import { G } from '../state';
import type { CityBit, Gate, Level, Target, Tower, V3 } from '../types';
import { radio } from '../ui/radio';
import { kill, live, target } from './combat';
import { hitGate } from './gate';
import { glance, isOrb, orbMark } from './orb';
import { hitTower } from './tower';

/** seconds they stay, joining you and leaving included; how long to hold your aim to mark something; a shell's flight; and
    between salvoes */
const STAY = 20,
  LEAVE = 2.5,
  MARK = 0.6,
  FLY = 1,
  AGAIN = 2.6,
  AHEAD = 52,
  /** how far up the road they are when you first see them (they never overtake you: nothing on tracks could) */
  FROM = 150,
  LANE = 13,
  /** the shortest clear stretch worth joining you for, in seconds: they pull off early where the road runs out */
  NEED = 11;
const FREE: string[] = ['field', 'city'];

/** where they join you in this sector, if anywhere: the start of a clear stretch */
const PLACE = new WeakMap<Level, number | null>();
export function artAt(L: Level, n: number, v: number): number | null {
  if (PLACE.has(L)) return PLACE.get(L)!;
  const len = NEED * v,
    hits = (a: number, b: number) => a < len && b > 0,
    zone = (z: number) => {
      let b = L.zones[0].b;
      for (const q of L.zones) if (q.z0 <= z) b = q.b;
      return b;
    };
  let best: number | null = null;
  const orb = L.orbs?.filter((o) => o.kind === 'chase') ?? [];
  if (n >= 2 && !L.sky && !L.worms && !L.moon && !L.hive && !isOrbit(n) && !isArkIn(n))
    for (let z = L.len * 0.15; z < L.len - len - 150; z += 30) {
      let ok = true;
      for (let d = 0; d <= len + AHEAD && ok; d += 20) if (!FREE.includes(zone(z + d)) || covered(L, z + d)) ok = false;
      if (!ok) continue;
      if (L.train && hits(L.train.z - 60 - z, L.train.end + 60 - z)) continue;
      if (L.crash && hits(L.crash.z - 40 - z, L.crash.end + 60 - z)) continue;
      if (L.mid && hits(L.mid.z - 40 - z, L.mid.end - z)) continue;
      if (L.convoy && hits(L.convoy.z - 40 - z, L.convoy.end - z)) continue;
      if (L.forks.some((q) => hits(q.zc - 60 - z, q.zc + 200 - z)) || L.hops?.some((q) => hits(q.z - 30 - z, q.z + q.len - z))) continue;
      /* (nor where a wall or a forcefield stands across the way: nothing on tracks gets over one, or over its rubble) */
      if ([...L.towers, ...L.gates].some((q) => hits(q.z - 30 - z, q.z + 30 - z))) continue;
      best ??= z;
      /* (in the Gyre's sector, just before it comes thundering by) */
      if (orb.some((o) => o.z > z + v * 3 && o.z < z + v * 5)) {
        best = z;
        break;
      }
      /* (best of all with a roadblock on the way) */
      if (L.city?.roads.some((r) => r.z > z + v * 5 && r.z < z + v * 13)) {
        best = z;
        break;
      }
    }
  PLACE.set(L, best);
  return best;
}

/** can they shell this? Not power-ups, crates, traffic or lights, and never a reactor that's shut */
function fair(o: Target | null): o is Target {
  if (!o || !live(o) || o.type === 'pu' || o.pk || o.pole || o.core || o.seg) return false;
  const k = (o as Partial<CityBit>).kind as string | undefined;
  return k !== 'car' && k !== 'light' && k !== 'span';
}
/** where something is in the world, from where it's drawn */
const place = (o: Target): V3 => {
  const d = Math.max(4, o.cz ?? 60);
  return wsOf([((o.sx! - W / 2) / F) * d, (-(o.sy! - H / 2) / F) * d, d]);
};

export function stepArtillery(dt: number, on: boolean) {
  const a = G.art;
  if (!a) {
    if (!on || G.artDone || G.wid || G.boss || G.train || G.cave || G.af) return;
    const z = artAt(G.L, G.sector, G.v);
    if (z == null || G.z < z || G.cv) return;
    G.artDone = 1;
    if (G.z > z + G.v * 3) return;
    G.art = { t: 0, d: FROM, on: null, k: 0, cool: 0, shells: [], n: 0, guns: [-1, 1].map((s) => ({ s, z: G.z + FROM, yaw: 0, up: 0.5, mf: 0 })) };
    radio('guard', 'Guard artillery, on the road ahead of you.', 'Keep your aim on a target and we’ll shell it.');
    tone(90, 130, 0.8, 'sawtooth', 0.05);
    return;
  }
  a.t += dt;
  /* (a roof, water, a crossing or the train coming up: they can't follow you there) */
  const end = G.z + Math.max(AHEAD, a.d) + G.v * LEAVE,
    out = [...G.L.towers, ...G.L.gates].some((q) => q.z > G.z - 5 && q.z - 12 < end) || !FREE.includes(biomeAt(end)) || covered(G.L, end) || !!G.train || !!G.L.hops?.some((q) => q.z < end && q.z + q.len > G.z) || G.L.forks.some((q) => q.zc - 40 < end && q.zc + 120 > G.z);
  const go = (a.t > STAY - LEAVE && !G.orb) || out || !!G.wid || !!G.boss || !!G.cave || !!G.af;
  if (go && !a.bye) {
    a.bye = a.t;
    a.on = null;
    if (on && !G.boss && !G.cave && !G.af) radio('guard', 'Guard artillery, breaking off to reload.', a.n ? 'Good shooting, Guard Vector One.' : 'Good luck, Guard Vector One.');
  }
  /* the Gyre: they turn on it by themselves the moment they can see it */
  const ball = a.bye == null && a.d < 125 ? orbMark() : null;
  if (ball && a.on !== ball) {
    a.on = ball;
    a.k = a.off = 0;
    a.cool = Math.min(a.cool, 0.35);
    if (!a.orb) radio('guard', 'Guard artillery, open fire!', 'All guns on that thing!');
    a.orb = 1;
  } else if (!ball && a.on && isOrb(a.on)) a.on = null;
  /* you catch them up, they keep with you a little way ahead, then slow and drop back */
  if (a.bye == null) a.d -= Math.min(G.v * 0.55, (a.d - AHEAD) * 1.2) * dt;
  for (const g of a.guns) {
    const ahead = a.bye != null ? a.d - Math.min((a.t - a.bye) ** 2 * 9, (a.t - a.bye) * G.v * 0.8) : a.d;
    g.z = G.z + ahead + Math.sin(a.t * 0.7 + g.s) * 1.2;
    g.mf = Math.max(0, g.mf - dt);
    const p = gunAt(g),
      w = a.on ? place(a.on) : null,
      yaw = w ? Math.atan2(w[0] - p[0], w[2] - p[2]) : 0,
      up = w ? 0.45 + Math.min(0.5, Math.hypot(w[0] - p[0], w[2] - p[2]) / 400) : 0.5;
    g.yaw += (yaw - g.yaw) * Math.min(1, dt * 7);
    g.up += (up - g.up) * Math.min(1, dt * 5);
  }
  a.cool -= dt;
  if (ball && on) {
    if (a.cool <= 0) fire(ball);
  } else if (a.bye == null && a.d < AHEAD + 8 && on) {
    const t = target();
    /* (your aim can slip off for a moment, or cross something else, without losing the mark) */
    if (a.on && !live(a.on)) a.on = null;
    if (fair(t) && t === a.on) (a.k += dt), (a.off = 0);
    else if (!a.on || (a.off = (a.off ?? 0) + dt) > 0.35) {
      a.on = fair(t) ? t : null;
      a.k = a.off = 0;
    }
    if (a.on && a.k >= MARK && a.cool <= 0) fire(a.on);
  }
  for (const s of a.shells) {
    s.t += dt;
    if (s.t < 0 || s.done) continue;
    if (!s.out) {
      s.out = 1;
      a.guns[s.g].mf = 0.18;
      s.from = muzzle(a.guns[s.g]);
      crunch(0.35, 0.25, 260);
      tone(140, 50, 0.25, 'square', 0.06);
    }
    if (isOrb(s.o) ? orbMark() : live(s.o)) s.to = place(s.o);
    if (s.t >= FLY) land(s);
  }
  a.shells = a.shells.filter((s) => !s.done);
  if (a.bye != null && a.t - a.bye > LEAVE && !a.shells.length) G.art = null;
}
type Gun = NonNullable<typeof G.art>['guns'][number];
type Shell = NonNullable<typeof G.art>['shells'][number];
/** the ground under one, and the end of its barrel */
/** (its height follows the ground as it's drawn, down every slope, so it's never left driving on air) */
export const gunAt = (g: Gun): V3 => [X(g.z) + g.s * blend(g.z, (b) => (b === 'city' ? 8 : LANE)), Y(g.z) + blend(g.z, floorOf), g.z];
export function muzzle(g: Gun): V3 {
  const p = gunAt(g),
    l = 9;
  return [p[0] + Math.sin(g.yaw) * Math.cos(g.up) * l, p[1] + 4.2 + Math.sin(g.up) * l, p[2] + Math.cos(g.yaw) * Math.cos(g.up) * l];
}
/** a shell's place on its arc */
export function shellAt(s: Shell, t = s.t): V3 {
  const k = Math.max(0, Math.min(1, t / FLY)),
    d = Math.hypot(s.to[0] - s.from[0], s.to[2] - s.from[2]);
  return [s.from[0] + (s.to[0] - s.from[0]) * k, s.from[1] + (s.to[1] - s.from[1]) * k + 4 * k * (1 - k) * Math.min(24, 6 + d * 0.12), s.from[2] + (s.to[2] - s.from[2]) * k];
}
function fire(o: Target) {
  const a = G.art!,
    to = place(o);
  a.cool = isOrb(o) ? 1.3 : AGAIN;
  a.shells.push(...[0, 1].map((g) => ({ g, o, t: -0.05 - g * 0.22, from: to, to })));
  if (isOrb(o)) return;
  if (!a.n) announce('Target marked. The artillery is firing.');
  popText(o.sx!, o.sy! - (o.sr ?? 10) - 12, 'Marked', '#9ff3ff', 0.9);
}
function land(s: Shell) {
  const o = s.o;
  s.done = 1;
  if (isOrb(o)) {
    /* (it bursts on the armour: shut, nothing gets through) */
    if (!orbMark()) return;
    glance(22, '#7fe8ff');
    return crunch(0.45, 0.4, 420);
  }
  if (!live(o)) return;
  const x = o.sx,
    y = o.sy!,
    /* (about what your own cannon does in a second and a half: a real help, but the shooting is still yours) */
    dmg = 5 + Math.floor(G.sector / 3);
  boom(x, y, 26, '#7fe8ff', true);
  crunch(0.5, 0.4, 420);
  G.art!.n++;
  if (o.ff) return void hitGate(o as Gate, x, y, dmg);
  if (o.tw) return byFriend(() => hitTower(o as Tower, x, y, dmg));
  o.hp -= dmg;
  o.hit = 0.15;
  if (o.hp <= 0) byFriend(() => kill(o));
}
