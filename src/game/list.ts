/* A flying boss that has lost every weapon on one side, and still has some on the other: the stripped side is too badly damaged
   to hold its share of the weight, so it sinks, smoking, and the boss flies on like that (its guns that are left stay in view).
   Once the other side has gone too it levels out. (The Leviathan lists as its turbines go: boss.ts.) */
import { announce } from '../dom';
import { S as PS } from '../settings';
import type { Boss, BossKind, V3 } from '../types';
import { boom } from '../render/fx';
import { bWorld, look } from './bossShape';

const FLIERS: BossKind[] = ['vesper', 'maw', 'stormcrow', 'hydra', 'reaper', 'kraken'],
  /** how far over it leans, and how far from the middle a weapon counts as on a side */
  LEAN = 0.36,
  SIDE = 4;

/** (each side: how many weapons it had, and has left) */
function sides(b: Boss) {
  const had = [0, 0],
    left = [0, 0];
  for (const g of b.segs) {
    const x = b.def.pos!(g.i, b)[0];
    if (Math.abs(x) < SIDE) continue;
    const s = x < 0 ? 0 : 1;
    had[s]++;
    if (!g.gone) left[s]++;
  }
  return { had, left };
}
/** which side has been stripped: -1 (its -x side), 1, or 0 */
export function stripped(b: Boss): number {
  if (!FLIERS.includes(b.kind) || b.crip) return 0;
  const { had, left } = sides(b);
  return !had[0] || !had[1] || !!left[0] === !!left[1] ? 0 : left[0] ? 1 : -1;
}
export function stepList(b: Boss, dt: number) {
  const s = b.phase === 'die' ? 0 : stripped(b),
    was = b.sagS ?? 0,
    want = s ? -s * (LEAN + (PS.calm ? 0 : Math.sin(b.t * 1.7) * 0.025)) : 0;
  b.sag = (b.sag ?? 0) + (want - (b.sag ?? 0)) * Math.min(1, dt * 1.1);
  b.sagS = s;
  if (s && s !== was && b.phase === 'fight') {
    announce(`${look.name} has lost all its weapons on one side. That side is on fire, and sinking.`);
    /* it goes up: a run of explosions along that side */
    for (const g of b.segs) if (g.gone && b.def.pos!(g.i, b)[0] * s > SIDE && g.sx != null) boom(g.sx, g.sy!, 20, '#ff9a3d', true);
  }
  burn(b, dt);
}
/** every stripped side burns until it's destroyed: flames at the empty mounts, smoke left hanging in the air behind it, and
    sparks raining down (fewer, and no flicker, with Reduce motion on) */
function burn(b: Boss, dt: number) {
  const q = (b.wr ??= []);
  for (const w of q) {
    w.t += dt;
    if (w.k === 'spark') w.v[1] -= 30 * dt;
    for (let i = 0; i < 3; i++) w.p[i] += w.v[i] * dt;
  }
  b.wr = q.filter((w) => w.t < w.life);
  if (!FLIERS.includes(b.kind) || b.crip || b.dv === 'under' || b.ret === 'away' || b.at == null) return;
  const { had, left } = sides(b);
  b.sagT = (b.sagT ?? 0) - dt;
  if (b.sagT > 0) return;
  b.sagT = PS.calm ? 0.16 : 0.07;
  for (const side of [0, 1]) {
    if (!had[side] || left[side]) continue;
    const hurt = b.segs.filter((g) => g.gone && (side ? 1 : -1) * b.def.pos!(g.i, b)[0] > SIDE),
      /* (three mounts keep burning, rather than the fire hopping about) */
      g = hurt[Math.floor(b.t / 0.07) % Math.min(3, hurt.length)];
    if (!g) continue;
    const p = b.def.pos!(g.i, b),
      w = bWorld(p[0], p[1] + 1, p[2], 0),
      rnd = (n: number) => (Math.random() - 0.5) * n;
    b.wr.push({ k: 'fire', p: [...w] as V3, v: [rnd(4), 7 + rnd(4), rnd(4)], t: 0, life: 0.6, r: 11 + rnd(4) });
    b.wr.push({ k: 'smoke', p: [w[0], w[1] + 2, w[2]], v: [rnd(4), 8 + rnd(3), rnd(4)], t: 0, life: 3, r: 6 + rnd(2) });
    if (Math.random() < (PS.calm ? 0.15 : 0.6)) for (let i = 0; i < 3; i++) b.wr.push({ k: 'spark', p: [...w] as V3, v: [rnd(44), 6 + Math.random() * 18, rnd(44)], t: 0, life: 0.6 + Math.random() * 0.5, r: 1 });
  }
}
