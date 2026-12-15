/* 3D wireframe meshes: faceted and spiky, like the concept art. A mesh is vertices plus edge index pairs. */
import { rng } from '../level/rng';
import type { EnemyType, V3 } from '../types';

export interface Mesh {
  v: V3[];
  e: number[];
}
const nrm = (p: V3): V3 => {
  const l = Math.hypot(...p);
  return p.map((c) => c / l) as V3;
};
/** connect every pair of vertices closer than max */
const edgesBy = (v: V3[], max: number) => {
  const e: number[] = [];
  for (let i = 0; i < v.length; i++)
    for (let j = i + 1; j < v.length; j++)
      if (Math.hypot(v[i][0] - v[j][0], v[i][1] - v[j][1], v[i][2] - v[j][2]) < max) e.push(i, j);
  return e;
};
/** roughen a shape so it reads as a cut crystal */
const jit = (v: V3[], amt: number, seed: number) => {
  const r = rng(seed);
  return v.map((p) => {
    const k = 1 + (r() - 0.5) * amt;
    return p.map((c) => c * k) as V3;
  });
};
const GR = (1 + Math.sqrt(5)) / 2;
export function ico(r: number, amt: number, seed: number): Mesh {
  const v = (
    [
      [-1, GR, 0],
      [1, GR, 0],
      [-1, -GR, 0],
      [1, -GR, 0],
      [0, -1, GR],
      [0, 1, GR],
      [0, -1, -GR],
      [0, 1, -GR],
      [GR, 0, -1],
      [GR, 0, 1],
      [-GR, 0, -1],
      [-GR, 0, 1],
    ] as V3[]
  ).map((p) => nrm(p).map((c) => c * r) as V3);
  return { v: jit(v, amt, seed), e: edgesBy(v, r * 1.15) };
}
function octa(r: number, amt: number, seed: number): Mesh {
  const v: V3[] = [
    [r, 0, 0],
    [-r, 0, 0],
    [0, r, 0],
    [0, -r, 0],
    [0, 0, r],
    [0, 0, -r],
  ];
  return { v: jit(v, amt, seed), e: edgesBy(v, r * 1.5) };
}
export function merge(...ms: Mesh[]): Mesh {
  const v: V3[] = [],
    e: number[] = [];
  for (const m of ms) {
    const o = v.length;
    v.push(...m.v);
    e.push(...m.e.map((i) => i + o));
  }
  return { v, e };
}
/** a three-sided spike pointing along d, starting at radius base and ending at len */
export function spike(d: V3, base: number, len: number, w: number): Mesh {
  d = nrm(d);
  const a: V3 = Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = nrm([d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]]),
    q: V3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  const v = [0, 2.094, 4.189].map(
    (t) => [0, 1, 2].map((i) => d[i] * base + (u[i] * Math.cos(t) + q[i] * Math.sin(t)) * w) as V3,
  );
  v.push(d.map((c) => c * len) as V3);
  return { v, e: [0, 1, 1, 2, 2, 0, 0, 3, 1, 3, 2, 3] };
}
/** the magenta dart ship: hex fuselage, swept wings, front prongs */
function dart(): Mesh {
  const v: V3[] = [[0, 0, -2.3]],
    e: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    v.push([Math.cos(a) * 0.75, Math.sin(a) * 0.5, -0.2]);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    v.push([Math.cos(a) * 0.45, Math.sin(a) * 0.3, 1.1]);
  }
  for (let i = 0; i < 6; i++) e.push(0, 1 + i, 1 + i, 1 + ((i + 1) % 6), 1 + i, 7 + i, 7 + i, 7 + ((i + 1) % 6));
  v.push([-2.5, -0.15, 0.9], [2.5, -0.15, 0.9], [0, 1.6, 1.25], [-1.4, 0, -1.5], [1.4, 0, -1.5]);
  e.push(13, 4, 13, 10, 14, 1, 14, 7, 15, 2, 15, 3, 15, 8, 16, 4, 16, 13, 17, 1, 17, 14);
  return { v, e };
}
/** a mesh from open polylines (each joined point to point) */
export function lines(pls: V3[][]): Mesh {
  const v: V3[] = [],
    e: number[] = [];
  for (const pl of pls) {
    const o = v.length;
    v.push(...pl);
    for (let i = 1; i < pl.length; i++) e.push(o + i - 1, o + i);
  }
  return { v, e };
}
/** squash or stretch a mesh along each axis */
const scl = (m: Mesh, sx: number, sy: number, sz: number): Mesh => ({
  v: m.v.map(([x, y, z]) => [x * sx, y * sy, z * sz] as V3),
  e: m.e,
});
const mov = (m: Mesh, dx: number, dy: number, dz: number): Mesh => ({
  v: m.v.map(([x, y, z]) => [x + dx, y + dy, z + dz] as V3),
  e: m.e,
});
const mir = (pl: V3[]): V3[] => pl.map(([x, y, z]) => [-x, y, z] as V3);
/** a ring of n points at height y */
const ringPts = (n: number, r: number, y: number, z = 0, a0 = 0): V3[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + (i / n) * 6.283;
    return [Math.cos(a) * r, y, Math.sin(a) * r + z] as V3;
  });

/** dragon head: a long horned skull with an open jaw, whiskers trailing back and a crest (facing you, -z) */
const DHEAD = (() => {
  const horn: V3[] = [
      [0.55, 0.7, 0.2],
      [1.1, 1.6, 1.2],
      [1.5, 2.3, 2.6],
      [1.3, 2.6, 3.4],
    ],
    whisker: V3[] = [
      [0.55, -0.2, -1.6],
      [1.4, -0.5, -1.2],
      [2.2, -1.1, 0],
      [2.6, -2, 1.2],
      [2.4, -2.8, 2.2],
    ],
    brow: V3[] = [
      [0.3, 0.55, -0.9],
      [0.75, 0.75, -0.3],
      [0.9, 0.45, 0.4],
    ];
  return merge(
    scl(ico(1.05, 0.25, 61), 1, 0.8, 1.7),
    lines([
      horn,
      mir(horn),
      whisker,
      mir(whisker),
      brow,
      mir(brow),
      /* the lower jaw, hanging open */
      [
        [0.6, -0.5, 0.4],
        [0.45, -1.3, -1.2],
        [0, -1.45, -1.7],
        [-0.45, -1.3, -1.2],
        [-0.6, -0.5, 0.4],
      ],
      /* the crest along the top of the skull */
      [
        [0, 0.8, -0.6],
        [0, 1.5, -0.1],
        [0, 0.85, 0.3],
        [0, 1.7, 0.8],
        [0, 0.85, 1.2],
        [0, 1.4, 1.7],
        [0, 0.7, 1.8],
      ],
    ]),
    spike([0.25, -0.6, -1], 1.1, 1.9, 0.1),
    spike([-0.25, -0.6, -1], 1.1, 1.9, 0.1),
  );
})();
/** dragon body: a gem with a dorsal sail; the first two carry wings, the last a tail fan */
const dSail = (h: number): V3[] => [
  [0, 0.7, -0.6],
  [0, 0.7 + h, -0.2],
  [0, 0.7 + h * 0.6, 0.3],
  [0, 0.7 + h * 0.9, 0.7],
  [0, 0.7, 0.9],
];
const DBODY = merge(
  ico(0.85, 0.3, 67),
  lines([dSail(1.3)]),
  spike([1, -0.3, 0.3], 0.6, 1.1, 0.12),
  spike([-1, -0.3, 0.3], 0.6, 1.1, 0.12),
);
const DWING = (() => {
  const wing: V3[] = [
      [0.7, 0.2, 0],
      [2.2, 1.4, -0.2],
      [3.8, 2.4, 0.4],
      [4.6, 1.6, 0.9],
      [3.6, 0.5, 0.8],
      [2.8, 0.9, 0.9],
      [2.0, -0.1, 0.8],
      [0.7, -0.2, 0.6],
    ],
    rib: V3[] = [
      [2.2, 1.4, -0.2],
      [2.8, 0.9, 0.9],
    ];
  const k = (pl: V3[]) => pl.map(([x, y, z]) => [x * 0.72, y * 0.72, z] as V3);
  return merge(DBODY, lines([k(wing), mir(k(wing)), k(rib), mir(k(rib))]));
})();
const DTAIL = merge(
  ico(0.7, 0.3, 71),
  lines([
    [
      [0, 0.4, 0.5],
      [0.9, 1.4, 2.2],
      [0.3, 0.5, 1.6],
      [0, 0.2, 2.8],
      [-0.3, 0.5, 1.6],
      [-0.9, 1.4, 2.2],
      [0, 0.4, 0.5],
    ],
  ]),
);
/** giant eel head: a long wedge with gaping jaws full of needle teeth, gill frills and a lure */
const EHEAD = (() => {
  const upper: V3[] = [
      [1.1, 0.3, 1.2],
      [0.9, 0.5, -1.2],
      [0.3, 0.35, -2.8],
      [-0.3, 0.35, -2.8],
      [-0.9, 0.5, -1.2],
      [-1.1, 0.3, 1.2],
    ],
    lower: V3[] = upper.map(([x, y, z]) => [x * 0.95, -y - 0.6 - Math.max(0, -z) * 0.45, z * 0.95] as V3),
    teeth: V3[][] = [];
  for (let i = 0; i < 4; i++) {
    const z = -0.6 - i * 0.55,
      x = 0.85 - i * 0.15;
    for (const s of [-1, 1]) {
      teeth.push([
        [s * x, 0.4, z],
        [s * x * 0.9, -0.3, z - 0.1],
      ]);
      teeth.push([
        [s * x, -0.95 - i * 0.25, z],
        [s * x * 0.9, -0.35 - i * 0.2, z - 0.1],
      ]);
    }
  }
  const gill: V3[] = [
    [1.2, 0.6, 0.6],
    [2.1, 1.3, 1.3],
    [1.6, 0.4, 1.4],
    [2.3, 0, 1.8],
    [1.6, -0.4, 1.6],
    [2.0, -1.1, 2.0],
    [1.1, -0.6, 1.6],
  ];
  return merge(
    lines([upper, lower, gill, mir(gill), ...teeth]),
    scl(ico(1.1, 0.2, 83), 1, 0.75, 1.2),
    /* the lure: a stalk from the brow ending in a bead */
    lines([
      [
        [0, 0.8, 0],
        [0, 2.2, -0.8],
        [0, 2.6, -2],
        [0, 2.1, -2.6],
      ],
    ]),
    mov(ico(0.3, 0.1, 89), 0, 1.9, -2.7),
  );
})();
/** giant eel body: a flattened ring with a fin ribbon above and below */
const EBODY = merge(
  scl(ico(1.15, 0.15, 91), 0.85, 1, 1.2),
  lines([
    [
      [0, 1, -0.9],
      [0, 1.9, -0.4],
      [0, 1.6, 0.2],
      [0, 2.1, 0.7],
      [0, 1, 1.1],
    ],
    [
      [0, -1, -0.6],
      [0, -1.6, 0],
      [0, -1, 0.8],
    ],
  ]),
);
/** lantern jelly: a scalloped bell with ribs and a glowing heart (its tentacles are drawn live) */
const JELLY = (() => {
  const top: V3 = [0, 1.4, 0],
    mid = ringPts(10, 1.5, 0.75),
    rim: V3[] = Array.from({ length: 21 }, (_, i) => {
      const a = (i / 20) * 6.283,
        r = i % 2 ? 2.25 : 1.95;
      return [Math.cos(a) * r, i % 2 ? -0.45 : -0.15, Math.sin(a) * r] as V3;
    }),
    ribs: V3[][] = [];
  for (let i = 0; i < 10; i++) ribs.push([top, mid[i], rim[i * 2]]);
  return merge(lines([mid, rim, ...ribs]), ico(0.55, 0.3, 97));
})();
/** glider ray: broad flapping wings, horn-like head fins and a whip tail (the wings flap live) */
const MANTA = (() => {
  const outline: V3[] = [
      [0, 0.1, -1.6],
      [1.1, 0.15, -1.2],
      [2.4, 0.1, -0.6],
      [3.8, 0, 0.3],
      [2.6, 0, 0.6],
      [1.2, 0, 1.1],
      [0.5, 0, 1.6],
      [0, 0, 1.7],
    ],
    full = [...outline, ...mir(outline).reverse().slice(1)],
    back: V3[] = [
      [0, 0.35, -1.2],
      [0, 0.45, 0],
      [0, 0.2, 1.4],
    ],
    tail: V3[] = [
      [0, 0, 1.7],
      [0, 0.1, 3],
      [0, 0.3, 4.6],
      [0, 0.6, 6],
    ],
    horn: V3[] = [
      [0.45, 0.1, -1.5],
      [0.75, 0.05, -2.4],
      [0.5, -0.2, -2.6],
    ],
    spar: V3[] = [
      [0, 0.35, -0.6],
      [2.4, 0.1, -0.6],
    ];
  return lines([
    full,
    back,
    tail,
    horn,
    mir(horn),
    spar,
    mir(spar),
    [
      [0, 0.35, 0.4],
      [3.8, 0, 0.3],
    ],
    [
      [0, 0.35, 0.4],
      [-3.8, 0, 0.3],
    ],
  ]);
})();
/** chained enemies pick a model by their place in the chain: head, (dragon) winged shoulders, body, tail */
export function chainMesh(type: 'worm' | 'dragon' | 'eel', idx: number, n: number): Mesh {
  if (type === 'worm') return idx ? MESH.worm : WHEAD;
  if (type === 'dragon') return idx === 0 ? DHEAD : idx <= 2 ? DWING : idx === n - 1 ? DTAIL : DBODY;
  return idx === 0 ? EHEAD2 : idx >= n - 3 ? ETAIL[idx - (n - 3)] : EBODY2;
}
/** the giant eel is giant: its models at full size, the last three segments tapering */
const EHEAD2 = scl(EHEAD, 2.4, 2.4, 2.4),
  EBODY2 = scl(EBODY, 2.2, 2.2, 2.2),
  ETAIL = [0.8, 0.6, 0.42].map((k) => scl(EBODY2, k, k, 1));
export const MESH: Record<Exclude<EnemyType, 'pu' | 'raider'>, Mesh> = {
  grub: merge(ico(1.25, 0.4, 11), spike([0, 1, 0.25], 0.9, 1.8, 0.18), spike([0, -1, 0.25], 0.9, 1.8, 0.18)),
  wisp: merge(
    ico(0.85, 0.25, 23),
    ...(
      [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1],
      ] as V3[]
    ).map((d) => spike(d, 0.65, 2.15, 0.28)),
  ),
  imp: dart(),
  dragon: DBODY,
  eel: scl(EBODY, 2.2, 2.2, 2.2),
  jelly: JELLY,
  manta: MANTA,
  /* worm body segment: a small gem with side fins */
  worm: merge(ico(0.95, 0.3, 41), spike([1, 0, 0], 0.7, 1, 0.16), spike([-1, 0, 0], 0.7, 1, 0.16)),
  orb: merge(
    ico(1.6, 0.35, 37),
    ...(
      [
        [1, 0.35, 0],
        [-1, 0.35, 0],
        [0, 1, 0.2],
        [0.2, -1, -0.3],
      ] as V3[]
    ).map((d) => spike(d, 1.3, 3.3, 0.5)),
  ),
};
/** neon worm head: a faceted skull with mandibles reaching toward you and a crest */
export const WHEAD: Mesh = merge(
  ico(1.35, 0.35, 57),
  spike([0.55, -0.15, -1], 0.9, 1.9, 0.18),
  spike([-0.55, -0.15, -1], 0.9, 1.9, 0.18),
  spike([0, 1, 0.3], 1.1, 1.3, 0.2),
);
export const ROCK = ico(1, 0.55, 77);
export const BIT = octa(1, 0.6, 5);
/** tumble speeds per enemy type */
export const SPIN: Partial<Record<EnemyType, [number, number]>> = {
  grub: [0.9, 0.6],
  jelly: [0.25, 0],
  wisp: [1.6, 0.9],
  orb: [0.5, 0.35],
};
