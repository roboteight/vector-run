/* The last two sectors, laid out by hand rather than from the seed: up out of the atmosphere to Nightfall, and then into the Ark Citadel,
   through its bow, down its docking bays, its reactor coils and its engine works to the reactor, and out again. (The seed still settles where
   each group of enemies is, so no two flights are quite alike.) */
import { BORDER } from '../game/bossShape';
import type { Biome, EnemyType, Level, V2, Wave } from '../types';
import { makeGate } from './gate';
import { rng } from './rng';
import { spdOf } from './rules';
import { SP } from '../config';
import { G } from '../state';
import { LC } from './track';

const kindOf = (n: number) => BORDER[(n - 1) % BORDER.length];
export const isOrbit = (n: number) => kindOf(n) === 'nightfall';
export const isArkIn = (n: number) => kindOf(n) === 'matriarch';
/** you're in that sector itself, not on the run over the mothership that leads to it */
export const inArkSector = () => isArkIn(G.sector) && !G.L.pas;

/** seconds in each part, at the sector's own speed */
const ORBIT_T = 92,
  /** the Ark: out to its doors, its trench, then its insides */
  DOORS = 9,
  TRENCH = 540;
/** where the Ark Citadel's doors are, and where its trench ends and the bays begin */
export const doorsAt = (n: number) => Math.round(DOORS * spdOf(n));
export const bayAt = (n: number) => doorsAt(n) + TRENCH;
/** you go in at a dash: this much faster than usual through its doors and down its trench, easing off as the bays open up */
export const DASH = 1.7;

export function orbital(L: Level, seed: number, n: number): Level {
  const v = spdOf(n),
    r = rng(seed + n * 7919 + 4242),
    ark = isArkIn(n),
    D = doorsAt(n),
    B = bayAt(n),
    /* (the Ark's insides, in seconds from the end of the trench) */
    parts: [number, Biome][] = [[0, 'bay'], [17, 'tube'], [31, 'coil'], [47, 'works'], [65, 'tube'], [77, 'bay']],
    len = ark ? Math.round(B + v * 86) : Math.round(v * ORBIT_T);
  Object.assign(L, {
    len,
    zones: ark
      ? [
          { z0: -60, b: 'space' as Biome },
          ...parts.map(([t, b]) => ({ z0: Math.round(B + v * t), b })),
          /* (and the way out) */
          { z0: Math.round(len + v * 7), b: 'works' as Biome },
          { z0: Math.round(len + v * 18), b: 'coil' as Biome },
          { z0: Math.round(len + v * 26), b: 'bay' as Biome },
          { z0: Math.round(len + v * 34), b: 'space' as Biome },
        ]
      : [{ z0: -60, b: 'field' as Biome }, { z0: Math.round(v * 5), b: 'space' as Biome }],
    forks: [], flags: [], gates: [], towers: [], secrets: [], carriers: [], drops: [], allies: [], pylons: [], deco: [], hops: [], slides: [], waves: [],
    city: null, train: undefined, convoy: undefined, crash: undefined, mid: undefined, sea: undefined, fleet: undefined, chase: undefined, extras: [], test: undefined, reward: undefined,
    /* (no airliners up here) */
    air: 9,
    sky: undefined,
    str: ark ? { z0: D - 60, z1: B + 40 } : undefined,
  });
  const zt = (t: number) => Math.round(B + v * t);
  if (ark) {
    for (const t of [23, 71]) L.forks.push({ zc: Math.round(zt(t) / SP) * SP, v: r() < 0.5 ? 1 : 0, s: null, rich: r() < 0.5 ? -1 : 1, warned: 0 });
    L.gates = [zt(19.5), zt(67.5)].map((z) => makeGate(z, 'tube', n));
  }
  /* (no carrier, so no dogfight, in either: Chris, 2026-12-28.) Care packages instead: these are the hardest stretches in the game */
  L.drops = (ark ? [zt(4), zt(34), zt(78)] : [v * 12, v * 32, v * 54, v * 78]).map(Math.round);
  L.allies = [Math.round(v * (ark ? 2 : 66))];
  /* what comes at you: one group after another, about every three seconds, and a breather with a power-up in it now and then */
  const OUT: EnemyType[] = ['imp', 'wisp', 'raider', 'grub', 'kami', 'imp', 'wisp', 'orb'],
    IN: EnemyType[] = ['raider', 'imp', 'orb', 'grub', 'wisp', 'imp', 'grub', 'dragon'],
    clear = (z: number) => !L.gates.some((g) => z > g.z - 45 && z < g.z + 22) && !L.forks.some((f) => z > f.zc - 25 && z < f.zc + LC + 22),
    row = (m: number, gap: number, y = 0): V2[] => Array.from({ length: m }, (_, i): V2 => [(i - (m - 1) / 2) * gap + (r() - 0.5) * 2, y + (i % 2) * 2.4 - 1.2]);
  const W: Wave[] = L.waves;
  let on = 0;
  for (let z = v * (ark ? 5 : 6.5), i = Math.floor(r() * 3), k = 0; z < len - v * 3.5; z += v * (2.9 + r() * 0.8), k++) {
    /* (a forcefield or a split in the way: they wait just beyond it) */
    while (!clear(z)) z += 6;
    const out = L.zones.filter((q) => q.z0 <= z).pop()!.b === 'space' && !(ark && z > D - 60),
      list = out ? OUT : IN,
      /* (fighters come at you through the wide parts, but not down a narrow shaft) */
      t0 = list[i++ % list.length],
      type = t0 === 'raider' && L.zones.some((q, j) => q.b === 'tube' && z > q.z0 - v * 5 && z < (L.zones[j + 1]?.z0 ?? len) + v) ? 'orb' : t0;
    if (k % 5 === 4) {
      W.push({ z, type: 'pu', kind: (['shield', 'swarm', 'spread', 'laser', 'rapid', 'seek', 'nova'] as const)[Math.floor(k / 5) % 7], offs: [[(r() - 0.5) * 8, (r() - 0.5) * 4]] });
      z += v * 0.6;
    }
    /* (its crew: the hive's own, on the decks of its bays and engine works, and hanging in its shafts. From Chris) */
    const b = L.zones.filter((q) => q.z0 <= z).pop()!.b,
      room = (L.zones.find((q) => q.z0 > z)?.z0 ?? len) - z,
      crew: EnemyType[] | null = !ark || out ? null : b === 'bay' ? ['stalker', 'brood', 'spitter'] : b === 'works' ? ['crestguard', 'stalker', 'brood', 'spitter'] : b === 'tube' ? ['creeper'] : null;
    if (crew && room > v * 1.6 && (b !== 'tube' || k % 2)) {
      const c = crew[on++ % crew.length],
        s = r() < 0.5 ? -1 : 1,
        x = b === 'tube' ? 4 : b === 'bay' ? (c === 'brood' ? 17 : 11) : 8;
      W.push({ z, type: c, offs: c === 'stalker' && b === 'bay' ? [[s * x, 0], [-s * x, 14]] : [[s * x, 0]] });
      /* (something overhead with it as well, but only where there's the height) */
      if (b !== 'bay') continue;
    }
    W.push(
      type === 'raider'
        ? { z, type, offs: row(2, 8, 2), hd: true }
        : type === 'orb'
          ? { z, type, offs: row(3, 6), mini: 1 }
          : type === 'dragon' || type === 'kami'
            ? { z, type, offs: [[(r() - 0.5) * 6, 1]] }
            : { z, type, offs: row(type === 'drone' ? 1 : out && type === 'imp' ? 4 : 3, 4.6) },
    );
  }
  W.sort((a, b) => a.z - b.z);
  /* (inside the Ark they've been waiting for you: they come in with their guns up, or with a Mk III you'd clear them before a shot was fired) */
  if (ark) for (const w of W) if (['orb', 'wisp'].includes(w.type)) w.fierce = 1;
  /* rocks adrift, thick on the way up; and torn pieces of the Ark coming down all round you on the way out */
  const rock = (z: number, x: number, y: number, rr: number) => L.deco.push({ z, x, y, r: rr, rock: 1, rk: 1, a: r() * 6, sp: 0.4 + r(), hp: Math.max(1, Math.round(rr * 1.2)), hit: 0 });
  if (!ark) for (let z = v * 9; z < len - v * 4; z += v * (0.5 + r() * 0.6)) rock(z, (r() < 0.5 ? -1 : 1) * (9 + r() * 34), (r() - 0.4) * 34, 1.4 + r() * 3.4);
  if (!ark) for (let z = v * 14; z < len - v * 8; z += v * (4.5 + r() * 3)) rock(z, (r() - 0.5) * 9, (r() - 0.5) * 6, 1.6 + r());
  if (ark) for (let z = len + v * 2.5; z < len + v * 33; z += v * (0.7 + r() * 0.5)) {
    rock(z, (r() - 0.5) * 15, (r() - 0.5) * 10, 1.1 + r() * 1.3);
    L.deco[L.deco.length - 1].hull = 1;
  }
  /* her nest: the floor behind where she sits is thick with eggs, in clusters down both sides, thinning out as you go (from Chris) */
  if (ark) for (let z = len + v * 7.4, i = 0; z < len + v * 17.4; z += 15 + i * 0.5, i++) for (const s of [-1, 1]) {
    const c = 0.52 + r() * 0.22;
    for (let k = 0, m = 4 + Math.floor(r() * 3); k < m; k++) {
      const a = (k / m) * 6.283 + r() * 0.6,
        w = k ? 1 : 0;
      L.deco.push({ z: z + Math.sin(a) * 3.6 * w + r(), x: s, y: 0, r: 1.25 + r() * 0.75, a, sp: r(), egg: Math.min(0.92, c + Math.cos(a) * 0.17 * w), hp: 1, hit: 0 });
    }
  }
  /* (nothing drifts about inside the Ark, or at its door: from Chris) */
  if (!ark) for (let z = v * 11; z < len - v * 6; z += v * (5 + r() * 4)) for (let i = 0; i < 4; i++) L.deco.push({ z: z + i * 7, x: Math.sin(z + i * 0.6) * 5, y: Math.cos(z * 1.3 + i * 0.5) * 2.6, r: 0.75, a: i, sp: 1.4, cr: 1, hp: 1, hit: 0 });
  L.deco.sort((a, b) => a.z - b.z);
  /* checkpoints: three on the way, and one just short of the boss */
  const at = ark ? [D - v * 1.5, zt(15.5), zt(33), zt(49), zt(66)] : [v * 20, v * 44, v * 66];
  at.push(len - 40);
  L.flags = at.map((z, i) => ({ z: Math.round(z), boss: i === at.length - 1, hit: 0, n: i + 1 }));
  L.nflags = at.length;
  return L;
}
