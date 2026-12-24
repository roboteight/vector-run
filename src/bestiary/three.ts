/* The viewer's Three.js scenes: the same enemies, in the same places and poses as the 2D cards. */
import * as THREE from 'three';
import { F, H } from '../config';
import { makeModel, makePlasma, pose, wormSpine } from '../render3d/enemies3d';
import type { Stage } from '../render3d/stage';
import type { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { setCam } from '../render/camera';
import { rec, startRecording, stopRecording, type Part } from '../render/record';
import { batch, softDot } from './batch';

/** a scene rebuilt every frame from the 2D drawing code's recorded shapes, drawn the way the viewer draws them. draw2 draws the subject the 2D way */
export function recordedScene(stage: Stage, draw2: (t: number) => void): Scene3 {
  let last: { drop: () => void } | null = null;
  return (t) => {
    /* (the viewer turns the same camera round its models: put it back first) */
    setCam({ x: 0, y: 0, z: 0, cy: 1, sy: 0, cp: 1, sp: 0, yaw: 0, pitch: 0 });
    rec.full = true;
    startRecording();
    let parts: Part[] = [];
    try {
      draw2(t);
    } finally {
      parts = stopRecording();
      rec.full = false;
    }
    /* (lines as fine as the picture is big: a small card's don't fill in) */
    const next = batch(parts, Math.max(0.7, stage.renderer.domElement.height / 460), mats, face, (dots ??= softDot()), spare);
    last?.drop();
    last = next;
    stage.root.clear();
    stage.root.add(next.g);
  };
}
const mats = new Map<number, LineMaterial>(),
  face = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 }),
  spare: THREE.SpriteMaterial[] = [];
let dots: THREE.Texture | undefined;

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
