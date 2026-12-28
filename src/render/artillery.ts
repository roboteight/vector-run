/* The friendly guns, the Sledges, and their shells: tracked hulls in the Guard's cyan, a boxy turret and one long barrel that
   swings to whatever you've marked. Where they go and what they do is in game/artillery.ts. */
import { gunAt, shellAt } from '../game/artillery';
import { dX } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import { drawSledge } from './sledge';
import { Solid } from './solid';

const COL = '#5fd9f2',
  TRIM = '#eafcff';

export function drawArtillery() {
  const a = G.art;
  if (!a) return;
  for (const g of a.guns) {
    if (g.z < G.z + 1) continue;
    /* (nose down on a slope: the ground a little way behind it and ahead) */
    const slope = (gunAt({ ...g, z: g.z + 4 })[1] - gunAt({ ...g, z: g.z - 4 })[1]) / 8;
    drawSledge(gunAt(g), Math.atan(dX(g.z)), g, S.calm ? 0 : a.t * 3, slope);
  }
  for (const s of a.shells) {
    if (s.t < 0 || s.done) continue;
    const m = new Solid((p) => p),
      pts = [0, 0.05, 0.1, 0.15, 0.2].map((d) => shellAt(s, s.t - d));
    m.lines([pts.slice(0, 3)], TRIM, 2.4, 0.95);
    m.lines([pts.slice(2)], COL, 1.4, 0.5);
    m.glow(pts[0], 1.6, '#ffc65c', 0.7);
    m.paint();
  }
}
