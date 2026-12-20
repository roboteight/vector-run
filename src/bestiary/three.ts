/* The viewer's Three.js scenes: the same enemies, in the same places and poses as the 2D cards. */
import * as THREE from 'three';
import { F, H } from '../config';
import { shade } from '../settings';
import { makeModel, makePlasma, pose, wormSpine } from '../render3d/enemies3d';
import type { Stage } from '../render3d/stage';
import { startRecording, stopRecording } from '../render/record';
import { buildRecorded, disposeRecorded } from '../render3d/recorded';

/** a scene rebuilt every frame from the 2D drawing code's recorded shapes: the new enemies and every boss.
    draw2 draws the subject the 2D way; heart names the colour of a boss core, which glows */
export function recordedScene(stage: Stage, draw2: (t: number) => void, heart?: () => string | undefined, dim = 1): Scene3 {
  let last: THREE.Group | null = null;
  return (t) => {
    startRecording();
    draw2(t);
    /* (a machine covered in detail has so many lines that their glow runs together: dim makes each one fainter) */
    const parts = stopRecording();
    if (dim < 1) for (const p of parts) if (p.col[0] === '#' && p.col.length === 7) p.col = shade(p.col, dim);
    const g = buildRecorded(parts, heart?.());
    if (last) disposeRecorded(last);
    last = g;
    stage.root.clear();
    stage.root.add(g);
  };
}

export type Scene3 = (t: number, hit: boolean) => void;
/** vertical field of view matching the game's lens for a crop of height h (virtual pixels) */
export const fovFor = (h: number) => (2 * Math.atan(h / 2 / F) * 180) / Math.PI;
export const FOV_SQUARE = fovFor(H),
  FOV_WIDE = fovFor(H * 0.6);

export function scenes(stage: Stage, reach: (r: number) => number): Record<string, Scene3> {
  const show = (...o: THREE.Object3D[]) => {
    stage.root.clear();
    stage.root.add(...o);
  };
  const out: Record<string, Scene3> = {};
  for (const [id, r] of [
    ['grub', 2.2],
    ['wisp', 2.4],
    ['imp', 2.6],
    ['orb', 3.5],
  ] as const) {
    const md = makeModel(id);
    md.group.position.set(0, 0, reach(r));
    out[id] = (t, hit) => {
      pose(md, { t, ph: 0.6, ox: id === 'imp' ? 0.001 : 0, hit: hit ? 1 : 0 });
      show(md.group);
    };
  }
  {
    const segs = Array.from({ length: 8 }, (_, i) => makeModel(i ? 'worm' : 'whead'));
    let spine: THREE.Mesh | null = null;
    out.worm = (t, hit) => {
      const pts: THREE.Vector3[] = [];
      segs.forEach((md, i) => {
        const s = t * 1.5 - i * 0.6;
        md.group.position.set(-4.6 + i * 1.3 + Math.sin(s) * 0.5, Math.sin(s * 1.7) * 0.7, 11 + i * 1.1);
        pose(md, { t, ph: 0, ox: 0, idx: i, hit: hit ? 1 : 0 });
        pts.push(md.group.position.clone());
      });
      if (spine) {
        spine.geometry.dispose();
        (spine.material as THREE.Material).dispose();
      }
      spine = wormSpine(pts);
      show(spine, ...segs.map((m) => m.group));
    };
  }
  {
    const p = makePlasma(),
      tail = p.getObjectByName('tail')!,
      v = new THREE.Vector3(-3, 1.5, -16);
    p.position.set(0, 0, 7);
    /* the tail streams back the way the shot came */
    tail.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), v.clone().negate().normalize());
    out.bul = (t, hit) => {
      p.rotation.z = t * 9;
      p.scale.setScalar(hit ? 1.4 : 1);
      show(p);
    };
  }
  return out;
}
