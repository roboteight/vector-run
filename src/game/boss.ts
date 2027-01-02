/* Bosses: Bastion, Maw, Widow, Reaper, Hydra, Kraken, Vesper and Gyre in the first
   eight sectors, then the five military bosses in sectors 9 to 13. Once every one has been met they
   return bigger and nastier as Prime, then Omega. Each is fought in the open (game/open.ts). */
import { telling } from './story';
import { speak } from '../audio/voice';
import { buzz } from '../ui/buzz';
import { mark } from './goals';
import { guideFor } from './krakenShape';
import { CITY_LOST } from './towers';
import { isDunes } from '../level/dunes';
import { startIceFilm, startKeyFilm, startSinkFilm, startSnatchFilm } from './storyCut';
import { isOcean } from '../level/ocean';
import { whiteAim, whiteFire, whiteShot } from './whiteout';
import { queenFire, queenShot, queenThrow } from './hiveQueen';
import { queenAim } from './hiveQueenShape';
import { bears, crowAim, crowFlares, crowFire, pointed } from './crow';
import { stepList } from './list';
import { isCBox, isCGat } from './crowShape';
import { isEar, isKneeGun, isTower } from './warShape';
import { bleedOut, bossBleedOut, bossBleeds, bossGout, burstRing, gout, partOff } from './gore';
import { WORM_DIES } from './worm';
import { vesperAim, vesperFire } from './vesper';
import { arkChase, arkGat, isArk, matronAim, matronFire, nightAim, nightFire } from './ark';
import { ARK_AT, NIGHT_AT } from './arkShape';
import { startFlee } from './flee';
import { isVGun, isVPod } from './vesperShape';
import { CLOUD_T } from './bastionShape';
import { bastionAim, bastionAllies, bastionBrace, bastionDead, bastionFall, bastionFire } from './bastion';
import { bastionGuns, isDrum, isKnee } from './bastionShape';
import { GUN, H, PRIZE, PU, SPEC, TYPES, W } from '../config';
import { maxShield } from './upgrades';
import { announce } from '../dom';
import { crunch, howl, tone } from '../audio/sfx';
import { boom, popText } from '../render/fx';
import { P, S as PS } from '../settings';
import { biomeAt, canFree, groundAt, openSky, ease } from '../level/track';
import { G, mode } from '../state';
import type { Boss, BossSeg, Target, V3 } from '../types';
import { WATER } from './eel';
import { X, Y } from '../level/track';
import { makePu, shootAt } from './combat';
import { clear } from '../ui/menu';
import { radio, tooLate } from '../ui/radio';
import { isTread, isWheel, ARMOURED, warded, WORN, bossHits, AIR_HULL, bLocal, BDEF, BORDER, bossLoop, armsOf, LEV_FANS, levArms, levLast, LEV_MSL, levMslCan, treadDrop, TREAD_UP, levAim, levCanAim, levLaserTip, levPos, waterAt, bWorld, jugAim, jugAimFrom, jugIdle, jugLauncherAt, jugTurretAim, look, milShot, segPos, LEV_BAYS, LEV_TORP_Z } from './bossShape';
import { spawnWave } from './update';
import { carrierAway } from './carrier';
import { airOff, airVel, offerBoss, planesFall } from './airfight';
import { beamAt } from './beam';
import { isBox } from './gunshipShape';
import { gunshipAim, gunshipFire, gunshipHarry } from './gunship';
import { gyreAim, gyreDoing, gyreFire, gyreGun, gyreLeg } from './gyre';
import { BALL, isGat, isGLeg } from './gyreShape';
import { ironAim, ironFire, ironMissile } from './ironclad';
import { armOff, krakenAim, krakenDoing, krakenFire } from './kraken';
import { isArm } from './krakenShape';
import { headOff, hydraAim, hydraFire, splitLeft } from './hydra';
import { isHead } from './hydraShape';
import { reaperAim, reaperFire } from './reaper';
import { jointOff, kneesLeft, legCheck, legOff, spiderAim, spiderFire } from './spider';
import { isLeg } from './spiderShape';
import { aimYou, begin, flyIn, inOpen, leave, moveBoss, OPEN, sendFoe, lobAt } from './open';
import { earOff, warAim, warDoing, warFire } from './warOpen';
import { wormDoing, wormFire } from './worm';
import { iceAim, iceFire } from './ice';
import { T } from './trophies';

export { BDEF, bWorld, look, segPos } from './bossShape';

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const coreOpen = () => !!G.boss && G.boss.open > 0.6;

/** the boss of this sector comes; mid is its first attack part-way through, which it breaks off */
/** (from: the Gyre or the Kraken, already in front of you: it's taken on from exactly where it stands) */
export function startBoss(mid = false, from: Boss | null = null) {
  const n = G.sector,
    kind = BORDER[(n - 1) % BORDER.length],
    def = BDEF[kind],
    loop = bossLoop(n);
  look.col = def.col;
  look.core = def.core;
  look.name = def.name + (loop === 1 ? ' Prime' : loop > 1 ? ' Omega' : '');
  /* (the Storm Crow, back after you drove it off, has the guns fitted that its Prime carries) */
  const rearmed = kind === 'stormcrow' && !mid;
  /* (tougher if you turn up with the big cannons and a chest full of shots for them) */
  const [shp, chp] = bossHits(kind, n, mid, G.tier > 2 && G.ammo > 60 ? 1.6 : 1);
  const segs: BossSeg[] = Array.from({ length: armsOf(kind, rearmed ? Math.max(1, loop) : loop) }, (_, i) => ({
    seg: 1,
    i,
    a: (def.ang(i) * Math.PI) / 180,
    hp: Math.round(shp * (def.hard?.(i) ?? 1)),
    hit: 0,
    sx: null,
    ...((kind === 'widow' && i > 13) || (kind === 'warmachine' && isTower(i)) ? { hide: 1 } : {}),
    ...(kind === 'widow' && isLeg(i) ? { stg: 0, more: 2 * Math.round(shp * def.hard!(i)) } : {}),
  }));
  const core = { core: 1 as const, hp: chp, max: chp, hit: 0, sx: null };
  const b: Boss = {
    kind,
    def,
    loop,
    S: Math.min(1.45, 1 + 0.15 * loop) * (def.sz ?? 1),
    phase: 'in',
    t: 0,
    d: kind === 'leviathan' ? 300 : 210,
    z: G.z + 210,
    ox: 0,
    oy: 0,
    bank: 0,
    lg: 0,
    open: 0,
    rot: 0,
    rot2: 0,
    fireT: 2.5,
    minT: 7,
    wasOpen: 0,
    dieT: 0,
    nextBoom: 0,
    emit: 0,
    segs,
    core,
    total: segs.reduce((s, g) => s + g.hp + (g.more ?? 0), 0) + core.max,
  };
  /* (Nightfall has been in sight all the way up, and the Matriarch is waiting at the end of the hall: they're fought where they hang) */
  const hang = kind === 'nightfall' ? NIGHT_AT : ARK_AT;
  if (isArk(b)) Object.assign(b, { z: G.L.len + hang, d: G.L.len + hang - G.z, oy: Y(G.L.len) - Y(G.L.len + hang), yaw: 0, jw: kind === 'nightfall' ? 1 : 0, fld: 1, here: 1 });
  if (mid) b.mid = 1;
  else if (def.mid) b.back = 1;
  if (from?.kind === 'kraken') {
    /* (the Kraken, just closed up under its beam) */
    Object.assign(b, { z: from.z, ox: from.ox, oy: from.oy, d: from.z - G.z, yaw: from.yaw, hgt: from.hgt, t0: from.t, spl: from.spl, here: 1 });
    G.kr = null;
  } else if (from?.kind === 'devourer') {
    /* (the Devourer, reared up at the end of its trail, with the rings you broke on the way here still broken) */
    Object.assign(b, { z: from.z, ox: from.ox, oy: from.oy, d: from.z - G.z, yaw: 0, at: from.at, wm: from.wm, puffs: from.puffs, here: 1 });
    G.wrm = null;
    for (const i of G.wormOff ?? []) b.total -= b.segs[i].hp, (b.segs[i].gone = 1 as never);
  } else if (from?.kind === 'widow') {
    /* (the Widow, walked in from the horizon) */
    Object.assign(b, { z: from.z, ox: from.ox, oy: from.oy, d: from.z - G.z, yaw: from.yaw, hgt: from.hgt, at: from.at, legs: from.legs, here: 1 });
    G.wid = null;
  } else if (from?.kind === 'bastion') {
    /* (the Bastion, marched in and planted) */
    Object.assign(b, { z: from.z, ox: from.ox, oy: from.oy, d: from.z - G.z, yaw: from.yaw, hips: from.hips, ty: from.ty, hgt: from.hgt, at: from.at, legs: from.legs, mv: [0, from.mv![1]], gait: from.gait, here: 1 });
    G.wid = null;
  } else if (from?.kind === 'hydra') {
    /* (the Hydra, just pulled up between the towers) */
    Object.assign(b, { z: from.z, ox: from.ox, oy: from.oy, d: from.z - G.z, yaw: from.yaw, hgt: from.hgt, at: from.at, roll: from.roll, pitch: from.pitch, here: 1 });
    G.wid = null;
  } else if (from?.kind === 'vesper') {
    /* (the Vesper, just come round and braked to a hover) */
    Object.assign(b, { z: from.z, ox: from.ox, oy: from.oy, d: from.z - G.z, yaw: from.yaw, hgt: from.hgt, at: from.at, roll: from.roll, pitch: from.pitch, tlt: from.tlt, here: 1 });
    G.wid = null;
  } else if (from?.kind === 'stormcrow') {
    /* (the Storm Crow, just stopped dead in the air) */
    Object.assign(b, { z: from.z, ox: from.ox, oy: from.oy, d: from.z - G.z, yaw: from.yaw, hgt: from.hgt, at: from.at, roll: from.roll, pitch: from.pitch, noz: from.noz, here: 1 });
    G.wid = null;
  } else if (from?.kind === 'leviathan') {
    /* (the Leviathan, just up out of the sea) */
    Object.assign(b, { z: from.z, ox: from.ox, oy: from.oy, d: from.z - G.z, yaw: from.yaw, hgt: from.hgt, at: from.at, dv: 'up', dvT: from.dvT, spl: from.spl, msE: 1, here: 1 });
    G.wid = null;
  } else if (from?.kind === 'icebreaker') {
    /* (the Icebreaker, driven in out of the distance) */
    Object.assign(b, { z: from.z, ox: from.ox, oy: from.oy, d: from.z - G.z, yaw: from.yaw, at: from.at, mv: [0, from.mv![1]], here: 1 });
    G.wid = null;
  } else if (from?.kind === 'whiteout') {
    /* (the Whiteout, just broken out of its ice) */
    Object.assign(b, { z: from.z, ox: from.ox, oy: from.oy, d: from.z - G.z, yaw: from.yaw, hips: from.hips, hgt: from.hgt, at: from.at, mv: [0, 0], wake: 1, here: 1 });
    G.wid = null;
  } else if (from?.kind === 'hivequeen') {
    /* (the Hive Queen, just come out from among her towers) */
    Object.assign(b, { z: from.z, ox: from.ox, oy: from.oy, d: from.z - G.z, yaw: from.yaw, hips: from.hips, hgt: from.hgt, at: from.at, mv: [0, from.mv![1]], wake: 1, here: 1 });
    G.wid = null;
  } else if (from?.kind === 'ironclad') {
    /* (the Ironclad, just pulled up with its missile rising) */
    Object.assign(b, { z: from.z, ox: from.ox, oy: from.oy, d: from.z - G.z, yaw: from.yaw, at: from.at, mv: [0, from.mv![1]], msl: from.msl, here: 1 });
    G.wid = null;
  } else if (from) {
    Object.assign(b, { z: from.z, ox: from.ox, oy: from.oy, d: from.z - G.z, yaw: from.yaw, rla: from.rla, orb: 1, orbP: 'roll', orbT: 0, hgt: BALL, here: 1 });
    for (const i of [8, 9]) b.segs[i].yw = from.segs[i].yw;
    G.orb = null;
  }
  /* (testing: ?act=2 starts the War Machine with its tower up, ?act=3 with only its core) */
  if (import.meta.env?.DEV && kind === 'warmachine' && /[?&]act=[23]/.test(location.search)) for (const g of segs) if (!isTower(g.i) || /act=3/.test(location.search)) g.gone = 1 as never;
  G.boss = b;
  /* (one big thing at a time: no carrier, no raid still circling) */
  carrierAway(!mid);
  G.dog = null;
  G.en = G.en.filter((e) => e.type === 'pu');
  if (!mid) G.wi = G.L.waves.length;
  G.shield = Math.min(maxShield(), G.shield + 1);
  popText(W / 2, H * 0.16, (b.back ? 'It\'s back: ' : 'Warning: ') + look.name, look.col, 2.4);
  popText(W / 2, H * 0.16 + 24, def.title, look.core, 2.4);
  announce(
    b.back
      ? `Warning. ${look.name}, ${def.title}, is back, with every gun replaced and four more fitted. Shoot off its armour blocks, then hit the core whenever it opens.`
      : `Warning. ${look.name}, ${def.title}, is ahead: ${def.intro}. ${OPEN.includes(kind) ? 'Shoot off its weapons' : 'Shoot off its armour blocks'}, then hit the core whenever it opens.`,
  );
  if (kind === 'whiteout') radio('copilot', `So that’s what’s guarding this place. ${look.name}!`, 'It’s standing in our only way out. Of course it is.');
  else if (kind === 'hivequeen') radio('copilot', `So that’s who built all this. ${look.name}!`, 'And she’s between us and the way out. Through her it is.');
  else if (kind === 'icebreaker') radio('copilot', `That’s ${look.name}!`, 'It’s between us and the way on. Take it apart!');
  else if (kind === 'devourer') radio('copilot', `${look.name}, dead ahead!`, 'It’s between us and that carrier. Bring it down!');
  /* (part-way through a sector nothing has warned you it's coming, so it's said at once, over anyone talking) */
  else radio('base', b.back ? `Base to Guard Vector One, ${look.name} is back!` : `Base to Guard Vector One, ${look.name} dead ahead!`, mid ? 'It’s coming in fast. Drive it off!' : `They call it ${def.title}. Bring it down.`, mid && 'now');
  tone(220, 220, 0.5, 'square', 0.06);
  tone(165, 165, 0.5, 'square', 0.06, 0.55);
  tone(220, 220, 0.5, 'square', 0.06, 1.1);
  /* fly free, or stay on the rail and circle it */
  if (!mid && OPEN.includes(kind)) offerBoss();
}

/** a boss breaking off is gone once it's far off, or as it reaches the end of the open ground (it never drives or
    flies on into a tunnel or a hall) */
const gone = (b: Boss) => b.d > 650 || !openSky(b.z + 40);

/** how high a flying boss rides in a crevasse: the lowest height (from want up) at which every point of its
    outline is inside the gap, banked either way, over the whole length it spans and a little ahead (so it starts
    climbing before the walls close in), but never more than AIR_CLIMB above want, so it stays well in view; where
    the gap is still too narrow there, the walls part round it (arenaFit). Out of a crevasse, want itself */
const AIR_CLIMB = 9;
function airHeight(b: Boss, ox: number, want: number) {
  const pts = AIR_HULL[b.kind]!,
    S = b.S || 1;
  let rock = false;
  for (let dz = -50; dz <= 120; dz += 10) if (biomeAt(b.z + dz * S) === 'canyon') rock = true;
  if (!rock) return want;
  const s = Math.sin(0.36),
    c = Math.cos(0.36),
    clear = (y: number) =>
      pts.every(([px, py]) =>
        [-1, 1].every((k) => {
          const x = (px * c - py * s * k) * S,
            h = (px * s * k + py * c) * S;
          return Math.abs(ox + x) <= canFree(y + h) - 3;
        }),
      );
  for (let y = want; y < want + AIR_CLIMB; y += 0.5) if (clear(y)) return y;
  return want + AIR_CLIMB;
}
/* ---------- the Leviathan's dive, its batteries and its laser ---------- */
/** how far below its hover it goes when fully under (boss units) */
const DEEP = 36;
/** a flight of n fighters from the Leviathan's hangar on side s, head-on down the track */
function levFighters(b: Boss, s: number, n: number) {
  if (inOpen()) {
    /* (in the open they come out of the hangar's doors; with it under water, in from beyond the lagoon) */
    if (b.dv === 'under') return flyIn(n);
    for (let i = 0; i < n; i++) sendFoe(bWorld(s * 13, -2.4 + i * 3, 24 + i * 4, 0), (b.yaw ?? 0) + (s * Math.PI) / 2, 'raider');
    return;
  }
  spawnWave({
    z: G.z,
    type: 'raider',
    offs: Array.from({ length: n }, (_, i): [number, number] => [b.ox * 0.3 + s * (5 + i * 6), 2 + i * 1.3]),
    boss: 1,
  });
}
/** torpedoes from the compartment on its back, while it's under: a pair bursts up out of the water over it */
function levTorps(b: Boss) {
  b.tpo = 1.6;
  for (const s of [-1, 1]) {
    const w = bWorld(s * 1.6, 0, LEV_TORP_Z, 0);
    w[1] = waterAt(w[2]) + 0.4;
    shootAt(w, s * 5 + (Math.random() - 0.5) * 6, 2.9, 0.8, { rk: true, arc: 6 });
    G.bul[G.bul.length - 1].trp = 1;
  }
  levSplash(b, LEV_TORP_Z, 0.7);
  announce('Torpedoes breaking the surface.');
  tone(220, 90, 0.5, 'sawtooth', 0.05);
}
/** a splash where part of the hull (at boss-local z) meets the water */
export function levSplash(b: Boss, lz: number, big: number) {
  const S = b.S || 1,
    y = b.yaw ?? 0;
  const p: V3 = [b.ox + Math.sin(y) * lz * S, 0, lz * S * Math.cos(y)];
  (b.spl = b.spl || []).push({ p, t: 0, big, ...(inOpen() ? { w: [X(b.z) + p[0], waterAt(0), b.z + p[2]] as V3 } : {}) });
  crunch(0.25 * big, 0.5 + big * 0.4, 500);
}
function levTick(b: Boss, dt: number) {
  levFans(b, dt);
  const ease = (k: number) => k * k * (3 - 2 * k),
    armour = b.segs.some((g) => !g.gone && (g.i < 10 || LEV_MSL.includes(g.i)));
  b.dv = b.dv ?? 'up';
  const was = b.dvT ?? 0;
  b.dvT = was + dt;
  const t = b.dvT,
    past = (x: number) => was < x && t >= x;
  if (b.dv === 'up') {
    b.sink = 0;
    b.pitch = (b.pitch ?? 0) + (levTrim(b)[1] - (b.pitch ?? 0)) * Math.min(1, dt * 2);
    /* once it's down it dives every so often (never while it can still fly): only over the lagoon, never in the middle of a laser attack, and not once it's
       down to its last guns (then it stays up and fights it out) */
    if (t > 19 && !b.lz && armour && !levLast(b) && b.crip === 'down' && b.bayT == null && lakeAhead(b)) {
      b.dv = 'down';
      b.dvT = 0;
      b.rip = [];
      popText(W / 2, H * 0.2, look.name + ' is diving!', look.col, 2);
      announce(`${look.name} is diving under the lagoon. Fighters incoming.`);
      tone(140, 60, 1.2, 'sawtooth', 0.05);
    }
  } else if (b.dv === 'down') {
    /* nose down, it slides under: the bow hits the water first, then the middle, then the stern */
    const k = Math.min(1, t / 3.6);
    b.pitch = -0.3 * Math.sin(Math.min(1, t / 1.1) * Math.PI * 0.5) * (1 - ease(Math.max(0, (t - 2.8) / 0.8)));
    b.sink = ease(k) * ease(k) * DEEP;
    if (past(0.9)) levSplash(b, -50, 1);
    if (past(1.6)) levSplash(b, -10, 0.8);
    if (past(2.4)) levSplash(b, 30, 0.7);
    if (past(3.1)) levSplash(b, 50, 0.5);
    /* (down to its last guns as it went: it gives up the dive and comes straight back up from where it's got to) */
    if (levLast(b)) {
      let u = 0;
      while (u < 1 && 1 - ease(u) > (b.sink ?? 0) / DEEP) u += 0.02;
      b.dv = 'rise';
      b.dvT = u * 3.4;
    } else if (k >= 1) {
      b.dv = 'under';
      b.dvT = 0;
      b.lox = (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 10);
    }
  } else if (b.dv === 'under') {
    /* out of sight: squadrons attack while it moves to where it will come back up */
    b.sink = DEEP;
    b.pitch = 0;
    if (past(0.8)) levFighters(b, -1, 3);
    if (past(4.5)) levFighters(b, 1, 3);
    /* and from down there it fires torpedoes out of the compartment on its back: they burst up out of the water
       over where it is and come at you */
    if (past(2.6) || past(6.4) || past(8.6)) levTorps(b);
    if (t > 10 || levLast(b)) {
      b.dv = 'rise';
      b.dvT = 0;
      tone(60, 160, 1.4, 'sawtooth', 0.05);
    }
  } else {
    /* breaching: nose up out of the water in a burst of spray, levelling off as it climbs back to its hover */
    const k = Math.min(1, t / 3.4);
    b.sink = DEEP * (1 - ease(k));
    b.pitch = 0.42 * Math.sin(k * Math.PI) * (1 - k * 0.3);
    if (past(0.7)) levSplash(b, -52, 1.3);
    if (past(1.2)) levSplash(b, -20, 1);
    if (past(1.8)) levSplash(b, 20, 0.9);
    if (past(2.4)) levSplash(b, 48, 0.7);
    if (k >= 1) {
      b.dv = 'up';
      b.dvT = 0;
      b.pitch = 0;
    }
  }
  for (const p of b.spl ?? []) p.t += dt;
  if (b.spl) b.spl = b.spl.filter((p) => p.t < 3);
  if (b.tpo) b.tpo = Math.max(0, b.tpo - dt);
  /* the gun batteries each turn on their own: onto you when about to fire, otherwise watching their own side */
  for (const g of b.segs) {
    if (g.i >= 4 || g.gone) continue;
    const s = Math.sign(levPos(g.i)[0]),
      on = (g.lock ?? 0) > b.t,
      aim = on
        ? levAim(b, levPos(g.i))
        : s * 1.2 + 0.45 * Math.sin(b.t * [0.43, 0.37, 0.51, 0.31][g.i] + g.i * 1.7),
      lim = Math.max(s * 1.3 - 1.45, Math.min(s * 1.3 + 1.45, aim)),
      sp = (on ? 4.2 : 1) * dt,
      y = g.yw ?? lim;
    g.yw = y + Math.max(-sp, Math.min(sp, lim - y));
  }
  /* the missile turrets: each scans its own side at its own pace, and swings onto you and raises its box of tubes
     when it's about to fire */
  /* they stay out while it's above the water, and retract into their sponsons as it dives: down as it noses
     under, back up partway through the breach */
  const out = !b.dv || b.dv === 'up' || (b.dv === 'rise' && (b.dvT ?? 0) > 1.6) ? 1 : 0;
  b.msE = Math.max(0, Math.min(1, (b.msE ?? 1) + (out ? dt : -dt * 1.4)));
  for (const i of LEV_MSL) {
    const g = b.segs[i];
    if (!g || g.gone) continue;
    g.hide = (b.msE ?? 1) < 0.3 ? 1 : 0;
    const stow = (b.msE ?? 1) < 0.999,
      s = Math.sign(levPos(i)[0]),
      on = !stow && (g.lock ?? 0) > b.t,
      aim = stow ? 0 : on ? levAim(b, levPos(i)) : s * 0.9 + 0.75 * Math.sin(b.t * (i === 15 ? 0.41 : 0.33) + i * 2.3),
      lim = Math.max(s * 1.1 - 2.2, Math.min(s * 1.1 + 2.2, aim)),
      sp = (on || stow ? 4.4 : 1.3) * dt,
      y = g.yw ?? lim;
    g.yw = y + Math.max(-sp, Math.min(sp, lim - y));
    g.el = (g.el ?? 0) + ((on ? 1 : 0) - (g.el ?? 0)) * Math.min(1, dt * 3);
  }
  /* hangar doors open while a flight is launching; missile-cell hatches stay open until they reload */
  for (const i of [8, 9]) {
    const g = b.segs[i],
      want = (g.lock ?? 0) > b.t ? 1 : 0;
    g.door = (g.door ?? 0) + (want - (g.door ?? 0)) * Math.min(1, dt * 3);
  }
  levLaser(b, dt);
}
/* ---------- the Leviathan's lift fans: lose one and it struggles, lose two and it comes down ---------- */
/** the lagoon runs on under it for a whole dive (about 18 seconds of travel), so it never comes up out of land */
function lakeAhead(b: Boss) {
  if (inOpen()) return true;
  const S = b.S || 1;
  if (biomeAt(b.z - 62 * S) !== 'lake') return false;
  for (let s = 0; s <= 18; s += 1.5) if (biomeAt(b.z + G.v * s + 58 * S) !== 'lake') return false;
  return true;
}
/** its whole hull, bow to stern, is over the lagoon (only then can it float: anywhere else it's on land) */
export function levLake(b: Boss) {
  if (G.af?.sea) return true;
  const S = b.S || 1;
  return [-62, -30, 0, 30, 58].every((z) => biomeAt(b.z + z * S) === 'lake');
}
/** how far its belly is below its middle (boss units): over land it must never go lower than the ground */
const LEV_BELLY = 10;
/** how it lists (roll, + lifts its right side) and trims (pitch, - nose down) on the lift it has left */
function levTrim(b: Boss): [number, number] {
  const lost = LEV_FANS.filter((i) => b.segs[i]?.gone);
  if (b.crip === 'fall') {
    /* dropping: lurching down toward the side that gave out first, nose down */
    const s = lost.reduce((a, i) => a - Math.sign(levPos(i)[0]), 0);
    return [Math.sign(s) * 0.22 + (PS.calm ? 0 : Math.sin(b.t * 6) * 0.03), -0.12];
  }
  if (b.crip) return b.wet ? [PS.calm ? 0 : Math.sin(b.t * 0.7) * 0.04, PS.calm ? 0 : Math.sin(b.t * 0.5) * 0.02] : [0, 0];
  let rl = 0,
    tr = 0;
  for (const i of lost) {
    rl -= Math.sign(levPos(i)[0]) * 0.11;
    tr += levPos(i)[2] < 0 ? -0.07 : 0.07;
  }
  /* (a sputtering wobble while it's short of lift) */
  if (lost.length && !PS.calm) {
    rl += Math.sin(b.t * 4.3) * 0.03;
    tr += Math.sin(b.t * 3.1) * 0.015;
  }
  return [rl, tr];
}
/** its height (rail-relative, before a dive): hovering, sagging when short of lift, falling once two fans are gone,
    then floating on the lagoon or up on its treads over land */
function levHeight(b: Boss, dt: number, hover: number) {
  const S = b.S || 1,
    lost = LEV_FANS.filter((i) => b.segs[i]?.gone).length;
  if (!b.crip) {
    b.cy = hover - lost * 2.6 * S + (lost && !PS.calm ? Math.sin(b.t * 2.3) * 0.7 * S : 0);
    return b.cy;
  }
  const lake = levLake(b);
  /* its treads come down whenever it's over land (and while it falls onto it): straight down, lifting it, then out
     to each side as the struts draw in, settling it down low between them. On the water they fold back in and up */
  const tw = lake ? 0 : 1;
  /* (falling, they come down fast, so they're on the ground as it lands) */
  b.trd = (b.trd ?? 0) + Math.max(-dt * 0.5, Math.min(dt * (b.crip === 'fall' ? 1.3 : 0.6), tw - (b.trd ?? 0)));
  /* (they drop in the first half, then swing out to the sides) */
  const want = lake ? WATER + 5 * S : groundAt(b.z) + Math.max(LEV_BELLY, 3 - TREAD_UP + treadDrop(b.trd)) * S;
  if (b.crip === 'fall') {
    /* over water it settles: down quickly at first, then slower and slower, until the lagoon takes its weight */
    if (lake) b.cvy = (b.cvy ?? 0) + (-Math.max(2.5, ((b.cy ?? hover) - want) * 0.6) - (b.cvy ?? 0)) * Math.min(1, dt * 1.5);
    else b.cvy = (b.cvy ?? 0) - 12 * dt;
    /* over land its last fans hold it to a slow sink while the treads come down, and it only settles onto them
       once they're all the way down */
    if (!lake) b.cvy = Math.max(b.cvy, -3.5);
    b.cy = (b.cy ?? hover) + b.cvy * dt;
    if (!lake && b.cy <= want && (b.trd ?? 0) < 0.5) {
      b.cy = want;
      b.cvy = Math.max(b.cvy, -0.5);
    } else if (b.cy <= want) {
      b.cy = want;
      b.crip = 'down';
      b.wet = lake;
      levImpact(b, lake);
    }
    return b.cy;
  }
  if (b.wet !== lake) {
    /* off the land into the lagoon, or out of it onto its treads */
    b.wet = lake;
    if (lake) {
      levSplash(b, -40, 1.1);
      levSplash(b, 10, 0.9);
      announce(`${look.name} rolls into the lagoon and floats.`);
    } else announce(`${look.name} climbs out of the lagoon on its treads.`);
  }
  b.cy = (b.cy ?? want) + (want - (b.cy ?? want)) * Math.min(1, dt * 1.2);
  return b.cy + (lake && !PS.calm ? Math.sin(b.t * 0.9) * 0.4 * S : 0);
}
/** hitting the lagoon or the ground */
function levImpact(b: Boss, lake: boolean) {
  for (const [z, k] of [
    [-48, 1.6],
    [-15, 1.4],
    [20, 1.3],
    [48, 1.1],
  ])
    levSplash(b, z, lake ? k * 0.35 : k);
  if (lake) tone(90, 38, 1.8, 'sine', 0.14);
  else {
    crunch(0.8, 1.6, 400);
    tone(60, 30, 1.2, 'sawtooth', 0.18);
    if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.6);
  }
  popText(W / 2, H * 0.2, lake ? look.name + ' is in the water!' : look.name + ' is on its treads!', look.col, 2.4);
  announce(
    lake
      ? `${look.name} has sunk down into the lagoon. It can't fly now, but it can still dive, and it launches drones from its sides.`
      : `${look.name} has crashed onto land and is driving on tank treads. It can't fly now, and it launches drones from its sides.`,
  );
  b.bayN = 3;
  /* (and it's a while yet before its first dive) */
  b.dvT = 6;
}
/** watching its turbines: the warnings as they go, the crash at two, then its drone bays */
function levFans(b: Boss, dt: number) {
  const lost = LEV_FANS.filter((i) => b.segs[i]?.gone).length;
  if (!b.crip && lost > (b.fanL ?? 0)) {
    b.fanL = lost;
    if (lost === 1) {
      popText(W / 2, H * 0.2, 'Turbine down!', look.col, 2);
      announce(`Turbine down. ${look.name} is struggling to hold that side up. One more and it falls.`);
    } else if (b.dv === 'up' || !b.dv) {
      /* two gone: it can't stay up. It falls, and hurls the fans it has left at you */
      b.crip = 'fall';
      b.cvy = 0;
      b.lz = undefined;
      b.lzN = 6;
      b.rip = [];
      popText(W / 2, H * 0.2, look.name + ' is going down!', look.core, 2.4);
      popText(W / 2, H * 0.2 + 22, 'Its turbines are coming at you!', '#ffb44a', 2.4);
      announce(`Two turbines down. ${look.name} is falling, and its last turbines are flying at you. Shoot them or roll clear. Its guns can be hit now.`);
      tone(500, 80, 1.6, 'sawtooth', 0.08);
      radio('copilot', 'It’s going down! That cracked its armour.', 'Take out its guns, and its reactor will have to come up for air.');
      LEV_FANS.filter((i) => !b.segs[i].gone).forEach((i, j) => b.rip!.push({ at: b.t + 0.6 + j * 0.55, i, k: 0 }));
    } else b.fanL = lost - 1;
  }
  const [rl] = levTrim(b);
  b.roll = (b.roll ?? 0) + (rl - (b.roll ?? 0)) * Math.min(1, dt * (b.crip === 'fall' ? 3 : 1.5));
  if (b.crip === 'fall') b.pitch = (b.pitch ?? 0) + (levTrim(b)[1] - (b.pitch ?? 0)) * Math.min(1, dt * 3);
  /* down and unable to fly: every so often its flank bays swing open and a flight of drones pours out */
  if (b.crip === 'down' && (b.dv ?? 'up') === 'up' && b.bayT == null) {
    b.bayN = (b.bayN ?? 3) - dt;
    if (b.bayN <= 0 && G.en.filter((e) => e.type === 'drone').length < 6) {
      b.bayT = 0;
      popText(W / 2, H * 0.2, 'Screamers!', '#ff5a3d', 1.8);
      announce(`${look.name}'s side bays are opening. Screamers incoming.`);
      tone(260, 520, 0.8, 'square', 0.05);
    }
  }
  if (b.bayT != null) {
    const was = b.bayT;
    b.bayT += dt;
    b.bay = Math.min(1, b.bayT / 0.8) * (b.bayT > 3.1 ? Math.max(0, 1 - (b.bayT - 3.1) / 0.8) : 1);
    /* (a pair at a time, out of the bays on the side toward you) */
    if (was < 1 && b.bayT >= 1) levDrones(b, 0);
    if (was < 1.55 && b.bayT >= 1.55) levDrones(b, 1);
    if (b.bayT > 3.9) {
      b.bayT = undefined;
      b.bay = 0;
      b.bayN = 8 + Math.random() * 3;
    }
  }
}
/** a drone out of each bay, both sides */
function levDrones(b: Boss, wave: number) {
  /* which flank faces you: the bays on that side launch, so you see them come out */
  const me = bLocal(inOpen()?.p ?? [X(G.z) + (G.off || 0), Y(G.z) + (G.lift || 0), G.z]),
    s = me[0] < 0 ? -1 : 1;
  b.bayS = s;
  b.bayF = [...(b.bayF ?? []).filter((t) => b.t - t < 1), b.t];
  let j = wave * 2;
  for (const z of LEV_BAYS) {
    /* (each starts just inside its open hatch) */
    const w: V3 = bWorld(s * 8.4, -5.8, z, 0),
      ox = w[0] - X(w[2]),
      oy = w[1] - Y(w[2]);
    if (inOpen()) {
      sendFoe([w[0], Math.max(w[1], waterAt(0) + 3), w[2]], (b.yaw ?? 0) + (s * Math.PI) / 2, 'drone');
      continue;
    }
    G.en.push({
      type: 'drone',
      z: w[2],
      ox,
      oy,
      fx: ox,
      fy: oy,
      bx: (j % 2 ? -1 : 1) * (4 + (j >> 1) * 7) + (Math.random() - 0.5) * 3,
      by: 1 + (j % 2) * 2.5,
      hold: 44 + j * 8,
      hp: TYPES.drone.hp,
      t: Math.random() * 6,
      ph: j * 1.4,
      fire: 1.4 + Math.random() * 1.6,
      life: 0,
      hit: 0,
    });
    j++;
  }
  crunch(0.2, 0.5, 1500);
  howl();
}
/** (in the boss's own size) the room a turbine needs round the hull, and round the tower standing on it */
const LOB_HULL: V3 = [19, 21, 68],
  LOB_TOWER: V3 = [14, 42, 32];
/** where a turbine torn off at p swings out to on its way to you: away from the hull and up, as high as it takes to pass over the ship rather than
    through it */
function lobOver(p: V3, you: V3): V3 {
  const l = bLocal(p),
    s = Math.sign(l[0]) || 1,
    S = G.boss!.S || 1;
  let c: V3 = p;
  for (let up = 30; up <= 190; up += 20) {
    const out = bWorld(l[0] + s * 16, l[1], l[2], 0);
    c = [out[0], p[1] + up * S, out[2]];
    let hit = false;
    for (let u = 0.08; u < 0.95 && !hit; u += 0.03) {
      const q = bLocal(lobAt(p, c, you, u));
      hit = [LOB_HULL, LOB_TOWER].some((r) => Math.abs(q[0]) < r[0] && q[1] < r[1] && Math.abs(q[2]) < r[2]);
    }
    if (!hit) break;
  }
  return c;
}
/** a lift fan torn off and hurled at you: it flies out and up off its pylon, arcs over and spins down at you, and takes a few hits to shoot down */
function levFling(g: BossSeg) {
  const p = levPos(g.i),
    at = bWorld(p[0], p[1], p[2], 0);
  g.gone = 1;
  /* (one after another, far enough apart to roll clear of each) */
  const T = 2.6 + 1.9 * G.bul.filter((q) => q.fan && !q.gone).length;
  shootAt(at, (Math.random() - 0.5) * 6, inOpen() ? T : 2.6, 0.6, { rk: true, arc: 3 });
  const f = G.bul[G.bul.length - 1];
  f.fan = 1;
  const o = inOpen();
  if (o) {
    f.due = Math.max(3.2, aimYou(at, 0, T, 0).T);
    f.lob = [at, lobOver(at, o.p)];
  }
  f.hp = 3;
  crunch(0.3, 0.6, 900);
}
/** the laser turret: it rises out of the deck on its mast, turns onto you while it charges, then fires a giant
    beam that sweeps across the track (dodge it or get clear of its path), and sinks back into the hull */
function levLaser(b: Boss, dt: number) {
  const g = b.segs[10];
  if (g.gone) {
    b.lz = undefined;
    b.lzE = Math.max(0, (b.lzE ?? 0) - dt * 0.6);
    return;
  }
  g.hide = (b.lzE ?? 0) < 0.6 ? 1 : 0;
  const aim = levAim(b, [0, 0, 16]),
    turn = (want: number, sp: number) => {
      const y = b.lzY ?? 0;
      b.lzY = y + Math.max(-sp * dt, Math.min(sp * dt, want - y));
    };
  if (!b.lz) {
    /* (down to its last guns it stays up on its mast, turned on you, and charges again sooner) */
    const stay = levLast(b) && (b.dv ?? 'up') === 'up';
    b.lzE = stay ? Math.min(1, (b.lzE ?? 0) + dt * 0.6) : Math.max(0, (b.lzE ?? 0) - dt * 0.6);
    turn(stay ? aim : 0, 0.5);
    b.lzN = stay ? Math.min(5, b.lzN ?? 5) - dt : (b.lzN ?? 8) - dt;
    if (b.lzN <= 0 && b.dv === 'up') {
      b.lz = 'out';
      b.lzT = 0;
      popText(W / 2, H * 0.2, 'Laser!', look.core, 1.8);
      announce(`${look.name} is raising its laser. Get ready to dodge.`);
      tone(200, 400, 1.6, 'square', 0.04);
    }
    return;
  }
  b.lzT = (b.lzT ?? 0) + dt;
  const t = b.lzT;
  if (b.lz === 'out') {
    b.lzE = Math.max(b.lzE ?? 0, Math.min(1, t / 1.8));
    turn(aim, 0.8);
    if (b.lzE >= 1) {
      b.lz = 'aim';
      b.lzT = 0;
      tone(300, 1400, 1.5, 'sawtooth', 0.05);
    }
  } else if (b.lz === 'aim') {
    /* charging: it tracks you */
    turn(aim, 2.5);
    if (t >= 1.6) {
      b.lz = 'fire';
      b.lzT = 0;
      b.lzD = Math.random() < 0.5 ? -1 : 1;
      const f = inOpen();
      b.lzB = (f ? 0 : G.off || 0) - b.lzD * 16;
      if (f) b.lzO = { p: [...f.p], v: [...airVel(f)] };
      b.lzS = 0;
      tone(70, 50, 1.9, 'sawtooth', 0.12);
      crunch(0.4, 1.8, 1200);
      if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.25);
    }
  } else if (b.lz === 'fire') {
    /* the beam sweeps across where you were, from one side to the other, a stream of shots along it */
    const sw = b.lzD ?? 1,
      prev = b.lzS ?? 0;
    b.lzS = Math.min(32, (t / 1.8) * 32);
    const from = levLaserTip(b),
      at = bWorld(from[0], from[1], from[2], 0);
    for (let s = Math.floor(prev / 1.6); s < Math.floor(b.lzS / 1.6); s++)
      if (b.lzO && inOpen()) shootAt(at, 0, 0.3, 0, { tr: true, quiet: true }, beamAt(b, at));
      else shootAt(at, b.lzB! + sw * s * 1.6 - (G.off || 0), 0.3, 0, { tr: true, quiet: true });
    turn(aim + sw * 0.25, 0.3);
    if (t >= 1.8) {
      b.lz = 'back';
      b.lzT = 0;
    }
  } else {
    if (!levLast(b)) b.lzE = Math.max(0, 1 - t / 1.8);
    if (t >= 1.8) {
      b.lz = undefined;
      b.lzN = 11 + Math.random() * 5;
    }
  }
}
/** a ground boss flattens whatever stands in its path as it drives: rocks shatter, crystals burst, telephone
    poles topple and towers collapse. It scores you nothing: you didn't destroy them */
function crushAhead(b: Boss) {
  const S = b.S || 1,
    hw = 36 * S,
    z0 = b.z - 32 * S,
    z1 = b.z + 48 * S,
    inside = (z: number, x: number, r: number) => z > z0 && z < z1 && Math.abs(x - b.ox) < hw + r;
  let hit = 0;
  const burst = (o: { sx?: number | null; sy?: number; sr?: number }, col: string, big: number) => {
    if (o.sx == null) return;
    boom(o.sx, o.sy!, Math.max(big, (o.sr || 0) * 1.2), col, false);
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * 6.283,
        v = 60 + Math.random() * 160;
      G.fx.push({
        k: 'shard',
        x: o.sx,
        y: o.sy!,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 90,
        a: Math.random() * 6,
        l: 5 + Math.random() * 10,
        col: i % 2 ? col : '#8d8478',
        t: 0,
        life: 0.6 + Math.random() * 0.5,
      });
    }
  };
  for (const d of G.L.deco)
    if (!d.gone && inside(d.z, d.x, d.r || 0)) {
      d.gone = 1;
      burst(d, look.col, 14);
      hit++;
    }
  for (const y of G.L.pylons)
    if (!y.gone && y.fallT == null && inside(y.z, y.x, 1)) {
      y.gone = 1;
      y.fallT = 0;
      if (y.sx != null) boom(y.sx, y.sy! - (y.sr || 0), 10, '#bff8ff', false);
      hit++;
    }
  for (const t of G.L.towers)
    if (!t.gone && inside(t.z, t.x, t.hw)) {
      t.gone = 1;
      t.fall = 0;
      t.rc = null;
      burst(t, '#ffb03d', 40);
      if (!PS.calm) G.shake = Math.max(G.shake, 0.2);
      hit++;
    }
  if (hit) crunch(0.4, 0.8, 700);
}


/** what a boss is up to, in a few words, for the displays */
export function bossDoing() {
  const b = G.boss!;
  if (b.phase !== 'fight') return '';
  const under = b.dv === 'down' ? 'diving' : b.dv === 'under' ? 'underwater' : b.dv === 'rise' ? 'surfacing' : '';
  if (under) return under;
  if (b.brc != null) return 'bracing: get ready to roll';
  if (b.kind === 'bastion') {
    const n = bastionGuns(b),
      guns = `${n} weapon${n === 1 ? '' : 's'} left`;
    if (b.downT == null) return `break a leg to bring it down${n ? '' : ': it has no guns left'}`;
    if (b.core.gone) return `reactor gone: ${guns}`;
    return coreOpen() ? 'down: core exposed' : `down: ${n ? guns : 'core shielded'}`;
  }
  if (b.ram === 'aim' || b.ram === 'go') return b.kind === 'widow' ? 'pouncing: roll' : 'charging: roll';
  if (b.kind === 'kraken' && b.phase === 'fight') return krakenDoing(b);
  if (b.kind === 'warmachine') return warDoing(b);
  if (b.kind === 'gyre' && gyreDoing(b)) return gyreDoing(b);
  if (b.kind === 'devourer' && wormDoing(b)) return wormDoing(b);
  if (b.kind === 'hydra' && splitLeft()) return `shoot ${splitLeft() === 1 ? 'the last drone' : `its ${splitLeft()} drones`}`;
  if (b.ret) return b.ret === 'back' ? 'coming back' : b.ret === 'out' ? 'breaking off' : 'keeping its distance: shoot its planes';
  if (b.kind === 'leviathan') {
    if (b.crip === 'fall') return 'going down';
    const need = 2 - LEV_FANS.filter((i) => b.segs[i]?.gone).length;
    if (!b.crip) return `destroy ${need} turbine${need === 1 ? '' : 's'}`;
    const n = levArms(b);
    return `${levLast(b) && coreOpen() ? 'core exposed · ' : ''}${n} weapon${n === 1 ? '' : 's'} left`;
  }
  if (b.kind === 'widow' && b.crip !== 'down') {
    if (b.crip) return 'going down';
    const need = kneesLeft(b);
    return `break ${need} leg${need === 1 ? '' : 's'}, bottom joint first`;
  }
  const lost = b.kind === 'vesper' && G.af?.lostN ? ` · towers lost ${G.af.lostN} of ${CITY_LOST}` : '';
  if (coreOpen()) return `core exposed${lost}`;
  const n = b.segs.filter((g) => !g.gone && !isWheel(b, g.i)).length;
  return G.af?.bs && n ? `${n} weapon${n === 1 ? '' : 's'} left` : 'core shielded';
}
export function bossLeft() {
  const b = G.boss!;
  return b.segs.reduce((s, g) => s + (g.gone || (b.kind === 'warmachine' && isEar(g.i)) ? 0 : Math.max(0, g.hp) + (g.more ?? 0)), 0) + Math.max(0, b.core.hp);
}
/** it's gone: the sector is clear */
function won() {
  const last = G.boss?.kind === 'matriarch',
    keyNext = G.boss?.kind === 'stormcrow' && isDunes(G.sector + 1) && !G.endless,
    sinks = G.boss?.kind === 'kraken' && isOcean(G.sector + 1) && !G.endless;
  G.boss = null;
  planesFall(0, true);
  /* (the Matriarch's reactor takes the Ark Citadel with it: you've still to get out) */
  if (last && !G.dfOnly) {
    airOff();
    return startFlee();
  }
  /* (the Storm Crow was a distraction: the carrier it covered for gets away with the firing key, and you go after it) */
  if (keyNext && !G.dfOnly && G.af) return startKeyFilm(sectorWon);
  /* (the Kraken had the key: it sinks, to where the Leviathan is) */
  if (sinks && !G.dfOnly) return startSinkFilm(sectorWon);
  sectorWon();
}
/** nothing left at all */
export function sectorWon() {
  /* (won in the open: the next sector starts back on the rail) */
  if (G.af) {
    G.en = [];
    G.bul = [];
    airOff();
  }
  T.cleared();
  clear();
}

/** (the Storm Crow, part-way through a sector) every few seconds it dives in at you, all its guns going, and pulls out: how much of its
    usual distance it's at */
const DIVE = 7.5;
function strafe(b: Boss) {
  if (b.phase !== 'fight' || b.t < 3) return 1;
  const u = (b.t - 3) % DIVE;
  return u > 2.8 ? 1 : 1 - 0.55 * Math.sin((u / 2.8) * Math.PI);
}
function strafing(b: Boss, dt: number) {
  const u = (b.t - 3) % DIVE;
  if (b.t < 3 || u >= dt) return;
  popText(W / 2, H * 0.2, 'It’s diving at you!', look.core, 1.6);
  if (b.t < 3 + DIVE) radio('copilot', 'It’s diving on us!', 'Roll clear of those guns!');
  tone(240, 760, 0.9, 'sawtooth', 0.06);
  b.fireT = Math.max(b.fireT, 3);
  const rip = (b.rip ??= []),
    dir = Math.random() < 0.5 ? -1 : 1;
  for (const i of [0, 1, 10, 14, 15].filter((i) => b.segs[i] && !b.segs[i].gone).slice(0, 2)) for (let k = 0; k < 16; k++) rip.push({ at: b.t + 0.6 + k * 0.1, i, k: 0, sp: dir * (k - 7.5) * 2.4 });
  for (const i of [4, 5]) if (!b.segs[i]?.gone) for (let k = 0; k < 3; k++) rip.push({ at: b.t + 1.7 + k * 0.12, i, k });
}
export function bossStep(dt: number, rdt: number) {
  const b = G.boss!;
  b.t += dt;
  /* every 11 seconds it lunges in close */
  const cyc = b.t % 11,
    /* (not a military boss: lunging in, its outer guns went off the edges of the screen, out of reach) */
    lunge = b.phase === 'fight' && cyc > 8 && cyc < 9.8 && !b.def.mil ? 1 : 0;
  b.lg += (lunge - b.lg) * Math.min(1, dt * 1.6);
  /* (a boss's own size, sz, doesn't bring it closer: only Prime and Omega growth does) */
  const want = (60 + Math.sin(b.t * 0.5) * (b.kind === 'stormcrow' || b.kind === 'leviathan' ? 2 : 10) - b.lg * 26) * b.def.dist * ((b.S || 1) / (b.def.sz ?? 1)) * (b.kind === 'leviathan' ? 1.6 : 1) * (b.kind === 'stormcrow' && b.mid ? strafe(b) : 1);
  const open = inOpen(),
    jet0 = b.kind === 'stormcrow';
  if (open) {
    /* fought in the open: it holds its ground (moveBoss, below) and starts once you've flown out to it */
    if (b.phase === 'in' && open.ph === 'fight') begin(b);
  } else if (b.phase === 'in') {
    /* (the Storm Crow's first attack: it comes thundering over you from behind, then turns on you) */
    const over = jet0 && b.mid;
    if (over && b.d > want + 1) b.d = -45;
    b.d = over ? Math.min(want, b.d + 95 * dt) : Math.max(want, b.d - 45 * dt);
    if (over ? b.d >= want - 0.5 : b.d <= want + 0.5) {
      b.phase = 'fight';
      b.t = 0;
      popText(W / 2, H * 0.24, 'Shoot the armour blocks', look.col, 2.6);
      popText(W / 2, H * 0.24 + 22, 'then hit the core when it opens', look.core, 2.6);
    }
  } else if (b.phase !== 'flee') b.d += (want - b.d) * Math.min(1, dt * 2);
  if (!open) b.z = G.z + b.d;
  if (!open && b.def.mil === 'ground' && b.phase !== 'die') crushAhead(b);
  /* bosses ride above the centre line so their lower armour stays clear of your cannons; a ground boss drives
     along the ground instead, swerving gently, its body level and bouncing a little on its suspension */
  const ground = b.def.mil === 'ground',
    jet = b.kind === 'stormcrow',
    sea = b.kind === 'leviathan',
    /* the Storm Crow hovers in place, only drifting a little as it holds its height; the Leviathan holds its place
       across the track (a new one each time it comes back up), drifting slowly */
    ox = ground
      ? Math.sin(b.t * 0.45) * 9
      : jet
        ? b.mid ? Math.sin(b.t * 0.95) * 15 : Math.sin(b.t * 0.3) * 2.5
        : sea
          ? (b.lox ?? 0) + Math.sin(b.t * 0.21) * 4
          : Math.sin(b.t * 0.7) * 7,
    oy0 = ground
      ? groundAt(b.z) + ((b.def.base || 0) - 0.3) * (b.S || 1)
      : 7 * b.def.dist * (b.S || 1) + (sea ? 6 * ((b.S || 1) - 1) : 0) + Math.sin(b.t * 1.1) * (jet ? 0.8 : sea ? 0.6 : 3);
  /* a flying boss in a crevasse climbs as high as it must for its whole outline to clear the walls, easing up
     before it reaches them and back down once it's out in the open */
  if (AIR_HULL[b.kind] && !open) {
    const need = airHeight(b, ox, oy0) - oy0;
    b.lift = (b.lift ?? need) + (need - (b.lift ?? need)) * Math.min(1, dt * (need > (b.lift ?? 0) ? 3 : 0.8));
  }
  let oy = (sea ? levHeight(b, dt, oy0) : oy0) + (b.lift ?? 0) - (b.sink ?? 0) * (b.S || 1);
  /* the Leviathan over land, whatever it's doing (hovering, falling, settling on its treads, dying), never sinks
     into the ground: its belly stays above it */
  if (sea && !levLake(b)) {
    const floor = groundAt(b.z) + LEV_BELLY * (b.S || 1);
    if (oy < floor) {
      oy = floor;
      if (b.crip && (b.cy ?? floor) < floor) b.cy = floor;
      if (b.cvy && b.cvy < 0 && b.crip === 'fall') b.cvy = 0;
    }
  }
  /* a ground boss turns into its swerve, showing you its flanks */
  if (ground && !open) b.yaw = Math.max(-0.4, Math.min(0.4, ((ox - b.ox) / Math.max(dt, 1e-3)) * 0.09));
  /* the jet flies in with its nozzles pointing back, turning them down toward the ground as it slows into its
     hover; then it holds them there, trimming a touch */
  if (jet && !open) {
    b.yaw = b.mid && b.phase === 'in' ? Math.PI : Math.sin(b.t * 0.21) * 0.05 + (b.mid ? Math.PI * Math.pow(1 - Math.min(1, b.t / 1.1), 2) : 0);
    const goal = b.phase === 'in' ? Math.max(0, Math.min(1, (b.d - want) / 70)) : Math.sin(b.t * 0.4) * 0.05;
    b.noz = b.noz == null ? goal : b.noz + (goal - b.noz) * Math.min(1, dt * 2.5);
  }
  /* the Leviathan turns slowly from one broadside to the other, so each side's batteries come round to you */
  if (sea && !open && b.dv !== 'down' && b.dv !== 'rise') b.yaw = Math.sin(b.t * 0.2) * (b.crip && !b.wet ? 0.35 : 0.7);
  b.bank = ground || (open && b.at)
    ? 0
    : Math.max(-0.35, Math.min(0.35, ((ox - b.ox) / Math.max(dt, 1e-3)) * (jet ? 0.02 : sea ? 0.008 : 0.04)));
  /* (out in the open it stays exactly where it was until moveBoss sets it down: anything it fires, or starts a beam from, on the way there
     must come from where it really is) */
  if (!open || !b.at) {
    b.ox = ox;
    b.oy = oy;
  }
  if (open) {
    moveBoss(b, oy, dt);
    if (b.phase === 'fight' && b.kind === 'bastion') {
      bastionAllies(b, open, dt);
      bastionAim(b, open, dt);
      bastionBrace(b, dt);
    }
    if (b.phase === 'fight' && b.kind === 'maw') gunshipAim(b, open, dt);
    if (b.phase === 'fight' && b.kind === 'gyre') gyreAim(b, open, dt);
    if (b.phase === 'fight' && b.kind === 'vesper') vesperAim(b, open, dt);
    if (b.phase === 'fight' && b.kind === 'nightfall') nightAim(b, open, dt);
    if (b.phase === 'fight' && b.kind === 'matriarch') matronAim(b, open, dt);
    if (b.phase === 'fight' && b.kind === 'stormcrow') crowAim(b, open, dt);
    if (b.kind === 'stormcrow') crowFlares(b, dt);
    if (b.phase === 'fight' && b.kind === 'widow') spiderAim(b, open, dt);
    if (b.phase === 'fight' && b.kind === 'reaper') reaperAim(b, open, dt);
    if (b.phase === 'fight' && b.kind === 'hydra') hydraAim(b, open, dt);
    if (b.phase === 'fight' && b.kind === 'kraken') krakenAim(b, open, dt);
    if (b.phase === 'fight' && b.kind === 'warmachine') warAim(b, open, dt);
    if (b.phase === 'fight' && b.kind === 'icebreaker') iceAim(b, dt);
    /* dev only: ?boss=icebreaker&film=1 (or stormcrow) goes straight to the film after it */
    if (import.meta.env.DEV && b.phase === 'fight' && b.t > 2 && !b.mid && (b.kind === 'icebreaker' || b.kind === 'stormcrow' || b.kind === 'nightfall' || b.kind === 'leviathan' || (b.kind === 'kraken' && location.search.includes('film=sink'))) && new URLSearchParams(location.search.replace(/\?/g, '&')).get('film')) return beaten(b);
    if (b.phase === 'fight' && b.kind === 'whiteout') whiteAim(b, dt);
    if (b.kind === 'hivequeen') {
      queenThrow(b);
      queenAim(b, dt);
    }
    if (b.phase === 'fight' && b.kind === 'ironclad') {
      ironAim(b, open, dt);
      ironMissile(b, dt);
    }
  }
  /* the Juggernaut's main turret sweeps slowly from side to side, and every so often swings round to track you
     for a few seconds; whenever its rail cannon charges it turns onto you, fast */
  if (b.kind === 'juggernaut') {
    b.trk = (b.trk ?? 6) - dt;
    if (b.trk < -3.5) b.trk = 5 + Math.random() * 5;
    const onYou = !!b.chg || !!b.rec || b.trk < 0,
      want = onYou ? jugTurretAim(b) : Math.sin(b.t * 0.35) * 0.9,
      sp = (b.chg ? 4 : onYou ? 2.2 : 1) * dt,
      ty = b.ty ?? 0;
    b.ty = wrap(ty + Math.max(-sp, Math.min(sp, wrap(want - ty))));
    /* each corner turret turns on its own: just before it fires it swings round onto you, and the rest of the
       time it watches its own arc at its own pace */
    for (const g of b.segs) {
      if (g.gone || g.i === 4 || g.i === 5 || isTread(g.i)) continue;
      if (g.i >= 6) {
        /* a missile launcher on the turret roof: swivels onto you and raises its box when about to fire,
           otherwise looks out over its own side of the turret at its own pace */
        const on = (g.lock ?? 0) > b.t,
          s = g.i === 6 ? -1 : 1,
          aim = on ? jugAimFrom(b, jugLauncherAt(b, g.i)) : (b.ty ?? 0) + s * 0.4 + 0.35 * Math.sin(b.t * (0.5 + s * 0.08) + g.i),
          lsp = (on ? 4.6 : 1.4) * dt,
          ly = g.yw ?? aim;
        g.yw = wrap(ly + Math.max(-lsp, Math.min(lsp, wrap(aim - ly))));
        g.el = (g.el ?? 0) + ((on ? 1 : 0) - (g.el ?? 0)) * Math.min(1, dt * 3);
        continue;
      }
      const on = (g.lock ?? 0) > b.t,
        aim = on ? jugAim(b, g.i) : jugIdle(b, g.i),
        tsp = (on ? 4.4 : 1.1 + g.i * 0.15) * dt,
        y = g.yw ?? aim;
      g.yw = wrap(y + Math.max(-tsp, Math.min(tsp, wrap(aim - y))));
    }
  }
  if (sea && b.phase === 'fight') levTick(b, dt);
  /* breaking off: it banks round until its tail is toward you, turns its nozzles back, and climbs away into
     the distance, faster and faster */
  if (b.phase === 'flee' && ground) {
    /* a tank breaking off swings round and drives away down the range, flattening whatever is in its way */
    const ft = (b.ft = (b.ft ?? 0) + dt),
      s = b.fside ?? 1,
      turn = Math.min(1, ft / 2.4),
      e = turn * turn * (3 - 2 * turn);
    b.yaw = s * Math.PI * e;
    const go = Math.max(0, ft - 1.2);
    b.d += go * go * 40 * dt;
    b.ox += s * Math.sin(e * Math.PI) * 5;
    if (ft > 7 || gone(b)) G.boss = null;
    else if (ft > 2) G.arena = Math.max(0, G.arena - dt * 0.5);
    return;
  }
  if (b.phase === 'flee') {
    const ft = (b.ft = (b.ft ?? 0) + dt),
      s = b.fside ?? 1,
      turn = Math.min(1, ft / 1.8),
      e = turn * turn * (3 - 2 * turn);
    b.yaw = s * Math.PI * e;
    b.bank = s * Math.sin(e * Math.PI) * 0.7;
    b.noz = Math.min(1, ft / 1.5);
    const go = Math.max(0, ft - 0.9);
    b.d += go * go * 70 * dt;
    b.oy += go * go * 1.6;
    b.ox += s * Math.min(1, ft) * 6;
    if (ft > 6 || gone(b)) G.boss = null;
    else if (ft > 2) G.arena = Math.max(0, G.arena - dt * 0.5);
    return;
  }
  G.arena += (0.35 - G.arena) * Math.min(1, rdt * 1.5);
  if (!b.mid || b.phase === 'fight') stepList(b, dt);
  b.rot += dt * 0.12;
  b.rot2 -= dt * 0.35;
  b.tip = (b.tip || 0) - rdt;
  for (const g of [...b.segs, b.core] as Target[]) {
    /* (armoured: whatever hit it since the last frame, only a share of that gets through) */
    if (warded(g)) {
      const s = g as BossSeg,
        full = (s.full ??= s.hp),
        was = s.last ?? full;
      s.hp = s.last = Math.max(full * WORN, was - Math.max(0, was - s.hp) * ARMOURED);
    }
    g.hit = Math.max(0, g.hit - dt);
    g.fl = Math.max(0, (g.fl || 0) - rdt);
    g.flc = (g.flc || 0) - rdt;
  }
  /* the first, mid-sector attack: it presses harder as it weakens, calls in fighters once a quarter of its strength has gone (or after 12
     seconds), more at half, and once three quarters of its strength has gone (or the open stretch is running out) it breaks off, to come back
     at the end of the sector */
  if (b.phase === 'fight' && b.mid) {
    const left = (b.segs.reduce((s, g) => s + (g.gone ? 0 : g.hp + (g.more ?? 0)), 0) + b.core.hp) / b.total;
    b.rage = 1 - left;
    if ((left < 0.75 || b.t > 12) && !b.raged) {
      b.raged = 1;
      popText(W / 2, H * 0.2, look.name + ' is enraged!', look.core, 2.2);
      announce(`${look.name} is enraged: it fires faster, and has called in fighters.`);
      tone(110, 440, 0.7, 'sawtooth', 0.07);
      spawnWave({ z: G.z, type: 'raider', offs: [[-7, 3], [0, 4.5], [7, 3]], boss: 1 });
    }
    /* a second flight once it's well worn down */
    if (left < 0.5 && b.raged === 1) {
      b.raged = 2;
      spawnWave({ z: G.z, type: 'raider', offs: [[-10, 3], [-3.5, 5], [3.5, 5], [10, 3]], boss: 1, fierce: 1 });
    }
    if (left < 0.25 || (G.L.mid && G.z > G.L.mid.end - G.v * 2.5)) breakAway(b);
  }
  /* the Storm Crow calls in squadrons of fighters, head-on down the track: more of them, more often and quicker
     to fire in its second battle */
  if (b.phase === 'fight' && b.kind === 'stormcrow' && !open) {
    if (b.mid) strafing(b, dt);
    b.sqT = (b.sqT ?? (b.back ? 4 : 7)) - dt;
    /* (never with a squadron's worth still on you: they used to pile up without end, soaking up every shot) */
    if (b.sqT <= 0 && G.en.filter((e) => e.type === 'raider' && !e.gone).length < 5) {
      b.sqT = b.back ? 10 + Math.random() * 4 : 11 + Math.random() * 6;
      const n = b.back ? 4 + (Math.random() < 0.5 ? 1 : 0) : 3;
      spawnWave({
        z: G.z,
        type: 'raider',
        offs: Array.from({ length: n }, (_, i): [number, number] => [(i - (n - 1) / 2) * 7, 2 + (i % 2) * 1.2]),
        boss: 1,
        ...(b.back ? { fierce: 1 as const } : {}),
      });
    }
  }
  if (b.phase === 'fight') {
    /* (the Bastion's knees aren't weapons) */
    const alive = b.segs.filter((g) => !g.gone && !(b.kind === 'bastion' && isKnee(g.i)) && !(b.kind === 'gyre' && isGLeg(g.i)) && !isWheel(b, g.i) && !(b.kind === 'warmachine' && isEar(g.i))),
      bare = !alive.length,
      /* (with no weapons left its core stays open for good, whatever it's doing) */
      /* (its core stays open for less of the time from the fourth sector) */
      w = (bare || levLast(b) || (isArk(b) ? !!b.hot : b.kind !== 'kraken' && b.kind !== 'warmachine' && b.t % 5.5 > (G.sector > 3 ? 3 : 2.5))) && !(b.kind === 'kraken' && !b.dr) && !((b.kind === 'juggernaut' || b.kind === 'icebreaker') && !bare) && !(b.kind === 'leviathan' && ((b.dv && b.dv !== 'up') || !levLast(b))) && !((b.kind === 'widow' || b.kind === 'gyre') && b.crip !== 'down') && !(b.kind === 'hydra' && splitLeft()) && (bare || (!b.ret && b.ram !== 'go')) && !(b.kind === 'bastion' && (b.downT == null || b.core.gone)) ? 1 : 0;
    b.open += (w - b.open) * Math.min(1, dt * 5);
    if (w && !b.wasOpen && b.core.sx != null) {
      popText(b.core.sx, b.core.sy! - b.core.sr! - 14, 'Core exposed', look.core);
      speak('ann-45', 2, 14);
      tone(880, 1320, 0.15, 'triangle', 0.07);
    }
    b.wasOpen = w;
    /* (the Leviathan, down to its last guns) */
    if (levLast(b) && !b.lastGo && b.open > 0.3) {
      b.lastGo = 1;
      radio('copilot', 'Its reactor’s coming up out of the tower!', 'Hit it, or finish off those last guns. Either will do it!');
      announce(`${look.name} is down to its last weapons and firing faster. Its core has risen out of its tower. Destroy the core or the last weapon to finish it.`);
    }
    /* (the Leviathan holds its fire while it dives, is under and comes back up) */
    if (b.kind === 'leviathan' && b.dv && b.dv !== 'up') b.fireT = Math.max(b.fireT, 1.5);
    if (b.kind === 'maw') gunshipHarry(b, dt);
    b.fireT -= dt;
    if (b.fireT <= 0) {
      b.fireT = Math.max(1.5, 3 - G.sector * 0.13) * (0.85 + Math.random() * 0.3);
      b.fireT *= Math.pow(0.88, b.loop) * (b.kind === 'reaper' ? 0.85 : 1) * (b.back ? 0.72 : b.mid ? 0.9 - 0.4 * (b.rage ?? 0) : 1);
      const rot = b.rot * b.def.spin,
        from = (g: BossSeg) => {
          const p = segPos(g, b, 21.5);
          return bWorld(p[0], p[1], -3 + p[2], rot);
        };
      if (b.kind === 'stormcrow' && open) crowFire(b, alive, bare);
      else if (b.kind === 'stormcrow') {
        /* the Storm Crow works through its weapons in turn: the rocket pods ripple all seven tubes, the inner pair
           and then the outer; the artillery turrets lob a barrage of shells high over that brackets you; the cannon
           pods strafe a burst that sweeps across you; the missiles drop off their rails and streak in. Enraged, or
           in its second battle, the artillery joins in with every other weapon too. Stripped, it sprays its nose
           cannon, back and forth */
        const rip = (b.rip = b.rip || []),
          /* (the last four are only on the Prime) */
          has = (i: number) => !!b.segs[i] && !b.segs[i].gone,
          up = (...q: number[]) => q.filter(has),
          angry = !!(b.back || b.raged),
          barrage = (at: number, q: number) =>
            up(8, 9).forEach((i, j) => {
              for (let k = 0; k < q; k++) rip.push({ at: at + j * 0.14 + k * 0.28, i, k: k % 2, sp: (k - (q - 1) / 2) * 5 * (j ? -1 : 1) });
            });
        /* (the next weapon in turn that it still has) */
        let step = b.emit++ % 4;
        const sets = [up(4, 5, 6, 7), up(8, 9), up(0, 1, 10, 14, 15), up(2, 3, 12, 13)];
        for (let k = 0; k < 4 && !sets[step].length; k++) step = b.emit++ % 4;
        const set = sets[step];
        if (bare || !set.length)
          for (let k = 0; k < 20; k++) rip.push({ at: b.t + k * 0.08, i: -1, k: 0, sp: (k < 10 ? k - 4.5 : 14.5 - k) * 2.6 });
        else if (step === 0)
          set.forEach((i, j) => {
            for (let k = 0; k < 7; k++) rip.push({ at: b.t + (i > 5 ? 0.8 : 0) + (j % 2) * 0.05 + k * 0.1, i, k });
          });
        else if (step === 1) barrage(b.t, angry ? 7 : 5);
        else if (step === 2) {
          /* the strafe sweeps from one side to the other, the way it's swinging (and back again when enraged) */
          const dir = Math.cos(b.t * 0.55) > 0 ? 1 : -1;
          for (const i of set)
            for (let k = 0; k < (angry ? 18 : 9); k++) rip.push({ at: b.t + k * 0.09, i, k: 0, sp: dir * (k < 9 ? k - 4 : 13 - k) * 3 });
        } else
          for (let r = 0; r < (angry ? 2 : 1); r++) set.forEach((i, j) => rip.push({ at: b.t + j * 0.35 + r * 0.8, i, k: r }, { at: b.t + j * 0.35 + r * 0.8 + 0.2, i, k: r + 3 }));
        if (angry && step !== 1 && !bare) barrage(b.t + 0.5, 3);
        b.fireT *= angry ? 1.15 : 0.8;
      } else if (b.kind === 'leviathan') {
        /* in turn: the gun batteries on the side toward you swing onto you and fire flak bursts; the missile cells
           pop open and launch missiles that climb high and plunge onto you; the bow tubes fire torpedoes; the
           hangars open and launch a flight of fighters; the missile turrets on its flanks swing onto you, raise
           their boxes and ripple six missiles each */
        b.rip = b.rip || [];
        const has = (i: number) => !b.segs[i].gone,
          step = b.emit++ % 5;
        /* (at bay: the gun on its tower joins in with every attack) */
        if (levLast(b)) for (let k = 0; k < 8; k++) b.rip.push({ at: b.t + k * 0.09, i: -1, k: 0, sp: (k - 3.5) * 3 });
        if (step === 0) {
          const bat = [0, 1, 2, 3].filter((i) => has(i) && levCanAim(i, levAim(b, levPos(i))));
          bat.forEach((i, j) => {
            const at = b.t + 0.5 + j * 0.35;
            b.segs[i].lock = at + 0.9;
            for (let k = 0; k < 12; k++) b.rip!.push({ at: at + k * 0.08, i, k: k % 3 });
          });
          if (!bat.length) b.fireT *= 0.3;
        } else if (step === 1 && (has(4) || has(5)))
          [4, 5].filter(has).forEach((i, j) => {
            for (let k = 0; k < 8; k++) b.rip!.push({ at: b.t + j * 0.5 + k * 0.14, i, k, sp: (Math.random() - 0.5) * 20 });
          });
        else if (step === 2 && (has(6) || has(7)))
          /* (two salvos, the second closer in) */
          for (const r of [0, 1]) [6, 7].filter(has).forEach((i, j) => b.rip!.push({ at: b.t + r * 1.3 + j * 0.45, i, k: r, sp: (i === 6 ? -1 : 1) * (4 - r * 2.5) }));
        else if (step === 3 && (b.msE ?? 1) >= 1 && LEV_MSL.some((i) => has(i) && levMslCan(i, levAim(b, levPos(i))))) {
          LEV_MSL.filter((i) => has(i) && levMslCan(i, levAim(b, levPos(i)))).forEach((i, j) => {
            const at = b.t + 1 + j * 0.7;
            b.segs[i].lock = at + 1.1;
            for (let k = 0; k < 6; k++) b.rip!.push({ at: at + k * 0.13, i, k, sp: (k - 2.5) * 3 });
          });
        } else if (has(8) || has(9))
          [8, 9].filter(has).forEach((i, j) => {
            /* the doors open first; the fighters come out a moment later */
            b.segs[i].lock = b.t + 3.2 + j * 0.6;
            b.rip!.push({ at: b.t + 0.9 + j * 0.6, i, k: 0 });
          });
        else if (!levLast(b)) b.fireT *= 0.3;
        b.fireT *= levLast(b) ? 0.5 : 0.65;
      } else if (b.kind === 'warmachine') warFire(b, alive);
      else if (b.kind === 'juggernaut') {
        /* in turn: the corner turrets turn on you and fire tracer bursts; the mortar pods lob shells high over
           onto you; the rail cannon charges (its rails light up from the breech to the muzzle, so you see it
           coming) and fires a slug straight at you, then the other rail. Stripped, it fires the rail cannon
           every time, faster */
        b.rip = b.rip || [];
        const turrets = alive.filter((g) => g.i < 4),
          mortars = alive.filter((g) => g.i === 4 || g.i === 5),
          launchers = alive.filter((g) => g.i === 6 || g.i === 7),
          step = b.emit++ % 4,
          charge = (q: number) => {
            const c = bare ? 0.75 : 1.1;
            b.chg = c;
            for (let k = 0; k < q; k++) b.rip!.push({ at: b.t + c + k * 0.45, i: -1, k });
            tone(90, 900, c, 'sawtooth', 0.05);
          };
        if (bare) charge(3);
        else if (step === 0 && turrets.length)
          /* one turret after another swings onto you (you see it turn) and fires its burst */
          turrets.forEach((g, j) => {
            const at = b.t + 0.6 + j * 0.4;
            g.lock = at + 0.9;
            for (let k = 0; k < 6; k++) b.rip!.push({ at: at + k * 0.1, i: g.i, k: k % 2 });
          });
        else if (step === 1 && mortars.length)
          mortars.forEach((g, j) => {
            for (let k = 0; k < 4; k++) b.rip!.push({ at: b.t + j * 0.3 + k * 0.16, i: g.i, k, sp: (Math.random() - 0.5) * 22 });
          });
        else if (step === 2 && launchers.length)
          /* each launcher in turn swivels onto you, raises its box and ripples its four missiles */
          launchers.forEach((g, j) => {
            const at = b.t + 0.9 + j * 0.7;
            g.lock = at + 0.9;
            for (let k = 0; k < 4; k++) b.rip!.push({ at: at + k * 0.15, i: g.i, k, sp: (Math.random() - 0.5) * 10 });
          });
        else charge(2);
        b.fireT *= 0.8;
      } else if (b.kind === 'ironclad') ironFire(b, alive, bare);
      else if (b.kind === 'bastion') bastionFire(b, alive, bare);
      else if (b.kind === 'maw') gunshipFire(b, alive, bare);
      else if (b.kind === 'gyre') gyreFire(b, alive, bare);
      else if (b.kind === 'devourer') wormFire(b, alive, bare);
      else if (b.kind === 'icebreaker') iceFire(b, alive, bare);
      else if (b.kind === 'whiteout') whiteFire(b, alive, bare);
      else if (b.kind === 'hivequeen') queenFire(b, alive, bare);
      else if (b.kind === 'vesper') vesperFire(b, alive, bare);
      else if (b.kind === 'nightfall') nightFire(b, alive, bare);
      else if (b.kind === 'matriarch') matronFire(b, alive, bare);
      else if (b.kind === 'reaper') reaperFire(b, alive, bare);
      else if (b.kind === 'hydra') hydraFire(b, alive, bare);
      else if (b.kind === 'kraken') krakenFire(b, alive);
      else if (b.kind === 'widow') spiderFire(b, alive, bare);
      else if (bare) {
        const c = bWorld(0, 0, -4, 0);
        for (const sp of [-6, 0, 6]) shootAt(c, sp, 2.8, 2.5);
      } else {
        const g = alive[Math.floor(Math.random() * alive.length)],
          m = from(g);
        shootAt(m, 0, 2.7, 4);
        if (G.sector > 2) shootAt(m, (Math.random() - 0.5) * 8, 3, 4);
      }
    }
    /* a military boss's weapons going off in a ripple */
    if (b.rip?.length) {
      const due = b.rip.filter((q) => q.at <= b.t);
      b.rip = b.rip.filter((q) => q.at > b.t);
      for (const q of due) {
        const g = q.i >= 0 ? b.segs[q.i] : null;
        if (g?.gone) continue;
        if (b.kind === 'stormcrow' && open && !bears(b, q.i)) continue;
        /* a Leviathan hangar launching: a flight of fighters comes out of it */
        if (b.kind === 'leviathan' && LEV_FANS.includes(q.i)) {
          levFling(g!);
          continue;
        }
        if (b.kind === 'leviathan' && (q.i === 8 || q.i === 9)) {
          levFighters(b, q.i === 8 ? -1 : 1, 2);
          g!.mf = 0.12;
          continue;
        }
        /* (the Bastion's shoulders: the next chamber round comes up to the open bay) */
        if (b.kind === 'bastion' && isDrum(q.i)) {
          if ((g!.door ?? 0) < 0.5) {
            q.k = (g!.chm ?? 0) % 6;
            g!.chm = (g!.chm ?? 0) + 1;
            tone(900, 500, 0.05, 'square', 0.025);
          }
        }
        /* (a missile from one of the Maw's boxes chases you: one a box each time, two for Prime) */
        const chase = (isArk(b) && arkChase(b, q.i, q.k)) || (b.kind === 'vesper' && [6, 7, 9, 10].includes(q.i) && q.k === 0) || b.kind === 'maw' && isBox(q.i) && q.k < (b.loop ? 2 : 1) || ((b.kind === 'bastion' ? q.i > 0 && q.i < 5 : b.kind === 'reaper' ? q.i === 2 || q.i === 3 : b.kind === 'kraken' ? q.i === 8 : b.kind === 'gyre' ? q.i === 6 || q.i === 7 : b.kind === 'vesper' ? isVPod(q.i) : b.kind === 'stormcrow' ? !!open && isCBox(q.i) : b.kind === 'hydra' && (q.i === 4 || q.i === 5)) && q.k < (b.kind === 'bastion' ? 9 : b.loop ? 2 : 1)),
          gat = (isArk(b) && arkGat(b, q.i)) || (b.kind === 'whiteout' && q.i > 1 && q.i < 4) || (b.kind === 'hivequeen' && (q.i === -1 || q.i === 2 || q.i === 3 || q.i > 9)) || (b.kind === 'warmachine' && (!q.i || isKneeGun(q.i))) || (b.kind === 'bastion' && q.i > 4) || (b.kind === 'gyre' && isGat(q.i)) || (b.kind === 'widow' && isLeg(q.i)) || (b.kind === 'vesper' && isVGun(q.i)) || (b.kind === 'stormcrow' && !!open && (q.i < 0 || isCGat(q.i))),
          w = milShot(b, q.i, q.k),
          at = bWorld(w.p[0], w.p[1], w.p[2], 0);
        if (w.how === 'rocket')
          /* a rocket leaves its tube (which stays empty until the pod reloads) in a burst of smoke, climbing
             before it arcs down onto you */
        {
          shootAt(at, chase ? 0 : (q.sp ?? (Math.random() - 0.5) * 18), w.T ?? 3.3, chase ? 0.4 : 3, { rk: true, arc: w.arc ?? 3 });
          if (chase && open) G.bul[G.bul.length - 1].due = aimYou(at, 0, w.T ?? 3.3, 0).T;
          /* (the Bastion's grenades: heat seekers) */
          if (b.kind === 'bastion' && chase) Object.assign(G.bul[G.bul.length - 1], q.i > 2 ? { gr: 1, hm: 1 } : { hm: 1 });
        }
        /* a missile: fast and nearly straight */
        else if (w.how === 'missile') shootAt(at, q.sp ?? 0, 1.9, 1, { rk: true, arc: 0.6 });
        else if (w.how === 'rail') {
          /* a slug, very fast and dead on where you are: dodge as the rails flash */
          shootAt(at, 0, 0.9, 0.15, { tr: true, rl: true });
          b.rec = 0.35;
          if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.2);
        }
        else if (gat) {
          /* a Gatling gun: a fast, unbroken stream */
          shootAt(at, q.sp ?? 0, 1.35, 0.5, { tr: true, quiet: true });
          const shot = G.bul[G.bul.length - 1];
          shot.gt = 1;
          /* (it leads you, so as you fly past it could go out behind the gun: that one's never fired) */
          if (b.kind === 'stormcrow' && !pointed(b, q.i, shot.vx, shot.vz)) {
            G.bul.pop();
            continue;
          }
          if (q.k % 2 === 0) tone(190, 70, 0.05, 'square', 0.03);
        } else shootAt(at, q.sp ?? 0, 1.6, 0.8, { tr: true });
        if (b.kind === 'whiteout') whiteShot(q, G.bul[G.bul.length - 1]);
        if (b.kind === 'hivequeen') queenShot(q, G.bul[G.bul.length - 1]);
        if (g) {
          g.mf = 0.12;
          g.mk = q.k;
          if (w.how !== 'tracer') {
            g.empty = (g.empty ?? 0) | (1 << q.k);
            g.reload = w.how === 'missile' ? 3.5 : 2.2;
            (b.smk = b.smk || []).push({ p: [w.p[0], w.p[1], w.p[2] - 1.5], t: 0 });
          }
        }
      }
    }
    if (b.chg) b.chg = Math.max(0, b.chg - dt);
    if (b.rec) b.rec = Math.max(0, b.rec - dt);
    for (const g of b.segs) {
      if (g.mf) g.mf = Math.max(0, g.mf - dt);
      /* an emptied pod reloads all its tubes a moment after its last rocket */
      if (g.reload != null && (g.reload -= dt) <= 0) {
        g.reload = undefined;
        g.empty = 0;
      }
    }
    if (b.smk) {
      for (const s of b.smk) s.t += dt;
      b.smk = b.smk.filter((s) => s.t < 1.6);
    }
    /* dart ships launch once half the armour is gone */
    /* (in the open, planes come from the start and keep coming until it's destroyed) */
    /* (none once the Kraken is down: its drone is the one to go after) */
    if ((open || alive.length <= Math.ceil((b.def.n * 2) / 3)) && !(b.kind === 'kraken' && b.crip) && b.kind !== 'matriarch') b.minT -= b.kind === 'whiteout' ? dt * 0.6 : dt;
    if (b.minT <= 0) {
      b.minT = Math.max(6.5, 11 - G.sector * 0.45);
      if (open) {
        b.minT = (b.loop ? 8 : 10) + Math.random() * 4;
        if (G.en.filter((e) => e.ap && !e.gone).length < (b.kind === 'warmachine' ? 1 : b.loop ? 5 : 4)) {
          flyIn(b.kind === 'warmachine' ? 2 : b.loop ? 3 : 2);
          announce('Enemy planes are flying in to circle it.');
        }
      } else
        for (const s of [-1, 1])
        G.en.push({
          type: 'imp',
          z: b.z - 4,
          ox: b.ox + s * 30,
          oy: b.oy,
          bx: b.ox + s * 30,
          by: b.oy,
          hp: 1,
          t: Math.random() * 6,
          ph: 0,
          fire: 99,
          hold: 0,
          life: 0,
          hit: 0,
        });
    }
  } else if (b.phase === 'die' && b.cloud != null) {
    planesFall(rdt);
    /* (the Bastion has gone: a small mushroom cloud climbs from where it fell, while the Guard flies on unharmed) */
    const was = b.cloud;
    b.cloud += rdt;
    G.bul = [];
    if (was < 0.1 && b.cloud >= 0.1) {
      crunch(0.7, 2.2, 320);
      tone(70, 26, 2.2, 'sine', 0.3);
      if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.35);
    }
    if (b.cloud > CLOUD_T) won();
  } else if (b.phase === 'die') {
    /* a chain of explosions, spaced so there are never more than 3 flashes a second */
    b.dieT -= rdt;
    planesFall(rdt);
    /* (the Icebreaker: a few blasts, and then the film of it going through the ice) */
    if (b.kind === 'icebreaker' && b.dieT < 1.4 && G.af && !G.dfOnly) return startIceFilm(won);
    b.nextBoom -= rdt;
    const sinking = founders(b);
    /* (the Leviathan, in the story: a carrier takes the key off its deck as it goes) */
    if (sinking && b.dieT < SINKS - 1 && G.af && !G.dfOnly && !G.endless && isOcean(G.sector))
      return startSnatchFilm((t) => {
        b.dieT = Math.max(0.05, SINKS - t);
        founder(b);
      }, won);
    if (sinking) founder(b);
    if (b.kind !== 'bastion') b.open = Math.min(1, b.open + rdt * 3);
    if (b.nextBoom <= 0 && b.dieT > (sinking ? 3.4 : 0.3) && b.core.sx != null) {
      b.nextBoom = sinking ? 0.6 : 0.34;
      const a = Math.random() * 6.283,
        d = Math.random() * b.core.sr! * 3.2;
      /* (the worm bleeds: it doesn't blow up) */
      if (b.wm) gout(b.wm);
      else if (bossBleeds(b)) bossGout(b);
      else boom(
        b.core.sx + Math.cos(a) * d,
        b.core.sy! + Math.sin(a) * d,
        40,
        [look.col, look.core, '#ff9a2e'][Math.floor(Math.random() * 3)],
        true,
      );
      if (!b.wm && !bossBleeds(b)) crunch(0.3, 0.6, 900);
    }
    if (b.dieT <= 0) {
      if (sinking) {
        announce(`The lagoon closes over ${look.name}.`);
        won();
        return;
      }
      if (b.core.sx != null && !b.wm && !bossBleeds(b)) {
        boom(b.core.sx, b.core.sy!, 60, look.core, true);
        boom(b.core.sx, b.core.sy!, 60, look.col, true);
        G.fx.push({ k: 'ring', x: b.core.sx, y: b.core.sy!, r: 30, gr: 900, col: look.core, t: 0, life: 0.7 });
      }
      crunch(0.5, 1.2, 600);
      tone(80, 25, 1.2, 'sine', 0.35);
      if (open && b.kind === 'bastion') {
        b.cloud = 0;
        announce('A small mushroom cloud climbs from where it fell.');
        return;
      }
      won();
    }
  }
}

/** the "imboring" cheat: jump to this sector's boss */
export function skipToBoss() {
  if (mode !== 'play' || G.boss) return;
  /* (out of a hidden path, or off a dogfight, first) */
  if (G.af) airOff();
  if (G.cave) {
    G.cave = null;
    G.z = 0;
  }
  G.z = Math.max(G.z, G.L.len);
  G.wi = G.L.waves.length;
  G.en = G.en.filter((e) => e.type === 'pu');
  G.bul = [];
  if (G.tr) G.tr.cheat = true;
  popText(W / 2, H * 0.3, 'Fine. Boss time.', P()[0]);
  tone(300, 900, 0.3, 'square', 0.06);
}

/** a boss's first, mid-sector attack is over: it turns and runs, to come back at the end of the sector */
function breakAway(b: Boss) {
  b.phase = 'flee';
  b.ft = 0;
  b.fside = b.ox < 0 ? -1 : 1;
  b.rip = [];
  b.open = 0;
  G.midDone = 1;
  mark('midOver');
  popText(W / 2, H * 0.2, look.name + ' breaks off!', look.col, 2.4);
  popText(W / 2, H * 0.2 + 22, 'It will be back', look.core, 2.4);
  announce(
    `${look.name} is breaking off and ${b.def.mil === 'ground' ? 'driving' : 'flying'} away. It will be back at the end of the sector.`,
  );
  tone(520, 260, 0.5, 'sawtooth', 0.05);
}

/** one of the Juggernaut's tracks is broken: it's slower for each, and with all four gone it's stuck where it stands */
function treadOff(b: Boss) {
  const left = b.segs.filter((s) => isWheel(b, s.i) && !s.gone).length;
  popText(W / 2, H * 0.24, left ? 'Track broken: it’s slowing down' : 'It’s stuck!', look.core, 2);
  announce(left ? `Track broken. ${look.name} is slower and turns wide. ${left} left.` : `Its last track is broken. ${look.name} can’t move.`);
  if (!left) radio('copilot', 'It’s stuck! It can’t move!', 'But those guns still work. Finish it off.');
  tone(150, 45, 0.8, 'sawtooth', 0.1);
}

/** an armour block or the core was destroyed */
export function bossHit(o: Target) {
  const b = G.boss!;
  if (o.seg) {
    const g = o as BossSeg,
      got = 500;
    /* (a leg's lower joints: broken, but the leg's still on) */
    if (b.kind === 'widow' && jointOff(g)) return;
    G.score += got;
    const kinds = [
      'rapid',
      'shield',
      'spread',
      'nova',
      'rapid',
      'shield',
      'spread',
      'rapid',
      'nova',
      'shield',
    ] as const;
    if (inOpen()) {
      const p = b.def.pos!(g.i, b);
      if (b.kind === 'widow' && isLeg(g.i)) legOff(b, g.i);
      if (b.kind === 'hydra' && isHead(g.i)) headOff(b, g.i);
      leave(kinds[g.i % 10], bWorld(p[0], p[1] + 4, p[2], 0));
    } else G.en.push(makePu(b.z - 2, b.ox + Math.cos(g.a) * 18, b.oy + Math.sin(g.a) * 12, kinds[g.i % 10]));
    if (b.kind === 'devourer' && b.wm) burstRing(b.wm, g.i);
    else if (bossBleeds(b)) partOff(b, g.i);
    else boom(o.sx!, o.sy!, 48, look.col, true);
    popText(o.sx!, o.sy! - 30, '+' + got, '#fff3e6');
    crunch(0.35, 0.7, 800);
    tone(120, 40, 0.4, 'sine', 0.2);
    if (b.kind === 'warmachine' && isEar(g.i)) return earOff(b, g.i);
    const left = b.kind === 'bastion' ? bastionGuns(b) : b.segs.filter((s) => !s.gone && !isWheel(b, s.i)).length;
    if (b.mid) mark('midGun');
    if (isWheel(b, g.i)) mark('tread');
    if (b.kind === 'matriarch' && g.i >= 7) mark('jaw');
    if (isWheel(b, g.i)) return treadOff(b);
    if (b.kind === 'leviathan' && b.crip) {
      const n = levArms(b);
      if (n) return announce(`Weapon down. ${n} left.`);
      if (LEV_FANS.includes(g.i)) return;
      if (b.phase !== 'fight') return;
      radio('copilot', 'That was its last gun!', 'The reactor’s going up. It’s finished!');
      announce(`${look.name}'s last weapon is down, and its reactor is blowing. It is finished.`);
      return beaten(b);
    }
    if (b.kind === 'bastion' && isKnee(g.i)) return bastionFall(b, g.i);
    if (b.kind === 'widow' && isLeg(g.i) && !b.crip) return legCheck(b);
    if (b.kind === 'gyre' && isGLeg(g.i) && !b.crip) return gyreLeg(b);
    if (b.kind === 'gyre' && isGat(g.i)) gyreGun(b);
    if (b.kind === 'hydra' && isHead(g.i)) return;
    if (b.kind === 'kraken' && isArm(g.i)) return armOff(b);
    /* (the Bastion: that was its last weapon, and its reactor has already gone; or it's still on its feet) */
    if (b.kind === 'bastion' && !left) {
      if (b.core.gone) return beaten(b);
      if (b.downT == null) return announce('Its last weapon is down. Now break one of its knees to bring it down.');
    }
    announce(left ? `${inOpen() ? 'Weapon' : 'Armour block'} down. ${left} left.` : 'Armour stripped. The core is open for good.');
    return;
  }
  /* (it never dies in its first attack: with its core nearly gone it breaks off) */
  if (b.mid) {
    b.core.gone = undefined;
    b.core.hp = 1;
    if (b.phase === 'fight') breakAway(b);
    return;
  }
  const got = 3000 * G.sector;
  G.score += got;
  popText(o.sx!, o.sy! - 60, '+' + got, look.core);
  if (b.kind === 'bastion' && bastionGuns(b)) return bastionDead(b);
  if (b.kind === 'leviathan' && b.phase !== 'fight') return;
  beaten(b);
}
/** the Leviathan, beaten over water, goes down with all hands: how long that takes */
const SINKS = 6.5,
  founders = (b: Boss) => b.kind === 'leviathan' && levLake(b);
function founder(b: Boss) {
  const t = Math.max(0, SINKS - b.dieT),
    k = ease(Math.min(1, t / (SINKS - 0.7))),
    was = b.sunk ?? 0;
  b.sunk = t;
  /* stern first, bow rising, leaning a little, until the water closes over it */
  b.sink = Math.max(b.sink ?? 0, DEEP * 1.7 * k * k);
  b.pitch = (b.pitch ?? 0) + (0.34 * Math.min(1, t / 3) - (b.pitch ?? 0)) * 0.04;
  b.roll = 0.16 * ease(Math.min(1, t / 4));
  [48, 30, 8, -16, -40].forEach((z, i) => {
    const at = 0.8 + i * 1.05;
    if (was < at && t >= at) {
      levSplash(b, z, 0.6);
      tone(120 - i * 14, 40, 0.9, 'sine', 0.09);
    }
  });
}
/** nothing left to fight with: it's finished */
function beaten(b: Boss) {
  b.phase = 'die';
  /* (its name, and how to fight it) */
  tooLate(/(dead ahead|is back)!$|^Guard Vector One, .*!$/);
  buzz('boss');
  T.boss(b.kind, b.loop);
  if (b.kind === 'kraken' && b.sky && b.sky.hit == null && guideFor(b) - b.sky.t >= 3) mark('drone');
  T.score();
  b.dieT = b.kind === 'bastion' ? 1 : b.kind === 'nightfall' ? 7 : b.kind === 'devourer' ? WORM_DIES : founders(b) ? SINKS : bossBleeds(b) ? 3.4 : 2.2;
  b.nextBoom = 0;
  if (b.wm) bleedOut();
  else if (bossBleeds(b)) bossBleedOut(b);
  G.bul = [];
  if (b.kind === 'warmachine') radio('base', 'It got a signal out. Straight up.', 'Nightfall is charging again. You’ll have to go up there and finish it.');
  if (b.kind === 'stormcrow' && !b.mid) radio('base', 'It was a distraction! A carrier’s hit the base. They’ve got the firing key!', 'If that reaches their hive and comes back armed, Nightfall can burn any city back home.');
  if (b.kind === 'widow' && telling(9)) radio('base', 'That wasn’t it dying. That was a signal.', 'And something huge, out in deep space, just answered.', 'story');
  if (b.kind === 'icebreaker') radio('copilot', 'It’s going through the ice! It’s all going!', 'Hold on! We’re going down with it!');
  if (b.kind === 'whiteout') radio('copilot', 'It’s gone. And look up there! Stars!', 'That’s the way out, and the carrier’s already through it. Go!');
  if (b.kind === 'hivequeen') radio('copilot', 'She’s down! Now get us off this planet!', 'The key’s already back home. It’s a long way, so let’s move!');
  if (b.kind === 'devourer') radio('copilot', 'It’s down! The carrier’s nearly out of the air!', 'Then so are we. Point us at the sky!');
  if (b.kind === 'nightfall') radio('guard', 'Direct hit! It’s breaking up! Wait. What is that behind it?', 'That’s no wreck. That’s a ship.');
  /* some bosses' weapons are yours once they're beaten */
  const won = PRIZE[b.kind];
  if (won) {
    G.sp[won] += SPEC[won].per;
    G.ssel = won;
    popText(W / 2, H * 0.3, b.loop ? `${PU[won]} ×${SPEC[won].per}` : `You've taken its weapon: ${PU[won]}!`, GUN, 3);
  }
  speak('ann-49', 2);
  announce(`${look.name} destroyed.${won ? ` You take its weapon, the ${PU[won]}: ${G.sp[won]} bursts. ${PS.letters ? 'Press F' : 'Use the Special button'} to fire.` : ''}`);
}
