/* Buildings in the way on the open range (placed in level/generate.ts, drawn in render/tower.ts), and climbing.

   A building is climbed over by aiming up: with one coming, put the reticle (mouse, arrow keys, a tap, or a VR
   controller) in the top third of the view and the mech rises above the rail, as high as that building needs,
   staying up until it is past. Until you're up, a flashing arrow shows. Aiming high at other times doesn't climb,
   so the mech never bobs about while you shoot. Each is an enemy strongpoint with gun turrets. A low one gives way to a couple of seconds' fire; a tall tower can be shot down too, though it's
   armoured and takes sustained heavy fire, so climbing is usually better (it collapses into rubble low
   enough to fly over, for points). Crashing into either costs shield and smashes the building. */
import { downed } from './tally';
import { krakenHigh } from './krakenPass';
import { H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { crossing, hopping, openSky, X, Y } from '../level/track';
import { boom, popText } from '../render/fx';
import { S } from '../settings';
import { aimY, G, inp, mode } from '../state';
import type { Tower, V3 } from '../types';
import { radio } from '../ui/radio';
import { hint } from '../ui/hints';
import { hurt, maxShots, shootAt } from './combat';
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

/** every building in the way is an enemy strongpoint, with gun turrets on its roof (and, on a tall one, on its front where you'll see them): where they
    are, across from its middle, up from its foot, and in from its front. They go one by one as it's shot up */
/** (a fourth number: it's a missile launcher. A low wall has one in the middle, and it's the last to go) */
export type Mount = [number, number, number, 1?];
export function turretsOf(t: Tower): Mount[] {
  const all: Mount[] = [...(t.tall ? [] : ([[0, t.h, 3, 1]] as Mount[])), [-t.hw + 3, t.h, 3], [t.hw - 3, t.h, 3], ...(t.tall ? ([[-t.hw * 0.55, 9, -1.2], [t.hw * 0.55, 9, -1.2]] as Mount[]) : [])];
  return all.slice(0, Math.ceil(all.length * Math.max(0, t.hp / t.max)));
}
/** a place on it, in the world */
export const onTower = (t: Tower, p: V3): V3 => [X(t.z) + t.x + p[0], Y(t.z) - 5 - (t.dn ?? 0) + p[1], t.z + p[2]];
/** its turrets fire at you as you come, one at a time: slow shots you can shoot down or dodge */
function fireTurrets(t: Tower, dt: number) {
  const dz = t.z - G.z;
  if (t.gone || t.prop || dz < 45 || dz > 190 || G.boss) return;
  t.ft = (t.ft ?? 0.4) - dt;
  if (t.ft > 0) return;
  t.ft = t.tall ? 1.7 : 2.4;
  const q = turretsOf(t),
    p = q[(t.fn = (t.fn ?? 0) + 1) % q.length];
  if (!p || G.bul.filter((b) => !b.gone && !b.dec).length >= maxShots()) return;
  /* a rocket: slower, curving up and over, and you can shoot it down */
  if (p[3]) shootAt(onTower(t, [p[0] + (t.fn % 2 ? 0.8 : -0.8), p[1] + 2.4, p[2] - 1.5]), (Math.random() - 0.5) * 6, 2.3, 1, { rk: true, arc: 4 });
  else shootAt(onTower(t, [p[0], p[1] + 1.6, p[2] - 3]), (Math.random() - 0.5) * 4);
}

/** room to climb: open sky here and a little ahead (never in a tunnel, a hall or underground) */
const room = () => openSky(G.z) && openSky(G.z + 25);

/** aiming into the top third of the view (either hand's aim when each fires its own cannon in VR) */
const aimUp = () => aimY() < H / 3 || (inp.dual && (inp.ay[0] < H / 3 || inp.ay[1] < H / 3));

/** the next building you'll need to climb over, within s seconds' flight */
function lowAhead(s: number) {
  for (const t of G.L.towers) {
    const dz = t.z - G.z;
    if (!t.prop && dz > -t.d && dz < G.v * s && need(t) > 0) return t;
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
    if (on) fireTurrets(t, dt);
    if (t.prop || mode !== 'play' || dz < -t.d - 2) continue;
    if (!t.warned && dz < (t.tall ? Math.max(260, G.v * SEE) : G.v * SEE) && dz > 0) {
      t.warned = 1;
      if (t.tall && t.fall == null) {
        radio(
          'copilot',
          'Enemy gun tower across the track!',
          'Aim up to climb over it! It\'s armoured: only heavy fire brings it down.',
        );
        tone(300, 200, 0.3, 'square', 0.05);
      } else if (!t.tall) {
        announce('Enemy gun post ahead. Shoot it down, or aim up to climb over it.');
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
    announce(t.tall ? 'The tower is crumbling.' : 'The gun post is crumbling.');
  }
  if (t.hp <= 0) topple(t, false);
}

/** a building comes down: crashed is true when you flew into it (ball: the Gyre rolled through it) */
export function topple(t: Tower, crashed: boolean, ball: boolean | 'iron' | 'foot' = false) {
  if (t.gone) return;
  if (crashed) t.rammed = 1;
  else if (!ball) downed(t);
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
  if (ball) return announce(ball === 'iron' ? 'The giant truck smashed straight through a gun post.' : ball === 'foot' ? 'The walking fortress trod its own gun post flat.' : 'The giant ball smashed straight through a building.');
  if (!crashed) {
    const got = t.tall ? 300 : 150;
    G.score += got;
    popText(x, y - 40, `${t.tall ? 'Tower' : 'Gun post'} down +${got}`, '#fff3e6', 1.6);
  }
  announce(crashed ? 'You crashed into the building.' : t.tall ? 'Tower down.' : 'Gun post down.');
}
