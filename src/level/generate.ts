/* Procedural sectors: zones of landscape, tunnel forks, enemy waves, scenery and checkpoint flags. */
import { BLW, KINDS, pickSpecial, SP } from '../config';
import type { Biome, Deco, EnemyType, Level, Pylon, V2, Wave } from '../types';
import { rng } from './rng';
import { FL, LC, zoneAt } from './track';

export function level(seed: number, n: number): Level {
  const r = rng(seed + n * 7919);
  const wav = (k: number) =>
    Array.from({ length: 3 }, () => {
      const f = 0.004 + r() * 0.014;
      return { a: ((0.03 + r() * 0.08) * k) / f, f, p: r() * 6.283 };
    });
  const L: Level = {
    px: wav(1),
    py: wav(0.3),
    len: 900 + n * 160,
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
  };
  L.cw = r() * 6;

  /* landscape zones of 300–550 units, never the same type twice in a row; sector 1 opens in a tunnel */
  for (let z = -60, prev: Biome | null = null; z < L.len + 4000;) {
    let b: Biome;
    if (n === 1 && z < 0) b = 'tube';
    else
      do b = BLW[Math.floor(r() * BLW.length)];
      while (b === prev);
    L.zones.push({ z0: z, b });
    prev = b;
    z += 300 + r() * 250;
  }
  if (n === 2) L.zones[0].b = 'canyon';

  /* two forks in a row per tunnel stretch: the zone is lengthened to fit them */
  for (let i = 0; i < L.zones.length; i++) {
    const q = L.zones[i];
    if (q.b !== 'tube') continue;
    let zc = Math.max(110, Math.ceil((q.z0 + 70) / SP) * SP);
    for (let f = 0; f < 2; f++, zc += FL + 70) {
      if (zc + FL + 60 >= L.len) break;
      const needZ = zc + FL + 30,
        nx = L.zones[i + 1];
      if (nx && nx.z0 < needZ) {
        const d = needZ - nx.z0;
        for (let j = i + 1; j < L.zones.length; j++) L.zones[j].z0 += d;
      }
      L.forks.push({ zc, v: r() < 0.5 ? 1 : 0, s: null, rich: r() < 0.5 ? -1 : 1, warned: 0 });
    }
  }
  L.biome = L.zones[0].b;

  /* dart ship formations draw from their own stream, so adding them left every other layout unchanged */
  const sq = rng(seed + n * 7919 + 101);
  /* enemy waves get denser and nastier each sector */
  const pool: EnemyType[] = ['grub', 'grub', 'wisp'].concat(
    n > 1 ? ['imp', 'wisp'] : [],
    n > 2 ? ['orb', 'imp'] : [],
  ) as EnemyType[];
  for (let z = 120; z < L.len - 80; z += Math.max(26, 62 - n * 5) + r() * 28) {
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
    L.waves.push({ z, type: 'pu', kind: pickSpecial(r()), offs: [[(r() - 0.5) * 8, (r() - 0.5) * 4]] });
  /* a neon worm every few hundred units */
  for (let z = 180 + r() * 60; z < L.len - 120; z += 300 + r() * 140)
    L.waves.push({ z, type: 'worm', offs: [[(r() - 0.5) * 6, (r() - 0.5) * 3]] });
  /* power-ups come closer together each sector */
  for (let z = 190 + r() * 60; z < L.len - 60; z += Math.max(100, 190 - n * 12) + r() * 100)
    L.waves.push({
      z,
      type: 'pu',
      kind: KINDS[Math.floor(r() * KINDS.length)],
      offs: [[(r() - 0.5) * 10, (r() - 0.5) * 4]],
    });
  L.waves.sort((a, b) => a.z - b.z);

  /* scenery: wall rocks, and red crystals you can shoot for cannon charge */
  for (let z = 30; z < L.len + 3000; z += 14 + r() * 30) {
    if (r() < 0.45) {
      let x: number, y: number;
      const zb = zoneAt(L, z);
      if (zb === 'tube') {
        const t = r() * 6.283;
        x = Math.cos(t) * 8.6;
        y = Math.sin(t) * 8.6;
      } else if (zb === 'canyon') {
        x = 0;
        y = -40;
      } else if (zb === 'hall') {
        x = (r() < 0.5 ? -1 : 1) * 11;
        y = -6 + r() * 12;
      } else {
        x = (r() < 0.5 ? -1 : 1) * (12 + r() * 30);
        y = -5;
      }
      L.deco.push({ z, x, y, r: 1.8 + r() * 1.6, rock: 1, a: r() * 6, sp: 0, hp: 0, hit: 0 });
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

  /* flags at about a third and two thirds, kept out of forks and at least 160 apart; the last sits just before the boss */
  {
    const free = (z: number) => {
      for (const f of L.forks) if (z > f.zc - 50 && z < f.zc + FL + 20) z = f.zc + FL + 30;
      return z;
    };
    let prev = 0;
    for (const fr of [1 / 3, 2 / 3]) {
      const z = free(free(Math.max(Math.round((L.len * fr) / SP) * SP, prev + 160)));
      if (z < L.len - 200) {
        L.flags.push({ z, boss: false, hit: 0, n: 0 });
        prev = z;
      }
    }
    L.flags.push({ z: L.len - 40, boss: true, hit: 0, n: 0 });
    L.flags.forEach((f, i) => (f.n = i + 1));
    L.nflags = L.flags.length;
  }
  return L;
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
