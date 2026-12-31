/* The Frozen moon's ice can be shot. An arch cracks and sheds its icicles, then blows apart from where it broke, and what rains down hits any
   enemy below. The clusters of crystal and the standing stones shatter too, and every third one has something worth having frozen inside it: it
   glows gold. Drawn by render/ice.ts and render/land.ts. */
import { heavier } from './drops';
import { holds } from './iceArchShape';
import { mark } from './goals';
import { crunch, tone } from '../audio/sfx';
import { H, W } from '../config';
import { announce } from '../dom';
import { X, Y } from '../level/track';
import { boom, popText } from '../render/fx';
import { G } from '../state';
import type { CityBit, IceBit, IceForm } from '../types';
import { kill, live } from './combat';
import { magazine } from './upgrades';
import { isGround } from './groundShape';
import { archAt, cracked, iceDrop, iceFoot, lengthHp, PARTS } from './iceArchShape';

const CRUSH = 8;

const bitsOf = (q: IceForm) =>
  (q.bits ??= Array.from({ length: PARTS }, (_, i): IceBit => ({ ct: 1, kind: 'ice', x: 0, y: 0, z: q.z, hp: lengthHp(), max: lengthHp(), hit: 0, t: 0, sx: null, arch: q, i })));
/** the bridges of ice on the moon, and of bone in the Hive city */
const forms = () => G.L.moon?.ice ?? G.L.hive?.sc ?? [];
export const iceTargets = (): CityBit[] => [...forms(), ...crystals()].flatMap((q) => q.bits ?? []).filter((b) => !b.gone && b.sx != null);

/** the clusters of crystal, and the standing stones (scenery everywhere but here) */
const crystals = (): IceForm[] => (G.L.moon ? [...G.L.moon.ice.filter((q) => q.k === 'spire'), ...((G.L.land ?? []).filter((q) => q.k === 'stones' || q.k === 'ship') as unknown as IceForm[])] : []);
/** what each takes. A crashed ship is real work: fire on it nearly all the way in, and it comes apart */
const TOUGH: Record<string, number> = { spire: 32, stones: 40, ship: 66 };
const isShip = (q: IceForm) => (q.k as string) === 'ship';
function stepCrystals(dt: number) {
  for (const q of crystals()) {
    const dz = q.z - G.z,
      hp = TOUGH[q.k] ?? 14;
    if (dz > (isShip(q) ? 440 : 330) || dz < -20) {
      if (q.bits) q.bits[0].sx = null;
      continue;
    }
    const b = (q.bits ??= [{ ct: 1, kind: 'ice', x: q.x, y: 0, z: q.z, hp, max: hp, hit: 0, t: 0, sx: null, arch: q, i: 0 }])[0];
    b.hit = Math.max(0, b.hit - dt);
    if (dz < 1) b.sx = null;
    if (q.fall != null) q.fall += dt;
  }
}
/** one has shattered: whatever was frozen inside is yours */
function shatter(b: IceBit) {
  const q = b.arch,
    x = b.sx ?? W / 2,
    y = b.sy ?? H / 2;
  if (q.fall != null) return;
  q.fall = 0;
  b.gone = 1;
  b.hp = 0;
  b.sx = null;
  if (isShip(q)) {
    G.score += 1500;
    const r = Math.max(30, b.sr ?? 30);
    for (const [i, [u, v]] of ([[0, 0], [-1.1, 0.2], [1.2, -0.1]] as const).entries()) boom(x + u * r, y + v * r, r * (0.8 - i * 0.12), i ? '#ff9a3d' : '#ffd23d', false);
    crunch(0.9, 1.8, 420);
    tone(120, 34, 1.4, 'sawtooth', 0.12);
    popText(x, y - 20, 'Wreck destroyed +1500', '#ffd23d', 1.8);
    const got = heavier();
    popText(W / 2, H * 0.3, `In the wreck: ${got}`, '#ffd23d', 2);
    announce(`Wreck destroyed. Found inside: ${got}.`);
    return;
  }
  G.score += 50;
  boom(x, y, Math.max(14, (b.sr ?? 12) * 0.7), '#a9a4ff', false);
  crunch(0.45, 0.8, 2100);
  tone(2300, 700, 0.35, 'triangle', 0.05);
  if (!holds(q)) {
    /* (even a plain one has a few rounds in it, for an upgraded gun) */
    const more = G.tier > 1 && !G.loaded ? Math.min(Math.round(magazine(G.tier) / 2), magazine(G.tier) * 6 - G.ammo) : 0;
    if (more > 0) G.ammo += more;
    return popText(x, y - 12, more > 0 ? `+${more} shots` : '+50', more > 0 ? '#ffd23d' : '#fff3e6');
  }
  const n = (G.dug = (G.dug ?? 0) + 1) % 4;
  let got: string;
  if (n === 2) (G.sats++, (got = 'Satellite strike +1'));
  else if (n === 0) ((G.bombs = Math.min(9, G.bombs + 1)), (got = 'Nova +1'));
  else got = heavier();
  popText(W / 2, H * 0.3, `In the ice: ${got}`, '#ffd23d', 2);
  announce(`Found in the ice: ${got}.`);
  tone(220, 880, 0.35, 'square', 0.06);
}

/** one length of it has been shot through: down it all comes */
export function archDown(b: IceBit) {
  const q = b.arch;
  if (q.k !== 'arch') return shatter(b);
  if (q.fall != null) {
    return;
  }
  q.fall = 0;
  q.from = b.i;
  G.score += 150;
  popText(b.sx ?? W / 2, (b.sy ?? H / 2) - 14, '+150', '#fff3e6');
  crunch(0.8, 1.3, 1100);
  tone(1700, 260, 0.6, 'triangle', 0.06);
  announce(G.L.hive ? 'Bone bridge down.' : 'Ice bridge down.');
  /* (the feet stay standing) */
  for (const p of bitsOf(q)) {
    p.hp = 2;
    if (p.i === 0 || p.i === PARTS - 1) p.gone = 1;
  }
}

/** what's left of a piece hits whatever is under it as it comes down, flying or driving. Each does it once: enough to finish anything small, and
    badly hurt the rest */
function strike(q: IceForm, b: IceBit) {
  if (b.struck || b.gone || iceDrop(q, b.i).t <= 0) return;
  for (const e of G.en) {
    const drives = isGround(e.type);
    if (e.type === 'pu' || !live(e)) continue;
    if (Math.abs(e.z - q.z) > (drives ? 9 : 7) || Math.abs(e.ox - b.x) > 6.5 || Math.abs(e.oy - b.y) > 6) continue;
    b.struck = 1;
    mark('crush');
    e.hp -= CRUSH;
    e.hit = 0.2;
    popText(e.sx, e.sy - 26, 'Crushed!', '#c9c6ff', 1.2);
    crunch(0.5, 0.6, 700);
    if (e.hp <= 0) kill(e);
    return;
  }
}

export function stepArches(dt: number, on: boolean) {
  stepCrystals(dt);
  for (const q of forms()) {
    if (q.k !== 'arch') continue;
    const dz = q.z - G.z;
    if (dz > 260 || dz < -30) {
      for (const b of q.bits ?? []) b.sx = null;
      continue;
    }
    const f = iceFoot(q);
    for (const b of bitsOf(q)) {
      const p = archAt(q, (b.i + 0.5) / PARTS),
        d = q.fall == null ? 0 : iceDrop(q, b.i).y;
      b.hit = Math.max(0, b.hit - dt);
      b.x = f[0] + p[0] - X(q.z);
      b.y = f[1] + p[1] - d - Y(q.z);
      b.z = q.z + p[2];
      if (dz < 1) b.sx = null;
    }
    const c = cracked(q);
    if (q.fall == null) {
      if (c > 0) q.shed = (q.shed ?? 0) + dt;
      if (c >= 1) archDown(bitsOf(q).reduce((a, b) => (b.hp < a.hp ? b : a)));
      continue;
    }
    q.fall += dt;
    for (const b of bitsOf(q)) {
      if (b.i === 0 || b.i === PARTS - 1) continue;
      if (on && b.hp > 0) strike(q, b);
      if (iceDrop(q, b.i).down) b.gone = 1;
    }
  }
}
