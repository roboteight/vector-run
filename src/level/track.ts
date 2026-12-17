/* The rail: the track's centre line is a sum of sine waves, plus a veer onto whichever fork branch was chosen
   (sideways for left/right forks, up or down for vertical ones). */
import { G } from '../state';
import type { Biome, Fork, Level, Wav } from '../types';

export const sum = (ws: Wav[], z: number) => ws.reduce((s, w) => s + w.a * Math.sin(w.f * z + w.p), 0);
export const dsum = (ws: Wav[], z: number) => ws.reduce((s, w) => s + w.a * w.f * Math.cos(w.f * z + w.p), 0);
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

export const X = (z: number) => sum(G.L.px, z) + forkOff(z, 0);
export const Y = (z: number) => sum(G.L.py, z) + forkOff(z, 1) + dropOff(z);
/** a hidden path through a building: a short stretch of its lit floor (SECRET_LOBBY), then the floor ramps down
    a level (SECRET_DROP over SECRET_RAMP) into a tunnel underground, where the rest of the path runs. Every hidden
    path climbs over its last SECRET_RISE units toward the daylight where it comes out */
export const SECRET_LOBBY = 60,
  SECRET_RAMP = 90,
  SECRET_DROP = 26,
  SECRET_RISE = 110;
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
export const floorAt = (z: number) => {
  const b = biomeAt(z);
  return b === 'tube' ? -8.2 : b === 'hall' ? -4.8 : -3.6;
};
/** the height of the ground as it is drawn under open sky (the open range and the lagoon are drawn 5 below the
    rail, lower than floorAt's -3.6, which is where things hover over it): where a roadside crate stands */
export const groundAt = (z: number) => (['field', 'lake'].includes(biomeAt(z)) ? -5 : floorAt(z));
/** whether the sky is open over the track here (no tunnel, hall or underground roof) */
export const openSky = (z: number) => ['field', 'lake', 'canyon'].includes(biomeAt(z));
