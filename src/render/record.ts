/* Recording mode for the 2D renderer: instead of stroking lines on the canvas, the enemy and boss drawing code
   hands over its shapes in camera space (x right, y up, z forward), so the Three.js look can rebuild exactly the
   same models, in exactly the same poses, as solid crystals with neon edges. */
import type { V3 } from '../types';
import type { Placed } from './globe';

export interface Part {
  /** vertices in camera space, and pairs of indices into them */
  v: V3[];
  e: number[];
  col: string;
  /** relative line weight (the 2D line width) */
  lw: number;
  /** how brightly its lines are drawn (otherwise worked out from lw) */
  k?: number;
  /** a closed shape that gets a solid crystal body; otherwise lines only (rings, necks, tentacles) */
  solid: boolean;
  /** drawn without the glow round its lines, so close-packed lines don't burn out to white */
  quiet?: 1;
  /** a boss's laser: never dimmed or left without its glow, as the rest of a boss is */
  beam?: 1;
  /** flashing from a hit */
  hot?: boolean;
  /** a glowing tube instead of lines: radius in world units (worm, dragon and eel bodies) */
  tube?: number;
  /** solid coloured faces, as lists of vertex indices (a boss's armour blocks and open core, the parts you
      shoot); their colour (already shaded), and how far it flashes to white from a hit, 0 to 1 */
  faces?: number[][];
  fill?: string;
  flash?: number;
  /** a glowing heart at this point, with this radius */
  core?: { at: V3; r: number };
  /** (headset) a whole world, put in place rather than drawn */
  world?: Placed;
}

export const rec = {
  on: false,
  /** (the boss viewer) every detail, however far off it is */
  full: false,
  /** (headset, a boss in the open) keep what's beside and behind the craft too: you can turn your head to it */
  all: false,
  parts: [] as Part[],
  /** the ones that make up the boss, so its meter can go over it */
  boss: [] as Part[],
  /** the camera-space vertices of the last projected boss mesh, for the stroke that follows */
  last: null as V3[] | null,
};

export function startRecording() {
  rec.on = true;
  rec.parts = [];
  rec.boss = [];
  rec.last = null;
}
export function stopRecording(): Part[] {
  rec.on = rec.all = false;
  rec.last = null;
  return rec.parts;
}
/** a polyline as a part: consecutive points joined */
export function polyPart(pts: V3[], col: string, lw: number, extra: Partial<Part> = {}): Part {
  const e: number[] = [];
  for (let i = 1; i < pts.length; i++) e.push(i - 1, i);
  return { v: pts, e, col, lw, solid: false, ...extra };
}
