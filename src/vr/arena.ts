/* The dogfight arena in the headset: the same open sky as the flat view (render/airfight.ts): a neon ground grid, the
   yellow fence and beacon pylons round the edge of the combat area, and mountains beyond. Here it goes all the way
   round you, since you can turn your head, with solid ground and hills, and stars overhead. The level horizon and
   the stars are also something steady to look at while you turn, for comfort. */
import type { Placed } from '../render/globe';
import { carSmoke } from '../render/below';
import { towersVR } from '../render/towers';
import { iceHall } from '../render/whiteout';
import { isDunes } from '../level/dunes';
import { isMoon } from '../level/moon';
import { isCityOfBone } from '../level/hive';
import { BANDS, PLANET } from '../render/ice';
import { MOONS } from '../render/worm';
import { cutSpace } from '../game/strikeCut';
import type * as THREE from 'three';
import { P, S, shade } from '../settings';
import { G } from '../state';
import type { V3 } from '../types';
import { C, cs } from '../render/camera';
import { airBlock } from '../render/city';
import { holeNow } from '../game/storyCut';
import { fence, seaCol, waterMesh } from '../render/airfight';
import { chamber, heavens, type Pen } from '../render/ark';

/** what it draws with: the VR scene's batches of lines, faces and glows (vr/vr.ts) */
export interface Brush {
  line(a: V3, b: V3, c: THREE.Color, k: number): void;
  halo(a: V3, b: V3, c: THREE.Color, k: number): void;
  poly(pts: V3[], c: THREE.Color, k: number): void;
  world(w: Placed): void;
  glow(v: V3, size: number, c: THREE.Color, k: number): void;
  rgb(css: string): THREE.Color;
}

const STEP = 30,
  REACH = 300;
/** stars: bearing, height and brightness, the same every time */
const STARS = Array.from({ length: 180 }, (_, i) => {
  const r = (n: number) => Math.abs(Math.sin(i * n) * 43758.5) % 1;
  return [r(12.9898) * Math.PI * 2, 0.16 + r(78.233) * 1.25, 0.35 + r(39.425) * 0.6] as const;
});

/** the scene's batches, as the pen the heavens and the reactor hall are drawn with */
export const penOf = (b: Brush): Pen => ({
  world: (w) => b.world(w),
  line: (p, q, c, k) => b.line(p, q, b.rgb(c), k),
  poly: (p, c, k) => b.poly(p, b.rgb(c), k),
  glow: (v, s, c, k) => b.glow(v, s, b.rgb(c), k),
});
/** the planet over the Frozen moon, banded, with its rings */
export function planetVR(b: Brush, k = 1) {
  const c = b.rgb('#a8a2ff'),
    { r, tilt } = PLANET,
    ct = Math.cos(tilt),
    st = Math.sin(tilt),
    at = (x: number, y: number, R = 900): V3 => {
      const a = PLANET.b - C.yaw + x * ct - y * st,
        e = Math.max(-C.pitch, PLANET.up - C.pitch + x * st + y * ct);
      return [Math.sin(a) * Math.cos(e) * R, Math.sin(e) * R, Math.cos(a) * Math.cos(e) * R];
    },
    rim = Array.from({ length: 36 }, (_, i) => at(Math.cos((i / 36) * 6.2832) * r, Math.sin((i / 36) * 6.2832) * r));
  b.poly(rim, b.rgb('#15153f'), k);
  rim.forEach((v, i) => b.line(v, rim[(i + 1) % 36], c, k));
  for (const [v, col] of BANDS) {
    const w = Math.sqrt(1 - v * v) * r,
      q = Math.min(0.08, 1 - Math.abs(v)) * r;
    b.poly([at(-w, -v * r - q, 860), at(w * 0.35, -v * r - q, 860), at(w * 0.35, -v * r + q, 860), at(-w, -v * r + q, 860)], b.rgb(col), k);
  }
  for (const R of [1.5, 1.72, 1.98])
    for (let i = 0; i < 48; i++) {
      const p = (j: number) => [Math.cos((j / 48) * 6.2832) * R, Math.sin((j / 48) * 6.2832) * R * 0.2] as const,
        [x0, y0] = p(i),
        [x1, y1] = p(i + 1);
      /* (the far side of the rings goes behind it) */
      if (y0 > 0 && Math.hypot(x0, y0) < 1) continue;
      b.line(at(x0 * r, y0 * r, 830), at(x1 * r, y1 * r, 830), c, k * 0.6);
    }
}
/** the moon over the Dune sea, out past the mountains */
export function moonsVR(b: Brush, k = 1) {
  const c = b.rgb('#f0c48a'),
    dark = b.rgb('#2a180c');
  for (const [brg, up, r] of MOONS) {
    const p = Array.from({ length: 28 }, (_, i): V3 => {
      const a = brg - C.yaw + Math.cos((i / 28) * 6.2832) * r,
        e = up - C.pitch + Math.sin((i / 28) * 6.2832) * r;
      return [Math.sin(a) * Math.cos(e) * 900, Math.sin(e) * 900, Math.cos(a) * Math.cos(e) * 900];
    });
    b.poly(p, dark, k);
    p.forEach((v, i) => b.line(v, p[(i + 1) % 28], c, k));
  }
}
export function buildArena(b: Brush) {
  if (G.af!.grot) return iceHall(penOf(b));
  if (G.af!.hall) return chamber(penOf(b));
  if (G.cut && cutSpace(G.cut) > 0.5) return heavens(penOf(b), cutSpace(G.cut) * 2 - 1);
  if (G.af!.space) {
    heavens(penOf(b));
    return G.cut ? undefined : fence(penOf(b));
  }
  const f = G.af!,
    sand = isDunes(G.sector),
    ice = isMoon(G.sector),
    bone = isCityOfBone(G.sector),
    y = f.ground,
    pal = P(),
    grid = b.rgb(pal[0]),
    hill = b.rgb(pal[1]),
    dark = b.rgb(f.sea ? shade(seaCol(), 0.1) : sand ? '#1c1106' : ice ? '#12122c' : bone ? '#15110d' : '#05070d'),
    rock = b.rgb(sand ? '#20130a' : ice ? '#1c1c40' : bone ? '#1f1a16' : '#0b0e18');
  /* the ground: one dark plate out to the horizon, with a thin glow where it meets the sky */
  const N = 40,
    /* (the ice gone from under the Icebreaker: the plate is laid out round the hole instead, and the grid stops at its edge) */
    hole = holeNow(),
    [px, pz] = hole ? [hole[0], hole[1]] : [C.x, C.z],
    rim = (i: number, r: number): V3 => cs(px + Math.sin((i / N) * 6.2832) * r, y - (f.sea ? 5 : 0.4), pz + Math.cos((i / N) * 6.2832) * r),
    /* (in rings: one long sliver from under you to the horizon upset the depth sorting, and hid the grid and anything low) */
    RINGS = [hole ? hole[2] : 0.5, hole ? 110 : 60, 200, 600, 2400];
  for (let i = 0; i < N; i++) {
    const p = rim(i, 2400),
      q = rim(i + 1, 2400);
    for (let j = 1; j < RINGS.length; j++) b.poly([rim(i, RINGS[j - 1]), rim(i, RINGS[j]), rim(i + 1, RINGS[j]), rim(i + 1, RINGS[j - 1])], dark, 1);
    b.line(p, q, hill, 0.5);
  }
  /* the grid, fading with distance */
  const x0 = Math.floor((C.x - REACH) / STEP) * STEP,
    z0 = Math.floor((C.z - REACH) / STEP) * STEP;
  if (f.sea) {
    const white = b.rgb('#dff1ff');
    waterMesh((p, col) => b.poly(p.map((q) => cs(...q)), b.rgb(col), 1), (p, q, k) => b.line(cs(...p), cs(...q), white, k * 0.8), true);
  } else
  for (let a = x0; a <= C.x + REACH; a += STEP)
    for (let c = z0; c <= C.z + REACH; c += STEP) {
      const o = cs(a, y, c);
      for (const [dx, dz] of [
        [STEP, 0],
        [0, STEP],
      ]) {
        if (hole && Math.hypot(a + dx / 2 - px, c + dz / 2 - pz) < hole[2] + STEP / 2) continue;
        const k = 0.6 * (1 - Math.hypot(a + dx / 2 - C.x, c + dz / 2 - C.z) / REACH);
        if (k > 0.02) b.line(o, cs(a + dx, y, c + dz), grid, k);
      }
    }
  /* over a city: a block to each square of the grid */
  if (f.city)
    for (let i = Math.floor(C.x / STEP) - 7; i <= Math.floor(C.x / STEP) + 7; i++)
      for (let j = Math.floor(C.z / STEP) - 7; j <= Math.floor(C.z / STEP) + 7; j++) {
        const q = airBlock(i, j);
        if (!q) continue;
        const k = 1 - Math.hypot((q.x0 + q.x1) / 2 - C.x, (q.z0 + q.z1) / 2 - C.z) / (STEP * 8);
        if (k < 0.05) continue;
        const at = [[q.x0, q.z0], [q.x1, q.z0], [q.x1, q.z1], [q.x0, q.z1]],
          lo = at.map(([x, z]) => cs(x, y, z)),
          hi = at.map(([x, z]) => cs(x, y + q.h, z)),
          c = q.lit < 0.5 ? grid : b.rgb('#5fb8ff');
        for (let n = 0; n < 4; n++) {
          const m = (n + 1) % 4;
          b.poly([lo[n], lo[m], hi[m], hi[n]], rock, 1);
          b.line(hi[n], hi[m], c, k);
          b.line(lo[n], hi[n], c, k * 0.8);
        }
        b.poly(hi, rock, 1);
      }
  /* the Vesper's towers */
  if (f.cars) carSmoke(penOf(b));
  if (f.towers) towersVR(penOf(b));
  /* mountains past the edge, solid, so nothing shows through them */
  const m = Math.min(172, Math.round(f.R / 4.2)),
    rM = f.R + 70,
    foot = (i: number): V3 => [f.c[0] + Math.sin((i / m) * 6.2832) * rM, y, f.c[2] + Math.cos((i / m) * 6.2832) * rM],
    high = (i: number) => 40 + 30 * Math.abs(Math.sin((i % m) * 2.7)) + 25 * Math.abs(Math.sin((i % m) * 1.3));
  /* (but out on the ocean there's no land in sight) */
  for (let i = 0; i < m && !f.open; i++) {
    const p = foot(i),
      q = foot(i + 1),
      p1 = cs(p[0], y + high(i), p[2]),
      q1 = cs(q[0], y + high(i + 1), q[2]),
      p0 = cs(...p),
      k = Math.max(0.25, 0.8 - Math.hypot(p[0] - C.x, p[2] - C.z) / 900);
    b.poly([p0, cs(...q), q1, p1], rock, 1);
    b.line(p1, q1, hill, k);
    b.line(p1, p0, hill, k * 0.6);
  }
  if (G.cut) return;
  /* the fence round the combat area, brighter as you near it, and a beacon on every pylon (steady with Reduce
     motion) */
  const n = Math.min(90, Math.round(f.R / 8.3)),
    gold = b.rgb('#ffd23d'),
    red = b.rgb('#ff5a3d'),
    blink = S.calm ? 1 : 0.55 + 0.45 * Math.sin((performance.now() / 1000) * 4),
    post = (i: number, h: number) => cs(f.c[0] + Math.sin((i / n) * 6.2832) * f.R, h, f.c[2] + Math.cos((i / n) * 6.2832) * f.R);
  for (let i = 0; i < n; i++) {
    const top = post(i, f.ceil),
      d = Math.hypot(...top),
      k = (0.35 + 0.4 * f.warn) * Math.max(0.15, 1 - d / 700);
    for (const h of [f.floor, f.ceil]) {
      b.line(post(i, h), post(i + 1, h), gold, k);
      if (d < 260) b.halo(post(i, h), post(i + 1, h), gold, k * 0.4);
    }
    b.line(post(i, y), top, gold, k);
    b.glow(post(i, f.ceil + 2), 7, red, blink * Math.max(0.2, 1 - d / 800));
  }
  if (sand) moonsVR(b);
  if (ice) planetVR(b);
  const white = b.rgb('#cfe6ff');
  for (const [brg, up, k] of STARS) {
    const a = brg - C.yaw,
      c = Math.cos(up) * 2200;
    b.glow([Math.sin(a) * c, Math.sin(up) * 2200, Math.cos(a) * c], 20, white, k);
  }
}
