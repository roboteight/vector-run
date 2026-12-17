/* Care packages: before an enemy-heavy stretch (laid out in level/generate.ts), base drops a crate by parachute
   onto the rail ahead, the way the ARMED cheat's chest comes in. It lands and slides down the track at you; shoot
   it open (3 hits) to get what's inside straight away, with nothing more to collect:
   - first-aid (white, with a red cross): 2 shield cells
   - ammunition (gold, stencilled AMMO): your cannon's shots refilled and half again, or Mk II cannons if you
     only have the Mk I
   Which one comes is picked as it drops, more likely first-aid when your shield is low. Miss it and it slides
   past you. Where there's a roof overhead (a tunnel, a hall, underground) it can't come by parachute: a hatch
   opens in the floor ahead and the crate rises out of it on a scissor lift, and waits there for you to pass.
   (Drawing: render/support.ts.) */
import { AMMO, H, TIER, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { boom, popText } from '../render/fx';
import { G, mode } from '../state';
import type { Pack } from '../types';
import { radio } from '../ui/radio';
import { crateAt, riseAt } from './special';

/** where a crate is: how far ahead of you, and its height from the rail */
export const packAt = (p: Pack) => crateAt(p.t, p.zw);

/** hits to break a crate open */
const PACK_HP = 3;
export const AID_COL = '#ff2d3d',
  AMMO_COL = '#ffd23d';

function dropPack() {
  const aidP = G.shield <= 2 ? 0.75 : G.shield >= 5 ? 0.15 : 0.5,
    kind: Pack['kind'] = Math.random() < aidP ? 'aid' : 'ammo',
    p: Pack = { pk: 1, kind, t: 0, x: (Math.random() - 0.5) * 5, hp: PACK_HP, hit: 0 };
  /* under a roof, it comes up through the floor instead */
  p.zw = riseAt();
  const sky = p.zw == null;
  G.packs.push(p);
  const what = kind === 'aid' ? 'first-aid kit' : 'ammo crate';
  radio(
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
  for (const p of G.packs) {
    p.t += dt;
    p.hit = Math.max(0, p.hit - dt);
    if (!p.gone && packAt(p)[0] < 1.5) {
      p.gone = 1;
      if (mode === 'play') announce(`The ${p.kind === 'aid' ? 'first-aid kit' : 'ammo crate'} ${p.zw == null ? 'slid' : 'went'} past.`);
    }
    if (p.open != null) p.open += dt;
  }
  /* (a floor hatch stays open, and drawn, until you've passed it) */
  G.packs = G.packs.filter((p) => !p.gone || (p.open != null && p.open < 0.6) || (p.zw != null && p.zw > G.z));
}

/** shot open: what's inside goes straight to you */
export function openPack(p: Pack) {
  if (p.gone) return;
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
    G.shield = Math.min(5, G.shield + 2);
    msg = G.shield > was ? `First aid: shield ${G.shield} of 5` : 'First aid: shield already full';
    tone(440, 880, 0.3, 'triangle', 0.07);
    tone(660, 1320, 0.3, 'triangle', 0.05, 0.12);
  } else {
    if (G.tier === 1) {
      G.tier = 2;
      G.chg = 0;
      G.ammo = AMMO[2];
      msg = `Ammo: ${TIER[2]!.name} with ${G.ammo} shots`;
    } else {
      G.ammo = Math.max(G.ammo, Math.round(AMMO[G.tier] * 1.5));
      msg = `Ammo: ${TIER[G.tier]!.name}, ${G.ammo} shots`;
    }
    tone(220, 880, 0.35, 'square', 0.06);
    for (const g of G.mz)
      for (const m of g) G.fx.push({ k: 'ring', x: m[0], y: m[1], r: 10, gr: 300, col: AMMO_COL, t: 0, life: 0.45 });
  }
  popText(W / 2, H * 0.3, msg, col, 1.8);
  announce(`${msg}.`);
}
