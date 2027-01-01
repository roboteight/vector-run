/* The worlds seen from space, in the headset (render/globe.ts works them out): each is handed over once, as a finished model, and only moved and
   turned after that, so they cost next to nothing a frame. */
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import type { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { type Ball, type Placed, SUN } from '../render/globe';

/** the air's shell: how far out it reaches, and how much of it shows at the world's edge */
const SHELL = 1.085,
  RIM = Math.sqrt(1 - 1 / SHELL ** 2);
interface Model {
  grp: THREE.Group;
  mat: THREE.MeshBasicMaterial;
  ink: LineMaterial;
  air?: THREE.ShaderMaterial;
  sky?: THREE.MeshBasicMaterial;
}
const made = new Map<Ball, Model>(),
  shown = new Set<Ball>();
function build(b: Ball, rgb: (c: string) => THREE.Color, inkOf: () => LineMaterial): Model {
  const all = [[], []] as number[][],
    cols = [[], []] as number[][];
  for (const g of b.groups) {
    const c = rgb(g.col),
      pos = all[g.a ? 1 : 0],
      col = cols[g.a ? 1 : 0];
    g.faces.forEach((f, i) => {
      const n = g.n[i];
      for (let j = 2; j < f.length; j++) {
        const [p, q, r] = [b.v[f[0]], b.v[f[j - 1]], b.v[f[j]]],
          [ux, uy, uz, wx, wy, wz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2], r[0] - p[0], r[1] - p[1], r[2] - p[2]],
          out = (uy * wz - uz * wy) * n[0] + (uz * wx - ux * wz) * n[1] + (ux * wy - uy * wx) * n[2] > 0;
        for (const v of out ? [p, q, r] : [p, r, q]) {
          pos.push(...v);
          col.push(c.r, c.g, c.b);
          if (g.a) col.push(g.a);
        }
      }
    });
  }
  const [pos, far] = all,
    [col, farCol] = cols;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  /* (painted in order, a layer over the one before: this far off, depth can't tell them apart. It still hides the stars behind it) */
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, depthFunc: THREE.AlwaysDepth, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 60 }),
    ground = new THREE.Mesh(geo, mat),
    grp = new THREE.Group(),
    lp: number[] = [],
    lc: number[] = [],
    seg = (p: number[], q: number[], c: THREE.Color, k: number) => {
      lp.push(...p, ...q);
      for (let i = 0; i < 2; i++) lc.push(c.r * k, c.g * k, c.b * k);
    };
  ground.renderOrder = -20;
  grp.add(ground);
  for (const l of b.lines) for (const [i, j] of l.segs) seg(b.v[i], b.v[j], rgb(l.col), 0.55);
  for (const i of b.lights.at) {
    const p = b.v[i];
    seg([p[0] - 0.004, p[1], p[2]], [p[0] + 0.004, p[1], p[2]], rgb(b.lights.col), 1);
  }
  const lg = new LineSegmentsGeometry(),
    ink = inkOf();
  lg.setPositions(lp);
  lg.setColors(lc);
  const lines = new LineSegments2(lg, ink);
  lines.renderOrder = -19;
  grp.add(lines);
  /* cloud: seen through, a layer over the one before, over the ground and its lights */
  let sky: THREE.MeshBasicMaterial | undefined;
  if (far.length) {
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(far, 3));
    q.setAttribute('color', new THREE.Float32BufferAttribute(farCol, 4));
    sky = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, depthWrite: false });
    const over = new THREE.Mesh(q, sky);
    over.renderOrder = -18.5;
    grp.add(over);
  }
  let air: THREE.ShaderMaterial | undefined;
  if (b.air) {
    air = new THREE.ShaderMaterial({
      uniforms: { tint: { value: rgb(b.air) }, sun: { value: new THREE.Vector3(...SUN) }, k: { value: 1 } },
      vertexShader: `varying vec3 vN; varying vec3 vP; varying vec3 vL;
        void main() { vL = normalize(position); vN = mat3(modelViewMatrix) * position; vec4 m = modelViewMatrix * vec4(position, 1.0); vP = m.xyz; gl_Position = projectionMatrix * m; }`,
      fragmentShader: `varying vec3 vN; varying vec3 vP; varying vec3 vL; uniform vec3 tint; uniform vec3 sun; uniform float k;
        void main() {
          float d = abs(dot(normalize(vN), normalize(vP))) / ${RIM.toFixed(4)};
          float lit = clamp(0.42 + 0.75 * dot(normalize(vL), sun), 0.0, 1.0);
          gl_FragColor = vec4(tint * pow(clamp(d, 0.0, 1.0), 2.2) * lit * k * 0.75, 1.0);
        }`,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(SHELL, 5), air);
    shell.renderOrder = -18;
    grp.add(shell);
  }
  for (const o of [grp, ...grp.children]) {
    o.matrixAutoUpdate = o === grp ? false : o.matrixAutoUpdate;
    o.frustumCulled = false;
  }
  return { grp, mat, ink, air, sky };
}
/** put a world where it goes this frame */
export function placeWorld(scene: THREE.Scene, p: Placed, rgb: (c: string) => THREE.Color, inkOf: () => LineMaterial) {
  let m = made.get(p.g);
  if (!m) {
    made.set(p.g, (m = build(p.g, rgb, inkOf)));
    scene.add(m.grp);
  }
  const { O, ax, R } = p;
  m.grp.matrix.set(ax[0][0] * R, ax[1][0] * R, ax[2][0] * R, O[0], ax[0][1] * R, ax[1][1] * R, ax[2][1] * R, O[1], -ax[0][2] * R, -ax[1][2] * R, -ax[2][2] * R, -O[2], 0, 0, 0, 1);
  m.grp.matrixWorldNeedsUpdate = true;
  const k = p.k ** 2.2;
  m.mat.color.setScalar(k);
  m.ink.color.setScalar(k);
  m.sky?.color.setScalar(k);
  if (m.air) m.air.uniforms.k.value = k;
  shown.add(p.g);
}
/** the ones nothing asked for this frame are put away */
export function tidyWorlds() {
  for (const [g, m] of made) m.grp.visible = shown.has(g);
  shown.clear();
}
