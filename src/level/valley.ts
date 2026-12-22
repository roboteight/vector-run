/* What a crevasse has going on.
   Crossings: where one runs on for long enough, the walls drop to a low ridge either side for a stretch, and you can
   cross into the valley next door, left or right, or stay in yours. They work as the crossings between a city's streets
   do (hops in track.ts, game/city.ts); the walls are drawn by render/world.ts. Their places are picked before anything
   else is laid out (reserve), so the rest keeps clear of them.
   Rockslides: boulders come down one wall and block that side of the way (game/slide.ts). */
import type { Hop, Level } from '../types';
import { rng } from './rng';
import { battles, broken, spdOf } from './rules';
import { FL, zoneAt } from './track';

/** how far either side of a crossing the valleys next door are laid out */
const RUN = 60;
/** how long one is, and the least rock it needs with the neighbours either end */
const valleyLen = (v: number) => Math.round(Math.max(170, v * 3.6));
export const valleyRoom = (v: number) => valleyLen(v) + 2 * RUN + 70;

/** whether p to q touches a crossing between valleys, or the stretch before it where you're asked */
export const inValley = (L: Level, p: number, q: number, v: number) => !!L.hops?.some((h) => h.valley && q > h.z - v * 3 && p < h.z + h.len + 30);
/** rock all the way from a to b, clear of where one landscape blends into the next */
const rock = (L: Level, a: number, b: number) => {
  for (let q = a - 30; q <= b + 30; q += 5) if (zoneAt(L, q) !== 'canyon') return false;
  return true;
};
const fights = (L: Level, a: number, b: number) => battles(L).some((q) => b > q.z - 170 && a < q.open) || (!!L.train && b > L.train.z - 170 && a < L.train.open);

/** pick where the crossings go: called once the landscapes, battles and forks are settled */
export function reserveValleys(L: Level, seed: number, n: number): Hop[] {
  const r = rng(seed + n * 7919 + 2323),
    v = spdOf(n),
    len = valleyLen(v),
    out: Hop[] = [];
  for (let from = Math.round(v * 5); out.length < 2; ) {
    const ok: number[] = [];
    for (let z = from; z < L.len - 200 - len - RUN; z += 5)
      if (rock(L, z - RUN, z + len + RUN) && !fights(L, z - RUN, z + len + RUN) && !L.forks.some((f) => f.zc + FL + 20 > z - v * 3 && f.zc - 30 < z + len + 30)) ok.push(z);
    if (!ok.length) break;
    /* (somewhere in the first stretch with room) */
    const run = ok.filter((z) => z < ok[0] + 260),
      z = run[Math.floor(r() * run.length)];
    out.push({ z, len, s: 0, on: 0, valley: 1, run: RUN });
    from = z + len + 2 * RUN + Math.round(v * 5);
  }
  return out;
}

/** everything else is in place: drop any crossing something got in the way of after all, clear the rail's line through
    the rest, and add the rockslides */
export function settleValleys(L: Level, seed: number, n: number) {
  const v = spdOf(n),
    over = (h: Hop, p: number, q: number) => q > h.z - v * 3 && p < h.z + h.len + 30;
  L.hops = L.hops?.filter(
    (h) =>
      !(L.reward && over(h, L.reward.z, L.reward.end)) &&
      !L.gates.some((g) => over(h, g.z - 60, g.z + 20)) &&
      !L.towers.some((t) => over(h, t.z - 40, t.z + t.d + 20)) &&
      !L.carriers.some((c) => over(h, c - 20, c + v * 4)) &&
      !L.secrets.some((q) => (q.z > h.z - RUN - 25 && q.z < h.z + h.len + RUN + 10) || (q.to > h.z - v * 3.5 && q.to < h.z + h.len + 20)),
  );
  for (const h of L.hops ?? []) L.deco = L.deco.filter((d) => d.z < h.z || d.z > h.z + h.len);
  /* rockslides, from sector 2: one, then up to three, well apart */
  L.slides = [];
  if (n < 2) return;
  const r = rng(seed + n * 7919 + 2525),
    want = n < 5 ? 1 : n < 12 ? 2 : 3,
    spots: number[] = [];
  for (let z = Math.round(v * 7); z < L.len - 220; z += 10)
    if (
      rock(L, z - 40, z + 40) &&
      !fights(L, z - 40, z + 40) &&
      !L.hops?.some((h) => z > h.z - v * 4 - 40 && z < h.z + h.len + RUN + 60) &&
      !L.gates.some((g) => Math.abs(g.z - z) < 170) &&
      !L.towers.some((t) => z > t.z - 90 && z < t.z + t.d + 60) &&
      !L.flags.some((f) => Math.abs(f.z - z) < 25) &&
      !L.forks.some((f) => z > f.zc - 80 && z < f.zc + FL + 60) &&
      !L.secrets.some((q) => (z > q.z - 60 && z < q.z + 90) || (z > q.to - 20 && z < q.to + v * 4)) &&
      !L.carriers.some((c) => z > c - 40 && z < c + v * 5) &&
      !(L.reward && z > L.reward.z - 20 && z < L.reward.end + 20)
    )
      spots.push(z);
  while (L.slides.length < want) {
    const ok = spots.filter((z) => L.slides!.every((s) => Math.abs(s.z - z) > v * 6));
    if (!ok.length) break;
    const z = ok[Math.floor(r() * ok.length)],
      waves = L.waves;
    /* (nothing drives into one, if the sector can spare it) */
    L.waves = waves.filter((w) => !(['jeep', 'apc', 'tank', 'heavy'].includes(w.type) && Math.abs(w.z - z) < v * 2.5));
    if (L.waves.length < waves.length && broken(L, n).length) L.waves = waves;
    L.slides.push({ z, s: r() < 0.5 ? -1 : 1, seed: Math.floor(r() * 1e6) });
  }
  L.slides.sort((a, b) => a.z - b.z);
}
