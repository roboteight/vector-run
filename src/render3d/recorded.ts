/* Three.js models rebuilt from what the 2D renderer recorded (see render/record.ts): every closed part becomes a
   dark faceted crystal (one convex hull per connected piece, so spikes stay spikes) with neon edges and white-hot
   vertex points; open lines become glowing tubes; hearts glow. Same look as the hand-built models in
   enemies3d.ts, and the same shapes and poses as the 2D look, frame by frame. */
import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import type { Part } from '../render/record';
import { parts, trackLine } from './enemies3d';

/* materials are shared between frames; geometry is rebuilt each frame and thrown away */
const BODY = new Map<string, THREE.MeshStandardMaterial>(),
  EDGE = new Map<string, LineMaterial>(),
  GLOW = new Map<string, THREE.MeshBasicMaterial>(),
  DOTS = new THREE.PointsMaterial({ color: 0xffffff, size: 3, sizeAttenuation: false, toneMapped: false }),
  CORE_GEO = new THREE.IcosahedronGeometry(1, 1);

function body(col: string, hot: boolean, heart: boolean) {
  const k = `${col}|${hot}|${heart}`;
  let m = BODY.get(k);
  if (!m) {
    const c = new THREE.Color(col);
    m = new THREE.MeshStandardMaterial({
      color: c.clone().multiplyScalar(heart ? 0.5 : 0.16),
      emissive: c.clone().multiplyScalar(hot ? 1.4 : heart ? 0.7 : 0.12),
      metalness: 0.3,
      roughness: 0.45,
      flatShading: true,
      transparent: true,
      opacity: 0.92,
    });
    BODY.set(k, m);
  }
  return m;
}
function edge(col: string, hot: boolean, lw: number) {
  const w = Math.round(lw * 10) / 10,
    k = `${col}|${hot}|${w}`;
  let m = EDGE.get(k);
  if (!m) {
    const c = new THREE.Color(col);
    m = new LineMaterial({
      color: (hot ? c.clone().lerp(new THREE.Color(0xffffff), 0.7) : c.clone()).multiplyScalar(1.6),
      linewidth: 2.4 * w,
      toneMapped: false,
      /* the stage mirrors z, which would otherwise flip the line quads away from the camera */
      side: THREE.DoubleSide,
    });
    trackLine(m);
    EDGE.set(k, m);
  }
  return m;
}
function glowMat(col: string, k = 1.3) {
  const key = `${col}|${k}`;
  let m = GLOW.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), toneMapped: false });
    GLOW.set(key, m);
  }
  return m;
}

/** the polylines hidden in a list of edge pairs (each run of joined edges) */
function runs(p: Part): THREE.Vector3[][] {
  const out: THREE.Vector3[][] = [];
  let cur: THREE.Vector3[] = [],
    end = -1;
  for (let i = 0; i < p.e.length; i += 2) {
    const a = p.e[i],
      b = p.e[i + 1];
    if (a !== end) {
      if (cur.length > 1) out.push(cur);
      cur = [new THREE.Vector3(...p.v[a])];
    }
    cur.push(new THREE.Vector3(...p.v[b]));
    end = b;
  }
  if (cur.length > 1) out.push(cur);
  return out;
}

/** build one frame's models; heart is the colour whose solid parts glow (a boss's core) */
/** the faces of a solid model (vehicles, bosses), filled in their own shade, so what's behind them doesn't show through */
const FILL = new Map<string, THREE.MeshBasicMaterial>();
function fillMat(col: string) {
  let m = FILL.get(col);
  if (!m) {
    if (FILL.size > 400) {
      for (const q of FILL.values()) q.dispose();
      FILL.clear();
    }
    FILL.set(col, (m = new THREE.MeshBasicMaterial({ color: new THREE.Color(col), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 })));
  }
  return m;
}
export function buildRecorded(list: Part[], heart?: string): THREE.Group {
  const g = new THREE.Group();
  for (const p of list) {
    const tube = p.tube;
    if (tube) {
      for (const pts of runs(p)) {
        if (pts.length < 2) continue;
        const curve = new THREE.CatmullRomCurve3(pts),
          thick = tube > 0.4;
        g.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(curve, Math.max(4, pts.length * 6), tube, thick ? 10 : 6, false),
            /* the eel's body is a thick glassy tube like the crystals; slim tubes glow */
            thick ? body(p.col, !!p.hot, false) : glowMat(p.col),
          ),
        );
        if (thick) {
          /* two glowing rails along the eel's flanks, as in the 2D look */
          for (const side of [-1, 1]) {
            const rail = pts.map((q) => q.clone().add(new THREE.Vector3(0, side * tube * 0.92, 0)));
            g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rail), pts.length * 6, 0.06, 5), glowMat(p.col, 1.6)));
          }
        }
      }
      continue;
    }
    if (p.solid) {
      const isHeart = !!heart && p.col === heart;
      for (const piece of parts({ v: p.v, e: p.e })) {
        if (piece.length < 4) continue;
        try {
          g.add(new THREE.Mesh(new ConvexGeometry(piece.map((i) => new THREE.Vector3(...p.v[i]))), body(p.col, !!p.hot, isHeart)));
        } catch {
          /* flat pieces have no hull: they keep just their edges */
        }
      }
      g.add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p.v.flat(), 3)), DOTS));
    }
    if (p.faces && p.fill && !p.solid) {
      const tri: number[] = [];
      for (const f of p.faces) for (let i = 1; i + 1 < f.length; i++) for (const j of [f[0], f[i], f[i + 1]]) tri.push(...p.v[j]);
      if (tri.length) g.add(new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(tri, 3)), fillMat(p.fill)));
    }
    const pos: number[] = [];
    for (let i = 0; i < p.e.length; i += 2) for (const j of [p.e[i], p.e[i + 1]]) pos.push(...p.v[j]);
    if (pos.length) g.add(new LineSegments2(new LineSegmentsGeometry().setPositions(pos), edge(p.col, !!p.hot, p.lw)));
    if (p.core) {
      const c = new THREE.Mesh(CORE_GEO, glowMat(new THREE.Color(p.col).lerp(new THREE.Color(0xffffff), 0.35).getStyle(), 1.5));
      c.position.set(...p.core.at);
      c.scale.setScalar(p.core.r);
      g.add(c);
    }
  }
  return g;
}

/** throw away a frame's geometry (materials are kept for the next frame) */
export function disposeRecorded(g: THREE.Group) {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry && m.geometry !== CORE_GEO) m.geometry.dispose();
  });
}
