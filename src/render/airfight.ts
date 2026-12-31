/* The dogfight arena: open sky over a neon ground grid, a ring of beacon pylons with a fence line marking the
   edge of the combat area (the beacons blink; steady with Reduce motion), a ring of mountains beyond, and your
   Guard squadron. The track isn't drawn out here: you can face any way. */
import { carFar, drawStreetCar } from './below';
import type { StreetCar } from '../types';
import { behindTower } from './towers';
import { iceHall } from './whiteout';
import { moons } from './world';
import { isDunes } from '../level/dunes';
import { isMoon } from '../level/moon';
import { isCityOfBone } from '../level/hive';
import { planet } from './ice';
import { isUnit } from '../game/fliers';
import { bossDepth } from './objects';
import { drawUnit } from './units';
import { F, FAR, H, W } from '../config';
import { ctx } from '../dom';
import { P, S, shade } from '../settings';
import { G } from '../state';
import type { AirPilot, V3 } from '../types';
import { cvWorld } from '../game/carrierShape';
import { AWAY_T, isGun } from '../game/airfight';
import { isBoss, leadAt } from '../game/follow';
import { C, clipN, cs, seg2 } from './camera';
import { airBlock } from './city';
import { cutSpace } from '../game/strikeCut';
import { chamber, flatPen, heavens, reveal, type Pen } from './ark';
import { drawDrone, SCREAMER } from './drone';
import { drawGuard } from './fighter';
import { drawRaider } from './raider';
import { rec } from './record';
import { SEA as SEA_Y, seaPoint } from '../game/sea';

/** the sky, with the horizon where the camera's pitch puts it */
function sky() {
  const hy = H / 2 + Math.tan(C.pitch) * F,
    pal = P();
  const sand = isDunes(G.sector),
    ice = isMoon(G.sector),
    bone = isCityOfBone(G.sector);
  let g = ctx.createLinearGradient(0, hy - 320, 0, hy);
  g.addColorStop(0, '#000000');
  g.addColorStop(0.75, sand ? '#1c1006' : ice ? '#0c0b28' : bone ? '#120d16' : '#0c0f1a');
  g.addColorStop(1, sand ? '#5a3512' : ice ? '#35327e' : bone ? '#4a3a44' : '#1d2236');
  ctx.fillStyle = g;
  ctx.fillRect(-W, hy - 2000, W * 3, 2000);
  g = ctx.createLinearGradient(0, hy, 0, hy + 200);
  g.addColorStop(0, G.af!.sea ? shade(seaCol(), 0.12) : sand ? '#3a220c' : ice ? '#23234e' : bone ? '#2a241c' : '#141826');
  g.addColorStop(1, '#020203');
  ctx.fillStyle = g;
  ctx.fillRect(-W, hy, W * 3, 2000);
  if (sand) moons(hy);
  if (ice) planet(hy);
  /* a thin glowing horizon */
  ctx.strokeStyle = pal[1];
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-W, hy);
  ctx.lineTo(W * 2, hy);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** the lagoon a boss is fought over: its colour, and how high its swell is at a point (flat with Reduce motion) */
export const SEA = '#28c4d8';
/** the open ocean's is deeper */
export const seaCol = () => (S.pal === 'bone' ? SEA : G.af?.open ? '#2f7dff' : SEA);
export const swell = (x: number, z: number) => {
  /* (out on the ocean, the same waves you fly over on the rail; round a boss they stay low) */
  if (G.af?.open && !G.af.bs) return seaPoint(x, z, 1) - SEA_Y;
  const t = S.calm ? 0 : performance.now() / 1000;
  return 0.5 + 0.9 * Math.sin(x * 0.045 + t * 1.5) * Math.cos(z * 0.038 - t * 1.2);
};

/** the water under a fight, as a sheet of facets that rise and fall, brighter toward the tops of the waves, with foam breaking along the crests.
    Fine near you, coarse out to the horizon. Shared with the headset (vr/arena.ts), so both see the same sea.
    facet: its corners in the world, and its colour. foam: a streak of white water, and how bright */
export function waterMesh(facet: (p: V3[], col: string) => void, foam: (a: V3, b: V3, k: number) => void, all = false) {
  const f = G.af!,
    BIG = 60,
    REACH = 780,
    col = seaCol(),
    tall = f.open && !f.bs ? 3 : 0.9,
    base = f.open && !f.bs ? 0 : 0.5,
    t = S.calm ? 0 : performance.now() / 1000,
    h = (x: number, z: number) => swell(x, z),
    /* (each corner nudged off the square, always the same way, so it never looks like tiles) */
    v = (x: number, z: number): V3 => {
      const a = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453,
        r = a - Math.floor(a),
        px = x + (r - 0.5) * 15,
        pz = z + (((r * 57.3) % 1) - 0.5) * 13;
      return [px, f.ground + h(px, pz), pz];
    },
    tri = (p: V3[], d: number) => {
      const [a, b, c] = p,
        m = ((a[1] + b[1] + c[1]) / 3 - f.ground - base) / tall,
        /* (lit from ahead of the waves, so each has a bright face and a dark back) */
        u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
        ny = u[2] * w[0] - u[0] * w[2] || 1,
        gx = (u[1] * w[2] - u[2] * w[1]) / ny,
        gz = (u[0] * w[1] - u[1] * w[0]) / ny,
        k = Math.max(0.08, Math.min(0.72, 0.27 + m * 0.2 + ((gz * 3 + gx) * 1.6) / tall)) * (0.35 + 0.65 * Math.max(0, 1 - d / REACH));
      facet(p, shade(col, Math.round(k * 28) / 28));
    },
    cell = (x: number, z: number, s: number, d: number) => {
      const a = v(x, z),
        b = v(x, z + s),
        c = v(x + s, z + s),
        e = v(x + s, z);
      if ((x / s + z / s) % 2) tri([a, b, c], d), tri([a, c, e], d);
      else tri([a, b, e], d), tri([b, c, e], d);
    },
    x0 = Math.floor((C.x - REACH) / BIG) * BIG,
    z0 = Math.floor((C.z - REACH) / BIG) * BIG;
  for (let x = x0; x < C.x + REACH; x += BIG)
    for (let z = z0; z < C.z + REACH; z += BIG) {
      const d = Math.hypot(x + BIG / 2 - C.x, z + BIG / 2 - C.z);
      if (d > REACH || (!all && cs(x + BIG / 2, f.ground, z + BIG / 2)[2] < -BIG)) continue;
      if (d > 210) {
        cell(x, z, BIG, d);
        continue;
      }
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++) {
          const a = x + i * 20,
            b = z + j * 20,
            e = Math.hypot(a + 10 - C.x, b + 10 - C.z);
          cell(a, b, 20, e);
          /* along the crests, white water: joined up from one facet to the next, breaking up at its ends */
          const p = v(a, b),
            q = v(a + 20, b),
            crest = (o: V3) => {
              const y = o[1] - f.ground;
              return y >= h(o[0], o[2] - 18) && y >= h(o[0], o[2] + 18) ? Math.max(0, (y - base) / tall - 0.12) : 0;
            },
            k = (crest(p) + crest(q)) * (0.75 + 0.25 * Math.sin(t * 2 + a * 0.4 + b));
          if (k > 0.08) {
            p[1] += 0.25;
            q[1] += 0.25;
            foam(p, q, Math.min(1, k * 1.6) * Math.max(0.12, 1 - e / 240));
          }
        }
    }
}
/** and on the flat screen */
function sea() {
  waterMesh(
    (p, col) => {
      const c = clipN(p.map((q) => cs(...q)));
      if (c.length < 3) return;
      ctx.beginPath();
      c.forEach((q, i) => {
        const x = W / 2 + (q[0] / q[2]) * F,
          y = H / 2 - (q[1] / q[2]) * F;
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      });
      ctx.closePath();
      /* (its own colour round the rim too, so no seams show) */
      ctx.fillStyle = ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      ctx.fill();
      ctx.stroke();
    },
    (a, b, k) => {
      ctx.strokeStyle = '#dff1ff';
      ctx.globalAlpha = k * 0.85;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      seg2(cs(...a), cs(...b));
      ctx.stroke();
      ctx.globalAlpha = 1;
    },
  );
}

/** the ground grid under you, in bands that fade with distance (each line in short pieces, so the far ones drop
    out past the view distance) */
function grid() {
  const f = G.af!,
    y = f.ground,
    step = 30,
    reach = FAR,
    x0 = Math.floor((C.x - reach) / step) * step,
    z0 = Math.floor((C.z - reach) / step) * step,
    pal = P();
  ctx.strokeStyle = pal[0];
  ctx.lineWidth = 1;
  for (const band of [0, 1, 2]) {
    const lo = (band * reach) / 3,
      hi = ((band + 1) * reach) / 3;
    ctx.globalAlpha = [0.55, 0.32, 0.16][band];
    ctx.beginPath();
    for (let a = x0; a <= C.x + reach; a += step)
      for (let b = z0; b < C.z + reach; b += step) {
        /* a piece along z at x = a, and one along x at z = b */
        for (const [p, q] of [
          [
            [a, y, b],
            [a, y, b + step],
          ],
          [
            [a, y, b],
            [a + step, y, b],
          ],
        ] as [V3, V3][]) {
          const d = Math.hypot((p[0] + q[0]) / 2 - C.x, (p[2] + q[2]) / 2 - C.z);
          if (d < lo || d >= hi) continue;
          seg2(cs(...p), cs(...q));
        }
      }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** the city under you, far to near: a block to each square of the grid */
function city() {
  const f = G.af!,
    y = f.ground,
    L: { d: number; b?: NonNullable<ReturnType<typeof airBlock>>; car?: StreetCar }[] = [],
    i0 = Math.floor((C.x - FAR) / 30),
    j0 = Math.floor((C.z - FAR) / 30);
  for (let i = i0; i <= i0 + 16; i++)
    for (let j = j0; j <= j0 + 16; j++) {
      const b = airBlock(i, j);
      if (!b) continue;
      const mx = (b.x0 + b.x1) / 2,
        mz = (b.z0 + b.z1) / 2,
        d = Math.hypot(mx - C.x, mz - C.z),
        c = cs(mx, y, mz);
      if (d < FAR && c[2] > -20 && Math.abs(c[0]) < c[2] * 1.1 + 45) L.push({ d, b });
    }
  /* (the traffic goes in among the blocks, so the near ones hide it) */
  for (const car of f.cars ?? []) {
    const d = carFar(car);
    if (d != null) L.push({ d, car });
  }
  L.sort((p, q) => q.d - p.d);
  const pal = P(),
    face = (pts: V3[]) => {
      const c = clipN(pts.map((p) => cs(...p)));
      if (c.length < 3) return;
      ctx.beginPath();
      c.forEach((v, i) => {
        const px = W / 2 + (v[0] / v[2]) * F,
          py = H / 2 - (v[1] / v[2]) * F;
        if (i) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      });
      ctx.closePath();
      ctx.globalAlpha = 1;
      ctx.fill();
      ctx.globalAlpha = a;
      ctx.stroke();
    };
  let a = 1;
  ctx.lineWidth = 1;
  ctx.fillStyle = '#070a12';
  for (const { d, b, car } of L) {
    if (car) {
      drawStreetCar(car, d);
      ctx.lineWidth = 1;
      ctx.fillStyle = '#070a12';
      continue;
    }
    if (!b) continue;
    const { x0, x1, z0, z1, h } = b,
      t = y + h;
    a = Math.max(0.12, 0.85 * (1 - d / FAR));
    ctx.strokeStyle = b.lit < 0.5 ? pal[0] : '#5fb8ff';
    if (C.x < x0) face([[x0, y, z0], [x0, y, z1], [x0, t, z1], [x0, t, z0]]);
    if (C.x > x1) face([[x1, y, z0], [x1, y, z1], [x1, t, z1], [x1, t, z0]]);
    if (C.z < z0) face([[x0, y, z0], [x1, y, z0], [x1, t, z0], [x0, t, z0]]);
    if (C.z > z1) face([[x0, y, z1], [x1, y, z1], [x1, t, z1], [x0, t, z1]]);
    if (C.y > t) face([[x0, t, z0], [x1, t, z0], [x1, t, z1], [x0, t, z1]]);
  }
  ctx.globalAlpha = 1;
}

/** the edge of the combat area: beacon pylons round it, a fence line between them, and mountains beyond */
function edge() {
  const f = G.af!,
    /* (a pylon about every 50 units, whatever the arena's size) */
    n = Math.min(90, Math.round(f.R / 8.3)),
    t = performance.now() / 1000,
    blink = S.calm ? 1 : 0.55 + 0.45 * Math.sin(t * 4);
  const m = Math.min(172, Math.round(f.R / 4.2)),
    rM = f.R + 70;
  /* (no land in sight out on the ocean) */
  if (!f.open) {
  /* mountains, out past the edge (only the near side of the ring is within view) */
  ctx.strokeStyle = P()[1];
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < m; i++) {
    const a0 = (i / m) * Math.PI * 2,
      a1 = ((i + 1) / m) * Math.PI * 2,
      h0 = 40 + 30 * Math.abs(Math.sin(i * 2.7)) + 25 * Math.abs(Math.sin(i * 1.3)),
      h1 = 40 + 30 * Math.abs(Math.sin((i + 1) * 2.7)) + 25 * Math.abs(Math.sin((i + 1) * 1.3)),
      p0: V3 = [f.c[0] + Math.sin(a0) * rM, f.ground + h0, f.c[2] + Math.cos(a0) * rM],
      p1: V3 = [f.c[0] + Math.sin(a1) * rM, f.ground + h1, f.c[2] + Math.cos(a1) * rM];
    seg2(cs(...p0), cs(...p1));
    seg2(cs(...p0), cs(p0[0], f.ground, p0[2]));
  }
  ctx.stroke();
  /* the same mountains far off, as a faint skyline, so you can see how big the arena is from the middle */
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 1;
  ctx.beginPath();
  const top = (i: number) => {
    const a = (i / m) * Math.PI * 2;
    return cs(f.c[0] + Math.sin(a) * rM, f.ground + 40 + 30 * Math.abs(Math.sin((i % m) * 2.7)) + 25 * Math.abs(Math.sin((i % m) * 1.3)), f.c[2] + Math.cos(a) * rM);
  };
  for (let i = 0, p = top(0); i < m; i++) {
    const q = top(i + 1);
    if (p[2] > FAR - 20 && q[2] > FAR - 20) {
      ctx.moveTo(W / 2 + (p[0] / p[2]) * F, H / 2 - (p[1] / p[2]) * F);
      ctx.lineTo(W / 2 + (q[0] / q[2]) * F, H / 2 - (q[1] / q[2]) * F);
    }
    p = q;
  }
  ctx.stroke();
  }
  /* the fence: a line round the edge at the floor and the ceiling, and pylons along it */
  ctx.strokeStyle = '#ffd23d';
  ctx.globalAlpha = 0.35 + 0.4 * f.warn;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2,
      a1 = ((i + 1) / n) * Math.PI * 2;
    for (const h of [f.floor, f.ceil]) {
      /* (in pieces, so the near ones draw and the far ones drop out) */
      for (let k = 0; k < 4; k++) {
        const u0 = a0 + ((a1 - a0) * k) / 4,
          u1 = a0 + ((a1 - a0) * (k + 1)) / 4;
        seg2(cs(f.c[0] + Math.sin(u0) * f.R, h, f.c[2] + Math.cos(u0) * f.R), cs(f.c[0] + Math.sin(u1) * f.R, h, f.c[2] + Math.cos(u1) * f.R));
      }
    }
    const px = f.c[0] + Math.sin(a0) * f.R,
      pz = f.c[2] + Math.cos(a0) * f.R;
    for (let k = 0; k < 6; k++) seg2(cs(px, f.ground + (k * (f.ceil - f.ground)) / 6, pz), cs(px, f.ground + ((k + 1) * (f.ceil - f.ground)) / 6, pz));
  }
  ctx.stroke();
  /* a blinking beacon on top of each pylon */
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = '#ff5a3d';
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2,
      c = cs(f.c[0] + Math.sin(a0) * f.R, f.ceil + 2, f.c[2] + Math.cos(a0) * f.R);
    if (c[2] < 1 || c[2] > FAR * 1.6) continue;
    const r = Math.max(1.5, Math.min(8, (2.5 * F) / c[2]));
    ctx.globalAlpha = blink * Math.min(1, (FAR * 1.6 - c[2]) / 60);
    ctx.beginPath();
    ctx.arc(W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

/** out in orbit the edge is a ring of beacons, hanging in nothing. Shared with the headset */
export function fence(p: Pen) {
  const f = G.af!,
    n = Math.min(72, Math.round(f.R / 11)),
    at = (i: number, h: number) => cs(f.c[0] + Math.sin((i / n) * 6.2832) * f.R, h, f.c[2] + Math.cos((i / n) * 6.2832) * f.R),
    mid = f.ground + 150;
  for (let i = 0; i < n; i++) {
    p.glow(at(i, mid), 12, i % 2 ? '#ff5a3d' : '#ffd23d', 0.7);
    p.line(at(i, mid), at(i + 1, mid), '#ffd23d', 0.12 + 0.5 * f.warn);
  }
}

/** (the film of the satellite) the sky giving way to space as the view climbs */
export function skyFades(k: number) {
  if (k <= 0) return;
  ctx.globalAlpha = k;
  ctx.fillStyle = '#010208';
  ctx.fillRect(-W, -H, W * 3, H * 3);
  ctx.globalAlpha = 1;
  heavens(flatPen(), k);
}
/** the arena behind everything else */
export function airScene() {
  const f = G.af!;
  if (G.cut && cutSpace(G.cut) >= 1) return skyFades(1);
  if (f.space || f.hall || f.grot) {
    ctx.fillStyle = f.grot ? '#0b0b20' : f.hall ? '#0c060e' : '#010208';
    ctx.fillRect(-W, -H, W * 3, H * 3);
    if (f.grot) iceHall(flatPen());
    else if (f.hall) chamber(flatPen());
    else {
      heavens(flatPen());
      reveal();
      if (!G.cut) fence(flatPen());
    }
    return;
  }
  sky();
  if (G.af!.sea) sea();
  else grid();
  if (G.af!.city) city();
  if (!G.cut) edge();
}

const at = (a: AirPilot): V3 => [a.x, a.y, a.z];
/** what you're locking on to or following: a cyan diamond round it, and under it Following once you are */
function drawLock() {
  const f = G.af!;
  /* (the headset draws its own) */
  const lead = f.fol ?? f.seek?.o,
    lock = lead ? null : (f.lock ?? f.tgt);
  if (rec.on || (!lock && !lead) || f.ph !== 'fight') return;
  const gun = !!lock && isGun(lock),
    a: V3 = lead ? leadAt(lead) : isGun(lock!) ? cvWorld(G.cv!, lock.l) : at(lock!.ap!),
    c = cs(...a);
  ctx.strokeStyle = ctx.fillStyle = '#2ee8ff';
  ctx.lineWidth = 2;
  if (c[2] < 4) return;
  const r = lead && isBoss(lead) ? Math.max(60, Math.min(210, (34 * F) / c[2])) : Math.max(22, Math.min(90, ((gun ? 9 : 5.5) * F) / c[2])),
    x = W / 2 + (c[0] / c[2]) * F;
  let y = H / 2 - (c[1] / c[2]) * F;
    ctx.beginPath();
    for (const [u, v] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      /* (the four corners of the diamond) */
      const px = x + u * r,
        py = y + v * r,
        k = r * 0.32;
      ctx.moveTo(px - (u ? u * k : k), py - (v ? v * k : k));
      ctx.lineTo(px, py);
      ctx.lineTo(px - (u ? u * k : -k), py - (v ? v * k : -k));
    }
    ctx.stroke();
  y += r + 16;
  ctx.font = "600 14px 'Chakra Petch', system-ui, sans-serif";
  ctx.textAlign = 'center';
  if (f.fol || lock) ctx.fillText('Following', x, y);
}

/** your Guard squadron in the arena */
/** (behind: only those further off than the boss, before it's painted; or, after it, the rest) */
export function drawAirAllies(behind = false) {
  const f = G.af;
  if (!f) return;
  const at0 = G.boss && f.bs && !rec.on ? bossDepth() : Infinity,
    mine = (a: { x: number; y: number; z: number }) => cs(a.x, a.y, a.z)[2] > at0 === behind;
  for (const s of f.allies) {
    if (!mine(s.a) || (!rec.on && behindTower(s.a.x, s.a.y, s.a.z))) continue;
    /* (away for repairs, or a nuclear strike has landed) */
    if ((s.down != null && s.down > AWAY_T) || (G.nk && G.nk.t > 0.2)) {
      s.sx = null;
      continue;
    }
    const a = s.a,
      c = drawGuard(at(a), a.bank, f.t, s.seed, a.yaw, a.pitch);
    s.sx = c ? c[0] : null;
    s.sy = c ? c[1] : undefined;
  }
  /* shot-down bandits, spinning down in flames */
  for (const w of f.wrecks ?? []) {
    const a = w.a;
    if (!mine(a)) continue;
    if (isUnit(w.type)) drawUnit(w.type, at(a), a.bank, w.t, false, a.yaw, a.pitch);
    else if (w.type === 'drone') drawDrone(a.x, a.y, a.z, a.bank, w.t, false, SCREAMER, a.yaw, a.pitch);
    else drawRaider(at(a), a.bank, w.t, w.seed, false, a.yaw, a.pitch);
  }
  if (!behind) drawLock();
}
