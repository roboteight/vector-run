/* Procedural sectors: zones of landscape, tunnel forks, enemy waves, scenery and checkpoint flags. */
import { BLW, KINDS, pickSpecial, SP } from '../config';
import type { Biome, Deco, EnemyType, Level, Pylon, Tower, V2, Wave } from '../types';
import { rng } from './rng';
import { FL, LC, SECRET_LOBBY, SECRET_RAMP, zoneAt } from './track';
import { makeGate } from './gate';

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
    secrets: [],
    allies: [],
    gates: [],
    towers: [],
    drops: [],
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
     landscape is open ground, field, canyon or lagoon, never a tunnel or a hall, all through the boss fight */
  {
    const OPEN: Biome[] = ['field', 'canyon', 'lake'],
      shut = (b: Biome) => !OPEN.includes(b),
      or = rng(seed + n * 7919 + 808),
      start = L.len - 200;
    let at = L.zones.findIndex((q) => q.z0 >= start);
    if (at < 0) at = L.zones.length;
    if (shut(L.zones[at - 1].b) && L.zones[at]?.z0 !== start) L.zones.splice(at, 0, { z0: start, b: L.zones[at - 1].b });
    for (let j = at; j < L.zones.length; j++) {
      const q = L.zones[j];
      if (!shut(q.b)) continue;
      const ok = OPEN.filter((b) => b !== L.zones[j - 1].b && b !== L.zones[j + 1]?.b);
      q.b = ok[Math.floor(or() * ok.length)];
    }
  }
  /* every sector has at least one lagoon for its giant eel: if none came up, an open stretch floods. This runs
     after the forks, which lengthen their tunnels and push later stretches along, and never touches a tunnel.
     Next to another lagoon it simply makes one long lagoon */
  {
    const inSector = (i: number) => L.zones[i].z0 < L.len - 200;
    if (!L.zones.some((q, i) => q.b === 'lake' && inSector(i))) {
      const lr = rng(seed + n * 7919 + 303),
        ok = L.zones.map((_, i) => i).filter((i) => i > 0 && inSector(i) && L.zones[i].b !== 'tube');
      if (ok.length) L.zones[ok[Math.floor(lr() * ok.length)]].b = 'lake';
    }
  }
  L.biome = L.zones[0].b;
  const hard: { z: number; end: number; skip: 'warden' | 'ambush' }[] = [];
  /* hidden paths: cracked panels in a wall you can smash through. Each one is a stretch of track of its own,
     laid out past the end of the level where nothing else is, with its own enemies and a wealth of red crystals,
     and it comes out on the main track just past a hard part (a Warden or an ambush) that it lets you skip */
  {
    const sr = rng(seed + n * 7919 + 404),
      inFork = (z: number, pad: number) => L.forks.some((fk) => z > fk.zc - pad && z < fk.zc + FL + pad),
      cands: { z: number; side: -1 | 1; surf: Biome }[] = [];
    /* any wall can hide one (rock, a tube or hall wall, or a building standing beside the open range or on a
       lagoon's shore), never in a fork, with no fork between it and the hard part it skips, and with room for
       that hard part before the boss */
    const forkIn = (z0: number, z1: number) => L.forks.some((fk) => z1 > fk.zc - 50 && z0 < fk.zc + FL + 20);
    L.zones.forEach((q, i) => {
      if (q.b === 'cave' || q.b === 'bldg') return;
      const a = Math.max(q.z0 + 50, 140),
        b = Math.min((L.zones[i + 1]?.z0 ?? L.len) - 75, L.len - 395);
      for (let t = 0; t < 6 && b > a; t++) {
        const z = Math.round((a + sr() * (b - a)) / SP) * SP;
        if (inFork(z, 70) || forkIn(z, z + 330)) continue;
        cands.push({ z, side: sr() < 0.5 ? -1 : 1, surf: q.b });
        break;
      }
    });
    /* up to two a sector, well apart, the first one round a Warden and the second round an ambush */
    const found: { z: number; side: -1 | 1; surf: Biome }[] = [];
    for (const c of cands.sort(() => sr() - 0.5))
      if (found.length < 2 && found.every((f) => Math.abs(f.z - c.z) > 460)) found.push(c);
    found.sort((u, v) => u.z - v.z);
    found.forEach((f, i) => {
      const skip = i === 0 || n === 1 ? 'warden' : 'ambush';
      /* the hard part starts a little past the wall, clear of any fork chamber */
      let hz = f.z + (skip === 'warden' ? 200 : 150);
      for (const fk of L.forks) if (hz > fk.zc - 50 && hz < fk.zc + LC + 40) hz = fk.zc + FL + 40;
      const hEnd = hz + (skip === 'warden' ? 60 : 150);
      if (hEnd > L.len - 130) return;
      hard.push({ z: hz, end: hEnd, skip });
      const c0 = L.len + 60000 + i * 3000,
        len = 650 + n * 30,
        rock = f.surf === 'canyon',
        pool: EnemyType[] = ['grub', 'grub', 'wisp', 'jelly', 'imp', ...(n > 2 ? (['orb'] as EnemyType[]) : [])],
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
        const c = type === 'orb' ? 1 : type === 'wisp' || type === 'jelly' ? 2 + Math.floor(sr() * 2) : 3 + Math.floor(sr() * 3),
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
      L.secrets.push({ ...f, skip, c0, len, waves, to: Math.min(to, L.len - 60) });
    });
  }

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
  /* a neon worm every few hundred units; the newer creatures draw from their own stream (nw), so adding them
     left every older layout unchanged. From sector 2 about half the worms are dragons instead. */
  const nw = rng(seed + n * 7919 + 202);
  for (let z = 180 + r() * 60; z < L.len - 120; z += 300 + r() * 140)
    L.waves.push({ z, type: n > 1 && nw() < 0.5 ? 'dragon' : 'worm', offs: [[(r() - 0.5) * 6, (r() - 0.5) * 3]] });
  /* every lagoon has a giant eel that leaps across the track, and a second one if the lagoon is long */
  L.zones.forEach((q, i) => {
    if (q.b !== 'lake') return;
    const end = Math.min(L.len - 120, L.zones[i + 1]?.z0 ?? L.len);
    if (q.z0 > end - 30) return;
    /* the first one always fits, even in a short lagoon; more if it is long */
    for (let z = Math.min(q.z0 + 20 + nw() * 30, end - 30); z < end - 20; z += 230 + nw() * 60)
      L.waves.push({ z, type: 'eel', offs: [[nw() < 0.5 ? -1 : 1, 0]] });
  });
  /* lantern jellies drift up in lagoons and tunnels; glider rays sweep across the open range in pairs (sector 2 on) */
  for (let z = 150 + nw() * 80; z < L.len - 80; z += 150 + nw() * 120) {
    const zb = zoneAt(L, z);
    if (zb === 'lake' || zb === 'tube') {
      const c = 2 + Math.floor(nw() * 2),
        cx = (nw() - 0.5) * 6;
      L.waves.push({
        z,
        type: 'jelly',
        offs: Array.from({ length: c }, (_, i): V2 => [cx + (i - (c - 1) / 2) * 6, -2 + (nw() - 0.5) * 3]),
      });
    } else if (n > 1 && zb === 'field') {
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
        for (let d = -200; d <= 60; d += 10) if (!['field', 'lake', 'canyon'].includes(zoneAt(L, z + d))) return false;
        return true;
      };
    for (let z = 330 + rr() * 120; z < L.len - 140; z += 330 + rr() * 140) {
      const c = n > 3 ? 3 : 2,
        y = 0.5 + rr() * 2;
      let at = z;
      while (at < Math.min(z + 300, L.len - 140) && !sky(at)) at += 10;
      if (!sky(at) || at >= L.len - 140) continue;
      L.waves.push({ z: at, type: 'raider', offs: Array.from({ length: c }, (_, i): V2 => [(i - (c - 1) / 2) * 7, y + (i % 2) * 1.2]) });
      z = at;
    }
  }
  /* power-ups come closer together each sector */
  for (let z = 190 + r() * 60; z < L.len - 60; z += Math.max(100, 190 - n * 12) + r() * 100)
    L.waves.push({
      z,
      type: 'pu',
      kind: KINDS[Math.floor(r() * KINDS.length)],
      offs: [[(r() - 0.5) * 10, (r() - 0.5) * 4]],
    });
  /* the hard parts the hidden paths go round. A Warden: a giant violet hulk that holds the track with wide
     spreads of plasma until it's shot down, with mines either side of it. An ambush: a solid stretch of dart
     squads and hulks (crystals and mines in sector 1). Whatever was there before is cleared out first. */
  {
    const hr = rng(seed + n * 7919 + 606);
    for (const h of hard) {
      /* (power-ups and the lagoon's giant eel stay) */
      L.waves = L.waves.filter((w) => w.type === 'pu' || w.type === 'eel' || w.z < h.z - 40 || w.z > h.end + 10);
      if (h.skip === 'warden') {
        L.waves.push({ z: h.z, type: 'orb', mini: 1, offs: [[0, 1.5]] });
        L.waves.push({ z: h.z - 12, type: 'wisp', offs: [[-7, 2], [7, 2]] });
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
      const rr = 1.8 + r() * 1.6;
      /* (bigger rocks take more shots to break) */
      L.deco.push({ z, x, y, r: rr, rock: 1, rk: 1, a: r() * 6, sp: 0, hp: Math.round(rr * 1.5), hit: 0 });
      if (lr() < 0.25) L.deco[L.deco.length - 1].loot = lr() < 0.3 ? pickSpecial(lr()) : KINDS[Math.floor(lr() * 4)];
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
  /* forcefield gates: one a sector from sector 2 (the first is all learning the basics), two from sector 4, on a steady stretch of tunnel, hall or open ground (never
     a crevasse, whose walls wander), clear of forks, hidden paths and the boss (squadrons keep clear of them, below). No enemies come at you
     in the last stretch before one, so it has your full attention */
  {
    const gr = rng(seed + n * 7919 + 909),
      want = n >= 4 ? 2 : n >= 2 ? 1 : 0,
      steady = (z: number) => {
        const b = zoneAt(L, z);
        if (b === 'canyon') return false;
        for (let d = -40; d <= 20; d += 10) if (zoneAt(L, z + d) !== b) return false;
        return true;
      },
      spots: number[] = [];
    for (let z = 220; z <= L.len - 320; z += 10)
      if (
        steady(z) &&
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
  /* never a checkpoint just before a gate: someone starting again there would meet the wall before they could
     shoot crystals for ammunition. A checkpoint within 8 seconds' flight (at least 300 units) of one moves to just
     past it, or, with no room there, back to that far before it */
  {
    const gap = Math.max(300, 8 * 30 * Math.min(2.2, 1 + (n - 1) * 0.1)),
      near = (z: number) => L.gates.find((g) => z > g.z - gap && z < g.z + 40),
      clearOfForks = (z: number) => !L.forks.some((f) => z > f.zc - 50 && z < f.zc + FL + 20);
    for (const f of L.flags) {
      if (f.boss) continue;
      const g = near(f.z);
      if (!g) continue;
      let past = g.z + 60;
      for (const k of L.forks) if (past > k.zc - 50 && past < k.zc + FL + 20) past = k.zc + FL + 30;
      const back = g.z - gap,
        room = (z: number) => L.flags.every((o) => o === f || o.boss || Math.abs(o.z - z) >= 160),
        okPast = past < L.len - 200 && !near(past),
        okBack = back > 150 && clearOfForks(back) && !near(back);
      /* past the gate if there's room, else before it, so two checkpoints never pile up on the same side */
      f.z = okPast && room(past) ? past : okBack && room(back) ? back : okPast ? past : okBack ? back : -1;
    }
    /* drop any that found no place, or that now crowd another, and number the rest again */
    L.flags = L.flags
      .filter((f) => f.z >= 0)
      .sort((a, b) => a.z - b.z)
      .filter((f, i, a) => f.boss || i === 0 || f.z - a[i - 1].z >= 160);
    L.flags.forEach((f, i) => (f.n = i + 1));
    L.nflags = L.flags.length;
  }
  /* a friendly squadron flies in once a sector, twice from sector 3, clear of the secret tunnels and the boss,
     and only over open ground: fighters can't fly in a tunnel or a hall, so where they come in the track stays
     open for a good while (if a tunnel follows sooner, they break off before it: see stepWing) */
  {
    const ar = rng(seed + n * 7919 + 505),
      want = n >= 3 ? 2 : 1,
      open = (z: number) => ['field', 'canyon', 'lake'].includes(zoneAt(L, z)),
      roomy = (z: number) => {
        for (let d = -30; d <= 260; d += 10) if (!open(z + d)) return false;
        return true;
      },
      spots: number[] = [];
    for (let z = 250; z <= L.len - 350; z += 10)
      if (roomy(z) && !L.secrets.some((q) => Math.abs(q.z - z) < 120) && !L.gates.some((g) => z > g.z - 300 && z < g.z + 60))
        spots.push(z);
    while (L.allies.length < want) {
      const ok = spots.filter((z) => L.allies.every((a) => Math.abs(a - z) >= 350));
      if (!ok.length) break;
      L.allies.push(ok[Math.floor(ar() * ok.length)]);
    }
    L.allies.sort((a, b) => a - b);
  }
  placeTowers(L, seed, n);
  placeDrops(L, seed, n, hard);
  return L;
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
      for (let d = 0; d <= 90; d += 10) if (!['field', 'lake', 'canyon'].includes(zoneAt(L, z + d))) return false;
      return true;
    },
    spots: { z: number; s: number }[] = [];
  for (const h of hard) spots.push({ z: h.z, s: 99 });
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
    crevasse or anywhere underground). Low ones you climb over; tall ones (more of them each sector) you shoot down.
    They keep clear of forcefields, of the stretch just past a checkpoint (a restart never puts one straight in
    front of you), of hidden paths and where they come out, and of the boss.
    From their own random stream, so everything else in a level is laid out as before */
function placeTowers(L: Level, seed: number, n: number) {
  const tr = rng(seed + n * 7919 + 1111),
    OPEN: Biome[] = ['field', 'lake'],
    field = (z0: number, z1: number) => {
      for (let z = z0; z <= z1; z += 10) if (!OPEN.includes(zoneAt(L, z))) return false;
      return OPEN.includes(zoneAt(L, z1));
    },
    tallP = Math.min(0.55, 0.25 + n * 0.05);
  for (let z = 200 + tr() * 60; z < L.len - 300; ) {
    const tall = tr() < tallP,
      d = tall ? 10 + tr() * 5 : 10 + tr() * 8,
      ok =
        field(z - 60, z + d + 30) &&
        !L.gates.some((g) => z > g.z - 90 && z < g.z + 70) &&
        !L.flags.some((f) => z > f.z - 30 && z < f.z + (tall ? 200 : 90)) &&
        !L.secrets.some((q) => Math.abs(q.z - z) < 70 || (z > q.to - 40 && z < q.to + 120));
    if (!ok) {
      z += 20;
      continue;
    }
    const hw = tall ? 8 + tr() * 4 : 10 + tr() * 6,
      x = (tr() - 0.5) * 4,
      h = tall ? 26 + tr() * 14 : 6 + tr() * 3,
      max = Math.round((tall ? 14 : 0) + (tall ? n * 4 : 0)),
      t: Tower = { tw: 1, z, d, x, hw, h, tall, max, hp: max, hit: 0, seed: Math.floor(tr() * 1e6) };
    L.towers.push(t);
    /* nothing waits inside it, and a tall one gets a clear run-up so you can shoot it */
    L.waves = L.waves.filter((w) => w.type === 'pu' || w.type === 'eel' || w.z < z - (tall ? 70 : 10) || w.z > z + d + 8);
    L.deco = L.deco.filter((q) => q.z < z - 4 || q.z > z + d + 4 || Math.abs(q.x - x) > hw + 5);
    z += d + 80 + tr() * 70;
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
