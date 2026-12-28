/* Care packages: before an enemy-heavy stretch (laid out in level/generate.ts), base drops a crate by parachute
   onto the rail ahead, the way the ARMED cheat's chest comes in. It lands and slides down the track at you; shoot
   it open (3 hits, or 1 while it's still falling: a mid-air bonus), or fly into it, to get what's inside straight away, with nothing more to collect:
   - first-aid (white, with a red cross): 2 shield cells
   - ammunition (gold, stencilled AMMO): your cannon's shots refilled and half again, or Mk II cannons if you
     only have the Mk I
   Which one comes is picked as it drops, more likely first-aid when your shield is low. Miss it and it slides
   past you. Where there's a roof overhead (a tunnel, a hall, underground) it can't come by parachute: a hatch
   opens in the floor ahead and the crate rises out of it on a scissor lift, and waits there for you to pass.
   Roadside crates are the same two kinds standing on the ground off to the left or right of the rail, wherever
   the sky is open, at random through every level; and all through a boss fight one comes along every few
   seconds (sooner when your ammo runs low), so you never run dry against a boss. Shoot them open as they go by.
   Out in the open (a dogfight, or a boss fought there) there's no track to bring them to you, so health or ammo
   floats ahead of you as a small coin, off to one side, for a while: one shot takes it, or fly into it.
   The ARMED cheat's ammo chest floats there the same way (as a chest), and is yours if you reach it, too.
   (Drawing: render/support.ts.) */
import { magazine, maxShield } from './upgrades';
import { AID_COL, CHEST_FALL, H, TIER, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { boom, popText } from '../render/fx';
import { G, mode } from '../state';
import type { Pack, V3 } from '../types';
import { radio } from '../ui/radio';
import { isArkIn, isOrbit } from '../level/orbit';
import { biomeAt, groundAt, openSky } from '../level/track';
import { crateAt, openChest, riseAt } from './special';

/** where a crate is: how far ahead of you, and its height from the rail (a roadside crate sits on the ground) */
export const packAt = (p: Pack): [number, number] =>
  p.gz != null ? [p.gz - G.z, groundAt(p.gz) + 1.1] : crateAt(p.t, p.zw);
/** a crate still coming down on its parachute (not landed, not on a lift, not by the roadside): one hit bursts it
    open in mid-air, and its target covers the crate and the canopy over it */
export const packFalling = (p: Pack) => !p.wp && p.gz == null && p.zw == null && p.t < CHEST_FALL;
/** bonus points for shooting one open in mid-air */
const MIDAIR = 150;
/** how far ahead a roadside crate appears, and how far ahead one comes in a boss fight */
const SIDE_AHEAD = 170,
  BOSS_AHEAD = 115;

/** a roadside crate at z: first aid more likely when your shield is low; in a boss fight mostly ammo */
function sideCrate(z: number, boss: boolean) {
  const aidP = boss ? (G.shield <= 2 ? 0.5 : 0.1) : G.shield <= 2 ? 0.7 : G.shield >= maxShield() ? 0.2 : 0.45,
    kind: Pack['kind'] = Math.random() < aidP ? 'aid' : 'ammo',
    side = Math.random() < 0.5 ? -1 : 1,
    /* off the rail, on the ground: further out on the open range and the lagoon, closer in a crevasse */
    x = side * (biomeAt(z) === 'canyon' || biomeAt(z) === 'road' ? 4.5 + Math.random() * 1.5 : 7 + Math.random() * 4);
  G.packs.push({ pk: 1, kind, t: 0, x, gz: z, hp: PACK_HP, hit: 0 });
}

/** you're off the rail, flying in the open */
export const flying = () => (G.af && G.af.ph !== 'offer' ? G.af : null);
/** out in the open: how long a crate hangs there, and how close you fly to take it */
const HANG = 11,
  TAKE = 10;
/** the place ahead of you a crate hangs, off to one side: between you and a boss, further off in a dogfight */
function ahead(side: number): V3 {
  const f = flying()!,
    s = Math.sin(f.yaw),
    c = Math.cos(f.yaw),
    d = G.boss ? 45 : 75,
    x = side * (G.boss ? 12 : 16);
  return [f.p[0] + s * d + c * x, Math.max(f.ground + 6, Math.min(f.ceil, f.p[1] + 9 + Math.tan(f.pitch) * d)), f.p[2] + c * d - s * x];
}
/** a coin (or the ammo chest) ahead of you in the open, off to the side you're heading */
function openCrate(kind: Pack['kind']) {
  const f = flying()!,
    v = f.vel ?? [0, 0, 0],
    /* (circling, you slide sideways: it goes on the side you're sliding to) */
    slide = v[0] * Math.cos(f.yaw) - v[2] * Math.sin(f.yaw),
    side = Math.abs(slide) > 4 ? (slide > 0 ? 1 : -1) : Math.random() < 0.5 ? -1 : 1;
  G.packs.push({ pk: 1, kind, t: 0, x: 0, hp: 1, hit: 0, sd: side, wp: ahead(side) });
  const what = kind === 'aid' ? 'Health' : kind === 'ammo' ? 'Ammo' : 'Ammo chest';
  popText(W / 2, H * 0.3, `${what}: shoot it`, kind === 'aid' ? AID_COL : AMMO_COL, 2);
  announce(`${what} floating ahead, to the ${side < 0 ? 'left' : 'right'}. Shoot it, or fly into it.`);
  tone(520, 780, 0.25, 'triangle', 0.05);
}

/** every frame in the open: the crates hanging there, and the next one */
function stepOpen(dt: number, on: boolean) {
  const f = flying()!;
  /* (in a dogfight you turn hard and fast, so it has to keep up; round a boss it lags, and stays put when you do) */
  const go = Math.hypot(...(f.vel ?? [0, 0, 0])) * (f.bs ? 0.85 : 2.4) * dt;
  for (const p of G.packs) {
    if (!p.wp || p.gone) continue;
    /* it's carried along with you as you turn, so there's time to shoot it */
    const to = ahead(p.sd ?? 1),
      far = Math.hypot(to[0] - p.wp[0], to[1] - p.wp[1], to[2] - p.wp[2]) || 1,
      k = Math.min(1, go / far);
    for (let i = 0; i < 3; i++) p.wp[i] += (to[i] - p.wp[i]) * k;
    const near = Math.hypot(p.wp[0] - f.p[0], p.wp[1] - f.p[1], p.wp[2] - f.p[2]) < TAKE;
    if (near || (p.t > HANG && p.kind === 'chest')) openPack(p);
    else if (p.t > HANG) p.gone = 1;
  }
  if (!on || f.ph !== 'fight' || G.nk || G.boss?.phase === 'die') return;
  /* round a boss, one every 8 to 11 seconds; in a dogfight, half as often. Sooner if you're running out of ammo */
  const low = G.tier > 1 && G.ammo < magazine(G.tier) * 0.25;
  G.sideT = Math.min((G.sideT ?? 5) - dt, low ? 4 : 99);
  if (G.sideT > 0 || G.packs.some((p) => p.wp && !p.gone)) return;
  G.sideT = (8 + Math.random() * 3) * (G.boss ? 1 : 2);
  openCrate(G.shield < maxShield() && Math.random() < (G.shield <= 2 ? 0.75 : 0.5) ? 'aid' : 'ammo');
}

/** the ARMED cheat's ammo chest: where it rises from the floor, under a roof */
export function dropChest(): number | undefined {
  if (flying()) {
    openCrate('chest');
    return undefined;
  }
  const zw = riseAt();
  G.packs.push({ pk: 1, kind: 'chest', t: 0, x: 0, hp: 1, hit: 0, zw });
  return zw;
}

/** on the rail, how close you have to pass to take a crate by flying into it */
const CATCH = 4.4;
/** hits to break a crate open */
const PACK_HP = 3;
const AMMO_COL = '#ffd23d';

/** the last two sectors are flown with proper guns, however you got there: a refit on the way in, and again if you start from a checkpoint */
const FIT = { tier: 3, ammo: 90 };
const lastLeg = () => isOrbit(G.sector) || isArkIn(G.sector);
function refit() {
  G.fit = 1;
  if (!lastLeg() || G.fin || (G.tier >= FIT.tier && G.ammo >= FIT.ammo)) return;
  G.tier = Math.max(FIT.tier, G.tier);
  G.ammo = Math.max(FIT.ammo, G.ammo);
  popText(W / 2, H * 0.3, `Refitted: ${TIER[G.tier]!.name}`, AMMO_COL, 2.4);
  radio('base', 'We’ve refitted your guns.', `${TIER[G.tier]!.name}, ${G.ammo} shots. You’ll need them up there.`);
}

function dropPack() {
  const dry = lastLeg() && (G.tier < FIT.tier || G.ammo < 20),
    aidP = G.shield <= 2 ? 0.75 : dry || G.shield >= maxShield() ? 0.15 : 0.5,
    kind: Pack['kind'] = Math.random() < aidP ? 'aid' : 'ammo',
    p: Pack = { pk: 1, kind, t: 0, x: (Math.random() - 0.5) * 5, hp: PACK_HP, hit: 0 };
  /* under a roof, it comes up through the floor instead */
  p.zw = riseAt();
  if (biomeAt(G.z + 60) === 'space') p.bare = 1;
  const sky = p.zw == null;
  G.packs.push(p);
  const what = kind === 'aid' ? 'first-aid kit' : 'ammo crate';
  radio(
    'base',
    sky ? `Base to Guard Vector One, ${what} inbound!` : `Base to Guard Vector One, ${what} coming up through the floor!`,
    sky ? 'Heavy contacts ahead. Shoot the crate open before it slides past you.' : 'Heavy contacts ahead. Shoot it open before you pass it.',
  );
  tone(520, 780, 0.25, 'triangle', 0.05);
}

/** every frame: drops coming due, crates falling and sliding in, and missed ones going past */
export function stepPacks(dt: number, on: boolean) {
  const L = G.L,
    out = !!flying();
  if (on && !G.fit) refit();
  if (out) stepOpen(dt, on);
  while (on && !out && (G.pi ?? 0) < L.drops.length && L.drops[G.pi ?? 0] <= G.z) {
    G.pi = (G.pi ?? 0) + 1;
    dropPack();
  }
  /* roadside crates along the way, wherever the sky is open (not in a hidden path) */
  if (on && !out && !G.boss && !G.cave) {
    G.sideZ = G.sideZ ?? 300;
    if (G.z + SIDE_AHEAD >= G.sideZ) {
      if (G.sideZ < L.len - 60 && openSky(G.sideZ) && biomeAt(G.sideZ) !== 'space') sideCrate(G.sideZ, false);
      G.sideZ += 230 + Math.random() * 300;
    }
  }
  /* in a boss fight, one every 8 to 11 seconds, and after 4 if your upgraded cannon is running out of ammo */
  if (on && !out && G.boss && G.boss.phase !== 'die') {
    const low = G.tier > 1 && G.ammo < magazine(G.tier) * 0.25;
    G.sideT = Math.min((G.sideT ?? 5) - dt, low ? 4 : 99);
    if (G.sideT <= 0) {
      G.sideT = 8 + Math.random() * 3;
      sideCrate(G.z + BOSS_AHEAD, true);
    }
  }
  for (const p of G.packs) {
    /* (the rail's own crates wait while you're away in the open) */
    if (out && !p.wp) continue;
    p.t += dt;
    p.hit = Math.max(0, p.hit - dt);
    if (p.wp) {
      /* back on the rail: one still hanging out there is left behind (the ammo chest is yours) */
      if (!out && !p.gone) {
        if (p.kind === 'chest') openPack(p);
        else p.gone = 1;
      }
    } else if (!p.gone && p.kind === 'chest' && packAt(p)[0] <= 1.5) openPack(p);
    else if (!p.gone && packAt(p)[0] < 1.5 && on && Math.hypot(p.x - (G.off || 0), packAt(p)[1] - (G.lift || 0)) < CATCH) {
      /* flown into: it's yours, just as if you'd shot it */
      openPack(p);
    } else if (!p.gone && packAt(p)[0] < 1.5) {
      p.gone = 1;
      if (mode === 'play' && p.gz == null) announce(`The ${p.kind === 'aid' ? 'first-aid kit' : 'ammo crate'} ${p.zw == null ? 'slid' : 'went'} past.`);
    }
    if (p.open != null) p.open += dt;
  }
  /* (a floor hatch stays open, and drawn, until you've passed it) */
  G.packs = G.packs.filter((p) => !p.gone || (p.open != null && p.open < 0.6) || (p.zw != null && p.zw > G.z));
}

/** shot open: what's inside goes straight to you */
export function openPack(p: Pack) {
  if (p.gone) return;
  const air = packFalling(p);
  p.gone = 1;
  p.open = 0;
  const x = p.sx ?? W / 2,
    y = p.sy ?? H / 2,
    col = p.kind === 'aid' ? AID_COL : AMMO_COL;
  boom(x, y, 26, col, false);
  G.fx.push({ k: 'ring', x, y, r: 12, gr: 260, col, t: 0, life: 0.5 });
  crunch(0.2, 0.3, 1400);
  if (p.kind === 'chest') return openChest();
  let msg: string;
  if (p.kind === 'aid') {
    const was = G.shield;
    G.shield = Math.min(maxShield(), G.shield + 2);
    msg = G.shield > was ? `First aid: shield ${G.shield} of ${maxShield()}` : 'First aid: shield already full';
    tone(440, 880, 0.3, 'triangle', 0.07);
    tone(660, 1320, 0.3, 'triangle', 0.05, 0.12);
  } else {
    if (lastLeg() && G.tier < FIT.tier) {
      G.tier = FIT.tier;
      G.ammo = magazine(G.tier) * 2;
      msg = `Ammo: ${TIER[G.tier]!.name}, ${G.ammo} shots`;
    } else if (G.tier === 1) {
      G.tier = 2;
      G.chg = 0;
      G.ammo = magazine(2);
      msg = `Ammo: ${TIER[2]!.name} with ${G.ammo} shots`;
    } else {
      G.ammo = Math.max(G.ammo, Math.round(magazine(G.tier) * 1.5));
      msg = `Ammo: ${TIER[G.tier]!.name}, ${G.ammo} shots`;
    }
    tone(220, 880, 0.35, 'square', 0.06);
    for (const g of G.mz)
      for (const m of g) G.fx.push({ k: 'ring', x: m[0], y: m[1], r: 10, gr: 300, col: AMMO_COL, t: 0, life: 0.45 });
  }
  popText(W / 2, H * 0.3, msg, col, 1.8);
  if (air) {
    /* (shot down out of the sky: a bonus) */
    G.score += MIDAIR;
    popText(x, y - 26, `Mid-air! +${MIDAIR}`, '#ffffff', 1.4);
    announce(`Shot open in mid-air, plus ${MIDAIR} points. ${msg}.`);
  } else announce(`${msg}.`);
}
