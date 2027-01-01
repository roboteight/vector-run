/* Shooting and being shot: targeting, cannon fire, damage, kills, power-ups, the nova bomb and dodging. */
import { buzz } from '../ui/buzz';
import { bleeds, bloodyDeath, bossBleeds, nick, splatter, spurt } from './gore';
import { crackle } from '../render/cracks';
import { mark, markHit } from './goals';
import { hitTall, onTower } from './towers';
import type { Skyscraper } from '../types';
import { downed } from './tally';
import { spook } from './nerve';
import { frozen, shatterIce } from './jets';
import { fuse, fused } from './fusion';
import { helpNow } from './help';
import { heatUp, hot, nearHot } from './heat';
import { has, magazine, maxShield, rackful } from './upgrades';
import { rollWarnOff } from '../ui/rollWarn';
import { vr } from '../vr/flag';
import { carrierGunDown, carrierTargets } from './carrier';
import { trainPartDown, trainTargets } from './train';
import { isGround } from './groundShape';
import { isSea } from './navyShape';
import { blastAt } from './blast';
import { airDown, airOn, armourDown, blast } from './airfight';
import { cvWorld } from './carrierShape';
import { aimYou, inOpen } from './open';
import type { BossSeg, TrainPart, Bullet, CarrierGun, CaveBit, IceBit } from '../types';
import { ECOL, FAR, GUN, H, INV_T, isSpecial, KINDS, MAG_T, need, pickSpecial, PU, SPEC, TIER, TYPES, W } from '../config';
import { announce } from '../dom';
import { crunch, tone } from '../audio/sfx';
import { biomeAt, X, Y } from '../level/track';
import { boom, popText } from '../render/fx';
import { P, S } from '../settings';
import { G, inp, mode } from '../state';
import type {
  CityBit,
  Span,
  Deco,
  Enemy,
  Decoy,
  Gate,
  GatePylon,
  OnScreen,
  Pack,
  PowerKind,
  Target,
  Tower,
  V3,
} from '../types';
import { over } from '../ui/menu';
import { warded } from './bossShape';
import { spared } from './krakenShape';
import { bossHit, coreOpen, look } from './boss';
import { deflect, grantSpecial } from './special';
import { hint } from '../ui/hints';
import { callOver } from '../ui/radio';
import { airKill } from './support';
import { T } from './trophies';
import { hitGate, pylonDown, shatter } from './gate';
import { hitTower, topple } from './tower';
import { cityDown, civilianHit, cityTargets } from './city';
import { wormHit, wormT } from './worm';
import { openPack, packFalling } from './drops';
import { fromScr } from '../render/camera';

/** head hits for each long creature (body segments use TYPES): the head is the toughest part */
export const HEAD_HP: Record<string, number> = { worm: 3, dragon: 14, eel: 18 };

/** seconds between shots for each enemy type, shorter each sector (99: it has its own way of attacking) */
export const rate = (e: Enemy) =>
  ({
    grub: 6,
    wisp: 2.8,
    imp: 99,
    /* (boats and sea forts fire for themselves: game/navy.ts) */
    wavebike: 99,
    gunboat: 99,
    hovercraft: 99,
    hydrofoil: 99,
    skimmer: 99,
    sub: 99,
    corvette: 99,
    destroyer: 99,
    mount: 99,
    orb: 3.3,
    worm: 2.6,
    dragon: 3.2,
    eel: 2.2,
    jelly: 4,
    /* (one shot from the roof, then it drops on you) */
    creeper: 99,
    manta: 99,
    raider: 2.4,
    drone: 2.1,
    lifter: 1.7,
    hornet: 1.9,
    vortex: 2.6,
    rook: 2,
    kami: 1e9,
    jeep: 99,
    apc: 99,
    tank: 99,
    heavy: 99, truck: 9, hound: 99, skiff: 99, trike: 99, barge: 99, frostfang: 99, icecrawler: 99, stalker: 99, crestguard: 99, spitter: 99, lamprey: 99, brood: 99, sandwasp: 2.6, carrion: 2.2, frostmoth: 2.2, shard: 2.6,
    pu: 99,
  })[e.type] *
  Math.max(0.36, 1 - G.sector * 0.1) *
  (0.6 + Math.random() * 0.5);

export function shoot(e: Enemy, spread: number) {
  /* (only so many shots on their way to you at once: enough to see each one and do something about it) */
  if (!G.af && G.bul.filter((b) => !b.gone && !b.dec).length >= maxShots()) return;
  /* (and they come in faster, sector by sector: always time to roll, but not to finish off everything else first) */
  shootAt([X(e.z) + e.ox, Y(e.z) + e.oy, e.z], spread, Math.max(1.3, 1.9 - Math.max(0, G.sector - 2) * 0.06));
}
/** fire an enemy shot from p at where you'll be in T seconds; a rocket climbs `arc` units above the straight
    line on its way, a tracer is a gun round */
/** how many enemy shots can be in the air at once on the rail */
export const maxShots = () => 4 + Math.floor(G.sector / 2);
export function shootAt(
  p: V3,
  spread: number,
  T = 1.9,
  jit = 1,
  kind?: { rk?: boolean; tr?: boolean; rl?: boolean; arc?: number; quiet?: boolean },
  to?: V3,
) {
  /* (fought in the open, a boss aims at wherever you'll be, and shots from further off take longer) */
  const open = !to && inOpen() ? aimYou(p, spread, T, jit) : null;
  if (open) {
    to = open.t;
    T = open.T;
  }
  const zt = G.z + G.v * (G.ease ?? 1) * T,
    t: V3 = to ?? [
      X(zt) + (G.off || 0) + spread + (Math.random() - 0.5) * 3 * jit,
      Y(zt) + (G.lift || 0) + (G.af ? 0 : (G.flo?.[1] ?? 0)) + (Math.random() - 0.5) * 2 * jit,
      zt,
    ];
  G.bul.push({
    x: p[0],
    y: p[1],
    z: p[2],
    vx: (t[0] - p[0]) / T,
    vy: (t[1] - p[1]) / T,
    vz: (t[2] - p[2]) / T,
    t: 0,
    hp: 1,
    hit: 0,
  });
  const b = G.bul[G.bul.length - 1];
  if (kind?.rk) {
    /* climbs, then falls onto the same point: a parabola whose peak is arc above the straight line */
    const h = (kind.arc ?? 0) * 4;
    b.rkt = 1;
    b.vy += h / T;
    b.ay = (-2 * h) / (T * T);
  }
  if (kind?.tr) b.tr = 1;
  if (kind?.quiet) {
    /* (a beam's stream of shots: the beam makes its own sound) */
  } else if (kind?.rl) {
    b.rl = 1;
    tone(1800, 120, 0.35, 'sawtooth', 0.07);
    crunch(0.15, 0.3, 4000);
  } else if (kind?.tr) tone(900, 500, 0.05, 'square', 0.03);
  else if (kind?.rk) tone(160, 520, 0.22, 'sawtooth', 0.035);
  else tone(300, 520, 0.12, 'triangle', 0.05);
}

/** down to your last shield */
export const lastShield = () => G.shield === 1 && !G.unstop && mode === 'play';

export function hurt() {
  if (G.pw.inv > 0) return;
  /* the UNSTOPPABLE cheat: the hit glances off a full shield */
  if (G.unstop) {
    G.shield = maxShield();
    G.inv = 0.4;
    /* (a fainter red than a real hit, so you can still tell what's reaching you) */
    G.hurt = Math.max(G.hurt, 0.3);
    buzz('glance');
    tone(1200, 700, 0.12, 'triangle', 0.05);
    return;
  }
  if (G.df) {
    buzz('glance');
    return deflect();
  }
  /* (on the way out of the Ark your last shield holds: you've already won) */
  if (G.flee && G.shield <= 1) {
    G.inv = 1.5;
    G.hurt = 0.4;
    tone(180, 50, 0.4, 'sawtooth', 0.15);
    return;
  }
  G.shield--;
  buzz('hit');
  G.hitAt = performance.now();
  T.hit();
  markHit();
  /* (a breather after each hit: longer in a boss fight, where shots come thick and fast) */
  G.inv = G.boss ? 2.1 : G.sector < 3 ? 1.9 : 1.5;
  G.hurt = 0.7;
  G.shake = S.calm ? 0 : 0.35;
  G.combo = 0;
  G.ct = 0;
  tone(180, 50, 0.4, 'sawtooth', 0.2);
  crunch(0.15, 0.25, 600);
  crackle(G.shield);
  if (G.shield <= 0) return over();
  /* (a hit costs a shield, never your cannons: those only step down when their shots run out) */
  if (G.shield === 1) {
    popText(W / 2, H * 0.32, 'Last shield!', '#ff8a8a', 1.8);
    tone(880, 440, 0.35, 'square', 0.05, 0.15);
  }
  announce(`Hit. ${G.shield === 1 ? 'Last shield' : `Shield ${G.shield} of ${maxShield()}`}.`);
}

/** on screen this frame and not destroyed */
export const live = (o: Target): o is OnScreen => !o.gone && o.sx != null;
/** everything the reticle can lock on to */
export const allT = (): Target[] => [
  ...G.en,
  ...G.bul,
  ...G.L.deco.filter((d) => d.sx != null && !d.gone),
  ...G.L.pylons.filter((y) => y.sx != null && !y.gone),
  ...G.L.gates.flatMap((g): Target[] => [...g.pyl, g]),
  ...G.L.towers.filter((t) => !t.prop && t.sx != null && !t.gone),
  ...G.packs.filter((p) => p.sx != null && !p.gone),
  ...(G.boss && G.boss.phase === 'fight' ? [...G.boss.segs, G.boss.core] : []),
  ...carrierTargets(),
  ...trainTargets(),
  ...cityTargets(),
  ...wormT().filter((g) => g.sx != null && !g.gone),
  /* (flares meant to be taken for the real thing) */
  ...(G.boss?.flr ?? []).filter((f) => f.bait && f.sx != null && !f.gone),
];
/** is an aim point on a target: within its radius, or for a big one (a tower) inside its outline */
function reach(o: OnScreen, ax: number, ay: number, pad: number) {
  if (!o.rc) return Math.hypot(o.sx - ax, o.sy - ay) < o.sr + pad;
  const [x, y] = fromScr(ax, ay),
    [x0, y0, x1, y1] = o.rc;
  return x > x0 - pad && x < x1 + pad && y > y0 - pad && y < y1 + pad;
}
/** how far off a target the reticle can be and still lock on: more with Aim assist, and with the Targeting upgrade */
const padding = () => (S.assist || helpNow() === 'full' ? 26 : 8) + 9 * has('aim');
/** city scenery that's no danger to you */
const idle = (o: Target) => {
  const c = o as Partial<CityBit & Span>;
  return c.kind === 'light' || (c.kind === 'ice' && ((c as Partial<CaveBit>).cave ? !(c as CaveBit).cave.way && (c as CaveBit).cave.k !== 'rock' : (c as Partial<IceBit>).arch?.fall == null)) || (c.kind === 'span' && !c.low && !c.hold);
};
/** the nearest target under the reticle, or under another aim point */
export function target(ax = inp.rx, ay = inp.ry, wide = 0): OnScreen | null {
  let t: OnScreen | null = null,
    bz = 1e9;
  const pad = padding() + wide;
  for (const o of [...allT(), ...(G.af?.towers ?? [])]) {
    if (!live(o)) continue;
    /* (a tower counts only where it really is: no leeway) */
    if (o.sk && !reach(o, ax, ay, -3)) continue;
    /* (a bridge overhead or a traffic light only when nothing else is under the reticle: they never soak up shots
       meant for an enemy beyond) */
    /* (and a ring's generator comes before whatever's adrift in front of it) */
    const d = o.cz + (idle(o) ? 1e4 : 0) - ((o as Partial<GatePylon>).gate?.ring ? 400 : 0);
    /* (a fighter in a dogfight is small and quick, so it's a little easier to hit; the shot still goes where you aim) */
    if (d < bz && reach(o, ax, ay, pad + ((o as Partial<Enemy>).ap ? 10 : (o as Partial<Bullet>).big ? 16 : 0))) {
      bz = d;
      t = o;
    }
  }
  /* (a carrier's gun, or a vehicle on the ground, never comes between you and the fighter you're after, if both are under the reticle) */
  const on = G.af?.tgt as Target | null | undefined;
  if (!vr.on && (t?.cg || (t as Enemy | null)?.gw != null) && on && live(on) && reach(on, ax, ay, pad + 10)) return on;
  return t;
}
/** what auto-fire shoots at under the reticle (or another aim point): enemies, and a tower blocking the track,
    or an asteroid,
    with Auto-fire on; power-ups and care packages with Auto-fire at power-ups on. It never shoots crystals or scenery, which are
    yours to choose */
/** something else (a plane, a vehicle, a power-up or a crate) while you're following one: shooting at it costs you the lock */
const prize = (o: Target | null) => !!o && (o.type === 'pu' || !!o.pk);
export function strays(o: Target | null): boolean {
  const l = G.af?.fol;
  if (!l || !o || (o as unknown) === l) return false;
  if (prize(o)) return true;
  return !!(o as Partial<Enemy>).ap || !!o.cg || (o as Partial<Enemy>).gw != null || (!('segs' in l) && !!(o.seg || o.core));
}
export function foeAt(ax = inp.rx, ay = inp.ry): OnScreen | null {
  if ((!S.auto && !S.autoPu) || nearHot()) return null;
  const pad = padding(),
    /* (nothing to shoot at behind a tower) */
    wall = Math.min(...(G.af?.towers ?? []).filter((t) => live(t) && reach(t as OnScreen, ax, ay, -3)).map((t) => t.cz!), Infinity);
  return (
    allT().find(
      (o): o is OnScreen =>
        live(o) &&
        o.cz! < wall &&
        !warded(o) &&
        /* (auto-fire never breaks your lock for you) */
        !strays(o) &&
        (o.type === 'pu' || o.pk
          ? S.autoPu
          : S.auto && (!!o.type || !!(o as Partial<Bullet>).fan || !!o.seg || !!o.core || !!o.tw || !!(o as Partial<GatePylon>).gate || !!o.cg || !!o.tp || !!o.wm || (!!G.L.pas && (!!(o as Partial<CaveBit>).cave?.way || (!!(o as Partial<CaveBit>).ast && o.cz! < 330) || (!!(o as Partial<Deco>).rk && o.cz! < 200))) || !!o.foe || !!(o as Decoy).bait || !!(o as Partial<Bullet>).big)) &&
        reach(o, ax, ay, pad),
    ) ?? null
  );
}
/** no chain lightning from what you hit to what you didn't aim at: in VR, where your hands aim, and in a dogfight */
const straight = () => vr.on || (!!G.af && G.af.ph !== 'offer');
/** with Spread, a fan of three: how far to each side the outer two go */
const FAN = 40;
/** an upgraded gun's shot from one cannon on its own costs half a shot: this is the half already spent */
let half = false;
/** fire the cannons at the reticle; with only, fire that one cannon (0 left, 1 right) at its own aim point */
export function fire(only?: number) {
  if (hot()) return;
  const T = G.tier,
    sp = TIER[T]!,
    cd = sp.cd * (G.pw.rapid > 0 ? 0.5 : 1),
    one = only !== undefined;
  /* each cannon on its own fires at the rate it has when both fire together: half the gun's rate for the Mk I,
     whose cannons take turns, so two hands together match one trigger */
  if (one) inp.gCool[only] = T === 1 ? cd * 2 : cd;
  else inp.cool = cd;
  /* (one cannon on its own is half the fire, so it heats half as fast) */
  heatUp(one && T > 1 ? cd / 2 : cd);
  if (one) G.side = only;
  /* Mk I alternates cannons; upgraded guns fire both */
  const guns = one ? [only] : T === 1 ? [(G.side ^= 1)] : [0, 1],
    ax = one ? inp.ax[only] : inp.rx,
    ay = one ? inp.ay[only] : inp.ry,
    /* (every shot flies straight to where the gun points, and never bends toward a target. What it hits is whatever is
       there, or on desktop within a few pixels of it) */
    fan = G.pw.spread ? [0, -FAN, FAN] : [0],
    /* (with Spread the three cover the gaps between them too, so nothing slips through the middle; in VR they're lines) */
    ts = fan.map((d) => target(ax + d, ay, d && !vr.on ? 16 : 0));
  /* (one shot opens a power-up, so that one's enough; a plane crossing your fire takes three) */
  if (G.af?.fol && ts.some(strays)) G.af.astray = (G.af.astray ?? 0) + (ts.some(prize) ? 4 : 1);
  let n = 0;
  for (const i of guns) {
    G.rec[i] = 1;
    for (const m of G.mz[i]) {
      G.fx.push({ k: 'star', x: m[0], y: m[1], r: 22 + T * 4, a: Math.random(), col: GUN, t: 0, life: 0.07 });
      for (const [k, o] of ts.entries()) {
        G.bo.push({
          x0: m[0],
          y0: m[1],
          x1: ax + fan[k],
          y1: ay,
          t: 0,
          dur: 0.09,
          o,
          /* (Spread is for hitting more things, not one thing three times over: where its outer shots land on what the middle one
             hit, or on another part of the same boss, they do a quarter) */
          dmg: k && o && (o === ts[0] || ((o.seg || o.core) && ts[0] && (ts[0].seg || ts[0].core))) ? sp.dmg / 4 : sp.dmg,
          tier: T,
          arc: !!o && n++ < sp.arcs,
          g: one ? only : undefined,
          fan: fan[k],
        });
      }
    }
  }
  tone(G.side ? 980 : 880, 200, 0.09, 'sawtooth', 0.03 + T * 0.006);
  if (T > 2) tone(1800, 600, 0.07, 'square', 0.015);
  if (T > 1 && !fused('storm') && !(one && (half = !half))) {
    G.ammo--;
    if (G.ammo === 5) {
      popText(W / 2, H * 0.3, 'Low ammo', ECOL.bul, 1.1);
      announce('Low ammo: 5 shots left.');
    }
    if (G.ammo <= 0) {
      G.tier = 1;
      G.chg = 0;
      G.ammo = 0;
      popText(W / 2, H * 0.3, 'Out of ammo: Mk I', ECOL.bul, 1.4);
      announce('Out of ammo. Back to Mk I cannons.');
      tone(300, 120, 0.25, 'square', 0.06);
    }
  }
}

/** a red crystal was shot: fill the charge, upgrading the cannons when full */
function charge() {
  if (G.tier >= 4) {
    G.score += 50;
    /* (never cuts a bigger stock, like the ammo chest's, down to the usual cap) */
    G.ammo = Math.max(G.ammo, Math.min(magazine(4), G.ammo + 2));
    return;
  }
  /* crystals also top up an upgraded cannon's shots while it charges toward the next Mark */
  if (G.tier > 1) G.ammo = Math.max(G.ammo, Math.min(magazine(G.tier), G.ammo + 1));
  if (++G.chg < need(G.tier)) return;
  G.tier++;
  T.tier(G.tier);
  G.chg = 0;
  G.ammo = magazine(G.tier);
  const nm = TIER[G.tier]!.name;
  popText(W / 2, H * 0.3, nm, GUN);
  for (const g of G.mz)
    for (const m of g) G.fx.push({ k: 'ring', x: m[0], y: m[1], r: 10, gr: 300, col: GUN, t: 0, life: 0.45 });
  tone(440, 880, 0.2, 'square', 0.08);
  tone(660, 1320, 0.25, 'square', 0.07, 0.1);
  tone(880, 1760, 0.3, 'triangle', 0.08, 0.2);
  announce(`Cannons upgraded: ${nm}.`);
}

/** a bolt reached its target */
export function landBolt(b: (typeof G.bo)[number]) {
  const o = b.o;
  if (o?.ff) return hitGate(o as Gate, b.x1, b.y1, b.dmg || 1);
  if (o?.sk) {
    G.fx.push({ k: 'star', x: b.x1, y: b.y1, r: 13, a: Math.random(), col: '#ffb060', t: 0, life: 0.08 });
    return hitTall(o as Skyscraper, b.dmg || 1, onTower(b.x1, b.y1));
  }
  if (o?.tw) return hitTower(o as Tower, b.x1, b.y1, b.dmg || 1);
  if (b.arc && !straight()) {
    /* chain lightning jumps to the nearest other target */
    const c = allT()
      .filter((t): t is OnScreen => t !== o && live(t) && t.type !== 'pu' && !(t.core && !coreOpen()))
      .map((t) => [Math.hypot(t.sx - b.x1, t.sy - b.y1), t] as const)
      .filter((a) => a[0] < 170)
      .sort((a, b2) => a[0] - b2[0])[0];
    if (c) {
      const t = c[1];
      G.fx.push({ k: 'arc', x: b.x1, y: b.y1, x2: t.sx, y2: t.sy, col: '#bff8ff', t: 0, life: 0.16 });
      t.hp -= 1;
      t.hit = 0.12;
      if (t.hp <= 0) kill(t);
    }
  }
  if (o && !o.gone && o.seg && warded(o) && !(G.boss!.tip! > 0)) {
    G.boss!.tip = 3;
    popText(b.x1, b.y1 - 30, G.boss!.kind === 'kraken' ? 'Armoured: hit its other arms first' : 'Armoured: hit its turbines', look.col, 1.2);
  }
  if (o && o.core && !o.gone && !coreOpen()) {
    /* the shielded core deflects shots */
    if (!(G.boss!.tip! > 0)) {
      G.boss!.tip = 1.4;
      popText(b.x1, b.y1 - 30, warded(o) ? 'Shielded: hit its turbines' : 'Shielded: hit the armour', look.col, 1.2);
    }
    G.fx.push({ k: 'star', x: b.x1, y: b.y1, r: 16, a: Math.random(), col: '#ffffff', t: 0, life: 0.07 });
    tone(2200, 1600, 0.05, 'square', 0.03);
    return;
  }
  if (o && !o.gone) {
    o.hp -= (b.dmg || 1) * (frozen(o as Enemy) ? 2 : 1);
    /* a crate still falling on its parachute bursts open at the first hit */
    if ((o as Pack).pk && packFalling(o as Pack)) o.hp = 0;
    o.hit = 0.12;
    if (o.ct && (o as CityBit).kind === 'car') civilianHit();
    /* boss parts flash at most about 3 times a second */
    if ((o.seg || o.core) && !((o.flc ?? 0) > 0)) {
      o.fl = 0.16;
      o.flc = 0.34;
    }
    if (o.hp <= 0) kill(o);
    else {
      /* (small sparks on a carrier or a boss, or steady fire buries what you're aiming at in light) */
      /* (where the shot landed, not the middle of what it hit) */
      if (bleeds(o as Enemy)) nick(o as Enemy);
      else if (!((o.seg || o.core) && (bossBleeds(G.boss) || G.boss?.kind === 'devourer'))) boom(
        b.x1,
        b.y1,
        o.cg || o.seg || o.core ? 6 : o.sr! * 0.6,
        o.seg ? look.col : o.core ? look.core : o.type ? ECOL[o.type] : ECOL.bul,
        false,
      );
      tone(520, 300, 0.06, 'square', 0.06);
    }
  } else G.fx.push({ k: 'flash', x: b.x1, y: b.y1, r: 12, col: GUN, t: 0, life: 0.08 });
}

/** a rock formation shot apart: it bursts into tumbling chunks and dust */
function breakRock(o: OnScreen) {
  G.score += 15;
  popText(o.sx, o.sy - o.sr - 8, '+15', '#fff3e6');
  const col = P()[1];
  boom(o.sx, o.sy, Math.max(12, o.sr * 1.2), col, false);
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * 6.283,
      v = 50 + Math.random() * 180;
    G.fx.push({
      k: 'shard',
      x: o.sx,
      y: o.sy,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 60,
      a: Math.random() * 6,
      l: 6 + Math.random() * Math.min(24, o.sr * 0.5),
      col: i % 3 ? col : '#9c8f84',
      t: 0,
      life: 0.7 + Math.random() * 0.5,
    });
  }
  crunch(0.3, 0.45, 900);
  tone(110, 40, 0.25, 'sine', 0.12);
  /* some rocks hide a power-up: it pops out toward the track, a little ahead of you, to be shot and collected */
  const d = o as unknown as Deco;
  if (d.loot) {
    G.en.push(makePu(Math.max(d.z, G.z + 24), d.x * 0.6, d.y + 2, d.loot));
    tone(900, 1500, 0.12, 'triangle', 0.07, 0.08);
    announce('A power-up was hidden in the rock.');
  }
}

/** the old friend shot down: it goes up with a bang of its own, and the whole screen knows */
function oldFriend(e: Enemy) {
  if (e.sx != null) for (const [s, c] of [[150, '#ffd23d'], [90, '#ff9a3d'], [50, '#fff2c4']] as const) boom(e.sx, e.sy ?? H / 2, s, c, true);
  /* (right across the middle, rather than down the side with the rest) */
  popText(W / 2 + 0.5, H * 0.26, 'Was that a TIE fighter!?', '#ffd23d', 3.6);
  announce('Was that a TIE fighter!?');
  for (const [i, f] of [523, 659, 784, 1047].entries()) tone(f, f, 0.22, 'square', 0.05, i * 0.1);
}
export function kill(o: Target) {
  /* a decoy: gone in a puff, and worth nothing */
  if ((o as Decoy).bait) {
    o.gone = 1;
    if (o.sx != null) boom(o.sx, o.sy!, 10, '#ffb36b', false);
    return;
  }
  /* (armoured: it's only been worn down, see bossStep) */
  if (warded(o) || (o.seg && G.boss && spared(G.boss, (o as BossSeg).i))) return;
  if (o.ff) return shatter(o as Gate, false);
  if (o.tw) return topple(o as Tower, false);
  if (o.pk) return openPack(o as Pack);
  if (o.cg) return carrierGunDown(o as CarrierGun);
  if (o.tp) return trainPartDown(o as TrainPart);
  if (o.ct) return cityDown(o as CityBit);
  o.gone = 1;
  if (o.wm) return wormHit(o);
  if (o.seg || o.core) return bossHit(o);
  if (o.pole) {
    /* telephone poles topple */
    const y = o as typeof o & { fallT?: number };
    y.fallT = 0;
    G.score += 10;
    popText(o.sx!, o.sy! - 24, '+10', '#fff3e6');
    boom(o.sx!, o.sy! - o.sr!, 10, '#bff8ff', false);
    tone(1500, 300, 0.3, 'sawtooth', 0.05);
    crunch(0.12, 0.3, 1800);
    T.pole();
    return;
  }
  if (o.rk) return breakRock(o as OnScreen);
  if ((o as Partial<Deco>).egg) {
    /* (one of the Matriarch's eggs: it bursts) */
    const d = o as Deco & OnScreen;
    G.score += 25;
    mark('egg');
    T.egg();
    popText(d.sx, d.sy - d.sr - 8, '+25', '#fff3e6');
    boom(d.sx, d.sy, Math.max(8, d.sr * 0.7), '#ff2a75', false);
    spurt([X(d.z) + d.x, Y(d.z) + d.y, d.z], [0, 0.6, -0.2], 12, 15);
    return crunch(0.14, 0.25, 700);
  }
  if (o.gp) return pylonDown(o as GatePylon);
  if (o.type === 'pu') return grant(o as Enemy);
  if (o.type && G.train?.haul) mark('trFoe');
  const pts = o.cr ? 50 : o.type ? TYPES[o.type].pts : 25,
    col = o.cr ? P()[0] : o.type ? ECOL[o.type] : ECOL.bul;
  G.combo = G.ct > 0 ? Math.min(4, G.combo + 1) : 1;
  G.ct = 1.4;
  const got = pts * G.combo;
  G.score += got;
  T.combo(G.combo);
  T.score();
  if ((o as { trp?: 1 }).trp) mark('torp');
  if ((o as { fan?: unknown }).fan) {
    mark('fan');
    popText(o.sx!, o.sy! - o.sr! - 12, 'Turbine destroyed', '#ffb44a', 1.6);
    boom(o.sx!, o.sy!, Math.max(30, o.sr!), '#ff9a3d', true);
  }
  if (o.type) {
    const e = o as Enemy;
    if (e.dk && e.dk.t == null) mark('docked');
    if (o.type === 'barge' || o.type === 'creeper' || o.type === 'brood') mark(o.type);
    else if (isSea(o.type) && o.type !== 'mount') mark('ship');
    downed(o);
    T.kill(o as Enemy);
    if ((o as Enemy).old) oldFriend(o as Enemy);
    spook(o as Enemy);
    if (frozen(o as Enemy)) shatterIce(o as OnScreen);
    airKill();
    splatter(o as Enemy);
  } else if (o.cr) T.crystal();
  if ((o as Enemy).ap) {
    /* a bandit in a dogfight: a proper fireball, however far off, and its burning wreck falls out of the sky */
    boom(o.sx!, o.sy!, Math.max(26, o.sr! * 1.5), '#ff9a3d', true);
    airDown(o as Enemy);
  } else if (bleeds(o as Enemy)) bloodyDeath(o as Enemy, col);
  else if (isGround(o.type) || isSea(o.type) || o.type === 'kami') {
    /* a vehicle goes up in a fireball, with bits of it flying */
    const e = o as Enemy;
    blastAt(X(e.z) + e.ox, Y(e.z) + e.oy, e.z, TYPES[e.type].r * 1.8);
    boom(o.sx!, o.sy!, Math.max(10, o.sr!), col, true);
  } else boom(o.sx!, o.sy!, Math.max(10, o.sr!), col, !!o.type);
  popText(o.sx!, o.sy! - o.sr! - 8, '+' + got, '#fff3e6');
  if (o.type && !bleeds(o as Enemy)) {
    crunch(0.28, o.type === 'orb' ? 0.6 : 0.4, o.type === 'orb' ? 900 : 1600);
    tone(140, 40, 0.3, 'sine', 0.18);
  } else if (!o.type) crunch(0.08, 0.15, 2400);
  const wd = (o as Enemy).wd;
  if (wd && !--wd.pack.left) {
    /* every one of the Wardens shot down, none of them getting through */
    const bonus = 2500;
    G.score += bonus;
    popText(W / 2, H * 0.26, `All Wardens down +${bonus}`, ECOL.orb, 2.2);
    announce(`All ${wd.pack.n} Wardens down. ${bonus} bonus points.`);
    callOver(/Wardens/);
    crunch(0.6, 1, 600);
  }
  if ((o as Enemy).grp) {
    /* (before the count, since it can add pieces of its own) */
    if ((o.type === 'dragon' || o.type === 'eel') && (o as Enemy).idx === 0) breakApart(o as Enemy);
    wormDown(o as Enemy);
    if (o.type === 'worm') breakWorm(o as Enemy);
  }
  if (o.cr) {
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * 6.283,
        v = 60 + Math.random() * 200;
      G.fx.push({
        k: 'shard',
        x: o.sx!,
        y: o.sy!,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        g: 300,
        drag: 0.97,
        a: Math.random() * 6,
        va: (Math.random() - 0.5) * 16,
        l: 3 + o.sr! * 0.5,
        col,
        t: 0,
        life: 0.6,
      });
    }
    tone(1200, 1900, 0.08, 'triangle', 0.06);
    charge();
  }
  /* violet hulks always drop a power-up, and so does the last of a pack of Wardens; any other enemy sometimes does, more often in later sectors
     (about 5% in sector 1, 15% by sector 8), and sometimes it's special ammunition */
  if ((o as Enemy).gw != null) armourDown(o as Enemy);
  else if (o.type && !(o as Enemy).ap) {
    const e = o as Enemy;
    if ((o.type === 'orb' && (!e.wd || !e.wd.pack.left)) || Math.random() < Math.min(0.16, 0.035 + G.sector * 0.015))
      G.en.push(
        makePu(
          e.z,
          e.ox,
          e.oy,
          Math.random() < 0.3 ? pickSpecial(Math.random(), G.sector) : KINDS[Math.floor(Math.random() * 4)],
        ),
      );
  }
}

/** a worm shot through the middle breaks in two: the part behind the gap squirms off on its own */
function breakWorm(e: Enemy) {
  const tail = G.en.filter((o) => o.grp === e.grp && !o.gone && o.idx! > e.idx! && o.piece === e.piece);
  if (!tail.length) return;
  const p = {
    f: 2.2 + Math.random() * 1.4,
    vx: (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 5),
    vy: (Math.random() - 0.5) * 6,
    t0: e.t,
  };
  for (const o of tail) o.piece = p;
}

/** the fewest pieces a dragon or eel breaks into */
const BREAK_MIN = 5;
/** a dragon's or giant eel's head shot off while its body is left: it breaks apart, and every segment out of
    the water drops to the ground and bounces down the track at you, keeping its place across it (an eel's
    segments still under the water sink away). Each takes two hits; the ones in your path must be shot or
    dodged, and the rest roll harmlessly past */
function breakApart(head: Enemy) {
  const body = G.en.filter((o) => o.grp === head.grp && !o.gone && o !== head);
  for (const b of body) if (b.sub) b.gone = 1;
  const balls = body.filter((b) => !b.sub),
    g = head.grp!;
  /* (with most of the body already shot away, or still under the water, the head itself bursts into enough
     chunks for at least five) */
  for (let i = balls.length; i < BREAK_MIN; i++) {
    const b: Enemy = {
      ...head,
      idx: Math.min(g.n - 2, 3 + i),
      gone: undefined,
      sub: undefined,
      rank: undefined,
      z: head.z + i * 2,
      ox: head.ox + (Math.random() - 0.5) * 10,
      oy: head.oy + (Math.random() - 0.5) * 4,
      hit: 0,
      sx: null,
    };
    g.left++;
    balls.push(b);
    G.en.push(b);
  }
  const name = head.type === 'eel' ? 'Eel' : 'Dragon';
  balls.forEach((b, i) => {
    /* (each closes at its own pace, so they come bouncing in one after another over a few seconds) */
    b.drop = { vy: 4 + Math.random() * 6, cl: 12 + (i % 5) * 2.5 };
    b.hp = 2;
    b.ox = Math.max(-9, Math.min(9, b.ox + (Math.random() - 0.5) * 3));
  });
  popText(W / 2, H * 0.28, `${name} broken! Shoot the falling pieces`, ECOL[head.type], 1.8);
  announce(
    biomeAt(head.z) === 'lake'
      ? `The ${name.toLowerCase()} broke apart. ${balls.length} pieces are falling into the water, where they float: shoot them for points.`
      : `The ${name.toLowerCase()} broke apart. ${balls.length} pieces are bouncing toward you: shoot the ones in your path or dodge them.`,
  );
  crunch(0.5, 0.8, 900);
}

/** every segment of a worm, dragon or giant eel shot down: a big bonus and a power-up */
function wormDown(e: Enemy) {
  const g = e.grp!;
  --g.left;
  if (e.type === 'dragon' && g.left === 1) {
    popText(W / 2, H * 0.28, 'Only the head is left', ECOL.dragon, 1.6);
    announce("The dragon's body is down. Only its head is left.");
  }
  if (g.left > 0) return;
  const per = { dragon: 200, eel: 250 }[e.type as string] ?? 150,
    b = per * g.n,
    name = { dragon: 'Dragon', eel: 'Giant eel' }[e.type as string] ?? 'Worm';
  G.score += b;
  popText(W / 2, H * 0.28, `${name} destroyed +${b}`, ECOL[e.type], 1.8);
  announce(`${name} destroyed. ${b} bonus points.`);
  if (e.type === 'dragon' || e.type === 'worm') mark(e.type);
  if (e.type === 'dragon') T.dragon();
  else if (e.type === 'eel') T.eel();
  else T.worm();
  tone(330, 990, 0.35, 'square', 0.06);
  G.en.push(makePu(e.z, e.ox, e.oy, pickSpecial(Math.random(), G.sector)));
}

export function grant(o: Enemy) {
  const k = o.kind ?? 'shield',
    sp = isSpecial(k),
    col = sp ? GUN : ECOL.pu;
  if (sp) grantSpecial(k);
  else if (k === 'spread') G.pw.spread = Math.max(G.pw.spread, 12);
  else if (k === 'rapid') G.pw.rapid = Math.max(G.pw.rapid, 12);
  else if (k === 'inv') G.pw.inv = INV_T;
  else if (k === 'mag') G.pw.mag = MAG_T;
  else if (k === 'shield') G.shield = Math.min(maxShield(), G.shield + 1);
  else G.bombs = Math.max(G.bombs, Math.min(3, G.bombs + 1));
  /* (there are no crystals or crates out in a dogfight, so what fighters drop reloads your cannon too) */
  if (o.wp) {
    G.tier = Math.max(2, G.tier);
    G.ammo = Math.max(G.ammo, magazine(G.tier));
  }
  const x = o.sx ?? W / 2,
    y = o.sy ?? H / 2;
  G.fx.push(
    { k: 'ring', x, y, r: 10, gr: 220, col, t: 0, life: 0.4 },
    { k: 'flash', x, y, r: 50, col, t: 0, life: 0.18 },
  );
  popText(x, y - 24, sp ? `${PU[k]} ×${rackful(SPEC[k].per)}` : PU[k], col);
  tone(660, 1320, 0.18, 'triangle', 0.1);
  tone(990, 1980, 0.18, 'triangle', 0.08, 0.09);
  if (k === 'inv')
    announce(`Invincibility for ${INV_T} seconds: shots can't hurt you and you smash anything you fly into.`);
  else if (k === 'mag') announce(`Magnet for ${MAG_T} seconds: crystals and power-ups are pulled in to you.`);
  else if (!sp) announce(`${PU[k]} picked up.`);
  fuse(k);
  if (k === 'nova') {
    let had = G.bombs;
    hint('nova', 'Press B to set off a Nova bomb', 'Tap Nova to set off a Nova bomb', () => G.bombs < had || ((had = G.bombs), false));
  }
}

export function makePu(z: number, ox: number, oy: number, kind: PowerKind): Enemy {
  return { type: 'pu', kind, z, ox, oy, bx: ox, by: oy, hp: 1, t: 0, ph: 0, fire: 99, hold: 0, life: 0, hit: 0 };
}

/** a nova or nuke in a dogfight: every fighter within reach goes down, on screen or not, and the carrier's guns (or, once
    they're gone, its hull) lose a share of their full strength */
export function airBlast(gun: number, hull: number, reach: number) {
  const f = G.af;
  if (!f) return;
  for (const b of G.bul) b.gone = 1;
  for (const e of [...G.en]) {
    if (!e.ap || e.gone || Math.hypot(e.ap.x - f.p[0], e.ap.y - f.p[1], e.ap.z - f.p[2]) > reach) continue;
    blast(e.ap.x, e.ap.y, e.ap.z);
    /* (one you can't see goes up out of sight, off to the side) */
    if (e.sx == null) [e.sx, e.sy, e.sr] = [-300, H / 2, 20];
    kill(e);
  }
  /* (and any vehicles below) */
  for (const e of G.en) {
    if (e.gw == null || e.gone || Math.hypot(X(e.z) + e.ox - f.p[0], e.z - f.p[2]) > reach) continue;
    if (e.sx == null) [e.sx, e.sy, e.sr] = [-300, H / 2, 20];
    kill(e);
  }
  for (const g of carrierTargets()) {
    if (g.gone) continue;
    g.hp -= g.max * (g.kind === 'hull' ? hull : gun);
    g.hit = 0.25;
    blast(...cvWorld(G.cv!, g.l));
    if (g.hp <= 0.01) kill(g);
  }
}

/** a nova or nuke claims every power-up in sight for you, those the blast just shook loose included (in a dogfight, all
    of them, whichever way you're facing) */
export function claimAll() {
  for (const e of [...G.en])
    if (e.type === 'pu' && !e.gone && (e.wp || (e.z > G.z && e.z - G.z < FAR))) {
      /* (those not drawn yet, or out of view, are pulled in from the middle) */
      e.sx ??= W / 2;
      e.sy ??= H / 2;
      e.sr ??= 20;
      kill(e);
    }
}

/** wipes out every enemy and shot on screen, hits the boss's armour hard and collects every power-up in view */
export function nova() {
  if (mode !== 'play' || G.bombs < 1 || G.af?.ph === 'offer') return;
  G.bombs--;
  buzz('nova');
  T.nova();
  for (const o of [...G.en, ...G.bul]) if (live(o) && o.type !== 'pu') kill(o);
  if (G.boss && G.boss.phase !== 'die')
    for (const g of G.boss.segs)
      if (!g.gone && g.sx != null) {
        g.full ??= g.hp;
        g.hp -= Math.min(6, g.full * 0.2);
        g.hit = 0.2;
        if (g.hp <= 0) kill(g);
      }
  /* and its core, if that's open (shielded, the blast washes round it as shots do) */
  const core = G.boss?.phase === 'fight' && coreOpen() ? G.boss.core : null;
  if (core && !core.gone && core.sx != null) {
    core.hp -= 8;
    core.hit = 0.25;
    if (core.hp <= 0) kill(core);
  }
  /* any forcefield you can see, generators and all (from Chris) */
  for (const g of G.L.gates) if (live(g)) kill(g);
  /* street guns, traffic and everything on the roofs */
  for (const t of cityTargets()) if (t.kind !== 'span' || t.foe) kill(t);
  /* in a dogfight, everything round you, wherever you're looking */
  if (airOn()) airBlast(0.5, 0.3, 260);
  /* every gun on an armoured train or a carrier */
  else
    for (const p of [...trainTargets(), ...carrierTargets()]) {
      if (!live(p)) continue;
      p.hp -= 6;
      p.hit = 0.2;
      if (p.hp <= 0) kill(p);
    }
  claimAll();
  for (let i = 0; i < 3; i++)
    G.fx.push({
      k: 'ring',
      x: W / 2,
      y: H / 2,
      r: 20,
      gr: 900,
      col: i === 1 ? '#ffffff' : ECOL.pu,
      t: -i * 0.08,
      life: 0.6,
    });
  G.fx.push({ k: 'flash', x: W / 2, y: H / 2, r: 160, col: ECOL.pu, t: 0, life: 0.3 });
  G.shake = S.calm ? 0 : 0.3;
  crunch(0.4, 0.9, 700);
  tone(90, 30, 0.8, 'sine', 0.3);
  announce(`Nova. ${G.bombs} left.`);
}

/** how long a barrel roll takes, and how long before another */
export const ROLL_T = 0.65,
  ROLL_COOL = 1.4,
  /** how far out to the side the roll swoops */
  ROLL_OUT = 7;
/** a barrel roll: the mech corkscrews to one side (a dodge, that way) and, while it spins, a dragon's or giant
    eel's body slips harmlessly past (their heads and everything else still hit). dir as for dodge */
export function barrelRoll(dir = 0) {
  if (mode !== 'play' || G.brl || (G.brlCool ?? 0) > 0) return;
  dodge(dir);
  G.brl = { t: 0, dir: G.tdir };
  rollWarnOff();
  G.brlCool = ROLL_COOL;
  tone(300, 900, 0.3, 'sawtooth', 0.05);
  for (const g of G.mz)
    for (const m of g) G.fx.push({ k: 'ring', x: m[0], y: m[1], r: 8, gr: 120, col: GUN, t: 0, life: 0.35 });
}
/** while rolling: body segments can't hit you */
export const rolling = () => !!G.brl;

/** no cooldown: a tap pops you to a side briefly, a held Shift keeps you there (see input) */
export function dodge(dir = 0) {
  if (mode !== 'play') return;
  const k = inp.keys;
  G.dodge = 0.3;
  G.tdir = dir || (k.ArrowLeft || k.a ? -1 : k.ArrowRight || k.d ? 1 : inp.rx < W / 2 ? 1 : -1);
  tone(500, 160, 0.22, 'sawtooth', 0.05);
  crunch(0.06, 0.2, 3000);
}
