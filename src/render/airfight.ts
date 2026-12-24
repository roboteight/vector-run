/* The dogfight arena: open sky over a neon ground grid, a ring of beacon pylons with a fence line marking the
   edge of the combat area (the beacons blink; steady with Reduce motion), a ring of mountains beyond, and your
   Guard squadron. The track isn't drawn out here: you can face any way. */
import { isUnit } from '../game/fliers';
import { drawUnit } from './units';
import { F, FAR, H, W } from '../config';
import { ctx } from '../dom';
import { P, S } from '../settings';
import { G } from '../state';
import type { AirPilot, V3 } from '../types';
import { cvWorld } from '../game/carrierShape';
import { AWAY_T, isGun } from '../game/airfight';
import { isBoss, leadAt } from '../game/follow';
import { C, clipN, cs, seg2 } from './camera';
import { airBlock } from './city';
import { drawDrone, SCREAMER } from './drone';
import { drawFighter } from './fighter';
import { RAIDER_LOOK } from './objects';
import { rec } from './record';
import { ALLY_LOOK } from './support';

/** the sky, with the horizon where the camera's pitch puts it */
function sky() {
  const hy = H / 2 + Math.tan(C.pitch) * F,
    pal = P();
  let g = ctx.createLinearGradient(0, hy - 320, 0, hy);
  g.addColorStop(0, '#000000');
  g.addColorStop(0.75, '#0c0f1a');
  g.addColorStop(1, '#1d2236');
  ctx.fillStyle = g;
  ctx.fillRect(-W, hy - 2000, W * 3, 2000);
  g = ctx.createLinearGradient(0, hy, 0, hy + 200);
  g.addColorStop(0, '#141826');
  g.addColorStop(1, '#020203');
  ctx.fillStyle = g;
  ctx.fillRect(-W, hy, W * 3, 2000);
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
export const swell = (x: number, z: number) => {
  const t = S.calm ? 0 : performance.now() / 1000;
  return 0.5 + 0.5 * Math.sin(x * 0.045 + t * 0.9) * Math.cos(z * 0.038 - t * 0.7);
};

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
  /* (over a lagoon it's water: a gentle swell, in its own colour) */
  const sw = (p: V3): V3 => (f.sea ? [p[0], p[1] + swell(p[0], p[2]), p[2]] : p);
  ctx.strokeStyle = f.sea ? SEA : pal[0];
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
          seg2(cs(...sw(p)), cs(...sw(q)));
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
    L: { d: number; b: NonNullable<ReturnType<typeof airBlock>> }[] = [],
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
  for (const { d, b } of L) {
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
  /* mountains, out past the edge (only the near side of the ring is within view) */
  ctx.strokeStyle = P()[1];
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  const m = Math.min(172, Math.round(f.R / 4.2)),
    rM = f.R + 70;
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

/** the arena behind everything else */
export function airScene() {
  sky();
  grid();
  if (G.af!.city) city();
  edge();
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
export function drawAirAllies() {
  const f = G.af;
  if (!f) return;
  for (const s of f.allies) {
    /* (away for repairs, or a nuclear strike has landed) */
    if ((s.down != null && s.down > AWAY_T) || (G.nk && G.nk.t > 0.2)) {
      s.sx = null;
      continue;
    }
    const a = s.a,
      c = drawFighter(a.x, a.y, a.z, a.bank, f.t, s.seed, ALLY_LOOK, 1, a.yaw, a.pitch);
    s.sx = c ? c[0] : null;
    s.sy = c ? c[1] : undefined;
  }
  /* shot-down bandits, spinning down in flames */
  for (const w of f.wrecks ?? []) {
    const a = w.a;
    if (isUnit(w.type)) drawUnit(w.type, at(a), a.bank, w.t, false, a.yaw, a.pitch);
    else if (w.type === 'drone') drawDrone(a.x, a.y, a.z, a.bank, w.t, false, SCREAMER, a.yaw, a.pitch);
    else drawFighter(a.x, a.y, a.z, a.bank, w.t, w.seed, RAIDER_LOOK, 1.3, a.yaw, a.pitch);
  }
  drawLock();
}
