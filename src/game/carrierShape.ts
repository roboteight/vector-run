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
export function makeCarrier(pp: V3, yaw: number, lvl: number): Carrier {
  const nGat = Math.min(GAT_AT.length, 4 + Math.floor(lvl / 2)),
    hp = 16 + lvl * 4;
  const guns: CarrierGun[] = [
    ...GAT_AT.slice(0, nGat).map(
      (s): CarrierGun => ({ cg: 1, kind: 'gat', l: gunPlace(s), hp, max: hp, fire: 2 + Math.random() * 2, yw: 0, hit: 0, sx: null }),
    ),
    { cg: 1, kind: 'msl', l: [0, -cvAt(8)[1] + 0.5, 8], hp: hp * 1.6, max: hp * 1.6, fire: 5, yw: 0, hit: 0, sx: null },
  ];
  return { ph: 'portal', t: 0, p: [...pp], pp, yaw, lvl, guns, em: 0, portal: 0, launchT: 3, tube: 0, tf: CV_TUBES.map(() => 0) };
}


/** the carrier that has the firing key: no guns of its own, and nothing left to launch */
export const makeThief = (pp: V3, yaw: number): Carrier => ({ ...makeCarrier(pp, yaw, 1), thief: 1, ph: 'pull', em: 1, guns: [], puffs: [] });
