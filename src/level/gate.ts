/* A forcefield gate's shape, laid out when the level is made: its outline across the track, the hexagonal
   lattice inside it, and where its two generator pylons stand. Behaviour is in game/gate.ts, drawing in
   render/gate.ts. */
import type { Biome, Gate, GatePylon, V2 } from '../types';

/** is a point inside a polygon */
export function inside(p: V2, poly: V2[]) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i],
      [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** the hexagonal lattice inside an outline: hexagons of side s, every edge whose ends are both inside */
function lattice(out: V2[], s: number, x0: number, x1: number, y0: number, y1: number): [V2, V2][] {
  const lines: [V2, V2][] = [],
    seen = new Set<string>(),
    dx = s * 1.5,
    dy = s * Math.sqrt(3);
  for (let i = 0, x = x0; x <= x1 + dx; i++, x += dx)
    for (let y = y0 - (i % 2 ? dy / 2 : 0); y <= y1 + dy; y += dy) {
      const c: V2[] = Array.from({ length: 6 }, (_, k) => [x + Math.cos((k * Math.PI) / 3) * s, y + Math.sin((k * Math.PI) / 3) * s]);
      for (let k = 0; k < 6; k++) {
        const a = c[k],
          b = c[(k + 1) % 6],
          key = [a, b]
            .map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`)
            .sort()
            .join('|');
        if (seen.has(key) || !inside(a, out) || !inside(b, out)) continue;
        seen.add(key);
        lines.push([a, b]);
      }
    }
  return lines;
}

/** a gate at z in landscape b, sector n */
export function makeGate(z: number, b: Biome, n: number): Gate {
  let out: V2[], hw: number, bot: number, top: number, pv: number;
  const open = b !== 'tube' && b !== 'hall';
  if (b === 'tube') {
    /* a disc filling the tunnel */
    out = Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2;
      return [Math.cos(a) * 9.4, Math.sin(a) * 9.4] as V2;
    });
    hw = 9.4;
    bot = -9.4;
    top = 9.4;
    pv = 0;
  } else if (b === 'hall') {
    hw = 11.6;
    bot = -5.8;
    top = 7.8;
    pv = 1;
    out = [
      [-hw, bot],
      [hw, bot],
      [hw, top],
      [-hw, top],
    ];
  } else {
    /* across the open range (in a city, across the avenue from the street up): a great pane from the ground up, between two towers */
    hw = b === 'city' ? 13 : 26;
    bot = b === 'city' ? -20 : -5;
    top = 22;
    pv = 9;
    out = [
      [-hw, bot],
      [hw, bot],
      [hw, top],
      [-hw, top],
    ];
  }
  /* (easier than it was: 30 + 6 a sector made breaking the glass a slog) */
  const max = 20 + n * 4,
    g: Gate = {
      ff: 1,
      z,
      out,
      hex: lattice(out, open ? 2.6 : 1.5, -hw, hw, bot, top),
      hw,
      bot,
      top,
      max,
      hp: max,
      hit: 0,
      open,
      pyl: [],
      cracks: [],
    };
  /* the pylons sit at its two sides, half way up */
  g.pyl = ([-1, 1] as const).map(
    (side): GatePylon => ({ gp: 1, gate: g, side, u: side * (hw + (open ? 2 : -0.6)), v: pv, hp: 6 + n, hit: 0 }),
  );
  return g;
}
