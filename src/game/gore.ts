/* Living things bleed; machines blow up (from Chris). A creature of the hive's that's shot down bursts into lumps and blood (bloodyDeath), the Hive Queen
   and the Matriarch bleed from every part you shoot off (bossBleeds), and so does the Devourer: every shot that lands on a ring squirts a little; a broken ring bursts open and goes on pumping for a while, then dribbles; and when
   it dies it bleeds from end to end as it comes down. Blood flies in the world itself, falls, and pools on the sand, or splashes the walls of a tunnel (drawn in render/gore.ts). */
import { inArkSector } from '../level/orbit';
import { crunch, tone } from '../audio/sfx';
import { H, TYPES, W } from '../config';
import { biomeAt, groundAt, X, Y } from '../level/track';
import { C } from '../render/camera';
import { S as PS } from '../settings';
import { G } from '../state';
import type { Biome, Boss, Enemy, EnemyType, Target, V2, V3 } from '../types';
import { vr } from '../vr/flag';
import { bWorld } from './bossShape';
import { along, headUp, mouth, RINGS, SEGS, shows, wide, type Worm } from './wormShape';

export interface Drop { p: V3; v: V3; t: number; life: number; r: number; mist?: 1; /** out in space: a round glob that just drifts; oil if a machine's */ glob?: 1; oil?: 1; /** a lump of what it came out of: its colour, and how it's turning */ gib?: string; a?: number }
export interface Pool { p: V3; r: number; to: number; t: number; a: number; /** how the ground slopes there, across and along */ sl?: [number, number] }
/** a hole in it: how far along its body (or -1, its mouth), how hard it's pumping, and since when */
interface Wound { k: number; pw: number; t: number; life: number; next: number; /** (not in the worm: where it is, and which way it faces) */ at?: () => [V3, V3] | null }
export const gore = { drops: [] as Drop[], pools: [] as Pool[], splats: [] as Splat[], wounds: [] as Wound[], glass: [] as { x: number; y: number; r: number; t: number; a: number; /** oil, out of a machine */ oil?: 1; /** wiped off: how long ago */ off?: number }[], /** what the wipers drag along with them, and how long ago */ smears: [] as { side: -1 | 1; r: number; a0: number; a1: number; t: number; oil?: 1 }[], /** the wipers: how far into a sweep, or null when they're down */ wipe: null as number | null };
/** a splash on a tunnel's wall, roof or floor, flat against it: where, how big, which way the wall runs (u across the tunnel, w along it) and how steep it is */
export interface Splat { p: V3; u: V3; w: V3; r: number; t: number; a: number; steep: number }
/** the tunnel's own cross-section at a place along it, measured from the rail (render/world.ts, which draws it, says) */
export const shape: { at?: (z: number) => V2[] } = {};
const SHUT: Biome[] = ['tube', 'hall', 'cave', 'grot', 'bldg', 'under', 'bay', 'coil', 'works'];
/** walls all round, so blood goes on them, and never gathers on the floor (from Chris) */
const shut = (z: number) => (G.af ? !!(G.af.grot || G.af.hall) : SHUT.includes(biomeAt(z)));
/** out in space nothing falls: blood and oil hang there in globs, and drift (from Chris) */
/* (not in the mothership or along its trench: close to, big grey globs of oil in there looked like asteroids, from Chris) */
const adrift = (z: number) => (G.af ? !!G.af.space : G.L.pas ? G.L.pas.to !== 'ark' : biomeAt(z) === 'space' && !inArkSector());
function globs(p: V3, n: number, pw: number, oil?: 1) {
  for (let i = 0; i < n && gore.drops.length < most(); i++) {
    const a = R() * 6.283,
      y = R() * 2 - 1,
      s = Math.sqrt(1 - y * y),
      f = pw * (0.25 + R() * 0.75);
    gore.drops.push({ p: [...p], v: [Math.cos(a) * s * f, y * f, Math.sin(a) * s * f], t: 0, life: 7 + R() * 5, r: (0.35 + R() ** 2 * 1.5) * (oil ? 0.5 : 1), glob: 1, a: R() * 6, ...(oil ? { oil } : {}) });
  }
}
export const POOL = 26,
  GLASS = 6;
let run: unknown = null,
  land: unknown = null,
  live = false;
/** what bleeds (from Chris: the carrion ray, neon worm, lantern jelly and glider ray are machines, and don't). The rest are vehicles, aircraft and mines, and still go up in a fireball */
const LIVING = new Set<EnemyType>(['stalker', 'crestguard', 'spitter', 'lamprey', 'brood', 'creeper', 'sandwasp', 'frostmoth', 'dragon', 'eel']);
export const bleeds = (e: { type?: EnemyType; nest?: number; ap?: unknown }) => !!e.type && !e.ap && (LIVING.has(e.type) || (e.type === 'wisp' && e.nest != null));
/** (not the Whiteout: it's built like an animal, but it's a mech, from Chris) */
export const bossBleeds = (b: Boss | null) => b?.kind === 'hivequeen' || b?.kind === 'matriarch';
const hot = new WeakMap<object, number>(),
  R = Math.random;
const most = () => (PS.calm ? 70 : vr.on ? 130 : 230);

/** blood thrown out of p, mostly along d */
export function spurt(p: V3, d: V3, n: number, pw: number) {
  n = Math.round(n * (PS.calm ? 0.35 : 1));
  if (adrift(p[2])) return globs(p, Math.ceil(n * 0.55), pw * 0.45);
  for (let i = 0; i < n && gore.drops.length < most(); i++) {
    const mist = i % 4 === 3,
      a = R() * 6.283,
      y = R() * 2 - 1,
      s = Math.sqrt(1 - y * y),
      f = pw * (mist ? 0.4 : 0.55 + R() * 0.75),
      w = pw * (mist ? 0.45 : 0.4);
    gore.drops.push({
      p: [p[0] + (R() - 0.5) * 3, p[1] + (R() - 0.5) * 3, p[2] + (R() - 0.5) * 3],
      v: [d[0] * f + Math.cos(a) * s * w, d[1] * f + y * w + pw * 0.3, d[2] * f + Math.sin(a) * s * w],
      t: 0,
      life: mist ? 0.7 + R() * 0.5 : 3,
      r: mist ? 6 + R() * 7 : 0.7 + R() ** 2 * 2.3,
      ...(mist ? { mist: 1 as const } : {}),
    });
  }
}
/** where a wound is, and which way it faces: the side of its body you can see */
function hole(w: Worm, k: number): [V3, V3] {
  const a = k < 0 ? mouth(w) : along(w, k),
    d: V3 = [C.x - a[0], (C.y - a[1]) * 0.4, C.z - a[2]],
    n = Math.hypot(...d) || 1,
    u: V3 = [d[0] / n, d[1] / n, d[2] / n],
    r = k < 0 ? 3 : wide(k * SEGS) * 0.95;
  return [[a[0] + u[0] * r, a[1] + u[1] * r, a[2] + u[2] * r], u];
}
const ringAt = (i: number) => (RINGS[i] + 0.5) / SEGS;
const wet = (big: number) => {
  crunch(0.22 * big, 0.5 * big, 520);
  tone(190, 52, 0.35, 'sine', 0.13 * big);
};
/** a few drops on your own glass, at the edges of the view (in the headset, on the pane fixed in the cockpit; never with Reduce motion) */
/** It's a treat, not a chore (from Chris): something lands on the glass for a few seconds at most, then nothing more does for a good while. */
const SPELL = 3,
  QUIET = 30;
let spell = 0,
  quiet = 0;
function onGlass(n: number, oil?: 1, last = false) {
  if (PS.calm || (quiet > 0 && !last)) return;
  if (!spell || last) spell = SPELL;
  for (let i = 0; i < n && gore.glass.length < 9; i++) {
    const s = R() < 0.5 ? 0.05 + R() * 0.2 : 0.75 + R() * 0.2;
    gore.glass.push({ x: s, y: 0.12 + R() * 0.38, r: 7 + R() * 15, t: -R() * 0.35, a: R() * 6, oil });
  }
}
/* The wipers: they come on by themselves, once, after a splattering (from Chris). There are two, one for each side,
   lying out of sight along the bottom; they swing up as far as the edge of the middle, where you aim, and back down. */
export const WIPE = 1.25;
const DOWN = 1.68,
  IN = -0.14;
/** how far over a wiper is, that far into a sweep: 0 is straight up, more is toward the side of the view */
export const wiperAt = (t: number) => {
  const u = Math.min(1, Math.max(0, t / WIPE)) * 2,
    k = u > 1 ? 2 - u : u;
  return DOWN + (IN - DOWN) * k * k * (3 - 2 * k);
};
/** where the left one turns (the right one mirrors it), and how long it is */
export const pivot = () => [W * 0.3, H * 1.03],
  blade = () => Math.hypot(W * 0.3, H * 0.96);
function stepWipers(dt: number) {
  for (const q of gore.glass) if (q.off != null) q.off += dt;
  for (const q of gore.smears) q.t += dt;
  quiet = Math.max(0, quiet - dt);
  if (spell) {
    spell = Math.max(0, spell - dt);
    if (!spell) quiet = QUIET;
  }
  gore.smears = gore.smears.filter((q) => q.t < 0.9);
  if (gore.wipe == null) {
    /* (once, when it's all landed; a splash or two just runs off) */
    if (spell || G.cut || gore.glass.filter((q) => q.off == null).length < 3) return;
    gore.wipe = 0;
    crunch(0.07, 0.5, 900);
    tone(210, 330, 0.5, 'triangle', 0.03);
    tone(320, 200, 0.5, 'triangle', 0.025, WIPE / 2);
    return;
  }
  const a = wiperAt(gore.wipe),
    b = wiperAt((gore.wipe += dt));
  for (const q of gore.glass) {
    if (q.off != null || q.t < 0) continue;
    const side = q.x < 0.5 ? -1 : 1,
      dx = pivot()[0] - (side < 0 ? q.x : 1 - q.x) * W,
      dy = pivot()[1] - q.y * H,
      at = Math.atan2(dx, dy);
    if (at < Math.min(a, b) || at > Math.max(a, b)) continue;
    q.off = 0;
    gore.smears.push({ side, r: Math.hypot(dx, dy), a0: at, a1: at + (b < a ? -0.2 : 0.2), t: 0, oil: q.oil });
  }
  if (gore.wipe >= WIPE) {
    gore.wipe = null;
  }
}
/** ring i bursts; or with -1, its throat */
export function burstRing(w: Worm, i: number) {
  const k = i < 0 ? -1 : ringAt(i),
    [p, d] = hole(w, k);
  spurt(p, d, 60, 44);
  gore.wounds.push({ k, pw: 1, t: 0, life: i < 0 ? 1.6 : 9, next: 0.12 });
  onGlass(Math.hypot(p[0] - C.x, p[1] - C.y, p[2] - C.z) < 130 ? 4 : 2);
  wet(1);
}
/** beaten: it opens up all along its length */
export function bleedOut() {
  for (let i = 0; i < 9; i++) gore.wounds.push({ k: 0.02 + i * 0.085, pw: 1.25, t: -i * 0.16, life: 3.4, next: 0 });
  gore.wounds.push({ k: -1, pw: 1.5, t: 0, life: 3, next: 0 });
  onGlass(7, undefined, true);
  wet(1.5);
}
/** one more gout, part-way through dying */
export function gout(w: Worm) {
  const [p, d] = hole(w, R() * 0.7);
  spurt(p, d, 26, 46);
  wet(0.8);
}

/** where a boss is bleeding from: one of its parts, or with -1 its heart */
function part(b: Boss, i: number): [V3, V3] | null {
  if (G.boss !== b) return null;
  const p = i < 0 ? (b.def.coreAt?.(b) ?? [0, 0, 0]) : b.def.pos!(i, b),
    a = bWorld(p[0], p[1], p[2], 0),
    d: V3 = [C.x - a[0], (C.y - a[1]) * 0.4, C.z - a[2]],
    n = Math.hypot(...d) || 1,
    u: V3 = [d[0] / n, d[1] / n, d[2] / n];
  return [[a[0] + u[0] * 4, a[1] + u[1] * 4, a[2] + u[2] * 4], u];
}
/** one of its parts shot off */
export function partOff(b: Boss, i: number) {
  const o = part(b, i);
  if (!o) return;
  spurt(...o, 55, 40);
  lumps(o[0], 4, 2.6, b.def.col);
  gore.wounds.push({ k: 0, pw: 0.9, t: 0, life: 7, next: 0.12, at: () => part(b, i) });
  onGlass(Math.hypot(o[0][0] - C.x, o[0][1] - C.y, o[0][2] - C.z) < 150 ? 4 : 2);
  wet(1);
}
/** beaten: it bleeds from everywhere at once as it goes down */
export function bossBleedOut(b: Boss) {
  b.segs.forEach((g, n) => gore.wounds.push({ k: 0, pw: 1.1, t: -n * 0.14, life: 3.2, next: 0, at: () => part(b, g.i) }));
  gore.wounds.push({ k: 0, pw: 1.6, t: 0, life: 3.4, next: 0, at: () => part(b, -1) });
  onGlass(7, undefined, true);
  wet(1.5);
}
export function bossGout(b: Boss) {
  const n = Math.floor(R() * (b.segs.length + 1)) - 1,
    o = part(b, n < 0 ? -1 : b.segs[n].i);
  if (!o) return;
  spurt(...o, 30, 44);
  lumps(o[0], 1, 2.4, b.def.col);
  wet(0.8);
}
/** torn off and falling, trailing blood */
function lumps(p: V3, n: number, r: number, col: string) {
  for (let i = 0; i < n && gore.drops.length < most() + 20; i++) {
    const a = R() * 6.283,
      v = 6 + R() * 13;
    gore.drops.push({ p: [...p], v: [Math.cos(a) * v, 7 + R() * 15, Math.sin(a) * v], t: 0, life: 4, r: r * (0.6 + R() * 0.7), gib: i % 3 ? col : FLESH, a: R() * 6 });
  }
}
const FLESH = '#4fae1c';
const spot = (e: Enemy): V3 => [X(e.z) + e.ox, Y(e.z) + e.oy + TYPES[e.type].r * 0.3, e.z];
/** clearing out a real crowd is messy (from Chris: only in very congested fights, so it's fun and never in the way): with plenty still on you and several just
    shot down. Creatures leave blood, and machines oil */
let thick = 0;
const ABOUT = 5,
  CROWD = 9,
  /** or, where there are never that many about: this many shot down in quick succession, the last of them close */
  FLURRY = 2.4;
export function splatter(e: Enemy) {
  /* (a long chain is a lot of pieces, but only one enemy) */
  const w = e.grp ? 0.25 : 1;
  thick = Math.min(6, thick + w);
  if (adrift(e.z) && !bleeds(e)) globs(G.af && e.ap ? [e.ap.x, e.ap.y, e.ap.z] : spot(e), PS.calm ? 4 : e.grp ? 4 : 11, 11, 1);
  if (G.L.pas) return;
  const near = G.af && e.ap ? Math.hypot(e.ap.x - C.x, e.ap.y - C.y, e.ap.z - C.z) < 320 : e.z - G.z < 130;
  let about = 0;
  for (const o of G.en) if (o !== e && !o.gone && o.type !== 'pu' && o.sx != null) about += o.grp ? 0.25 : 1;
  if (near && ((about >= ABOUT && about + thick >= CROWD) || thick >= FLURRY)) onGlass(3, bleeds(e) ? undefined : 1);
}
/** a shot lands on it, and it lives */
export const nick = (e: Enemy) => spurt(spot(e), [0, 0.2, -1], 4, 16);
/** it doesn't blow up: it bursts */
export function bloodyDeath(e: Enemy, col: string) {
  const p = spot(e),
    r = TYPES[e.type].r,
    /* (long chains of segments: a little from each) */
    k = e.grp ? 0.45 : 1;
  spurt(p, [0, 0.35, -0.3], Math.round((14 + r * 5) * k), 15 + r * 3);
  /* (in a tunnel it hits the walls, all round) */
  if (!G.af && shut(e.z))
    for (let i = 0; i < (PS.calm ? 5 : 12) * k && gore.drops.length < most() + 14; i++) {
      const a = -0.5 + (i / (PS.calm ? 5 : 12)) * 4.2 + R() * 0.3,
        f = (biomeAt(e.z) === 'grot' ? 105 : 62) + R() * 45;
      gore.drops.push({ p: [...p], v: [Math.cos(a) * f, Math.sin(a) * f + 6, (R() - 0.1) * 40], t: 0, life: 3, r: 1.6 + R() * 1.7 });
    }
  lumps(p, Math.round((PS.calm ? 3 : 6) * k), Math.min(2.4, r * 0.42), col);
  crunch(0.26, 0.45, 520);
  tone(190, 52, 0.3, 'sine', 0.13);
}

/** how high the ground is, wherever blood falls */
function floor(x: number, z: number) {
  if (G.af) return G.af.ground;
  const u = x - X(z),
    s = shape.at?.(z);
  if (!s) return Y(z) + groundAt(z);
  /* (the ground just as it's drawn, facet for facet, so nothing on it is ever seen to float) */
  let v = Infinity;
  for (let j = 0; j < s.length; j++) {
    const a = s[j],
      b = s[(j + 1) % s.length];
    if (a[0] === b[0] || (u - a[0]) * (u - b[0]) > 0) continue;
    v = Math.min(v, a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0]));
  }
  return Y(z) + (v < Infinity ? v : groundAt(z));
}
/** has it reached a tunnel's wall? If so, where on it, and which way the wall runs there */
function onWall(p: V3): { at: V3; u: V3; w: V3; up: number } | null {
  const s = shape.at?.(p[2]);
  if (!s) return null;
  const [x, y] = [p[0] - X(p[2]), p[1] - Y(p[2])];
  let inside = false,
    best = Infinity,
    hit: { q: V2; t: V2 } | null = null;
  for (let j = 0; j < s.length; j++) {
    const a = s[j],
      b = s[(j + 1) % s.length],
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      l = dx * dx + dy * dy;
    if (l < 1e-6) continue;
    if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) / dy) * dx) inside = !inside;
    const k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)),
      q: V2 = [a[0] + dx * k, a[1] + dy * k],
      d = Math.hypot(x - q[0], y - q[1]);
    if (d < best) (best = d), (hit = { q, t: [dx / Math.sqrt(l), dy / Math.sqrt(l)] });
  }
  if (inside || !hit) return null;
  const { q, t } = hit,
    /* (a hair in from the wall, toward the middle) */
    n: V2 = -t[1] * -q[0] + t[0] * -q[1] > 0 ? [-t[1], t[0]] : [t[1], -t[0]],
    z = p[2];
  return { at: [X(z) + q[0] + n[0] * 0.25, Y(z) + q[1] + n[1] * 0.25, z], u: [t[0], t[1], 0], w: [X(z + 0.5) - X(z - 0.5), Y(z + 0.5) - Y(z - 0.5), 1], up: n[1] };
}

/** the worm, each step it's in sight: tg is what of it can be shot */
export function stepGore(w: Worm | null, tg: (Target & { i?: number })[] = [], b?: Boss) {
  worm = w;
  fresh();
  if (!w) return;
  /* a squirt for each hit that lands */
  for (const t of tg) {
    const was = hot.get(t) ?? 0,
      h = t.hit ?? 0;
    hot.set(t, h);
    if (h <= was || t.gone) continue;
    const i = t.i ?? -1;
    if (i < 0 ? !headUp(b ?? ({ wm: w } as Boss)) : !shows(w, RINGS[i])) continue;
    const [p, d] = hole(w, i < 0 ? -1 : ringAt(i));
    spurt(p, d, 5, 26);
  }
}
let worm: Worm | null = null;
function fresh() {
  if (run !== G || land !== G.L) {
    gore.drops = [];
    gore.pools = [];
    gore.splats = [];
    gore.wounds = [];
    gore.glass = [];
    gore.smears = [];
    gore.wipe = null;
    thick = spell = quiet = 0;
    run = G;
    land = G.L;
    live = false;
  }
  /* (into the fight, where the ground is somewhere else: only what's still in it goes on bleeding) */
  if (!!G.af !== live) {
    live = !!G.af;
    gore.pools = [];
  }
}
/** everything that's bleeding, each step */
export function stepBlood(dt: number) {
  fresh();
  /* (a kill counts toward the crowd for a few seconds) */
  thick = Math.max(0, thick - dt * 0.7);
  stepWipers(dt);
  for (const q of gore.glass) q.t += dt;
  gore.glass = gore.glass.filter((q) => q.t < GLASS && (q.off ?? 0) < 0.12);
  const b = G.boss;
  if (b && bossBleeds(b) && b.phase === 'fight')
    for (const t of [...b.segs, b.core]) {
      const was = hot.get(t) ?? 0,
        h = t.hit ?? 0;
      hot.set(t, h);
      if (h <= was || t.gone || t.sx == null) continue;
      const o = part(b, t === b.core ? -1 : (t as { i: number }).i);
      if (o) spurt(...o, 5, 24);
    }
  for (const o of gore.wounds) {
    if ((o.t += dt) < 0 || (o.next -= dt) > 0) continue;
    const left = 1 - o.t / o.life,
      /* (it pumps, slower and slower) */
      beat = PS.calm ? 0.5 : 0.35 + 0.65 * Math.max(0, Math.sin(o.t * 7.5)) ** 2;
    o.next = 0.05 + (1 - left) * 0.16;
    const w = worm;
    if (!o.at && (!w || (o.k >= 0 && !shows(w, Math.round(o.k * SEGS))))) continue;
    const at = o.at ? o.at() : hole(w!, o.k);
    if (!at) continue;
    const [p, d] = at;
    spurt(p, d, Math.max(1, Math.round(5 * beat * o.pw * (0.35 + left))), (12 + 34 * beat * left) * o.pw);
  }
  gore.wounds = gore.wounds.filter((o) => o.t < o.life);
  const more: Drop[] = [];
  for (const q of gore.drops) {
    q.t += dt;
    if (q.glob || (q.gib && adrift(q.p[2]))) {
      /* (flung out, then slowing to a drift; it never falls) */
      const s = Math.exp(-0.75 * dt);
      q.v = [q.v[0] * s, q.v[1] * s, q.v[2] * s];
      q.p = [q.p[0] + q.v[0] * dt, q.p[1] + q.v[1] * dt, q.p[2] + q.v[2] * dt];
      if (q.gib) q.a = (q.a ?? 0) + dt * 1.6;
      continue;
    }
    if (q.mist) {
      const s = Math.exp(-2.4 * dt);
      q.v = [q.v[0] * s, q.v[1] * s - 5 * dt, q.v[2] * s];
    } else q.v[1] -= 46 * dt;
    q.p = [q.p[0] + q.v[0] * dt, q.p[1] + q.v[1] * dt, q.p[2] + q.v[2] * dt];
    if (q.mist) continue;
    if (q.gib) {
      q.a = (q.a ?? 0) + dt * 5;
      if (!PS.calm && R() < dt * 9 && gore.drops.length < most()) more.push({ p: [...q.p], v: [0, 0, 0], t: 2.2, life: 3, r: 0.8 });
    }
    if (!G.af && shut(q.p[2])) {
      const o = onWall(q.p);
      if (!o) continue;
      if (q.gib) {
        /* (a lump drops off the wall, and lies on the floor) */
        const lies = o.up > 0.6;
        q.p = [o.at[0], o.at[1] + (lies ? q.r * 0.3 : 0), o.at[2]];
        q.v = lies ? [0, 0, 0] : [0, Math.min(0, q.v[1]), 0];
        if (lies) q.a = (q.a ?? 0) - dt * 5;
        if (R() > dt * 3) continue;
      } else q.t = 99;
      if (q.r < 1.1) continue;
      gore.splats.push({ p: o.at, u: o.u, w: o.w, r: Math.min(4.2, 0.9 + q.r * 1.1), t: 0, a: R() * 6, steep: Math.sqrt(Math.max(0, 1 - o.up * o.up)) });
      if (gore.splats.length > 44) gore.splats.shift();
      continue;
    }
    const y = floor(q.p[0], q.p[2]);
    if (q.p[1] > y) continue;
    if (q.gib) {
      /* (it lies where it fell) */
      q.p[1] = y + q.r * 0.3;
      if (q.v[1] < -3) crunch(0.05, 0.12, 480);
      q.v = [0, 0, 0];
      q.a = (q.a ?? 0) - dt * 5;
    } else q.t = 99;
    /* (none lies on water) */
    if (q.r < 1.1 || (!G.af && biomeAt(q.p[2]) === 'lake')) continue;
    /* into a pool that's there already, or a new one */
    const tight = shut(q.p[2]);
    const at = !tight && gore.pools.find((o) => Math.hypot(o.p[0] - q.p[0], o.p[2] - q.p[2]) < o.r + 3);
    if (at) (at.to = Math.min(at.sl && Math.hypot(...at.sl) > 0.12 ? 6 : 11, at.to + q.r * 0.35)), (at.t = Math.min(at.t, 3));
    else if (gore.pools.length < (tight ? 40 : 24)) {
      const [x, z] = [q.p[0], q.p[2]],
        sl: [number, number] | undefined = G.af ? undefined : [(floor(x + 2.5, z) - floor(x - 2.5, z)) / 5, (floor(x, z + 2.5) - floor(x, z - 2.5)) / 5];
      gore.pools.push({ p: [x, y + 0.35, z], r: q.r, to: tight ? 1 + q.r : 2.5 + q.r * 1.6, t: 0, a: R() * 6, sl });
    }
  }
  gore.drops = [...gore.drops, ...more].filter((q) => q.t < q.life && (G.af || q.p[2] > C.z - 4));
  for (const o of gore.splats) o.t += dt;
  gore.splats = gore.splats.filter((o) => o.t < POOL && !live && o.p[2] > G.z - 20);
  for (const o of gore.pools) (o.t += dt), (o.r += (o.to - o.r) * Math.min(1, dt * 2.5));
  gore.pools = gore.pools.filter((o) => o.t < POOL && (live || o.p[2] > G.z - 20));
}
