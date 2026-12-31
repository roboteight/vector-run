/* Special weapons picked up along the track (seeker missiles, swarm missiles, laser cannon, nuke, and the Furnace and
   Cryo lance taken from bosses: game/jets.ts) and the
   deflector shield the player toggles on to ride out a storm of fire. */
import { dropChest, openPack } from './drops';
import { AIR_MAX } from './support';
import { floorAt, openSky } from '../level/track';
import { CHEST_FALL, GUN, H, PU, SPEC, SPECIALS, TIER, TYPES, W } from '../config';
import { announce } from '../dom';
import { crunch, tone } from '../audio/sfx';
import { boom, popText } from '../render/fx';
import { S } from '../settings';
import { G, inp, mode } from '../state';
import type { BossSeg, Bullet, CarrierGun, Enemy, Gate, Missile, OnScreen, SpecialKind, Target, Tower, V3 } from '../types';
import { cs, pj, toScr, wsOf } from '../render/camera';
import { vr } from '../vr/flag';
import { cvWorld } from './carrierShape';
import { bWorld } from './bossShape';
import { coreOpen } from './boss';
import { warded } from './bossShape';
import { hitGate } from './gate';
import { hitTower } from './tower';
import { airOn } from './airfight';
import { airBlast, allT, claimAll, kill, live, target } from './combat';
import { hint, hinted } from '../ui/hints';
import { T } from './trophies';
import { showRevolver } from '../ui/revolver';
import { radio } from '../ui/radio';
import { carrierTargets } from './carrier';
import { cityTargets } from './city';
import { trainTargets } from './train';
import { chill, ignite, JET, sear, stepJet, under } from './jets';
import { fused } from './fusion';
import { magazine, rackful, recharge } from './upgrades';

export const noSpecials = (): Record<SpecialKind, number> => ({
  seek: 0,
  swarm: 0,
  laser: 0,
  flame: 0,
  cryo: 0,
  nuke: 0,
});

/** what missiles and the laser go after: enemies, boss armour and an exposed core */
function foes(): OnScreen[] {
  return allT().filter(
    (t): t is OnScreen =>
      live(t) && ((!!t.type && t.type !== 'pu') || !!t.seg || !!t.cg || !!t.tp || !!t.wm || !!t.foe || (!!t.core && coreOpen())),
  );
}

/** what missiles go after once no enemies are left: what's in your way, a tall tower blocking the track, or a forcefield and its
    pylons */
function obstacles(): OnScreen[] {
  return allT().filter((t): t is OnScreen => live(t) && t.sx != null && (!!t.tw || !!t.gp || !!t.ff));
}
/** enemy fire coming at you that a missile can catch: shots and rockets in view (not ones a flare has lured off) */
function incoming(): OnScreen[] {
  return G.bul.filter((b): b is Bullet & OnScreen => live(b) && b.sx != null && !b.dec);
}
/** missiles' targets: enemies first; then whatever blocks the track (a tower, a forcefield and its pylons); and with
    neither, the enemy fire coming at you (shot down in the air) */
function missileTargets(): OnScreen[] {
  for (const list of [foes, obstacles]) {
    const F = list();
    if (F.length) return F;
  }
  return incoming();
}

/** deal damage to a target, respecting the boss's shielded core and its flash limit (towers and forcefields take
    it as a cannon shot does, cracking and coming down) */
function damage(o: OnScreen, dmg: number, x = o.sx, y = o.sy) {
  if (o.ff) return hitGate(o as Gate, x, y, dmg);
  if (o.tw) return hitTower(o as Tower, x, y, dmg);
  if (o.gone || (o.core && !coreOpen())) return;
  /* (a shot or rocket in the air just bursts) */
  if (G.bul.includes(o as Bullet)) return kill(o);
  o.hp -= dmg;
  o.hit = 0.12;
  if ((o.seg || o.core) && !((o.flc ?? 0) > 0)) {
    o.fl = 0.16;
    o.flc = 0.34;
  }
  if (o.hp <= 0) kill(o);
}

function launch(i: number, o: OnScreen | null, kind: Missile['kind']) {
  const m = G.mz[i]?.[0] ?? [W / 2 + (i ? 110 : -110), H - 70],
    small = kind === 'swarm',
    a = -Math.PI / 2 + (Math.random() - 0.5) * (small ? 2.4 : 0.6) + (kind === 'nuke' ? 0 : i ? 0.35 : -0.35),
    sp = small ? 360 : kind === 'nuke' ? 200 : 300;
  G.ms.push({
    kind,
    x: kind === 'nuke' ? W / 2 : m[0],
    y: kind === 'nuke' ? H - 40 : m[1],
    vx: Math.cos(a) * sp,
    vy: Math.sin(a) * sp,
    t: 0,
    life: kind === 'nuke' ? 0.8 : small ? 2.2 : 3,
    o,
    trail: [],
  });
}

/* ---------- missiles in a dogfight ---------- */
/** they fly through the arena itself there: you and what you're after both turn, so steering them across the screen loses
    them (circling the War Machine you face it all the time, and the screen will do) */
const inAir = () => airOn() && G.af!.ph === 'fight';
const airSpot = (o: Target): V3 | null => {
  const p = (o as Enemy).ap,
    b = G.boss;
  if (b && G.af?.bs && (o.seg || o.core)) {
    /* (a boss fought in the open: its weapons, and its core once that's open, but nothing under water) */
    if (b.phase !== 'fight' || b.dv === 'under' || (o.core ? !coreOpen() : (o as BossSeg).hide)) return null;
    const q = o.core ? b.def.coreAt!(b) : b.def.pos!((o as BossSeg).i, b);
    return bWorld(q[0], q[1], q[2], 0);
  }
  return p ? [p.x, p.y, p.z] : o.cg && G.cv ? cvWorld(G.cv, (o as CarrierGun).l) : null;
};
/** every bandit and carrier gun, in view or not */
const airFoes = (): Target[] => [...G.en.filter((e) => e.ap && !e.gone && e.type !== 'pu'), ...carrierTargets().filter((g) => !g.gone), ...(G.boss && G.af?.bs ? [...G.boss.segs.filter((g) => !warded(g)), G.boss.core].filter((g) => !g.gone && airSpot(g)) : [])];
const apart = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** what they go for, best first: whatever's nearest the reticle, then the nearest out of view */
function airPicks(): Target[] {
  const t = target(),
    me = G.af!.p,
    all = airFoes(),
    seen = all.filter(live).sort((u, v) => Math.hypot(u.sx - inp.rx, u.sy - inp.ry) - Math.hypot(v.sx - inp.rx, v.sy - inp.ry)),
    rest = all.filter((o) => !live(o)).sort((u, v) => apart(airSpot(u)!, me) - apart(airSpot(v)!, me));
  return [...(t && all.includes(t) ? [t] : []), ...seen.filter((o) => o !== t), ...rest];
}
function launchAir(i: number, o: Target | null, kind: Missile['kind']) {
  const small = kind === 'swarm',
    s = i ? 1 : -1,
    /* (from the hand that fired it in VR, or from your cannons) */
    from = vr.muzzle ?? ([s * 2.4, -1.5, 5] as V3),
    a = wsOf(from),
    spread = small ? 0.9 : 0.35,
    b = wsOf([from[0] + s * spread * (small ? Math.random() : 1), from[1] + (Math.random() - (small ? 0.3 : 0)) * spread, from[2] + 1]),
    sp = 90 + (G.af!.boost ? 60 : 0);
  G.ms.push({
    kind, x: W / 2, y: H / 2, vx: 0, vy: 0, t: 0, life: small ? 4.5 : 5.5, o: null, trail: [],
    air: { p: a, v: [(b[0] - a[0]) * sp, (b[1] - a[1]) * sp, (b[2] - a[2]) * sp], tr: [], o },
  });
}
function stepAirMissile(m: Missile, dt: number, on: boolean) {
  const a = m.air!,
    small = m.kind === 'swarm';
  a.tr.push([...a.p]);
  if (a.tr.length > (small ? 10 : 16)) a.tr.shift();
  if (!inAir() || m.t > m.life) {
    m.gone = 1;
    return;
  }
  if (a.o && (a.o.gone || !airSpot(a.o))) a.o = null;
  a.o ??= airFoes().sort((u, v) => apart(airSpot(u)!, a.p) - apart(airSpot(v)!, a.p))[0] ?? null;
  /* (drawn off by a flare: it goes for that, and is spent on it) */
  if (a.fl && (a.fl.hit || a.fl.t > 2.1)) a.fl = undefined;
  const to = a.fl ? a.fl.p : a.o && airSpot(a.o),
    /* (it picks up speed as it goes, and turns harder the longer it's out) */
    sp = Math.min(260, 100 + m.t * 220);
  if (to) {
    const d = apart(to, a.p) || 1,
      k = Math.min(1, dt * (3 + m.t * 6));
    for (let i = 0; i < 3; i++) a.v[i] += (((to[i] - a.p[i]) / d) * sp - a.v[i]) * k;
    if (a.fl) {
      if (d < 4 + sp * dt) {
        m.gone = 1;
        a.fl.hit = 1;
        const c = cs(...to);
        if (c[2] > 1) boom(...toScr(...pj(c)), 12, '#ffd27a', false);
        return;
      }
    } else if (d < (a.o!.cg || a.o!.seg || a.o!.core ? 6 : TYPES[(a.o as Enemy).type].r) + 2 + sp * dt) {
      m.gone = 1;
      if (!on) return;
      /* (one out of view goes up off the side of the screen) */
      const c = cs(...to),
        [x, y] = c[2] > 1 ? toScr(...pj(c)) : [-400, H / 2],
        o = a.o as OnScreen,
        lost = o.sx == null;
      if (lost) Object.assign(o, { sx: x, sy: y, sr: 10, cz: Math.max(1, c[2]) });
      damage(o, small ? 1 : 4, x, y);
      if (lost && !o.gone) (o as Target).sx = null;
      boom(x, y, small ? 8 : 16, GUN, false);
      return;
    }
  }
  for (let i = 0; i < 3; i++) a.p[i] += a.v[i] * dt;
}

/** fire the selected special weapon */
export function fireSpecial() {
  if (mode !== 'play') return;
  const k = G.ssel;
  if (!k || G.sp[k] < 1) {
    if (!cycleSpecial(true)) {
      announce('No special ammunition. Pick up the cyan diamonds.');
      tone(200, 150, 0.12, 'square', 0.05);
    }
    return;
  }
  if (
    ((k === 'laser' || k === 'flame' || k === 'cryo') && (G.lz > 0 || G.jet)) ||
    (k === 'nuke' && G.ms.some((m) => m.kind === 'nuke'))
  )
    return;
  G.sp[k]--;
  T.special(k);
  const F = missileTargets(),
    t = target();
  if (inAir() && (k === 'seek' || k === 'swarm')) {
    const P = airPicks(),
      n = k === 'seek' ? 2 : 16;
    /* (a pair of seekers for the first two; the swarm is shared among the first five) */
    for (let j = 0; j < n; j++) launchAir(j % 2, P.length ? P[j % Math.min(P.length, k === 'seek' ? 2 : 5)] : null, k);
    tone(k === 'seek' ? 300 : 700, k === 'seek' ? 900 : 1500, 0.28, k === 'seek' ? 'sawtooth' : 'square', 0.05);
    crunch(0.25, 0.25, 2500);
  } else if (k === 'seek') {
    /* a pair of seekers: the locked target first, then whatever is nearest the reticle */
    const near = [...F].sort((u, v) => Math.hypot(u.sx - W / 2, u.sy - H / 2) - Math.hypot(v.sx - W / 2, v.sy - H / 2));
    const first = t && F.includes(t) ? t : near[0] || null;
    launch(0, first, 'seek');
    launch(1, near.find((o) => o !== first) || first, 'seek');
    tone(300, 900, 0.25, 'sawtooth', 0.06);
    crunch(0.2, 0.25, 2200);
  } else if (k === 'swarm') {
    for (let j = 0; j < 16; j++) launch(j % 2, F.length ? F[j % F.length] : null, 'swarm');
    tone(700, 1500, 0.3, 'square', 0.04);
    crunch(0.3, 0.2, 3000);
  } else if (k === 'laser') {
    G.lz = 2.5;
    tone(140, 420, 0.4, 'sawtooth', 0.08);
  } else if (k === 'flame' || k === 'cryo') {
    G.jet = { k, t: JET[k].t };
    if (k === 'flame') crunch(0.4, 0.7, 900);
    else tone(2200, 900, 0.5, 'sine', 0.07);
  } else {
    launch(0, null, 'nuke');
    tone(500, 80, 0.8, 'sawtooth', 0.07);
    announce('Nuke away.');
  }
  if (!G.sp[k]) {
    announce(`${SPEC[k].name} empty.`);
    cycleSpecial(true);
  }
}

/** select this special weapon, from the wheel */
export function pickSpecial(k: SpecialKind): boolean {
  if (mode !== 'play' || !G.sp[k]) return false;
  G.ssel = k;
  /* a hand swap spins the revolver and clicks a chamber into place */
  showRevolver();
  tone(1800, 1200, 0.04, 'square', 0.05);
  tone(900, 700, 0.05, 'square', 0.04, 0.05);
  announce(`${SPEC[k].name} selected, ${G.sp[k]} left.`);
  return true;
}
/** select the next special weapon that has ammunition; quiet skips the announcement */
export function cycleSpecial(quiet = false): boolean {
  if (mode !== 'play') return false;
  const start = G.ssel ? SPECIALS.indexOf(G.ssel) : -1;
  for (let i = 1; i <= SPECIALS.length; i++) {
    const k = SPECIALS[(start + i) % SPECIALS.length];
    if (G.sp[k] > 0) {
      if (k !== G.ssel || !quiet) {
        if (quiet) {
          G.ssel = k;
          popText(W / 2, H - 120, `${SPEC[k].name} ×${G.sp[k]}`, GUN, 1);
        } else pickSpecial(k);
      }
      return true;
    }
  }
  if (!quiet) announce('No special ammunition.');
  return false;
}

/** has this gone down, or changed, since now? (for a tip to know you've done it) */
const less = (now: () => number) => {
    let was = now();
    return () => now() < was || ((was = now()), false);
  },
  changed = (now: () => unknown) => {
    const was = now();
    return () => now() !== was;
  };
/** pick up a special weapon pickup */
export function grantSpecial(k: SpecialKind) {
  G.sp[k] += rackful(SPEC[k].per);
  if (!G.ssel || !G.sp[G.ssel]) G.ssel = k;
  announce(`${PU[k]} picked up: ${G.sp[k]} ${SPEC[k].unit}. ${S.letters ? 'Press F to fire, Q to switch.' : 'Use the Special button to fire, Swap to switch.'}`);
  const held = SPECIALS.filter((s) => G.sp[s] > 0).length;
  /* first time with this weapon: how to fire it; once you hold two kinds: how to switch */
  if (!hinted('sp-' + k)) hint('sp-' + k, `Press F to fire ${SPEC[k].name}`, `Tap Special to fire ${SPEC[k].name}`, less(() => G.sp[k]));
  else if (held > 1) hint('swap', 'Press Q to switch special weapons', 'Tap Swap to switch special weapons', changed(() => G.ssel));
}

/** the deflector shield: toggled on and off; drains while on and recharges while off */
export function toggleDeflector() {
  if (mode !== 'play') return;
  if (G.df) {
    G.df = 0;
    announce('Deflector off.');
    tone(700, 300, 0.15, 'sine', 0.06);
  } else if (G.de < 0.2) {
    announce('Deflector still recharging.');
    tone(200, 150, 0.12, 'square', 0.05);
  } else {
    G.df = 1;
    announce('Deflector on.');
    tone(300, 900, 0.2, 'sine', 0.08);
  }
}

/** a hit soaked up by the deflector */
export function deflect() {
  T.soak();
  G.dhit = 0.3;
  G.de = Math.max(0, G.de - 0.06);
  tone(1400, 700, 0.1, 'triangle', 0.06);
}

/** how much of a forcefield's strength a nuke takes: all of it through sector 5, then 8% less a sector, down to 60% */
const NUKE_GATE = () => (G.sector <= 5 ? 1 : Math.max(0.6, 1 - (G.sector - 5) * 0.08));

export function detonate() {
  for (const o of [...G.en, ...G.bul]) if (live(o) && o.type !== 'pu') kill(o);
  for (const b of G.bul) b.gone = 1;
  /* the blast clears the whole field: rocks break open (dropping anything hidden in them), and any forcefield in
     sight takes NUKE_GATE() of its strength, glass and pylons alike, so early on it comes straight down and later
     ones are left cracked, a few shots from breaking */
  for (const d of G.L.deco) if (d.rk && live(d)) kill(d);
  /* and bursts open any supply crate in view */
  for (const p of G.packs) if (live(p) && p.open == null) openPack(p);
  const pow = NUKE_GATE();
  for (const g of G.L.gates)
    if (live(g)) {
      for (const y of g.pyl)
        if (live(y)) {
          y.hp -= pow * (8 + G.sector * 2);
          y.hit = 0.25;
          if (y.hp <= 0.01) kill(y);
        }
      if (g.gone) continue;
      if (pow >= 1) kill(g);
      else if (g.hp > g.max * (1 - pow)) hitGate(g, g.sx!, g.sy!, g.hp - g.max * (1 - pow));
    }
  /* towers in sight take the same share of their strength as a forcefield */
  for (const t of G.L.towers)
    if (live(t)) {
      t.hp -= t.max * pow;
      t.hit = 0.25;
      if (t.hp <= 0.01) kill(t);
    }
  /* and everything in the streets and on the roofs (the bridges too) */
  for (const t of cityTargets()) if (live(t)) kill(t);
  /* and it hits every carrier gun in view hard */
  if (airOn()) airBlast(0.8, 0.5, 420);
  else for (const g of [...carrierTargets(), ...trainTargets()]) if (live(g)) damage(g, 14);
  if (G.boss && G.boss.phase === 'fight') {
    /* the blast staggers the boss, so the cleared sky stays clear for a moment */
    G.boss.fireT = Math.max(G.boss.fireT, 2);
    for (const g of G.boss.segs)
      if (!g.gone) {
        /* (never more than two fifths of what any part of it started with: a nuke weakens a boss, it doesn't take it apart) */
        g.full ??= g.hp;
        g.hp -= Math.min(14, g.full * 0.4);
        g.hit = 0.25;
        if (g.hp <= 0 && g.sx != null) kill(g);
      }
    const c = G.boss.core;
    if (coreOpen() && !c.gone && c.sx != null) {
      c.hp -= 12;
      c.hit = 0.25;
      if (c.hp <= 0) kill(c);
    }
  }
  claimAll();
  /* one big flash, then expanding rings */
  G.fx.push({ k: 'flash', x: W / 2, y: H / 2, r: 420, col: '#ffffff', t: 0, life: 0.55 });
  for (let i = 0; i < 4; i++)
    G.fx.push({
      k: 'ring',
      x: W / 2,
      y: H / 2,
      r: 30,
      gr: 1100,
      col: i % 2 ? '#ffffff' : '#ffd23d',
      t: -i * 0.1,
      life: 0.8,
    });
  G.shake = S.calm ? 0 : 0.6;
  crunch(0.9, 1.4, 400);
  tone(70, 20, 1.4, 'sine', 0.35);
  announce('Nuke detonated.');
}

export function stepSpecial(dt: number, on: boolean) {
  /* missiles steer toward their target and pick a new one if it is destroyed */
  for (const m of G.ms) {
    m.t += dt;
    if (m.air) {
      stepAirMissile(m, dt, on);
      continue;
    }
    m.trail.push([m.x, m.y]);
    if (m.trail.length > (m.kind === 'swarm' ? 8 : 14)) m.trail.shift();
    if (m.kind === 'nuke') {
      /* the warhead arcs toward the vanishing point and detonates */
      const k = Math.min(1, dt * 3);
      m.vx += (0 - m.vx) * k;
      m.vy += (-260 - m.vy) * k;
    } else {
      if (m.o && !live(m.o)) m.o = null;
      if (!m.o && m.t > 0.15) {
        const F = missileTargets();
        m.o =
          m.kind === 'swarm'
            ? F[Math.floor(Math.random() * F.length)] || null
            : F.sort((u, v) => Math.hypot(u.sx - m.x, u.sy - m.y) - Math.hypot(v.sx - m.x, v.sy - m.y))[0] || null;
      }
      if (m.o && m.t > 0.12) {
        const dx = m.o.sx - m.x,
          dy = m.o.sy - m.y,
          d = Math.hypot(dx, dy) || 1,
          sp = m.kind === 'swarm' ? 620 : 540,
          k = Math.min(1, dt * (m.kind === 'swarm' ? 9 : 6));
        m.vx += ((dx / d) * sp - m.vx) * k;
        m.vy += ((dy / d) * sp - m.vy) * k;
        if (d < Math.max(10, m.o.sr * 0.8)) {
          if (on) {
            damage(m.o, m.kind === 'swarm' ? 1 : 4, m.x, m.y);
            /* (a Firestorm: it bursts into flame, over anything close by too) */
            if (fused('fire'))
              for (const o of foes())
                if (Math.hypot(o.sx - m.x, o.sy - m.y) < 70 + o.sr * 0.5) {
                  ignite(o);
                  damage(o, m.kind === 'swarm' ? 0.5 : 2);
                }
          }
          boom(m.x, m.y, m.kind === 'swarm' ? 8 : 16, GUN, false);
          m.gone = 1;
        }
      }
    }
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    if (m.t > m.life || m.x < -60 || m.x > W + 60 || m.y < -60 || m.y > H + 60) {
      m.gone = 1;
      if (m.kind === 'nuke' && on) detonate();
    }
  }
  G.ms = G.ms.filter((m) => !m.gone);

  /* the laser burns whatever is under the reticle */
  if (G.lz > 0) {
    G.lz = Math.max(0, G.lz - dt);
    const t = target();
    if (on && fused('spear'))
      for (const o of under(64)) {
        sear(o, 9 * dt);
        chill(o, dt * 4);
      }
    else if (on && t) sear(t, 9 * dt);
  }
  stepJet(dt, on);

  /* the deflector drains in 4.5 seconds and recharges in 14 */
  if (G.df) {
    G.de -= dt / 4.5;
    if (G.de <= 0) {
      G.de = 0;
      G.df = 0;
      popText(W / 2, H - 120, 'Deflector drained', GUN, 1.2);
      announce('Deflector drained.');
      tone(400, 120, 0.3, 'square', 0.05);
    }
  } else G.de = Math.min(1, G.de + (dt * recharge()) / 14);
  G.dhit = Math.max(0, G.dhit - dt);
}

/* ---------- the "armed" cheat: a supply drop ----------
   Base drops an ammo chest by parachute onto the rail ahead. It lands, comes straight down the middle of the
   track at you and opens as you fly through it, whatever you're aiming at: 1 nuke, 5 lasers, 5 Furnace and 5 Cryo lance
   bursts, 50 seekers, 50 swarm missiles, and Mk IV cannons with plenty of shots. Marks the run as cheated, like "imboring". */
export const CHEST_SHOTS = 999;
/** seconds of falling, then how fast it closes on you, and how far ahead it lands */
const CHEST_CLOSE = 30,
  CHEST_AHEAD = 62;
/** how far ahead the chest is, and how high above the rail, at time t */
export function chestAt(t: number): [number, number] {
  const d = CHEST_AHEAD - CHEST_CLOSE * Math.max(0, t - CHEST_FALL),
    f = Math.min(1, t / CHEST_FALL),
    /* it drops fast, then the chute slows it for a soft landing with a little bounce */
    h =
      t < CHEST_FALL
        ? -2 + 26 * (1 - f) * (1 - f)
        : -2 + Math.abs(Math.sin((t - CHEST_FALL) * 7)) * 0.6 * Math.exp(-(t - CHEST_FALL) * 3);
  return [d, h];
}

/** seconds a crate takes to rise out of a floor hatch */
export const RISE_T = 1.5;
/** under a roof anywhere between here and where a parachuted crate would land, a crate can't come by parachute:
    where along the track it rises out of a floor hatch instead (far enough ahead to be fully up by the time it's
    as close as a parachuted one lands); under open sky, undefined */
export function riseAt(): number | undefined {
  for (let d = 0; d <= CHEST_AHEAD + 40; d += 10) if (!openSky(G.z + d)) return G.z + CHEST_AHEAD + G.v * RISE_T;
  return undefined;
}
/** where a supply crate is, as [how far ahead of you, height from the rail]: by parachute, or (zw given) rising
    out of a floor hatch there, from fully below the floor, easing to a stop with a little settle on its lift */
export function crateAt(t: number, zw?: number): [number, number] {
  if (zw == null) return chestAt(t);
  const f = Math.min(1, t / RISE_T),
    lo = floorAt(zw) - 1.4,
    k = 1 - Math.pow(1 - f, 3),
    s = t - RISE_T,
    settle = s > 0 ? Math.sin(s * 9) * 0.25 * Math.exp(-s * 4) : 0;
  return [zw - G.z, lo + (-2 - lo) * k + settle];
}

export function ammoChest() {
  if (mode !== 'play' || G.packs.some((p) => p.kind === 'chest' && !p.gone)) return;
  const zw = dropChest();
  if (G.tr) G.tr.cheat = true;
  radio(
    'base',
    zw == null ? 'Base to Guard Vector One, supply drop inbound.' : 'Base to Guard Vector One, supply chest coming up through the floor.',
    'An ammo chest, dead ahead. Shoot it open, or fly through it.',
  );
  tone(520, 780, 0.25, 'triangle', 0.05);
}

/** what's in the ammo chest, once it's shot open or flown through */
export function openChest() {
  G.sp.nuke += 1;
  G.sp.laser += 5;
  G.sp.flame += 5;
  G.sp.cryo += 5;
  G.sp.seek += 50;
  G.sp.swarm += 50;
  if (!G.ssel || !G.sp[G.ssel]) G.ssel = 'seek';
  G.tier = 4;
  G.chg = 0;
  G.ammo = Math.max(G.ammo, CHEST_SHOTS);
  popText(W / 2, H * 0.3, `Armed: ${TIER[4]!.name}, ammo chest`, GUN, 1.8);
  announce(
    `Ammo chest picked up. ${TIER[4]!.name} with ${G.ammo} shots, 1 nuke, 5 lasers, 5 Furnace and 5 Cryo lance bursts, 50 seekers and 50 swarm missiles.`,
  );
  tone(220, 880, 0.35, 'square', 0.06);
  crunch(0.2, 0.3, 1400);
  G.fx.push({ k: 'ring', x: W / 2, y: H / 2, r: 20, gr: 520, col: '#ffd23d', t: 0, life: 0.5 });
  for (const g of G.mz)
    for (const m of g) G.fx.push({ k: 'ring', x: m[0], y: m[1], r: 10, gr: 300, col: GUN, t: 0, life: 0.45 });
}

/* ---------- the "armedtothecore" cheat: unlimited ammo of every kind ----------
   While it's on, every frame tops up the upgraded cannon's shots, every special weapon (seekers, swarm, laser,
   Furnace, Cryo lance, nuke), novas, satellite strikes and boss airstrikes, and keeps the deflector charged. Typing it again turns it
   off. Marks the run as cheated, like the others. */
export function armedToTheCore() {
  if (mode !== 'play') return;
  G.loaded = !G.loaded;
  if (G.tr) G.tr.cheat = true;
  stepLoaded();
  popText(W / 2, H * 0.3, G.loaded ? 'Armed to the core!' : 'Armed to the core: off', '#ffd23d', 2.2);
  announce(
    G.loaded ? 'Armed to the core: unlimited ammo for every weapon.' : 'Armed to the core off: ammo runs out again.',
  );
  tone(G.loaded ? 300 : 900, G.loaded ? 1400 : 300, 0.5, 'square', 0.06);
}
/** every frame while the cheat is on */
export function stepLoaded() {
  if (!G.loaded) return;
  /* (and the best cannon, even back at a checkpoint from before you had it) */
  G.tier = 4;
  G.ammo = Math.max(G.ammo, magazine(4));
  for (const k of SPECIALS) G.sp[k] = Math.max(G.sp[k], SPEC[k].per * 3);
  if (!G.ssel) G.ssel = SPECIALS[0];
  G.bombs = Math.max(G.bombs, 9);
  G.sats = Math.max(G.sats, 3);
  G.air = Math.max(G.air, AIR_MAX);
  G.de = 1;
}
