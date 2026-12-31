/* The cannons in your hands in VR: the four Marks of the flat game's forearm cannons (render/cockpit.ts), built
   in 3D from the same measurements. Dark solid bodies with glowing cyan edges, like the rest of the vector world.

   They answer to the game: each recoils as it fires, a rotary's barrels spin up, the barrels heat from cyan
   toward orange under sustained fire, five lights on top show the ammunition left (amber when it runs low) and
   a light at the front turns white while the gun is locked on to something.

   The Mk III and Mk IV carry more machinery: cables slung from the housing to the barrels (some carrying a
   pulse of light), rings and a drum that turn slowly even at rest and race when the gun fires, dorsal fins and
   fangs at the muzzle. The Mk IV has the most: twin counter-rotating shrouds, an ammunition drum, belt feeds,
   louvred heat vents on its sides (the Mk II has plainer ones) and a sweeping sensor on a mast. Under Reduce motion nothing turns at rest and the pulse holds steady.

   Gun units are the cockpit's: x runs from the shoulder end (0) to the muzzle (about 280), y is down. Here x
   points forward along the controller's ray (Three.js -z), with your hand about a quarter of the way along. */
import * as THREE from 'three';
import type { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AMMO } from '../config';

/** metres per gun unit, and where along the gun your hand is */
const S = 0.0011,
  X0 = 70;
const zOf = (x: number) => -(x - X0) * S,
  yOf = (y: number) => -y * S;

/** the parts of one solid piece: edges, glowing edges, pulsing edges and the dark faces */
interface Kit {
  e: number[];
  g: number[];
  p: number[];
  f: THREE.BufferGeometry[];
}
const kit = (): Kit => ({ e: [], g: [], p: [], f: [] });

/** a block from x0 to x1 along the gun, y0 to y1 up and down, d either side */
function box(k: Kit, x0: number, x1: number, y0: number, y1: number, d: number, glow = false) {
  const geo = new THREE.BoxGeometry(2 * d * S, (y1 - y0) * S, (x1 - x0) * S);
  geo.translate(0, yOf((y0 + y1) / 2), zOf((x0 + x1) / 2));
  k.f.push(geo);
  const o = glow ? k.g : k.e,
    X = [-d * S, d * S],
    Y = [yOf(y0), yOf(y1)],
    Z = [zOf(x0), zOf(x1)];
  for (const a of X) for (const b of Y) o.push(a, b, Z[0], a, b, Z[1]);
  for (const a of X) for (const c of Z) o.push(a, Y[0], c, a, Y[1], c);
  for (const b of Y) for (const c of Z) o.push(X[0], b, c, X[1], b, c);
}

/** a barrel from x0 to x1, its axis at y (down) and side (right), radius r0 at the back and r1 at the front,
    with raised rings at ribs; glow draws its edges glowing */
function cyl(k: Kit, x0: number, x1: number, y: number, side: number, r0: number, r1 = r0, ribs: number[] = [], glow = false) {
  const seg = 8,
    geo = new THREE.CylinderGeometry(r1 * S, r0 * S, (x1 - x0) * S, seg, 1);
  /* a cylinder stands along y: lay it along the gun, its top at the muzzle end */
  geo.rotateX(-Math.PI / 2);
  geo.translate(side * S, yOf(y), zOf((x0 + x1) / 2));
  k.f.push(geo);
  const o = glow ? k.g : k.e,
    /* the same corners as the cylinder's own faces, so the edges sit on them */
    at = (x: number, r: number, i: number): number[] => {
      const a = (i / seg) * Math.PI * 2;
      return [(side + r * Math.sin(a)) * S, yOf(y) + r * Math.cos(a) * S, zOf(x)];
    },
    ring = (x: number, r: number, into: number[]) => {
      for (let i = 0; i < seg; i++) into.push(...at(x, r, i), ...at(x, r, i + 1));
    };
  for (let i = 0; i < seg; i++) o.push(...at(x0, r0, i), ...at(x1, r1, i));
  ring(x0, r0, o);
  ring(x1, r1, o);
  for (const x of ribs) ring(x, (r0 + ((r1 - r0) * (x - x0)) / (x1 - x0)) * 1.12, k.e);
}

/** a block from x0 to x1 standing out from an axis (ay down from the gun's centre line): R out from it at angle a
    (0 straight down, turning toward the right side as cyl does), hw wide and hh deep, square to the axis */
function fin(k: Kit, x0: number, x1: number, R: number, a: number, hw: number, hh: number, glow = false, ay = 0) {
  const m = new THREE.Matrix4()
    .makeTranslation(0, yOf(ay), zOf((x0 + x1) / 2))
    .multiply(new THREE.Matrix4().makeRotationZ(a))
    .multiply(new THREE.Matrix4().makeTranslation(0, -R * S, 0));
  k.f.push(new THREE.BoxGeometry(2 * hw * S, 2 * hh * S, (x1 - x0) * S).applyMatrix4(m));
  const hz = ((x1 - x0) * S) / 2,
    C = [0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
      new THREE.Vector3(i & 1 ? hw * S : -hw * S, i & 2 ? hh * S : -hh * S, i & 4 ? hz : -hz).applyMatrix4(m),
    ),
    o = glow ? k.g : k.e;
  for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) if (!(i & b)) o.push(...C[i].toArray(), ...C[i | b].toArray());
}

/** an open band round the gun's axis (ay down), from x0 to x1 at radius R: you see through it to what it rings */
function band(k: Kit, x0: number, x1: number, R: number, ay = 0, glow = false) {
  const seg = 8,
    geo = new THREE.CylinderGeometry(R * S, R * S, (x1 - x0) * S, seg, 1, true);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, yOf(ay), zOf((x0 + x1) / 2));
  k.f.push(geo);
  const at = (x: number, i: number) => {
      const a = (i / seg) * Math.PI * 2;
      return [R * Math.sin(a) * S, yOf(ay + R * Math.cos(a)), zOf(x)];
    },
    o = glow ? k.g : k.e;
  for (let i = 0; i < seg; i++) o.push(...at(x0, i), ...at(x0, i + 1), ...at(x1, i), ...at(x1, i + 1), ...at(x0, i), ...at(x1, i));
}

/** a cable through points [x, y, side] in gun units, r thick: a dark tube with three strands along it, clamped at
    each end; pulse makes the strands carry the travelling glow */
function wire(k: Kit, pts: [number, number, number][], r: number, pulse = false) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, s]) => new THREE.Vector3(s * S, yOf(y), zOf(x)))),
    n = 22,
    tube = new THREE.TubeGeometry(curve, n, r * S, 5, false);
  k.f.push(tube);
  const o = pulse ? k.p : k.e,
    rr = r * 1.1 * S,
    p = new THREE.Vector3(),
    strand = (i: number, j: number) => {
      const a = (j / 3) * Math.PI * 2;
      curve.getPointAt(i / n, p);
      return p
        .addScaledVector(tube.normals[i], Math.cos(a) * rr)
        .addScaledVector(tube.binormals[i], Math.sin(a) * rr)
        .toArray();
    };
  for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) o.push(...strand(i, j), ...strand(i + 1, j));
  for (const i of [1, n - 1]) for (let j = 0; j < 3; j++) k.e.push(...strand(i, j), ...strand(i, j + 1));
}

/** a louvred vent on each side of the housing's front block: a raised frame, its slats, and the heat glowing
    through between them, which runs orange as the gun heats (and on the Mk IV throbs with the cables) */
function vent(k: Kit, slats: number, pulse: boolean) {
  const y0 = -27,
    y1 = 24,
    gap = (y1 - y0) / slats;
  for (const s of [-1, 1]) {
    const a = (s * Math.PI) / 2;
    fin(k, 64, 96, 27, a, 2, 3, false, y0 - 3);
    fin(k, 64, 96, 27, a, 2, 3, false, y1 + 2);
    fin(k, 64, 67, 27, a, 28, 3, false, -2);
    fin(k, 93, 96, 27, a, 28, 3, false, -2);
    for (let i = 0; i < slats; i++) {
      const y = y0 + gap * (i + 0.5);
      fin(k, 67, 93, 26.5, a, 1, 2.5, false, y + gap / 2);
      (pulse ? k.p : k.g).push(s * 24.6 * S, yOf(y), zOf(68), s * 24.6 * S, yOf(y), zOf(92));
    }
  }
}

/** three barrels round a spinning axis, from x0 to x1, set R out from it, each of radius r */
function rotary(k: Kit, x0: number, x1: number, R: number, r: number) {
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    cyl(k, x0, x1, Math.sin(a) * R, Math.cos(a) * R, r);
  }
  /* a hub plate at each end ties them together */
  cyl(k, x0, x0 + 6, 0, 0, R + r + 1);
  cyl(k, x1 - 6, x1, 0, 0, R + r + 1);
}

/** the forearm housing every Mark shares, round your hand */
function housing(k: Kit, big: boolean) {
  box(k, 0, 62, -52, 46, 26);
  box(k, 62, 98, -38, 36, 24);
  box(k, 14, 52, -64, -52, 16);
  /* cooling vents on each side, glowing */
  for (const s of [-1, 1])
    for (let x = 18; x <= 48; x += 6) k.g.push(s * 26.6 * S, yOf(18), zOf(x), s * 26.6 * S, yOf(30), zOf(x));
  if (big) {
    /* armour plates on the later Marks */
    box(k, 4, 94, 46, 56, 22);
    box(k, 70, 94, -50, -40, 28);
  }
}

interface Spin {
  k: Kit;
  /** the spinning axis, in gun units down */
  y: number;
  /** turning about the gun's length (z, the default) or straight up (y), then where along the gun it stands;
      a y spinner's parts are built round x = X0 */
  axis?: 'y';
  x?: number;
  /** how it turns: rate times the barrels' spin, plus this many radians a second while it's firing */
  rate: number;
  run: number;
}
interface MarkDef {
  k: Kit;
  spins: Spin[];
  /** muzzle points, gun units [x, y] */
  mz: [number, number][];
}

const DEFS: MarkDef[] = (() => {
  /* Mk I: two stacked ribbed barrels with a flared muzzle */
  const k1 = kit();
  housing(k1, false);
  cyl(k1, 98, 212, 20, 0, 10, 10, [110, 124, 138, 152, 166, 180]);
  cyl(k1, 212, 226, 20, 0, 12);
  cyl(k1, 98, 238, -14, 0, 12, 12, [108, 128, 148, 168, 188]);
  cyl(k1, 238, 252, -14, 0, 16);
  cyl(k1, 252, 266, -14, 0, 14, 9);
  /* Mk II: a three-barrel rotary with collars */
  const k2 = kit(),
    s2 = kit();
  housing(k2, true);
  box(k2, 98, 112, -34, 30, 22);
  /* a plainer vent than the Mk IV's: fewer, wider slats, glowing with heat but not pulsing */
  vent(k2, 5, false);
  for (const x of [150, 206, 256]) cyl(k2, x, x + 11, -2, 0, 30);
  rotary(s2, 112, 270, 13, 7);
  /* Mk III: a thick plasma barrel, its core glowing through a window down each side, coil rings, a flared mouth */
  const k3 = kit();
  housing(k3, true);
  const coils: number[] = [];
  for (let x = 108; x <= 240; x += 22) coils.push(x, x + 5);
  cyl(k3, 98, 250, 0, 0, 24, 24, coils);
  for (const a of [Math.PI / 2, -Math.PI / 2, 0, Math.PI])
    k3.g.push(Math.sin(a) * 25 * S, yOf(Math.cos(a) * 25), zOf(120), Math.sin(a) * 25 * S, yOf(Math.cos(a) * 25), zOf(236));
  cyl(k3, 250, 278, 0, 0, 18, 30);
  cyl(k3, 272, 279, 0, 0, 8, 8, [], true);
  /* a dorsal spine of fins rising toward the muzzle */
  for (let x = 112, i = 0; x <= 236; x += 16, i++) fin(k3, x, x + 5, 23 + 7 + i * 1.6, Math.PI, 1.6, 7 + i * 1.6, i % 2 === 1);
  /* four fangs round the mouth */
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    cyl(k3, 262, 298, Math.cos(a) * 27, Math.sin(a) * 27, 4.5, 0.01);
  }
  /* power cables slung from the housing under the barrel, three a side, and a pulsing conduit over the spine */
  for (const s of [-1, 1])
    for (const [y0, x1] of [
      [-22, 132],
      [0, 178],
      [22, 226],
    ]) {
      const xm = (90 + x1) / 2;
      wire(k3, [[92, y0, s * 24], [xm - 10, 34 + y0 / 3, s * 34], [xm + 14, 38 + y0 / 3, s * 33], [x1, 14, s * 22]], 2.6);
    }
  wire(k3, [[66, -40], [100, -62], [180, -60], [246, -40], [256, -24]].map(([x, y]) => [x, y, 0] as [number, number, number]), 3.2, true);
  /* two containment rings that turn opposite ways, each with three glowing emitters */
  const ring3 = (c: number) => {
    const r = kit();
    band(r, c, c + 8, 31);
    for (let i = 0; i < 3; i++) fin(r, c - 3, c + 11, 34, (i * Math.PI * 2) / 3, 4, 4.5, true);
    return r;
  };
  const r3a = ring3(150),
    r3b = ring3(202);
  /* Mk IV: two stacked triple-barrel gatlings, banded together, a glowing feed between them */
  const k4 = kit(),
    s4a = kit(),
    s4b = kit();
  housing(k4, true);
  for (const cy of [-22, 20]) cyl(k4, 266, 276, cy, 0, 16);
  box(k4, 140, 152, -47, 45, 18);
  box(k4, 206, 218, -47, 45, 18);
  box(k4, 152, 206, -6, 4, 6, true);
  rotary(s4a, 104, 266, 9, 4);
  rotary(s4b, 104, 266, 9, 4);
  /* blades swept forward off each band, and three fangs round each muzzle */
  for (const s of [-1, 1]) {
    cyl(k4, 206, 252, -2, s * 21, 4, 0.01);
    cyl(k4, 140, 176, -2, s * 21, 3, 0.01);
  }
  for (const cy of [-22, 20])
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 3 + (i * Math.PI * 2) / 3;
      cyl(k4, 270, 300, cy + Math.cos(a) * 18, Math.sin(a) * 18, 3.6, 0.01);
    }
  vent(k4, 8, true);
  /* cable bundles from the back of the housing out round the sides to both bands */
  for (const s of [-1, 1])
    for (const [y0, y1, x1] of [
      [-40, -32, 140],
      [-24, -4, 206],
      [-8, 26, 140],
      [8, 34, 206],
    ]) {
      const xm = (34 + x1) / 2;
      wire(k4, [[34, y0, s * 26], [xm - 12, y0 + 6, s * 40], [xm + 18, (y0 + y1) / 2 + 8, s * 38], [x1, y1, s * 18.5]], 2.2);
    }
  /* an ammunition drum slung underneath, on a bracket, and belt feeds that carry the pulse up to both gatlings */
  box(k4, 30, 74, 56, 62, 8);
  for (const s of [-1, 1]) {
    wire(k4, [[90, 78, s * 8], [108, 60, s * 10], [116, 38, s * 8]], 3, true);
    wire(k4, [[88, 70, s * 18], [104, 40, s * 34], [116, 0, s * 32], [124, -22, s * 15]], 3, true);
  }
  const drum = kit();
  band(drum, 14, 90, 20);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    fin(drum, 18, 86, 20.5, a, 2.2, 2.4, i % 2 === 0);
    /* spokes on the back face, the end you see */
    drum.g.push(0, 0, zOf(14), Math.sin(a) * 20 * S, -Math.cos(a) * 20 * S, zOf(14));
  }
  cyl(drum, 12, 16, 0, 0, 5);
  /* counter-rotating shrouds near each muzzle, four vanes apiece */
  const shroud = () => {
    const r = kit();
    band(r, 226, 238, 19);
    for (let i = 0; i < 4; i++) fin(r, 222, 242, 21, (i * Math.PI) / 2, 1.8, 3.5, true);
    return r;
  };
  const sh4a = shroud(),
    sh4b = shroud();
  /* a sensor on a mast above the upper gatling, sweeping side to side all the time */
  box(k4, 172, 180, -64, -47, 3);
  const radar = kit();
  box(radar, X0 - 3, X0 + 3, -3, 3, 18);
  for (const s of [-1, 1]) cyl(radar, X0 - 4, X0 + 4, 0, s * 19, 3.5, 3.5, [], true);
  cyl(radar, X0 + 3, X0 + 18, 0, 0, 4, 1, [], true);
  return [
    { k: k1, spins: [], mz: [[266, -14]] },
    { k: k2, spins: [{ k: s2, y: -2, rate: 1, run: 0 }], mz: [[270, -2]] },
    {
      k: k3,
      spins: [
        { k: r3a, y: 0, rate: 0.3, run: 1.4 },
        { k: r3b, y: 0, rate: -0.3, run: -1.4 },
      ],
      mz: [[280, 0]],
    },
    {
      k: k4,
      spins: [
        { k: s4a, y: -22, rate: 1, run: 0.5 },
        { k: s4b, y: 20, rate: -1, run: -0.5 },
        { k: sh4a, y: -22, rate: -0.35, run: -1.8 },
        { k: sh4b, y: 20, rate: 0.35, run: 1.8 },
        { k: drum, y: 80, rate: 0.12, run: 0.6 },
        { k: radar, y: -68, axis: 'y', x: 176, rate: 0.05, run: 2.4 },
      ],
      mz: [
        [278, -22],
        [278, 20],
      ],
    },
  ];
})();

/** the geometry, built once and shared by both hands */
interface Built {
  fill: THREE.BufferGeometry;
  edge: LineSegmentsGeometry;
  glow: LineSegmentsGeometry | null;
  pulse: LineSegmentsGeometry | null;
}
const CYAN = [0.18, 0.9, 1],
  HOT = [0.75, 1, 1];
function built(k: Kit): Built {
  const lines = (p: number[], c: number[]) => {
    const g = new LineSegmentsGeometry().setPositions(p);
    g.setColors(p.map((_, i) => c[i % 3]));
    return g;
  };
  return {
    fill: mergeGeometries(k.f)!,
    edge: lines(k.e, CYAN),
    glow: k.g.length ? lines(k.g, HOT) : null,
    pulse: k.p.length ? lines(k.p, HOT) : null,
  };
}
const MARKS = DEFS.map((d) => ({
  main: built(d.k),
  spins: d.spins.map((s) => ({ ...s, b: built(s.k) })),
  mz: d.mz,
}));

/** glowing red as it's fired, from the muzzle back toward your hand: one amount for a whole gun, shared by its edges and its faces */
type Warm = { value: number };
const ALONG = `float warmK(float z) {
  float w = smoothstep(${(-zOf(70)).toFixed(4)}, ${(-zOf(275)).toFixed(4)}, -z);
  return clamp(uWarm * 1.7 - (1.0 - w) * 1.55, 0.0, 1.0);
}`;
/** a line material's lines turn red with it */
function warmLines(m: LineMaterial, u: Warm) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uWarm = u;
    s.vertexShader = `uniform float uWarm;\n${ALONG}\n${s.vertexShader}`.replace(
      /vColor\.xyz = [^;]+;/,
      (q) => `${q}\n float wk = warmK(position.y < 0.5 ? instanceStart.z : instanceEnd.z);\n vColor.xyz = mix(vColor.xyz, mix(vec3(0.6, 0.02, 0.015), vec3(1.0, 0.1, 0.05), wk), min(1.0, wk * 1.6));`,
    );
  };
  m.customProgramCacheKey = () => 'warm';
}
/** the dark faces: they hide what's behind the gun, and sit back a touch so the edges draw cleanly on them */
const FILL = new THREE.MeshBasicMaterial({
  color: 0x03060e,
  polygonOffset: true,
  polygonOffsetFactor: 1,
  polygonOffsetUnits: 1,
});

const LIGHT_OFF = new THREE.Color(0.07, 0.11, 0.14),
  LIGHT_ON = new THREE.Color(0.18, 0.9, 1),
  LIGHT_DIM = new THREE.Color(0.08, 0.38, 0.45),
  LIGHT_LOW = new THREE.Color(1, 0.68, 0.12),
  LOCK_ON = new THREE.Color(1, 1, 1),
  LOCK_OFF = new THREE.Color(0.1, 0.3, 0.36);

type MakeMat = (w: number, additive?: boolean) => LineMaterial;

/** one hand's cannon */
export class Gun {
  /** follows the controller; recoil moves the body inside it */
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly marks: { grp: THREE.Group; spins: { g: THREE.Group; d: Spin }[]; mz: THREE.Vector3[] }[];
  private readonly edgeMat: LineMaterial;
  private readonly glowMat: LineMaterial;
  private readonly pulseMat: LineMaterial;
  private readonly lights: THREE.MeshBasicMaterial[] = [];
  private readonly lockMat = new THREE.MeshBasicMaterial({ color: LOCK_OFF });
  private readonly warm: Warm = { value: 0 };
  private heat = 0;
  private spinV = 0;
  private spinA = 0;
  /** how far its gears, shrouds, drum and dish have run: they only turn while it fires (held while Reduce motion is on) */
  private runT = 0;
  private drive = 0;
  private pulsePh = 0;
  private tier = 1;

  constructor(lineMat: MakeMat) {
    this.edgeMat = lineMat(2.5, false);
    this.glowMat = lineMat(4, true);
    this.pulseMat = lineMat(3, true);
    for (const m of [this.edgeMat, this.glowMat, this.pulseMat]) warmLines(m, this.warm);
    const fill = FILL.clone();
    fill.onBeforeCompile = (s) => {
      s.uniforms.uWarm = this.warm;
      s.vertexShader = `uniform float uWarm;\nvarying float vWarm;\n${ALONG}\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWarm = warmK(position.z);');
      s.fragmentShader = `varying float vWarm;\n${s.fragmentShader}`.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb += vec3(0.2, 0.004, 0.003) * vWarm * vWarm;');
    };
    fill.customProgramCacheKey = () => 'warmfill';
    this.root.add(this.body);
    this.marks = MARKS.map((m) => {
      const grp = new THREE.Group(),
        add = (b: Built, to: THREE.Group) => {
          to.add(new THREE.Mesh(b.fill, fill));
          const e = new LineSegments2(b.edge, this.edgeMat);
          e.frustumCulled = false;
          to.add(e);
          if (b.glow) {
            const g = new LineSegments2(b.glow, this.glowMat);
            g.frustumCulled = false;
            g.renderOrder = 2;
            to.add(g);
          }
          if (b.pulse) {
            const p = new LineSegments2(b.pulse, this.pulseMat);
            p.frustumCulled = false;
            p.renderOrder = 2;
            to.add(p);
          }
        };
      add(m.main, grp);
      const spins = m.spins.map((s) => {
        const sg = new THREE.Group();
        sg.position.y = yOf(s.y);
        if (s.axis === 'y') sg.position.z = zOf(s.x ?? X0);
        add(s.b, sg);
        grp.add(sg);
        return { g: sg, d: s };
      });
      grp.visible = false;
      this.body.add(grp);
      return { grp, spins, mz: m.mz.map(([x, y]) => new THREE.Vector3(0, yOf(y), zOf(x))) };
    });
    this.marks[0].grp.visible = true;
    /* five ammunition lights along the top, and the lock-on light at the front */
    const pip = new THREE.BoxGeometry(5 * S, 3 * S, 5 * S);
    for (let i = 0; i < 5; i++) {
      const m = new THREE.MeshBasicMaterial({ color: LIGHT_DIM }),
        p = new THREE.Mesh(pip, m);
      p.position.set(0, yOf(-66), zOf(18 + i * 7.5));
      this.lights.push(m);
      this.body.add(p);
    }
    const lock = new THREE.Mesh(new THREE.OctahedronGeometry(5 * S), this.lockMat);
    lock.position.set(0, yOf(-46), zOf(88));
    this.body.add(lock);
  }

  /** follow the game: the Mark, recoil (0 to 1, as G.rec), the ammunition, whether this gun is locked on and
      whether Reduce motion is on (then the pulse holds steady), and how red it glows */
  update(tier: number, rec: number, dt: number, ammo: number, locked: boolean, calm = false, warm = 0) {
    this.warm.value = warm;
    const t = Math.min(4, Math.max(1, tier));
    if (t !== this.tier) {
      this.marks[this.tier - 1].grp.visible = false;
      this.marks[t - 1].grp.visible = true;
      this.tier = t;
    }
    /* kick back and up, then settle */
    this.body.position.z = rec * 0.022;
    this.body.rotation.x = rec * 0.06;
    /* heat builds while you keep firing and cools when you stop */
    this.heat += (Math.min(1, rec * 1.8) - this.heat) * Math.min(1, dt * 0.9);
    const h = this.heat;
    this.edgeMat.color.setRGB(1 + h * 0.6, 1 + h * 0.3, 1);
    this.glowMat.color.setRGB(1 + h * 1.6, 1 + h * 0.15, 1 - h * 0.55);
    /* the cables' pulse: a slow throb at rest, quicker as the gun heats (under 3 a second, so never a flash) */
    /* (its gears catch as it fires, and stop soon after) */
    const firing = rec > 0.04;
    this.drive += ((firing ? 1 : 0) - this.drive) * Math.min(1, dt * (firing ? 9 : 3.5));
    if (!firing && this.drive < 0.03) this.drive = 0;
    if (!calm) this.runT += dt * this.drive * 1.6;
    this.pulsePh += dt * (calm ? 0 : 3 + h * 9);
    const pb = calm ? 0.8 : 0.55 + 0.45 * Math.sin(this.pulsePh);
    this.pulseMat.color.setRGB(pb * (1 + h * 1.4), pb * (1 + h * 0.1), pb * (1 - h * 0.5));
    /* a rotary spins up while it fires and winds down after */
    this.spinV += (rec * 40 - this.spinV) * Math.min(1, dt * (rec > 0 ? 6 : 2.6));
    if (!firing && this.spinV < 0.4) this.spinV = 0;
    this.spinA += this.spinV * dt;
    for (const { g, d } of this.marks[t - 1].spins) {
      const a = this.spinA * d.rate + this.runT * d.run;
      if (d.axis === 'y') g.rotation.y = a;
      else g.rotation.z = a;
    }
    const full = AMMO[t] || 0,
      lit = full ? Math.ceil((5 * Math.max(0, ammo)) / full) : 5,
      col = !full ? LIGHT_DIM : ammo <= 5 ? LIGHT_LOW : LIGHT_ON;
    this.lights.forEach((m, i) => m.color.copy(i < lit ? col : LIGHT_OFF));
    this.lockMat.color.copy(locked ? LOCK_ON : LOCK_OFF);
  }

  /** where the shots leave: the muzzle (between them, on a gun with two), in world space */
  muzzle(out: THREE.Vector3) {
    const mz = this.marks[this.tier - 1].mz;
    out.set(0, 0, 0);
    for (const m of mz) out.add(m);
    out.multiplyScalar(1 / mz.length);
    return this.body.localToWorld(out);
  }
}
