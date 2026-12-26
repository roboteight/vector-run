/* Buildings in the way on the open range (placed in level/generate.ts, drawn in render/tower.ts), and climbing.

   A building is climbed over by aiming up: with one coming, put the reticle (mouse, arrow keys, a tap, or a VR
   controller) in the top third of the view and the mech rises above the rail, as high as that building needs,
   staying up until it is past. Until you're up, a flashing arrow shows. Aiming high at other times doesn't climb,
   so the mech never bobs about while you shoot. A tall tower can also be shot down, though it's
   armoured and takes sustained heavy fire, so climbing is usually better (it collapses into rubble low
   enough to fly over, for points). Crashing into either costs shield and smashes the building. */
import { krakenHigh } from './krakenPass';
import { H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { crossing, hopping, openSky } from '../level/track';
import { boom, popText } from '../render/fx';
import { S } from '../settings';
import { aimY, G, inp, mode } from '../state';
import type { Tower } from '../types';
import { radio } from '../ui/radio';
import { hint } from '../ui/hints';
import { hurt } from './combat';
import { duckLift } from './city';

/** how high you climb to cross over the armoured train (its tallest gun is about 8 above your rail) */
const CROSS_UP = 16;

/** how high a climb over a low building takes you above the rail (a tall one takes you higher), and how high
    rubble stands */
export const CLIMB = 9,
  RUBBLE = 3.5;
/** colours: a tall tower is a target (hazard amber), a low building is just in the way (steel) */
export const TALL_COL = '#ffb347',
  LOW_COL = '#9fb4cc';
/** how many seconds ahead a building is warned of, and can be climbed for */
const SEE = 3.5;
/** seconds a collapse takes */
export const FALL_T = 1.6;

/** how high a building stands now, from the ground: rubble once it's down, sinking while it falls */
export function heightOf(t: Tower) {
  if (t.fall == null) return t.h;
  const k = Math.min(1, t.fall / FALL_T);
  return t.h + (RUBBLE - (t.dn ?? 0) - t.h) * k * k;
}
/** how high above the rail you must be to pass over it (the rail is 5 above the ground), with a little room */
const need = (t: Tower) => heightOf(t) - 5 + 1.2;

/** room to climb: open sky here and a little ahead (never in a tunnel, a hall or underground) */
const room = () => openSky(G.z) && openSky(G.z + 25);

/** aiming into the top third of the view (either hand's aim when each fires its own cannon in VR) */
const aimUp = () => aimY() < H / 3 || (inp.dual && (inp.ay[0] < H / 3 || inp.ay[1] < H / 3));

/** the next building you'll need to climb over, within s seconds' flight */
function lowAhead(s: number) {
  for (const t of G.L.towers) {
    const dz = t.z - G.z;
    if (dz > -t.d && dz < G.v * s && need(t) > 0) return t;
  }
  return null;
}

/** every frame: climbing, the cue, warnings, collapses and crashes */
export function stepTowers(dt: number, rdt: number, on: boolean) {
  /* aiming up with a building coming climbs for it, and the climb holds until you're past it, however you
     aim in the meantime (so you can aim up early, then back down to shoot); one close behind it is climbed too */
  const next = lowAhead(SEE);
  if (on && aimUp() && next) G.clFor = next;
  const f = G.clFor;
  if (f && f.z - G.z < -f.d - 1) {
    const then = lowAhead(SEE);
    G.clFor = then && then !== f ? then : null;
  }
  /* high enough for the building you're climbing for, and for any close behind it (a low wall with a tall tower
     after it takes you up over both, rising for the tower as you go) */
  let tall = G.clFor ? need(G.clFor) : 0;
  if (G.clFor)
    for (const t of G.L.towers) {
      const dz = t.z - G.z;
      if (!t.gone && dz > -t.d && dz < G.clFor.z - G.z + G.v * 2.5) tall = Math.max(tall, need(t));
    }
  /* crossing over the armoured train to its other side: up over its roof (a low hop if there's only railway) */
  /* (and over the roofs, where the rail crosses to the next street) */
  const over = Math.max(crossing(G.L, G.z) * (G.train ? CROSS_UP : 5), hopping(G.L, G.z) * 4.5),
    /* (and over the lagoon, to look down on the Kraken) */
    up = Math.max(over, krakenHigh() * (G.kr?.kind === 'smash' ? 13 : 17), G.clFor && room() ? Math.max(CLIMB, tall + 1) : 0),
    /* (over or under an air bridge: below the rail, if you ducked) */
    want = up > 0 ? up : (duckLift() ?? 0);
  /* up fast, down a little gentler */
  G.lift = (G.lift || 0) + (want - (G.lift || 0)) * Math.min(1, rdt * (Math.abs(want) > Math.abs(G.lift || 0) ? 6 : 3));
  /* the cue: a building coming within SEE seconds and you're not high enough yet */
  const cueT = on && !G.dive ? lowAhead(SEE) : null;
  G.cue = !!cueT && (G.lift || 0) < need(cueT) && !G.clFor;
  for (const t of G.L.towers) {
    t.hit = Math.max(0, t.hit - dt);
    if (t.fall != null) t.fall += dt;
    const dz = t.z - G.z;
    if (mode !== 'play' || dz < -t.d - 2) continue;
    if (!t.warned && dz < (t.tall ? Math.max(260, G.v * SEE) : G.v * SEE) && dz > 0) {
      t.warned = 1;
      if (t.tall && t.fall == null) {
        radio(
          'copilot',
          'Tower blocking the track ahead!',
          'Aim up to climb over it! It\'s armoured: only heavy fire brings it down.',
        );
        tone(300, 200, 0.3, 'square', 0.05);
      } else if (!t.tall) {
        announce('Building ahead. Aim up to climb over it.');
        hint(
          'climb',
          'Aim up (mouse, arrow keys or W) to climb over buildings',
          'Tap high on the screen to climb over buildings',
          () => (G.lift ?? 0) > 4,
        );
        tone(520, 880, 0.12, 'triangle', 0.04);
      }
    }
    /* reaching it: anything standing higher than you are is a crash */
    if (on && dz < 1.5 && dz > -t.d && !t.gone && (G.lift || 0) < need(t)) {
      topple(t, true);
      hurt();
    }
  }
}

/** a shot lands on a tall tower */
export function hitTower(t: Tower, sx: number, sy: number, dmg: number) {
  if (t.gone) return;
  t.hp -= dmg;
  t.hit = 0.08;
  G.fx.push({ k: 'star', x: sx, y: sy, r: 14, a: Math.random(), col: '#ffffff', t: 0, life: 0.08 });
  boom(sx, sy, 8, TALL_COL, false);
  const k = 1 - t.hp / t.max;
  tone(180 - k * 60, 90, 0.08, 'square', 0.05);
  if (!t.told && t.hp < t.max / 2) {
    t.told = 1;
    announce('The tower is crumbling.');
  }
  if (t.hp <= 0) topple(t, false);
}

/** a building comes down: crashed is true when you flew into it (ball: the Gyre rolled through it) */
export function topple(t: Tower, crashed: boolean, ball = false) {
  if (t.gone) return;
  t.gone = 1;
  t.fall = 0;
  t.rc = null;
  const x = t.sx ?? W / 2,
    y = t.sy ?? H / 2,
    col = t.tall ? TALL_COL : LOW_COL;
  boom(x, y, crashed ? 60 : 44, col, true);
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * 6.283,
      v = 60 + Math.random() * 200;
    G.fx.push({
      k: 'shard',
      x: x + (Math.random() - 0.5) * 60,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 80,
      a: Math.random() * 6,
      l: 8 + Math.random() * 18,
      col: i % 3 ? col : '#8d8478',
      t: 0,
      life: 0.8 + Math.random() * 0.6,
    });
  }
  if (!S.calm) G.shake = Math.max(G.shake, crashed ? 0.45 : 0.3);
  crunch(1, 1.4, 500);
  tone(90, 30, 0.9, 'sawtooth', 0.12);
  if (ball) return announce('The giant ball smashed straight through a building.');
  if (!crashed && t.tall) {
    G.score += 300;
    popText(x, y - 40, 'Tower down +300', '#fff3e6', 1.6);
  }
  announce(crashed ? 'You crashed into the building.' : 'Tower down.');
}
