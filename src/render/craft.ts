/* Your craft, seen from outside: a compact strike fighter built round the two big cannons you see from its cockpit. The game
   never leaves the cockpit, so this is for the enemy guide, where it shows how big everything else is. It's the size of
   the Guard's fighters, which is the size you are when you're flying: about 11 units from wing tip to wing tip. */
import { S as PS } from '../settings';
import type { V3 } from '../types';
import { skin } from './bossGunship';
import { dets, louvres, piping, seams, Solid } from './solid';

const HULL = '#2ee8ff',
  STEEL = '#8fa6b8',
  GOLD = '#ffd23d',
  GLASS = '#c8f6ff';
/** the furthest it reaches from its middle */
export const CRAFT_R = 7;
/** a six-sided slice: z, half width, bottom, top */
const slice = ([z, w, y0, y1]: number[]): V3[] => [[-w * 0.6, y0, z], [w * 0.6, y0, z], [w, y0 + (y1 - y0) * 0.45, z], [w * 0.5, y1, z], [-w * 0.5, y1, z], [-w, y0 + (y1 - y0) * 0.45, z]];

/** at a place in the world, its nose toward -z (turn: radians); t moves its cannons and engines */
export function drawCraft(at: V3, turn: number, t: number, roll = 0, pitch = 0) {
  const c = Math.cos(turn),
    s = Math.sin(turn),
    [cr, sr, cp, sp] = [Math.cos(roll), Math.sin(roll), Math.cos(pitch), Math.sin(pitch)],
    /* (roll to its right and nose up are positive, as seen from behind) */
    m = new Solid((q) => {
      const x = q[0] * cr + q[1] * -sr,
        y0 = q[0] * sr + q[1] * cr,
        y = y0 * cp - q[2] * sp,
        z = y0 * sp + q[2] * cp;
      return [at[0] + x * c - z * s, at[1] + y, at[2] + x * s + z * c];
    });
  /* the hull: a short nose, vents behind the cockpit, two engines */
  skin(m, [[-6.4, 0.12, -0.5, -0.2], [-5, 0.62, -0.7, 0.25], [-3, 0.98, -0.8, 0.55], [0, 1.2, -0.85, 0.75], [2.8, 1.15, -0.75, 0.75], [4.6, 0.9, -0.5, 0.6]].map(slice), HULL, { dark: 0.12, lit: 0.36 }, (i, j) =>
    i === 3 && (j === 2 || j === 4) ? louvres(0.15, 0.85, 0.2, 0.8, 4) : i > 1 && (j === 1 || j === 5) ? dets(piping(0.4), seams(0.5)) : i > 0 ? seams(0.5) : undefined,
  );
  m.block([-0.62, 0.62, -3.7, -0.7], 0.4, [-0.34, 0.34, -2.7, -1], 1.35, GLASS, { dark: 0.2, lit: 0.5, bias: 0.1 }, { left: seams(0.45), right: seams(0.45), back: seams(0.5) });
  m.block([-0.4, 0.4, -0.6, 3.6], 0.7, [-0.2, 0.2, -0.3, 3], 1.15, STEEL, { lit: 0.42, bias: 0.1 }, { top: louvres(0.1, 0.9, 0.1, 0.9, 6) });
  /* the gun under its belly, for the laser, Furnace and Cryo lance: a turret ring, a housing with coils, and one long barrel */
  m.tube([0, -0.7, -1.4], [0, -1.12, -1.4], 0.66, 0.58, 10, STEEL, { lit: 0.42, bias: 0.2 });
  m.block([-0.46, 0.46, -2.3, -0.3], -1.75, [-0.56, 0.56, -2.1, -0.4], -1.1, HULL, { dark: 0.16, lit: 0.46, bias: 0.3 }, { left: louvres(0.15, 0.85, 0.2, 0.8, 4), right: louvres(0.15, 0.85, 0.2, 0.8, 4), front: seams(0.5) });
  m.tube([0, -1.42, -2.2], [0, -1.42, -4.3], 0.24, 0.2, 8, STEEL, { lit: 0.48, bias: 0.3 });
  for (const z of [-2.7, -3.2, -3.7]) m.tube([0, -1.42, z + 0.09], [0, -1.42, z - 0.09], 0.36, 0.36, 8, GOLD, { lit: 0.44, bias: 0.4 });
  m.tube([0, -1.42, -4.3], [0, -1.42, -4.8], 0.34, 0.3, 8, HULL, { lit: 0.5, bias: 0.4 });
  m.glow([0, -1.42, -4.95], 0.55, '#bff8ff', 0.6, 0.6);
  for (const q of [-1, 1]) {
    m.tube([q * 0.8, 0.05, 1.8], [q * 0.8, 0.05, 5], 0.72, 0.6, 8, HULL, { dark: 0.14, lit: 0.4, bias: 0.1 });
    m.tube([q * 0.8, 0.05, 5], [q * 0.8, 0.05, 5.5], 0.6, 0.46, 8, STEEL, { bias: 0.1 });
    m.glow([q * 0.8, 0.05, 5.7], 0.9, '#ff9a3d', 0.6, 0.3);
    /* wings, swept forward and drooping a little, with a cannon under each */
    const sec = (x: number, y: number, z0: number, z1: number, h: number): V3[] => [[q * x, y, z0], [q * x, y + h, z0 + (z1 - z0) * 0.4], [q * x, y, z1], [q * x, y - h, z0 + (z1 - z0) * 0.4]];
    skin(m, [sec(1, 0.1, -0.6, 3.4, 0.24), sec(3.2, -0.05, -0.4, 2.4, 0.18), sec(5.5, -0.3, -1, 0.6, 0.08)], HULL, { dark: 0.13, lit: 0.38 }, (i, j) => (j === 1 ? seams(0.35, 0.7) : i ? undefined : seams(0.5)));
    m.lines([[[q * 5.5, -0.3, -1], [q * 5.5, -0.3, 0.6]]], '#ff4b4b', 2, 1, 0.3);
    /* tail fins, leaning out */
    const fin = (x: number, y: number, z0: number, z1: number): V3[] => [[q * x - 0.07, y, z0], [q * x + 0.07, y, z0], [q * x + 0.07, y, z1], [q * x - 0.07, y, z1]];
    skin(m, [fin(1, 0.4, 2.6, 4.9), fin(1.9, 2.3, 4.3, 5.4)], HULL, { dark: 0.13, lit: 0.4, bias: 0.05 }, (_, j) => (j % 2 ? seams(0.4) : undefined));
    /* the cannon: a housing with an ammunition drum, and six barrels */
    const g = m.sub((p) => [q * 2.5 + p[0], -0.75 + p[1], p[2]]);
    m.block([q * 2.5 - 0.22, q * 2.5 + 0.22, -0.4, 1.4], -0.5, [q * 2.5 - 0.22, q * 2.5 + 0.22, -0.2, 1.4], 0.1, STEEL);
    g.block([-0.62, 0.62, -1.3, 2.4], -0.58, [-0.46, 0.46, -1.1, 2.1], 0.5, HULL, { dark: 0.16, lit: 0.46, bias: 0.15 }, { left: louvres(0.15, 0.85, 0.2, 0.8, 5), right: louvres(0.15, 0.85, 0.2, 0.8, 5), top: seams(0.3, 0.7) });
    g.tube([0, -0.7, 0.4], [0, -0.7, 1.7], 0.5, 0.5, 8, GOLD, { dark: 0.16, lit: 0.42, bias: 0.1 });
    g.tube([0, 0, -1.8], [0, 0, -1.3], 0.52, 0.56, 8, STEEL, { lit: 0.44, bias: 0.2 });
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * 6.2832 + (PS.calm ? 0 : t * 1.2 * q),
        x = Math.cos(a) * 0.33,
        y = Math.sin(a) * 0.33;
      g.tube([x, y, -5.2], [x, y, -1.7], 0.11, 0.13, 5, STEEL, { lit: 0.5, bias: 0.2 });
    }
    for (const z of [-2.8, -4.7]) g.tube([0, 0, z - 0.16], [0, 0, z + 0.16], 0.54, 0.54, 8, z < -4 ? GOLD : HULL, { lit: 0.44, bias: 0.3 });
  }
  m.paint();
}
