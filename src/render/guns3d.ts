/* The 3D vector cannons on the flat screen (Options: "3D vector cannons"): the same four Marks built for VR
   (vr/guns.ts), rendered with Three.js into a see-through layer that the cockpit lays over the view. This module
   is built as its own file (guns3d.js), fetched once play starts, so the game page itself stays small.

   The two cannons sit low at your left and right, about where your forearms would be, and turn to aim at the
   reticle (a little, like the painted ones, so they never tip down and show only their backs); they recoil, spin up, heat and show their ammunition and lock-on lights as in VR. */
import * as THREE from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { F, H0 as H, W0 as W } from '../config';
import { Gun } from '../vr/guns';

let renderer: THREE.WebGLRenderer | null = null;
const scene = new THREE.Scene(),
  cam = new THREE.PerspectiveCamera((2 * Math.atan(H / 2 / F) * 180) / Math.PI, W / H, 0.01, 50),
  mats: LineMaterial[] = [],
  guns: Gun[] = [],
  /* where each cannon's grip sits in front of you, in metres (x right, y up, -z forward) */
  HOME = [new THREE.Vector3(-0.165, -0.104, -0.243), new THREE.Vector3(0.165, -0.104, -0.243)],
  v = new THREE.Vector3(),
  aim = new THREE.Vector3(),
  rest = new THREE.Vector3(),
  want = new THREE.Vector3(),
  /* where the two cannons point when you aim dead ahead: angled in, so you see their sides as with the painted
     ones (m, -z forward) */
  CROSS = new THREE.Vector3(0, 0.05, -1.1),
  /* how far a cannon may turn from that toward the reticle (radians) */
  SWING = 0.2;
let last = 0;

function lineMat(w: number, additive = true) {
  const m = new LineMaterial({
    vertexColors: true,
    linewidth: w,
    transparent: additive,
    depthWrite: !additive,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    toneMapped: false,
  });
  mats.push(m);
  return m;
}

/** false if WebGL isn't available (the cockpit then keeps the painted cannons) */
function setup() {
  if (renderer) return true;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, premultipliedAlpha: false });
  } catch {
    return false;
  }
  renderer.setClearColor(0x000000, 0);
  for (let i = 0; i < 2; i++) {
    const g = new Gun(lineMat);
    guns.push(g);
    scene.add(g.root);
  }
  return true;
}

/**
 * Draw the cannons for this frame and return the layer to lay over the view, or null if WebGL isn't available.
 * px, py: the canvas size in pixels; rx, ry: the reticle; rec: each cannon's recoil (0 to 1); dip: how far the
 * cannons drop as you aim low (screen units); locked: whether the reticle is on a target; calm: Reduce motion.
 * Fills mz with each cannon's muzzle on screen, for the bolts.
 */
export function drawGuns3d(
  px: number,
  py: number,
  rx: number,
  ry: number,
  tier: number,
  rec: number[],
  ammo: number,
  locked: boolean,
  dip: number,
  mz: [number, number][][],
  calm = false,
  warm: number[] = [0, 0],
  /* the view's size (a phone's is taller or wider: the cannons keep their size, at the foot of it) */
  vw = W,
  vh = H,
): HTMLCanvasElement | null {
  if (!setup()) return null;
  const r = renderer!,
    now = performance.now(),
    dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
  last = now;
  const cv = r.domElement;
  if (cv.width !== px || cv.height !== py) {
    r.setSize(px, py, false);
    for (const m of mats) m.resolution.set(px, py);
  }
  /* the point the reticle looks at, 8 m out along its line of sight */
  cam.setViewOffset(W, H, (W - vw) / 2, H - vh, vw, vh);
  aim.set(((rx - vw / 2) / F) * 8, (-(ry - vh + H / 2) / F) * 8, -8);
  const drop = (dip / H) * 0.18;
  guns.forEach((g, i) => {
    g.root.position.copy(HOME[i]);
    g.root.position.y -= drop;
    /* turn toward the aim point, at most SWING from the resting angle, then point the gun's front (its -z) that way */
    rest.copy(CROSS).sub(g.root.position).normalize();
    want.copy(aim).sub(g.root.position).normalize();
    const ang = rest.angleTo(want);
    if (ang > SWING) want.lerp(rest, 1 - SWING / ang).normalize();
    g.root.lookAt(v.copy(g.root.position).sub(want));
    g.update(tier, rec[i] ?? 0, dt, ammo, locked, calm, warm[i]);
  });
  scene.updateMatrixWorld();
  r.render(scene, cam);
  guns.forEach((g, i) => {
    g.muzzle(v).project(cam);
    mz[i] = [[((v.x + 1) / 2) * vw, ((1 - v.y) / 2) * vh]];
  });
  return cv;
}
