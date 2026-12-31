/* The civilians: cars, vans, emergency vehicles and aircraft, after Chris's showroom. Each is built facing down the track (z
   forward) with its wheels on y 0, in metres or so. Plain bodies from a side outline, then the trim that makes each one itself. */
import { S, shade } from '../settings';
import type { CivKind, V3 } from '../types';
import { louvres, type Look, type Solid } from './solid';
import { spareTyre, SPOKE, tyre } from './tyre';

type P2 = [number, number];
interface Shape {
  /** the body and the glasshouse, as [along, up] from the back at the bottom round to the back at the top; and half widths */
  body: P2[];
  w: number;
  cab?: P2[];
  cw?: number;
  /** wheels: [along, half track, radius, width] */
  wh: [number, number, number, number][];
  /** arches over the wheels */
  arch?: 1;
  /** door seams and handles along the side, the height of the handles, and window pillars */
  seam?: number[];
  grip?: number[];
  gy?: number;
  pill?: number[];
  /** lamps: height and place, front and back */
  lf: P2;
  lb: P2;
  mir?: P2;
  col?: string;
}
const COLS = { police: '#58c8ff', taxi: '#ffd25a', ambulance: '#dff1ff', firetruck: '#ff9a5c', policesuv: '#58c8ff', newsheli: '#4de8ff', airliner: '#8fd3ff', privatejet: '#b6c9ff' } as Record<CivKind, string>;
/** the colour of one that always has the same */
export const civCol = (k: CivKind) => COLS[k];
export const FLYERS: CivKind[] = ['newsheli', 'airliner', 'privatejet'];
/** what each is called */
export const CIVS: [CivKind, string][] = [
  ['sedan', 'Sedan'],
  ['taxi', 'Taxi'],
  ['coupe', 'Coupe'],
  ['wagon', 'Station wagon'],
  ['sport', 'Sports car'],
  ['muscle', 'Muscle car'],
  ['suv', 'SUV'],
  ['bigsuv', 'Large SUV'],
  ['pickup', 'Pickup truck'],
  ['farmtruck', 'Farm truck'],
  ['van', 'Van'],
  ['camper', 'Camper van'],
  ['offroad', 'Off-roader'],
  ['offroadopen', 'Off-roader, top off'],
  ['hover', 'Hover car'],
  ['hoverpod', 'Hover pod'],
  ['police', 'Police car'],
  ['policesuv', 'Police SUV'],
  ['ambulance', 'Ambulance'],
  ['firetruck', 'Fire engine'],
  ['newsheli', 'News helicopter'],
  ['airliner', 'Airliner'],
  ['privatejet', 'Private jet'],
];

const SEDAN: Shape = {
  body: [[-2.66, 0.44], [2.68, 0.44], [2.76, 0.96], [2.44, 1.18], [1.12, 1.29], [-1.54, 1.31], [-2.64, 1.22]],
  w: 1.12,
  cab: [[-1.52, 1.28], [1.1, 1.28], [0.54, 1.98], [-1, 1.98]],
  cw: 1,
  wh: [[1.68, 1.14, 0.47, 0.31], [-1.68, 1.14, 0.47, 0.31]],
  seam: [0.8, -0.24, -1.08],
  grip: [0.04, -0.8],
  gy: 1.12,
  pill: [0.3, -0.4, -0.96],
  lf: [0.9, 2.76],
  lb: [0.96, -2.67],
  mir: [1.36, 0.7],
};
const OFFROAD: Shape = {
  body: [[-2.24, 0.58], [2.3, 0.58], [2.36, 1.4], [2.18, 1.58], [0.84, 1.64], [-2.22, 1.66]],
  w: 1.1,
  cab: [[-2.1, 1.62], [0.8, 1.62], [0.48, 2.42], [-2, 2.42]],
  cw: 1,
  wh: [[1.5, 1.22, 0.6, 0.42], [-1.48, 1.22, 0.6, 0.42]],
  arch: 1,
  seam: [0.55, -0.65],
  grip: [-0.28],
  gy: 1.38,
  pill: [0.42, -0.58, -1.78],
  lf: [1.24, 2.46],
  lb: [1.28, -2.25],
  mir: [1.76, 0.55],
};
const SHAPE: Partial<Record<CivKind, Shape>> = {
  sedan: SEDAN,
  taxi: SEDAN,
  police: { ...SEDAN, wh: [[1.72, 1.17, 0.48, 0.32], [-1.72, 1.17, 0.48, 0.32]] },
  hover: { ...SEDAN, wh: [] },
  sport: {
    body: [[-2.64, 0.32], [2.68, 0.26], [2.78, 0.46], [2.36, 0.74], [1.46, 0.96], [0.85, 1], [-1.15, 1.08], [-2.48, 1.02], [-2.68, 0.78]],
    w: 1.16,
    cab: [[-1.4, 1.02], [1.22, 0.94], [0.42, 1.42], [-0.42, 1.42]],
    cw: 0.88,
    wh: [[1.56, 1.24, 0.42, 0.38], [-1.58, 1.3, 0.44, 0.38]],
    seam: [0.85, -0.45],
    grip: [-0.15],
    gy: 0.84,
    lf: [0.58, 2.7],
    lb: [0.8, -2.68],
    mir: [1.06, 0.62],
  },
  suv: {
    body: [[-2.7, 0.5], [2.7, 0.5], [2.8, 1.14], [2.46, 1.42], [1.2, 1.54], [-2.64, 1.58]],
    w: 1.16,
    cab: [[-2.48, 1.54], [1.22, 1.54], [0.54, 2.32], [-2.22, 2.32]],
    cw: 1.04,
    wh: [[1.65, 1.2, 0.52, 0.34], [-1.65, 1.2, 0.52, 0.34]],
    arch: 1,
    seam: [0.78, -0.35, -1.35],
    grip: [0.05, -0.95],
    gy: 1.28,
    pill: [0.45, -0.42, -1.35],
    lf: [1.1, 2.8],
    lb: [1.2, -2.67],
    mir: [1.66, 0.72],
  },
  bigsuv: {
    body: [[-3.4, 0.56], [3.4, 0.56], [3.48, 1.3], [3.16, 1.6], [1.5, 1.72], [-3.36, 1.76]],
    w: 1.28,
    cab: [[-3.18, 1.7], [1.5, 1.7], [0.78, 2.6], [-2.94, 2.6]],
    cw: 1.16,
    wh: [[2.15, 1.32, 0.58, 0.38], [-2.15, 1.32, 0.58, 0.38]],
    arch: 1,
    seam: [0.95, -0.25, -1.52],
    grip: [0.15, -1.1],
    gy: 1.46,
    pill: [0.62, -0.38, -1.55, -2.62],
    lf: [1.26, 3.48],
    lb: [1.34, -3.38],
    mir: [1.84, 0.95],
  },
  pickup: {
    body: [[-3.22, 0.54], [3.22, 0.54], [3.3, 1.4], [3, 1.54], [1.36, 1.62], [-3.22, 1.62]],
    w: 1.22,
    cab: [[-0.9, 1.58], [1.4, 1.58], [0.86, 2.44], [-0.74, 2.44]],
    cw: 1.08,
    wh: [[1.98, 1.26, 0.56, 0.36], [-1.98, 1.26, 0.56, 0.36]],
    arch: 1,
    seam: [0.95, 0, -0.78],
    grip: [0.22, -0.52],
    gy: 1.38,
    pill: [0.55, 0, -0.58],
    lf: [1.16, 3.3],
    lb: [1.26, -3.24],
    mir: [1.76, 0.88],
  },
  van: {
    body: [[-3, 0.5], [2.9, 0.5], [3, 1.2], [2.6, 1.5], [1.7, 1.62], [-3, 1.62]],
    w: 1.24,
    cab: [[-3, 1.62], [1.72, 1.62], [0.9, 2.72], [-2.94, 2.72]],
    cw: 1.18,
    wh: [[1.9, 1.24, 0.52, 0.34], [-1.9, 1.24, 0.52, 0.34]],
    seam: [1.05, 0.05, -1.4],
    grip: [0.2, -0.1],
    gy: 1.34,
    pill: [0.95, 0.1],
    lf: [1.05, 3],
    lb: [1.3, -3.02],
    mir: [1.8, 1.2],
  },
  policesuv: {
    body: [[-2.86, 0.5], [2.86, 0.5], [2.96, 1.2], [2.6, 1.5], [1.26, 1.62], [-2.8, 1.66]],
    w: 1.2,
    cab: [[-2.64, 1.58], [1.26, 1.58], [0.58, 2.4], [-2.36, 2.4]],
    cw: 1.08,
    wh: [[1.72, 1.24, 0.54, 0.36], [-1.72, 1.24, 0.54, 0.36]],
    arch: 1,
    seam: [0.82, -0.35, -1.42],
    grip: [0.05, -0.95],
    gy: 1.34,
    pill: [0.48, -0.46, -1.48],
    lf: [1.14, 2.96],
    lb: [1.24, -2.84],
    mir: [1.74, 0.78],
  },
  /* (the city's first cars, their own shapes rebuilt to match the rest) */
  coupe: {
    body: [[-2.95, 0.42], [2.95, 0.42], [3.02, 0.82], [2.62, 1.14], [1.05, 1.25], [-1.7, 1.27], [-2.88, 1.16]],
    w: 1.26,
    cab: [[-1.75, 1.24], [1, 1.22], [0.2, 1.94], [-0.78, 1.94]],
    cw: 1.02,
    wh: [[1.86, 1.26, 0.52, 0.34], [-1.86, 1.26, 0.52, 0.34]],
    arch: 1,
    seam: [0.95, -0.7],
    grip: [-0.42],
    gy: 1.06,
    pill: [0.05, -0.72],
    lf: [0.84, 3],
    lb: [0.94, -2.96],
    mir: [1.32, 0.72],
  },
  muscle: {
    body: [[-2.98, 0.34], [2.98, 0.34], [3.04, 0.7], [2.7, 0.9], [0.6, 0.98], [-1.6, 1.04], [-2.94, 1.12], [-3.02, 0.8]],
    w: 1.36,
    cab: [[-1.62, 1], [0.52, 0.96], [-0.28, 1.5], [-0.92, 1.5]],
    cw: 1.04,
    wh: [[1.88, 1.4, 0.5, 0.4], [-1.86, 1.44, 0.58, 0.46]],
    arch: 1,
    seam: [0.5, -0.85],
    grip: [-0.6],
    gy: 0.84,
    lf: [0.66, 3.01],
    lb: [0.86, -3],
    mir: [1.12, 0.2],
  },
  camper: {
    body: [[-3.15, 0.5], [3.1, 0.5], [3.2, 1.05], [2.96, 1.5], [2.5, 1.56], [-3.15, 1.56]],
    w: 1.36,
    cab: [[-3.1, 1.52], [2.52, 1.52], [1.66, 2.76], [-2.94, 2.76]],
    cw: 1.24,
    wh: [[1.98, 1.36, 0.54, 0.34], [-1.98, 1.36, 0.54, 0.34]],
    seam: [1.5, 0.3, -1.05],
    grip: [0.5, 0.1],
    gy: 1.32,
    pill: [1.4, 0.35, -0.9, -2.1],
    lf: [1, 3.18],
    lb: [1.14, -3.17],
    mir: [1.84, 1.9],
  },
  farmtruck: {
    body: [[-3.36, 0.72], [3.34, 0.72], [3.42, 1.3], [3.1, 1.52], [1.7, 1.6], [-3.36, 1.56]],
    w: 1.4,
    cab: [[-0.4, 1.54], [1.62, 1.54], [1, 2.6], [-0.2, 2.6]],
    cw: 1.18,
    wh: [[2.1, 1.44, 0.68, 0.42], [-2.1, 1.44, 0.68, 0.42]],
    arch: 1,
    seam: [1.3, -0.25],
    grip: [0],
    gy: 1.38,
    pill: [0.8, -0.1],
    lf: [1.16, 3.42],
    lb: [1.2, -3.38],
    mir: [1.86, 1.2],
  },
  wagon: {
    body: [[-3.1, 0.62], [3.1, 0.62], [3.18, 1.2], [2.8, 1.52], [1.3, 1.66], [-3.06, 1.68]],
    w: 1.4,
    cab: [[-2.9, 1.64], [1.24, 1.64], [0.5, 2.62], [-2.62, 2.62]],
    cw: 1.2,
    wh: [[1.94, 1.42, 0.6, 0.38], [-1.94, 1.42, 0.6, 0.38]],
    arch: 1,
    seam: [0.95, -0.3, -1.45],
    grip: [0.1, -0.95],
    gy: 1.4,
    pill: [0.42, -0.36, -1.5],
    lf: [1.16, 3.17],
    lb: [1.28, -3.09],
    mir: [1.8, 0.85],
  },
  hoverpod: {
    body: [[-2.7, 0.5], [2.3, 0.44], [3, 0.72], [2.4, 1.04], [1.36, 1.18], [-1.5, 1.2], [-2.96, 0.96]],
    w: 1.26,
    cab: [[-1.46, 1.16], [1.4, 1.14], [0.5, 1.96], [-0.62, 1.96]],
    cw: 1.02,
    wh: [],
    seam: [0.7, -0.75],
    grip: [-0.5],
    gy: 0.98,
    lf: [0.72, 2.94],
    lb: [0.82, -2.9],
    mir: [1.24, 0.9],
  },
  offroad: OFFROAD,
  offroadopen: { ...OFFROAD, cab: undefined, pill: undefined },
  ambulance: {
    body: [[0.82, 0.54], [3.3, 0.54], [3.38, 1.34], [3, 1.56], [2, 1.68], [1.48, 2.42], [0.82, 2.42]],
    w: 1.2,
    wh: [[2.15, 1.3, 0.56, 0.36], [-2.05, 1.34, 0.56, 0.36]],
    seam: [1.75, 0.98],
    grip: [1.15],
    gy: 1.4,
    lf: [1.18, 3.38],
    lb: [1.12, -3.56],
    mir: [1.8, 1.5],
  },
  firetruck: {
    body: [[1.42, 0.6], [4.28, 0.6], [4.28, 2.95], [1.42, 2.95]],
    w: 1.31,
    wh: [[2.65, 1.4, 0.58, 0.36], [-1.45, 1.4, 0.58, 0.36], [-2.95, 1.4, 0.58, 0.36]],
    seam: [3.66, 2.24],
    grip: [2.42],
    gy: 1.56,
    lf: [1.05, 4.78],
    lb: [1.05, -4.6],
    mir: [2.1, 3.8],
  },
};
/* a stroke alphabet on a grid 4 wide and 6 high, for what's written on them */
const ABC: Record<string, string> = {
  A: '00 04 26 44 40|02 42', B: '00 06 36 45 44 33 03|33 42 41 30 00', C: '45 36 16 05 01 10 30 41', E: '40 00 06 46|03 33', F: '00 06 46|03 33', I: '20 26',
  L: '06 00 40', M: '00 06 23 46 40', N: '00 06 40 46', O: '10 01 05 16 36 45 41 30 10', P: '00 06 36 45 44 33 03', R: '00 06 36 45 44 33 03|23 40',
  D: '00 06 26 44 42 20 00', G: '45 36 16 05 01 10 30 41 43 23', H: '00 06|40 46|03 43', J: '46 41 30 10 01', K: '00 06|46 03 40', Q: '10 01 05 16 36 45 41 30 10|22 40', V: '06 20 46', Y: '06 23 46|23 20', Z: '06 46 00 40',
  0: '10 01 05 16 36 45 41 30 10|01 45', 1: '05 26 20|00 40', 2: '05 16 36 45 44 00 40', 3: '05 16 36 45 44 33 13|33 42 41 30 10 01', 4: '30 36 02 42', 5: '46 06 03 33 42 41 30 00',
  6: '45 36 16 05 01 10 30 41 42 33 03', 7: '06 46 10', 8: '13 04 05 16 36 45 44 33 13 02 01 10 30 41 42 33', 9: '01 10 30 41 45 36 16 05 04 13 43',
  S: '45 36 16 05 04 13 33 42 41 30 10 01', T: '06 46|26 20', U: '06 01 10 30 41 46', W: '06 10 23 30 46', X: '00 46|06 40', '-': '13 33',
};
/** words centred on c, running along u with letters h high */
export function words(txt: string, c: V3, u: V3, h: number): V3[][] {
  const k = h / 6,
    /* (an I takes less room) */
    at = [...txt].reduce<number[]>((a, ch) => [...a, a[a.length - 1] + (ch === 'I' ? 2.6 : ch === ' ' ? 3 : 5.6)], [0]),
    w = at[txt.length] - 1.6;
  return [...txt].flatMap((ch, i) =>
    (ABC[ch] ?? '').split('|').filter(Boolean).map((l) =>
      l.split(' ').map((q): V3 => {
        const a = (at[i] + +q[0] - (ch === 'I' ? 1.5 : 0) - w / 2) * k;
        return [c[0] + u[0] * a, c[1] + (+q[1] - 3) * k, c[2] + u[2] * a];
      }),
    ),
  );
}
/** (paler, for trim) */
export const pale = (c: string, k: number) => {
  const n = parseInt(c.slice(1), 16);
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * k).toString(16).padStart(2, '0')).join('')}`;
};

/** draw one. fine: 0 far away (its outline), 1 with its doors and glass, 2 with everything on it. run: how far its wheels have turned.
    reg: an aircraft's tail number. bold: an airliner with it in big letters, right across the fin */
export function drawCiv(m: Solid, k: CivKind, col: string, fine: 0 | 1 | 2, run: number, t: number, reg = '', bold = false) {
  if (FLYERS.includes(k)) return fly(m, k, col, t, reg, bold);
  const q = SHAPE[k]!,
    trim = pale(col, 0.35),
    /* (its fittings are amber, or ice blue on one that's amber already) */
    fit = /^#ff[a-d]/i.test(col) ? '#9fe6ff' : SPOKE,
    zs = q.body.map((p) => p[0]),
    front = Math.max(...zs),
    back = k === 'ambulance' ? -3.53 : k === 'firetruck' ? -4.57 : Math.min(...zs),
    /* the sides you can see are drawn over what's behind them */
    see = { r: m.sees([q.w, 1, 0], [1, 0, 0]), l: m.sees([-q.w, 1, 0], [-1, 0, 0]), f: m.sees([0, 1, front], [0, 0, 1]), b: m.sees([0, 1, back], [0, 0, -1]) },
    over = (x: number, y: number, z: number) => (Math.abs(x) > q.w * 0.9 && (x > 0 ? see.r : see.l) ? 3.2 : z > front - 0.35 && see.f ? 3 : z < back + 0.35 && see.b ? 3 : y > 1.6 ? 1.6 : 0),
    box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, c: string, o: Look = {}, d: Parameters<Solid['block']>[6] = {}) =>
      m.box([x - sx / 2, x + sx / 2, z - sz / 2, z + sz / 2], y - sy / 2, y + sy / 2, c, { dark: 0.09, lit: 0.3, lw: 0.8, bias: over(x, y, z), ...o }, d),
    rod = (a: V3, b: V3, r: number, c: string, n = 6) => m.tube(a, b, r, r, n, c, { lit: 0.42, lw: 0.7, bias: over((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2) }),
    lamp = (x: number, y: number, z: number, w: number, h: number, c: string) => {
      const s = z > 0 ? 1 : -1;
      m.face([[x - w / 2, y - h / 2, z + s * 0.05], [x + w / 2, y - h / 2, z + s * 0.05], [x + w / 2, y + h / 2, z + s * 0.05], [x - w / 2, y + h / 2, z + s * 0.05]], [x, y, z - s], c, { dark: 0.8, lit: 0.2, lw: 0.7, bias: 3.1 });
    },
    /** a solid from its side outline */
    slab = (p: P2[], w: number, c: string, o: Look, side?: (s: number) => V3[][]) => {
      const cen: V3 = [0, p.reduce((s, v) => s + v[1], 0) / p.length, p.reduce((s, v) => s + v[0], 0) / p.length];
      p.forEach(([z, y], i) => {
        const [z1, y1] = p[(i + 1) % p.length];
        m.face([[-w, y, z], [w, y, z], [w, y1, z1], [-w, y1, z1]], cen, c, o);
      });
      for (const s of [-1, 1]) m.face(p.map(([z, y]): V3 => [s * w, y, z]), cen, c, { ...o, det: side && (() => side(s)) });
    },
    /** written on both sides, reading the right way round */
    sign = (txt: string, y: number, z: number, h: number, c: string, x = q.w) => {
      if (fine < 2) return;
      for (const s of [-1, 1]) if (s > 0 ? see.r : see.l) m.lines(words(txt, [s * (x + 0.03), y, z], [0, 0, s], h), c, 1.1, 1, 3.6);
    },
    /** red one side, blue the other, taking turns (both steady with Reduce motion) */
    beacon = (y: number, z: number, w: number) => {
      const a = S.calm ? 1 : 0.55 + 0.45 * Math.sin(t * 6);
      box(0, y, z, w, 0.12, 0.36, fit);
      for (const [s, c, v] of [[-1, '#ff2a45', a], [1, '#2a8cff', S.calm ? 1 : 1.1 - a]] as [number, string, number][]) {
        box(s * w * 0.29, y + 0.05, z, w * 0.38, 0.18, 0.4, shade(c, 0.35 + 0.65 * v), { dark: 0.6, lit: 0.4, bias: 2.2 });
        if (fine) m.glow([s * w * 0.29, y + 0.12, z], 0.9, c, 0.5 * v, 2.4);
      }
    };

  /* ---------- the body ---------- */
  const arcs = (s: number): V3[][] => (q.arch ? q.wh.flatMap(([z, , r]) => [1.14, 1.32].map((e) => Array.from({ length: 11 }, (_, i): V3 => [s * q.w, r + Math.sin((i / 10) * 3.1416) * r * e, z + Math.cos((i / 10) * 3.1416) * r * e]))) : []),
    lo = Math.min(...q.body.map((p) => p[1])) + 0.12,
    gy = q.gy ?? 1.2;
  slab(q.body, q.w, col, { dark: 0.08, lit: 0.3 }, fine ? (s) => [
    ...(q.seam ?? []).map((z): V3[] => [[s * q.w, lo + 0.1, z], [s * q.w, gy + (k === 'firetruck' ? 1 : 0.16), z]]),
    [[s * q.w, lo, back + 0.5], [s * q.w, lo, front - 0.5]],
    ...arcs(s),
  ] : undefined);
  if (q.cab) slab(q.cab, q.cw!, trim, { dark: 0.05, lit: 0.14, edge: trim, bias: 1 }, fine ? (s) => (q.pill ?? []).flatMap((z): V3[][] => [-0.05, 0.05].map((e): V3[] => [[s * q.cw!, q.cab![0][1], z + e], [s * q.cw!, q.cab![2][1] - 0.05, z * 0.9 + e]])) : undefined);
  if (fine) {
    /* a grille and bonnet lines, lamps, mirrors, handles, exhausts and a plate */
    for (const s of [-1, 1]) {
      lamp(s * q.w * 0.68, q.lf[0], q.lf[1], q.w * 0.46, 0.15, '#e6fbff');
      lamp(s * q.w * 0.7, q.lb[0], q.lb[1], q.w * 0.46, 0.15, '#ff2f4a');
      if (fine < 2) continue;
      if (q.mir) {
        box(s * (q.w + 0.12), q.mir[0], q.mir[1], 0.26, 0.17, 0.26, fit);
      }
      for (const z of q.grip ?? []) box(s * (q.w + 0.02), gy, z, 0.06, 0.07, 0.24, fit);
      rod([s * q.w * 0.56, lo - 0.02, back + 0.25], [s * q.w * 0.56, lo - 0.02, back - 0.2], 0.08, fit);
    }
    if (fine > 1) box(0, q.lb[0] - 0.36, back - 0.02, 0.6, 0.24, 0.06, trim, {}, { back: louvres(0.12, 0.88, 0.25, 0.75, 0) });
  }
  const spare = (y: number, z: number, r: number) => spareTyre(m, 0, y, z, r, 0.28, trim, fit, 3.2);
  const grille = (y: number, z: number, w: number, h: number, n = 3) => box(0, y, z, w, h, 0.1, fit, {}, { front: louvres(0.06, 0.94, 0.1, 0.9, n) });

  /* ---------- what makes it what it is ---------- */
  if (fine > 1)
    ({
      sedan() {
        grille(0.86, 2.74, 0.9, 0.28);
        aerial(-0.72, 2);
      },
      coupe() {
        /* a long louvred bonnet, a lip on the boot, and twin exhausts */
        grille(0.72, 3, 1.3, 0.24);
        box(0, 1.2, 1.9, 1.1, 0.07, 1.1, trim, { bias: 1.2 }, { top: louvres(0.14, 0.86, 0.15, 0.85, 4) });
        box(0, 1.27, -2.62, 2.2, 0.1, 0.34, fit, { bias: 2 });
        for (const s of [-1, 1]) box(s * 1.27, 0.46, 0, 0.1, 0.12, 2.6, fit);
        aerial(-1.5, 1.28);
      },
      muscle() {
        /* an intake through the bonnet, stripes, side pipes and a wing on struts */
        grille(0.62, 3.02, 1.9, 0.24, 2);
        box(0, 1.12, 1.6, 0.9, 0.3, 1, fit, { bias: 1.6 }, { front: louvres(0.08, 0.92, 0.15, 0.85, 3), top: louvres(0.15, 0.85, 0.2, 0.8, 3) });
        for (const s of [-1, 1]) {
          rod([s * 1.42, 0.42, 1.1], [s * 1.42, 0.42, -1.1], 0.1, fit);
          box(s * 0.95, 1.36, -2.6, 0.08, 0.5, 0.3, fit, { bias: 2 });
          m.lines([[[s * 0.5, 0.95, 2.7], [s * 0.5, 1, 0.7]], [[s * 0.4, 1.52, -0.3], [s * 0.4, 1.52, -0.9]], [[s * 0.5, 1.07, -1.7], [s * 0.5, 1.14, -2.9]]], fit, 1, 0.8, 1.8);
        }
        box(0, 1.62, -2.68, 2.5, 0.08, 0.6, trim, { bias: 2.5 });
        box(0, 0.32, 3, 2.6, 0.08, 0.4, fit);
      },
      camper() {
        /* a pop-up roof, a stripe down its side, a roof vent and a spare on the back */
        grille(0.92, 3.18, 1.3, 0.3);
        box(0, 2.9, -0.9, 1.9, 0.24, 2.6, trim, { bias: 2 }, { left: louvres(0.06, 0.94, 0.2, 0.8, 2), right: louvres(0.06, 0.94, 0.2, 0.8, 2), top: louvres(0.3, 0.7, 0.1, 0.4, 4) });
        for (const s of [-1, 1]) if (s > 0 ? see.r : see.l) m.lines([[[s * 1.38, 0.96, 2.9], [s * 1.38, 0.96, -3]], [[s * 1.38, 1.08, 2.9], [s * 1.38, 1.08, -3]]], fit, 0.9, 0.8, 3.3);
        spare(1.2, -3.2, 0.48);
        box(0, 0.62, 3.26, 2.6, 0.22, 0.24, fit);
      },
      farmtruck() {
        /* a slatted bed behind a short cab, tall exhaust stacks and a heavy bumper */
        grille(1.14, 3.42, 1.7, 0.42, 4);
        m.face([[-1.2, 1.58, -3.26], [1.2, 1.58, -3.26], [1.2, 1.58, -0.6], [-1.2, 1.58, -0.6]], [0, 0, -2], trim, { dark: 0.02, lit: 0.03, bias: 0.8, det: louvres(0.05, 0.95, 0.04, 0.96, 6) });
        for (const s of [-1, 1]) {
          for (const y of [1.84, 2.14]) box(s * 1.32, y, -1.95, 0.08, 0.16, 2.7, fit, { bias: 1.4 });
          for (const z of [-3.2, -2, -0.74]) box(s * 1.32, 1.94, z, 0.12, 0.72, 0.12, trim, { bias: 1.5 });
          rod([s * 1.02, 1.6, -0.52], [s * 1.02, 2.96, -0.52], 0.09, fit);
          box(s * 1.44, 0.62, 0.3, 0.24, 0.1, 2.2, fit);
        }
        for (const y of [1.84, 2.14]) box(0, y, -3.28, 2.6, 0.16, 0.08, fit, { bias: 1.4 });
        box(0, 0.84, 3.5, 2.8, 0.3, 0.3, trim);
        for (const x of [-0.6, 0, 0.6]) box(x, 2.68, 0.7, 0.2, 0.12, 0.14, '#ffaa00', { dark: 0.7, bias: 2 });
      },
      wagon() {
        /* loaded roof bars, panelled sides and a step at the back */
        grille(1.08, 3.16, 1.5, 0.36);
        rails(1, 2.7, -1.05, 3.1);
        box(0, 2.86, -1.5, 1.5, 0.34, 1.5, trim, { bias: 2 }, { left: louvres(0.1, 0.9, 0.2, 0.8, 2), right: louvres(0.1, 0.9, 0.2, 0.8, 2) });
        for (const s of [-1, 1]) if (s > 0 ? see.r : see.l) m.lines([[[s * 1.42, 0.86, 1.1], [s * 1.42, 0.86, -1.2], [s * 1.42, 1.24, -1.2], [s * 1.42, 1.24, 1.1], [s * 1.42, 0.86, 1.1]]], fit, 0.9, 0.7, 3.3);
        box(0, 0.62, -3.2, 2.5, 0.16, 0.3, fit);
        aerial(-2.5, 2.64);
      },
      hoverpod() {
        /* a finned tail and intakes along its flanks */
        grille(0.7, 2.96, 0.9, 0.2, 2);
        for (const s of [-1, 1]) {
          box(s * 1.3, 0.82, -1.2, 0.16, 0.34, 1.1, fit, {}, { left: louvres(0.1, 0.9, 0.1, 0.9, 4), right: louvres(0.1, 0.9, 0.1, 0.9, 4) });
          m.face([[s * 0.9, 1.1, -1.8], [s * 1.05, 1.9, -3], [s * 1.05, 1.62, -3.3], [s * 0.9, 1, -2.9]], [0, 1.2, -2.4], trim, { dark: 0.1, lit: 0.3, two: true, bias: 2 });
        }
      },
      hover() {
        grille(0.86, 2.74, 0.9, 0.28);
        aerial(-0.72, 2);
      },
      taxi() {
        grille(0.86, 2.74, 0.9, 0.28);
        sign('TAXI', 0.86, -0.1, 0.3, '#ffe9a0');
      },
      sport() {
        /* side pods with intakes, a louvred engine cover, a splitter, a tall wing and a finned diffuser */
        for (const s of [-1, 1]) {
          box(s * 1.2, 0.76, -0.58, 0.14, 0.32, 0.78, fit, {}, { left: louvres(0.1, 0.9, 0.1, 0.9, 3), right: louvres(0.1, 0.9, 0.1, 0.9, 3) });
          box(s * 1.2, 0.3, -0.05, 0.22, 0.07, 2.65, fit);
          box(s * 0.72, 1.24, -2.35, 0.08, 0.5, 0.26, fit, { bias: 2 });
          box(s * 1.22, 1.5, -2.48, 0.05, 0.28, 0.64, trim, { bias: 2.6 });
          for (const x of [0.34, 0.58]) rod([s * x, 0.46, -2.55], [s * x, 0.46, -2.82], 0.08, fit);
        }
        for (let i = 0; i < 4; i++) box(0, 1.12 - i * 0.015, -1.4 - i * 0.24, 1.18, 0.05, 0.15, trim, { bias: 1.4 });
        box(0, 0.24, 2.66, 2.38, 0.07, 0.56, fit);
        box(0, 1.52, -2.48, 2.44, 0.07, 0.54, fit, { bias: 2.5 });
        for (let i = -2; i <= 2; i++) box(i * 0.36, 0.34, -2.68, 0.05, 0.2, 0.3, trim);
      },
      suv() {
        grille(1.04, 2.8, 1.3, 0.34);
        box(0, 0.56, 2.74, 1.65, 0.2, 0.24, trim);
        rails(0.84, 2.38, -0.84, 2.5);
        for (const z of [-1.65, -0.15]) box(0, 2.48, z, 1.7, 0.05, 0.1, trim, { bias: 2 });
        box(0, 2.38, -2.36, 1.92, 0.08, 0.4, fit, { bias: 2 });
        spare(1.34, -2.68, 0.46);
      },
      bigsuv() {
        grille(1.2, 3.46, 1.62, 0.5, 4);
        rails(0.95, 2.66, -1.06, 3.4);
        for (const s of [-1, 1]) box(s * 1.36, 0.52, 0.05, 0.24, 0.1, 2.9, fit);
        aerial(-2.35, 2.62);
      },
      pickup() {
        /* the load bed: rails, a roll bar, and the tub's floor showing dark */
        m.face([[-1, 1.63, -3.08], [1, 1.63, -3.08], [1, 1.63, -0.98], [-1, 1.63, -0.98]], [0, 0, -2], trim, { dark: 0.02, lit: 0.03, bias: 0.8, det: louvres(0.06, 0.94, 0.04, 0.96, 6) });
        for (const s of [-1, 1]) {
          box(s * 1.12, 1.7, -2, 0.16, 0.14, 2.3, trim, { bias: 1.3 });
          box(s * 1.28, 0.5, 0.15, 0.22, 0.1, 2.4, fit);
          rod([s * 0.96, 1.62, -1.5], [s * 0.96, 2.46, -1.12], 0.06, fit);
        }
        rod([-0.96, 2.46, -1.12], [0.96, 2.46, -1.12], 0.06, fit);
        for (const x of [-0.72, -0.24, 0.24, 0.72]) box(x, 2.48, 0.72, 0.14, 0.07, 0.1, '#ffaa00', { dark: 0.7, bias: 2 });
        box(0, 1.6, 2.2, 1.18, 0.1, 1.5, trim, { bias: 1 }, { top: louvres(0.15, 0.85, 0.5, 0.85, 3) });
        box(0, 0.62, 3.32, 2.46, 0.32, 0.36, trim);
        grille(1.14, 3.32, 1.42, 0.44);
        rod([-0.78, 0.86, 3.6], [-0.78, 1.34, 3.52], 0.06, fit);
        rod([0.78, 0.86, 3.6], [0.78, 1.34, 3.52], 0.06, fit);
        for (const y of [0.92, 1.28]) rod([-0.78, y, 3.58], [0.78, y, 3.58], 0.06, fit);
        box(0, 0.6, -3.3, 2.42, 0.28, 0.32, trim);
      },
      van() {
        grille(0.98, 2.98, 1.1, 0.36);
        rails(0.95, 2.78, -1.2, 3);
        for (const s of [-1, 1]) if (s > 0 ? see.r : see.l) m.lines([[[s * 1.26, 1.5, -0.1], [s * 1.26, 1.5, -2.6]]], fit, 0.9, 0.8, 3.3);
        if (see.b) m.lines([[[0, 0.7, -3.03], [0, 2.6, -3]]], trim, 0.9, 0.8, 3.2);
      },
      offroad: () => trail(),
      offroadopen() {
        /* no roof: a windscreen, the roll cage, and four seats */
        m.face([[-0.96, 1.6, 0.8], [0.96, 1.6, 0.8], [0.9, 2.4, 0.5], [-0.9, 2.4, 0.5]], [0, 2, -1], trim, { dark: 0.06, lit: 0.14, two: true, bias: 1.2 });
        for (const s of [-1, 1]) {
          rod([s * 0.88, 2.42, 0.5], [s * 0.88, 2.42, -1.9], 0.06, fit);
          rod([s * 0.88, 1.6, -0.45], [s * 0.88, 2.42, -0.45], 0.06, fit);
          rod([s * 0.88, 1.62, -2.16], [s * 0.88, 2.42, -1.86], 0.06, fit);
          for (const z of [-0.15, -1.3]) {
            box(s * 0.45, 1.68, z, 0.56, 0.16, 0.56, trim, { bias: 0.6 });
            box(s * 0.45, 2, z - 0.28, 0.56, 0.6, 0.14, trim, { bias: 0.6 });
          }
        }
        for (const z of [0.5, -0.45, -1.88]) rod([-0.88, 2.42, z], [0.88, 2.42, z], 0.055, trim);
        trail();
      },
      police() {
        ram(2.86, 0.78);
        for (const s of [-1, 1]) rod([s * 0.66, 1.24, -2.35], [s * 0.66, 2.1, -2.52], 0.025, fit, 4);
        sign('POLICE', 0.82, -0.12, 0.32, '#eaf8ff');
      },
      policesuv() {
        ram(3.04, 0.9);
        aerial(-1.65, 2.42);
        sign('POLICE', 0.96, -0.12, 0.36, '#eaf8ff');
      },
      ambulance() {
        m.face([[-1.04, 1.74, 1.96], [1.04, 1.74, 1.96], [1.04, 2.34, 1.54], [-1.04, 2.34, 1.54]], [0, 1.4, 1], trim, { dark: 0.1, lit: 0.2, bias: 1.8 });
        grille(1.02, 3.36, 1.1, 0.32);
        box(0, 3.06, -1.05, 1.35, 0.26, 1.65, trim, { bias: 2 }, { top: louvres(0.1, 0.9, 0.1, 0.9, 5) });
        box(0, 0.58, -3.66, 2.35, 0.14, 0.4, fit);
        if (see.b) m.lines([[[0, 0.85, -3.56], [0, 2.8, -3.56]], [[-0.9, 1.9, -3.56], [-0.9, 2.6, -3.56], [-0.2, 2.6, -3.56], [-0.2, 1.9, -3.56], [-0.9, 1.9, -3.56]], [[0.9, 1.9, -3.56], [0.9, 2.6, -3.56], [0.2, 2.6, -3.56], [0.2, 1.9, -3.56], [0.9, 1.9, -3.56]]], trim, 0.9, 0.9, 3.4);
        sign('AMBULANCE', 2.58, -1.35, 0.32, '#ff5a70', 1.29);
      },
      firetruck() {
        /* the glass and a deep bumper, shuttered lockers, hose pipes and pump, then the turntable and its ladder */
        m.face([[-1.18, 1.76, 4.31], [1.18, 1.76, 4.31], [1.18, 2.62, 4.31], [-1.18, 2.62, 4.31]], [0, 2, 2], trim, { dark: 0.1, lit: 0.2, bias: 3 });
        box(0, 0.72, 4.5, 2.74, 0.42, 0.5, trim);
        grille(1.3, 4.3, 1.3, 0.5, 4);
        for (const s of [-1, 1]) {
          for (const z of [-3.6, -2.1, -0.6, 0.6]) box(s * 1.33, 1.85, z, 0.1, 1, z > 0.5 ? 0.85 : 1.25, trim, {}, { left: louvres(0.06, 0.94, 0.06, 0.94, 6), right: louvres(0.06, 0.94, 0.06, 0.94, 6) });
          rod([s * 1.45, 1.08, -3.7], [s * 1.45, 1.08, 1], 0.12, fit, 8);
          for (const z of [-3.4, -1.3, 0.65]) rod([s * 1.45, 1.08, z - 0.08], [s * 1.45, 1.08, z + 0.08], 0.19, trim, 8);
          box(s * 1.38, 0.72, -4.2, 0.26, 0.9, 0.34, fit);
          rod([s * 0.36, 2.66, -1.7], [s * 0.36, 3.3, -2.5], 0.12, fit);
          /* a ladder: two rails each side with posts between, rising toward the front */
          const at = (u: number, h: number): V3 => [s * 0.48, 3 + u * 0.13 + h, -3.4 + u];
          rod(at(0, 0), at(8.1, 0), 0.08, fit, 4);
          rod(at(0, 0.48), at(7.8, 0.48), 0.05, trim, 4);
          m.lines(Array.from({ length: 8 }, (_, i): V3[] => [at(0.3 + i * 1.04, 0), at(0.3 + i * 1.04, 0.48)]), col, 0.9, 0.9, 2.2);
        }
        m.tube([0, 2.57, -2.95], [0, 2.95, -2.95], 1.08, 0.95, 10, trim, { lit: 0.4, lw: 0.8, bias: 1.8 });
        m.lines(Array.from({ length: 14 }, (_, i): V3[] => [-1, 1].map((s): V3 => [s * 0.48, 3 + (0.2 + i * 0.58) * 0.13, -3.2 + i * 0.58])), trim, 1, 0.9, 2.2);
        sign('FIRE RESCUE', 2.46, -1.5, 0.24, '#fff0c8', 1.31);
      },
    } as Partial<Record<CivKind, () => void>>)[k]?.();
  /* the parts big enough to see from a long way off */
  if (k === 'ambulance') {
    box(0, 1.82, -1.35, 2.58, 2.15, 4.35, col, { dark: 0.09, lit: 0.3, bias: 0 });
    if (fine)
      for (const s of [-1, 1])
        for (const [h, d] of [[0.95, 0.28], [0.28, 0.95]])
          m.face([[s * 1.31, 1.7 - h / 2, -1.35 - d / 2], [s * 1.31, 1.7 - h / 2, -1.35 + d / 2], [s * 1.31, 1.7 + h / 2, -1.35 + d / 2], [s * 1.31, 1.7 + h / 2, -1.35 - d / 2]], [0, 1.7, -1.35], '#ff2f4a', { dark: 0.8, lit: 0.2, lw: 0, bias: 3 });
    beacon(2.5, 1.2, 1.7);
    beacon(2.98, -3.2, 2);
  }
  if (k === 'firetruck') {
    box(0, 1.58, -1.65, 2.62, 1.98, 5.85, col, { dark: 0.08, lit: 0.3, bias: 0 }, { back: louvres(0.12, 0.88, 0.35, 0.9, 6) });
    beacon(3.02, 3.5, 2.2);
  }
  if (k === 'police') beacon(2.04, -0.2, 1.48);
  if (k === 'policesuv') beacon(2.46, -0.4, 1.6);
  if (k === 'taxi' && fine) {
    box(0, 2.14, -0.2, 0.9, 0.28, 0.3, '#ffdd00', { dark: 0.75, lit: 0.25, bias: 2 });
    if (fine > 1) for (const [z, u, on] of [[-0.37, 1, see.b], [-0.03, -1, see.f]] as [number, number, boolean][]) if (on) m.lines(words('TAXI', [0, 2.14, z], [u, 0, 0], 0.17), '#1a1400', 1, 1, 2.8);
  }
  if ((k === 'hover' || k === 'hoverpod')) {
    /* four lift fans out on arms where the wheels would be, blades turning, and two jets at the back */
    for (const s of [-1, 1]) {
      for (const z of [-1.7, 1.7]) {
        const c: V3 = [s * 1.55, 0.42, z];
        if (fine) {
          m.tube([s * 0.8, 0.45, z], [s * 1.1, 0.45, z], 0.13, 0.13, 6, trim, { lit: 0.3, lw: 0.8 });
          m.tube([c[0], 0.2, z], [c[0], 0.62, z], 0.5, 0.62, 12, trim, { lit: 0.3, lw: 0.9 });
          const spin = S.calm ? 0.4 : t * 14;
          m.lines(
            [0, 1, 2].map((i) => {
              const a = spin + (i * Math.PI) / 3;
              return [
                [c[0] - Math.cos(a) * 0.52, 0.64, z - Math.sin(a) * 0.52],
                [c[0] + Math.cos(a) * 0.52, 0.64, z + Math.sin(a) * 0.52],
              ] as V3[];
            }),
            '#4de8ff',
            1,
            1,
            1.5,
          );
        }
        m.glow([c[0], 0.05, z], 1.2, '#4de8ff', 0.6);
      }
      if (fine) m.tube([s * 0.5, 0.75, -2.3], [s * 0.5, 0.75, -2.85], 0.24, 0.3, 8, trim, { lit: 0.35, lw: 0.9 });
      m.glow([s * 0.5, 0.75, -3], 0.8, '#ff8a3d', 0.7);
    }
  }

  /* ---------- the wheels ---------- */
  for (const [z, x, r, w] of q.wh)
    for (const s of [-1, 1]) {
      if (fine) tyre(m, s * (x - w / 2), s * (x + w / 2), r, z, r, trim, run / r, { n: fine > 1 ? 14 : 9, rim: fit, bias: 4 });
      else m.lines([[[s * x, 0.05, z - r * 0.8], [s * x, 0.05, z + r * 0.8]]], trim, 1.4);
    }

  function aerial(z: number, y: number) {
    m.face([[0, y, z + 0.22], [0, y, z - 0.2], [0, y + 0.3, z - 0.18]], [0.1, y, z], fit, { two: true, lw: 0.8, bias: 2 });
  }
  function rails(x: number, y: number, z: number, l: number) {
    for (const s of [-1, 1]) box(s * x, y + 0.08, z, 0.08, 0.12, l, fit, { bias: 1.9 });
  }
  function trail() {
    /* round lamps, a seven-slot grille, a winch bumper and the spare */
    box(0, 1.16, 2.38, 1.58, 0.62, 0.1, trim);
    for (let i = -3; i <= 3; i++) box(i * 0.15, 1.16, 2.44, 0.08, 0.42, 0.08, fit);
    box(0, 0.62, 2.5, 2.38, 0.28, 0.42, fit);
    rod([-0.4, 0.8, 2.62], [0.4, 0.8, 2.62], 0.1, trim, 8);
    spare(1.42, -2.28, 0.56);
  }
  /** a push bar across the nose */
  function ram(z: number, y: number) {
    for (const s of [-1, 1]) box(s * 0.62, y, z, 0.12, 0.72, 0.2, trim);
    for (const e of [-0.14, 0.2]) box(0, y + e, z + 0.08, 1.6, 0.1, 0.12, fit);
  }
}

/* ---------- aircraft: the middle of the body at y 0 ---------- */
function fly(m: Solid, k: CivKind, col: string, t: number, reg: string, bold: boolean) {
  const trim = pale(col, 0.35),
    fit = SPOKE,
    /** a round body from [along, radius, height] */
    hull = (st: [number, number, number][], n: number, sx = 1, sy = 1) => {
      const ring = ([z, r, y]: [number, number, number]) => Array.from({ length: n }, (_, i): V3 => [Math.cos(((i + 0.5) / n) * 6.2832) * r * sx, y + Math.sin(((i + 0.5) / n) * 6.2832) * r * sy, z]);
      for (let j = 0; j + 1 < st.length; j++) {
        const a = ring(st[j]),
          b = ring(st[j + 1]),
          c: V3 = [0, (st[j][2] + st[j + 1][2]) / 2, (st[j][0] + st[j + 1][0]) / 2];
        for (let i = 0; i < n; i++) {
          const e = (i + 1) % n;
          m.face([a[i], a[e], b[e], b[i]], c, col, { dark: 0.08, lit: 0.32, lw: 0.9 });
        }
      }
    },
    /** a flat wing from its outline [across, along], tilting up by dy a metre */
    wing = (p: P2[], y: number, th: number, c: string, s: number, dy = 0.05) => {
      const up = p.map(([x, z]): V3 => [s * x, y + th / 2 + x * dy, z]),
        dn = p.map(([x, z]): V3 => [s * x, y - th / 2 + x * dy, z]),
        cen: V3 = [s * (p[0][0] + p[1][0]) * 0.5, y + p[1][0] * dy * 0.5, (p[0][1] + p[2][1]) / 2],
        o = { dark: 0.09, lit: 0.34, lw: 1, bias: 0.4 };
      m.face(up, cen, c, { ...o, det: (q) => [[q(0.1, 0.72), q(0.95, 0.72)], [q(0.45, 0.72), q(0.45, 0.97)]] });
      m.face(dn, cen, c, o);
      p.forEach((_, i) => {
        const j = (i + 1) % p.length;
        m.face([dn[i], dn[j], up[j], up[i]], cen, c, o);
      });
    },
    fin = (p: P2[], w: number, c: string) => {
      const cen: V3 = [0, (p[0][1] + p[2][1]) / 2, (p[0][0] + p[1][0]) / 2],
        side = (s: number) => p.map(([z, y]): V3 => [s * w, y, z]);
      m.face(side(1), cen, c, { lit: 0.34 });
      m.face(side(-1), cen, c, { lit: 0.34 });
      p.forEach((_, i) => {
        const j = (i + 1) % p.length;
        m.face([side(-1)[i], side(1)[i], side(1)[j], side(-1)[j]], cen, c, { lit: 0.34 });
      });
    },
    lights = (x: number, y: number, z: number) => {
      m.glow([-x, y, z], 0.9, '#ff2f4a', 0.9, 1);
      m.glow([x, y, z], 0.9, '#2aff88', 0.9, 1);
    },
    panes = (x: number, y: number, z0: number, step: number, n: number, h: number, w: number) => {
      for (const s of [-1, 1])
        for (let i = 0; i < n; i++) {
          const z = z0 - i * step;
          m.face([[s * x, y, z], [s * x, y, z + w], [s * x, y + h, z + w], [s * x, y + h, z]], [0, y, z], '#9ff4ff', { dark: 0.75, lit: 0.2, lw: 0.5, bias: 0.8 });
        }
    },
    /** its number, on both sides, reading the right way round */
    number = (x: number, y: number, z: number, h: number, c: string) => {
      for (const s of [-1, 1]) if (reg && m.sees([s * x, y, z], [s, 0, 0])) m.lines(words(reg, [s * x, y, z], [0, 0, s], h), c, 1, 1, 3);
    },
    spin = S.calm ? 0.4 : t * 16;
  if (k === 'newsheli') {
    hull([[2.7, 0.12, -0.05], [2.45, 0.7, -0.02], [1.7, 1.12, 0], [0.4, 1.36, 0], [-1.1, 1.2, 0.05], [-2.1, 0.66, 0.18], [-2.7, 0.42, 0.25], [-6.5, 0.18, 0.3]], 12, 0.96, 0.96);
    /* the bubble's glazing bars, the doors, and the word on them */
    for (const s of [-1, 1]) {
      m.lines([[[0, 1.1, 1.75], [0, 0.66, 2.5], [0, -0.6, 2.48]], [[s * 1, 0.45, 1.5], [s * 0.6, 0.35, 2.45]]], '#9ff4ff', 1, 0.8, 0.8);
      if (m.sees([s * 1.3, 0, 0], [s, 0, 0])) {
        m.lines([[[s * 1.34, -0.8, 0.75], [s * 1.34, 0.75, 0.75], [s * 1.3, 0.75, -0.75], [s * 1.3, -0.8, -0.75], [s * 1.34, -0.8, 0.75]]], trim, 1, 0.9, 1.4);
        m.lines(words('NEWS', [s * 1.36, 0.02, 0], [0, 0, s], 0.46), '#ffffff', 1.3, 1, 1.6);
      }
      m.tube([s * 0.55, 1.15, -0.9], [s * 0.6, 1.2, -1.85], 0.24, 0.2, 8, fit, { lit: 0.4, bias: 0.6 });
      /* skids */
      m.tube([s * 1.18, -1.68, -1.9], [s * 1.18, -1.68, 2.2], 0.08, 0.08, 7, trim, { lit: 0.4 });
      m.tube([s * 1.18, -1.68, 2.2], [s * 1.18, -1.4, 2.6], 0.08, 0.08, 7, trim, { lit: 0.4 });
      for (const z of [-0.95, 1.15]) m.tube([s * 1.18, -1.68, z], [s * 0.6, -1, z], 0.06, 0.06, 6, trim, { lit: 0.4 });
      wing([[0.1, -4.7], [1.08, -4.75], [1.08, -5.2], [0.1, -5.25]], 0.3, 0.08, trim, s, 0);
    }
    /* the camera under its nose, the gearbox, the mast and the rotors */
    m.tube([0, -1.05, 1.65], [0, -1.35, 1.65], 0.1, 0.1, 6, trim);
    m.tube([0, -1.3, 1.45], [0, -1.3, 2.05], 0.36, 0.3, 10, fit, { lit: 0.4 });
    m.glow([0, -1.3, 2.1], 0.7, '#9ff4ff', 0.6, 0.6);
    m.box([-0.46, 0.46, -1.05, 0.75], 1.1, 1.6, trim, { bias: 0.6 }, { left: louvres(0.1, 0.9, 0.2, 0.8, 4), right: louvres(0.1, 0.9, 0.2, 0.8, 4) });
    m.tube([0, 1.6, 0], [0, 2.2, 0], 0.2, 0.15, 8, fit, { bias: 0.8 });
    m.tube([0, 2.06, 0], [0, 2.28, 0], 0.34, 0.28, 8, trim, { bias: 1 });
    for (let i = 0; i < 4; i++) {
      const a = spin + i * 1.5708,
        [c, s] = [Math.cos(a), Math.sin(a)],
        e = (r: number, w: number): V3 => [c * r - s * w, 2.24 + r * 0.02, s * r + c * w];
      m.face([e(0.3, -0.12), e(5.4, -0.12), e(5.4, 0.12), e(0.3, 0.12)], [0, 1, 0], col, { two: true, lit: 0.4, lw: 0.9, bias: 1 });
    }
    fin([[-5.9, 0.35], [-6.7, 0.3], [-7.1, 1.75], [-6.55, 1.75]], 0.09, fit);
    m.tube([0.05, 0.75, -6.5], [0.36, 0.75, -6.5], 0.16, 0.16, 7, trim, { bias: 0.4 });
    for (let i = 0; i < 2; i++) {
      const a = spin * 1.3 + i * 1.5708,
        [c, s] = [Math.cos(a) * 0.85, Math.sin(a) * 0.85];
      m.face([[0.38, 0.75 + c - s * 0.09, -6.5 + s + c * 0.09], [0.38, 0.75 + c + s * 0.09, -6.5 + s - c * 0.09], [0.38, 0.75 - c + s * 0.09, -6.5 - s - c * 0.09], [0.38, 0.75 - c - s * 0.09, -6.5 - s + c * 0.09]], [0, 0.7, -6.5], fit, { two: true, bias: 0.6 });
    }
    number(0.36, 0.28, -3.75, 0.3, '#ffe2a8');
    return lights(1.12, 0.3, -4.95);
  }
  const big = k === 'airliner',
    r = big ? 0.94 : 0.6,
    L = big ? 4.6 : 3.1;
  hull(big ? [[6.3, 0.1, -0.12], [5.9, 0.5, -0.06], [5.2, 0.8, 0], [L, r, 0], [-4.6, r * 0.95, 0], [-6.2, 0.6, 0.16], [-7.6, 0.12, 0.36]] : [[4.35, 0.08, -0.1], [4, 0.32, -0.05], [3.5, 0.5, 0], [L, r, 0], [-3.1, r, 0], [-4, 0.36, 0.1], [-5, 0.08, 0.22]], 14);
  /* the flight deck's glass and the cabin windows */
  const g0 = big ? 5.72 : 3.88,
    g1 = big ? 5.02 : 3.36;
  m.face([[-r * 0.52, r * 0.36, g0], [r * 0.52, r * 0.36, g0], [r * 0.62, r * 0.86, g1], [-r * 0.62, r * 0.86, g1]], [0, 0, L], '#9ff4ff', { dark: 0.2, lit: 0.35, bias: 1, det: (q) => [[q(0.5, 0), q(0.5, 1)], [q(0.22, 0), q(0.22, 1)], [q(0.78, 0), q(0.78, 1)]] });
  panes(r * 0.985, r * 0.12, big ? 3.6 : 2.1, big ? 0.72 : 0.8, big ? 11 : 5, r * 0.26, big ? 0.32 : 0.34);
  for (const s of [-1, 1])
    if (big) {
      wing([[0.7, 1.33], [6.3, -1.55], [6.3, -2.5], [0.7, -1.02]], -0.35, 0.16, trim, s);
      m.box([s * 2.5 - 0.09, s * 2.5 + 0.09, -0.6, 1.2], -0.72, -0.25, col, { bias: 0.2 });
      m.tube([s * 2.5, -0.92, 0.1], [s * 2.5, -0.92, 1.85], 0.38, 0.48, 12, fit, { lit: 0.36, lw: 0.8, bias: 0.3 });
      engine(s * 2.5, -0.92, 1.87, 0.44, 0.08);
      wing([[0.3, -5.3], [2.75, -6.45], [2.75, -7.05], [0.3, -6.5]], 0.34, 0.1, trim, s);
    } else {
      wing([[0.42, 0.72], [4.3, -1.05], [4.3, -1.75], [0.42, -0.95]], -0.28, 0.12, trim, s, 0.04);
      /* winglets, engines on the tail, and a tailplane on top of the fin */
      m.face([[s * 4.3, -0.1, -1.05], [s * 4.3, -0.1, -1.75], [s * 4.5, 0.6, -2.05], [s * 4.5, 0.6, -1.7]], [0, 0, 1], fit, { two: true, bias: 0.6 });
      m.box([Math.min(s * 0.5, s * 0.85), Math.max(s * 0.5, s * 0.85), -2.9, -1.8], 0.14, 0.28, col, { bias: 0.3 });
      m.tube([s * 1.02, 0.22, -3.2], [s * 1.02, 0.22, -1.55], 0.26, 0.34, 12, fit, { lit: 0.36, lw: 0.8, bias: 0.4 });
      engine(s * 1.02, 0.22, -1.53, 0.31, 0.06);
      wing([[0.06, -4.1], [1.95, -4.75], [1.95, -5.3], [0.06, -5.05]], 2, 0.08, trim, s, 0);
    }
  if (big) fin([[-4.7, 0.75], [-6.9, 0.5], [-7.5, 3.1], [-6.4, 3.1]], 0.1, fit);
  else fin([[-3.1, 0.5], [-4.6, 0.3], [-5, 2], [-4.15, 2]], 0.08, fit);
  if (big && bold) onFin();
  else if (big) number(0.12, 1.42, -6.12, 0.3, '#eafcff');
  else number(0.1, 0.98, -4.08, 0.2, '#eafcff');
  lights(big ? 6.32 : 4.4, big ? -0.02 : -0.1, big ? -2 : -1.4);

  /** its number on one line right across the fin, in tall narrow letters: the fin stands clear of the smoke when it's down */
  function onFin() {
    const n = reg.length * 5.6 - 1.6;
    for (const s of [-1, 1]) {
      if (!m.sees([s * 0.12, 1.4, -6.1], [s, 0, 0])) continue;
      const at = (a: number, b: number): V3 => {
        const y = 1.38 + (b / 6) * 0.406,
          /* (the fin leans back as it rises, and so do they) */
          [front, back] = [-4.7 - (y - 0.75) * 0.723, -6.9 - (y - 0.5) * 0.23],
          k = 0.262 + 0.476 * (a / n);
        return [s * 0.12, y, s < 0 ? front + (back - front) * k : back + (front - back) * k];
      };
      m.lines([...reg].flatMap((ch, i) => (ABC[ch] ?? '').split('|').filter(Boolean).map((l) => l.split(' ').map((q) => at(i * 5.6 + +q[0], +q[1])))), '#ffffff', 1.1, 1, 4);
    }
  }
  function engine(x: number, y: number, z: number, q: number, hub: number) {
    const at = (a: number, e: number): V3 => [x + Math.cos(a) * e, y + Math.sin(a) * e, z];
    if (!m.sees([x, y, z], [0, 0, 1])) return;
    m.lines([...Array.from({ length: 6 }, (_, i): V3[] => [at(spin + i * 1.0472, hub), at(spin + i * 1.0472, q * 0.92)]), Array.from({ length: 13 }, (_, i) => at((i / 12) * 6.2832, q * 0.8))], '#cfeeff', 0.8, 0.8, 0.9);
  }
}
