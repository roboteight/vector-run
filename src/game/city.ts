/* What goes on in a city and beside an expressway: traffic that keeps its lanes and stops at the lights; rooftop guns
   and enemy roadblocks; jumpers who throw themselves at you from a roof; and low air bridges you go over or duck under.
   Laid out in level/city.ts, drawn in render/city.ts. */
import { mark } from './goals';
import { downed } from './tally';
import { caveDown, caveTargets } from './caveIce';
import { passDown, passTargets } from './passage';
import { trenchGunDown, trenchTargets } from './trench';
import { archDown, iceTargets } from './iceArch';
import { blockadeDown, blockadeMissed } from './escort';
import { GUN, H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { covered, ends, isCity, laneAt, laneRun, LANES, STREET, takeStreet } from '../level/city';
import { biomeAt, BX, hopOff, LOW, openSky, streetsAt, X, Y, zoneAt } from '../level/track';
import { hsh } from '../level/rng';
import { boom, popText } from '../render/fx';
import { S } from '../settings';
import { aimX, G, inp, mode } from '../state';
import type { Slab, Car, CarKind2, CaveBit, CityBit, Enemy, Game, Hop, Span, V3, RoadBlock, IceBit } from '../types';
import { hint } from '../ui/hints';
import { onAir, radio } from '../ui/radio';
import { rollNow } from '../ui/rollWarn';
import { blastAt } from './blast';
import { dropped, LIES, lights, SAG, sagAt, TOPPLE } from './cityShape';
import { GROUND, isGround } from './groundShape';
import { civLen, tailNumber } from './civShape';
import { hurt, kill, live, shootAt } from './combat';
import { maxShield } from './upgrades';

/** what's on the roads, and how common each is (emergency vehicles only now and then) */
const MIX: [CarKind2, number][] = [['sedan', 4], ['coupe', 3], ['wagon', 3], ['farmtruck', 2], ['camper', 2], ['muscle', 2], ['taxi', 3], ['suv', 3], ['pickup', 3], ['sport', 3], ['van', 3], ['bigsuv', 2], ['offroad', 2], ['offroadopen', 2], ['police', 1], ['policesuv', 0.7], ['ambulance', 0.7], ['firetruck', 0.6]];
/** how far ahead traffic goes */
const AHEAD = 235;
const SPEED: Record<CarKind2, number> = { coupe: 18, muscle: 23, camper: 12, farmtruck: 13, wagon: 15, hoverpod: 21, sedan: 16, taxi: 17, sport: 24, van: 13, pickup: 14, suv: 15, bigsuv: 14, offroad: 15, offroadopen: 16, police: 20, policesuv: 19, ambulance: 18, firetruck: 15, hover: 22 };
const TOUGH: Record<CarKind2, number> = { coupe: 2, muscle: 2, camper: 4, farmtruck: 3, wagon: 3, hoverpod: 2, sedan: 2, taxi: 2, sport: 2, van: 3, pickup: 3, suv: 4, bigsuv: 4, offroad: 3, offroadopen: 3, police: 3, policesuv: 4, ambulance: 5, firetruck: 7, hover: 2 };

/** everything here you can shoot that's on screen */
export function cityTargets(): CityBit[] {
  const c = G.L.city,
    up = (o: CityBit) => !o.gone && o.sx != null;
  return [...iceTargets(), ...caveTargets(), ...passTargets(), ...trenchTargets(), ...(c ? [...c.guns, ...c.props, ...(c.spans as CityBit[]), ...c.lights.values(), ...c.roads.flatMap((r) => [...r.posts, ...r.bars]), ...c.spans.flatMap((s) => s.slabs ?? [])] : []), ...(G.traf?.cars ?? [])].filter(up);
}

/* ---------- traffic ---------- */
/** seconds within which a second hit counts as meaning it, and before you're told again */
const MEANT = 4,
  AGAIN = 30;
/** one of your shots hit a civilian: one can be a stray, but the second in a few seconds gets you told off (as soon as the
    radio is free) */
export function civilianHit() {
  const c = (G.civ ??= { last: -99, told: -99 }),
    now = performance.now() / 1000,
    meant = now - c.last < MEANT;
  c.last = now;
  if (!meant || now - c.told < AGAIN || onAir()) return;
  c.told = now;
  radio('base', 'Check your fire! Those are civilians!', 'Save it for the enemy, Guard Vector One.');
}
function car(kind: CarKind2, x: number, y: number, z: number, dir: -1 | 1, more: Partial<Car> = {}): Car {
  const v = SPEED[kind] * (0.85 + Math.random() * 0.3),
    hp = TOUGH[kind];
  return { ct: 1, kind: 'car', car: kind, x, y, z, v, want: v, dir, cx: 0, col: Math.floor(Math.random() * 6), hp, max: hp, hit: 0, t: Math.random() * 6, ...more };
}
const any = () => {
  let r = Math.random() * MIX.reduce((s, m) => s + m[1], 0);
  return (MIX.find((m) => (r -= m[1]) < 0) ?? MIX[0])[0];
};
/** put a car where its lane is, this far along it */
function along(a: Car) {
  const [x, z, yaw] = laneAt(G.L, a.z, a.ln!, a.s!, a.cx);
  a.x = (biomeAt(a.z) === 'road' ? hopOff(G.L, z) : 0) + x;
  a.z = z;
  a.yaw = yaw;
  return a;
}
function traffic(dt: number) {
  const T = (G.traf ??= { cars: [], z: G.z + 10, t: 0 }),
    c = G.L.city!;
  T.t += dt;
  /* (after a checkpoint or a hidden path, start again from here) */
  if (T.z < G.z - 5 || T.z > G.z + AHEAD + 120) {
    T.cars = [];
    T.z = G.z + 10;
  }
  while (T.z < G.z + AHEAD) {
    const z = T.z,
      b = biomeAt(z),
      gap = () => (b === 'road' ? 7 + Math.random() * 8 : 13 + Math.random() * 15);
    T.z += gap();
    if (b !== 'city' && b !== 'road') continue;
    /* past the turn at either end, the road runs off to the side: there's traffic all along that too */
    const { z0, z1 } = ends(G.L, z);
    for (const [end, k] of [[z0, 0], [z1, 1]] as const)
      if (z <= end && T.z > end && biomeAt(end) === b)
        for (const ln of LANES[b]) {
          const to = laneRun(G.L, z, ln)[k],
            cx = b === 'city' ? streetsAt(G.L, end)[0] : 0;
          for (let s = Math.min(end, to) + 12 + Math.random() * 20; s < Math.max(end, to) - 4; s += 16 + gap() * 3) T.cars.push(along(car(any(), 0, LOW[b]!, end, ln > 0 ? 1 : -1, { ln, s, cx })));
        }
    if (z < z0 || z > z1) continue;
    const ln = LANES[b],
      i = Math.floor(Math.random() * ln.length),
      dir = ln[i] > 0 ? 1 : -1;
    if (b === 'city') {
      if (covered(G.L, z) || G.L.towers.some((t) => z > t.z - 8 && z < t.z + t.d + 8) || c.roads.some((r) => Math.abs(r.z - z) < 16) || c.stops.some((s) => Math.abs(s - z) < STREET / 2 + 3)) continue;
      /* now and then one that flies: just over the street lamps, well below the roofs (level with those, it looked parked on them) */
      const [main, ...others] = streetsAt(G.L, z);
      if (Math.random() < 0.16) {
        const to = Math.random() < 0.6 ? 1 : -1,
          ln = to * (10.5 + Math.random() * 1.5);
        T.cars.push(car(Math.random() < 0.5 ? 'hover' : 'hoverpod', main + ln, LOW.city! + 8.5 + Math.random() * 2.5, z, to, { cx: main, ln, s: z }));
      }
      T.cars.push(car(any(), main + ln[i], LOW.city!, z, dir, { cx: main, ln: ln[i], s: z }));
      /* (and the next streets', round a crossing) */
      for (const o of others) {
        const j = Math.floor(Math.random() * ln.length);
        T.cars.push(car(any(), o + ln[j], LOW.city!, z + 4, ln[j] > 0 ? 1 : -1, { cx: o, ln: ln[j], s: z + 4 }));
      }
    } else T.cars.push(along(car(any(), 0, LOW.road!, z, dir, { ln: ln[i], s: z })));
    /* and the side streets' own */
    const st = c.stops.find((s) => s > z && s <= T.z);
    if (b === 'city' && st)
      for (const d of [-1, 1] as const) {
        const c = streetsAt(G.L, st)[0];
        if (Math.random() < 0.8) T.cars.push(car(any(), c - d * (20 + Math.random() * 26), LOW.city!, st - d * 3.5, d, { cross: 1, cx: c }));
      }
  }
  const light = lights(T.t),
    foes = G.en.filter((e) => e.gv && !e.gone);
  for (const a of T.cars) {
    a.hit = Math.max(0, a.hit - dt);
    a.t += dt;
    const b = biomeAt(a.z);
    if (a.z < G.z - 14 || a.z > G.z + AHEAD + 40 || (b !== 'city' && b !== 'road')) {
      a.gone = 1;
      continue;
    }
    /* (its street runs on out of sight behind the buildings) */
    if (b === 'city' && !streetsAt(G.L, a.z).includes(a.cx)) {
      a.gone = 1;
      continue;
    }
    let go = SPEED[a.car];
    /* (nobody drives on into a wreck) */
    const w = G.crash && G.crash.t > 8 ? G.crash.p[2] - a.z : 0,
      stop = !!w && (a.cross ? Math.abs(w) < 34 : w * a.dir > 0 && Math.abs(w) < 46);
    if (a.cross) {
      /* held at the kerb until the avenue's light is red (and it's clear to get right across) */
      const x = a.x - a.cx,
        to = 17.5 - Math.abs(x);
      if (x * a.dir < 0 && to <= 0 && to > -7 && !(light === 'red' && T.t % 15 < 13)) go = 0;
      if (stop) go = 0;
      a.v += (go - a.v) * Math.min(1, dt * 3);
      a.x += a.v * a.dir * dt;
      if (Math.abs(a.x - a.cx) > 62) a.gone = 1;
      continue;
    }
    if (a.car !== 'hover' && a.car !== 'hoverpod') {
      if (b === 'city') {
        /* the light at the next corner, and any roadblock */
        for (const s of c.stops) {
          const d = (s - a.z) * a.dir - STREET / 2;
          if (light !== 'green' && d > 2 && d < 13) go = 0;
        }
        /* (nor through a building that stands across the avenue) */
        for (const t of G.L.towers) {
          const d = ((a.dir > 0 ? t.z : t.z + t.d) - a.z) * a.dir;
          if (d > -t.d && d < 9) go = 0;
        }
        for (const r of c.roads) {
          const d = (r.z - a.z) * a.dir;
          if (r.done !== 2 && d > 8 && d < 20) go = 0;
        }
      }
      /* keep off the bumper in front */
      for (const o of T.cars) {
        if (o === a || o.gone || o.cross || o.ln !== a.ln || o.cx !== a.cx) continue;
        const d = (o.s! - a.s!) * a.dir;
        const long = Math.max(0, civLen(a.car) + civLen(o.car) - 6);
        if (d > 0 && d < 12 + long) go = Math.min(go, o.v * (d < 8 + long ? 0.6 : 1));
      }
      /* armour goes straight through the traffic */
      if (foes.some((e) => Math.abs(e.z - a.z) < 6 && Math.abs(e.ox + hopOff(G.L, e.z) - a.x) < 4)) {
        a.gone = 1;
        if (a.sx != null) boom(a.sx, a.sy!, Math.max(8, a.sr ?? 8), '#ff9a3d', false);
        continue;
      }
    }
    if (stop) go = 0;
    /* (slower round the turn at the end) */
    const { z0, z1 } = ends(G.L, a.z);
    if (a.s! > z1 - 12 || a.s! < z0 + 12) go = Math.min(go, b === 'road' ? 15 : 8);
    a.v += (go - a.v) * Math.min(1, dt * (go < a.v ? 5 : 1.4));
    a.s! += a.v * a.dir * dt;
    along(a);
    /* (off out of sight) */
    const [from, to] = laneRun(G.L, a.z, a.ln!);
    if (a.s! < from || a.s! > to) a.gone = 1;
  }
  T.cars = T.cars.filter((a) => !a.gone);
  overhead(T, dt);
}
/** whether there's anything along here a plane would have to fly through: a tunnel, hall or other roof, or mountains, which reach out to either side as
    far as you can see. Nothing civilian ever flies there */
export const shutIn = (a: number, b: number) => {
  for (let z = a; z <= b; z += 10) if (biomeAt(z) === 'canyon' || !openSky(z)) return true;
  return false;
};
/** civilians in the air. A news helicopter holds station over a city's roofs now and then. Once or twice a sector an airliner or private jet crosses,
    far off: it keeps its distance ahead of you, beyond everything there is to fly through, so it's always behind the rest of the scene. You can't
    lock on to any of them or hit them */
function overhead(T: NonNullable<Game['traf']>, dt: number) {
  /* (the plane crash has the sky to itself) */
  if (G.crash) return void (T.air = undefined);
  T.airT = (T.airT ?? 4 + Math.random() * 12) - dt;
  const a = T.air;
  if (a) {
    a.t += dt;
    a.x += a.vx * dt;
    if (!a.far) {
      a.z += a.vz * dt;
      if (a.z < G.z + 12 || a.t > 40) T.air = undefined;
      return;
    }
    a.z = G.z + a.far;
    /* (it fades out before any mountains or tunnel come into view) */
    a.on = Math.max(0, Math.min(1, a.on + (shutIn(G.z, G.z + 380) ? -dt * 0.7 : dt * 0.7)));
    if (!a.on || Math.abs(a.x) > 620 || a.t > 60) T.air = undefined;
    return;
  }
  if (T.airT > 0) return;
  const s = Math.random() < 0.5 ? -1 : 1,
    big = Math.random() < 0.55;
  T.airT = 14 + Math.random() * 14;
  if (biomeAt(G.z + 150) === 'city' && Math.random() < 0.5) {
    if (!shutIn(G.z, G.z + 340))
      T.air = { k: 'newsheli', reg: tailNumber(), x: s * (30 + Math.random() * 10), y: 34 + Math.random() * 8, z: G.z + 210, vx: s * -0.6, vz: 9, t: 0, far: 0, on: 1 };
    return;
  }
  if ((G.L.air ?? 0) >= 2) return;
  if (shutIn(G.z, G.z + 420)) return void (T.airT = 3);
  const far = big ? 760 : 620;
  T.airT = 30 + Math.random() * 25;
  G.L.air = (G.L.air ?? (Math.random() < 0.5 ? 1 : 0)) + 1;
  T.air = { k: big ? 'airliner' : 'privatejet', reg: tailNumber(), x: -s * 380, y: (big ? 200 : 170) + Math.random() * 25, z: G.z + far, vx: s * 36, vz: 12, t: 0, far, on: 0.01 };
}

/* ---------- guns and roadblocks ---------- */
const muzzle = (o: CityBit): V3 => [BX(o.z) + o.x, Y(o.z) + o.y + (o.kind === 'post' ? 2.4 : 2.6), o.z - 2];
let told = -1e9;
function guns(dt: number, on: boolean) {
  const c = G.L.city!,
    hurry = Math.max(0.55, 1 - G.sector * 0.035);
  const one = (o: CityBit) => {
    o.hit = Math.max(0, o.hit - dt);
    o.mf = Math.max(0, (o.mf ?? 0) - dt);
    if (o.gone || !o.foe) return;
    const d = o.z - G.z;
    /* (only one you can see fires at you) */
    if (!on || G.boss || (G.crash && !G.crash.over) || d < 24 || d > 150 || o.sx == null) return;
    if (o.kind !== 'post' && performance.now() - told > 30000) {
      told = performance.now();
      radio('copilot', 'Guns on the rooftops!', 'Missile turrets and artillery either side. Pick them off.');
    }
    if (o.q) {
      o.qt = (o.qt ?? 0) - dt;
      if (o.qt <= 0) {
        o.q--;
        o.mf = 0.1;
        if (o.kind === 'msl') {
          shootAt(muzzle(o), (o.q ? 3 : -3) + (Math.random() - 0.5) * 4, 2.5, 1, { rk: true, arc: 5 });
          o.qt = 0.35;
        } else if (o.kind === 'art') {
          shootAt(muzzle(o), 0, 1.7, 0.4);
          crunch(0.16, 0.35, 600);
        } else {
          shootAt(muzzle(o), (Math.random() - 0.5) * 8, 1.6, 1.2, { tr: true });
          o.qt = 0.12;
        }
      }
    }
    o.t -= dt;
    if (o.t <= 0) {
      o.q = { msl: 2, flak: 5, art: 1, post: 3 }[o.kind as 'msl'];
      o.qt = 0;
      o.t = { msl: 4.2, flak: 3.2, art: 3.4, post: 3 }[o.kind as 'msl'] * hurry * (0.85 + Math.random() * 0.3);
    }
  };
  for (const o of c.guns) if (Math.abs(o.z - G.z) < 200) one(o);
  for (const o of c.props) o.hit = Math.max(0, o.hit - dt);
  for (const o of c.lights.values()) {
    o.hit = Math.max(0, o.hit - dt);
    if (o.fall != null) o.fall += dt;
  }
  siege(on);
  for (const r of c.roads) {
    const d = r.z - G.z;
    if (Math.abs(d) > 230) continue;
    /* (a hidden path came out beyond it: never called back for one you couldn't reach) */
    if (!r.done && d < -40) {
      r.done = 3;
      if (G.siege) G.siege.all--;
      continue;
    }
    r.posts.forEach(one);
    for (const b of r.bars) b.hit = Math.max(0, b.hit - dt);
    if (on && !r.told && d < Math.max(190, G.v * 7) && d > 40) {
      r.told = 1;
      if (!r.br) radio('copilot', 'Enemy roadblock on the street below!', 'Take out both gun posts to let the traffic through.');
      tone(300, 200, 0.25, 'square', 0.05);
    }
    if (!r.done && r.posts.every((p) => p.gone)) {
      r.done = 2;
      for (const b of r.bars)
        if (!b.gone) {
          b.gone = 1;
          blastAt(BX(b.z) + b.x, Y(b.z) + b.y + 1, b.z, 3);
        }
      if (r.br) {
        blockadeDown();
        continue;
      }
      const pts = 500;
      G.score += pts;
      const q = G.siege,
        of = q ? ` ${++q.got} of ${q.all}` : '';
      popText(W / 2, H * 0.28, `Roadblock${of} cleared +${pts}`, '#fff3e6', 1.8);
      announce(`Roadblock${of} cleared. The traffic is moving again. ${pts} points.`);
      tone(660, 990, 0.2, 'triangle', 0.07);
    } else if (!r.done && d < -6 && on) {
      if (r.br) blockadeMissed();
      else if (fallBack(r)) continue;
      /* (out of passes) */
      r.done = 1;
      if (r.told && !r.br) announce('You left the roadblock standing. The traffic is stuck behind it.');
    }
  }
}
/** a roadblock you've gone past, still standing: once, those left at it pull back up the street and set up again well ahead of you. (The view
    never leaves the street.) True if there was room for it */
function fallBack(r: RoadBlock) {
  if (r.rounds || G.boss || G.train || G.af || G.cave || G.dive || G.dfOnly) return false;
  const L = G.L,
    to = Math.round(G.z + Math.max(250, G.v * 7)),
    in2 = (z: number, pad = 0) => z > r.z - 1 && z < to + 60 + pad;
  if (to > L.len - 160 || zoneAt(L, to) !== 'city' || zoneAt(L, to + 60) !== 'city') return false;
  if (L.hops?.some((h) => in2(h.z)) || L.forks.some((f) => in2(f.zc, 40)) || L.gates.some((g) => Math.abs(g.z - to) < 60) || L.towers.some((t) => Math.abs(t.z - to) < 70)) return false;
  if (L.city!.roads.some((q) => q !== r && Math.abs(q.z - to) < 90) || L.city!.stops.some((s) => Math.abs(s - to) < STREET / 2 + 8)) return false;
  const by = to - r.z;
  r.z = to;
  r.rounds = 1;
  for (const o of [...r.posts, ...r.bars]) o.z += by;
  radio('copilot', 'Roadblock still standing. They’re pulling back up the street!', 'They’ll set up again ahead. One more chance at those gun posts.');
  tone(260, 420, 0.5, 'sawtooth', 0.05);
  return true;
}
/** a city with two roadblocks or more is under blockade: clearing them all is what you're here for. (After a checkpoint,
    the ones still ahead.) */
function siege(on: boolean) {
  const q = G.siege;
  if (!q) {
    if (!on || !isCity(G.sector) || G.L.sky || G.boss || onAir()) return;
    const all = G.L.city!.roads.filter((r) => r.z > G.z && r.z < G.L.len).length;
    G.siege = { all, got: 0, ...(all < 2 ? { paid: 1 as const } : {}) };
    if (all < 2) return;
    radio('base', 'Base to Guard Vector One, the city is under blockade.', 'Clear every roadblock so the civilians can get out.');
    return;
  }
  if (q.paid || !q.all || q.got < q.all) return;
  q.paid = 1;
  G.score += 2500;
  G.shield = Math.min(maxShield(), G.shield + 1);
  popText(W / 2, H * 0.36, 'Streets open +2500, +1 shield', '#fff3e6', 2.4);
  radio('base', 'The streets are open! Civilians are moving out.', 'Outstanding, Guard Vector One. Repairs on the way: one shield.');
  tone(523, 1046, 0.5, 'triangle', 0.09);
}
/** something in the city has been shot to pieces */
export function cityDown(o: CityBit) {
  if (o.gone) return;
  if (o.tr) return trenchGunDown(o);
  if ((o as Partial<CaveBit>).cave) return G.L.pas ? passDown(o as CaveBit) : caveDown(o as CaveBit);
  if (o.kind === 'ice') return archDown(o as IceBit);
  downed(o);
  if (o.foe && (o.kind === 'msl' || o.kind === 'flak' || o.kind === 'art')) mark('roof');
  o.gone = 1;
  const pts = { msl: 300, flak: 250, art: 400, post: 250, bar: 30, dish: 40, tank: 60, span: 350, car: 25, light: 40, slab: 75, ice: 75 }[o.kind],
    size = { msl: 8, flak: 7, art: 10, post: 7, bar: 3, dish: 3.5, tank: 7, span: 14, car: 5, light: 2.5, slab: 6, ice: 6 }[o.kind];
  G.score += pts;
  popText(o.sx ?? W / 2, (o.sy ?? H / 2) - (o.kind === 'span' ? 10 : (o.sr ?? 8)) - 8, `+${pts}`, '#fff3e6');
  blastAt(BX(o.z) + o.x, Y(o.z) + o.y + 1.2, o.z, size);
  if (o.kind === 'span') {
    (o as Span).fall = 0;
    crunch(0.8, 1.1, 500);
    announce('Bridge down.');
    hang(o as Span);
  } else if (o.kind === 'light') {
    /* (its mast topples away down the street) */
    o.fall = 0;
    tone(1500, 300, 0.25, 'sawtooth', 0.04);
  } else if (o.kind === 'tank') {
    /* (a water tank, all over the roof) */
    boom(o.sx ?? W / 2, o.sy ?? H / 2, Math.max(12, o.sr ?? 10), '#6ad7ff', false);
  }
}

/* ---------- low air bridges ---------- */
/** how far past its edge you pass */
const GAP = 2.4;
const low = (s: Span) => s.low && !s.gone;
export function bridgeAhead(s: number) {
  for (const b of G.L.city?.spans ?? []) {
    const dz = b.z - G.z;
    if (low(b) && dz > -b.d && dz < G.v * s) return b;
  }
  return null;
}
const aimed = (k: -1 | 1) => {
  const hit = (y: number) => (k > 0 ? y < H / 3 : y > (H * 2) / 3);
  return hit(inp.ry) || (inp.dual && (hit(inp.ay[0]) || hit(inp.ay[1])));
};
/** where a bridge has you: above it or below it (null: none) */
export const duckLift = () => (G.duck ? G.duck.s.y + G.duck.dir * (G.duck.s.th + GAP) : null);
/** an overhead skybridge you've only damaged: more often than not one end gives way, and it swings down across your path.
    Get to the side still holding it up and you go under that end, or shoot the rest of it down */
function giveWay(s: Span, dt: number) {
  const dz = s.z - G.z;
  if (s.low || s.gone) return;
  if (!s.hold) {
    if (s.sagged || s.hp > s.max * 0.75) return;
    s.sagged = 1;
    /* (never too close to get clear of, nor with anything else to deal with at the same time) */
    const clear = !G.boss && !G.clFor && !G.duck && !bridgeAhead(dz / G.v + 1.5) && !G.L.hops?.some((h) => G.z + dz > h.z - G.v * ASK && s.z < h.z + h.len + 30);
    if (!clear || dz < G.v * 2 || s.seed % 10 >= 7) return;
    s.hold = s.seed % 2 ? 1 : -1;
    s.sag = 0;
    s.foe = 1;
    /* (what's left is a tangle of girders: tougher than it was) */
    s.hp = s.max = Math.round(s.max * 1.6);
    const side = s.hold > 0 ? 'right' : 'left';
    radio('copilot', 'Skybridge giving way!', `Get over to the ${side}, under the end that's still up, or shoot it down.`);
    crunch(0.6, 1, 420);
    tone(220, 60, 0.8, 'sawtooth', 0.08);
    return;
  }
  s.sag! += dt;
  if (!s.told && dz < G.v * 0.85 && dz > 0) {
    s.told = 1;
    if ((G.off || 0) * s.hold < 3) rollNow(s.hold, 'Falling bridge');
  }
  const x = G.off || 0,
    k = (s.y - 1.2) / 16;
  if (s.sag! > SAG * 0.7 && dz < 1.5 && dz > -s.d && Math.abs(s.y - sagAt(s, x) - (G.lift || 0)) / Math.hypot(1, k) < s.th * 0.7 + 0.9) crash(s);
}
/** an overhead bridge shot down: its biggest pieces are left hanging by their bars, and drop as you go under. Shoot them, or swing between them.
    (Only if you're close enough that they'd still be there when you reach it; and never with a boss about) */
const HANG = 4,
  SLAB_R = 2.3,
  G_FALL = 24;
function hang(s: Span) {
  const dz = s.z - G.z;
  if (s.low || G.boss || G.af || mode !== 'play' || dz < G.v * 0.7 || dz > G.v * HANG) return;
  /* (one over your head, one either side with room between) */
  const x = G.off || 0;
  s.slabs = [-9, 0, 9].map((d, i): Slab => ({ ct: 1, kind: 'slab', foe: 1, x: x + d, y: s.y, z: s.z + s.d / 2, hp: 2, max: 2, hit: 0, t: 0, sx: null, u: x + d, dy: 0, seed: s.seed + 60 + i }));
  radio('copilot', 'Wreckage hanging over us!', 'Shoot the pieces down or swing between them.');
}
/** a falling piece at x across the avenue and y up lands on the enemy vehicle under it, if there is one: enough to finish a light one, and
    badly hurt the rest */
const CRUSH = 8,
  h01 = (a: number, b: number) => hsh(a, b) + 0.5;
function squash(z: number, deep: number, x: number, y: number, wide: number, dmg: number) {
  for (const e of G.en) {
    if (!isGround(e.type) || !live(e)) continue;
    const g = GROUND[e.type];
    if (Math.abs(e.z - z) > deep + 5 || Math.abs(e.ox - x) > wide + g.w || Math.abs(e.oy - y) > g.h + 2) continue;
    mark('crush');
    e.hp -= dmg;
    e.hit = 0.2;
    popText(e.sx, e.sy - 26, 'Crushed!', '#ffd23d', 1.2);
    crunch(0.5, 0.7, 500);
    if (e.hp <= 0) kill(e);
    return true;
  }
  return false;
}
/** what comes off a skybridge lands on the enemy vehicles below: the lumps of one brought down, or (one end giving way) the bits it sheds. Each does it once */
function rain(s: Span) {
  const t = s.fall ?? (s.hold ? s.sag : undefined),
    whole = s.fall != null;
  if (t == null || t > 3) return;
  /* (the same lumps, falling the same way, as render/city.ts draws) */
  for (let i = 0; i < (whole ? 9 : 7); i++) {
    if ((!whole && i % 2) || s.struck?.includes(i)) continue;
    const u = whole ? (i - 4) * 3.55 : (i - 3) * 4.6,
      h = s.y - LOW.city! - 1,
      q = dropped(t, u, h, h01(s.seed + (whole ? 21 : 22), whole ? i * 4 : i));
    /* (once it's lying in the street it's only rubble, to drive round) */
    if (q.out <= 0 || t > Math.sqrt(h / 19) + 0.8) continue;
    if (squash(s.z + s.d / 2, s.d / 2, u, s.y - q.drop, whole ? 1.8 : 0.9, whole ? CRUSH : CRUSH / 2)) (s.struck ??= []).push(i);
  }
}
function slabsFall(s: Span, dt: number, on: boolean) {
  if (!s.slabs) return;
  const dz = s.z + s.d / 2 - G.z,
    left = dz / Math.max(1, G.v * (G.ease ?? 1)),
    h = s.y - (G.lift || 0);
  for (const b of s.slabs) {
    b.hit = Math.max(0, b.hit - dt);
    if (b.gone) continue;
    /* its bars snap just in time for it to be at your height as you get there */
    if (b.drop == null && on && left < Math.sqrt((2 * Math.max(1, h)) / G_FALL)) {
      b.drop = 0;
      tone(900, 200, 0.18, 'sawtooth', 0.04);
    }
    if (b.drop != null) {
      b.drop += dt;
      b.dy = (G_FALL * b.drop * b.drop) / 2;
    }
    b.y = s.y - b.dy;
    if (on && b.drop != null && !b.struck && squash(b.z, 1.8, b.x, b.y, SLAB_R, CRUSH)) b.struck = 1;
    /* (into the street) */
    if (b.y < LOW.city! - 6) b.gone = 1;
    if (on && dz < 1.5 && dz > -2.5 && Math.abs(b.x - (G.off || 0)) < SLAB_R + 0.8 && Math.abs(b.y - (G.lift || 0)) < SLAB_R + 1) {
      b.gone = 1;
      boom(W / 2, H / 2, 50, '#ffb347', true);
      crunch(0.9, 0.9, 500);
      if (!S.calm) G.shake = Math.max(G.shake, 0.4);
      announce('Falling wreckage hit you.');
      hurt();
    }
  }
}
/** you've flown into a bridge */
function crash(s: Span) {
  s.gone = 1;
  s.fall = 0;
  G.duck = null;
  boom(W / 2, H / 2, 60, '#ffb347', true);
  crunch(1, 1.2, 500);
  if (!S.calm) G.shake = Math.max(G.shake, 0.45);
  announce('You crashed into the bridge.');
  hurt();
}
function bridges(dt: number, on: boolean) {
  for (const s of G.L.city!.spans) {
    s.hit = Math.max(0, s.hit - dt);
    if (s.fall != null) s.fall += dt;
    if (on) giveWay(s, dt);
    slabsFall(s, dt, on);
    if (on) rain(s);
  }
  const next = on ? bridgeAhead(2.6) : null;
  if (next && G.duck?.s !== next) for (const k of [1, -1] as const) if (aimed(k)) G.duck = { s: next, dir: k };
  if (G.duck && (G.duck.s.gone || G.duck.s.z + G.duck.s.d < G.z - 1)) G.duck = null;
  G.cueB = !!next && !G.duck;
  if (!on) return;
  if (next && !next.warned) {
    next.warned = 1;
    announce('Low bridge ahead. Aim up to fly over it, or down to duck under it.');
    hint('duck', 'Low bridge: aim up to go over it, or down to go under', 'Low bridge: tap high to go over it, or low to go under', () => Math.abs(G.lift ?? 0) > 3);
    tone(520, 880, 0.12, 'triangle', 0.04);
  }
  for (const s of G.L.city!.spans) {
    const dz = s.z - G.z;
    if (low(s) && dz < 1.5 && dz > -s.d && Math.abs((G.lift || 0) - s.y) < s.th + 0.9) crash(s);
  }
}

/* ---------- crossing to another street ---------- */
/** how long before a crossing its arrows show, and how long to hold your aim to one side to take it */
const ASK = 3,
  HOLD = 0.35;
/** which way you're steering: the arrow keys (or A and D) held, or your aim out toward that side */
const steering = () => {
  const k = inp.keys,
    d = (k.ArrowRight || k.d ? 1 : 0) - (k.ArrowLeft || k.a ? 1 : 0);
  return (d || (aimX() > W * 0.72 ? 1 : aimX() < W * 0.28 ? -1 : 0)) as -1 | 0 | 1;
};
/** the crossing that's asking you now, if any */
export const askHop = (): Hop | null => (G.af || G.cave || G.boss || mode !== 'play' ? null : (G.L.hops?.find((h) => !h.set && h.told && G.z <= h.z) ?? null));
function crossings(dt: number, on: boolean) {
  for (const h of G.L.hops ?? []) {
    /* (the rail swings across smoothly, however late you choose) */
    if (h.s && h.on < 1) h.on = Math.min(1, h.on + dt / 0.8);
    const f = h.fall;
    if (f?.t != null && f.t < TOPPLE + 1) {
      const was = f.t;
      f.t += dt;
      /* (dust and noise as each part of it lands) */
      for (const [at, up] of [[0.9, -12], [1.5, -8], [2, -4]])
        if (was < at && f.t >= at) {
          blastAt(BX(h.z + h.len * LIES) + f.s * (12 - at * 5), Y(h.z) + up, h.z + h.len * LIES, 7);
          crunch(0.5, 0.7, 500);
        }
      if (was < TOPPLE && f.t >= TOPPLE) {
        blastAt(BX(h.z + h.len * LIES) , Y(h.z) - 3, h.z + h.len * LIES, 12);
        if (!S.calm) G.shake = Math.max(G.shake, 0.35);
        crunch(1, 1.6, 400);
        tone(70, 25, 1.1, 'sawtooth', 0.12);
      }
    }
    /* still in this street when you get there: you fly straight into it */
    if (on && f && !h.s && !f.hit && h.set && G.z > h.z + h.len * LIES - 9 && G.z < h.z + h.len * LIES + 9 && f.t != null) {
      f.hit = 1;
      boom(W / 2, H / 2, 60, '#ffb347', true);
      crunch(1, 1.4, 500);
      if (!S.calm) G.shake = Math.max(G.shake, 0.45);
      announce('You crashed into the rubble.');
      hurt();
    }
    if (h.set) continue;
    if (G.z > h.z) {
      /* past it: you've stayed in this street */
      takeStreet(G.L, h, 0);
      if (f?.t == null) h.fall = undefined;
      continue;
    }
    if (!on || G.boss || G.z < h.z - G.v * ASK) continue;
    if (!h.told) {
      h.told = 1;
      if (f) {
        f.t = 0;
        radio('copilot', 'That building is collapsing into the street!', 'The rubble will block it. Aim left or right to cross over the roofs.');
        tone(300, 90, 1.2, 'sawtooth', 0.07);
      } else if (h.valley) announce('Low ridges either side. Aim left or right to cross into the next valley, or stay in this one.');
      else announce('Open roofs either side. Aim left or right to cross into the next street, or stay in this one.');
      if (h.valley) hint('vale', 'Aim left or right and hold to cross into the next valley', 'Hold left or right on the screen to cross into the next valley', () => !!h.s);
      else hint('hop', 'Aim left or right and hold to cross into the next street', 'Hold left or right on the screen to cross into the next street', () => !!h.s);
      tone(520, 880, 0.12, 'triangle', 0.04);
    }
    const d = steering();
    h.held = d && Math.sign(h.held ?? 0) !== -d ? (h.held ?? 0) + d * dt : d * dt;
    if (d && Math.abs(h.held) >= HOLD) {
      takeStreet(G.L, h, d);
      const side = d < 0 ? 'left' : 'right';
      popText(W / 2, H * 0.2, `Crossing ${side}`, GUN, 1.4);
      announce(h.valley ? `Crossing over the ridge to the valley on your ${side}.` : `Crossing over the roofs to the street on your ${side}.`);
      tone(440, 990, 0.3, 'triangle', 0.07);
    }
  }
}

/* ---------- jumpers ---------- */
/** how long a jump takes, and how long before the end he stops steering at you */
const JUMP = 1.9,
  LOCK = 0.62;
/** a jumper on his roof; then, as you come, off the edge at you to blow himself up in your face. A side-step isn't
    enough: barrel roll clear, or shoot him first */
export function stepJumper(e: Enemy, dt: number, on: boolean) {
  const k = (e.km ??= { ph: 'wait', t: 0 }),
    dz = e.z - G.z;
  k.t += dt;
  if (k.ph === 'wait') {
    e.oy = e.by + 1.6;
    if (dz < 8) e.gone = 1;
    /* (never with a bridge or a building to deal with as well) */
    else if (on && !G.boss && dz < G.v * (JUMP + 0.7) && dz > G.v * 1.2 && !bridgeAhead(3.4) && !G.clFor) {
      k.ph = 'run';
      k.t = 0;
      announce(`Jumper on the ${e.ox < 0 ? 'left' : 'right'}!`);
      tone(1200, 1900, 0.14, 'square', 0.04);
    }
    return;
  }
  if (k.ph === 'run') {
    e.ox -= Math.sign(e.bx) * 3.5 * dt;
    e.oy = e.by + 1.6 + Math.abs(Math.sin(k.t * 14)) * 0.3;
    if (k.t > 0.45) {
      k.ph = 'fly';
      k.t = 0;
      k.a = [e.ox, e.oy, e.z - G.z];
      k.b = [G.off || 0, G.lift || 0, 2.5];
    }
    return;
  }
  const u = Math.min(1, k.t / JUMP),
    [ax, ay, az] = k.a!,
    b = k.b!;
  if (JUMP - k.t > LOCK) {
    b[0] += ((G.off || 0) - b[0]) * Math.min(1, dt * 4);
    b[1] += ((G.lift || 0) - b[1]) * Math.min(1, dt * 4);
  } else if (!k.warned) {
    k.warned = 1;
    if (on) rollNow(e.bx < 0 ? 1 : -1, 'Jumper incoming');
  }
  e.ox = ax + (b[0] - ax) * u;
  e.oy = ay + (b[1] - ay) * u + 4 * u * (1 - u) * 5;
  e.z = G.z + az + (b[2] - az) * u;
  if (u >= 1) {
    e.gone = 1;
    blastAt(X(e.z) + e.ox, Y(e.z) + e.oy, G.z + 5, 7);
    if (on && G.inv <= 0 && Math.hypot((G.off || 0) - b[0], (G.lift || 0) - b[1]) < 4.2) hurt();
  }
}

/** every frame */
export function stepCity(dt: number, on: boolean) {
  const off = G.cave || mode === 'over';
  /* (the crossings between valleys too, with no city about) */
  if (!off) crossings(dt, on);
  if (!G.L.city || off) {
    G.duck = null;
    G.cueB = false;
    if (G.traf) {
      G.traf.cars = [];
      G.traf.air = undefined;
    }
    return;
  }
  traffic(dt);
  guns(dt, on);
  bridges(dt, on);
}
