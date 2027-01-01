/* The landscape. Every landscape type shares one 16-point cross-section (floor centre, then round anticlockwise),
   so one can morph into the next. Surfaces, scenery and flags go into one queue painted far to near, so nothing
   shows through a wall. */
import { shape } from '../game/gore';
import { pipeMouth } from './pipe';
import { bore, hull, shared, type Bore } from './bore';
import { tunnelShape } from './sight';
import { inArkSector } from '../level/orbit';
import { COL, openness, SEA, seaPoint } from '../game/sea';
import { ECOL, F, FAR, GUN, H, HIT, NEAR, SP, W } from '../config';
import { ctx } from '../dom';
import { crunch } from '../audio/sfx';
import { hsh } from '../level/rng';
import { isPipe, biomeAt, BX, CAN, canX, ease, FD, forkAt, groundAt, HOP, HOP_RUN, hopAt, LC, mixAt, OPEN_SKY, sink, streetsAt, X, Y } from '../level/track';
import { P, S, THM } from '../settings';
import { G, inp } from '../state';
import type { Biome, Secret, Fork, V2, V3 } from '../types';
import { C, clipN, cs, pj, seg2, toScr } from './camera';
import { glow } from './canvas';
import { boom } from './fx';
import { near } from './hide';
import { BIT, ROCK } from './meshes';
import { queueGates } from './gate';
import { queueTowers } from './tower';
import { queueRails } from './rails';
import { queueCity } from './city';
import { landOf } from '../level/passage';
import { flatPen, heavens } from './ark';
import { dune, isDunes } from '../level/dunes';
import { grand } from '../level/caves';
import { isHive, isMoon, snow } from '../level/moon';
import { planet } from './ice';
import { hump, isCityOfBone } from '../level/hive';
import { MOONS } from './worm';
import { rec } from './record';

interface Ring {
  p: V3[];
  lv: number[];
  fv: number[];
  /** the inner frame of a double tunnel ring */
  in2?: V3[];
}
export type Line = [V3, V3, number];
export interface QItem {
  dz: number;
  quads: [V3[], number][];
  lines: Line[];
  nodes: V3[];
  col?: string;
  /** a fill of its own instead of the landscape's */
  fill?: string;
  bulk?: { outer: V3[]; holes: V3[][]; f: Fork; web: { quads: V3[][]; lines: Line[] } };
}
/** the paint queue for this frame */
const CQ: QItem[] = [];

/* The boss arena in a crevasse. In VR the walls and floor are solid, and a boss is far bigger than the gap: it
   would sink into the rock and the ground. So while one is on the scene the walls move apart, keeping their shape,
   just far enough to clear every point of it, and the floor round it turns to open lines like the open range, so
   the part of the boss below the ground still shows. The VR view measures the boss each frame (arenaFit); the walls
   ease open as it comes in and close after. The flat view paints the boss over the scenery and never needs this. */
export const arena = { off: 0, open: 0, z1: 0, t: 0 };
/** the floor faces of a crevasse's cross-section, as prof16 lays it out */
const CAN_FLOOR = [14, 15, 0, 1];
/** the narrowest the crevasse breathes to (see canyonProf) */
const CAN_W = 1.1;
/** fit the arena round the boss, from its points in track terms: across from the centre line, height, and z */
export function arenaFit(pts: V3[] | null) {
  const now = performance.now(),
    dt = arena.t ? Math.min(0.1, (now - arena.t) / 1000) : 0;
  arena.t = now;
  let off = 0;
  if (pts)
    for (const [u, v, z] of pts) {
      /* (below the floor it's open ground, not wall) */
      if (v >= CAN[5][1]) off = Math.max(off, Math.abs(u) + 8 - canX(v) * CAN_W);
      arena.z1 = Math.max(arena.z1, z);
    }
  /* open as the boss comes in, close slowly after */
  arena.off = Math.max(off, arena.off * (1 - Math.min(1, dt * 0.5)));
  arena.open += ((pts ? 1 : 0) - arena.open) * Math.min(1, dt * (pts ? 1.5 : 0.5));
  if (!pts && arena.open < 0.01) arena.z1 = 0;
}
/** how far the arena has opened at z, 0 to 1: from a little behind you to a little past the boss, tapering */
function arenaK(z: number) {
  if (arena.open < 0.01 || arena.off <= 0) return 0;
  const a = Math.min(1, Math.max(0, (z - (G.z - 90)) / 60)),
    b = Math.min(1, Math.max(0, (arena.z1 + 80 - z) / 60)),
    k = Math.min(a, b);
  return arena.open * k * k * (3 - 2 * k);
}

function canyonProf(k: number, z: number): V2[] {
  /* the gap breathes wider and narrower along the crevasse; even at its tightest it leaves room to weave
     (it used to pinch to 0.7 of the base width, which felt cramped between the mountains) */
  const w = 1.3 + 0.2 * Math.sin(z * 0.012 + G.L.cw),
    /* round a boss, each wall moves out whole */
    sh = arena.off * arenaK(z);
  return CAN.map(([u, v], i) => {
    const e = Math.abs(u) > 3 ? 1 : 0,
      top = i === 0 || i === 13 ? 1 : 0;
    return [u * w + Math.sign(u) * sh * e + hsh(k, i) * 3.4 * e, v + hsh(i, k) * 2.6 * e + top * hsh(k * 3, i) * 14];
  });
}
/** round a crossing between valleys, the walls between neighbours come down to a low ridge they share, half-way from one middle to
    the next. c is the middle of this valley, home the one all three are laid out from; the outer walls stay up. At either end only one of
    them carries on: its own walls rise again, and the ground of the others climbs with them into solid mountain, so a side valley ends
    at a great slope and never at the bare edge of a wall */
function ridged(pr: V2[], k: number, z: number, c: number, home: number): V2[] {
  const h = hopAt(G.L, z);
  if (!h?.valley) return pr;
  const run = h.run ?? HOP_RUN,
    /* (0 at either end, 1 where you can cross) */
    t = ease(Math.max(0, Math.min(1, (z - h.z + run) / 50, (h.z + h.len + run - z) / 50))),
    on = home + (z < h.z + h.len / 2 ? 0 : h.s * HOP),
    through = Math.abs(c - on) < 1,
    mid = HOP / 2;
  return pr.map(([u, v], j) => {
    const s = Math.sign(u),
      a = Math.abs(u);
    if (j === 8) return [u, v];
    let x = u,
      y = v;
    if (a >= 5 && Math.abs(c + s * HOP - home) < HOP + 1) {
      const crest = -2.2 + hsh(k, 60 + Math.round((c + s * mid) / mid)) * 2.2,
        low = -5 + (crest + 5) * Math.max(0, Math.min(1, (a - 8) / (mid - 8))),
        q = through ? t : 1;
      x = u + (s * Math.min(a, mid) - u) * q;
      y = v + (low - v) * q;
    }
    if (through || t >= 1) return [x, y];
    /* (how far this is from the middle of the valley that carries on: under its walls first, then up among the peaks) */
    const d = Math.abs(c + x - on),
      top = canY(d) - 3 + Math.max(0, Math.min(1, (d - mid) / 20)) * (8 + hsh(k * 5 + j, 41 + Math.round(c / HOP)) * 26);
    return [x, y + (Math.max(y, top) - y) * (1 - t)];
  });
}
/** how high the crevasse's wall stands this far out from its middle, and level with its crest beyond */
const CAN_MID = 1.3;
function canY(d: number) {
  let last = CAN[7];
  for (const p of CAN.slice(8)) {
    const x0 = last[0] * CAN_MID,
      x = p[0] * CAN_MID;
    if (d <= x) return last[1] + ((p[1] - last[1]) * Math.max(0, d - x0)) / (x - x0);
    last = p;
  }
  return last[1];
}
/* The mountains a crevasse runs through carry on out to either side as far as you can see, so there's never a way round it. From its edges they rise
   out of the open ground in one great face; where it comes out of a tunnel they're at their full height already. */
const RANGE = [0, 26, 64, 118, 200, 330, 540, 800];
/** how far along the way into a crevasse a place is: 0 outside it, 1 inside */
const rockAt = (m: ReturnType<typeof mixAt>) => (m.b0 === 'canyon' ? 1 - (m.b1 === 'canyon' ? 0 : m.t) : m.b1 === 'canyon' ? m.t : 0);
/** the range at one ring, outward from each crest (left, then right), as points in the camera's space */
function rangeAt(m: ReturnType<typeof mixAt>, w: number, k: number, z: number, left: V2, right: V2, xl: number, xr: number, y: number): V3[][] {
  const other = m.b0 === 'canyon' ? m.b1 : m.b0,
    up = OPEN_SKY.includes(other) ? w : 1;
  return [left, right].map(([u, v], e) =>
    RANGE.map((d, i) => {
      const top = i ? 52 + hsh(k * 5 + i, 31 + e * 7) * 34 + (i % 2 ? 9 : 0) : v;
      return cs((e ? xr : xl) + u + (e ? d : -d) + (i ? hsh(k, i + e * 11) * 12 : 0), y + (i ? -6 + (top + 6) * up : top), z);
    }),
  );
}
function queueRange(a: V3[][], b: V3[][], dz: number, k: number) {
  /* (just behind the crevasse's own walls, which hide most of it from inside) */
  const q: QItem = { dz: dz + 0.4, quads: [], lines: [], nodes: [] };
  a.forEach((from, e) => {
    const to = b[e];
    for (let i = 0; i + 1 < RANGE.length; i++) {
      q.quads.push([[from[i], from[i + 1], to[i + 1], to[i]], 1]);
      q.lines.push([to[i], to[i + 1], 1], [from[i + 1], to[i + 1], 0.75], [(i + k) % 2 ? from[i] : from[i + 1], (i + k) % 2 ? to[i + 1] : to[i], 0.5]);
    }
  });
  CQ.push(q);
}
/** a rock face hung down from a line of peaks, so no sky shows between two stretches of mountain that meet there at different heights:
    broken into facets as rough as the rest. ax are the camera's across, up and along for one unit of each */
function queueCurtain(tops: V3[][], ax: V3[], dz: number, k: number) {
  const q: QItem = { dz: dz + 0.3, quads: [], lines: [], nodes: [] },
    ROWS = [0, -13, -28, -45],
    out = (p: V3, x: number, y: number, z: number): V3 => [0, 1, 2].map((n) => p[n] + ax[0][n] * x + ax[1][n] * y + ax[2][n] * z) as V3;
  tops.forEach((l, e) => {
    /* (long stretches between two peaks get more in between) */
    const top: V3[] = [];
    l.forEach((p, i) => {
      const o = l[i - 1],
        n = o ? Math.min(6, Math.ceil(Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]) / 24)) : 1;
      for (let m = 1; m <= n; m++) top.push(o && m < n ? out([0, 1, 2].map((a) => o[a] + ((p[a] - o[a]) * m) / n) as V3, 0, (hsh(k + m, i + e * 17) - 0.6) * 9, 0) : p);
    });
    const at = ROWS.map((y, r) => top.map((p, i) => (r ? out(p, (hsh(i + r * 31, k + e) - 0.5) * 12, y + (hsh(i, k + r * 7 + e) - 0.5) * 9, -r * 2 - hsh(i + e, k + r) * 4) : p)));
    for (let i = 0; i + 1 < top.length; i++) {
      q.lines.push([at[0][i], at[0][i + 1], 1]);
      for (let r = 0; r + 1 < ROWS.length; r++) {
        q.quads.push([[at[r][i], at[r][i + 1], at[r + 1][i + 1], at[r + 1][i]], 1]);
        q.lines.push([at[r + 1][i], at[r + 1][i + 1], 0.75], [at[r][i], at[r + 1][i], 0.75], (i + r) % 2 ? [at[r][i], at[r + 1][i + 1], 0.5] : [at[r][i + 1], at[r + 1][i], 0.5]);
      }
    }
  });
  CQ.push(q);
}
export const FILLB = ['#1a1816', '#131110', '#0c0b0a', '#060606'];

const T16: V2[] = Array.from({ length: 16 }, (_, j) => {
  const a = ((-90 + 22.5 * j) * Math.PI) / 180,
    r = j % 2 ? 10 : 10 * Math.cos(Math.PI / 8);
  return [Math.cos(a) * r, Math.sin(a) * r];
});
const H16: V2[] = [
  [0, -6],
  [6, -6],
  [12, -6],
  [12, -2.5],
  [12, 1],
  [12, 4.5],
  [12, 8],
  [6, 8],
  [0, 8],
  [-6, 8],
  [-12, 8],
  [-12, 4.5],
  [-12, 1],
  [-12, -2.5],
  [-12, -6],
  [-6, -6],
];
const F16: V2[] = [
  [0, -5],
  [12, -5],
  [24, -5],
  [36, -5],
  [48, -5],
  [48, 15],
  [36, 40],
  [18, 50],
  [0, 50],
  [-18, 50],
  [-36, 40],
  [-48, 15],
  [-48, -5],
  [-36, -5],
  [-24, -5],
  [-12, -5],
];
/** a city avenue, far below: lanes out to the kerbs */
const C16: V2[] = F16.map(([u, v], j) => (v === -5 ? [[0, 5.5, 11, 13.5, 14.5, 0, 0, 0, 0, 0, 0, 0, -14.5, -13.5, -11, -5.5][j], -20] : [u, v]));
/** beside an expressway: open ground, further down */
const R16: V2[] = F16.map(([u, v]) => [u, v === -5 ? -14 : v]);
const ONES = Array(16).fill(1) as number[],
  FLOOR = Array.from({ length: 16 }, (_, j) => (j < 4 || j > 11 ? 1 : 0)),
  CANV = Array.from({ length: 16 }, (_, j) => (j === 7 || j === 8 ? 0 : 1));
/** per landscape: which cross-section lines show (lv), which faces are solid (fv), and the lengthwise edges */
const PROF: Record<Biome, { lv: number[]; fv: number[]; long: number[] }> = {
  tube: { lv: ONES, fv: ONES, long: [1, 3, 5, 7, 9, 11, 13, 15] },
  hall: { lv: ONES, fv: ONES, long: [2, 6, 10, 14, 15, 0, 1] },
  field: { lv: FLOOR, fv: Array(16).fill(0), long: [0, 1, 2, 3, 4, 12, 13, 14, 15] },
  canyon: { lv: CANV, fv: CANV, long: [0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15] },
  /* water: ripple lines across the surface and nothing running lengthwise, so it reads as liquid, not ground */
  lake: { lv: FLOOR, fv: Array(16).fill(0), long: [] },
  city: { lv: FLOOR, fv: FLOOR, long: [0, 2, 4, 12, 14] },
  bridge: { lv: FLOOR, fv: Array(16).fill(0), long: [] },
  road: { lv: FLOOR, fv: Array(16).fill(0), long: [0, 1, 2, 3, 4, 12, 13, 14, 15] },
  /* secret tunnels: solid rock all round, ridges along every other joint */
  cave: { lv: ONES, fv: ONES, long: [1, 3, 5, 7, 9, 11, 13, 15] },
  /* an ice cavern: a wide floor, rough walls and a high roof of ice */
  grot: { lv: ONES, fv: ONES, long: [0, 1, 2, 3, 4, 6, 8, 10, 12, 13, 14, 15] },
  /* a building's hidden floor: window bands along both walls, the floor's edges and the ceiling's light track */
  bldg: { lv: ONES, fv: ONES, long: [2, 3, 4, 5, 6, 8, 10, 11, 12, 13, 14] },
  /* underground: pipes running along both walls and the floor's edges */
  under: { lv: ONES, fv: ONES, long: [1, 2, 3, 5, 6, 10, 11, 13, 14, 15] },
  /* orbit: nothing at all. The Ark's docking bays: a vast ribbed hall; its reactor coils; and its engine works */
  space: { lv: Array(16).fill(0), fv: Array(16).fill(0), long: [] },
  bay: { lv: ONES, fv: ONES, long: [2, 4, 6, 7, 9, 10, 12, 14, 15, 1] },
  coil: { lv: ONES, fv: ONES, long: [0, 2, 4, 6, 8, 10, 12, 14] },
  works: { lv: ONES, fv: ONES, long: [1, 2, 3, 4, 6, 7, 9, 10, 12, 13, 14, 15] },
};
const BAY: V2[] = H16.map(([x, y]) => [x * 3.1, y < 0 ? y * 1.9 : y * 2.9]),
  VOID: V2[] = F16.map(([u, v]) => [u, v === -5 ? -70 : v]);
/** the reactor coils: a wide round bore */
const COIL: V2[] = T16.map(([x, y]) => [x * 1.62, y * 1.62]);
/** the Ark's engine works: a plated machine hall with a flat deck and sloping shoulders, closing in where each bulkhead stands */
const WORKS: V2[] = H16.map(([x, y], j) => [x * (j === 6 || j === 10 ? 1.25 : 1.75), y < 0 ? y * 1.2 : y * 1.7]);
const worksProf = (k: number): V2[] => (k % 12 < 2 ? WORKS.map(([x, y]) => [x * 0.86, y > 0 ? y * 0.86 : y]) : WORKS);
/** inside a building: the hall's box, taller, like an office floor */
const BLDG: V2[] = H16.map(([x, y]) => [x * 1.05, y < 0 ? y : y * 1.35]);
/** underground: a lower, narrower concrete service tunnel */
const UNDER: V2[] = H16.map(([x, y]) => [x * 0.9, y < 0 ? y : y * 0.85]);
/** a secret tunnel's cross-section: a rough, lumpy rock tube, a little wider than it is tall, that keeps its shape
    ring to ring as you pass */
const caveProf = (k: number): V2[] =>
  T16.map(([x, y], j) => {
    const r = 1.05 + hsh(k * 7 + 3, j) * 0.4;
    return [x * r * 1.1, y * r * 0.92 + 0.6];
  });
/** an ice cavern's: the last one opens out to several times the size, round its frozen lake */
const GROT: V2[] = [[0, -5], [8, -5], [17, -5], [27, -4.4], [38, -2], [47, 10], [44, 26], [26, 39], [0, 44], [-26, 39], [-44, 26], [-47, 10], [-38, -2], [-27, -4.4], [-17, -5], [-8, -5]];
const grotProf = (k: number, z: number): V2[] => {
  const g = grand(z);
  return GROT.map(([x, y], j) => {
    if (j < 4 || j > 12) return [x * g, y];
    const r = 1 + hsh(k * 7 + 5, j) * 0.26;
    return [x * g * r, y < 0 ? y : y * g * r];
  });
};
/** the lagoon surface: the open-range floor, rising and falling in slow swells (still with Reduce motion) */
function lakeProf(k: number): V2[] {
  const t = S.calm ? 0 : performance.now() / 1000;
  return F16.map(([u, v], j) =>
    FLOOR[j]
      ? [u, v - 0.6 + Math.sin(t * 2.3 + k * 0.85 + j * 0.9) * 0.6 + Math.sin(t * 1.2 - k * 0.3) * 0.35]
      : [u, v],
  );
}
const land = () => landOf(G.L, G.sector);
export function prof16(b: Biome, k: number, z: number): V2[] {
  if (b === 'tube') return T16;
  if (b === 'hall') return H16;
  if (b === 'field' && isDunes(land())) {
    /* (the Dune sea: a wider sheet of sand, rolling up either side of the way through) */
    const w = 2.9;
    return F16.map(([u, v], j) => (FLOOR[j] ? [u * w, v + dune(u * w, z)] : [u, v]));
  }
  if (b === 'field' && isMoon(land())) {
    /* (the Frozen moon: snowfields between banks and broken ridges) */
    const w = 2.9;
    return F16.map(([u, v], j) => (FLOOR[j] ? [u * w, v + snow(u * w, z)] : [u, v]));
  }
  if (b === 'field' && isCityOfBone(land())) {
    /* (the Hive city: ribbed humps like backs, either side) */
    const w = 2.9;
    return F16.map(([u, v], j) => (FLOOR[j] ? [u * w, v + hump(u * w, z)] : [u, v]));
  }
  if (b === 'field') return F16;
  if (b === 'city') return C16;
  if (b === 'road') return R16;
  /* (the open sea: a much wider sheet of water, with a real swell on it) */
  if (b === 'lake' && G.L.sea && z >= G.L.sea.z0) {
    const o = openness(z),
      w = 1 + (COL / 12 - 1) * o;
    return F16.map(([u, v], j) => (FLOOR[j] ? [u * w, seaPoint(u * w, z)] : [u, v]));
  }
  if (b === 'lake') return lakeProf(k);
  /* (open water a long way under a suspension bridge) */
  if (b === 'bridge') return lakeProf(k).map(([u, v], j) => (FLOOR[j] ? [u * 4.5, v - 45] : [u, v]));
  if (b === 'cave') return caveProf(k);
  if (b === 'grot') return grotProf(k, z);
  if (b === 'bldg') return BLDG;
  if (b === 'under') return UNDER;
  if (b === 'space') return VOID;
  if (b === 'bay') return BAY;
  if (b === 'coil') return COIL;
  if (b === 'works') return worksProf(k);
  const c = canyonProf(k, z);
  return [[(c[6][0] + c[7][0]) / 2, (c[6][1] + c[7][1]) / 2], ...c.slice(7), [0, 80], ...c.slice(0, 7)];
}

/* (blood lands on the ground and the walls just where they're drawn: between one ring and the next) */
shape.at = (z) => {
  const k = Math.floor(z / SP),
    f = z / SP - k,
    b = biomeAt(z),
    [p, q] = [prof16(b, k, k * SP), prof16(b, k + 1, (k + 1) * SP)];
  return p.map(([u, v], j): V2 => [u + (q[j][0] - u) * f, v + (q[j][1] - v) * f]);
};

/** the Dune sea's ground is solid, so what's under it doesn't show */
const SANDY = { lv: FLOOR, fv: FLOOR, long: [0, 1, 2, 3, 4, 12, 13, 14, 15] },
  profOf = (b: Biome) => (b === 'field' && isHive(G.sector) ? SANDY : PROF[b]);
const lerpA = <T extends number[]>(a: T, b: T, t: number) => a.map((v, i) => v + (b[i] - v) * t) as T;

/** the Ark's plating, and the seams between its plates: steel, not neon */
export const PLATE = '#6f6276',
  /** the solid wall round the mouths where a shaft splits */
  WALL = '#2c2531';
const HULL = '#17131b',
  SEAM = '#a06a5c';
export const inArk = () => inArkSector() && !G.L.sky && !G.fin && S.pal !== 'bone';

/** the line pattern of one landscape style between ring A and ring B, at weight w (cross-fading during a change) */
function styleLines(st: Biome, w: number, k: number, A: Ring, B: V3[], lv: number[], q: QItem) {
  const L = q.lines,
    seg = (j: number) => {
      if (lv[j] > 0.01) L.push([B[j], B[(j + 1) % 16], w * lv[j]]);
    },
    vis = (j: number) => Math.max(lv[j], lv[(j + 15) % 16]);
  if (w > 0.5 && st !== 'space' && !q.fill && inArk()) q.fill = HULL;
  if (st === 'tube') {
    if (inArk() && !q.col && w > 0.5) q.col = k % 2 ? PLATE : SEAM;
    for (let j = 0; j < 16; j++) seg(j);
    if (Math.abs(k - 1) % 2 === 0 && A.in2) {
      for (let j = 0; j < 16; j++) L.push([A.in2[j], A.in2[(j + 1) % 16], w]);
      for (let j = 1; j < 16; j += 2) L.push([A.p[j], A.in2[j], w]);
    }
  } else if (st === 'hall') {
    for (let j = 0; j < 16; j++) if (k % 2 === 0 || j < 2 || j > 13) seg(j);
  } else if (st === 'field' || st === 'road') {
    for (let j = 0; j < 16; j++) seg(j);
  } else if (st === 'city') {
    /* the road: lane dashes, and a faint seam now and then */
    if (k % 2 === 0) for (const j of [1, 15]) L.push([A.p[j], B[j], w * 0.9]);
    if (k % 4 === 0) for (const j of [0, 1, 2, 3, 12, 13, 14, 15]) L.push([B[j], B[(j + 1) % 16], w * 0.22]);
  } else if (st === 'grot') {
    /* ice: smooth and clear underfoot, broken facets up the walls and across the roof, with a glint here and there */
    if (w > 0.5) {
      if (!q.col && S.pal !== 'bone') q.col = k % 3 ? '#8f8aff' : '#c9c6ff';
      if (!q.fill && S.pal !== 'bone') q.fill = '#0b0b20';
    }
    for (let j = 0; j < 16; j++) {
      const low = j < 4 || j > 11;
      if (low) {
        if (k % 2 === 0) L.push([B[j], B[(j + 1) % 16], w * 0.45]);
        continue;
      }
      if ((j + k) % 2) L.push([A.p[j], B[j + 1], w * 0.5]);
      if (k % 2 === 0) seg(j);
    }
    if (w > 0.5 && q.dz < 150 && hsh(k, 41) > 0) q.nodes.push(B[5 + Math.floor((hsh(k, 43) + 0.5) * 6.9)]);
  } else if (st === 'cave') {
    if (w > 0.5 && G.L.cav && S.pal !== 'bone') {
      q.col ??= k % 4 ? '#8f8aff' : '#c9c6ff';
      q.fill ??= '#0b0b20';
    }
    /* rough rock: every ring, jagged facets between them, stalactites from the roof and the odd glinting crystal */
    for (let j = 0; j < 16; j++) {
      seg(j);
      if ((j + k) % 3 === 0) L.push([A.p[j], B[(j + 1) % 16], w * 0.6]);
    }
    if (k % 3 === 0)
      for (const j of [7, 8, 9]) {
        const o = B[(j + 8) % 16],
          f = 0.16 + (hsh(k, j) + 0.5) * 0.14,
          tip: V3 = [B[j][0] + (o[0] - B[j][0]) * f, B[j][1] + (o[1] - B[j][1]) * f, B[j][2] + (o[2] - B[j][2]) * f];
        L.push([B[j], tip, w], [B[(j + 1) % 16], tip, w * 0.7]);
      }
    if (w > 0.5 && q.dz < 110 && hsh(k, 41) > 0.05) q.nodes.push(B[Math.floor((hsh(k, 43) + 0.5) * 16) % 16]);
  } else if (st === 'bldg') {
    /* an office floor: mullions between the windows every other ring, floor tiles, a light panel across the
       ceiling and a pair of pillars every fourth ring, and lit window corners close by */
    for (let j = 0; j < 16; j++) {
      const wall = (j >= 2 && j <= 5) || (j >= 10 && j <= 13);
      if (!wall || k % 2 === 0) L.push([B[j], B[(j + 1) % 16], w * (wall ? 1 : j === 7 || j === 8 ? 0.35 : 0.55)]);
    }
    if (k % 2 === 0) L.push([B[7], B[9], w]);
    if (k % 4 === 0) L.push([B[1], B[7], w * 0.8], [B[15], B[9], w * 0.8]);
    if (w > 0.5 && q.dz < 110) for (const j of [3, 4, 5, 11, 12, 13]) if (hsh(k, j) > -0.1) q.nodes.push(B[j]);
  } else if (st === 'under') {
    /* a service tunnel: a concrete frame every other ring, pipe brackets on the walls, hazard stripes across the
       floor and a caged lamp every fourth ring */
    for (let j = 0; j < 16; j++) if (k % 2 === 0) seg(j);
    if (k % 2) for (const j of [14, 15, 0, 1]) L.push([(j + k) % 2 ? A.p[j] : A.p[(j + 1) % 16], (j + k) % 2 ? B[(j + 1) % 16] : B[j], w * 0.45]);
    if (k % 3 === 0) L.push([B[3], B[5], w * 0.7], [B[11], B[13], w * 0.7]);
    if (k % 4 === 0) {
      L.push([B[7], B[9], w]);
      if (w > 0.5 && q.dz < 110) q.nodes.push(B[8], B[4], B[12]);
    }
  } else if (st === 'space') {
    return;
  } else if (st === 'bay') {
    /* the Ark's docking bays: a heavy rib every third ring, racks along both walls, lamps down the middle of the roof and stripes on the deck */
    if (!q.col && w > 0.5) q.col = S.pal === 'bone' ? undefined : k % 3 ? PLATE : SEAM;
    if (k % 3 === 0) {
      for (let j = 0; j < 16; j++) seg(j);
      L.push([B[3], B[5], w * 0.6], [B[11], B[13], w * 0.6]);
      if (w > 0.5 && q.dz < 130) q.nodes.push(B[7], B[9], B[4], B[12]);
    } else {
      for (const j of [2, 3, 4, 11, 12, 13]) L.push([B[j], B[(j + 1) % 16], w * 0.4]);
      if (k % 3 === 1) for (const j of [15, 0]) L.push([A.p[j], B[(j + 1) % 16], w * 0.45]);
    }
  } else if (st === 'coil') {
    /* the reactor coils: plate seams, and a cable run between the collars (drawn, with their magnets, in render/inner.ts) */
    if (!q.col && w > 0.5) q.col = S.pal === 'bone' ? undefined : k % 3 ? PLATE : SEAM;
    if (k % 3 === 0) for (let j = 0; j < 16; j++) seg(j);
    else for (let j = k % 2; j < 16; j += 2) L.push([B[j], B[(j + 1) % 16], w * 0.5]);
  } else if (st === 'works') {
    /* the engine works: plate seams, a heavy frame every fourth ring, a bulkhead every twelfth, pipe clamps on the walls and grating on the deck */
    const bulk = k % 12 < 2;
    if (!q.col && w > 0.5) q.col = S.pal === 'bone' ? undefined : bulk ? '#e0913a' : k % 4 === 0 ? SEAM : PLATE;
    if (bulk || k % 4 === 0) {
      for (let j = 0; j < 16; j++) seg(j);
      if (w > 0.5 && q.dz < 130 && !bulk) q.nodes.push(B[6], B[10]);
    } else {
      for (const j of [14, 15, 0, 1]) L.push([B[j], B[(j + 1) % 16], w * 0.6]);
      for (const j of [3, 11]) L.push([B[j], B[j + 1], w * 0.6]);
    }
  } else if (st === 'lake' && G.L.sea && k * SP >= G.L.sea.z0) {
    /* the open sea: deep blue, brighter up the face of each wave, with foam breaking along the crests */
    if (!q.col) q.col = S.pal === 'bone' ? undefined : '#5f8fe6';
    const z = k * SP,
      up = (j: number) => (seaPoint((j < 5 ? j : j - 16) * COL, z) - SEA) / 2;
    for (const j of [12, 13, 14, 15, 0, 1, 2, 3]) {
      const h = Math.max(up(j), up((j + 1) % 16));
      L.push([B[j], B[(j + 1) % 16], w * Math.max(0.3, Math.min(1, 0.6 + h * 0.5))]);
      if (k % 2 === 0) L.push([A.p[j], B[j], w * 0.35]);
      /* (a crest: a second line of white water just over it) */
      if (h > 0.45 && q.dz < 170) {
        const at = (u: number): V3 => [B[j][0] + (B[(j + 1) % 16][0] - B[j][0]) * u, B[j][1] + (B[(j + 1) % 16][1] - B[j][1]) * u + 0.35, B[j][2] + (B[(j + 1) % 16][2] - B[j][2]) * u];
        /* (sliding along the crest as it breaks) */
        const run = S.calm ? 0 : ((performance.now() / 1000) * 0.22 + k * 0.37 + j * 0.61) % 0.34;
        for (const a of [-0.3, 0.04, 0.38, 0.72]) {
          const p = Math.max(0, a + run),
            e = Math.min(1, a + run + 0.2);
          if (e > p) L.push([at(p), at(e), w]);
        }
        if (q.dz < 110) q.nodes.push(at(0.5));
      }
    }
  } else if (st === 'lake' || st === 'bridge') {
    /* swell crests brighter, troughs fainter; the near water gets a glint at each crest */
    const crest = 0.55 + 0.45 * Math.abs(Math.sin(k * 0.85));
    for (let j = 0; j < 16; j++) if (lv[j] > 0.01) L.push([B[j], B[(j + 1) % 16], w * lv[j] * crest]);
    if (w > 0.5 && q.dz < 70 && crest > 0.9) for (const j of [1, 2, 14, 15]) q.nodes.push(B[j]);
  } else {
    for (let j = 0; j < 16; j++) {
      seg(j);
      if (lv[j] > 0.01)
        L.push([(j + k) % 2 ? A.p[j] : A.p[(j + 1) % 16], (j + k) % 2 ? B[(j + 1) % 16] : B[j], w * lv[j]]);
    }
  }
  for (const j of PROF[st].long) {
    /* (never back to a part of the last ring that isn't drawn) */
    const v = A.lv[j] || A.lv[(j + 15) % 16] ? vis(j) * w : 0;
    if (v > 0.01) L.push([A.p[j], B[j], v]);
  }
  if (w > 0.5 && q.dz < 90) {
    if (st === 'tube') for (let j = 1; j < 16; j += 2) q.nodes.push(B[j]);
    else if (st === 'hall') for (const j of [2, 6, 10, 14]) q.nodes.push(B[j]);
  }
}

const tracePoly = (pl: V3[]) => {
  const s0 = pj(pl[0]);
  ctx.moveTo(s0[0], s0[1]);
  for (let j = 1; j < pl.length; j++) {
    const s1 = pj(pl[j]);
    ctx.lineTo(s1[0], s1[1]);
  }
  ctx.closePath();
};

/** which branch the reticle points at: left/right, or up/down for vertical forks */
/** the branch you'll take: the one you've drifted toward, or with no drift, the side the reticle is on */
export const aimSide = (f: Fork): -1 | 1 => {
  const fk = G.fkV === f.v ? (G.fk ?? 0) : 0;
  if (Math.abs(fk) > 0.4) return fk > 0 ? 1 : -1;
  return f.v ? (inp.ry < H / 2 ? 1 : -1) : inp.rx < W / 2 ? -1 : 1;
};

/** the wall's ribs and plates, far to near */
function drawWeb(w: NonNullable<QItem['bulk']>['web']) {
  for (const q of [...w.quads].sort((a, b) => b.reduce((t, v) => t + v[2], 0) - a.reduce((t, v) => t + v[2], 0))) {
    const c = clipN(q);
    if (c.length < 3) continue;
    ctx.beginPath();
    tracePoly(c);
    ctx.fill();
  }
  ctx.strokeStyle = inArk() ? PLATE : P()[w.quads[0][0][2] < 85 ? 1 : 2];
  ctx.lineWidth = 1.2;
  for (const l of w.lines) {
    ctx.globalAlpha = l[2] ?? 1;
    ctx.beginPath();
    seg2(l[0], l[1]);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
/** the wall where a tunnel splits is no flat sheet: round each mouth it funnels in from the chamber's sides in ribbed plates, and between the two
    a wedge like a ship's bow stands out toward you. at puts a place on it (along the split, across it, and out toward you) in view; a and b are how
    far the chamber is stretched each way */
function webOf(at: (p: number, q: number, out: number) => V3, a: number, b: number, v: 0 | 1) {
  const quads: V3[][] = [],
    lines: Line[] = [],
    P2 = T16.map(([x, y]) => (v ? [y, x] : [x, y])),
    O = P2.map(([p, q]) => [p * a, q * b]),
    tall = Math.max(...O.map((o) => Math.abs(o[1])));
  for (const sd of [-1, 1]) {
    /* from the middle of the mouth out through each of its corners: to the chamber's side, or to the wedge */
    const far = P2.map(([p, q]) => {
        let t = 9;
        if (p * sd < 0) t = Math.min(t, 12 / Math.abs(p));
        for (let i = 0; i < 16; i++) {
          const [x0, y0] = O[i],
            [x1, y1] = O[(i + 1) % 16],
            ex = x1 - x0,
            ey = y1 - y0,
            d = p * ey - q * ex;
          if (Math.abs(d) < 1e-6) continue;
          const u = ((x0 - sd * 12) * ey - y0 * ex) / d,
            w = ((x0 - sd * 12) * q - y0 * p) / d;
          if (u > 0 && w >= -1e-6 && w <= 1 + 1e-6) t = Math.min(t, u);
        }
        return Math.max(1, t);
      }),
      R = [0, 0.4, 0.75, 1].map((k) =>
        P2.map(([p, q], i) => {
          const t = 1 + (far[i] - 1) * k,
            x = sd * 12 + p * t,
            y = q * t,
            /* (the wedge: furthest out in the middle, nothing at the roof and the floor) */
            bow = Math.max(0, 1 - Math.abs(x) / 7) * 13 * Math.max(0, 1 - (y / tall) ** 2);
          return at(x, y, bow + (k === 0.4 ? 1.6 : k === 0.75 ? 0.5 : 0) * Math.min(1, far[i] - 1));
        }),
      );
    for (let r = 0; r < 3; r++)
      for (let i = 0; i < 16; i++) {
        const j = (i + 1) % 16;
        if (far[i] < 1.02 && far[j] < 1.02) continue;
        quads.push([R[r][i], R[r][j], R[r + 1][j], R[r + 1][i]]);
        lines.push([R[r][i], R[r + 1][i], 0.75]);
        if (r < 2 || Math.abs(P2[i][0] * far[i] + sd * 12) < 0.1) lines.push([R[r + 1][i], R[r + 1][j], r ? 0.5 : 0.8]);
      }
  }
  return { quads, lines };
}
/** the fork bulkhead: a wall with two tunnel mouths, the chosen one outlined and the bonus one glowing gold */
function drawBulkhead(B2: NonNullable<QItem['bulk']>, fill: string) {
  const all = [B2.outer, ...B2.holes];
  if (!all.every((pl) => pl.every((v) => v[2] > NEAR))) return;
  ctx.beginPath();
  for (const pl of all) tracePoly(pl);
  ctx.fillStyle = fill;
  ctx.fill('evenodd');
  drawWeb(B2.web);
  const f = B2.f,
    sel = f.s || aimSide(f);
  B2.holes.forEach((h, i) => {
    const sd = i ? 1 : -1,
      pts = h.map(pj),
      cx = pts.reduce((a, v) => a + v[0], 0) / pts.length,
      cy = pts.reduce((a, v) => a + v[1], 0) / pts.length,
      rad = Math.max(Math.abs(pts[4][0] - cx), Math.abs(pts[0][1] - cy)) + 4;
    if (sd === f.rich && !f.s) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.55;
      ctx.drawImage(glow(ECOL.pu), cx - rad, cy - rad, rad * 2, rad * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    if (sd === sel) {
      ctx.beginPath();
      pts.forEach((v, j) => (j ? ctx.lineTo(v[0], v[1]) : ctx.moveTo(v[0], v[1])));
      ctx.closePath();
      ctx.strokeStyle = GUN;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 3;
      ctx.stroke();
      if (!f.s) {
        /* arrow pointing the way you're about to go */
        ctx.beginPath();
        const w = rad * 0.35;
        if (f.v) {
          /* screen y runs down, so "up" (sd 1) points to smaller y */
          const ax = cx,
            ay = cy - sd * rad * 0.15;
          ctx.moveTo(ax - w, ay + sd * w);
          ctx.lineTo(ax, ay - sd * w * 0.2);
          ctx.lineTo(ax + w, ay + sd * w);
        } else {
          const ay = cy,
            ax = cx + sd * rad * 0.15;
          ctx.moveTo(ax - sd * w, ay - w);
          ctx.lineTo(ax + sd * w * 0.2, ay);
          ctx.lineTo(ax - sd * w, ay + w);
        }
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }
  });
}

/** paint the queue far to near: fills first, then lines bucketed into four opacity levels */
/** (among: aircraft with scenery in front of them, each painted at its own depth so whatever is nearer covers it) */
export function drawSolid(among: [number, () => void][] = []) {
  among.sort((u, v) => v[0] - u[0]);
  let next = 0;
  const upTo = (dz: number) => {
    while (next < among.length && among[next][0] > dz) {
      ctx.save();
      among[next++][1]();
      ctx.restore();
    }
  };
  if (!CQ.length) return upTo(-Infinity);
  const p = P(),
    bone = S.pal === 'bone',
    al = 1 - (G.arena || 0) * 0.85,
    fills = bone ? FILLB : THM().fill;
  CQ.sort((u, v) => v.dz - u.dz);
  ctx.lineJoin = 'round';
  for (const q of CQ) {
    upTo(q.dz);
    const k = q.dz < 35 ? 0 : q.dz < 85 ? 1 : q.dz < 150 ? 2 : 3;
    if (q.bulk) drawBulkhead(q.bulk, inArk() ? WALL : fills[k]);
    if (q.quads.length) {
      ctx.fillStyle = q.fill || fills[k];
      for (let lvl = 4; lvl > 0; lvl--) {
        ctx.beginPath();
        let any = 0;
        for (const [poly, a] of q.quads) {
          if (Math.max(1, Math.round(a * 4)) !== lvl) continue;
          const c = clipN(poly);
          if (c.length < 3) continue;
          any = 1;
          tracePoly(c);
        }
        if (any) {
          ctx.globalAlpha = lvl / 4;
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = q.col || p[k];
    ctx.lineWidth = q.col ? 2.4 : k ? 1.3 : q.quads.length ? 1.8 : 2;
    for (let lvl = 4; lvl > 0; lvl--) {
      ctx.beginPath();
      let any = 0;
      for (const l of q.lines) {
        const w = l[2] ?? 1;
        if (w < 0.02 || Math.max(1, Math.round(w * 4)) !== lvl) continue;
        any = 1;
        seg2(l[0], l[1]);
      }
      if (any) {
        ctx.globalAlpha = (al * lvl) / 4;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    if (q.nodes.length && q.dz < 90) {
      /* glowing joints */
      ctx.fillStyle = p[0];
      for (const v of q.nodes)
        if (v[2] > NEAR) {
          const s1 = pj(v);
          ctx.fillRect(s1[0] - 1.5, s1[1] - 1.5, 3, 3);
        }
    }
  }
  upTo(-Infinity);
}

const ring = (pts: V3[], lv?: number[], fv?: number[]): Ring => ({ p: pts, lv: lv || ONES, fv: fv || ONES });
function tubeQ(a: Ring, b: Ring, z: number): QItem {
  const q: QItem = { dz: z - SP / 2 - C.z, quads: [], lines: [], nodes: [] };
  if (inArk()) {
    q.col = SEAM;
    q.fill = HULL;
  }
  for (let i = 0; i < 16; i++) {
    const j = (i + 1) % 16;
    q.quads.push([[a.p[i], a.p[j], b.p[j], b.p[i]], 1]);
    q.lines.push([b.p[i], b.p[j], 1]);
    if (i % 2) q.lines.push([a.p[i], b.p[i], 1]);
  }
  if (q.dz < 90) for (let j = 1; j < 16; j += 2) q.nodes.push(b.p[j]);
  return q;
}
/** one ring of a fork: the chamber widens, then a bulkhead splits it into two branches that curve apart
   (sideways, or up and down for a vertical fork) */
function forkRing(k: number, f: Fork, prev: Ring | null, PB: Record<number, Ring>): Ring | null {
  const z = k * SP,
    u = z - f.zc,
    /* the unforked centre line, and the direction the branches split in */
    xn = X(z) - (f.s && !f.v ? f.s * FD(u) : 0),
    cy = Y(z) - (f.s && f.v ? f.s * FD(u) : 0),
    ox = f.v ? 0 : 1,
    oy = f.v ? 1 : 0;
  if (u <= LC) {
    const t = ease(Math.min(1, u / 20)),
      wide = 1 + 1.4 * t,
      thin = 1 + 0.5 * t,
      sx = f.v ? thin : wide,
      sy = f.v ? wide : thin,
      R = ring(T16.map(([a, c]) => cs(xn + a * sx, cy + c * sy, z)));
    if (prev) CQ.push(tubeQ(prev, R, z));
    /* (at the last ring before it splits, wherever that falls: a fork is never without its wall) */
    if (u + SP > LC) {
      const holes = [-1, 1].map((sd) => T16.map(([a, c]) => cs(xn + sd * 12 * ox + a, cy + sd * 12 * oy + c, z))),
        lines: Line[] = [];
      for (const pl of [R.p, ...holes]) for (let i = 0; i < 16; i++) lines.push([pl[i], pl[(i + 1) % 16], 1]);
      CQ.push({ dz: z - C.z - 0.01, quads: [], lines, nodes: [], bulk: { outer: R.p, holes, f, web: webOf((p, q, o) => cs(xn + (f.v ? q : p), cy + (f.v ? p : q), z - o), f.v ? sy : sx, f.v ? sx : sy, f.v) } });
      PB[-1] = ring(holes[0]);
      PB[1] = ring(holes[1]);
    }
    return R;
  }
  for (const sd of [-1, 1]) {
    const R = ring(T16.map(([a, c]) => cs(xn + sd * FD(u) * ox + a, cy + sd * FD(u) * oy + c, z)));
    if (PB[sd]) CQ.push(tubeQ(PB[sd], R, z));
    PB[sd] = R;
  }
  return f.s ? PB[f.s] : null;
}

/* A tunnel that starts out in the open goes into the side of a mountain: one great rock face round its mouth, reaching out to either side as far as
   you can see. You see it coming from far off. (A crevasse has mountains of its own, above.) */
const SHUT: Biome[] = ['tube', 'hall', 'grot'],
  /** how far through the change from open ground to tunnel the mouth stands */
  MOUTH = 0.8,
  /** how far off a mountain first shows, faintly, and where it's fully there */
  HILL_FAR = 900,
  HILL_IN = 640;
const openLand = (b: Biome) => OPEN_SKY.includes(b) && b !== 'canyon' && b !== 'space';
/** open ground on one side of this place and a tunnel on the other: how closed in it is, 0 to 1, or null if it's no such place */
const shutAt = (m: ReturnType<typeof mixAt>) =>
  m.b0 === m.b1 ? null : openLand(m.b0) && SHUT.includes(m.b1) ? m.t : SHUT.includes(m.b0) && openLand(m.b1) ? 1 - m.t : null;
/** the next mouth ahead: the ring it stands at, and the land in front of it */
let hillFor: { L: unknown; at: { k: number; b: Biome }[] } | null = null;
function mouths() {
  if (hillFor?.L === G.L) return hillFor.at;
  const at: { k: number; b: Biome }[] = [];
  G.L.zones.forEach((q, i) => {
    const b = G.L.zones[i - 1]?.b;
    if (!b || !openLand(b) || !SHUT.includes(q.b) || q.z0 > G.L.len) return;
    for (let k = Math.floor((q.z0 - 120) / SP); k * SP < q.z0 + 120; k++) {
      const s = shutAt(mixAt(k * SP));
      if (s != null && s >= MOUTH && openLand(mixAt(k * SP).b0)) return void at.push({ k, b });
    }
  });
  hillFor = { L: G.L, at };
  return at;
}
function queueHill() {
  if (G.boss || G.af) return;
  const h = mouths().find((q) => q.k * SP > C.z + 1);
  if (!h) return;
  const { k } = h,
    z = k * SP,
    dz = z - C.z;
  if (dz > HILL_FAR) return;
  const show = Math.min(1, (HILL_FAR - dz) / (HILL_FAR - HILL_IN)),
    m = mixAt(z),
    A = prof16(m.b0, k, z),
    B = prof16(m.b1, k, z),
    /* (the ground in front of it: the foot of the face goes down to there) */
    foot = prof16(h.b, k, z)[3][1] - 1,
    x0 = X(z),
    y0 = Y(z),
    q: QItem = { dz: dz + 0.05, quads: [], lines: [], nodes: [] },
    /* from the mouth's rim outward, closer together near it */
    OUT = [0, 0.03, 0.09, 0.2, 0.38, 0.64, 1],
    /* round the rim from low on the right, over the top, to low on the left */
    N = 24,
    rows = OUT.map((f, r) =>
      Array.from({ length: N + 1 }, (_, i) => {
        const j = 2 + i / 2,
          a = Math.floor(j),
          e = Math.min(14, a + 1),
          rim = lerpA(lerpA(A[a], B[a], m.t), lerpA(A[e], B[e], m.t), j - a),
          u = 1 - (2 * i) / N,
          side = Math.min(1, (1 - Math.abs(u)) / 0.17),
          /* where this line of the face ends up: along the peaks, or at the foot far out to the side */
          tx = u * (420 + 320 * Math.abs(u)),
          ty = foot + (62 + hsh(k + i, 71) * 44 + (i % 2 ? 14 : 0) + 26 * (1 - Math.abs(u))) * side,
          rough = r && r < OUT.length - 1 ? 1 : 0,
          x = rim[0] + (tx - rim[0]) * f + (hsh(k + r * 7, i) - 0.5) * 22 * f * rough,
          y = rim[1] + (ty - rim[1]) * Math.pow(f, 0.62) + (hsh(i, k + r * 5) - 0.5) * 11 * rough * Math.min(1, f * 6);
        /* (it leans back as it climbs) */
        return cs(x0 + x, y0 + Math.max(foot, y), z + 62 * Math.pow(f, 0.7) + (hsh(r + i, k) - 0.5) * 10 * rough);
      }),
    );
  /* (too far off for the tunnel itself to be drawn: its mouth is just dark) */
  if (dz > FAR - SP) q.quads.push([rows[0], show]);
  for (let r = 0; r + 1 < rows.length; r++)
    for (let i = 0; i < N; i++) {
      const [a, b, c, d] = [rows[r][i], rows[r][i + 1], rows[r + 1][i + 1], rows[r + 1][i]];
      q.quads.push([[a, b, c, d], show]);
      q.lines.push([d, c, (r + 2 === rows.length ? 1 : 0.6) * show], [a, d, 0.6 * show], (i + r) % 2 ? [a, c, 0.35 * show] : [b, d, 0.35 * show]);
      /* the lip of the mouth, cut clean */
      if (!r) q.lines.push([a, b, show]);
    }
  CQ.push(q);
}

function queueTrack() {
  const k0 = Math.floor(C.z / SP),
    k1 = k0 + Math.ceil(FAR / SP),
    PB: Record<number, Ring> = {};
  let prev: Ring | null = null,
    /* (the other streets round a crossing in a city, where their middles are, and the one the rail is following) */
    next: (Ring | null)[] = [],
    main: number | null = null,
    side: number[] = [],
    range: V3[][] | null = null,
    /* (the last ring of a crossing between valleys: the mountains as they'd be round one valley alone, and what closes the join) */
    crossing: { lone: V3[][]; seal: () => void } | null = null;
  for (let k = k0; k <= k1; k++) {
    const z = k * SP;
    {
      const fz = biomeAt(z) === 'tube' ? forkAt(z) : null;
      if (fz) {
        prev = forkRing(k, fz, prev, PB);
        range = crossing = null;
        continue;
      }
    }
    const m = mixAt(z),
      /* (a city's floor keeps to its streets while the rail crosses from one to the next, and rock to its valleys) */
      sts = m.b0 === m.b1 && (m.b0 === 'city' || m.b0 === 'canyon') ? streetsAt(G.L, z) : null,
      vale = sts && sts.length > 1 && m.b0 === 'canyon',
      home = vale ? (Math.min(...sts) + Math.max(...sts)) / 2 : 0,
      cx = sts ? BX(z) + sts[0] : X(z),
      cy = Y(z),
      rock = rockAt(m),
      /* (a crevasse's walls rise out of open ground as you come to it, rather than fading in) */
      rise = rock > 0 && rock < 1 && OPEN_SKY.includes(m.b0) && OPEN_SKY.includes(m.b1),
      low = (p: V2[], b: Biome) => (rise && b !== 'canyon' ? p.map((q, j): V2 => (j > 3 && j < 13 ? [prof16('canyon', k, z)[j][0], p[3][1]] : q)) : p),
      A = low(prof16(m.b0, k, z), m.b0),
      Bp = m.t > 0 ? low(prof16(m.b1, k, z), m.b1) : A,
      pr = m.t > 0 ? A.map((v, i) => lerpA(v, Bp[i], m.t)) : A;
    const P0 = profOf(m.b0),
      P1 = profOf(m.b1),
      solid = (v: number[]) => (rise ? v.map((a, j) => (j > 3 && j < 12 && CANV[j] ? Math.min(1, rock * 5) : a)) : v),
      /* (out in front of a tunnel's mouth there's only the ground, running in to it: no walls or roof hanging in the air) */
      shut = shutAt(m),
      bare = shut != null && shut < MOUTH,
      lv = solid(m.t > 0 ? lerpA(P0.lv, P1.lv, m.t) : P0.lv).map((a, j) => (bare && j > 2 && j < 13 ? 0 : a)),
      fv0 = solid(m.t > 0 ? lerpA(P0.fv, P1.fv, m.t) : P0.fv),
      /* a crevasse's floor round a boss is open lines, so the boss shows below it (see arena) */
      ak = m.b0 === 'canyon' || m.b1 === 'canyon' ? arenaK(z) : 0,
      fv = ak ? fv0.map((a, j) => (CAN_FLOOR.includes(j) ? a * (1 - ak) : a)) : bare ? fv0.map((a, j) => (j > 2 && j < 13 ? 0 : a)) : fv0;
    const cur = ring(
      (vale ? ridged(pr, k, z, sts[0], home) : pr).map(([u, v]) => cs(cx + u, cy + v, z)),
      lv,
      fv,
    );
    /* (the cross-section of each valley beside yours at a crossing) */
    const beside = (c: number) => (vale ? ridged(prof16('canyon', k + 500 * (c < home ? 1 : 2), z), k, z, c, home) : pr);
    if (rock > 0) {
      const c = vale ? sts : [0],
        x0 = vale ? BX(z) : X(z),
        /* (from the crests of the outermost valleys, wherever they are) */
        far = (q: number) => (!vale ? pr : q === sts[0] ? ridged(pr, k, z, q, home) : beside(q)),
        l = Math.min(...c),
        r = Math.max(...c),
        here = rangeAt(m, rock, k, z, far(l)[9], far(r)[7], x0 + l, x0 + r, cy);
      /* (where a crossing begins or ends, the mountains join on to the one valley that carries on) */
      const own = far(sts ? sts[0] : 0),
        lone = vale ? rangeAt(m, rock, k, z, own[9], own[7], x0 + sts[0], x0 + sts[0], cy) : null;
      const seal = () => {
        const o = cs(x0, cy, z),
          unit = (x: number, y: number, d: number): V3 => {
            const w = cs(x0 + x, cy + y, z + d);
            return [w[0] - o[0], w[1] - o[1], w[2] - o[2]];
          },
          round = sts!.slice(1).map((q) => {
            const b = beside(q);
            return [9, 10, 11, 12, 13, 14, 15, 0, 1, 2, 3, 4, 5, 6, 7].map((j) => cs(x0 + q + b[j][0], cy + b[j][1], z));
          });
        queueCurtain([...lone!, ...here, ...round], [unit(1, 0, 0), unit(0, 1, 0), unit(0, 0, 1)], z - C.z, k);
      };
      if (range && vale && !crossing) {
        queueRange(range, lone!, z - SP / 2 - C.z, k);
        seal();
      } else if (range && !vale && crossing) {
        queueRange(crossing.lone, here, z - SP / 2 - C.z, k);
        crossing.seal();
      } else if (range) queueRange(range, here, z - SP / 2 - C.z, k);
      range = here;
      crossing = vale ? { lone: lone!, seal } : null;
    } else range = crossing = null;
    /* (each street joined to its own: the rail's, then the others, left to right) */
    if (sts && main != null && sts[0] !== main) {
      const all = [main, ...side],
        rings = [prev, ...next];
      prev = rings[all.indexOf(sts[0])] ?? null;
      next = sts.slice(1).map((c) => rings[all.indexOf(c)] ?? null);
    }
    main = sts ? sts[0] : null;
    side = sts ? sts.slice(1) : [];
    next = side.map((c, i) => {
      const to: Ring = ring(beside(c).map(([u, v]) => cs(BX(z) + c + u, cy + v, z)), lv, fv),
        was = next[i];
      if (was) {
        const q: QItem = { dz: z - SP / 2 - C.z, quads: [], lines: [], nodes: [] };
        for (let j = 0; j < 16; j++) if (fv[j] > 0.02) q.quads.push([[was.p[j], was.p[(j + 1) % 16], to.p[(j + 1) % 16], to.p[j]], 1]);
        styleLines(m.b0, 1, k, was, to.p, lv, q);
        CQ.push(q);
      }
      return to;
    });
    if (prev) {
      const q: QItem = { dz: z - SP / 2 - C.z, quads: [], lines: [], nodes: [] };
      for (let j = 0; j < 16; j++) {
        const a = Math.min(prev.fv[j], fv[j]);
        if (a > 0.02) {
          const jj = (j + 1) % 16;
          q.quads.push([[prev.p[j], prev.p[jj], cur.p[jj], cur.p[j]], a]);
        }
      }
      /* every other tunnel ring is doubled */
      const tubeIn = !bare && (shutAt(mixAt(z - SP)) ?? 1) >= MOUTH && (m.b0 === 'tube' || m.b1 === 'tube') && Math.abs(k - 1) % 2 === 0;
      if (tubeIn) {
        const z2 = (k - 1) * SP + 1.6,
          mm = mixAt(z2),
          pa = prof16(mm.b0, k - 1, z2),
          pb2 = prof16(mm.b1, k - 1, z2),
          c2x = X(z2),
          c2y = Y(z2);
        prev.in2 = pa.map((v, i) => {
          const w = lerpA(v, pb2[i], mm.t);
          return cs(c2x + w[0] * 0.92, c2y + w[1] * 0.92, z2);
        });
      }
      if (m.b0 === m.b1) styleLines(m.b0, 1, k, prev, cur.p, lv, q);
      else {
        styleLines(m.b0, 1 - m.t, k, prev, cur.p, lv, q);
        styleLines(m.b1, m.t, k, prev, cur.p, lv, q);
      }
      if (bare) q.nodes = [];
      CQ.push(q);
    }
    prev = cur;
  }
}

/** gold checkpoint gates: a ring with a pennant; passed ones dim */
function queueFlags() {
  for (const f of G.L.flags) {
    const dz = f.z - C.z;
    if (dz < -2 || dz > FAR) continue;
    const cx = X(f.z),
      cy = Y(f.z) + 1,
      P3 = (u: number, v: number) => cs(cx + u, cy + v, f.z),
      R = 5.6,
      rg = Array.from({ length: 9 }, (_, i) => {
        const a = (i * Math.PI) / 4 + Math.PI / 8;
        return P3(Math.cos(a) * R, Math.sin(a) * R);
      }),
      lines: Line[] = [];
    for (let i = 0; i < 8; i++) lines.push([rg[i], rg[i + 1], 1]);
    lines.push([P3(R, 1), P3(R + 3.6, 2.2), 1], [P3(R + 3.6, 2.2), P3(R, 3.4), 1], [P3(R, -1.5), P3(R, 3.4), 1]);
    if (!f.hit)
      for (let i = 0; i < 8; i += 2) {
        const a = (i * Math.PI) / 4 + Math.PI / 8;
        lines.push([
          P3(Math.cos(a) * (R - 1.4), Math.sin(a) * (R - 1.4)),
          P3(Math.cos(a) * (R + 1.2), Math.sin(a) * (R + 1.2)),
          1,
        ]);
      }
    CQ.push({ dz, quads: [], lines, nodes: [], col: f.hit ? '#7a6620' : ECOL.pu });
  }
}

/** wall rocks and the red crystals you can shoot */
function queueDeco() {
  for (const d of G.L.deco) {
    d.sx = null;
    const dz = d.z - C.z;
    if (d.gone || dz < -4 || dz > FAR || d.y < -30) continue;
    const m = d.rock ? ROCK : BIT,
      cx = X(d.z) + d.x,
      cy = Y(d.z) + d.y + sink(d.z),
      a = d.a + G.z * 0.04 * d.sp,
      ca = Math.cos(a),
      sa = Math.sin(a);
    /* crystals and rocks can be shot */
    {
      const c = cs(cx, cy, d.z);
      if (c[2] > NEAR * 2) {
        [d.sx, d.sy] = toScr(W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F);
        d.sr = Math.max(6, (d.r * (d.rock ? 1.2 : 1.4) * F) / c[2]);
        d.cz = c[2];
      }
    }
    if (d.hull || d.egg) continue;
    const q = m.v.map((p) =>
      cs(cx + (p[0] * ca + p[2] * sa) * d.r, cy + p[1] * d.r, d.z + (-p[0] * sa + p[2] * ca) * d.r),
    );
    const lines: Line[] = [];
    for (let i = 0; i < m.e.length; i += 2) lines.push([q[m.e[i]], q[m.e[i + 1]], 1]);
    /* a rock's outline turns orange as it's hit */
    CQ.push({ dz, quads: [], lines, nodes: [], col: d.rock && d.hit > 0 ? HIT : d.sl ? '#ffb347' : undefined });
  }
}

/** telephone poles with crossarms, insulators and sagging wires; shot ones topple away from the track */
function queuePoles() {
  for (const y of G.L.pylons) {
    y.sx = null;
    const d = y.z - C.z;
    if (d < -2 || d > FAR || biomeAt(y.z) !== 'field') continue;
    const PL: Line[] = [],
      ln = (a: V3, b: V3) => PL.push([a, b, 1]);
    const bx = X(y.z) + y.x,
      g = Y(y.z) + groundAt(y.z),
      h = y.h,
      th = y.fallT != null ? Math.min(1, y.fallT) ** 2 * 1.45 : 0,
      c = Math.cos(th),
      s = Math.sin(th),
      sd = y.sd;
    const Pp = (lx: number, ly: number) => cs(bx + lx * c + sd * ly * s, g - sd * lx * s + ly * c, y.z);
    ln(Pp(0, 0), Pp(0, h));
    ln(Pp(-3, h - 1.5), Pp(3, h - 1.5));
    ln(Pp(-2, h - 3.2), Pp(2, h - 3.2));
    ln(Pp(-1.6, h - 1.5), Pp(0, h - 2.6));
    ln(Pp(1.6, h - 1.5), Pp(0, h - 2.6));
    for (const e of [-3, 3]) ln(Pp(e, h - 1.5), Pp(e, h - 0.7));
    for (const e of [-2, 2]) ln(Pp(e, h - 3.2), Pp(e, h - 2.5));
    if (!y.gone) {
      const m = cs(bx, g + h * 0.55, y.z);
      if (m[2] > NEAR * 2) {
        [y.sx, y.sy] = toScr(W / 2 + (m[0] / m[2]) * F, H / 2 - (m[1] / m[2]) * F);
        y.sr = Math.max(8, (h * 0.32 * F) / m[2]);
        y.cz = m[2];
      }
      const o = y.prev != null && y.prev >= 0 ? G.L.pylons[y.prev] : null;
      if (o && !o.gone && y.z - o.z < 130)
        for (const [e, dy] of [
          [-3, -0.7],
          [3, -0.7],
          [-2, -2.5],
          [2, -2.5],
        ]) {
          let pv: V3 | null = null;
          for (let i = 0; i <= 4; i++) {
            const t = i / 4,
              zi = o.z + (y.z - o.z) * t,
              q = cs(
                X(zi) + o.x + (y.x - o.x) * t + e,
                Y(zi) + groundAt(zi) + o.h + (h - o.h) * t + dy - Math.sin(t * Math.PI) * 1.3,
                zi,
              );
            if (pv) ln(pv, q);
            pv = q;
          }
        }
    } else if (y.fallT! >= 1 && !y.landed) {
      y.landed = 1;
      const tp = Pp(0, h);
      if (tp[2] > NEAR) {
        const q = toScr(W / 2 + (tp[0] / tp[2]) * F, H / 2 - (tp[1] / tp[2]) * F);
        boom(q[0], q[1], 14, P()[1], false);
        crunch(0.1, 0.3, 500);
      }
    }
    CQ.push({ dz: d, quads: [], lines: PL, nodes: [] });
  }
}

/** the wall faces a hidden path breaks through, low on the right (points 3 to 5 of the cross-section) or the
    left (11 to 13): the same points in a crevasse, a tube and a hall */
const SECRET_J: Record<number, number[]> = { 1: [3, 4, 5], [-1]: [11, 12, 13] };
const lerp3 = (u: V3, v: V3, w: number): V3 => [u[0] + (v[0] - u[0]) * w, u[1] + (v[1] - u[1]) * w, u[2] + (v[2] - u[2]) * w];
/** the glinting cracks across one cracked panel (corners a, b along the track and c, d at the far ring), pulsing
    like something behind it. Rock gets a jagged crack and a branch; glass and metal get a pane cross and a
    shattered star */
function crackLines(q: QItem, a: V3, b: V3, c: V3, d: V3, seed: number, rock: boolean, t: number) {
  const pulse = 0.55 + 0.45 * Math.sin(t * 3.2 + seed),
    mid = lerp3(lerp3(a, d, 0.35 + hsh(seed, 1) * 0.3), lerp3(b, c, 0.35), 0.5);
  if (rock) {
    q.lines.push([lerp3(a, b, 0.5), mid, pulse], [mid, lerp3(d, c, 0.5), pulse], [mid, lerp3(a, c, 0.5), pulse * 0.7], [a, b, 0.5], [b, c, 0.5]);
  } else {
    /* the pane's frame and mullion cross, then the shattered star from the impact point */
    q.lines.push([a, b, 0.8], [b, c, 0.8], [c, d, 0.8], [d, a, 0.8], [lerp3(a, b, 0.5), lerp3(d, c, 0.5), 0.6], [lerp3(a, d, 0.5), lerp3(b, c, 0.5), 0.6]);
    for (const [u, v] of [[a, 0.9], [b, 0.8], [c, 0.9], [d, 0.75]] as [V3, number][]) q.lines.push([mid, lerp3(mid, u, v), pulse]);
    q.lines.push([lerp3(mid, a, 0.45), lerp3(mid, b, 0.45), pulse * 0.6], [lerp3(mid, c, 0.45), lerp3(mid, d, 0.45), pulse * 0.6]);
  }
  if (q.dz < 90) q.nodes.push(mid);
}
/** the hole you made: black inside, a jagged rim */
function holeLines(q: QItem, a: V3, b: V3, c: V3, d: V3) {
  q.lines.push([a, b, 0.8], [d, c, 0.8], [a, d, 0.6], [b, c, 0.6], [lerp3(a, b, 0.5), lerp3(lerp3(a, b, 0.5), lerp3(d, c, 0.5), 0.2), 0.7]);
}

/** the middle of a hidden path's way in: how far across from the rail, and up */
export function mouthOf(s: Secret): [number, number] {
  if (isPipe(s)) return pipeMouth(s);
  if (['field', 'city', 'road'].includes(s.surf)) return [s.side * (s.surf === 'city' ? 15 : 30), 0.5];
  const k = Math.round(s.z / SP) + 1,
    p = prof16(s.surf, k, k * SP)[SECRET_J[s.side][1]];
  return [p[0], p[1]];
}
/** hidden paths: a few cracked, glinting panels low in a wall; once smashed, a dark jagged hole */
function queueSecrets() {
  const t = S.calm ? 0 : performance.now() / 1000;
  for (const s of G.L.secrets) {
    const dz0 = s.z - C.z;
    if (dz0 < -SP * 6 || dz0 > FAR + 60 || biomeAt(s.z) !== s.surf || isPipe(s)) continue;
    if (['field', 'city', 'road'].includes(s.surf)) {
      queueBuilding(s, t);
      continue;
    }
    const rock = s.surf === 'canyon',
      J = SECRET_J[s.side],
      ringAt = (k: number) => {
        const z = k * SP,
          pr = prof16(s.surf, k, z);
        return J.map((j) => cs(X(z) + pr[j][0], Y(z) + pr[j][1], z));
      },
      k0 = Math.round(s.z / SP);
    for (let n = 0; n < 2; n++) {
      const A = ringAt(k0 + n),
        B = ringAt(k0 + n + 1),
        q: QItem = { dz: (k0 + n + 1) * SP - SP / 2 - C.z - 0.02, quads: [], lines: [], nodes: [] };
      for (let f = 0; f < 2; f++) {
        q.quads.push([[A[f], A[f + 1], B[f + 1], B[f]], 1]);
        if (s.done === 2) holeLines(q, A[f], B[f], B[f + 1], A[f + 1]);
        else crackLines(q, A[f], B[f], B[f + 1], A[f + 1], k0 + n + f, rock, t);
      }
      if (s.done === 2) {
        q.fill = '#000000';
        q.col = rock ? ECOL.pu : GUN;
      } else {
        q.fill = rock ? '#2b1d0c' : '#061822';
        q.col = rock ? '#ffe9c4' : '#c8f6ff';
      }
      CQ.push(q);
    }
  }
}

/** a neon office block standing beside the open range , lit windows up its face, a
    mast on the roof, and a cracked panel of windows low in the wall that faces the track */
function queueBuilding(s: Secret, t: number) {
  const sd = s.side,
    bx = X(s.z),
    by = Y(s.z) - 5,
    x0 = s.surf === 'city' ? 15 : 30,
    x1 = x0 + 20,
    top = 34,
    /* (down to the street, in a city) */
    bot = groundAt(s.z) + 5,
    zA = s.z - 24,
    zB = s.z + 46,
    P3 = (x: number, y: number, z: number) => cs(bx + sd * x, by + y, z),
    q: QItem = { dz: zA - C.z, quads: [], lines: [], nodes: [], fill: '#060a12', col: '#7fd8ff' };
  near.push({ x0: bx + Math.min(sd * x0, sd * x1), x1: bx + Math.max(sd * x0, sd * x1), z0: zA, z1: zB, top: by + top });
  /* the solid block: the face toward the track, the end toward you and the roof */
  q.quads.push(
    [[P3(x0, bot, zA), P3(x0, top, zA), P3(x0, top, zB), P3(x0, bot, zB)], 1],
    [[P3(x0, bot, zA), P3(x1, bot, zA), P3(x1, top, zA), P3(x0, top, zA)], 1],
    [[P3(x0, top, zA), P3(x1, top, zA), P3(x1, top, zB), P3(x0, top, zB)], 1],
  );
  const L = q.lines;
  /* outline */
  L.push(
    [P3(x0, bot, zA), P3(x0, top, zA), 1],
    [P3(x1, bot, zA), P3(x1, top, zA), 1],
    [P3(x0, top, zA), P3(x1, top, zA), 1],
    [P3(x0, top, zA), P3(x0, top, zB), 1],
    [P3(x1, top, zA), P3(x1, top, zB), 0.7],
    [P3(x0, bot, zA), P3(x0, bot, zB), 1],
    [P3(x0, bot, zB), P3(x0, top, zB), 1],
  );
  /* window bands: a line at each floor, mullions every 7 units along the face and every 5 across the end */
  for (let y = 4 + bot; y < top; y += 4) {
    L.push([P3(x0, y, zA), P3(x0, y, zB), 0.45], [P3(x0, y, zA), P3(x1, y, zA), 0.45]);
  }
  for (let z = zA + 7; z < zB; z += 7) L.push([P3(x0, bot, z), P3(x0, top, z), 0.3]);
  for (let x = x0 + 5; x < x1; x += 5) L.push([P3(x, bot, zA), P3(x, top, zA), 0.3]);
  /* a few lit windows */
  if (zA - C.z < 140)
    for (let y = 6; y < top; y += 4)
      for (let z = zA + 3.5; z < zB; z += 7) if (hsh(Math.round(z), y) > 0.15) q.nodes.push(P3(x0, y, z));
  /* the roof mast with a blinking light */
  const mz = (zA + zB) / 2,
    mx = (x0 + x1) / 2;
  L.push([P3(mx, top, mz), P3(mx, top + 9, mz), 0.9]);
  if (S.calm || Math.sin(t * 4) > 0) q.nodes.push(P3(mx, top + 9, mz));
  CQ.push(q);
  /* the cracked windows, a little proud of the wall so they draw over it: two panes along, two floors up */
  const c: QItem = {
    dz: zA - C.z - 0.03,
    quads: [],
    lines: [],
    nodes: [],
    fill: s.done === 2 ? '#000000' : '#061822',
    col: s.done === 2 ? GUN : '#c8f6ff',
  };
  const xw = x0 - 0.05;
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      const z0 = s.z + i * 9,
        z1 = z0 + 9,
        y0 = 0.5 + j * 5,
        y1 = y0 + 5,
        a = P3(xw, y0, z0),
        b = P3(xw, y0, z1),
        cc = P3(xw, y1, z1),
        d = P3(xw, y1, z0);
      c.quads.push([[a, b, cc, d], 1]);
      if (s.done === 2) holeLines(c, a, d, cc, b);
      else crackLines(c, a, d, cc, b, i * 2 + j, false, t);
    }
  CQ.push(c);
}

/** daylight at the far end of a hidden path, and the jagged hole in the ground you come up out of */
function queueExits() {
  const c = G.cave;
  if (c) {
    const s = c.s,
      z = s.c0 + s.len,
      dz = z - C.z;
    if (dz > 0 && dz < FAR) {
      const k = Math.round(z / SP),
        pr = prof16(biomeAt(z - 5), k, z),
        ring = pr.map(([x, y]) => cs(X(z) + x * 0.96, Y(z) + y * 0.96, z)),
        glowA = Math.min(1, (FAR - dz) / 120);
      CQ.push({ dz: dz + 0.5, quads: [[ring, glowA]], lines: ring.map((v, j) => [v, ring[(j + 1) % 16], glowA] as Line), nodes: [], fill: s.surf === 'canyon' ? '#fff1d6' : '#e6fbff', col: '#ffffff' });
    }
  }
  const r = G.rise;
  if (r && r.t < 3.4) {
    /* a ragged ring of broken ground around where you came up, a little ahead of where you climbed out */
    const z = r.z + 6,
      dz = z - C.z;
    if (dz < -SP || dz > FAR) return;
    const k = Math.round(z / SP),
      fl = prof16(biomeAt(z), k, z)[0][1] + 0.05,
      cx = X(z),
      cy = Y(z) + fl,
      rim: V3[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2,
        rr = 4.5 + (hsh(i, 7) + 0.5) * 2.2;
      rim.push(cs(cx + Math.cos(a) * rr, cy, z + Math.sin(a) * rr * 1.4));
    }
    const fade = Math.min(1, (3.4 - r.t) / 0.8);
    CQ.push({
      dz: dz + 9,
      quads: [[rim, 1]],
      lines: rim.map((v, j) => [v, rim[(j + 1) % 12], fade] as Line),
      nodes: [],
      fill: '#000000',
      col: r.rock ? ECOL.pu : GUN,
    });
  }
}

/** this frame's paint queue, in camera space, for the VR view */
export const paintQueue = (): readonly QItem[] => CQ;
/** add to this frame's paint queue (the forcefield gates, render/gate.ts) */
export const queue = (q: QItem) => CQ.push(q);

/** build this frame's paint queue */
export function world() {
  CQ.length = near.length = 0;
  queueTrack();
  queueHill();
  queueSecrets();
  queueExits();
  queueFlags();
  queueDeco();
  queuePoles();
  queueGates();
  queueTowers();
  queueRails();
  queueCity();
}

/** the moon over the Dune sea, low over the horizon */
export function moons(hy: number) {
  for (const [b, up, r, lit] of MOONS) {
    const rel = b - C.yaw,
      x = W / 2 + Math.tan(rel) * F,
      y = hy - Math.tan(up) * F,
      R = r * F;
    if (Math.abs(rel) > 1.1) continue;
    const g = ctx.createLinearGradient(x - R * Math.sign(lit), y, x + R * Math.sign(lit), y);
    g.addColorStop(0, '#8a5a34');
    g.addColorStop(0.5 + Math.abs(lit) / 2, '#1c0f08');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#f0c48a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y, R, 0, 6.2832);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.globalAlpha *= 0.55;
    ctx.beginPath();
    for (const [u, v, q] of [[-0.35, -0.2, 0.2], [0.25, 0.35, 0.14], [0.1, -0.5, 0.1]]) circle(x + u * R, y + v * R, q * R);
    ctx.stroke();
    ctx.globalAlpha /= 0.55;
  }
}
function circle(x: number, y: number, r: number) {
  ctx.moveTo(x + r, y);
  ctx.arc(x, y, r, 0, 6.2832);
}
/** horizon hills, seen across the open range */
export function hills() {
  const hy = H / 2 + Math.tan(C.pitch) * F,
    h = G.L.hills,
    p = P();
  ctx.strokeStyle = p[2];
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  let on = false;
  for (let i = 0; i <= 72; i++) {
    let rel = ((i * 5 - 180) * Math.PI) / 180 - C.yaw;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    if (Math.abs(rel) > 1.1) {
      on = false;
      continue;
    }
    const x = W / 2 + Math.tan(rel) * F,
      y = hy - h[i % 72] * 2.2;
    if (on) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
    on = true;
  }
  ctx.stroke();
  if (isDunes(land())) moons(hy);
  if (isMoon(land())) planet(hy);
  ctx.strokeStyle = p[3];
  ctx.beginPath();
  ctx.moveTo(-200, hy);
  ctx.lineTo(W + 200, hy);
  ctx.stroke();
}

/** the sky belongs to whichever open landscape is in view; it fades rather than switching. Tunnels get a haze. */
export function backdrop() {
  const bone = S.pal === 'bone',
    hy = H / 2 + Math.tan(C.pitch) * F;
  let tf = 0,
    tc = 0;
  for (let z = C.z - 10; z < C.z + FAR; z += 10) {
    const m = mixAt(z);
    for (const b of [m.b0, m.b1]) {
      if (['field', 'lake', 'city', 'road', 'bridge'].includes(b) && !tc) tf = 1;
      if (b === 'canyon' && !tf) tc = 1;
    }
    if (tf || tc) break;
  }
  const mh = mixAt(C.z + 30),
    open = (b: Biome) => OPEN_SKY.includes(b),
    th = 1 - ((open(mh.b0) ? 1 - mh.t : 0) + (open(mh.b1) ? mh.t : 0));
  const k = G.sk || (G.sk = { f: tf, c: tc, h: th });
  /* (out in orbit there are only stars) */
  const out = (b: Biome) => (b === 'space' ? 1 : 0),
    st = out(mh.b0) * (1 - mh.t) + out(mh.b1) * mh.t;
  k.s = (k.s ?? st) + (st - (k.s ?? st)) * 0.05;
  const wd = (mh.b0 === 'space' ? 1 - mh.t : 0) + (mh.b1 === 'space' ? mh.t : 0);
  k.w = (k.w ?? wd) + (wd - (k.w ?? wd)) * 0.05;
  if (k.s < 0.005) k.s = 0;
  if (k.s && !rec.on) {
    ctx.fillStyle = '#010208';
    ctx.globalAlpha = k.s;
    ctx.fillRect(-W, -H, W * 3, H * 3);
    ctx.globalAlpha = 1;
    heavens(flatPen(), k.s, k.w);
  }
  k.f += (tf - k.f) * 0.05;
  k.c += (tc - k.c) * 0.05;
  k.h += (th - k.h) * 0.06;
  for (const [b, wt] of [
    ['field', k.f],
    ['canyon', k.c],
  ] as const) {
    if (wt < 0.01) continue;
    ctx.globalAlpha = wt;
    const g = ctx.createLinearGradient(0, hy - 280, 0, hy),
      sk = THM().sky[b];
    g.addColorStop(0, '#000000');
    g.addColorStop(0.7, bone ? '#1b1917' : sk[0]);
    g.addColorStop(1, bone ? '#34302c' : sk[1]);
    ctx.fillStyle = g;
    ctx.fillRect(-320, hy - 280, W + 640, 281);
    const g2 = ctx.createLinearGradient(0, hy, 0, hy + 140);
    g2.addColorStop(0, bone ? '#2a2724' : sk[2]);
    g2.addColorStop(1, '#000000');
    ctx.fillStyle = g2;
    ctx.fillRect(-320, hy, W + 640, 140);
  }
  ctx.globalAlpha = 1;
  if (k.h > 0.01) {
    const v = cs(X(C.z + 180), Y(C.z + 180), C.z + 180);
    if (v[2] < 1) return;
    const x = W / 2 + (v[0] / v[2]) * F,
      y = H / 2 - (v[1] / v[2]) * F,
      g = ctx.createRadialGradient(x, y, 0, x, y, 300);
    g.addColorStop(0, bone ? '#3a3532' : THM().haze[0]);
    g.addColorStop(0.35, bone ? '#161413' : THM().haze[1]);
    g.addColorStop(1, '#00000000');
    ctx.globalAlpha = k.h;
    ctx.fillStyle = g;
    ctx.fillRect(-320, -320, W + 640, H + 640);
    ctx.globalAlpha = 1;
  }
}
tunnelShape(prof16 as Parameters<typeof tunnelShape>[0]);

/** (flat view) the opening you can see down the tunnels ahead, ring by ring: see bore.ts */
const WALLED: Biome[] = ['tube', 'hall', 'cave', 'grot', 'bldg', 'under', 'bay', 'coil', 'works'];
export function boreAhead() {
  bore.list = [];
  bore.on = false;
  if (G.boss || G.cave || G.dive || G.cut || G.fin) return;
  const out: Bore[] = [];
  let open: V2[][] | null = null;
  for (let k = Math.ceil((C.z + 2) / SP); k * SP < C.z + FAR * 1.6; k++) {
    const z = k * SP,
      m = mixAt(z);
    /* (a mouth into open ground stands part of the way through the change: past it there are no walls) */
    if (!WALLED.includes(m.b0) || !WALLED.includes(m.b1)) if ((shutAt(m) ?? 0) < MOUTH) continue;
    const b = WALLED.includes(m.b0) && (m.t < 0.5 || !WALLED.includes(m.b1)) ? m.b0 : m.b1,
      f = b === 'tube' ? forkAt(z) : null,
      u = f ? z - f.zc : 0,
      cx = X(z) - (f?.s && !f.v ? f.s * FD(u) : 0),
      cy = Y(z) - (f?.s && f.v ? f.s * FD(u) : 0),
      wide = f && u <= LC ? ease(Math.min(1, u / 20)) : 0,
      gx = 1 + (f?.v ? 0.5 : 1.4) * wide,
      gy = 1 + (f?.v ? 1.4 : 0.5) * wide,
      /* (a little over, so nothing against the wall is shaved; the Ark's walls have bays in them) */
      over = inArkSector() ? 2.5 : 0.4,
      at = (dx: number, dy: number) =>
        prof16(b, k, z).map(([x, y]) => {
          const r = Math.hypot(x, y) || 1;
          return cs(cx + dx + x * gx * (1 + over / r), cy + dy + y * gy * (1 + over / r), z);
        }),
      ways = f && u > LC ? [-1, 1].map((sd) => at(f.v ? 0 : sd * FD(u), f.v ? sd * FD(u) : 0)) : [at(0, 0)];
    if (ways.some((w) => w.some((c) => c[2] < NEAR))) continue;
    const holes = ways.map((w) => hull(w.map((c): V2 => [W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F])));
    open = open ? open.flatMap((o) => holes.map((h) => shared(o, h))).filter((o) => o.length) : holes;
    out.push({ d: z - C.z, open });
    if (!open.length) break;
  }
  bore.list = out;
  bore.on = out.length > 0;
}
