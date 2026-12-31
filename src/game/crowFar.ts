/* The Storm Crow's entrance, when it comes back for you at the end of its sector. It drops out of the sky ahead with its wings streaming, rolls once in the
   dive and pulls out right over the rooftops with a crack that rings the air; sweeps across in front of you on its wingtip, shedding flares; then stands on
   its tail, swings its nozzles down and stops dead, facing you. The fight starts from exactly there. (It uses the same place in the game as the Widow's
   walk in, game/widowFar.ts: one boss, one sector.) */
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { spdOf } from '../level/rules';
import { dX, groundAt, X, Y } from '../level/track';
import { S as PS } from '../settings';
import { G } from '../state';
import type { Boss, BossSeg, V3 } from '../types';
import { radio } from '../ui/radio';
import { armsOf, BDEF, BORDER, bossLoop } from './bossShape';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  ease = (t: number) => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t)),
  /** how many seconds before the end it's seen, how far past the end it's fought, and how high it stops */
  SEEN = 10.5,
  OFF = 225,
  HIGH = 46,
  /** where along its way it pulls out of the dive, has gone right across, and starts to brake */
  OUT = 0.4,
  OVER = 0.74,
  BRAKE = 0.86;
/** how long its trails, the ring in the air and a flare last */
export const TRAIL = 2.6,
  RING = 1.1,
  FLARE = 2.2;

export const isCrow = (n: number) => BORDER[(n - 1) % BORDER.length] === 'stormcrow';
function crowOf(loop: number): Boss {
  const def = BDEF.stormcrow;
  return {
    kind: 'stormcrow', def, loop, S: Math.min(1.45, 1 + 0.15 * loop) * (def.sz ?? 1), phase: 'in', t: 0, d: 0, z: 0, ox: 0, oy: 0, bank: 0, lg: 0, open: 0, rot: 0, rot2: 0, fireT: 9, minT: 9, wasOpen: 0, dieT: 0, nextBoom: 0, emit: 0,
    /* (with the guns it was given after you drove it off) */
    segs: Array.from({ length: armsOf('stormcrow', Math.max(1, loop)) }, (_, i): BossSeg => ({ seg: 1, i, a: 0, hp: 1, hit: 0, sx: null })),
    core: { core: 1, hp: 1, max: 1, hit: 0, sx: null },
    total: 1, yaw: 0, hgt: HIGH, noz: 1,
  } as unknown as Boss;
}
/** its way in, from the middle of where it's fought: across (to the side it starts on), up, and along. The rooftops are at height r */
const legs = (r: number): V3[][] => [
  [[95, r + 330, 250], [115, r + 250, 150], [92, r + 16, 70], [62, r + 14, -10]],
  [[62, r + 14, -10], [27, r + 12, -83], [-62, r + 14, -92], [-88, r + 28, 15]],
  [[-88, r + 28, 15], [-104, r + 38, 78], [-30, HIGH + 26, 70], [0, HIGH, 0]],
];
function along(u: number, r: number): V3 {
  const [i, q] = u < OUT ? [0, u / OUT] : u < OVER ? [1, (u - OUT) / (OVER - OUT)] : [2, (u - OVER) / (1 - OVER)],
    w = legs(r)[i],
    v = 1 - q,
    k = [v * v * v, 3 * v * v * q, 3 * v * q * q, q * q * q];
  return [0, 1, 2].map((n) => k.reduce((t, m, j) => t + m * w[j][n], 0)) as V3;
}

export function stepCrow(dt: number, on: boolean, clear: () => boolean) {
  const v = spdOf(G.sector),
    end = G.L.len,
    /* (where it's fought, past the end; whatever holds you up, it's never nearer than that) */
    mid = Math.max(end, G.z) + OFF,
    ground = Y(Math.min(end, mid)) + groundAt(end);
  if (!G.wid) {
    if (!on || G.z < end - v * SEEN || !clear()) return;
    const left = (end - G.z) / v,
      late = left < 5,
      top = Math.max(20, ...(G.L.city?.blocks ?? []).filter((q) => q.z > end - 60 && q.x0 < 190 && q.x1 > -190).map((q) => q.top - ground)) + 12;
    G.wid = { b: crowOf(bossLoop(G.sector)), t: 0, z0: late ? G.z - v * 6 : G.z, side: Math.random() < 0.5 ? -1 : 1, dust: [], sky: { r: Math.min(48, top), trail: [], flare: [], ring: null } };
    if (!late) {
      radio('copilot', 'Up there! Straight above us!', 'It’s the Storm Crow. It’s coming back!');
      announce('High ahead, the Storm Crow dives out of the sky toward the rooftops.');
      tone(900, 160, 2.6, 'sawtooth', 0.06);
    } else G.wid.go = 1;
  }
  const o = G.wid,
    b = o.b,
    s = o.sky!,
    raw = clamp((G.z - o.z0) / Math.max(1, end - v * 1.4 - o.z0), 0, 1),
    /* (flat out, then hard on the brakes) */
    u = raw < 0.72 ? raw * 1.16 : 0.835 + 0.165 * (1 - (1 - (raw - 0.72) / 0.28) ** 2),
    at = (q: number): V3 => {
      const [x, y, z] = along(clamp(q, 0, 1), s.r);
      return [X(mid) + o.side * x, ground + y, mid + z];
    },
    p = at(u),
    a = at(Math.min(1, u + 0.008) - 0.016),
    c = at(Math.min(1, u + 0.008)),
    [dx, dy, dz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
    was = b.yaw!,
    /* its nose is the way it's flying, then on you as it stops */
    go = Math.atan2(-dx, -dz),
    you = Math.atan(dX(G.z)),
    k = Math.min(1, dt * 3);
  const first = o.t === 0;
  o.t += dt;
  b.t += dt;
  b.at = [p[0], p[2]];
  b.yaw = wrap(go + wrap(you - go) * ease((u - 0.84) / 0.14));
  const turn = first || !dt ? 0 : wrap(b.yaw - was) / dt,
    bank = clamp(turn * 0.8, -1.05, 1.05) * (1 - ease((u - 0.88) / 0.1)),
    stand = ease((u - BRAKE) / 0.05) * (1 - ease((u - 0.95) / 0.05)),
    nose = u > BRAKE ? (PS.calm ? 0.15 : 0.6) * stand : clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.1, 0.5);
  o.lean = (o.lean ?? 0) + (bank * (PS.calm ? 0.4 : 1) - (o.lean ?? 0)) * k;
  /* (one roll, wings right round, on the way down) */
  b.roll = o.lean + (PS.calm ? 0 : ease((u - 0.1) / 0.2) * 6.2832 * o.side) % 6.2832;
  b.pitch = first ? nose : (b.pitch ?? 0) + (nose - (b.pitch ?? 0)) * Math.min(1, dt * 5);
  b.noz = 1 - ease((u - BRAKE + 0.03) / 0.08);
  b.hgt = p[1] - ground;
  b.z = p[2];
  b.ox = p[0] - X(b.z);
  b.oy = p[1] - Y(b.z);
  b.d = b.z - G.z;
  /* vapour off both wingtips */
  const S = b.S || 1,
    R = [Math.cos(b.yaw) * Math.cos(b.roll), Math.sin(b.roll), -Math.sin(b.yaw) * Math.cos(b.roll)];
  for (const q of s.trail) q.t += dt;
  s.trail = s.trail.filter((q) => q.t < TRAIL);
  s.next = (s.next ?? 0) - dt;
  if (s.next <= 0 && u < 0.93 && dt) {
    s.next = 0.07;
    s.trail.push({ l: [0, 1, 2].map((i) => p[i] - R[i] * 36 * S) as V3, r: [0, 1, 2].map((i) => p[i] + R[i] * 36 * S) as V3, t: 0 });
  }
  /* the crack as it pulls out over the roofs */
  if (s.ring) s.ring.t += dt;
  if (u > OUT - 0.03 && !s.ring) {
    s.ring = { p: [...p], n: [dx, dy, dz], t: 0 };
    if (!o.go) {
      crunch(0.8, 1.6, 240);
      tone(60, 26, 1.1, 'sine', 0.2);
      if (!PS.calm) G.shake = Math.max(G.shake, 0.4);
      radio('copilot', 'It’s got new guns. All of them!', 'And it’s not running this time.');
    }
    for (let i = 0; i < 6; i++) o.dust!.push({ x: p[0] + (i - 2.5) * 13, y: p[1] - 16, z: p[2] + Math.sin(i * 2.1) * 12, t: 0, r: 11 + (i % 3) * 3 });
  }
  o.dust = o.dust!.filter((q) => (q.t += dt) < 2.6);
  /* flares, as it goes across */
  for (const q of s.flare) (q.t += dt), (q.v[1] -= 22 * dt), (q.p = [q.p[0] + q.v[0] * dt, q.p[1] + q.v[1] * dt, q.p[2] + q.v[2] * dt]);
  s.flare = s.flare.filter((q) => q.t < FLARE);
  o.next = (o.next ?? 0) - dt;
  if (u > 0.5 && u < OVER && o.next <= 0) {
    o.next = 0.16;
    for (const w of [-1, 1]) s.flare.push({ p: [...p], v: [-Math.sin(b.yaw) * 26 + R[0] * w * 22, 9, -Math.cos(b.yaw) * 26 + R[2] * w * 22], t: 0 });
    crunch(0.08, 0.2, 2400);
  }
  if (u > BRAKE && !s.said) {
    s.said = 1;
    tone(420, 70, 1.5, 'sawtooth', 0.07);
    crunch(0.35, 1.2, 400);
    announce('The Storm Crow stands on its tail, stops dead in the air and turns its guns on you.');
  }
}
