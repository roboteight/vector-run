/* The enemy's aircraft carrier in the fight on the ocean (game/flattop.ts): the ship from boats.ts, afloat where the fight has it, going under as it
   sinks, and its guns: Gatling mounts and missile launchers on ledges under the edge of its flight deck, and two great twin cannons up on it. */
import { cvWorld, FLAT_GUNS } from '../game/carrierShape';
import { S, shade } from '../settings';
import type { Carrier, V3 } from '../types';
import { BOATS, boatAtSea, deckNow } from './boats';
import { C } from './camera';
import { rec } from './record';
import { dets, louvres, seams, Solid, type Look } from './solid';

const STEEL = '#b4c6d8',
  GUN = '#ffd21a',
  STRUCK = '#ff7a1a',
  TAU = Math.PI * 2;
type Mount = { kind: string; l: V3; yw: number; hit?: number; mf?: number; fire?: number; gone?: unknown };

/** its guns, in its own frame. What's been shot off leaves its scorched mounting behind */
export function drawFlatGuns(m: Solid, guns: Mount[], col = GUN, hull = BOATS.flattop.col) {
  for (const g of guns) {
    const [x, y, z] = g.l,
      s = Math.sign(x),
      on = g.kind === 'can',
      c = (g.hit ?? 0) > 0 ? STRUCK : col,
      o: Look = { dark: 0.14, lit: 0.46, lw: 1, bias: 2.4 };
    /* the ledge it stands on, on a platform that grows out of the hull (solid: thin braces look like stray sticks from the side) */
    if (!on) {
      m.block([x - 4.4, x + 4.4, z - 5, z + 5], y - 1, [x - 4.4, x + 4.4, z - 5, z + 5], y - 0.2, STEEL, { dark: 0.1, lit: 0.36, bias: 1 }, { top: louvres(0.1, 0.9, 0.1, 0.9, 2) });
      const r = (a: number, b: number): [number, number] => (a < b ? [a, b] : [b, a]),
        far = Math.abs(x) > 30;
      m.block([...r(s * (far ? 24 : 11), s * (far ? 28 : 14)), z - 3, z + 3], y - 7.5, [...r(s * (far ? 24 : 11), x + s * 4), z - 4.8, z + 4.8], y - 1, hull, { dark: 0.16, lit: 0.36, bias: 0.7 });
    }
    if (g.gone) {
      m.tube([x, y - 0.2, z], [x, y + 0.8, z], on ? 5 : 3, on ? 4.2 : 2.4, 9, STEEL, { dark: 0.04, lit: 0.12, bias: 2 });
      continue;
    }
    const cy = Math.cos(g.yw),
      sy = Math.sin(g.yw),
      q = m.sub((p) => [x + p[0] * cy + p[2] * sy, y + p[1], z - p[0] * sy + p[2] * cy], (g.hit ?? 0) > 0);
    if (g.kind === 'gat') {
      /* a drum, a domed radar on top, and a cluster of barrels */
      q.tube([0, -0.2, 0], [0, 1.2, 0], 3, 2.6, 10, STEEL, o);
      q.block([-1.9, 1.9, -2.2, 2], 1.2, [-1.5, 1.5, -1.8, 1.6], 4.6, c, o, { left: louvres(0.2, 0.8, 0.2, 0.7, 3), right: louvres(0.2, 0.8, 0.2, 0.7, 3), back: seams(0.5) });
      q.tube([0, 4.6, 0], [0, 6.4, 0], 1.5, 0.7, 9, '#ffffff', { ...o, lit: 0.36 });
      q.tube([0, 3, 1.4], [0, 3.2, 4], 1, 0.9, 8, STEEL, o);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        q.tube([Math.cos(a) * 0.55, 3.2 + Math.sin(a) * 0.55, 3.6], [Math.cos(a) * 0.55, 3.5 + Math.sin(a) * 0.55, 8.4], 0.24, 0.22, 5, c, o);
      }
      q.tube([0, 3.45, 7.2], [0, 3.5, 7.8], 0.95, 0.95, 8, STEEL, o);
      if (g.mf) q.glow([0, 3.6, 9.2], 7, '#ffe14d', Math.min(1, g.mf / 0.15), 6);
    } else if (g.kind === 'msl') {
      /* eight tubes in a box, tipped up on its yoke */
      q.tube([0, -0.2, 0], [0, 1.4, 0], 3.2, 2.6, 10, STEEL, o);
      for (const e of [-1, 1]) q.block([e * 3.5 - 0.5, e * 3.5 + 0.5, -1.4, 1.4], 1.2, [e * 3.5 - 0.5, e * 3.5 + 0.5, -0.7, 0.7], 5.2, STEEL, o);
      const a = 0.42,
        b = q.sub(([u, v, w]) => [u, 4.4 + v * Math.cos(a) + w * Math.sin(a), w * Math.cos(a) - v * Math.sin(a)]);
      b.block([-2.9, 2.9, -3.6, 4], -1.9, [-2.9, 2.9, -3.6, 4], 1.9, c, o, { left: dets(seams(0.33, 0.66)), right: dets(seams(0.33, 0.66)), top: seams(0.25, 0.5, 0.75) });
      for (const u of [-2.1, -0.7, 0.7, 2.1]) for (const v of [-0.9, 0.9]) b.tube([u, v, 3.8], [u, v, 4.5], 0.6, 0.6, 7, '#ff5a3d', { ...o, bias: 3 });
      if (g.mf) b.glow([0, 0, 5.4], 11, '#ff7a1a', Math.min(1, g.mf / 0.3), 6);
    } else {
      /* a great twin cannon in a wedge of armour, its muzzles glowing as it gets ready to fire */
      q.tube([0, -0.2, 0], [0, 1.4, 0], 5, 4.6, 12, STEEL, o);
      q.block([-4.4, 4.4, -5.2, 4.6], 1.2, [-3, 3, -4, 1.6], 5.6, c, o, { left: dets(seams(0.4, 0.75), louvres(0.1, 0.35, 0.2, 0.7, 3)), right: dets(seams(0.4, 0.75), louvres(0.1, 0.35, 0.2, 0.7, 3)), top: seams(0.33, 0.66), back: louvres(0.2, 0.8, 0.2, 0.7, 4) });
      q.block([-1, 1, -3.4, -1], 5.6, [-0.7, 0.7, -3, -1.4], 7, STEEL, o);
      const up = Math.max(0, 1 - (g.fire ?? 9) / 0.9);
      for (const e of [-1, 1]) {
        q.tube([e * 1.7, 3.4, 2.4], [e * 1.7, 3.9, 8], 1.05, 0.85, 8, STEEL, o);
        q.tube([e * 1.7, 3.9, 8], [e * 1.7, 4.5, 14.4], 0.7, 0.6, 8, c, o);
        q.tube([e * 1.7, 4.4, 13.4], [e * 1.7, 4.55, 15.2], 1, 1, 8, STEEL, o);
        if (up > 0) q.glow([e * 1.7, 4.6, 15.6], 3 + up * 4, '#ff5a3d', up * 0.9, 6);
        if (g.mf) q.glow([e * 1.7, 4.6, 16.4], 11, '#ffe14d', Math.min(1, g.mf / 0.2), 7);
      }
    }
  }
}
/** at rest, for the enemy viewer and the ships out on the horizon: each sweeping slowly round its own side */
export const restingGuns = (t: number): Mount[] =>
  FLAT_GUNS.map((g, i) => ({ ...g, yw: (g.kind === 'can' ? (g.l[2] > 0 ? 0 : Math.PI) : Math.sign(g.l[0]) * 1.4) + Math.sin(t * 0.5 + i * 1.7) * 0.35 }));

/** the ship itself. Whatever's under the water is hidden by it: as it goes down, the sea closes over it */
export function drawFlatShip(cv: Carrier, t: number) {
  const d = Math.hypot(cv.p[0] - C.x, cv.p[2] - C.z),
    down = cv.ph === 'crash' || cv.ph === 'down',
    sea = cv.pp[1],
    at = (p: V3): V3 => {
      const q = cvWorld(cv, p);
      return down ? [q[0], Math.max(q[1], sea - 0.3), q[2]] : q;
    },
    /* (out of the haze as you come up to it) */
    k = Math.max(0.25, Math.min(1, (760 - d) / 220)) * (down ? 0.75 : 1);
  deckNow.out = cv.deck ?? null;
  boatAtSea('flattop', shade(BOATS.flattop.col, k), rec.on || d < 210 ? 2 : d < 380 ? 1 : 0, t, 'foe', at, () => 0, 1, !!cv.hull && cv.hull.hit > 0, 0, true);
  deckNow.out = null;
  const m = new Solid(at, false, Math.max(0.35, k), undefined, 0.3);
  m.size = 1.1;
  /* (on the rail, the guns on your side are enemies of their own: they draw themselves) */
  drawFlatGuns(m, cv.guns, GUN, shade(BOATS.flattop.col, k));
  /* the catapults flash as something leaves them, and its open hangars burn once its guns are gone */
  cv.tf.forEach((f, i) => f > 0 && m.glow([[3.4, 20, 90], [10, 20, 84], [-22, 20, 30]][i] as V3, 12, '#ffd0a0', f / 0.6, 6));
  if (cv.ph === 'pull') for (const s of [-1, 1]) for (const z of [-44, 0, 40]) m.glow([s * 15, 9, z], 9, '#ff7a1a', S.calm ? 0.6 : 0.5 + 0.2 * Math.sin(t * 5 + z), 4);
  m.paint();
}
