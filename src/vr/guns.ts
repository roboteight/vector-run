/* The cannons in your hands in VR: the four Marks of the flat game's forearm cannons (render/cockpit.ts), built
   in 3D from the same measurements. Dark solid bodies with glowing cyan edges, like the rest of the vector world.

   They answer to the game: each recoils as it fires, a rotary's barrels spin up, the barrels heat from cyan
   toward orange under sustained fire, five lights on top show the ammunition left (amber when it runs low) and
   a light at the front turns white while the gun is locked on to something.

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

/** the parts of one solid piece: edges, glowing edges and the dark faces */
interface Kit {
  e: number[];
  g: number[];
  f: THREE.BufferGeometry[];
}
const kit = (): Kit => ({ e: [], g: [], f: [] });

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
  return [
    { k: k1, spins: [], mz: [[266, -14]] },
    { k: k2, spins: [{ k: s2, y: -2 }], mz: [[270, -2]] },
    { k: k3, spins: [], mz: [[280, 0]] },
    {
      k: k4,
      spins: [
        { k: s4a, y: -22 },
        { k: s4b, y: 20 },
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
}
const CYAN = [0.18, 0.9, 1],
  HOT = [0.75, 1, 1];
function built(k: Kit): Built {
  const lines = (p: number[], c: number[]) => {
    const g = new LineSegmentsGeometry().setPositions(p);
    g.setColors(p.map((_, i) => c[i % 3]));
    return g;
  };
  return { fill: mergeGeometries(k.f)!, edge: lines(k.e, CYAN), glow: k.g.length ? lines(k.g, HOT) : null };
}
const MARKS = DEFS.map((d) => ({
  main: built(d.k),
  spins: d.spins.map((s) => ({ b: built(s.k), y: s.y })),
  mz: d.mz,
}));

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
  private readonly marks: { grp: THREE.Group; spins: THREE.Group[]; mz: THREE.Vector3[] }[];
  private readonly edgeMat: LineMaterial;
  private readonly glowMat: LineMaterial;
  private readonly lights: THREE.MeshBasicMaterial[] = [];
  private readonly lockMat = new THREE.MeshBasicMaterial({ color: LOCK_OFF });
  private heat = 0;
  private spinV = 0;
  private spinA = 0;
  private tier = 1;

  constructor(lineMat: MakeMat) {
    this.edgeMat = lineMat(2.5, false);
    this.glowMat = lineMat(4, true);
    this.root.add(this.body);
    this.marks = MARKS.map((m) => {
      const grp = new THREE.Group(),
        add = (b: Built, to: THREE.Group) => {
          to.add(new THREE.Mesh(b.fill, FILL));
          const e = new LineSegments2(b.edge, this.edgeMat);
          e.frustumCulled = false;
          to.add(e);
          if (b.glow) {
            const g = new LineSegments2(b.glow, this.glowMat);
            g.frustumCulled = false;
            g.renderOrder = 2;
            to.add(g);
          }
        };
      add(m.main, grp);
      const spins = m.spins.map((s) => {
        const sg = new THREE.Group();
        sg.position.y = yOf(s.y);
        add(s.b, sg);
        grp.add(sg);
        return sg;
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

  /** follow the game: the Mark, recoil (0 to 1, as G.rec), the ammunition and whether this gun is locked on */
  update(tier: number, rec: number, dt: number, ammo: number, locked: boolean) {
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
    /* a rotary spins up while it fires and winds down after */
    this.spinV += (rec * 40 - this.spinV) * Math.min(1, dt * (rec > 0 ? 6 : 1.2));
    this.spinA += this.spinV * dt;
    for (const s of this.marks[t - 1].spins) s.rotation.z = this.spinA;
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
