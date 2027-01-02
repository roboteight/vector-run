/* The rail: the track's centre line is a sum of sine waves, plus a veer onto whichever fork branch was chosen
   (sideways for left/right forks, up or down for vertical ones). */
import { G } from '../state';
import type { Biome, Fork, Level, V2, Wav, V3 } from '../types';

export const sum = (ws: Wav[], z: number) => ws.reduce((s, w) => s + w.a * Math.sin(w.f * z + w.p), 0);
export const ease = (t: number) => t * t * (3 - 2 * t);

/** fork geometry: the chamber is LC long, each branch LB, the whole fork FL */
export const LC = 50;
export const LB = 180;
export const FL = LC + LB;
/** sideways offset of a branch u units past the fork start */
export const FD = (u: number) =>
  u <= 0 ? 0 : u < LC ? 12 * ease(u / LC) : 12 + 18 * ease(Math.min(1, (u - LC) / 120));
const forkOff = (z: number, v: 0 | 1) => {
  let o = 0;
  for (const f of G.L.forks) if (f.s && f.v === v) o += f.s * FD(z - f.zc);
  return o;
};
export const forkAt = (z: number): Fork | null => {
  for (const f of G.L.forks) if (z >= f.zc && z < f.zc + FL) return f;
  return null;
};

/** how far to the side of your rail the armoured train's railway runs */
export const RAIL = 15;
/** your rail bends across the railway part-way through a train's stretch, and runs on along its other side */
export function crossOff(L: Level, z: number) {
  const t = L.train;
  if (!t) return 0;
  let o = 0,
    s: number = t.side;
  for (const zc of t.cross) {
    const u = (z - zc) / t.clen + 0.5;
    if (u <= 0) break;
    o += s * 2 * RAIL * ease(Math.min(1, u));
    s = -s;
  }
  return o;
}
/** which side of your rail the railway is on here (it changes over in the middle of a crossing) */
export const railSide = (L: Level, z: number) => (L.train ? L.train.side * (L.train.cross.filter((c) => c <= z).length % 2 ? -1 : 1) : 1) as -1 | 1;
/** how far into a crossing this is: 0 off it, 1 right over the railway. It starts a little before the bend and ends a
    little after, so you're high enough in time */
export function crossing(L: Level, z: number) {
  const t = L.train;
  if (!t) return 0;
  for (const zc of t.cross) {
    const u = Math.abs(z - zc) / t.clen;
    if (u < 0.85) return u < 0.22 ? 1 : 1 - ease((u - 0.22) / 0.63);
  }
  return 0;
}
/** how far it is from the middle of one city street to the middle of the next, and how far either side of a crossing
    both are laid out */
export const HOP = 52,
  HOP_RUN = 110;
/** in a city you can now and then cross a row of buildings into the next street, and in a crevasse a low ridge into the
    next valley, left or right (Hop.s, once you've chosen): how far across the rail has come */
export function hopOff(L: Level, z: number) {
  let o = 0;
  for (const h of L.hops ?? []) {
    const u = (z - h.z) / h.len;
    if (u <= 0) break;
    o += h.s * h.on * HOP * ease(Math.min(1, u));
  }
  return o;
}
/** how far into a crossing this is: 1 all the while you're over the buildings, 0 in the street */
export function hopping(L: Level, z: number) {
  for (const h of L.hops ?? []) {
    const u = (z - h.z) / h.len;
    if (u > 0 && u < 1) return Math.abs(h.s) * h.on * ease(Math.min(1, u / 0.28, (1 - u) / 0.28));
  }
  return 0;
}
/** the crossing whose stretch of three streets this is in, if any */
export const hopAt = (L: Level, z: number) => L.hops?.find((h) => z > h.z - (h.run ?? HOP_RUN) && z < h.z + h.len + (h.run ?? HOP_RUN));
/** the streets laid out here, by the middle of each (from the line BX), the one the rail follows first: just one, or
    all three round a crossing */
export function streetsAt(L: Level, z: number): number[] {
  let c = 0;
  for (const h of L.hops ?? []) {
    const run = h.run ?? HOP_RUN;
    if (z <= h.z - run) break;
    if (z < h.z + h.len + run) {
      const all = [c, c - HOP, c + HOP];
      return h.s && z >= h.z + h.len / 2 ? [c + h.s * HOP, c, c - h.s * HOP] : all;
    }
    c += h.s * HOP;
  }
  return [c];
}
/** the rail's line before any crossings between streets: what a city is laid out from */
/** the rail's own line. Over a suspension bridge it runs dead straight, and bends back into its curves beyond either end */
const line = (ws: Wav[], z: number) => {
  /* (and the ocean is level: the rail holds its height from the shore on) */
  const s = G.L.sea;
  if (s && ws === G.L.py && z > s.z0 - 160) {
    const k = ease(Math.min(1, (z - s.z0 + 160) / 160));
    return sum(ws, z) * (1 - k) + sum(ws, s.z0) * k;
  }
  /* (and dead straight down the Ark Citadel's trench) */
  const b = G.L.convoy?.br ?? G.L.str,
    E = 130;
  if (!b || z < b.z0 - E || z > b.z1 + E) return sum(ws, z);
  const k = ease(Math.max(0, Math.min(1, (z - b.z0 + E) / E, (b.z1 + E - z) / E))),
    p = sum(ws, b.z0),
    at = p + ((sum(ws, b.z1) - p) * (z - b.z0)) / (b.z1 - b.z0);
  return sum(ws, z) * (1 - k) + at * k;
};
export const BX = (z: number) => line(G.L.px, z) + forkOff(z, 0) + crossOff(G.L, z);
export const X = (z: number) => BX(z) + hopOff(G.L, z);
export const Y = (z: number) => line(G.L.py, z) + forkOff(z, 1) + dropOff(z);
/** a hidden path through a building: a short stretch of its lit floor (SECRET_LOBBY), then the floor ramps down
    a level (SECRET_DROP over SECRET_RAMP) into a tunnel underground, where the rest of the path runs. Every hidden
    path climbs over its last SECRET_RISE units toward the daylight where it comes out */
export const SECRET_LOBBY = 60,
  SECRET_RAMP = 90,
  SECRET_DROP = 26,
  SECRET_RISE = 110;
/** over water, the way into a hidden path is a giant open pipe (render/pipe.ts) */
export const isPipe = (s: { surf: Biome }) => s.surf === 'lake' || s.surf === 'bridge';
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
function dropOff(z: number) {
  /* hidden paths are laid out far past the end of the level, so the main track never pays for this */
  if (z < G.L.len + 50000) return 0;
  for (const s of G.L.secrets)
    if (z >= s.c0 - 100 && z < s.c0 + s.len + 200) {
      const built = s.surf !== 'canyon',
        down = built ? -SECRET_DROP * ease(clamp01((z - s.c0 - SECRET_LOBBY) / SECRET_RAMP)) : 0,
        up = ease(clamp01((z - (s.c0 + s.len - SECRET_RISE)) / SECRET_RISE)) * (built ? SECRET_DROP + 8 : 14);
      return down + up;
    }
  return 0;
}
export const dX = (z: number) => X(z + 0.5) - X(z - 0.5);
export const dY = (z: number) => Y(z + 0.5) - Y(z - 0.5);

export function zoneAt(L: Level, z: number): Biome {
  let b = L.zones[0].b;
  for (const q of L.zones) {
    if (q.z0 <= z) b = q.b;
    else break;
  }
  return b;
}
export const biomeAt = (z: number) => zoneAt(G.L, z);
/** how far below the rail the floor is (a tunnel's is lower, a grid hall's a little) */
/** where the ground is much further down, with a street or an expressway to look down on */
export const LOW: Partial<Record<Biome, number>> = { city: -20, road: -14, bridge: -14, space: -70 };
/** how far below the rail vehicles drive on each kind of ground */
export const floorOf = (b: Biome) => ({ hall: -6, canyon: -6.2, bay: -11.4, works: -7.2, city: -20, road: -14, bridge: -14 })[b as 'hall'] ?? -5;
const hover = (b: Biome) => LOW[b] ?? (b === 'tube' ? -8.2 : b === 'hall' ? -4.8 : -3.6);
export const floorAt = (z: number) => blend(z, hover);
/** the height of the ground as it is drawn under open sky (the open range and the lagoon are drawn 5 below the
    rail, lower than floorAt's -3.6, which is where things hover over it): where a ground boss's wheels touch */
const drawn = (b: Biome) => (b === 'field' || b === 'grot' || b === 'lake' ? -5 : hover(b));
export const groundAt = (z: number) => blend(z, drawn);
/** how far the ground has begun to fall (or rise) here toward the next landscape's: for what stands on it */
export const sink = (z: number) => groundAt(z) - drawn(biomeAt(z));

/** one landscape turns into the next over 2×TW units, half on either side of the line; but the way down to a street or an
    expressway is a slope of its own, all of it on the higher ground, so the road and its buildings always stand on the level */
const TW = 25,
  SLOPE = 70,
  HIGH: Biome[] = ['field', 'canyon', 'lake'];
const turn = (a: Biome, b: Biome): V2 => (LOW[b] != null && HIGH.includes(a) ? [-SLOPE, 0] : LOW[a] != null && HIGH.includes(b) ? [0, SLOPE] : [-TW, TW]);
export function mixAt(z: number) {
  const Z = G.L.zones;
  let i = 0;
  while (i + 1 < Z.length && Z[i + 1].z0 <= z) i++;
  /* (the nearest real change ahead and behind: a stretch can be in several pieces of the same landscape) */
  let on = i + 1,
    back = i;
  while (Z[on]?.b === Z[i].b) on++;
  while (back > 0 && Z[back - 1].b === Z[i].b) back--;
  for (const k of [on, back]) {
    const p = Z[k - 1],
      q = Z[k];
    if (!p || !q) continue;
    const [f, t] = turn(p.b, q.b);
    if (z >= q.z0 + f && z < q.z0 + t) return { b0: p.b, b1: q.b, t: ease((z - q.z0 - f) / (t - f)) };
  }
  return { b0: Z[i].b, b1: Z[i].b, t: 0 };
}
/** a height that goes with the landscape, following the ground from one to the next as it is drawn */
export function blend(z: number, h: (b: Biome) => number) {
  const m = mixAt(z);
  return m.t ? h(m.b0) + (h(m.b1) - h(m.b0)) * m.t : h(m.b0);
}
/** whether the sky is open over the track here (no tunnel, hall or underground roof) */
export const OPEN_SKY: Biome[] = ['field', 'lake', 'canyon', 'city', 'road', 'bridge', 'space'];
export const openSky = (z: number) => OPEN_SKY.includes(biomeAt(z));

/* crevasse: jagged faceted rock walls rising to peaks either side of a narrow floor */
export const CAN: V2[] = [
  [-40, 50],
  [-30, 34],
  [-22, 21],
  [-15, 10],
  [-10, 1],
  [-6, -5],
  [-2, -6.5],
  [2, -6.5],
  [6, -5],
  [10, 1],
  [15, 10],
  [22, 21],
  [30, 34],
  [40, 50],
];
/** how far out the crevasse wall is (at its base width) at height v */
export function canX(v: number) {
  const h = Math.max(CAN[5][1], Math.min(CAN[0][1], v));
  for (let i = 5; i > 0; i--) {
    const [x0, y0] = CAN[i],
      [x1, y1] = CAN[i - 1];
    if (h <= y1) return -(x0 + ((x1 - x0) * (h - y0)) / (y1 - y0));
  }
  return -CAN[0][0];
}

/** whether a crevasse's wall stands between two places: looking out of one at what's off to the side beyond it */
export function rockBetween(from: V3, to: V3) {
  const n = Math.ceil((to[2] - from[2]) / 12);
  for (let i = 1; i < n; i++) {
    const t = i / n,
      z = from[2] + (to[2] - from[2]) * t;
    if (biomeAt(z) === 'canyon' && Math.abs(from[0] + (to[0] - from[0]) * t - X(z)) > canX(from[1] + (to[1] - from[1]) * t - Y(z)) * 1.1) return true;
  }
  return false;
}

/** how far out from the centre line a flying boss can reach at height v in a crevasse and stay clear of the
    rock, wherever along it: the walls at their narrowest, less the most their facets jut in or rise (see the
    renderer's canyonProf); above the highest peaks, there is no wall */
export function canFree(v: number) {
  if (v > CAN[0][1] + 8) return Infinity;
  return canX(v - 1.3) * 1.1 - 1.7;
}
