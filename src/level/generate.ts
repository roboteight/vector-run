import { placeRays } from './rays';
/* Procedural sectors: zones of landscape, tunnel forks, enemy waves, scenery and checkpoint flags. */
import { dunes, isDunes } from './dunes';
import { caves, isCaves } from './caves';
import { hive, isCityOfBone } from './hive';
import { passage, type PassTo } from './passage';
import { isMoon, moon } from './moon';
import { BLW, KINDS, pickSpecial, SP } from '../config';
import type { Biome, Deco, EnemyType, Extra, GroundType, Level, Pylon, Tower, V2, Wave } from '../types';
import { FLEET, placeFleet, placeLagoonBoats } from './ocean';
import { rng } from './rng';
import { isPipe, crossing, FL, LC, OPEN_SKY, railSide, SECRET_LOBBY, SECRET_RAMP, zoneAt } from './track';
import { makeGate } from './gate';
import { BDEF, BORDER } from '../game/bossShape';
import { IRON_VIEW, WIDOW_VIEW, type Battle, battleOf, battles, broken, carrierRoom, extrasOf, isDry, LIGHT, lulls, RULES, secondsOf, SKY, spdOf } from './rules';
import { orbsIn } from './orbs';
import { isKraken, krakGood, placeKraks } from './kraks';
import { crashAt } from './crash';
import { bridgeIn, convoyIn, onConvoy, reserveConvoy, settleConvoy } from './convoy';
import { inValley, reserveValleys, settleValleys, valleyRoom } from './valley';
import { CITY_OFF } from './rules';
import { isArkIn, isOrbit, orbital } from './orbit';
import { besieged, buildCity, districts, isCity, roadSide, smallCity } from './city';

/** how far the railway runs on after the train's battle, and after a train you overtake */
const TRAIN_ON = 500,
  PASS_ON = 260;

/** a sector's layout, always the same for a seed: the first one tried that keeps to every rule in rules.ts (or, should
    none of them, the one that comes closest) */
/** a flight between two worlds, before sector n */
export const flight = (n: number, to: PassTo) => passage(build(1, 3, null, [], true), 1, n, to);
export function level(seed: number, n: number, sky = false): Level {
  if (!sky && (isOrbit(n) || isArkIn(n))) return orbital(build(seed, 3, null, [], true), seed, n);
  if (!sky && isMoon(n)) return moon(build(seed, 3, null, [], true), seed, n);
  if (!sky && isCaves(n)) return caves(build(seed, 3, null, [], true), seed, n);
  if (!sky && isCityOfBone(n)) return hive(build(seed, 3, null, [], true), seed, n);
  if (!sky && isDunes(n)) return dunes(build(seed, 3, null, [], true), seed, n);
  const L = pickLevel(seed, n, sky);
  /* (over water the hidden way in is a great open pipe, and it's a pipe all the way: no building's lobby) */
  for (const s of L.secrets) if (isPipe(s)) for (const q of L.zones) if (q.z0 >= s.c0 - 80 && q.z0 < s.c0 + s.len) q.b = 'tube';
  /* (no skybridges across the Hydra or the Vesper coming in) */
  if (!sky && L.city && ['hydra', 'vesper', 'stormcrow'].includes(BORDER[(n - 1) % BORDER.length])) L.city.spans = L.city.spans.filter((s) => s.z < L.len - spdOf(n) * 12.5);
  if (!sky) {
    L.orbs = orbsIn(L, n);
    placeLagoonBoats(L, seed, n, spdOf(n));
    placeKraks(L, n);
  }
  return L;
}
/** (the Ironclad's sector, and the Bastion's) is its last stretch really open: no city, tunnel, fork, hidden path or carrier to hide it coming in? */
const viewGood = (L: Level) => {
  if (!L.tail) return true;
  for (let z = tail(L) + 40; z < L.len; z += 20) if (zoneAt(L, z) !== 'field') return false;
  return !L.forks.some((f) => f.zc + FL > tail(L)) && !L.secrets.some((q) => q.to > tail(L) - 40) && !L.carriers.some((c) => c > tail(L) - spdOf(9) * 6);
};
/** the shortest a landscape can be. Battles, trains and convoys cut the land up, and what's left over between them can be a scrap a few
    units long: ground that dropped away and came straight back up for no reason */
const SCRAP = 200;
/** where the last stretch begins, that leads up to the boss: open ground, with nothing else built on it. (The Ironclad comes racing in from the horizon, and the Bastion marching, so
    theirs needs a good long view) */
const tail = (L: Level) => L.len - (L.tail ?? 200);
const lengthOf = (L: Level, i: number) => (L.zones[i].z0 < tail(L) ? Math.min(tail(L), L.zones[i + 1]?.z0 ?? Infinity) : (L.zones[i + 1]?.z0 ?? Infinity)) - L.zones[i].z0;
/** of these stretches, the ones with room for a landscape of their own (or all of them, if none has) */
const roomy = (L: Level, ok: number[]) => {
  const big = ok.filter((i) => lengthOf(L, i) >= SCRAP);
  return big.length ? big : ok;
};
/** scraps join the stretch before or after them, whichever is under the same sort of roof; then neighbours alike are one */
function tidy(L: Level) {
  const open = (b?: Biome) => !!b && OPEN_SKY.includes(b);
  const join = () => (L.zones = L.zones.filter((q, i) => !i || q.b !== L.zones[i - 1].b));
  join();
  for (let i = 0; i < L.zones.length; ) {
    const q = L.zones[i],
      p = L.zones[i - 1],
      x = L.zones[i + 1];
    /* (where the boss comes in, everything is ground it can fight over: a scrap there goes with what follows it) */
    const last = q.z0 >= tail(L);
    if (lengthOf(L, i) >= SCRAP || q.z0 > L.len + 4000 || (!p && !x) || L.forks.some((f) => f.zc + FL > q.z0 && f.zc < (x?.z0 ?? Infinity))) {
      i++;
      continue;
    }
    q.b = p && !last && (open(p.b) === open(q.b) || !x || x.z0 >= tail(L) || open(x.b) !== open(q.b)) ? p.b : x!.b;
    join();
    i = Math.max(0, i - 1);
  }
}
/** a railway never comes near a city: open range all along the line and wherever its train runs on to, and no city within sight of it. A city that
    would have been there starts further on, or goes */
function lineClear(L: Level) {
  const t = L.train;
  if (!t) return;
  const a = t.z - 170,
    on = zoneAt(L, t.open);
  L.zones = L.zones.filter((q) => q.z0 < a || q.z0 > t.open);
  L.zones.push({ z0: a, b: 'field' }, { z0: t.open, b: on });
  L.zones.sort((p, q) => p.z0 - q.z0);
  const far = t.open + CITY_OFF;
  for (let i = 0; i < L.zones.length; i++) {
    const q = L.zones[i],
      e = L.zones[i + 1]?.z0 ?? Infinity;
    if (q.b !== 'city' || e <= a - CITY_OFF || q.z0 >= far) continue;
    if (e > far && q.z0 >= t.open) L.zones.splice(i + 1, 0, { z0: far, b: 'city' });
    q.b = 'field';
  }
}
function pickLevel(seed: number, n: number, sky: boolean): Level {
  let best: Level | null = null,
    least = Infinity;
  const ex = extrasOf(seed, n),
    /* (the Kraken's sector has enough going on without a convoy, and one would hide the Ironclad coming in) */
    con = !sky && !isKraken(n) && !['ironclad', 'widow'].includes(BORDER[(n - 1) % BORDER.length]) && convoyIn(seed, n);
  /** good, but its convoy lost its road to something else: kept in case no other layout has room */
  let spare: Level | null = null;
  const wantBr = con && bridgeIn(seed, n);
  for (let a = 0; a < 120; a++) {
    const s = seed + a * 104729,
      L = build(s, n, sky || (con && n === 3) ? null : battleOf(seed, n), ex, sky, con);
    let bad = broken(L, n).length;
    L.tries = a + 1;
    /* (its cities go up once the rest is settled; they can add and clear a few enemies, so it's checked again) */
    if (!bad) {
      settleValleys(L, s, n);
      settleConvoy(L, n);
      districts(L, s, n);
      L.city = buildCity(L, s, n);
      bad = broken(L, n).length;
      if (!bad && viewGood(L) && (!con || (L.convoy && (!wantBr || L.convoy.br)))) return L;
      if (!bad && (!spare || (!viewGood(spare) && viewGood(L)))) spare = L;
    }
    if (spare && a >= 70 && viewGood(spare)) return spare;
    if (bad < least) {
      best = L;
      least = bad;
    }
  }
  if (spare) return spare;
  if (best!.city === undefined) {
    settleValleys(best!, seed, n);
    settleConvoy(best!, n);
    districts(best!, seed, n);
    best!.city = buildCity(best!, seed, n);
  }
  return best!;
}
export function build(seed: number, n: number, battle: Battle, extras: Extra[], sky = false, con = false): Level {
  const r = rng(seed + n * 7919);
  const wav = (k: number) =>
    Array.from({ length: 3 }, () => {
      const f = 0.004 + r() * 0.014;
      return { a: ((0.03 + r() * 0.08) * k) / f, f, p: r() * 6.283 };
    });
  /* where its battles start: about a third of the way in, the War Machine's train a while after it first breaks off */
  const v = spdOf(n),
    pass = battle === 'pass',
    br = rng(seed + n * 7919 + 1616),
    midZ = battle === 'mid' || battle === 'both' ? Math.round(v * ((battle === 'both' ? 26 : 30) + br() * 6)) : 0,
    midEnd = midZ + v * RULES.mid,
    midOpen = midEnd + 650,
    trOn = pass ? PASS_ON : TRAIN_ON,
    trZ = battle === 'both' ? Math.round(midOpen + 170 + v * (10 + br() * 4)) : battle === 'train' ? Math.round(v * (29 + br() * 7)) : pass ? Math.round(v * (25 + br() * 6)) : 0,
    trEnd = Math.round(trZ + v * (pass ? RULES.pass : RULES.train));
  const L: Level = {
    px: wav(1),
    py: wav(0.3),
    len: Math.round(v * secondsOf(n, battle)),
    cw: 0,
    zones: [],
    forks: [],
    flags: [],
    nflags: 0,
    biome: 'tube',
    waves: [],
    deco: [],
    pylons: [],
    hills: [],
    secrets: [],
    allies: [],
    gates: [],
    towers: [],
    drops: [],
    carriers: [],
    extras,
    ...(sky ? { sky: 1 as const } : {}),
    ...(!sky && BORDER[(n - 1) % BORDER.length] === 'ironclad' ? { tail: Math.round(v * IRON_VIEW) } : {}),
    ...(!sky && BORDER[(n - 1) % BORDER.length] === 'widow' ? { tail: Math.round(v * WIDOW_VIEW) } : {}),
    ...(!sky && BORDER[(n - 1) % BORDER.length] === 'bastion' ? { tail: Math.round(v * 13) } : {}),
    /* (open ground to see them come in over) */
    ...(!sky && ['maw', 'reaper'].includes(BORDER[(n - 1) % BORDER.length]) ? { tail: Math.round(v * 14) } : {}),
  };
  const extra = (e: Extra) => extras.includes(e),
    town = isCity(n);
  L.cw = r() * 6;

  /* landscape zones of 300–550 units, never the same type twice in a row; sector 1 opens in a tunnel */
  /* (for dogfights: open sky from end to end, so there's always room for the next carrier) */
  const lands: Biome[] = sky ? ['field', 'canyon', 'lake', ...(n > 1 ? (['road'] as Biome[]) : [])] : [...BLW, ...(n > 1 ? (['road'] as Biome[]) : []), ...(n > 2 ? (['city'] as Biome[]) : [])].filter((b) => b !== 'lake' || !isDry(n));
  /* a city sector: city all the way but for one tunnel beneath it (its forks are there) */
  if (town && sky) L.zones.push({ z0: -60, b: 'city' });
  else if (town) {
    const at = Math.round(v * (battle === 'mid' ? 8 + r() * 2 : 12 + r() * 4));
    L.zones.push({ z0: -60, b: 'city' }, { z0: at, b: 'tube' }, { z0: at + 340, b: 'city' });
    /* (and an underpass further on, with no fork in it) */
    if (besieged(n)) {
      const under = Math.round(L.len * (0.56 + r() * 0.12));
      L.zones.push({ z0: under, b: 'tube' }, { z0: under + 200, b: 'city' });
    }
  } else
  for (let z = -60, prev: Biome | null = null; z < L.len + 4000;) {
    let b: Biome;
    /* (its railway leaves sector 4 little room for a fork anywhere else, so it mostly opens in a tunnel too) */
    if (!sky && z < 0 && (n === 1 || n === 3 || (n === 4 && r() < 0.75))) b = 'tube';
    else
      do b = lands[Math.floor(r() * lands.length)];
      while (b === prev);
    L.zones.push({ z0: z, b });
    prev = b;
    z += (300 + r() * 250) * Math.min(1.5, v / 36);
  }
  if (n === 2) L.zones[0].b = 'canyon';
  /* a fork per tunnel stretch (two in a row in sector 1, which is mostly tunnel): the zone is lengthened to fit */
  for (let i = 0; i < L.zones.length; i++) {
    const q = L.zones[i];
    if (q.b !== 'tube' || (town && L.forks.length)) continue;
    let zc = Math.max(110, Math.ceil((q.z0 + 70) / SP) * SP);
    for (let f = 0; f < (n < 3 ? 2 : 1); f++, zc += FL + 70) {
      /* (none in the last stretch, which is open ground for the boss: see below) */
      if (zc + FL + 230 >= L.len) break;
      const needZ = zc + FL + 30,
        nx = L.zones[i + 1];
      if (nx && nx.z0 < needZ) {
        const d = needZ - nx.z0;
        for (let j = i + 1; j < L.zones.length; j++) L.zones[j].z0 += d;
      }
      L.forks.push({ zc, v: r() < 0.5 ? 1 : 0, s: null, rich: r() < 0.5 ? -1 : 1, warned: 0 });
    }
  }
  /* the boss always comes in the open: from a little before the end of the sector (and past its last fork) the
     landscape is open ground, field, canyon or lagoon, never a tunnel or a hall, all through the boss fight. A
     tank fights on the open range, never between mountains (too big for a crevasse); a flying military boss may
     fight over the range, the lagoon or a crevasse, where it climbs clear of the walls (airHeight in boss.ts). The
     Leviathan's fight runs over long lagoons, where it can dive, and stretches of open land between them, where it
     hovers (or, once crippled, drives on its treads) */
  {
    const bd = BDEF[BORDER[(n - 1) % BORDER.length]],
      ground = bd.mil === 'ground',
      OPEN: Biome[] = town ? ['city'] : bd.sea ? ['lake'] : ground ? ['field'] : ['field', 'canyon', 'lake'],
      shut = (b: Biome) => !OPEN.includes(b),
      or = rng(seed + n * 7919 + 808),
      start = tail(L);
    let at = L.zones.findIndex((q) => q.z0 >= start);
    if (at < 0) at = L.zones.length;
    if (shut(L.zones[at - 1].b) && L.zones[at]?.z0 !== start) L.zones.splice(at, 0, { z0: start, b: L.zones[at - 1].b });
    for (let j = at; j < L.zones.length; j++) {
      const q = L.zones[j];
      if (!shut(q.b)) continue;
      const ok = OPEN.filter((b) => b !== L.zones[j - 1].b && b !== L.zones[j + 1]?.b);
      q.b = town ? 'city' : bd.sea ? 'lake' : ground ? 'field' : ok[Math.floor(or() * ok.length)];
    }
    if (bd.sea) {
      /* (a lagoon long enough for a dive, then land, and so on, for as long as the fight lasts) */
      L.zones = L.zones.filter((q) => q.z0 < start);
      for (let z = start, k = 0; z < L.len + 40000; k++) {
        L.zones.push({ z0: z, b: k % 2 ? 'field' : 'lake' });
        z += k % 2 ? 1100 : 2600;
      }
    } else if (bd.wade) {
      /* a walker: open range, then a lagoon it wades through, and so on */
      L.zones = L.zones.filter((q) => q.z0 < start);
      for (let z = start, k = 0; z < L.len + 40000; k++, z += 1400) L.zones.push({ z0: z, b: k % 2 ? 'lake' : 'field' });
    }
  }
  /* a boss that attacks part-way through gets a long open stretch for it, from about a quarter of the way in,
     with no forks or cracked walls there: open field for a tank; for a flying boss any open sky (the range, the
     lagoon or a crevasse), a tunnel or hall there turning to open sky. The open ground runs on well past where the
     fight ends (open), since the boss is out ahead of you and drives or flies on ahead as it breaks off */
  const midDef = BDEF[BORDER[(n - 1) % BORDER.length]];
  if (midZ) {
    const z = midZ,
      end = midEnd,
      a = z - 150,
      open = midOpen;
    const cut = (at: number) => {
      const i = L.zones.findIndex((q) => q.z0 > at),
        k = (i < 0 ? L.zones.length : i) - 1;
      if (L.zones[k].z0 !== at) L.zones.splice(k + 1, 0, { ...L.zones[k], z0: at });
    };
    cut(a);
    cut(open);
    const sky: Biome[] = ['field', 'canyon', 'lake'],
      mr = rng(seed + n * 7919 + 909);
    for (const q of L.zones)
      if (q.z0 >= a && q.z0 < open) q.b = town ? 'city' : midDef.mil === 'ground' ? 'field' : sky.includes(q.b) ? q.b : sky[Math.floor(mr() * 3)];
    if (midDef.wade) {
      /* (a walker's first fight crosses a lagoon too: range, lagoon, range) */
      const zs = L.zones.filter((q) => q.z0 < a || q.z0 >= open),
        third = Math.round((open - a) / 3);
      zs.push({ z0: a, b: 'field' }, { z0: a + third, b: 'lake' }, { z0: a + third * 2, b: 'field' });
      L.zones = zs.sort((u, v) => u.z0 - v.z0);
    }
    L.forks = L.forks.filter((f) => f.zc < a - 250 || f.zc > open + 250);
    L.mid = { z, end, open };
  }
  /* an airliner comes down over this city (level/crash.ts) */
  if (battle === 'crash') L.crash = crashAt(Math.round(v * (31 + br() * 6)), v, br() < 0.5 ? -1 : 1);
  if (trZ) {
    /* open range all along the railway, with no forks there */
    const a = trZ - 170,
      open = trEnd + trOn,
      after = zoneAt(L, open);
    L.zones = L.zones.filter((q) => q.z0 < a || q.z0 > open);
    L.zones.push({ z0: a, b: 'field' }, { z0: open, b: after });
    L.zones.sort((u, v) => u.z0 - v.z0);
    L.forks = L.forks.filter((f) => f.zc < a - 250 || f.zc > open + 40);
    /* your rail crosses over the train: two or three times in a battle, at uneven intervals but never less than twelve seconds
       apart, and once as you overtake one (while you're alongside) */
    const xr = rng(seed + n * 7919 + 1717),
      at = [pass ? 14 + xr() * 3 : 13 + xr() * 9];
    if (!pass) for (let s = at[0] + 12 + xr() * 12; s < 54; s += 12 + xr() * 12) at.push(s);
    const cross = at.map((s) => Math.round(trZ + v * s));
    L.train = { z: trZ, end: trEnd, open, side: rng(seed + n * 7919 + 1414)() < 0.5 ? -1 : 1, cross, clen: Math.round(v * 3.6), ...(pass ? { pass: 1 as const } : {}) };
  }
  /* the ocean: from just before the fleet's battle, open water all the way to the boss and on past it */
  if (battle === 'fleet') {
    const z = Math.round(v * (44 + br() * 4)),
      end = Math.round(z + v * FLEET),
      z0 = z - 130;
    L.fleet = { z, end, open: end + 120 };
    L.sea = { z0, forts: [], ships: [], br: Math.round(end + v * (9 + br() * 2)) };
    L.zones = L.zones.filter((q) => q.z0 < z0 || q.z0 > tail(L));
    L.zones.push({ z0, b: 'lake' });
    L.zones.sort((p, q) => p.z0 - q.z0);
    L.forks = L.forks.filter((f) => f.zc + FL + 30 < z0);
  }
  /* the hard stretch just before the main event, and no fork in the middle of it */
  const show = battles(L)[0]?.z ?? Math.round(v * (n === 1 ? 34 : 38 + br() * 8)),
    test = { z: Math.round(show - 25 - v * 2 - Math.min(170, v * 4.5)), end: Math.round(show - 25 - v * 2) },
    testSkip: 'ambush' | 'warden' = battle || br() < 0.5 ? 'ambush' : 'warden';
  L.forks = L.forks.filter((f) => f.zc > test.end + 30 || f.zc + LC + 60 < test.z);
  lineClear(L);
  tidy(L);
  /* the Gyre rolls about in the open all through its sector, so that's mostly open ground: no crevasses on the way to its battle, and hardly
     anything but open ground after it */
  if (!town && L.train && !L.train.pass && isDry(n)) {
    for (const q of L.zones) if (q.z0 > 0 && q.z0 < tail(L) && (q.b === 'canyon' || (q.z0 >= L.train.open && q.b !== 'tube'))) q.b = 'field';
  }
  /* the Kraken goes by under the water on its way to where it's fought: a long lagoon before the train, and water most of the way after it */
  if (isKraken(n) && L.train) {
    const a = L.train.z - 170,
      long = v * 7.5 + 170,
      i = L.zones.findIndex((q, k) => q.z0 < a && (L.zones[k + 1]?.z0 ?? Infinity) >= a - 20),
      q = L.zones[i - (L.zones[i].b === 'field' && L.zones[i].z0 >= a - 60 ? 1 : 0)];
    /* (the stretch that ends at the railway's open ground, taking a piece out of the one before if it's short) */
    if (q && !['tube', 'city'].includes(q.b)) {
      const k = L.zones.indexOf(q),
        was = q.b;
      if (k > 0 && (L.zones[k + 1]?.z0 ?? 0) > a + 20 && was === 'field') {
        if (a - long > q.z0 + 40) L.zones.splice(k + 1, 0, { z0: a - long, b: 'lake' }, { z0: a, b: 'field' });
        else L.zones.splice(k, 1, { z0: q.z0, b: 'lake' }, { z0: a, b: 'field' });
      } else {
        q.b = 'lake';
        if (k > 0 && q.z0 > a - long && a - long - L.zones[k - 1].z0 > SCRAP && L.zones[k - 1].b !== 'tube') q.z0 = a - long;
      }
    }
    const on = L.train.open + 20;
    /* (its forks come before the train) */
    if (L.forks.some((f) => f.zc < a)) L.forks = L.forks.filter((f) => f.zc + FL + 30 <= on);
    if (!L.forks.some((f) => f.zc + FL + 30 > on)) {
      L.zones = L.zones.filter((q) => q.z0 < on || q.z0 > tail(L));
      L.zones.push({ z0: on, b: 'lake' });
      L.zones.sort((p, q) => p.z0 - q.z0);
    }
    for (const q of L.zones) if (q.z0 >= tail(L)) q.b = 'lake';
  }
  /* every sector (but the Gyre's) has at least one lagoon for its giant eel: if none came up, an open stretch floods. This runs
     after the forks, which lengthen their tunnels and push later stretches along, and never touches a tunnel.
     Next to another lagoon it simply makes one long lagoon */
  {
    const inSector = (i: number) => L.zones[i].z0 < tail(L) && !(L.mid && L.zones[i].z0 >= L.mid.z - 150 && L.zones[i].z0 < L.mid.open) && !(L.train && L.zones[i].z0 >= L.train.z - 170 && L.zones[i].z0 < L.train.open);
    if (!town && !isDry(n) && !L.zones.some((q, i) => q.b === 'lake' && inSector(i))) {
      const lr = rng(seed + n * 7919 + 303),
        ok = L.zones.map((_, i) => i).filter((i) => i > 0 && inSector(i) && L.zones[i].b !== 'tube');
      if (ok.length) L.zones[roomy(L, ok)[Math.floor(lr() * roomy(L, ok).length)]].b = 'lake';
    }
    /* and from sector 2, somewhere with traffic to look down on: a stretch of city, or an expressway beside you */
    const want: Biome | null = smallCity(n) ? 'city' : n > 1 && !town ? 'road' : null;
    if (want && !L.zones.some((q, i) => (q.b === 'city' || (want === 'road' && q.b === 'road')) && inSector(i))) {
      const lr = rng(seed + n * 7919 + 1919),
        far = (i: number) => want !== 'city' || !L.train || (L.zones[i + 1]?.z0 ?? Infinity) <= L.train.z - 170 - CITY_OFF || L.zones[i].z0 >= L.train.open + CITY_OFF,
        ok = L.zones.map((_, i) => i).filter((i) => i > 0 && inSector(i) && far(i) && !['tube', 'lake'].includes(L.zones[i].b));
      if (want === 'city' && L.train && !ok.some((i) => lengthOf(L, i) >= v * 4 + 40)) {
        /* (with a railway there's little room left: it takes a piece out of whatever's well clear of the line) */
        const long = Math.ceil(v * 4 + 50),
          at: number[] = [];
        for (let z = 120; z + long < L.len - 210; z += 20) {
          if (z + long > L.train.z - 170 - CITY_OFF && z < L.train.open + CITY_OFF) continue;
          if (L.forks.some((f) => f.zc + FL + 30 > z && f.zc - 40 < z + long)) continue;
          /* (nor out of the Kraken's water) */
          if (isKraken(n) && [0, 0.5, 1].some((u) => zoneAt(L, z + long * u) === 'lake')) continue;
          let clear = true;
          for (let q = z; q <= z + long; q += 20) if (zoneAt(L, q) === 'tube') clear = false;
          if (clear) at.push(z);
        }
        if (at.length) {
          const z = at[Math.floor(lr() * at.length)],
            on = zoneAt(L, z + long);
          L.zones = L.zones.filter((q) => q.z0 < z || q.z0 > z + long);
          L.zones.push({ z0: z, b: 'city' }, { z0: z + long, b: on });
          L.zones.sort((p, q) => p.z0 - q.z0);
        }
      } else if (ok.length) L.zones[roomy(L, ok)[Math.floor(lr() * roomy(L, ok).length)]].b = want;
    }
  }
  /* in most sectors a crevasse runs on through the open ground next to it, long enough to cross into the next valley */
  if (!town && rng(seed + n * 7919 + 2424)() < 0.85) {
    const end = (i: number) => Math.min(tail(L), L.zones[i + 1]?.z0 ?? L.len),
      busy = (i: number) => battles(L).some((q) => end(i) > q.z - 170 && L.zones[i].z0 < q.open);
    for (let i = 0; i < L.zones.length; i++) {
      if (L.zones[i].b !== 'canyon' || L.zones[i].z0 > L.len - 500 || busy(i)) continue;
      if (end(i) - L.zones[i].z0 >= valleyRoom(v)) break;
      const j = [i + 1, i - 1].find((k) => ['field', 'hall'].includes(L.zones[k]?.b) && !busy(k) && Math.max(end(i), end(k)) - Math.max(0, Math.min(L.zones[i].z0, L.zones[k].z0)) >= valleyRoom(v));
      if (j == null) continue;
      L.zones[j].b = 'canyon';
      break;
    }
  }
  /* (a bridge needs a long clear run, so it's placed before the valleys; an ordinary convoy fits in round them) */
  const over = con && bridgeIn(seed, n);
  if (over) L.convoy = reserveConvoy(L, seed, n);
  if (!town) L.hops = reserveValleys(L, seed, n);
  if (con && !over) L.convoy = reserveConvoy(L, seed, n);
  tidy(L);
  L.biome = L.zones[0].b;
  const hard: { z: number; end: number; skip: 'warden' | 'ambush' }[] = [];
  /* hidden paths: cracked panels in a wall you can smash through. Each one is a stretch of track of its own,
     laid out past the end of the level where nothing else is, with its own enemies and a wealth of red crystals,
     and it comes out on the main track just past a hard part (a Warden or an ambush) that it lets you skip */
  {
    const sr = rng(seed + n * 7919 + 404),
      inFork = (z: number, pad: number) => L.forks.some((fk) => z > fk.zc - pad && z < fk.zc + FL + pad),
      cands: { z: number; side: -1 | 1; surf: Biome }[] = [];
    /* any wall can hide one (rock, a tube or hall wall, or a building standing beside the open range), never in a fork, with no fork between it and the hard part it skips, and with room for
       that hard part before the boss */
    const forkIn = (z0: number, z1: number) => L.forks.some((fk) => z1 > fk.zc - 50 && z0 < fk.zc + FL + 20);
    /* (nor in a wall that drops away for a crossing between valleys, or coming out into one) */
    const vale = (z: number, on: number) => inValley(L, z - 90, z + 90, v) || inValley(L, z + on, z + on, v) || onConvoy(L, z + on, z + on);
    L.zones.forEach((q, i) => {
      if (q.b === 'cave' || q.b === 'bldg' || (L.sea && q.z0 >= L.sea.z0)) return;
      const a = Math.max(q.z0 + 50, 140),
        b = Math.min((L.zones[i + 1]?.z0 ?? L.len) - 75, L.len - 395);
      for (let t = 0; t < 6 && b > a; t++) {
        const z = Math.round((a + sr() * (b - a)) / SP) * SP;
        if (inFork(z, 70) || forkIn(z, z + 330) || vale(z, 290) || vale(z, 330)) continue;
        cands.push({ z, side: q.b === 'road' ? (-roadSide(L, z) as -1 | 1) : sr() < 0.5 ? -1 : 1, surf: q.b });
        break;
      }
    });
    /* up to two a sector, well apart, the first one round a Warden and the second round an ambush */
    const found: { z: number; side: -1 | 1; surf: Biome; main?: 1 }[] = [];
    /* from sector 3, one that goes round the hard stretch before the main event, if there's a wall for it */
    if (n > 2) {
      const at: number[] = [];
      for (let z = Math.ceil((test.z - 330) / SP) * SP; z <= test.z - 60; z += SP) {
        const i = L.zones.findIndex((q) => q.z0 > z),
          q = L.zones[(i < 0 ? L.zones.length : i) - 1];
        if (z < 140 || (L.sea && z > L.sea.z0 - 75) || z < q.z0 + 50 || (i > 0 && z > L.zones[i].z0 - 75) || inFork(z, 70) || forkIn(z, test.end + 30) || vale(z, test.end + 30 - z)) continue;
        at.push(z);
      }
      if (at.length) {
        const z = at[Math.floor(sr() * at.length)],
          b = zoneAt(L, z);
        found.push({ z, side: b === 'road' ? (-roadSide(L, z) as -1 | 1) : sr() < 0.5 ? -1 : 1, surf: b, main: 1 });
      }
    }
    for (const c of cands.sort(() => sr() - 0.5))
      if (found.length < (n === 1 ? 1 : 2) && found.every((f) => Math.abs(f.z - c.z) > 460)) found.push(c);
    found.sort((u, v) => u.z - v.z);
    found.forEach((f, i) => {
      const skip = f.main ? testSkip : i === 0 || n === 1 ? 'warden' : 'ambush';
      /* the hard part starts a little past the wall, clear of any fork chamber */
      let hz = f.z + (skip === 'warden' ? 200 : 150);
      for (const fk of L.forks) if (hz > fk.zc - 50 && hz < fk.zc + LC + 40) hz = fk.zc + FL + 40;
      if (f.main) hz = test.z;
      const hEnd = f.main ? test.end : hz + (skip === 'warden' ? 60 : 150);
      if (hEnd > L.len - 130) return;
      if (!f.main) hard.push({ z: hz, end: hEnd, skip });
      const c0 = L.len + 60000 + i * 3000,
        len = 650 + n * 30,
        rock = f.surf === 'canyon',
        pool: EnemyType[] = ['grub', 'grub', 'wisp', 'wisp', 'imp', ...(n > 2 ? (['orb'] as EnemyType[]) : [])],
        waves: Wave[] = [];
      /* the hidden way's own landscape, joined on after everything else: a rock cave, or a building's lit floor
         that ramps down a level into a service tunnel underground (see SECRET_DROP in track.ts) */
      L.zones.push({ z0: c0 - 80, b: rock ? 'cave' : 'bldg' });
      if (!rock) L.zones.push({ z0: c0 + SECRET_LOBBY + SECRET_RAMP - 20, b: 'under' });
      for (let z = c0 + (rock ? 70 : SECRET_LOBBY + SECRET_RAMP + 20); z < c0 + len - 60; z += Math.max(34, 58 - n * 3) + sr() * 26) {
        const type = pool[Math.floor(sr() * pool.length)];
        if (type === 'imp') {
          /* dart squads come down the tunnel at you, packed tighter to fit */
          const q = squad(sr, n);
          waves.push({ z, type, ...q, offs: q.offs.map(([x, y]): V2 => [x * 0.55, y * 0.55]) });
          continue;
        }
        const c = type === 'orb' ? 1 : type === 'wisp' ? 2 + Math.floor(sr() * 2) : 3 + Math.floor(sr() * 3),
          offs: V2[] = [];
        for (let k = 0; k < c; k++) {
          const a = (k / c) * 6.283 + sr();
          offs.push([Math.cos(a) * 3.5, Math.sin(a) * 2.2]);
        }
        waves.push({ z, type, offs });
      }
      /* a worm (or from sector 2, a dragon) in the middle */
      waves.push({ z: c0 + len * 0.5, type: n > 1 ? 'dragon' : 'worm', offs: [[0, 0]] });
      waves.sort((u, v) => u.z - v.z);
      /* treasure: red crystals all the way through */
      for (let z = c0 + 30; z < c0 + len; z += 9 + sr() * 14)
        L.deco.push({ z, x: (sr() - 0.5) * 12, y: (sr() - 0.5) * 8, r: 0.5 + sr() * 0.45, a: sr() * 6, sp: 0.5 + sr() * 2, cr: 1, hp: 1, hit: 0 });
      /* where you come out: just past the hard part, never inside a fork */
      let to = hEnd + 30;
      for (const fk of L.forks) if (to > fk.zc - 50 && to < fk.zc + FL + 20) to = fk.zc + FL + 30;
      L.secrets.push({ z: f.z, side: f.side, surf: f.surf, skip, c0, len, waves, to: Math.min(to, L.len - 60) });
    });
    /* (no cracked wall to dive into, or to come up out of, in the middle of the mid-sector boss attack) */
    const m = L.mid;
    const tn = L.train;
    if (tn) L.secrets = L.secrets.filter((s) => (s.z < tn.z - 200 || s.z > tn.open) && (s.to < tn.z - 40 || s.to > tn.end));
    /* (nor one that opens on, or comes out in, the hard stretch before the main event) */
    if (n > 1) L.secrets = L.secrets.filter((s) => (s.z < test.z - 40 || s.z > test.end + 60) && (s.to < test.z - 165 || s.to > test.end + 20));
    if (m) L.secrets = L.secrets.filter((s) => (s.z < m.z - 200 || s.z > m.open + 50) && (s.to < m.z - 40 || s.to > m.open + 50));
  }

  /* the hard stretch itself: an ambush into a battle; a Warden where there's time to bring it down. In sector 1 the
     Warden is the main event (the one its hidden path goes round, if there is one) */
  for (let i = hard.length - 1; i >= 0; i--) if (n > 1 && !L.secrets.some((s) => s.z < hard[i].z && s.to > hard[i].z)) hard.splice(i, 1);
  if (n === 1) {
    if (!hard.length) hard.push({ z: show, end: show + 60, skip: 'warden' });
    L.test = { z: hard[0].z, end: hard[0].end };
  } else {
    hard.push({ ...test, skip: testSkip });
    L.test = test;
  }

  /* dart ship formations draw from their own stream, so adding them left every other layout unchanged */
  const sq = rng(seed + n * 7919 + 101);
  /* enemy waves get denser and nastier each sector */
  const pool: EnemyType[] = ['grub', 'grub', 'wisp'].concat(
    n > 1 ? ['imp', 'wisp'] : [],
    n > 2 ? ['orb', 'imp'] : [],
  ) as EnemyType[];
  const first = battles(L)[0]?.z ?? L.len * 0.6,
    /* (sparse in the warm-up, closing up as the battle nears, and closer still on the run to the boss) */
    pace = (z: number) => (z < v * RULES.warm ? 1.3 : z < first ? 1.15 - (0.25 * z) / first : 0.85);
  for (let z = 120; z < L.len - 80; z += (Math.max(26, 62 - n * 5) + r() * 28) * pace(z)) {
    const type = pool[Math.floor(r() * pool.length)],
      form = Math.floor(r() * 3);
    const c =
      type === 'orb'
        ? 1 + (n > 3 && r() < 0.5 ? 1 : 0)
        : type === 'wisp'
          ? 2 + Math.floor(r() * 3)
          : 4 + Math.floor(r() * 3);
    const cx = (r() - 0.5) * 8,
      cy = (r() - 0.5) * 4,
      offs: V2[] = [];
    for (let i = 0; i < c; i++) {
      const u = c > 1 ? i / (c - 1) - 0.5 : 0,
        a = (i / c) * 6.283;
      offs.push(
        form === 0
          ? [cx + u * 12, cy]
          : form === 1
            ? [cx + u * 12, cy + Math.abs(u) * 6]
            : [cx + Math.cos(a) * 4, cy + Math.sin(a) * 3],
      );
    }
    if (type === 'imp') L.waves.push({ z, type, ...squad(sq, n) });
    else L.waves.push({ z, type, offs });
  }
  /* special weapon pickups (cyan diamonds) */
  for (let z = 260 + r() * 80; z < L.len - 80; z += Math.max(170, 300 - n * 16) + r() * 120)
    L.waves.push({ z, type: 'pu', kind: pickSpecial(r(), n), offs: [[(r() - 0.5) * 8, (r() - 0.5) * 4]] });
  /* a neon worm every few hundred units; the newer creatures draw from their own stream (nw), so adding them
     left every older layout unchanged. From sector 2 about half the worms are dragons instead. */
  const nw = rng(seed + n * 7919 + 202);
  for (let z = 180 + r() * 60; z < L.len - 120; z += 300 + r() * 140)
  {
    const dr = n > 1 && nw() < (extra('dragons') ? 0.8 : 0.35),
      x = (r() - 0.5) * 6,
      y = (r() - 0.5) * 3;
    L.waves.push({ z, type: dr ? 'dragon' : 'worm', offs: [[x, y]] });
    /* (dragons as an extra: every other one brings its mate) */
    if (dr && extra('dragons') && nw() < 0.5) L.waves.push({ z: z + 12, type: 'dragon', offs: [[-x, y + 3]] });
  }
  /* every lagoon has a giant eel that leaps across the track, and a second one if the lagoon is long */
  L.zones.forEach((q, i) => {
    if (q.b !== 'lake') return;
    const end = Math.min(L.len - 120, L.zones[i + 1]?.z0 ?? L.len);
    if (q.z0 > end - 30) return;
    /* (each with water enough for its leap; more of them if the lagoon is long) */
    for (let z = Math.min(q.z0 + 20 + nw() * 30, Math.max(q.z0 + 5, end - v * 5)); z < end - v * 4.5; z += (extra('eel') ? 230 : 460) + nw() * 60)
      L.waves.push({ z, type: 'eel', offs: [[nw() < 0.5 ? -1 : 1, 0]] });
  });
  /* the sea creatures keep to the water: lantern jellies drift up in lagoons, and from sector 2 glider rays sweep across them in pairs (and
     over the sea under a suspension bridge). Each needs enough water ahead to stay over it */
  const wet = (z: number, s: number, ...on: Biome[]) => on.includes(zoneAt(L, z)) && zoneAt(L, z + v * s) === zoneAt(L, z);
  for (let z = 150 + nw() * 80; z < L.len - 80; z += 95 + nw() * 75) {
    const ray = n > 1 && nw() < 0.5;
    if (!ray && wet(z, 4, 'lake')) {
      const c = 2 + Math.floor(nw() * 2),
        cx = (nw() - 0.5) * 6;
      L.waves.push({
        z,
        type: 'jelly',
        offs: Array.from({ length: c }, (_, i): V2 => [cx + (i - (c - 1) / 2) * 6, -2 + (nw() - 0.5) * 3]),
      });
    } else if (ray && wet(z, 5.5, 'lake', 'bridge')) {
      const sd = nw() < 0.5 ? -1 : 1;
      L.waves.push({
        z,
        type: 'manta',
        offs: [
          [sd, 4 + nw() * 2],
          [sd, 1 + nw() * 2],
        ],
      });
    }
  }
  /* enemy fighters (sector 2 on): a flight of two, then three from sector 4, every 380 units or so, from their
     own stream so every other layout stays the same. Only under open sky (a field, a lagoon or the crevasse,
     never under a roof): they come up behind you 200 units before their spot, so the sky must be open from there
     to a little past it. A flight with no room slides on until there is, or is left out */
  if (n > 1) {
    const rr = rng(seed + n * 7919 + 707),
      sky = (z: number) => {
        for (let d = -200; d <= 60; d += 10) if (!SKY.includes(zoneAt(L, z + d))) return false;
        return true;
      };
    const c = n > 3 ? 3 : 2,
      flight = (at: number) => {
        const y = 0.5 + rr() * 2;
        L.waves.push({ z: at, type: 'raider', offs: Array.from({ length: c }, (_, i): V2 => [(i - (c - 1) / 2) * 7, y + (i % 2) * 1.2]) });
      };
    for (let z = 330 + rr() * 120; z < L.len - 140; z += 330 + rr() * 140) {
      let at = z;
      while (at < Math.min(z + 300, L.len - 140) && !sky(at)) at += 10;
      if (!sky(at) || at >= L.len - 140) continue;
      flight(at);
      z = at;
    }
    L.flight = flight;
  }
  /* power-ups come closer together each sector */
  for (let z = 190 + r() * 60; z < L.len - 60; z += Math.max(100, 190 - n * 12) + r() * 100)
    L.waves.push({
      z,
      type: 'pu',
      kind: KINDS[Math.floor(r() * KINDS.length)],
      offs: [[(r() - 0.5) * 10, (r() - 0.5) * 4]],
    });
  /* the hard parts the hidden paths go round. Wardens: a pack of attack drones that holds the track
     and dives at you one by one, with mines either side of it. An ambush: a solid stretch of dart
     squads and hulks (crystals and mines in sector 1). Whatever was there before is cleared out first. */
  {
    const hr = rng(seed + n * 7919 + 606);
    for (const h of hard) {
      /* (power-ups and the lagoon's giant eel stay) */
      L.waves = L.waves.filter((w) => w.type === 'pu' || w.type === 'eel' || w.z < h.z - 40 || w.z > h.end + 10);
      if (h.skip === 'warden') {
        /* (four of them, six later on, in a wide V) */
        const c = n < 3 ? 4 : n < 9 ? 5 : 6;
        L.waves.push({ z: h.z, type: 'orb', mini: 1, offs: Array.from({ length: c }, (_, i): V2 => [(i - (c - 1) / 2) * 4.4, Math.abs(i - (c - 1) / 2) * 1.5 - 0.5]) });
        L.waves.push({ z: h.z - 12, type: 'wisp', offs: [[-12, 1], [12, 1]] });
        if (n > 1) L.waves.push({ z: h.z + 30, type: 'wisp', offs: [[-6, -2], [0, 4], [6, -2]] });
      } else
        for (let z = h.z, k = 0; z < h.end; z += 22 + hr() * 6, k++) {
          if (k % 2 === 0 && n > 1) L.waves.push({ z, type: 'imp', ...squad(hr, n + 1) });
          else {
            const type: EnemyType = n > 2 ? 'orb' : k % 2 ? 'wisp' : 'grub',
              c = type === 'orb' ? 2 : 4;
            L.waves.push({ z, type, offs: Array.from({ length: c }, (_, i): V2 => [(i - (c - 1) / 2) * 6, (hr() - 0.5) * 4]) });
          }
        }
    }
  }
  /* quiet ground where each hidden path comes out: you surface with room to breathe, not into a fight */
  for (const q of L.secrets) L.waves = L.waves.filter((w) => w.type === 'pu' || w.z < q.to - 10 || w.z > q.to + 160);
  L.waves.sort((a, b) => a.z - b.z);

  /* scenery: wall rocks, and red crystals you can shoot for cannon charge. About one rock in four hides a
     power-up (from its own random sequence, so the rest of the level is laid out the same) */
  const lr = rng(seed + n * 7919 + 1010);
  for (let z = 30; z < L.len + 3000; z += 14 + r() * 30) {
    if (r() < 0.45) {
      let x: number, y: number;
      const zb = zoneAt(L, z);
      if (zb === 'tube') {
        const t = r() * 6.283;
        x = Math.cos(t) * 8.6;
        y = Math.sin(t) * 8.6;
      } else if (zb === 'canyon' || zb === 'city') {
        x = 0;
        y = -40;
      } else if (zb === 'hall') {
        x = (r() < 0.5 ? -1 : 1) * 11;
        y = -6 + r() * 12;
      } else {
        x = (r() < 0.5 ? -1 : 1) * (12 + r() * 30);
        y = -5;
        /* (off the expressway, down beside it) */
        if (zb === 'road') {
          x = -roadSide(L, z) * Math.abs(x);
          y = -14;
        }
      }
      const rr = 1.8 + r() * 1.6;
      /* (none on the railway) */
      if (L.train && z > L.train.z - 170 && z < L.train.open + 20 && zb === 'field') x = -railSide(L, z) * (Math.abs(x) + (crossing(L, z) ? 22 : 0));
      /* (bigger rocks take more shots to break) */
      L.deco.push({ z, x, y, r: rr, rock: 1, rk: 1, a: r() * 6, sp: 0, hp: Math.round(rr * 1.5), hit: 0 });
      if (lr() < 0.25) L.deco[L.deco.length - 1].loot = lr() < 0.3 ? pickSpecial(lr(), n) : KINDS[Math.floor(lr() * 4)];
    } else
      L.deco.push({
        z,
        x: (r() - 0.5) * 14,
        y: (r() - 0.5) * 8,
        r: 0.5 + r() * 0.45,
        a: r() * 6,
        sp: 0.5 + r() * 2,
        cr: 1,
        hp: 1,
        hit: 0,
      });
  }
  /* telephone poles along the open range, each wired to the previous one on its side */
  {
    const last: Record<number, number> = { [-1]: -1, 1: -1 };
    for (let z = 20; z < L.len + 3000; z += 16 + r() * 22) {
      const sd = r() < 0.5 ? -1 : 1;
      const p: Pylon = { z, x: sd * (22 + r() * 5), h: 11 + r() * 5, sd, prev: last[sd], hp: 1, hit: 0, pole: 1 };
      if (L.train && z > L.train.z - 170 && z < L.train.open + 10 && (sd === railSide(L, z) || crossing(L, z))) {
        /* (its wires stop here too, rather than stretching on over the railway) */
        last[sd] = -1;
        continue;
      }
      L.pylons.push(p);
      last[sd] = L.pylons.length - 1;
    }
  }
  for (let i = 0; i < 72; i++) L.hills.push(4 + r() * 14 + (i % 5 === 0 ? r() * 22 : 0));

  /* keep fork chambers clear so the choice has your full attention; enemies wait in the branches */
  const inF = (z: number) => L.forks.some((f) => z > f.zc - 40 && z < f.zc + FL + 10);
  const inChamber = (z: number) => L.forks.some((f) => z > f.zc - 40 && z < f.zc + LC + 30);
  L.waves = L.waves.filter((w: Wave) => !inChamber(w.z));
  L.deco = L.deco.filter((d: Deco) => !inF(d.z));

  /* forcefield gates: one a sector from sector 2 (the first is all learning the basics), two from sector 4, on a steady stretch of tunnel, hall or open ground (never
     a crevasse, whose walls wander), clear of forks, hidden paths and the boss (squadrons keep clear of them, below). No enemies come at you
     in the last stretch before one, so it has your full attention */
  {
    const gr = rng(seed + n * 7919 + 909),
      want = n < 2 ? 0 : !extra('gates') ? 1 : n >= 4 ? 3 : 2,
      steady = (z: number) => {
        const b = zoneAt(L, z);
        if (b === 'canyon' || b === 'road') return false;
        for (let d = -40; d <= 20; d += 10) if (zoneAt(L, z + d) !== b) return false;
        return true;
      },
      spots: number[] = [];
    for (let z = Math.round(v); z <= L.len - 320; z += 10)
      if (
        z > v * RULES.warm + 170 &&
        !battles(L).some((b) => z > b.z - 170 && z < b.open) &&
        !(z > L.test!.z - 60 && z < L.test!.end + 190) &&
        steady(z) &&
        !onConvoy(L, z - 20, z + 20) &&
        !(L.sea && z > L.sea.z0 - 60) &&
        !L.forks.some((f) => z > f.zc - 80 && z < f.zc + FL + 40) &&
        !L.secrets.some((q) => Math.abs(q.z - z) < 150)
      )
        spots.push(z);
    const at: number[] = [];
    while (at.length < want) {
      const ok = spots.filter((z) => at.every((a) => Math.abs(a - z) >= 400));
      if (!ok.length) break;
      at.push(ok[Math.floor(gr() * ok.length)]);
    }
    for (const z of at.sort((a, b) => a - b)) {
      L.gates.push(makeGate(z, zoneAt(L, z), n));
      L.waves = L.waves.filter((w) => w.type === 'pu' || w.z < z - 170 || w.z > z + 40);
    }
  }
  placeFlags(L, v);
  /* the friendly squadron flies in once a sector, for its hardest stretch: where the most enemies come at you together (Chris:
     not coming and going all the time). Clear of the secret tunnels and the boss, and only over open ground: fighters can't fly in a tunnel or a hall, so where they come in the track stays
     open for a good while (if a tunnel follows sooner, they break off before it: see stepWing) */
  {
    const open = (z: number) => SKY.includes(zoneAt(L, z)),
      roomy = (z: number) => {
        for (let d = -30; d <= 260; d += 10) if (!open(z + d)) return false;
        return true;
      },
      spots: number[] = [];
    for (let z = 250; z <= L.len - 350; z += 10)
      if (roomy(z) && !L.secrets.some((q) => Math.abs(q.z - z) < 120) && !L.gates.some((g) => z > g.z - 300 && z < g.z + 60))
        spots.push(z);
    /* how much comes at you over the next stretch: enemies, the big ones counting for more */
    const heavy = (z: number) =>
      L.waves.reduce((k, w) => k + (w.type === 'pu' || w.z < z || w.z > z + v * 14 ? 0 : w.offs.length * (['worm', 'dragon', 'eel'].includes(w.type) || w.mini ? 3 : 1)), 0);
    let best = -1;
    for (const z of spots) {
      const k = heavy(z);
      if (k > best) (best = k), (L.allies = [z]);
    }
  }
  placeFleet(L, seed, n, v);
  placeTowers(L, seed, n);
  placeDrops(L, seed, n, hard);
  placeGround(L, seed, n);
  /* a sector short of open sky still gets at least two flights of enemy fighters (you can always take them on in
     a dogfight; on the rail, under a roof, they pull ahead and break away): wherever nothing else clears them out
     (hard sections, fork chambers, where a hidden path comes out, a forcefield's run-up, a tower) */
  if (L.flight) {
    const clear = (z: number) =>
      !hard.some((h) => z > h.z - 40 && z < h.end + 10) &&
      !L.secrets.some((q) => z > q.to - 10 && z < q.to + 160) &&
      !L.forks.some((f) => z > f.zc - 40 && z < f.zc + LC + 30) &&
      !L.gates.some((g) => z > g.z - 40 && z < g.z + 170) &&
      !L.towers.some((t) => z > t.z - 70 && z < t.z + t.d + 8) &&
      !L.waves.some((w) => w.type === 'raider' && Math.abs(w.z - z) < 250);
    for (const k of [0.35, 0.7, 0.5, 0.2, 0.85]) {
      if (L.waves.filter((w) => w.type === 'raider').length >= 2) break;
      const want = Math.round((L.len * k) / 10) * 10;
      /* (the nearest clear spot to there) */
      for (let d = 0; d < 200; d += 10) {
        const z = [want + d, want - d].find((q) => q > 200 && q < L.len - 160 && clear(q));
        if (z != null) {
          L.flight(z);
          break;
        }
      }
    }
    L.waves.sort((a, b) => a.z - b.z);
    delete L.flight;
  }
  shape(L, n, v, hard);
  /* (the Widow's walk is a long one: only the last part of it is kept quiet) */
  L.hush = BORDER[(n - 1) % BORDER.length] === 'widow' && !L.sky ? Math.round(v * 15) : !L.sky && ['hydra', 'vesper', 'stormcrow'].includes(BORDER[(n - 1) % BORDER.length]) ? Math.round(v * 13) : L.tail ?? (L.sea ? Math.round(v * 14) : undefined);
  if (L.hush) {
    /* (and nothing else going on while it does: just a few light enemies) */
    const z0 = L.len - L.hush,
      by = (z: number) => z < z0;
    /* (a few light ones, so there's always something to shoot, but never a crowd in front of it) */
    let last = -Infinity;
    L.waves = L.waves.filter((w) => {
      if (w.type === 'pu' || w.z < z0) return true;
      if (w.z - last < v * 3.2 || !['orb', 'grub', 'imp', 'wisp', 'raider'].includes(w.type)) return false;
      last = w.z;
      w.offs = w.offs.slice(0, 3);
      return true;
    });
    /* (nothing big, and no fighters, still in front of you as the Leviathan comes up: a few small things instead) */
    if (L.sea)
      for (const [i, w] of L.waves.entries())
        if (w.z > z0 - v * 9 && !['pu', 'orb', 'grub', 'imp', 'wisp'].includes(w.type)) L.waves[i] = { z: w.z, type: i % 2 ? 'wisp' : 'grub', offs: [[-6, 1], [0, 3], [6, 1]] };
    /* (nor a dragon, a worm or a pack of fighters still hanging about as the Maw or the Reaper comes in) */
    if (['maw', 'reaper'].includes(BORDER[(n - 1) % BORDER.length]))
      for (const [i, w] of L.waves.entries())
        if (w.z > z0 - v * 6 && !['pu', 'orb', 'grub', 'wisp'].includes(w.type)) L.waves[i] = { z: w.z, type: i % 2 ? 'wisp' : 'grub', offs: [[-6, 1], [6, 1]] };
    L.gates = L.gates.filter((g) => by(g.z));
    L.towers = L.towers.filter((t) => by(t.z));
    L.allies = L.allies.filter((z) => by(z + v * 12));
    /* (and no ships where the Leviathan comes up) */
    if (L.sea) L.sea.ships = L.sea.ships.filter((q) => q.z < L.len - 60);
  }
  placeCarriers(L, seed, n, v);
  /* the reward after the main event: a weaving run of crystals with power-ups along it, and nothing in your way */
  const b0 = battles(L)[0],
    from = n === 1 ? L.test.end + v * 1.5 : b0 ? b0.end + v * 0.8 : (L.carriers.find((z) => z > L.test!.end - v) ?? Infinity) + v * 8.5,
    to = from + v * 3.8;
  if (to < L.len - 60) {
    L.reward = { z: from, end: to };
    L.waves = L.waves.filter((w) => w.z < from - 15 || w.z > to + 15);
    L.deco = L.deco.filter((d) => d.rock || d.z < from - 10 || d.z > to + 10);
    for (let z = from, k = 0; z < to; z += v * 0.22, k++) L.deco.push({ z, x: Math.sin(k * 0.55) * 4.5, y: Math.cos(k * 0.4) * 2, r: 0.7, a: k, sp: 1.5, cr: 1, hp: 1, hit: 0 });
    [0.2, 0.55, 0.9].forEach((k, i) =>
      L.waves.push({ z: from + (to - from) * k, type: 'pu', kind: i === 1 ? pickSpecial(br(), n) : KINDS[Math.floor(br() * KINDS.length)], offs: [[(i - 1) * 3, 0]] }),
    );
    L.waves.sort((a, b) => a.z - b.z);
  }
  placeRays(L, seed, n);
  return L;
}

/** the shape of a sector: nothing heavy in the warm-up, a breather after a big battle, and no long empty stretches
    anywhere else (a light group goes in the middle of any that are left) */
function shape(L: Level, n: number, v: number, hard: { z: number; end: number }[]) {
  const bs = battles(L),
    rests = bs.filter((b) => !b.pass).map((b) => [b.end - 1, b.end + v * RULES.breather + 1]);
  L.waves = L.waves.filter(
    (w) => w.type === 'pu' || (!(w.z < v * RULES.warm && !LIGHT.includes(w.type)) && !rests.some(([a, b]) => w.z > a && w.z < b)),
  );
  const ok = (z: number) =>
    !rests.some(([a, b]) => z > a && z < b) &&
    !hard.some((h) => z > h.z - 40 && z < h.end + 10) &&
    !L.secrets.some((q) => z > q.to - 10 && z < q.to + 160) &&
    !L.forks.some((f) => z > f.zc - 40 && z < f.zc + LC + 30) &&
    !L.gates.some((g) => z > g.z - 170 && z < g.z + 40) &&
    !L.towers.some((t) => z > t.z - (t.tall ? 70 : 10) && z < t.z + t.d + 8);
  for (let k = 0; k < 40; k++) {
    const gap = lulls(L, v).find((g) => {
      if (g.b - g.a < v * RULES.lull * 0.8) return false;
      const mid = (g.a + g.b) / 2;
      for (let d = 0; d < (g.b - g.a) * 0.35; d += 5)
        for (const z of [mid + d, mid - d])
          if (ok(z)) {
            const c = 3 + (k % 2);
            L.waves.push({ z, type: k % 2 && n > 1 ? 'wisp' : 'grub', offs: Array.from({ length: c }, (_, i): V2 => [(i - (c - 1) / 2) * 4, (i % 2) * 2 - 1]) });
            return true;
          }
      return false;
    });
    if (!gap) break;
  }
  L.waves.sort((a, b) => a.z - b.z);
}

/** checkpoints: one just before and just after each battle, one just before the boss, and as many between as keep them
    no more than 30 seconds apart. Never in a fork, in a battle, or just before a forcefield: someone starting again
    there would meet the wall before they could shoot crystals for ammunition */
function placeFlags(L: Level, v: number) {
  const gap = Math.max(300, 8 * v),
    bs = battles(L),
    ok = (z: number) =>
      z > 150 &&
      z < tail(L) &&
      !L.forks.some((f) => z > f.zc - 50 && z < f.zc + FL + 20) &&
      !L.gates.some((g) => z > g.z - gap && z < g.z + 40) &&
      !bs.some((b) => z > b.z - 10 && z < b.end + 10),
    /* the first clear spot going from a to b */
    find = (a: number, b: number) => {
      for (let z = a; a < b ? z <= b : z >= b; z += a < b ? 10 : -10) if (ok(z)) return z;
      return null;
    },
    at: number[] = [0],
    most = v * RULES.checkpoint,
    fill = (to: number) => {
      for (let k = 0; k < 12; k++) {
        const a = at[at.length - 1],
          left = to - a;
        if (left <= most) return;
        const step = left / Math.ceil(left / (most * 0.95)),
          z = find(a + step, a + Math.max(160, step * 0.4)) ?? find(a + step, Math.min(a + most, to - 160));
        if (z == null) return;
        at.push(z);
      }
    };
  for (const b of bs) {
    const before = find(b.z - 20, b.z - v * 9),
      after = find(b.end + 20, b.end + v * 9);
    if (before != null) {
      fill(before);
      if (before - at[at.length - 1] >= 160) at.push(before);
    }
    if (after != null) at.push(after);
  }
  fill(L.len - 40);
  L.flags = at.slice(1).map((z) => ({ z, boss: false, hit: 0, n: 0 }));
  L.flags.push({ z: L.len - 40, boss: true, hit: 0, n: 0 });
  L.flags.forEach((f, i) => (f.n = i + 1));
  L.nflags = L.flags.length;
}

/** where the enemy carrier comes through, offering a dogfight: from sector 3, one a sector and never more (Chris) */
function placeCarriers(L: Level, seed: number, n: number, v: number) {
  const want = n < 3 ? 0 : 1,
    cr = rng(seed + n * 7919 + 1717),
    all: number[] = [];
  if (!want) return;
  /* out on the ocean it's the last of their fleet: an aircraft carrier, on the water before the great bridge (Chris) */
  if (L.sea && L.fleet && !L.sky) {
    L.flat = { side: cr() < 0.5 ? -1 : 1 };
    L.carriers.push(Math.round(L.fleet.end - v * 0.5));
    /* (nothing else on that side of the water, and no small craft in the way) */
    const z0 = L.fleet.end,
      z1 = L.sea.br;
    L.sea.ships = L.sea.ships.filter((q) => q.z < z0 - 60 || q.z > z1 + 60);
    return;
  }
  for (let z = 300; z < L.len; z += 20) if (carrierRoom(L, z, v) && carrierRoom(L, z + 80, v)) all.push(z);
  /* (clear of the times the Kraken goes by) */
  /* (tried a few at a time, spread out: it takes a while to work out) */
  const seen = isKraken(n) && krakGood(L, n) ? all.filter((_, i) => i % 6 === 0).filter((c) => krakGood({ ...L, carriers: [c] }, n)) : [],
    spots = seen.length ? seen : all;
  /* (with no battle in the sector, the dogfight is the main event: one comes just after the hard stretch) */
  if (!battles(L).length) {
    const z = spots.find((z) => z > L.test!.end + v);
    if (z != null && z < L.test!.end + v * 9) L.carriers.push(z);
  }
  while (L.carriers.length < want) {
    const free = spots.filter((z) => L.carriers.every((c) => Math.abs(c - z) > v * 20));
    if (!free.length) break;
    L.carriers.push(free[Math.floor(cr() * free.length)]);
  }
  L.carriers.sort((a, b) => a - b);
}

/** ground units: groups of jeeps, troop carriers, light tanks and (from sector 4) heavy tanks, more of them each
    sector, wherever there's enough open range, grid hall or mountain pass to drive on. Clear of forcefields, of a boss's first
    attack, of the railway and of where hidden paths come out. From their own random stream, so everything else in
    a level is laid out as before */
function placeGround(L: Level, seed: number, n: number) {
  const gr = rng(seed + n * 7919 + 1515),
    want = L.extras!.includes('ground') ? Math.min(7, 2 + Math.ceil(n * 0.6)) : Math.min(4, 1 + Math.ceil(n * 0.3)),
    pool: (GroundType | 'hovercraft')[] = n < 2 ? ['jeep', 'tank'] : n < 4 ? ['jeep', 'tank', 'hound', 'apc'] : ['jeep', 'tank', 'hound', 'apc', 'heavy', 'hovercraft'],
    /* (on is how far ahead the ground must run on) */
    ok = (z: number, on = 110) => {
      const b = zoneAt(L, z);
      if (b !== 'field' && b !== 'hall' && b !== 'canyon' && b !== 'city') return false;
      for (let d = -20; d <= on; d += 10) if (zoneAt(L, z + d) !== b) return false;
      return (
        /* (one big threat at a time: no armour in a forcefield's run-up) */
        !L.gates.some((g) => g.z > z - 30 && g.z < z + 240) &&
        !onConvoy(L, z - 40, z + 60) &&
        !inValley(L, z - 10, z + spdOf(n) * 2.5, spdOf(n)) &&
        !L.secrets.some((q) => z > q.to - 20 && z < q.to + 170) &&
        !(L.mid && z > L.mid.z - 200 && z < L.mid.open - 300) &&
        !(L.train && z > L.train.z - 200 && z < L.train.end + 120)
      );
    },
    spots: number[] = [],
    at: number[] = [];
  for (let z = 150; z < L.len - 130; z += 10) if (ok(z)) spots.push(z);
  for (const gap of [300, 200, 130])
    while (at.length < want) {
      const free = spots.filter((z) => at.every((a) => Math.abs(a - z) >= gap));
      if (!free.length) break;
      at.push(free[Math.floor(gr() * free.length)]);
    }
  /* (short of room, as in the early tunnels: shorter stretches will do, so every sector has some if it can) */
  if (at.length < 2)
    for (let z = 130; z < L.len - 60 && at.length < 2; z += 10) if (ok(z, 60) && at.every((a) => Math.abs(a - z) >= 120)) at.push(z);
  let k = Math.floor(gr() * pool.length);
  for (const z of at.sort((a, b) => a - b)) {
    let type = pool[k++ % pool.length];
    /* (a heavy tank is too wide for a mountain pass) */
    if (type === 'heavy' && ['canyon', 'city'].includes(zoneAt(L, z))) type = 'tank';
    /* (and a hovercraft wants flat open ground) */
    if (type === 'hovercraft' && zoneAt(L, z) !== 'field') type = 'apc';
    const
      sd = gr() < 0.5 ? -1 : 1,
      x = 9 + gr() * 5;
    L.waves.push({
      z,
      type,
      offs:
        type === 'jeep'
          ? Array.from({ length: n < 3 ? 2 : 3 }, (_, i): V2 => [(i % 2 ? -sd : sd) * (x + i * 2), i * 9])
          : type === 'hound'
            ? Array.from({ length: n < 8 ? 2 : 3 }, (_, i): V2 => [(i % 2 ? -sd : sd) * (x - 3 + i), i * 22])
          : type === 'tank' && n > 1
            ? [[sd * x, 0], [-sd * x, 16]]
            : type === 'heavy'
              ? [[sd * 9, 0]]
              : [[sd * x, 0]],
    });
  }
  L.waves.sort((a, b) => a.z - b.z);
}

/** care packages: a crate dropped by parachute a little before the level's most enemy-heavy stretches (its hard
    parts, a Warden or an ambush, and the densest runs of waves), one in sector 1, up to three later on. Under
    open sky where there is some (a parachute drop); otherwise in the tunnel, where it rises through a floor
    hatch. From their own random stream, so everything else in a level is laid out as before */
function placeDrops(L: Level, seed: number, n: number, hard: { z: number; end: number }[]) {
  const dr = rng(seed + n * 7919 + 1212),
    want = n === 1 ? 1 : n < 5 ? 2 : 3,
    W8: Partial<Record<EnemyType, number>> = { orb: 2.5, raider: 3, imp: 2, dragon: 3, worm: 2, eel: 3 },
    /* how heavy the next 150 units are */
    load = (z: number) => L.waves.reduce((s, w) => s + (w.type !== 'pu' && w.z >= z && w.z < z + 150 ? (W8[w.type] ?? 1) : 0), 0),
    sky = (z: number) => {
      for (let d = 0; d <= 90; d += 10) if (!SKY.includes(zoneAt(L, z + d))) return false;
      return true;
    },
    spots: { z: number; s: number }[] = [];
  for (const h of hard) spots.push({ z: h.z, s: h.z === L.test?.z ? 999 : 99 });
  for (let z = 250; z < L.len - 260; z += 25) spots.push({ z, s: load(z) + dr() * 1.5 });
  spots.sort((a, b) => b.s - a.s);
  for (const sp of spots) {
    if (L.drops.length >= want) break;
    /* dropped as you pass a point 170 to 350 before the heavy stretch, under open sky (up to 600 before it if
       there's no open sky nearer, as in sector 1's long tunnels) */
    let at = -1;
    for (let d = 170; d <= 600; d += 10)
      if (sky(sp.z - d) && sp.z - d > 120) {
        at = sp.z - d;
        break;
      }
    /* no open sky: it comes up through the tunnel floor, 170 before */
    if (at < 0 && sp.z - 170 > 120) at = sp.z - 170;
    if (at < 0 || L.drops.some((z) => Math.abs(z - at) < 300)) continue;
    L.drops.push(at);
  }
  L.drops.sort((a, b) => a - b);
}

/** buildings in the way on the open range: fields, and drowned ones standing in lagoons (never a tunnel, hall,
    crevasse or anywhere underground). Low ones you climb over; tall ones (more of them each sector) you climb over too, or
    shoot down with heavy fire.
    They keep clear of forcefields, of the stretch just past a checkpoint (a restart never puts one straight in
    front of you), of hidden paths and where they come out, and of the boss.
    From their own random stream, so everything else in a level is laid out as before */
function placeTowers(L: Level, seed: number, n: number) {
  const tr = rng(seed + n * 7919 + 1111),
    /* (never one on its own in the middle of a city street: there it's whole rows of buildings, or nothing) */
    OPEN: Biome[] = ['field', 'lake'],
    /* (as an extra they stand close together; otherwise only now and then) */
    gap = L.extras!.includes('towers') ? 1 : 2.4,
    field = (z0: number, z1: number) => {
      if (onConvoy(L, z0, z1)) return false;
      for (let z = z0; z <= z1; z += 10) if (!OPEN.includes(zoneAt(L, z))) return false;
      return OPEN.includes(zoneAt(L, z1));
    },
    /* tall ones are rare: at most two a sector, well apart (Chris: fewer very tall buildings on the rail) */
    tallP = Math.min(0.2, 0.08 + n * 0.012);
  let lastTall = -Infinity,
    talls = 0;
  for (let z = 200 + tr() * 60; z < L.len - 300; ) {
    const tall = tr() < tallP && talls < 2 && z - lastTall > spdOf(n) * 20,
      d = tall ? 10 + tr() * 5 : 10 + tr() * 8,
      ok =
        field(z - 60, z + d + 30) &&
        !L.gates.some((g) => z > g.z - 90 && z < g.z + 70) &&
        !L.flags.some((f) => z > f.z - 30 && z < f.z + (tall ? 200 : 90)) &&
        !L.secrets.some((q) => Math.abs(q.z - z) < 70 || (z > q.to - 40 && z < q.to + 120)) &&
        /* (none where a boss attacks part-way through) */
        !(L.mid && z + d > L.mid.z - 250 && z < L.mid.end + 50) &&
        !(L.sea && z + d > L.sea.z0 - 60) &&
        !(L.train && z + d > L.train.z - 250 && z < L.train.open);
    if (!ok) {
      z += 20;
      continue;
    }
    const hw = tall ? 8 + tr() * 4 : 10 + tr() * 6,
      x = (tr() - 0.5) * 4,
      h = tall ? 20 + tr() * 8 : 6 + tr() * 3,
      /* (very tough, so climbing over is the better answer: bringing one down takes sustained heavy fire) */
      /* (a low one is an enemy gun post: a couple of seconds' fire, or climb it) */
      max = tall ? 60 + n * 6 : Math.round(12 + n * 1.5),
      t: Tower = { tw: 1, z, d, x, hw, h, tall, max, hp: max, hit: 0, seed: Math.floor(tr() * 1e6) };
    L.towers.push(t);
    if (tall) {
      talls++;
      lastTall = z;
    }
    /* nothing waits inside it, and a tall one gets a clear run-up so you can shoot it */
    L.waves = L.waves.filter((w) => w.type === 'pu' || w.type === 'eel' || w.z < z - (tall ? 70 : 10) || w.z > z + d + 8);
    L.deco = L.deco.filter((q) => q.z < z - 4 || q.z > z + d + 4 || Math.abs(q.x - x) > hw + 5);
    z += d + (80 + tr() * 70) * gap;
  }
}

/** dart ship squads: single file, a line abreast, a V, or a diamond, wider and bigger in later sectors.
    Each ship keeps its place in the squad while the whole squad closes in on the middle of the track. */
export function squad(r: () => number, n: number): Pick<Wave, 'offs' | 'dz' | 'to'> {
  const forms = ['file', 'line'].concat(n > 2 ? ['vee', 'vee'] : [], n > 3 ? ['diamond'] : []),
    form = forms[Math.floor(r() * forms.length)],
    cx = (r() - 0.5) * 8,
    cy = (r() - 0.5) * 4,
    at: [number, number, number][] = [];
  if (form === 'file') {
    /* the original attack: one after another down the middle */
    const c = 4 + Math.floor(r() * 3);
    for (let i = 0; i < c; i++) at.push([0, 0, i * 7]);
  } else if (form === 'line') {
    /* abreast, all arriving at once: dodge to the end of the line or shoot a gap */
    const c = 4 + Math.min(2, Math.floor(n / 3)),
      gap = 2.6;
    for (let i = 0; i < c; i++) at.push([(i - (c - 1) / 2) * gap, 0, 0]);
  } else if (form === 'vee') {
    /* a leader with wingmen stepped back on both sides */
    const wings = 2 + (n > 5 ? 1 : 0);
    at.push([0, 0, 0]);
    for (let i = 1; i <= wings; i++) at.push([-i * 2.2, i * 0.7, i * 3.5], [i * 2.2, i * 0.7, i * 3.5]);
  } else {
    /* four points and a ship in the middle, the centre one a beat behind */
    at.push([0, 2, 0], [-2.6, 0, 2.5], [2.6, 0, 2.5], [0, -2, 5], [0, 0, 7]);
  }
  return {
    offs: at.map(([x, y]): V2 => [cx + x * 1.6, cy + y * 1.6]),
    to: at.map(([x, y]): V2 => [x, y]),
    dz: at.map((a) => a[2]),
  };
}
