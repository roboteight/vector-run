/* The enemy carrier's shape: its hull, launch tubes and guns, and where they are in the world. Shared by the fight
   (game/carrier.ts), the drawing (render/carrier.ts) and the enemy viewer, so it must not import anything that needs the
   game's page. */
import type { Carrier, CarrierGun, V3 } from '../types';

/** its hull, as rings along its length: [z (toward its nose), half width, half height, middle height] */
export const CV_RINGS: [number, number, number, number][] = [
  [-64, 5, 4.5, 3],
  [-57, 14, 11, 2],
  [-46, 22, 16, 0],
  [-32, 25, 19, -1],
  [-19, 21, 17, 0],
  [-5, 27, 21, 1],
  [12, 30, 23, 1],
  [28, 26, 20, 0],
  [42, 20, 16, 1],
  [53, 13, 11, 2],
  [61, 5, 5, 2.5],
];
/** its half width and half height at z (for putting things on its skin) */
export function cvAt(z: number): [number, number, number] {
  for (let i = 0; i < CV_RINGS.length - 1; i++) {
    const a = CV_RINGS[i],
      c = CV_RINGS[i + 1];
    if (z >= a[0] && z <= c[0]) {
      const u = (z - a[0]) / (c[0] - a[0]);
      return [a[1] + (c[1] - a[1]) * u, a[2] + (c[2] - a[2]) * u, a[3] + (c[3] - a[3]) * u];
    }
  }
  return [4, 4, 2];
}
/** its launch tubes: along each flank, angled out and a little down, wide enough for a fighter: where each is
    rooted on the hull, and its mouth */
export const CV_TUBES: { root: V3; mouth: V3; r: number }[] = [-14, 4, 22].flatMap((z) =>
  [-1, 1].map((s) => {
    const [hw, , yc] = cvAt(z);
    return { root: [s * (hw - 3), yc - 5, z] as V3, mouth: [s * (hw + 15), yc - 11, z + 4] as V3, r: 5.5 };
  }),
);
/** where its guns go, in the order they're added as it gets tougher: gatling turrets round its middle and on
    top, and the heat-seeker turret underneath */
const GAT_AT: V3[] = [
  [-1, 0, -32],
  [1, 0, -32],
  [-1, 0, 28],
  [1, 0, 28],
  [0, 1, 12],
  [-1, 0, -5],
  [1, 0, -5],
  [0, 1, -32],
];
function gunPlace(s: V3): V3 {
  const [hw, hh, yc] = cvAt(s[2]);
  return s[1] ? [0, yc + hh + 1.5, s[2]] : [s[0] * (hw + 1.2), yc + 3, s[2]];
}

/** the aircraft carrier's flight deck: how high it is over the water, and half its width along its length */
export const DECK = 17.6;
const DECK_W: [number, number][] = [[-101, 12], [-84, 20], [-46, 26], [26, 25], [48, 19], [84, 12.5], [103, 7]];
export function deckAt(z: number): number {
  for (let i = 0; i < DECK_W.length - 1; i++) {
    const [a, w] = DECK_W[i],
      [b, u] = DECK_W[i + 1];
    if (z >= a && z <= b) return w + ((u - w) * (z - a)) / (b - a);
  }
  return 5;
}
/** half its width, half its height and its middle height at z, whichever kind it is */
export const skinAt = (c: Carrier, z: number): [number, number, number] => (c.flat ? [deckAt(z), 9, 9] : cvAt(z));
/** the aircraft carrier's guns, and where fighters leave its deck: down either catapult or off the angled strip */
export const FLAT_GUNS: { kind: 'gat' | 'msl' | 'can'; l: V3 }[] = [
  { kind: 'gat', l: [20, 16.6, 72] },
  { kind: 'gat', l: [-20, 16.6, 72] },
  { kind: 'gat', l: [26, 16.6, -78] },
  { kind: 'gat', l: [-26, 16.6, -78] },
  { kind: 'msl', l: [27.5, 16.6, 2] },
  { kind: 'msl', l: [-35.5, 16.6, -14] },
  { kind: 'can', l: [13.5, 17.9, 50] },
  { kind: 'can', l: [13, 17.9, -54] },
];
/** the planes parked on its deck, where each stands and the way it points: clear of the islands, the cannons and the catapults */
export const DECK_PLANES: { k: 'rook' | 'raider' | 'drone'; x: number; z: number; yaw: number }[] = [
  { k: 'rook', x: 7, z: -82, yaw: -0.25 },
  { k: 'raider', x: -21, z: -52, yaw: 0.7 },
  { k: 'drone', x: -21, z: -35, yaw: 0.7 },
  { k: 'raider', x: -21, z: -18, yaw: 0.7 },
  { k: 'drone', x: -21, z: -1, yaw: 0.7 },
  { k: 'raider', x: -20, z: 16, yaw: 0.7 },
  { k: 'drone', x: -14, z: 34, yaw: 0.6 },
  { k: 'rook', x: 0, z: 74, yaw: 0 },
];
const CATS: { root: V3; mouth: V3 }[] = [
  { root: [3.4, 19.5, 30], mouth: [3.4, 22, 106] },
  { root: [10, 19.5, 30], mouth: [6.6, 22, 100] },
  { root: [-8, 19.5, -60], mouth: [-24, 22, 36] },
];
export const tubesOf = (c: Carrier): { root: V3; mouth: V3 }[] => (c.flat ? CATS : CV_TUBES);
/** the aircraft carrier afloat at p, its bow the way of yaw */
export function makeFlat(p: V3, yaw: number, lvl: number): Carrier {
  const hp = 16 + lvl * 4;
  return {
    flat: 1, ph: 'emerge', t: 0, p: [...p], pp: [...p], yaw, lvl, em: 1, portal: 0, launchT: 2.5, tube: 0, tf: CATS.map(() => 0), deck: DECK_PLANES.map(({ k }) => ({ k, out: 0 })),
    guns: FLAT_GUNS.map(({ kind, l }): CarrierGun => {
      const h = hp * (kind === 'can' ? 1.8 : kind === 'msl' ? 1.4 : 1);
      return { cg: 1, kind, l: [...l], hp: h, max: h, fire: 2 + Math.random() * 3, yw: Math.sign(l[0]) * 1.4, hit: 0, sx: null };
    }),
  };
}

/** a carrier's world point from its own frame (x across, y up, z toward its nose) */
export function cvWorld(c: Carrier, p: V3): V3 {
  const k = 0.12 + 0.88 * c.em,
    cy = Math.cos(c.yaw),
    sy = Math.sin(c.yaw),
    /* (shot down, it leans over and tips nose-down) */
    li = c.list ?? 0,
    ti = c.tilt ?? 0,
    lx = p[0] * Math.cos(li) - p[1] * Math.sin(li),
    ly = p[1] * Math.cos(li) + p[0] * Math.sin(li),
    x = lx * k,
    y = (ly * Math.cos(ti) - p[2] * Math.sin(ti)) * k,
    z = (p[2] * Math.cos(ti) + ly * Math.sin(ti)) * k;
  return [c.p[0] + x * cy + z * sy, c.p[1] + y, c.p[2] - x * sy + z * cy];
}

/** a carrier of a given strength (0 to 8) about to come through its portal at pp, nose the way of yaw */
export function makeCarrier(pp: V3, yaw: number, lvl: number, kind?: Carrier['kind']): Carrier {
  const nGat = kind === 'guns' ? GAT_AT.length : Math.min(GAT_AT.length, kind === 'swarm' ? 4 : 4 + Math.floor(lvl / 2)),
    hp = 16 + lvl * 4;
  const guns: CarrierGun[] = [
    ...GAT_AT.slice(0, nGat).map(
      (s): CarrierGun => ({ cg: 1, kind: 'gat', l: gunPlace(s), hp, max: hp, fire: 2 + Math.random() * 2, yw: 0, hit: 0, sx: null }),
    ),
    { cg: 1, kind: 'msl', l: [0, -cvAt(8)[1] + 0.5, 8], hp: hp * 1.6, max: hp * 1.6, fire: 5, yw: 0, hit: 0, sx: null },
  ];
  return { ph: 'portal', t: 0, p: [...pp], pp, yaw, lvl, kind, guns, em: 0, portal: 0, launchT: 3, tube: 0, tf: CV_TUBES.map(() => 0) };
}


/** the carrier that has the firing key: no guns of its own, and nothing left to launch */
export const makeThief = (pp: V3, yaw: number): Carrier => ({ ...makeCarrier(pp, yaw, 1), thief: 1, ph: 'pull', em: 1, guns: [], puffs: [] });

/** can it see you past the carrier, and you it? */
export function past(c: Carrier, from: V3, to: V3) {
  const co = Math.cos(c.yaw),
    si = Math.sin(c.yaw);
  for (let i = 1; i < 12; i++) {
    const u = i / 12,
      dx = from[0] + (to[0] - from[0]) * u - c.p[0],
      dz = from[2] + (to[2] - from[2]) * u - c.p[2],
      y = from[1] + (to[1] - from[1]) * u - c.p[1];
    if (y < 17 && Math.abs(dx * co - dz * si) < 22 && Math.abs(dx * si + dz * co) < 92) return false;
  }
  return true;
}
/** one of its escort ships going under: how long it takes, and how far it's gone, 0 to 1 */
export const SINKS = 7;
export const sunk = (g: CarrierGun) => Math.min(1, (g.sh!.dead ?? 0) / SINKS);
