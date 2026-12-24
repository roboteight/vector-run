/* The suspension bridge: a road deck far above open water, stepped towers you fly between, and the two great cables that swing down past you and up
   again, with a rope to the deck every few yards. It goes into the landscape's paint queue, so the headset draws it too. */
import { FAR } from '../config';
import { X, Y } from '../level/track';
import { floor } from '../game/groundShape';
import { CABLE, cableAt, DECK, spanOf, TOP } from '../game/span';
import { S } from '../settings';
import { G } from '../state';
import type { Enemy, V3 } from '../types';
import { C, cs } from './camera';
import { drawGround } from './ground';
import { queue, type QItem } from './world';

const RED = '#ff6a3a',
  PALE = '#ffb28f',
  STEP = 10,
  SEA = -50;
const bone = () => S.pal === 'bone';

export function queueBridge() {
  const b = G.L.convoy?.br;
  if (!b || b.z0 - 80 > C.z + FAR || b.z1 + 80 < C.z) return;
  const n = Math.max(2, Math.round((b.z1 - b.z0) / 290)),
    span = spanOf(b),
    red = bone() ? '#e8dccb' : RED,
    pale = bone() ? '#ffffff' : PALE,
    at = (x: number, y: number, z: number): V3 => cs(X(z) + x, Y(z) + y, z),
    /** how high the cable is: at the top over each tower, and down to the deck half-way to the next */
    cable = (z: number) => cableAt(b, z),
    on = (z: number) => z >= b.z0 && z <= b.z1;
  for (let z = Math.max(b.z0 - 70, Math.floor(C.z / STEP) * STEP); z < Math.min(C.z + FAR, b.z1 + 70); z += STEP) {
    const w = z + STEP,
      dz = z + STEP / 2 - C.z,
      y0 = floor(z) + 0.1,
      y1 = floor(w) + 0.1,
      q: QItem = { dz: dz - 0.1, quads: [[[at(-DECK, y0, z), at(DECK, y0, z), at(DECK, y1, w), at(-DECK, y1, w)], 1]], lines: [], nodes: [], fill: '#0a0b10', col: bone() ? '#d8d0c4' : '#8fa6c8' };
    /* lanes: a double line down the middle, dashes either side */
    for (const x of [-0.35, 0.35]) q.lines.push([at(x, y0, z), at(x, y1, w), 0.9]);
    for (const x of [-6.6, 6.6]) q.lines.push([at(x, y0, z + 1), at(x, y0 + (y1 - y0) * 0.6, z + 6), 0.6]);
    if (dz < 90) q.lines.push([at(-DECK, y0, z), at(DECK, y0, z), 0.18]);
    queue(q);
    const r: QItem = { dz: dz - 0.2, quads: [], lines: [], nodes: [], col: red };
    for (const x of [-DECK, DECK]) {
      /* kerb and handrail */
      r.lines.push([at(x, y0, z), at(x, y1, w), 1], [at(x, y0 + 1.5, z), at(x, y1 + 1.5, w), 0.9]);
      if (dz < 170) r.lines.push([at(x, y0, z), at(x, y0 + 1.5, z), 0.7], [at(x, y0, z + 5), at(x, y0 + 1.5, z + 5), 0.5]);
      /* the stiffening truss hanging under each side */
      if (on(z) && on(w) && dz < 200) r.lines.push([at(x, y0 - 5, z), at(x, y1 - 5, w), 0.8], [at(x, y0, z), at(x, y1 - 5, w), 0.6], [at(x, y0 - 5, z), at(x, y1, w), 0.6], [at(x, y0, z), at(x, y0 - 5, z), 0.6]);
    }
    if (on(z) && on(w))
      for (const x of [-CABLE, CABLE]) {
        /* the main cable, a double line, and its ropes down to the deck */
        const c0 = cable(z),
          c1 = cable(w);
        r.lines.push([at(x, c0, z), at(x, c1, w), 1], [at(x, c0 - 0.8, z), at(x, c1 - 0.8, w), 0.8]);
        if (dz < 230) r.lines.push([at(x, c0 - 0.8, z), at(Math.sign(x) * DECK, y0, z), 0.55]);
        if (dz < 160 && Math.round(z / STEP) % 2 === 0) r.nodes.push(at(x, c0, z));
      }
    queue(r);
  }
  for (let i = 0; i < n; i++) {
    const z = b.z0 + span * (i + 0.5),
      dz = z - C.z;
    if (dz < -12 || dz > FAR) continue;
    tower(z, dz, at, red, pale);
  }
}
function tower(z: number, dz: number, at: (x: number, y: number, z: number) => V3, red: string, pale: string) {
  /* each leg steps in as it climbs: [from, to, inner edge, outer edge, half its depth] */
  const LEG = [[SEA, -19, 13.6, 21, 4.6], [-19, 8, 14, 19.6, 3.8], [8, 28, 14, 18.8, 3.3], [28, TOP, 14, 18, 2.8]],
    /* and the struts across, above the road and below it */
    BEAM = [[-24, -19.5, 3.4], [15, 19, 2.8], [29, 32.4, 2.5], [41.5, TOP - 1, 2.3]],
    fill = '#1d0b06',
    face = (p: V3[], z0: number, lines: V3[][] = []) => {
      const c = p.map((v) => at(...v));
      queue({ dz: z0, quads: [[c, 1]], lines: [...c.map((v, i): [V3, V3, number] => [v, c[(i + 1) % c.length], 1]), ...lines.map(([u, v]): [V3, V3, number] => [at(...u), at(...v), 0.55])], nodes: [], fill, col: red });
    };
  for (const [y0, y1, d] of BEAM) {
    face([[-14, y0, z - d], [14, y0, z - d], [14, y1, z - d], [-14, y1, z - d]], dz - d, Array.from({ length: 9 }, (_, i): V3[] => [[-11.2 + i * 2.8, y0, z - d], [-11.2 + i * 2.8, y1, z - d]]));
    /* the side you see from the rail: underneath it above you, on top of it below */
    const y = y0 > 0 ? y0 : y1;
    face([[-14, y, z - d], [14, y, z - d], [14, y, z + d], [-14, y, z + d]], dz + 0.1);
    /* braced corners */
    if (y0 > 0) queue({ dz: dz - d - 0.1, quads: [], lines: [-1, 1].flatMap((s): [V3, V3, number][] => [[at(s * 14, y0 - 4.5, z - d), at(s * 9.5, y0, z - d), 1], [at(s * 14, y0 - 3, z - d), at(s * 11, y0, z - d), 0.6]]), nodes: [], col: pale });
  }
  for (const s of [-1, 1])
    for (const [y0, y1, a, b, d] of LEG) {
      const h = (y1 - y0) / 3;
      face([[s * a, y0, z - d], [s * b, y0, z - d], [s * b, y1, z - d], [s * a, y1, z - d]], dz - d, [...[0.33, 0.67].map((k): V3[] => [[s * (a + (b - a) * k), y0, z - d], [s * (a + (b - a) * k), y1, z - d]]), ...[1, 2].map((k): V3[] => [[s * a, y0 + h * k, z - d], [s * b, y0 + h * k, z - d]])]);
      face([[s * a, y0, z - d], [s * a, y0, z + d], [s * a, y1, z + d], [s * a, y1, z - d]], dz + 0.05, [[[s * a, y0, z], [s * a, y1, z]]]);
    }
  /* a red lamp on each peak */
  queue({ dz: dz - 5, quads: [], lines: [-1, 1].map((s): [V3, V3, number] => [at(s * 16, TOP, z), at(s * 16, TOP + 4, z), 1]), nodes: S.calm || Math.sin(performance.now() / 400) > -0.3 ? [at(-16, TOP + 4, z), at(16, TOP + 4, z)] : [], col: '#ff3b4d' });
}

/** the convoy you're escorting, far to near */
export function drawEscort() {
  const e = G.esc;
  if (!e || (G.af && G.af.ph !== 'offer')) return;
  for (const u of [...e.units].sort((a, b) => b.z - a.z)) {
    if (u.gone || u.z < C.z + 4 || u.z > C.z + 260) continue;
    const o = { type: u.type, z: u.z, ox: u.x, oy: 0, t: u.t, hit: 0, gv: { yw: 0 } } as unknown as Enemy;
    drawGround(o, undefined, true);
  }
}
