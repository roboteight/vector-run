/* A Three.js stage: renderer, camera matched to the game's lens, lights and the bloom pass.
   The scene's root mirrors z, so everything inside it uses the game's camera space (z forward). */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { setLineResolution } from './enemies3d';

export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  root: THREE.Group;
  camera: THREE.PerspectiveCamera;
  composer: EffectComposer;
  size: (w: number, h: number, fovY: number) => void;
  render: () => void;
}

/** null when WebGL isn't available, so callers can fall back to the 2D look */
export function makeStage(canvas?: HTMLCanvasElement): Stage | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
  } catch {
    return null;
  }
  renderer.setClearColor(0x000000, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(),
    root = new THREE.Group();
  root.scale.z = -1;
  scene.add(root);
  /* a cool key light from above left, a warm rim from behind, and a little fill */
  const key = new THREE.DirectionalLight(0xdfe8ff, 1.6);
  key.position.set(-3, 4, 5);
  const rim = new THREE.DirectionalLight(0xff8a8a, 0.9);
  rim.position.set(3, 1, -6);
  scene.add(key, rim, new THREE.AmbientLight(0x404050, 0.6));
  const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 2000);
  const composer = new EffectComposer(renderer),
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.85, 0.32, 0.2);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  let lw = 0,
    lh = 0;
  return {
    renderer,
    scene,
    root,
    camera,
    composer,
    size(w, h, fovY) {
      /* reallocating the bloom buffers is slow, so only on a real change */
      if (w !== lw || h !== lh) {
        lw = w;
        lh = h;
        renderer.setPixelRatio(1);
        renderer.setSize(w, h, false);
        composer.setSize(w, h);
      }
      camera.aspect = w / h;
      camera.fov = fovY;
      camera.updateProjectionMatrix();
      setLineResolution(w, h);
    },
    render() {
      composer.render();
    },
  };
}
