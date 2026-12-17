/* Shooting and being shot: targeting, cannon fire, damage, kills, power-ups, the nova bomb and dodging. */
import { AMMO, ECOL, GUN, H, INV_T, isSpecial, KINDS, MAG_T, need, pickSpecial, PU, SPEC, TIER, TYPES, W } from '../config';
import { announce } from '../dom';
import { crunch, tone } from '../audio/sfx';
import { X, Y } from '../level/track';
import { boom, popText } from '../render/fx';
import { P, S } from '../settings';
import { G, inp, mode } from '../state';
import type { Deco, Enemy, Gate, GatePylon, OnScreen, Pack, PowerKind, Target, Tower, V3 } from '../types';
import { over } from '../ui/menu';
import { bossHit, coreOpen, look } from './boss';
import { deflect, grantSpecial } from './special';
import { hint } from '../ui/hints';
import { radioOff } from '../ui/radio';
import { airKill } from './support';
import { T } from './trophies';
import { hitGate, pylonDown, shatter } from './gate';
import { hitTower, topple } from './tower';
import { openPack } from './drops';
import { fromScr } from '../render/camera';

/** seconds between shots for each enemy type, shorter each sector */
/** head hits for each long creature (body segments use TYPES): the head is the toughest part */
export const HEAD_HP: Record<string, number> = { worm: 3, dragon: 14, eel: 18 };

export const rate = (e: Enemy) =>
  ({ grub: 6, wisp: 2.8, imp: 99, orb: 3.3, worm: 2.6, dragon: 3.2, eel: 2.2, jelly: 4, manta: 99, raider: 2.4, pu: 99 })[e.type] *
  Math.max(0.45, 1 - G.sector * 0.08) *
  (0.7 + Math.random() * 0.6);

export function shoot(e: Enemy, spread: number) {
  shootAt([X(e.z) + e.ox, Y(e.z) + e.oy, e.z], spread);
}
/** fire enemy plasma from p at where the player will be in T seconds (aimed at their current side-step) */
export function shootAt(p: V3, spread: number, T = 1.9, jit = 1) {
  const zt = G.z + G.v * T,
    t: V3 = [
      X(zt) + (G.off || 0) + spread + (Math.random() - 0.5) * 3 * jit,
      Y(zt) + (G.lift || 0) + (Math.random() - 0.5) * 2 * jit,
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
  tone(300, 520, 0.12, 'triangle', 0.05);
}

export function hurt() {
  if (G.pw.inv > 0) return;
  if (G.df) return deflect();
  G.shield--;
  T.hit();
  G.inv = 1.3;
  G.hurt = 0.7;
  G.shake = S.calm ? 0 : 0.35;
  G.combo = 0;
  G.ct = 0;
  tone(180, 50, 0.4, 'sawtooth', 0.2);
  crunch(0.15, 0.25, 600);
  if (G.shield <= 0) return over();
  let lost = '';
  if (G.tier > 1) {
    G.tier--;
    G.chg = 0;
    G.ammo = AMMO[G.tier];
    lost = ` Cannons down to ${TIER[G.tier]!.name}.`;
  }
  announce(`Hit. Shield ${G.shield} of 5.${lost}`);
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
  ...G.L.towers.filter((t) => t.tall && t.sx != null && !t.gone),
  ...G.packs.filter((p) => p.sx != null && !p.gone),
  ...(G.boss && G.boss.phase === 'fight' ? [...G.boss.segs, G.boss.core] : []),
];
/** is an aim point on a target: within its radius, or for a big one (a tower) inside its outline */
function reach(o: OnScreen, ax: number, ay: number, pad: number) {
  if (!o.rc) return Math.hypot(o.sx - ax, o.sy - ay) < o.sr + pad;
  const [x, y] = fromScr(ax, ay),
    [x0, y0, x1, y1] = o.rc;
  return x > x0 - pad && x < x1 + pad && y > y0 - pad && y < y1 + pad;
}
/** the nearest target under the reticle, or under another aim point */
export function target(ax = inp.rx, ay = inp.ry): OnScreen | null {
  let t: OnScreen | null = null,
    bz = 1e9;
  const pad = S.assist ? 26 : 8;
  for (const o of allT()) {
    if (!live(o)) continue;
    if (reach(o, ax, ay, pad) && o.cz < bz) {
      bz = o.cz;
      t = o;
    }
  }
  return t;
}
/** what auto-fire shoots at under the reticle (or another aim point): enemies, and a tower blocking the track,
    with Auto-fire on; power-ups and care packages with Auto-fire at power-ups on. It never shoots crystals or scenery, which are
    yours to choose */
export function foeAt(ax = inp.rx, ay = inp.ry): OnScreen | null {
  if (!S.auto && !S.autoPu) return null;
  const pad = S.assist ? 26 : 8;
  return (
    allT().find(
      (o): o is OnScreen =>
        live(o) &&
        (o.type === 'pu' || o.pk ? S.autoPu : S.auto && (!!o.type || !!o.seg || !!o.core || !!o.tw)) &&
        reach(o, ax, ay, pad),
    ) ?? null
  );
}
/** with Spread, up to two more targets near the reticle */
function pickTargets(ax: number, ay: number): (OnScreen | null)[] {
  const first = target(ax, ay);
  if (!G.pw.spread) return [first];
  const rest = allT()
    .filter((o): o is OnScreen => live(o) && o !== first && o.type !== 'pu')
    .map((o) => [Math.hypot(o.sx - ax, o.sy - ay), o] as const)
    .filter((a) => a[0] < 170)
    .sort((a, b) => a[0] - b[0])
    .slice(0, first ? 2 : 3)
    .map((a) => a[1]);
  return [first, ...rest];
}

/** an upgraded gun's shot from one cannon on its own costs half a shot: this is the half already spent */
let half = false;
/** fire the cannons at the reticle; with only, fire that one cannon (0 left, 1 right) at its own aim point */
export function fire(only?: number) {
  const T = G.tier,
    sp = TIER[T]!,
    cd = sp.cd * (G.pw.rapid > 0 ? 0.5 : 1),
    one = only !== undefined;
  /* each cannon on its own fires at the rate it has when both fire together: half the gun's rate for the Mk I,
     whose cannons take turns, so two hands together match one trigger */
  if (one) inp.gCool[only] = T === 1 ? cd * 2 : cd;
  else inp.cool = cd;
  if (one) G.side = only;
  /* Mk I alternates cannons; upgraded guns fire both */
  const guns = one ? [only] : T === 1 ? [(G.side ^= 1)] : [0, 1],
    ax = one ? inp.ax[only] : inp.rx,
    ay = one ? inp.ay[only] : inp.ry,
    ts = pickTargets(ax, ay);
  let n = 0;
  for (const i of guns) {
    G.rec[i] = 1;
    for (const m of G.mz[i]) {
      G.fx.push({ k: 'star', x: m[0], y: m[1], r: 22 + T * 4, a: Math.random(), col: GUN, t: 0, life: 0.07 });
      for (const o of ts) {
        /* (a shot at a forcefield lands where you aim, cracking it there) */
        const x = o && !o.ff && !o.tw ? o.sx : ax,
          y = o && !o.ff && !o.tw ? o.sy : ay;
        G.bo.push({
          x0: m[0],
          y0: m[1],
          x1: x,
          y1: y,
          t: 0,
          dur: 0.09,
          o,
          dmg: sp.dmg,
          tier: T,
          arc: !!o && n++ < sp.arcs,
          g: one ? only : undefined,
        });
      }
      if (G.pw.spread && !ts[0])
        G.bo.push({
          x0: m[0],
          y0: m[1],
          x1: ax + (i ? 40 : -40),
          y1: ay - 20,
          t: 0,
          dur: 0.08,
          o: null,
          tier: T,
          g: one ? only : undefined,
        });
    }
  }
  tone(G.side ? 980 : 880, 200, 0.09, 'sawtooth', 0.03 + T * 0.006);
  if (T > 2) tone(1800, 600, 0.07, 'square', 0.015);
  if (T > 1 && !(one && (half = !half))) {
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
    G.ammo = Math.max(G.ammo, Math.min(AMMO[4], G.ammo + 2));
    return;
  }
  /* crystals also top up an upgraded cannon's shots while it charges toward the next Mark */
  if (G.tier > 1) G.ammo = Math.min(AMMO[G.tier], G.ammo + 1);
  if (++G.chg < need(G.tier)) return;
  G.tier++;
  T.tier(G.tier);
  G.chg = 0;
  G.ammo = AMMO[G.tier];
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
  if (o?.tw) return hitTower(o as Tower, b.x1, b.y1, b.dmg || 1);
  if (b.arc) {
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
  if (o && o.core && !o.gone && !coreOpen()) {
    /* the shielded core deflects shots */
    if (!(G.boss!.tip! > 0)) {
      G.boss!.tip = 1.4;
      popText(b.x1, b.y1 - 30, 'Shielded: hit the armour', look.col, 1.2);
    }
    G.fx.push({ k: 'star', x: b.x1, y: b.y1, r: 16, a: Math.random(), col: '#ffffff', t: 0, life: 0.07 });
    tone(2200, 1600, 0.05, 'square', 0.03);
    return;
  }
  if (o && !o.gone) {
    o.hp -= b.dmg || 1;
    o.hit = 0.12;
    /* boss parts flash at most about 3 times a second */
    if ((o.seg || o.core) && !((o.flc ?? 0) > 0)) {
      o.fl = 0.16;
      o.flc = 0.34;
    }
    if (o.hp <= 0) kill(o);
    else {
      boom(
        o.sx!,
        o.sy!,
        o.seg ? 18 : o.core ? 24 : o.sr! * 0.6,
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

export function kill(o: Target) {
  if (o.ff) return shatter(o as Gate, false);
  if (o.tw) return topple(o as Tower, false);
  if (o.pk) return openPack(o as Pack);
  o.gone = 1;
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
  if (o.gp) return pylonDown(o as GatePylon);
  if (o.type === 'pu') return grant(o as Enemy);
  const pts = o.cr ? 50 : o.type ? TYPES[o.type].pts : 25,
    col = o.cr ? P()[0] : o.type ? ECOL[o.type] : ECOL.bul;
  G.combo = G.ct > 0 ? Math.min(4, G.combo + 1) : 1;
  G.ct = 1.4;
  const got = pts * G.combo;
  G.score += got;
  T.combo(G.combo);
  T.score();
  if (o.type) {
    T.kill(o as Enemy);
    airKill();
  }
  else if (o.cr) T.crystal();
  boom(o.sx!, o.sy!, Math.max(10, o.sr!), col, !!o.type);
  popText(o.sx!, o.sy! - o.sr! - 8, '+' + got, '#fff3e6');
  if (o.type) {
    crunch(0.28, o.type === 'orb' ? 0.6 : 0.4, o.type === 'orb' ? 900 : 1600);
    tone(140, 40, 0.3, 'sine', 0.18);
  } else crunch(0.08, 0.15, 2400);
  if ((o as Enemy).big) {
    /* the Warden falls: a big bonus and the way is clear */
    const bonus = 2500;
    G.score += bonus;
    popText(W / 2, H * 0.26, `Warden down +${bonus}`, ECOL.orb, 2.2);
    announce(`Warden down. ${bonus} bonus points.`);
    radioOff();
    G.fx.push({ k: 'flash', x: W / 2, y: H / 2, r: 500, col: ECOL.orb, t: 0, life: 0.5 });
    crunch(0.8, 1.2, 600);
  }
  if ((o as Enemy).grp) {
    wormDown(o as Enemy);
    if (o.type === 'worm') breakWorm(o as Enemy);
    if ((o.type === 'dragon' || o.type === 'eel') && (o as Enemy).idx === 0) breakApart(o as Enemy);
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
  /* violet hulks always drop a power-up; any other enemy sometimes does, more often in later sectors
     (about 5% in sector 1, 15% by sector 8), and sometimes it's special ammunition */
  if (o.type) {
    const e = o as Enemy;
    if (o.type === 'orb' || Math.random() < Math.min(0.16, 0.035 + G.sector * 0.015))
      G.en.push(
        makePu(
          e.z,
          e.ox,
          e.oy,
          Math.random() < 0.3 ? pickSpecial(Math.random()) : KINDS[Math.floor(Math.random() * 4)],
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

/** a dragon's or giant eel's head shot off while its body is left: it breaks apart, and every segment out of
    the water drops to the ground and bounces down the track at you, keeping its place across it (an eel's
    segments still under the water sink away). Each takes one hit; the ones in your path must be shot or
    dodged, and the rest roll harmlessly past */
function breakApart(head: Enemy) {
  const body = G.en.filter((o) => o.grp === head.grp && !o.gone && o !== head);
  for (const b of body) if (b.sub) b.gone = 1;
  const balls = body.filter((b) => !b.sub);
  if (!balls.length) return;
  const name = head.type === 'eel' ? 'Eel' : 'Dragon';
  for (const b of balls) {
    b.drop = { vy: 2 + Math.random() * 4 };
    b.hp = 1;
    b.ox = Math.max(-12, Math.min(12, b.ox + (Math.random() - 0.5) * 3));
  }
  popText(W / 2, H * 0.28, `${name} broken! Shoot the falling pieces`, ECOL[head.type], 1.8);
  announce(`The ${name.toLowerCase()} broke apart. ${balls.length} pieces are bouncing toward you: shoot the ones in your path or dodge them.`);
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
  if (e.type === 'dragon') T.dragon();
  else if (e.type === 'eel') T.eel();
  else T.worm();
  tone(330, 990, 0.35, 'square', 0.06);
  G.en.push(makePu(e.z, e.ox, e.oy, pickSpecial(Math.random())));
}

function grant(o: Enemy) {
  const k = o.kind ?? 'shield',
    sp = isSpecial(k),
    col = sp ? GUN : ECOL.pu;
  if (sp) grantSpecial(k);
  else if (k === 'spread') G.pw.spread = 12;
  else if (k === 'rapid') G.pw.rapid = 12;
  else if (k === 'inv') G.pw.inv = INV_T;
  else if (k === 'mag') G.pw.mag = MAG_T;
  else if (k === 'shield') G.shield = Math.min(5, G.shield + 1);
  else G.bombs = Math.min(3, G.bombs + 1);
  const x = o.sx ?? W / 2,
    y = o.sy ?? H / 2;
  G.fx.push(
    { k: 'ring', x, y, r: 10, gr: 220, col, t: 0, life: 0.4 },
    { k: 'flash', x, y, r: 50, col, t: 0, life: 0.18 },
  );
  popText(x, y - 24, sp ? `${PU[k]} ×${SPEC[k].per}` : PU[k], col);
  tone(660, 1320, 0.18, 'triangle', 0.1);
  tone(990, 1980, 0.18, 'triangle', 0.08, 0.09);
  if (k === 'inv') announce(`Invincibility for ${INV_T} seconds: shots can't hurt you and you smash anything you fly into.`);
  else if (k === 'mag') announce(`Magnet for ${MAG_T} seconds: crystals and power-ups are pulled in to you.`);
  else if (!sp) announce(`${PU[k]} picked up.`);
  if (k === 'nova') hint('nova', 'Press B to set off a Nova bomb', 'Tap Nova to set off a Nova bomb');
}

export function makePu(z: number, ox: number, oy: number, kind: PowerKind): Enemy {
  return { type: 'pu', kind, z, ox, oy, bx: ox, by: oy, hp: 1, t: 0, ph: 0, fire: 99, hold: 0, life: 0, hit: 0 };
}

/** wipes out every enemy and shot on screen and hits the boss's armour hard */
export function nova() {
  if (mode !== 'play' || G.bombs < 1) return;
  G.bombs--;
  T.nova();
  for (const o of [...G.en, ...G.bul]) if (live(o) && o.type !== 'pu') kill(o);
  if (G.boss && G.boss.phase !== 'die')
    for (const g of G.boss.segs)
      if (!g.gone && g.sx != null) {
        g.hp -= 6;
        g.hit = 0.2;
        if (g.hp <= 0) kill(g);
      }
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

/** no cooldown: a tap pops you to a side briefly, a held Shift keeps you there (see input) */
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
  G.brlCool = ROLL_COOL;
  tone(300, 900, 0.3, 'sawtooth', 0.05);
  for (const g of G.mz) for (const m of g) G.fx.push({ k: 'ring', x: m[0], y: m[1], r: 8, gr: 120, col: GUN, t: 0, life: 0.35 });
}
/** while rolling: body segments can't hit you */
export const rolling = () => !!G.brl;

export function dodge(dir = 0) {
  if (mode !== 'play') return;
  const k = inp.keys;
  G.dodge = 0.3;
  G.tdir = dir || (k.ArrowLeft || k.a ? -1 : k.ArrowRight || k.d ? 1 : inp.rx < W / 2 ? 1 : -1);
  tone(500, 160, 0.22, 'sawtooth', 0.05);
  crunch(0.06, 0.2, 3000);
}
