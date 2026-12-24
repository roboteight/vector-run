/* Three.js helpers shared by the headset's look and the model viewer: splitting a mesh into its parts, line materials, and enemy plasma. */
import * as THREE from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { ECOL } from '../config';
import type { Mesh } from '../render/meshes';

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
