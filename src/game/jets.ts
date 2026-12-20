/* The two guns taken from bosses, fired like any other special. The Furnace throws a short-range cone of fire that burns
   everything round the reticle and leaves enemies alight. The Cryo lance is a steady beam that slows enemies, then
   freezes them solid: frozen ones can't move or fire, take double damage from your cannons and shatter. */
import { W, H } from '../config';
import { crunch, tone } from '../audio/sfx';
import { G, inp } from '../state';
import type { Bullet, Enemy, OnScreen } from '../types';
import { coreOpen } from './boss';
import { allT, kill, live } from './combat';

/** how long one burst lasts, how far it reaches, and how wide it is on screen */
export const JET = {
  flame: { t: 3, far: 100, r: 84, dps: 8, col: '#ff7a1a' },
  cryo: { t: 3, far: 240, r: 30, dps: 6, col: '#7fe8ff' },
} as const;
/** this much chill and an enemy is frozen solid; less only slows it */
const SOLID = 1.2,
  COLDEST = 3.5;
export const frozen = (e: { frz?: number }) => (e.frz ?? 0) >= SOLID;
/** how fast time passes for a chilled enemy */
export const pace = (e: Enemy) => (e.frz ? 1 - 0.92 * Math.min(1, e.frz / SOLID) : 1);
export const chill = (o: OnScreen, secs: number) => {
  if (o.type && o.type !== 'pu') (o as Enemy).frz = Math.min(COLDEST, ((o as Enemy).frz ?? 0) + secs);
};
export const ignite = (o: OnScreen) => {
  if (o.type && o.type !== 'pu') (o as Enemy).burn = 3;
};

/** steady damage from a beam or a jet (no ricochets or cracks, as each shot makes), flashing boss parts at most about
    three times a second */
export function sear(o: OnScreen, dmg: number) {
  if (o.gone || o.type === 'pu' || o.pk || (o.core && !coreOpen())) return;
  o.hp -= dmg;
  o.hit = 0.12;
  if ((o.seg || o.core) && !((o.flc ?? 0) > 0)) {
    o.fl = 0.16;
    o.flc = 0.34;
  }
  if (o.hp <= 0) kill(o);
}
/** everything live within r pixels of the reticle (or under it, for something big) */
export const under = (r: number, far = 1e9) =>
  allT().filter((o): o is OnScreen => {
    if (!live(o) || o.type === 'pu' || o.pk || o.cz > far) return false;
    const [dx, dy] = [Math.abs(o.sx - inp.rx), Math.abs(o.sy - inp.ry)];
    return o.rc ? dx < (o.rc[2] - o.rc[0]) / 2 + r * 0.3 && dy < (o.rc[3] - o.rc[1]) / 2 + r * 0.3 : Math.hypot(dx, dy) < r + o.sr * 0.6;
  });

let puff = 0;
export function stepJet(dt: number, on: boolean) {
  const j = G.jet;
  if (j) {
    const k = JET[j.k];
    j.t -= dt;
    if (on)
      for (const o of under(k.r, k.far)) {
        const part = !!(o.seg || o.core);
        sear(o, k.dps * dt * (part ? 0.7 : 1));
        if (o.gone || G.bul.includes(o as unknown as Bullet)) continue;
        if (j.k === 'flame') ignite(o);
        else if (part && G.boss) G.boss.fireT += dt * 0.5;
        else chill(o, dt * 2.6);
      }
    if (Math.random() < dt * 9) {
      if (j.k === 'flame') crunch(0.14, 0.3, 700 + Math.random() * 500);
      else tone(1500 + Math.random() * 900, 2400, 0.12, 'sine', 0.025);
    }
    if (j.t <= 0) G.jet = null;
  }
  /* enemies alight, and frozen ones glittering: these effects show in the headset too */
  puff -= dt;
  if (puff > 0) return;
  puff = 0.11;
  for (const e of G.en) {
    if (e.gone || e.sx == null || !(e.burn || e.frz)) continue;
    const r = Math.min(60, e.sr!),
      a = Math.random() * 6.283,
      x = e.sx + Math.cos(a) * r * 0.6,
      y = e.sy! + Math.sin(a) * r * 0.6;
    if (e.burn) G.fx.push({ k: 'ball', x, y, vx: 0, vy: -40, drag: 0.95, r: Math.max(5, r * 0.5), col: Math.random() < 0.5 ? '#ff7a1a' : '#ffd23d', t: 0, life: 0.35 });
    if (e.frz)
      for (const i of frozen(e) ? [0, 1, 2] : [0]) {
        const b = a + i * 2.1;
        G.fx.push({ k: 'shard', x: e.sx + Math.cos(b) * r * 0.8, y: e.sy! + Math.sin(b) * r * 0.8, vx: 0, vy: 10, a: b, va: 1, l: Math.max(5, r * 0.6), col: i ? '#ffffff' : JET.cryo.col, t: 0, life: 0.3 });
      }
  }
}
/** a frozen enemy goes to pieces */
export function shatterIce(o: OnScreen) {
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.283 + Math.random() * 0.4,
      v = 90 + Math.random() * 240;
    G.fx.push({ k: 'shard', x: o.sx, y: o.sy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 260, drag: 0.97, a, va: 8, l: 5 + Math.random() * Math.min(20, o.sr * 0.6), col: i % 3 ? JET.cryo.col : '#ffffff', t: 0, life: 0.7 });
  }
  tone(2400, 900, 0.18, 'triangle', 0.07);
}
/** where a jet comes from on the flat view */
export const nozzles = () => G.mz.map((m, i) => m[0] ?? [W / 2 + (i ? 110 : -110), H - 70]);
