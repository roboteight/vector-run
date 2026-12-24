/* How the guide draws its models: the shapes the game's own drawing code recorded, as crisp lit lines with only a little glow, so every
   detail reads. The viewer and the cards below it share it, so they match. */
import * as THREE from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Part } from '../render/record';
import type { Stage } from '../render3d/stage';

/** a light glow and true colours, in place of the game's heavy bloom */
export function crisp(stage: Stage) {
  stage.renderer.toneMapping = THREE.NoToneMapping;
  Object.assign(stage.composer.passes[1] as UnrealBloomPass, { strength: 0.2, radius: 0.2, threshold: 0.35 });
}

/** one frame's shapes as a few big meshes: every face in one, and the lines in one for each width. Much quicker than one apiece */
export function batch(list: Part[], px: number, mats: Map<number, LineMaterial>, face: THREE.Material, dots: THREE.Texture, spare: THREE.SpriteMaterial[]) {
  const g = new THREE.Group(),
    pos: number[] = [],
    col: number[] = [],
    lines = new Map<number, { p: number[]; c: number[] }>(),
    tint = new Map<string, [number, number, number]>();
  let glows = 0;
  /* (the bloom goes by how bright a colour looks, so blue and purple would barely glow beside green and cyan: every colour's
     lines are brought to the same brightness, keeping their hue, and its panels kept below where they'd glow themselves) */
  const luma = (c: [number, number, number]) => Math.max(0.02, 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]),
    even = (c: [number, number, number]) => Math.max(0.45, Math.min(2.6, 0.4 / luma(c))),
    calm = (c: [number, number, number]) => Math.min(1, 0.15 / luma(c));
  const rgb = (c: string) => {
    let v = tint.get(c);
    if (!v) {
      const q = new THREE.Color(c);
      tint.set(c, (v = [q.r, q.g, q.b]));
    }
    return v;
  };
  for (const p of list) {
    if (p.faces && p.fill) {
      const f0 = rgb(p.fill),
        q = calm(f0),
        c = [f0[0] * q, f0[1] * q, f0[2] * q];
      for (const f of p.faces)
        for (let i = 1; i + 1 < f.length; i++)
          for (const j of [f[0], f[i], f[i + 1]]) {
            pos.push(...p.v[j]);
            col.push(...c);
          }
    }
    if (p.e.length) {
      /* (fine detail is thinner and dimmer than an outline) */
      const lw = p.tube ? p.tube / 0.24 : p.lw,
        w = lw <= 0.3 ? 0.8 : lw < 1 ? 1.3 : lw < 2 ? 2 : lw < 4 ? 4 : 8,
        c = rgb(p.col),
        k = (lw <= 0.3 ? 0.45 : 1) * (p.k === -1 ? 1 : even(c));
      let l = lines.get(w);
      if (!l) lines.set(w, (l = { p: [], c: [] }));
      for (let i = 0; i < p.e.length; i += 2) {
        l.p.push(...p.v[p.e[i]], ...p.v[p.e[i + 1]]);
        l.c.push(c[0] * k, c[1] * k, c[2] * k, c[0] * k, c[1] * k, c[2] * k);
      }
    }
    if (p.core && glows < 160) {
      const m = (spare[glows] ??= new THREE.SpriteMaterial({ map: dots, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })),
        s = new THREE.Sprite(m);
      glows++;
      m.color.set(p.col);
      m.opacity = 0.5;
      s.position.set(...p.core.at);
      s.scale.setScalar(p.core.r * 5);
      g.add(s);
    }
  }
  if (pos.length) {
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    q.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.add(new THREE.Mesh(q, face));
  }
  for (const [w, l] of lines) {
    let m = mats.get(w);
    if (!m) mats.set(w, (m = new LineMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    m.linewidth = w * px;
    g.add(new LineSegments2(new LineSegmentsGeometry().setPositions(l.p).setColors(l.c), m));
  }
  return {
    g,
    drop() {
      for (const c of g.children) if (c instanceof THREE.Mesh) c.geometry.dispose();
    },
  };
}

export function softDot() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!,
    r = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff');
  r.addColorStop(0.25, '#fffa');
  r.addColorStop(1, '#fff0');
  x.fillStyle = r;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
