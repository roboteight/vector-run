/* The standards every sector is laid out to (agreed with Chris, 2026-12-19). generate.ts builds to these and tries
   again with a fresh layout whenever one breaks a rule; `npm run check:levels` tests them over hundreds of layouts.
   Everything is in seconds of flight at full game speed, so a sector lasts as long as intended however fast it is.

   1. Length: 110 s for sector 1 (Chris, 2026-12-30: 60 was much too short), 80 s plain, 120 s with a big battle, or in a besieged city.
      (10 s more in the Kraken's.) The boss at the end, dogfights and hidden paths come on top.
   2. One big battle a sector: the armoured train or a boss's mid-sector attack, never both, and no more than half of
      it. (A train you overtake isn't a big battle.)
   3. The same shape every time: a light warm-up, a build-up, the big battle, a breather, then the run to the boss.
   4. A checkpoint at least every 30 s, and one just before and just after a big battle (never during it).
   5. From sector 3, at least one each of: fork, forcefield, ground units, care package, enemy carrier, hidden path.
   6. At least three landscapes, and no more than half of it under a roof. (The city sectors are the exception: city
      for at least 60% of the way, one tunnel under it, and a crossing over the rooftops to another street.)
   7. Never more than 8 s without an enemy, outside a breather.
   8. Every sector has a main event: a Warden in sector 1, then the battle, the train to overtake or, in a city sector
      with neither, the carrier's dogfight. A hard stretch (an ambush or a Warden) leads into it, with a care package
      shortly before that; a run of crystals and power-ups follows it.
   9. Two extras turn up more than usual (extrasOf), never the same pair twice running.
  10. Trains stay on the ground: open range all along the railway, and no city in sight of it.
  11. The Leviathan's sector is an ocean: land for its first part, then open water all the way to the boss, with the fleet's battle on it.
  12. The Kraken is seen at least twice on its way under the lagoons of its sector, and it's fought over one. */
import { isArkIn, isOrbit } from './orbit';
import { BDEF, BORDER } from '../game/bossShape';
import type { Biome, EnemyType, Extra, Level } from '../types';
import { crashSectors } from './crash';
import { besieged, isCity, SIEGE, smallCity } from './city';
import { rng } from './rng';
import { FLEET, isOcean } from './ocean';
import { isKraken, krakGood, krakTime } from './kraks';
import { FL, OPEN_SKY, zoneAt } from './track';

export const RULES = {
  /** seconds */
  first: 110,
  plain: 80,
  big: 120,
  war: 180,
  warm: 10,
  breather: 5,
  checkpoint: 30,
  lull: 8,
  /** how long the train's battle, a train you overtake and a boss's mid-sector attack last at most */
  train: 60,
  pass: 34,
  mid: 42,
  /** shares of the sector */
  battleShare: 0.5,
  roof: 0.5,
  landscapes: 3,
  /** of a city sector that is city, at least */
  city: 0.6,
  /** how many of each from sector 3 on */
  from: 3,
  atLeast: { forks: 1, gates: 1, ground: 1, drops: 1, carriers: 1, secrets: 1 },
};

/** how many seconds of open ground lead up to the Ironclad, for its entrance */
export const IRON_VIEW = 19;
/** and of open ground at the end of the Widow's, to see it walk in over (enemies keep coming meanwhile) */
export const WIDOW_VIEW = 20;
/** your speed in sector n */
export const spdOf = (n: number) => 30 * Math.min(2.2, 1 + (n - 1) * 0.1);
/** the Gyre's sectors: it's a rolling ball, so there's never any water in them, neither lagoon nor sea */
export const isDry = (n: number) => BORDER[(n - 1) % BORDER.length] === 'gyre';
export const SKY = OPEN_SKY;
const ROOF: Biome[] = ['tube', 'hall', 'cave', 'grot', 'bldg', 'under', 'bay', 'coil', 'works'];
/** what may come at you in the warm-up and as filler: one kind at a time, nothing that holds the track */
export const LIGHT: EnemyType[] = ['grub', 'wisp', 'jelly', 'manta'];
export const GROUND_UNITS: EnemyType[] = ['jeep', 'apc', 'tank', 'heavy', 'hound'];

/** how far a railway keeps from any city, at either end */
export const CITY_OFF = 220;
export type Battle = 'fleet' | 'train' | 'mid' | 'both' | 'pass' | 'crash' | null;
/** what a sector is built round: the train in most of the first nine, a train to overtake in the third; then a boss's mid-sector attack or, about as often, the train in its place; always the train before the War Machine */
export function battleOf(seed: number, n: number): Battle {
  if (n === 1) return null;
  const k = ((n - 1) % BORDER.length) + 1,
    kind = BORDER[k - 1];
  /* (only the Storm Crow comes part-way through as well: the other real bosses' sectors have the train) */
  if (kind === 'warmachine') return 'train';
  /* (out at sea it's the enemy's fleet) */
  if (isOcean(n)) return 'fleet';
  /* (no railway through a city) */
  if (isCity(n)) return BDEF[kind].mid ? 'mid' : crashSectors(seed).includes(n) ? 'crash' : null;
  /* (the Gyre rolls through its own in place of the train) */
  if (k <= 9) return k === 3 ? 'pass' : 'train';
  if (rng(seed + n * 7919 + 1313)() < 0.45) return 'train';
  return BDEF[kind].mid ? 'mid' : 'train';
}
/** the two things a sector has more of than usual */
export function extrasOf(seed: number, n: number): Extra[] {
  const all: Extra[] = ['gates', 'ground', 'towers', 'eel', 'dragons'],
    pick = (m: number, not: string): Extra[] => {
      const r = rng(seed + m * 7919 + 1818),
        can = all.filter((e) => !((isCity(m) || isDry(m)) && e === 'eel'));
      for (;;) {
        const a = can[Math.floor(r() * can.length)],
          b = can[Math.floor(r() * can.length)],
          two = [a, b].sort();
        if (a !== b && two.join() !== not) return two;
      }
    };
  let last = '',
    out: Extra[] = [];
  for (let m = 1; m <= n; m++) last = (out = pick(m, last)).join();
  return out;
}
/** the Kraken's sector runs a little longer, with room after the train for it to come up out of the water */
const KRAKEN_ON = 10;
export const secondsOf = (n: number, b: Battle) => (isKraken(n) && b === 'train' ? KRAKEN_ON : 0) + (n === 1 ? RULES.first : b === 'both' ? RULES.war : b === 'train' || b === 'mid' || b === 'fleet' ? RULES.big : (besieged(n) ? RULES.big : RULES.plain));

/** the stretches its battles take up (the train you overtake too, for keeping other things clear) */
export const battles = (L: Level) => [L.mid, L.train, L.chase, L.crash, L.fleet].filter((b) => !!b).sort((a, b) => a!.z - b!.z) as { z: number; end: number; open: number; pass?: 1 }[];

/** how long a carrier takes from its portal opening to its offer, with a little to spare */
const CARRIER_T = 7.5;
/** could an enemy carrier come through here? Open sky all the way to where it hangs, no fork, and its offer made
    well before the next battle or the boss */
export function carrierRoom(L: Level, z: number, v: number) {
  /* (the ocean's lies on the water, between the fleet's battle and the great bridge) */
  if (L.flat) return !!L.sea && !!L.fleet && z > L.fleet.end - v && z < L.sea.br - v * 6;
  const on = Math.max(620, v * 8 + 60);
  if (z < v * RULES.warm || z > L.len - v * CARRIER_T) return false;
  if (battles(L).some((b) => z + v * CARRIER_T > b.z && z < b.end + v * RULES.breather)) return false;
  if (L.forks.some((f) => f.zc + FL > z - 20 && f.zc < z + on)) return false;
  if (L.hops?.some((h) => h.valley && z + v * 4 > h.z - v * 3 && z - 20 < h.z + h.len + 30)) return false;
  /* (nor with the great bridge in its way) */
  if (L.sea && z + on > L.sea.br - 60 && z - 40 < L.sea.br) return false;
  /* (nor across the Leviathan coming up) */
  if (L.sea && L.hush && z + v * CARRIER_T > L.len - L.hush) return false;
  if (L.convoy && z + v * 4 > L.convoy.z - 20 && z - 20 < L.convoy.end + 110) return false;
  for (let d = -20; d <= on; d += 20) if (!SKY.includes(zoneAt(L, z + d))) return false;
  return true;
}

/** every rule this layout breaks, in words (none if it's good) */
export function broken(L: Level, n: number): string[] {
  const v = spdOf(n),
    out: string[] = [],
    b = battles(L),
    big = b.filter((q) => !q.pass),
    war = !!L.mid && !!L.train && !L.train.pass,
    s = (u: number) => (u / v).toFixed(1) + ' s',
    secs = L.len / v,
    want = (n === 1 ? RULES.first : war ? RULES.war : big.length || besieged(n) ? RULES.big : RULES.plain) + (isKraken(n) && big.length ? KRAKEN_ON : 0);
  /* (orbit, the Ark Citadel and the Dune sea are laid out by hand, to a shape of their own: what they keep to is no empty stretches and checkpoints near enough) */
  const own = isOrbit(n) || isArkIn(n) || !!L.worms || !!L.moon || !!L.cav || !!L.hive;
  if (Math.abs(secs - want) > 1) out.push(`1: ${secs.toFixed(0)} s long, not ${want}`);
  if (war) out.push('2: wrong number of big battles');
  if (!war && big.some((q) => q.end - q.z > L.len * RULES.battleShare + v)) out.push('2: battle over half the sector');
  if (b.some((q) => q.open > L.len)) out.push('2: battle runs into the boss');
  if (isOcean(n) && !L.sky) {
    /* 11. the ocean: open water from its shore to the boss, the fleet's battle whole */
    if (!L.sea || !L.fleet || L.fleet.end - L.fleet.z < v * FLEET - 1) out.push('11: no ocean');
    else for (let z = L.sea.z0; z < L.len + 200; z += 20) if (zoneAt(L, z) !== 'lake') { out.push('11: land in the ocean'); break; }
  }
  if (isKraken(n) && !L.sky) {
    /* 12. the Kraken: seen at least twice on its way, and fought over water */
    if (!krakGood(L, n)) out.push('12: nowhere for the Kraken to be seen twice');
    for (let z = L.len - v * 2; z < L.len + 800; z += 40) if (zoneAt(L, z) !== 'lake') { out.push('12: no lagoon where the Kraken is fought'); break; }
  }
  const tr = L.train;
  if (tr && (!tr.cross.length || tr.cross.some((c) => c - tr.clen < tr.z || c + tr.clen > tr.end))) out.push('2: a crossing over the train falls outside its stretch');
  if (tr) {
    for (let z = tr.z - 170 - CITY_OFF + 20; z < tr.open + CITY_OFF; z += 20) if (zoneAt(L, z) === 'city') { out.push('10: a train in sight of a city'); break; }
    for (let z = tr.z - 100; z < tr.open; z += 20) if (zoneAt(L, z) !== 'field') { out.push('10: a railway off open ground'); break; }
  }
  const foes = L.waves.filter((w) => w.type !== 'pu' && w.z < L.len).sort((p, q) => p.z - q.z);
  if (foes.some((w) => w.z < v * RULES.warm && !LIGHT.includes(w.type))) out.push('3: heavy enemies in the warm-up');
  for (const q of big) if (foes.some((w) => w.z > q.end && w.z < q.end + v * RULES.breather)) out.push('3: no breather after the battle');
  const flags = [0, ...L.flags.map((f) => f.z)].sort((p, q) => p - q);
  for (let i = 1; i < flags.length; i++) {
    const over = b.find((q) => flags[i - 1] <= q.z && flags[i] >= q.end);
    if (over ? over.z - flags[i - 1] > v * 10 || flags[i] - over.end > v * 10 : flags[i] - flags[i - 1] > v * (RULES.checkpoint + 0.5))
      out.push(`4: ${s(flags[i] - flags[i - 1])} between checkpoints${over ? ' round the battle' : ''}`);
  }
  if (b.some((q) => L.flags.some((f) => f.z > q.z && f.z < q.end))) out.push('4: checkpoint in a battle');
  if (n >= RULES.from && !own) {
    const have = {
      forks: L.forks.length,
      gates: L.gates.length,
      ground: L.waves.filter((w) => GROUND_UNITS.includes(w.type)).length,
      drops: L.drops.length,
      carriers: L.carriers.length,
      secrets: L.secrets.length,
    };
    for (const k of Object.keys(have) as (keyof typeof have)[]) if (have[k] < RULES.atLeast[k] && !(L.sky && k === 'forks')) out.push(`5: no ${k}`);
    /* (each one needs its long open run ahead) */
    if (L.carriers.some((z) => !carrierRoom(L, z, v))) out.push('5: a carrier with no room for its dogfight');
  }
  /* (a layout for dogfights: never a roof, from start to finish) */
  if (L.sky) for (let z = -20; z < L.len; z += 20) if (!SKY.includes(zoneAt(L, z))) { out.push('5: a dogfight layout with a roof'); break; }
  const kinds = new Set<Biome>();
  let roof = 0,
    city = 0;
  L.zones.forEach((q, i) => {
    const a = Math.max(0, q.z0),
      e = Math.min(L.len, L.zones[i + 1]?.z0 ?? L.len);
    if (e <= a) return;
    kinds.add(q.b);
    if (ROOF.includes(q.b)) roof += e - a;
    if (q.b === 'city') city += e - a;
  });
  if (isCity(n)) {
    if (city < L.len * RULES.city) out.push(`6: only ${Math.round((100 * city) / L.len)}% city`);
  } else if (kinds.size < RULES.landscapes) out.push(`6: only ${kinds.size} landscapes`);
  if (smallCity(n) && !isCity(n) && city < v * 4) out.push('6: no small city');
  /* (checked once its streets are laid out) */
  if (isCity(n) && L.hops && !L.hops.length) out.push('6: never crosses to another street');
  /* the besieged city has its roadblocks, tunnels and hidden paths (counted once its streets are laid out) */
  if (besieged(n) && !L.sky) {
    if (L.city && L.city.roads.length < SIEGE) out.push('9: too few roadblocks');
    if (L.secrets.length < 2) out.push('9: too few hidden paths');
    if (L.zones.filter((q) => q.b === 'tube' && q.z0 < L.len).length < 2) out.push('9: too few tunnels');
  }
  if (roof > L.len * RULES.roof) out.push(`6: ${Math.round((100 * roof) / L.len)}% under a roof`);
  const t = L.test,
    main = b[0]?.z ?? L.carriers.find((z) => t && z > t.end - v) ?? null;
  if (!t) out.push('8: no hard stretch');
  else {
    const inside = foes.filter((w) => w.z >= t.z - 15 && w.z <= t.end + 35);
    if (n > 1 && (main == null || main - t.end > v * 10)) out.push('8: hard stretch far from the main event');
    if (inside.length < (n > 1 ? 4 : 1)) out.push('8: hard stretch is thin');
    if (!L.drops.some((z) => z < t.z && z > t.z - 620)) out.push('8: no care package before the hard stretch');
  }
  if (!L.reward) out.push('8: nothing after the main event');
  const worst = lulls(L, v)[0];
  /* (in the Dune sea the worm itself fills them, and on the Frozen moon the Icebreaker going by) */
  if (!L.worms && !L.moon && !L.cav && !L.hive && worst && worst.b - worst.a > v * RULES.lull) out.push(`7: ${s(worst.b - worst.a)} with no enemies`);
  return own ? out.filter((o) => /^[47]:/.test(o)) : out;
}
/** the stretches between one enemy and the next, outside battles and breathers, longest first */
export function lulls(L: Level, v: number) {
  const z = L.waves.filter((w) => w.type !== 'pu' && w.z < L.len).map((w) => w.z),
    /* (nothing comes at you while the Kraken goes by, either) */
    b: { z: number; end: number; pass?: 1 }[] = [...battles(L), ...(L.kraks ?? []).map((q) => ({ z: q.z - v * 3, end: q.z + v * krakTime(q.kind), pass: 1 as const }))].sort((p, q) => p.z - q.z),
    spans: [number, number][] = [];
  let a = 0;
  for (const q of b) {
    if (q.z > a) spans.push([a, q.z]);
    a = q.end + (q.pass ? 0 : v * RULES.breather);
  }
  spans.push([a, L.len]);
  return spans
    .flatMap(([p, q]) => {
      const at = [p, ...z.filter((k) => k > p && k < q).sort((i, j) => i - j), q];
      return at.slice(1).map((k, i) => ({ a: at[i], b: k }));
    })
    .sort((p, q) => q.b - q.a - (p.b - p.a));
}
