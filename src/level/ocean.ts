/* The ocean: the Leviathan's sector runs out over open sea for its second half. First an enemy fleet with floating fortresses among it (the
   sector's big battle), then under a great bridge that crosses overhead, and on to the Leviathan. Its landscape is the lagoon's ('lake'), so
   everything that keeps to water keeps to it too; L.sea says where the open sea begins. Also the boats out on ordinary lagoons. */
import { BORDER } from '../game/bossShape';
import type { BoatKind } from '../render/boats';
import type { Level, V2, Wave } from '../types';
import { rng } from './rng';

export const isOcean = (n: number) => BORDER[(n - 1) % BORDER.length] === 'leviathan';
/** how many seconds the fleet's battle lasts */
export const FLEET = 42;
export const atSea = (L: Level, z: number) => !!L.sea && z >= L.sea.z0;
/** how high the great bridge's roadway is over your rail */
export const SPAN_Y = 24;

/** the fleet, its fortresses, the bridge and the ships going about their business. Clears the battle's stretch of everything else but power-ups */
export function placeFleet(L: Level, seed: number, n: number, v: number) {
  const s = L.sea,
    b = L.fleet;
  if (!s || !b) return;
  const r = rng(seed + n * 7919 + 3131),
    sd = r() < 0.5 ? -1 : 1,
    at = (t: number) => Math.round(b.z + v * t),
    add = (t: number, type: Wave['type'], offs: V2[]) => L.waves.push({ z: at(t), type, offs });
  L.waves = L.waves.filter((w) => w.type === 'pu' || w.z < b.z - 60 || w.z > b.end);
  L.towers = L.towers.filter((t) => t.z + t.d < s.z0 - 40);
  L.deco = L.deco.filter((d) => !d.rock || d.z < s.z0);
  add(1, 'wavebike', [[-10, 0], [10, 8], [-17, 20], [17, 28]]);
  add(6, 'gunboat', [[sd * 13, 0], [-sd * 15, 18]]);
  s.forts.push({ z: at(13), x: sd * 35 });
  add(10, 'wavebike', [[-sd * 8, 0], [-sd * 15, 9]]);
  add(17, 'hydrofoil', [[-sd * 11, 0], [sd * 12, 16]]);
  add(20, 'sub', [[sd * 22, 0]]);
  add(25, 'gunboat', [[sd * 12, 0]]);
  s.forts.push({ z: at(28), x: -sd * 35 });
  add(30, 'skimmer', [[sd * 16, 0]]);
  add(33, 'corvette', [[sd * 26, 0]]);
  add(35, 'wavebike', [[sd * 7, 0], [-sd * 7, 8], [sd * 15, 18]]);
  add(36, 'destroyer', [[-sd * 36, 0]]);
  /* and their air cover: fighters over the fleet, and darts skimming in between the ships */
  const darts = (t: number, offs: V2[]) => L.waves.push({ z: at(t), type: 'imp', offs, to: offs.map(([x, y]): V2 => [x * 0.4, y * 0.5]) });
  add(4, 'raider', [[-7, 5], [7, 6]]);
  darts(15, [[-9, 1], [-3, 2], [3, 2], [9, 1]]);
  add(23, 'raider', [[-9, 5], [0, 7], [9, 5]]);
  darts(31, [[-10, 3], [-5, 1], [5, 1], [10, 3]]);
  add(39, 'raider', [[-8, 6], [8, 5]]);
  L.waves.sort((p, q) => p.z - q.z);
  /* ships a long way off, all along the sea; and small craft keeping well clear of the shooting */
  const far: BoatKind[] = ['cargo', 'cruise', 'tanker', 'flattop', 'cargo', 'tanker', 'cruise'],
    small: BoatKind[] = ['speedboat', 'tug', 'racer', 'coastguard'];
  let k = Math.floor(r() * far.length);
  for (let z = s.z0 + 420, side = sd; z < L.len + 300; z += 430 + r() * 200, side = -side) s.ships.push({ k: far[k++ % far.length], z, x: side * (230 + r() * 90), dir: r() < 0.5 ? -1 : 1, far: 1 });
  for (let z = b.end + v * 5, side = -sd; z < L.len - 100; z += 260 + r() * 160, side = -side) s.ships.push({ k: small[k++ % small.length], z, x: side * (62 + r() * 40), dir: r() < 0.5 ? -1 : 1 });
}

/** a speedboat or an offshore racer out on some of the lagoons, and from sector 4 an enemy hovercraft on one of them */
export function placeLagoonBoats(L: Level, seed: number, n: number, v: number) {
  const r = rng(seed + n * 7919 + 3232);
  let foe = n >= 4 && !L.sea;
  L.boats = [];
  L.zones.forEach((q, i) => {
    const end = Math.min(L.len - 200, L.zones[i + 1]?.z0 ?? Infinity);
    if (q.b !== 'lake' || q.z0 < 0 || atSea(L, q.z0) || end - q.z0 < v * 4) return;
    if (r() < 0.6) L.boats!.push({ k: r() < 0.5 ? 'speedboat' : 'racer', z: q.z0 + (end - q.z0) * (0.45 + r() * 0.25), x: (r() < 0.5 ? -1 : 1) * (31 + r() * 9), dir: -1, lim: [q.z0 + 25, end - 25] });
    const z = Math.round(q.z0 + 30);
    if (foe && end - z > v * 6 && z > v * 12 && !L.gates.some((g) => g.z > z - 30 && g.z < z + 300) && !(L.mid && z > L.mid.z - 200 && z < L.mid.open) && !L.secrets.some((c) => z > c.to - 20 && z < c.to + 170) && !(L.reward && z > L.reward.z - 40 && z < L.reward.end + 20) && !(L.test && z > L.test.z - 40 && z < L.test.end + 40)) {
      foe = false;
      L.waves.push({ z, type: 'hovercraft', offs: [[(r() < 0.5 ? -1 : 1) * 11, 0]] });
    }
  });
  L.waves.sort((p, q) => p.z - q.z);
}
