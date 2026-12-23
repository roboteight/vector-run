/* Care packages: before an enemy-heavy stretch (laid out in level/generate.ts), base drops a crate by parachute
   onto the rail ahead, the way the ARMED cheat's chest comes in. It lands and slides down the track at you; shoot
   it open (3 hits, or 1 while it's still falling: a mid-air bonus) to get what's inside straight away, with nothing more to collect:
   - first-aid (white, with a red cross): 2 shield cells
   - ammunition (gold, stencilled AMMO): your cannon's shots refilled and half again, or Mk II cannons if you
     only have the Mk I
   Which one comes is picked as it drops, more likely first-aid when your shield is low. Miss it and it slides
   past you. Where there's a roof overhead (a tunnel, a hall, underground) it can't come by parachute: a hatch
   opens in the floor ahead and the crate rises out of it on a scissor lift, and waits there for you to pass.
   Roadside crates are the same two kinds standing on the ground off to the left or right of the rail, wherever
   the sky is open, at random through every level; and all through a boss fight one comes along every few
   seconds (sooner when your ammo runs low), so you never run dry against a boss. Shoot them open as they go by.
   (Drawing: render/support.ts.) */
import { inOpen, leave } from './open';
import { magazine, maxShield } from './upgrades';
import { H, TIER, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { boom, popText } from '../render/fx';
import { G, mode } from '../state';
import type { Pack } from '../types';
import { radio } from '../ui/radio';
import { biomeAt, groundAt, openSky } from '../level/track';
import { CHEST_FALL, crateAt, riseAt } from './special';

/** where a crate is: how far ahead of you, and its height from the rail (a roadside crate sits on the ground) */
export const packAt = (p: Pack): [number, number] =>
  p.gz != null ? [p.gz - G.z, groundAt(p.gz) + 1.1] : crateAt(p.t, p.zw);
/** a crate still coming down on its parachute (not landed, not on a lift, not by the roadside): one hit bursts it
    open in mid-air, and its target covers the crate and the canopy over it */
export const packFalling = (p: Pack) => p.gz == null && p.zw == null && p.t < CHEST_FALL;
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

/** hits to break a crate open */
const PACK_HP = 3;
export const AID_COL = '#ff2d3d',
  AMMO_COL = '#ffd23d';

function dropPack() {
  const aidP = G.shield <= 2 ? 0.75 : G.shield >= maxShield() ? 0.15 : 0.5,
    kind: Pack['kind'] = Math.random() < aidP ? 'aid' : 'ammo',
    p: Pack = { pk: 1, kind, t: 0, x: (Math.random() - 0.5) * 5, hp: PACK_HP, hit: 0 };
  /* under a roof, it comes up through the floor instead */
  p.zw = riseAt();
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
  const L = G.L;
  while (on && (G.pi ?? 0) < L.drops.length && L.drops[G.pi ?? 0] <= G.z) {
    G.pi = (G.pi ?? 0) + 1;
    dropPack();
  }
  /* roadside crates along the way, wherever the sky is open (not in a hidden path) */
  if (on && !G.boss && !G.cave) {
    G.sideZ = G.sideZ ?? 300;
    if (G.z + SIDE_AHEAD >= G.sideZ) {
      if (G.sideZ < L.len - 60 && openSky(G.sideZ)) sideCrate(G.sideZ, false);
      G.sideZ += 230 + Math.random() * 300;
    }
  }
  /* in a boss fight, one every 8 to 11 seconds, and after 4 if your upgraded cannon is running out of ammo */
  if (on && G.boss && G.boss.phase !== 'die') {
    const low = G.tier > 1 && G.ammo < magazine(G.tier) * 0.25;
    G.sideT = Math.min((G.sideT ?? 5) - dt, low ? 4 : 99);
    if (G.sideT <= 0) {
      G.sideT = 8 + Math.random() * 3;
      const f = inOpen();
      /* (in the open there's no roadside: a power-up drifts to you instead, a shield if you need one, else more firepower) */
      if (f) leave(G.shield < maxShield() ? 'shield' : 'rapid', [f.p[0] + Math.sin(f.yaw) * 50, f.p[1] + 4, f.p[2] + Math.cos(f.yaw) * 50]);
      else sideCrate(G.z + BOSS_AHEAD, true);
    }
  }
  for (const p of G.packs) {
    p.t += dt;
    p.hit = Math.max(0, p.hit - dt);
    if (!p.gone && packAt(p)[0] < 1.5) {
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
  let msg: string;
  if (p.kind === 'aid') {
    const was = G.shield;
    G.shield = Math.min(maxShield(), G.shield + 2);
    msg = G.shield > was ? `First aid: shield ${G.shield} of ${maxShield()}` : 'First aid: shield already full';
    tone(440, 880, 0.3, 'triangle', 0.07);
    tone(660, 1320, 0.3, 'triangle', 0.05, 0.12);
  } else {
    if (G.tier === 1) {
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
