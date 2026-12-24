/* The Gyre rolling through a sector before you fight it, shut tight: nothing hurts it. Far off, it crosses your path on the horizon. Close to,
   it comes thundering past you from behind, and you chase it down the rail while it weaves about ahead, shooting back from both sides and
   flattening whatever's in its way, until it pulls away. */
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { CHASE_T, FAR_T } from '../level/orbs';
import { groundAt } from '../level/track';
import { boom } from '../render/fx';
import { S as PS } from '../settings';
import { G } from '../state';
import type { Boss } from '../types';
import { radio } from '../ui/radio';
import { BDEF, bWorld, levAim } from './bossShape';
import { shootAt } from './combat';
import { isGround } from './groundShape';
import { BALL, gyreArc, gyreMuzzle, gyrePos } from './gyreShape';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  ease = (t: number) => t * t * (3 - 2 * t),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  /** how far ahead it holds, how long it takes to get there from behind you, and to pull away */
  HOLD = 135,
  PASS = 2.6,
  AWAY = 2.6;

/** it, shut, somewhere down the track */
export function ballOf(loop: number): Boss {
  const def = BDEF.gyre;
  return {
    kind: 'gyre', def, loop, S: (1 + 0.15 * loop) * (def.sz ?? 1), phase: 'fight', t: 0, d: 0, z: 0, ox: 0, oy: 0, bank: 0, lg: 0, open: 0, rot: 0, rot2: 0, fireT: 9, minT: 9, wasOpen: 0, dieT: 0, nextBoom: 0, emit: 0,
    segs: Array.from({ length: def.n }, (_, i) => ({ seg: 1 as const, i, a: 0, hp: 1, max: 1, hit: 0, sx: null })),
    core: { core: 1 as const, hp: 1, max: 1, hit: 0, sx: null },
    total: 1, orb: 1, rla: 0, tw: 0, yaw: 0,
  };
}
/** run fn as if it were the boss (its shape and shots are worked out in the boss's frame) */
export function asBoss<T>(b: Boss, fn: () => T): T {
  const was = G.boss;
  G.boss = b;
  try {
    return fn();
  } finally {
    G.boss = was;
  }
}
export function stepOrb(dt: number, on: boolean) {
  const list = G.L.orbs ?? [];
  if (!G.orb) {
    if (!on || G.boss || G.af || G.cave || G.train || G.con) return;
    const at = list.find((o) => !o.done && G.z >= o.z && G.z < o.z + G.v * 2);
    if (!at) return;
    at.done = 1;
    const far = at.kind === 'far',
      side = Math.random() < 0.5 ? -1 : 1;
    G.orb = { b: ballOf(Math.min(2, Math.floor((G.sector - 1) / 13))), kind: at.kind, t: 0, T: far ? FAR_T : CHASE_T, side, d: far ? 420 : -60, fire: PASS + 0.8, q: [], x: 0 };
    if (far) {
      radio('copilot', 'What is that thing?', 'Something huge, rolling across the horizon!');
      announce(`Far ahead a giant armoured ball rolls across your path from the ${side < 0 ? 'left' : 'right'}.`);
    } else {
      radio('copilot', 'It’s right behind us!', 'It’s rolled up tight, so nothing will get through. Stay on it, and watch those guns!');
      announce(`A giant armoured ball is rolling past on your ${side < 0 ? 'left' : 'right'}. You can’t hurt it while it’s shut. Dodge its guns and chase it.`);
    }
    tone(48, 60, 3, 'sawtooth', 0.09);
    return;
  }
  const o = G.orb,
    b = o.b,
    S = b.S || 1;
  o.t += dt;
  b.t += dt;
  if (o.t > o.T || G.boss || G.af || G.cave || G.train) {
    G.orb = null;
    return;
  }
  const z0 = b.z,
    x0 = b.ox,
    first = !z0;
  if (o.kind === 'far') {
    /* (always well ahead of you, from one side to the other) */
    const k = o.t / o.T;
    o.d = 420 - 90 * k;
    b.ox = o.side * (330 - 660 * k);
  } else {
    const inn = ease(clamp(o.t / PASS, 0, 1)),
      out = Math.max(0, o.t - (o.T - AWAY));
    o.d = -60 + (HOLD + 60) * inn + Math.sin(o.t * 0.9) * 14 * inn + out * out * 45;
    /* (wide of you as it goes by, then weaving across the road ahead) */
    b.ox = o.side * 44 * S * (1 - ease(clamp((o.t - PASS * 0.55) / 1.6, 0, 1))) + Math.sin(o.t * 1.15) * 26 * ease(clamp((o.t - PASS) / 2, 0, 1));
  }
  b.z = G.z + o.d;
  /* (over a dip or a rise in the ground it rides up smoothly) */
  const h = groundAt(b.z) + BALL * S;
  b.oy = first ? h : b.oy + (h - b.oy) * Math.min(1, dt * 5);
  if (first || !dt) return;
  const vx = (b.ox - x0) / dt,
    vz = (b.z - z0) / dt;
  /* it points the way it's going, and turns as fast as it's moving */
  b.yaw = wrap((b.yaw ?? 0) + clamp(wrap(Math.atan2(-vx, -vz) - (b.yaw ?? 0)), -4 * dt, 4 * dt));
  b.rla = (b.rla ?? 0) + (Math.hypot(vx, vz) / (BALL * S)) * dt;
  if (o.kind === 'far') return;
  if (!PS.calm && Math.abs(o.d) < 60) G.shake = Math.max(G.shake ?? 0, 0.08);
  crush(b);
  asBoss(b, () => guns(dt, on));
}
/** its two guns, turning on the ends of its axle: level, whatever the ball is doing */
function guns(dt: number, on: boolean) {
  const o = G.orb!,
    b = o.b;
  for (const i of [8, 9]) {
    const g = b.segs[i],
      [rest, half] = gyreArc(b, i),
      /* (it's driving away from you, so they swing right round to look back) */
      want = rest + clamp(wrap(levAim(b, gyrePos(i, b)) - rest), -half * 2.4, half * 2.4);
    g.yw = wrap((g.yw ?? rest) + clamp(wrap(want - (g.yw ?? rest)), -4 * dt, 4 * dt));
    g.mf = Math.max(0, (g.mf ?? 0) - dt);
    g.spn = (g.spn ?? 0) + dt * 20;
  }
  o.fire -= dt;
  if (on && o.fire <= 0 && o.t < o.T - AWAY && o.d > 70) {
    const i = o.x++ % 2 ? 9 : 8,
      dir = i === 9 ? 1 : -1,
      n = 12;
    for (let k = 0; k < n; k++) o.q.push({ at: o.t + 0.25 + k * 0.06, i, sp: dir * ((k / (n - 1)) * 2 - 1) * 10 });
    o.fire = 1.5;
    tone(60, 380, 0.4, 'sawtooth', 0.025);
  }
  for (const q of o.q)
    if (q.at <= o.t) {
      const p = gyreMuzzle(b, q.i, 0);
      shootAt(bWorld(p[0], p[1], p[2], 0), q.sp, 1.6, 0.8, { tr: true, quiet: true });
      G.bul[G.bul.length - 1].gt = 1;
      b.segs[q.i].mf = 0.08;
      tone(190, 80, 0.05, 'square', 0.02);
    }
  o.q = o.q.filter((q) => q.at > o.t);
}
/** whatever's in its way is flattened: rocks, trees, poles, towers, cars, and its own side's vehicles. It scores you nothing */
function crush(b: Boss) {
  const r = BALL * (b.S || 1) * 0.75,
    under = (z: number, x: number, w: number) => Math.abs(z - b.z) < r + 6 && Math.abs(x - b.ox) < r + w;
  let hit = 0;
  const burst = (o: { sx?: number | null; sy?: number; sr?: number }, col: string, big: number) => {
    hit++;
    if (o.sx != null) boom(o.sx, o.sy!, Math.max(big, (o.sr || 0) * 1.2), col, false);
  };
  for (const d of G.L.deco) if (!d.gone && under(d.z, d.x, d.r || 0)) (d.gone = 1), burst(d, '#ffd84d', 14);
  for (const y of G.L.pylons) if (!y.gone && y.fallT == null && under(y.z, y.x, 1)) (y.gone = 1), (y.fallT = 0), burst(y, '#bff8ff', 10);
  for (const t of G.L.towers) if (!t.gone && under(t.z, t.x, t.hw)) (t.gone = 1), (t.fall = 0), (t.rc = null), burst(t, '#ffb03d', 40);
  for (const a of G.traf?.cars ?? []) if (!a.gone && under(a.z, a.x, 2)) (a.gone = 1), burst(a, '#ff9a3d', 12);
  for (const e of G.en) if (!e.gone && isGround(e.type) && under(e.z, e.ox, 3)) (e.gone = 1), burst(e, '#ff9a3d', 24);
  if (hit) crunch(0.35, 0.7, 600);
}
