/* Three.js enemies: each wireframe mesh from meshes.ts becomes a dark faceted crystal (one convex hull per
   connected part, so spikes stay spikes) with thick neon edges, white-hot vertex points and a glowing core.
   Poses use exactly the same angles as the 2D renderer, so both looks move the same way.
   Coordinates are the game's camera space (x right, y up, z forward); the stage mirrors z for Three.js. */
import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { ECOL } from '../config';
import { MESH, SPIN, WHEAD, type Mesh } from '../render/meshes';

export type Kind3 = 'grub' | 'wisp' | 'imp' | 'orb' | 'worm' | 'whead';

/** split a mesh into its connected parts (the body and each spike) */
export function parts(m: Mesh): number[][] {
  const n = m.v.length,
    up = Array.from({ length: n }, (_, i) => i),
    root = (i: number): number => (up[i] === i ? i : (up[i] = root(up[i])));
  for (let i = 0; i < m.e.length; i += 2) up[root(m.e[i])] = root(m.e[i + 1]);
  const g = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const r = root(i);
    g.set(r, [...(g.get(r) ?? []), i]);
  }
  return [...g.values()];
}

/** every line material needs the drawing size to work out its pixel width */
const LINES = new Set<LineMaterial>();
/** register a line material made elsewhere, so it gets the drawing size too */
export const trackLine = (m: LineMaterial) => LINES.add(m);
export function setLineResolution(w: number, h: number) {
  for (const m of LINES) m.resolution.set(w, h);
}

export interface Model {
  group: THREE.Group;
  kind: Kind3;
  body: THREE.MeshStandardMaterial;
  edge: LineMaterial;
  core: THREE.Mesh;
  col: THREE.Color;
}

const coreGeo = new THREE.IcosahedronGeometry(1, 1);

export function makeModel(kind: Kind3): Model {
  const m = kind === 'whead' ? WHEAD : MESH[kind],
    hex = ECOL[kind === 'whead' ? 'worm' : kind],
    col = new THREE.Color(hex),
    group = new THREE.Group();
  /* the crystal: dark and glassy, tinted by the enemy's colour, lit mostly by its own glow */
  const body = new THREE.MeshStandardMaterial({
    color: col.clone().multiplyScalar(0.16),
    emissive: col.clone().multiplyScalar(0.12),
    metalness: 0.3,
    roughness: 0.45,
    flatShading: true,
    transparent: true,
    opacity: 0.92,
  });
  for (const p of parts(m)) {
    if (p.length < 4) continue;
    const g = new ConvexGeometry(p.map((i) => new THREE.Vector3(...m.v[i])));
    group.add(new THREE.Mesh(g, body));
  }
  /* neon edges, a little proud of the surface so they never z-fight with it */
  const pos: number[] = [];
  for (let i = 0; i < m.e.length; i += 2)
    for (const j of [m.e[i], m.e[i + 1]]) pos.push(...m.v[j].map((c) => c * 1.004));
  const lg = new LineSegmentsGeometry().setPositions(pos),
    edge = new LineMaterial({
      color: col.clone().multiplyScalar(1.6),
      linewidth: 2.4,
      toneMapped: false,
      /* the stage mirrors z, which would otherwise flip the line quads away from the camera */
      side: THREE.DoubleSide,
    });
  LINES.add(edge);
  group.add(new LineSegments2(lg, edge));
  /* white-hot points at every vertex */
  const pts = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(m.v.flat(), 3));
  group.add(
    new THREE.Points(
      pts,
      new THREE.PointsMaterial({ color: 0xffffff, size: 3, sizeAttenuation: false, toneMapped: false }),
    ),
  );
  /* the glowing heart, seen through the glassy body */
  const core = new THREE.Mesh(
    coreGeo,
    new THREE.MeshBasicMaterial({
      color: col.clone().lerp(new THREE.Color(0xffffff), 0.35).multiplyScalar(1.5),
      toneMapped: false,
    }),
  );
  core.scale.setScalar(kind === 'imp' ? 0.2 : kind === 'orb' ? 0.36 : 0.24);
  if (kind === 'imp') core.position.set(0, 0, 0.5);
  group.add(core);
  return { group, kind, body, edge, core, col };
}

/** pose a model the way the 2D renderer does: roll r about z, then turn a about y, then tip b about x */
export function pose(md: Model, o: { t: number; ph: number; ox: number; idx?: number; hit: number }) {
  let a: number,
    b: number,
    r = 0;
  const k = md.kind;
  if (k === 'imp') {
    a = o.ox > 0 ? 0.55 : -0.55;
    b = -0.35;
    r = Math.sin(o.t * 3) * 0.4 + o.t * 1.2;
  } else if (k === 'worm' || k === 'whead') {
    a = Math.sin(o.t * 1.5 - (o.idx || 0) * 0.6) * 0.5;
    b = 0.1;
    r = Math.cos(o.t * 1.5 - (o.idx || 0) * 0.6) * 0.3;
  } else {
    const sp = SPIN[k] ?? [0.5, 0.3];
    a = o.t * sp[0] + o.ph;
    b = o.t * sp[1];
  }
  md.group.rotation.set(b, a, r, 'XYZ');
  /* hit: swell, and the body and edges flash white */
  const h = o.hit > 0 ? 1 : 0;
  md.group.scale.setScalar(h ? 1.15 : 1);
  md.body.emissive.copy(md.col).multiplyScalar(h ? 1.4 : 0.12);
  md.edge.color
    .copy(md.col)
    .lerp(new THREE.Color(0xffffff), h * 0.7)
    .multiplyScalar(1.6);
  /* the core breathes */
  const s = 1 + Math.sin(o.t * 5 + o.ph) * 0.12;
  md.core.scale.setScalar((k === 'imp' ? 0.2 : k === 'orb' ? 0.36 : 0.24) * s);
}

/** the glowing tube that joins a worm's segments */
export function wormSpine(points: THREE.Vector3[], col = ECOL.worm): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points),
    geo = new THREE.TubeGeometry(curve, points.length * 8, 0.16, 6, false);
  return new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(1.3), toneMapped: false }),
  );
}

/** enemy plasma: a white-hot ball with an orange halo and a fading tail */
export function makePlasma(): THREE.Group {
  const g = new THREE.Group(),
    c = new THREE.Color(ECOL.bul);
  g.add(
    new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.28, 2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff4d8).multiplyScalar(3), toneMapped: false }),
    ),
    new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.55, 2),
      new THREE.MeshBasicMaterial({
        color: c.clone().multiplyScalar(1.8),
        transparent: true,
        opacity: 0.45,
        toneMapped: false,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );
  /* the tail: a cone stretching back along the flight path */
  const tail = new THREE.Mesh(
    new THREE.ConeGeometry(0.4, 3, 12, 1, true).translate(0, -1.5, 0),
    new THREE.MeshBasicMaterial({
      color: c.clone().multiplyScalar(1.4),
      transparent: true,
      opacity: 0.35,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  tail.name = 'tail';
  g.add(tail);
  return g;
}
