/* The armoured train's railway, drawn into the landscape's paint queue. */
import { FAR, SP } from '../config';
import { BED } from '../game/trainShape';
import { railX } from '../level/rail';
import { Y } from '../level/track';
import { G } from '../state';
import { C, cs } from './camera';
import { queue, type Line } from './world';

/** the railway: two rails on sleepers over a gravel bed, all along the stretch */
export function queueRails() {
  const r = G.L.train;
  if (!r) return;
  const k0 = Math.floor(Math.max(r.z - 150, C.z - 4) / SP),
    k1 = Math.floor(Math.min(r.open, C.z + FAR) / SP);
  for (let k = k0; k <= k1; k++) {
    const z = k * SP,
      at = (x: number, y: number, q: number) => cs(railX(q) + x, Y(q) + y, q),
      lines: Line[] = [],
      dz = z - C.z;
    for (const s of [-1, 1]) {
      lines.push([at(s * 2.3, BED, z), at(s * 2.3, BED, z + SP), 1]);
      lines.push([at(s * 3.9, -4.98, z), at(s * 3.9, -4.98, z + SP), 0.4]);
    }
    if (dz < 150) for (let q = 0; q < SP; q += 2.5) lines.push([at(-3.2, BED - 0.15, z + q), at(3.2, BED - 0.15, z + q), 0.55]);
    queue({ dz: dz + SP / 2 - 0.5, quads: [], lines, nodes: [], col: '#d9b38a' });
  }
}
