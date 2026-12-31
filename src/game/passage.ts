/* Flying from one world to the next after the stolen firing key (level/passage.ts): the carrier running ahead of you, the asteroids in your way, and
   what's said. At the far end you go straight down into the next sector. */
import { crunch } from '../audio/sfx';
import { H, W } from '../config';
import { announce } from '../dom';
import { lane } from '../level/passage';
import { dX, groundAt, X, Y } from '../level/track';
import { boom, popText } from '../render/fx';
import { S } from '../settings';
import { G, mode } from '../state';
import type { CaveBit, CaveIce } from '../types';
import { hint } from '../ui/hints';
import { radio } from '../ui/radio';
import { makeThief } from './carrierShape';
import { hurt } from './combat';

/** how big an asteroid across your way is, and how much it takes */
export const ROCK_R = 3.3;
/** how far off anything adrift can be shot: as soon as you can see it, or you'd fire at it for nothing and heat your cannons (from Chris) */
export const SHOOT_AT = 660;
const HP = 4,
  /** how long the dark lasts either side of the change of worlds, and how far ahead the carrier keeps */
  DIM = 1,
  AHEAD = 620;

/** the asteroid to get round next, if you're nearly at one */
export function passWay(): CaveIce | null {
  const P = G.L.pas;
  if (!P || G.af || mode !== 'play') return null;
  return P.rocks.find((q) => !q.bit?.gone && !q.past && q.z - G.z > -2 && q.z - G.z < G.v * 1.9) ?? null;
}
export const passTargets = (): CaveBit[] => [...(G.L.pas?.rocks ?? []), ...(G.L.pas?.drift ?? []).flatMap((q) => (q.ice ? [q.ice] : []))].flatMap((q) => (q.bit && !q.bit.gone && q.bit.sx != null ? [q.bit] : []));
/** one of them shot apart */
export function passDown(b: CaveBit) {
  b.gone = 1;
  b.hp = 0;
  /* (the bigger it is, the more it's worth) */
  const pts = b.cave.way ? 75 : b.max > 6 ? 200 : b.max > 2 ? 100 : 25;
  G.score += pts;
  b.cave.crum = { t: 0, dy: 0, land: false };
  popText(b.sx ?? W / 2, (b.sy ?? H / 2) - 12, `+${pts}`, '#fff3e6');
  crunch(b.max > 2 ? 0.6 : 0.25, b.max > 6 ? 1.4 : 0.9, b.max > 6 ? 420 : 700);
}
const LINES = {
  dunes: [
    ['Look at that. The whole world down there.', 'Eyes front. There’s junk all over this orbit.', 'You’re in space, among drifting pieces of old satellites and ships.'],
    ['Asteroid belt! It’s going straight through!', 'So are we. Steer round the big ones, or blast them.', 'Asteroid belt ahead. Steer to the side the arrow shows, or shoot the asteroids in your way.'],
    ['Those are enemy ships. All of them wrecked.', 'The rocks got them, and they’ve been stuck here ever since. Let’s not join them.', 'Wrecked enemy aircraft are caught on the asteroids all round you.'],
    ['We’re through! It’s diving for that big one.', 'That’s no rock. That’s a desert. Look at the size of it!', 'You’re clear of the belt. Ahead, the carrier dives for an asteroid as big as a moon, buried in sand.'],
  ],
  moon: [
    ['Goodbye, worm.', 'And good riddance. Watch the junk!', 'You’re in space again, among drifting wreckage.'],
    ['Deeper into the belt!', 'Steer round the big ones, or blast them.', 'More asteroids ahead. Steer to the side the arrow shows, or shoot the asteroids in your way.'],
    ['More dead ships. This place eats them.', 'It’s not eating us. Eyes on that carrier.', 'Wrecked enemy aircraft are caught on the asteroids all round you.'],
    ['It’s making for that moon.', 'That’s ice. All of it. Take us in!', 'Ahead, the carrier dives for a frozen moon beside a huge ringed planet.'],
  ],
  hive: [
    ['We’re gaining on it.', 'Watch the junk. Some of that’s fresh.', 'You’re in space again, among drifting wreckage.'],
    ['More rocks. Here we go again!', 'Steer round them, or blast them.', 'Asteroid belt ahead. Steer to the side the arrow shows, or shoot the asteroids in your way.'],
    ['More of their wrecks. That one’s a carrier!', 'They fly home through this, and they don’t all make it.', 'Wrecked enemy aircraft are caught on the asteroids, and a whole carrier with them.'],
    ['That planet. Something’s growing on it.', 'It’s infested. The whole world. That’s where they’re taking our key!', 'Ahead is a planet overgrown with bone towers and glowing hives. The carrier is flying straight into it.'],
  ],
  home: [
    ['No carrier to follow this time.', 'Don’t need one. See that blue dot? That’s home.', 'You’re in space again, among drifting wreckage. Home is a small blue ball far ahead.'],
    ['Same rocks, other way!', 'And their fighters are still out here. Steer round, or blast them.', 'Asteroid belt ahead. Steer to the side the arrow shows, or shoot the asteroids in your way.'],
    ['Look, the carrier that didn’t make it.', 'Wave goodbye. We’re never coming back here.', 'Wrecked enemy aircraft are caught on the asteroids, and a whole carrier with them.'],
    ['We’re through. And there she is!', 'Home. And the Kraken’s down there with our key. Take us in!', 'You’re clear of the belt. Home fills the view ahead.'],
  ],
} as const;

export function stepPassage(dt: number, on: boolean) {
  const P = G.L.pas;
  if (!P) return;
  const v = Math.max(1, G.v),
    end = G.L.len;
  /* what's said, in turn */
  const WHEN = [v * 1.4, P.belt[0] - v * 1.2, (P.belt[0] + P.belt[1]) / 2 - v * 5.5, P.belt[1] + v * 0.8];
  let k = P.said ?? 0;
  if (on && k < WHEN.length && G.z > WHEN[k]) {
    /* (carrying on from the checkpoint: only from here on) */
    while (k + 1 < WHEN.length && G.z > WHEN[k + 1]) k++;
    P.said = k + 1;
    const [a, b, say] = LINES[P.to][k];
    radio('copilot', a, b, true);
    announce(say);
    if (k === 1) popText(W / 2, H * 0.22, 'Asteroid belt', '#ffd23d', 2.2);
  }
  const left = (end - G.z) / v;
  /* the carrier, weaving ahead of you; at the far end it goes on in without you (there's none on the way home) */
  if (P.to !== 'home') {
  const c = (P.cv ??= makeThief([X(G.z + AHEAD), Y(G.z + AHEAD) + 40, G.z + AHEAD], 0)),
    go = Math.max(0, 7 - left),
    z = G.z + AHEAD + 26 * go * go;
  c.t += dt;
  const [x, y] = lane(z),
    [x2] = lane(z + 10);
  c.p = [X(z) + x, Y(z) + y, z];
  c.yaw = Math.atan(dX(z) + (x2 - x) / 10);
  c.list = (x2 - x) * -0.05;
  }
  /* everything else adrift: any of it can be shot apart too (from Chris), the great rocks at the sides as well. It never takes a shot meant for an enemy */
  for (const q of P.drift) {
    const dz = q.z - G.z;
    if (dz > SHOOT_AT + 60 || dz < -30) {
      if (q.ice?.bit) q.ice.bit.sx = null;
      continue;
    }
    const e = (q.ice ??= { k: 'mite', z: q.z, x: q.x, s: 1, h: 0, a: q.a }),
      hp = q.k === 'rock' ? Math.round(2 + q.r * 0.2) : 2,
      b = (e.bit ??= { ct: 1, kind: 'ice', x: q.x, y: q.y, z: q.z, hp, max: hp, hit: 0, t: 0, sx: null, cave: e });
    b.hit = Math.max(0, b.hit - dt);
    if (e.crum) e.crum.t += dt;
    if (dz < 3) b.sx = null;
  }
  /* asteroids across the way */
  for (const q of P.rocks) {
    const dz = q.z - G.z,
      b = (q.bit ??= { ct: 1, kind: 'ice', x: q.x, y: 0, z: q.z, hp: HP, max: HP, hit: 0, t: 0, sx: null, cave: q });
    if (dz > 340 || dz < -20) {
      b.sx = null;
      continue;
    }
    b.hit = Math.max(0, b.hit - dt);
    if (q.crum) q.crum.t += dt;
    if (dz < 1) b.sx = null;
    if (on && dz < v * 2.2 && dz > 0)
      hint('mite', 'Aim to the side the arrow shows and hold to steer round the rock, or shoot it', 'Hold the side of the screen the arrow shows to steer round the rock, or shoot it', () => Math.abs(G.lean ?? 0) > 0.5);
    if (!on || b.gone || q.past || dz >= 1.2) continue;
    q.past = 1;
    if (Math.abs(q.x - (G.off || 0) - (G.lean || 0) * 4.5) >= ROCK_R * q.s * 0.85 + 1.1) continue;
    b.gone = 1;
    q.crum = { t: 0, dy: 0, land: false };
    boom(W / 2, H / 2, 46, '#ffb347', true);
    crunch(0.8, 0.8, 700);
    if (G.inv > 0 || G.pw.inv > 0) continue;
    if (!S.calm) G.shake = Math.max(G.shake, 0.35);
    announce('You flew into an asteroid.');
    hurt();
  }
  /* into the dark as you go down */
  if (left < DIM) G.afk = Math.max(G.afk ?? 0, 1 - Math.max(0, left) / DIM);
}
/** down on the world it dived for: there it is, a long way ahead, and getting away from you (for the first secs) */
let ran: (ReturnType<typeof makeThief> & { run: unknown }) | null = null;
export function runOn(secs: number) {
  const L = G.L;
  if (G.z > G.v * secs) {
    if (G.cv && G.cv === ran) G.cv = ran = null;
    return;
  }
  if (!G.cv && ran?.run !== L) ran = Object.assign(makeThief([0, 0, 0], 0), { run: L });
  if (!ran || ran.run !== L) return;
  G.cv = ran;
  const t = Math.max(0, G.z / G.v),
    z = G.z + 430 + t * 26 + t * t * 5;
  ran.p = [X(z) + 34 * Math.sin(t * 0.4 + 0.6), Y(z) + groundAt(z) + 62 - Math.min(26, t * 5), z];
  ran.yaw = Math.atan(dX(z)) + Math.cos(t * 0.4 + 0.6) * 0.1;
}
/** you've reached the next world */
export const landed = () => !!G.L.pas && mode === 'play' && G.z >= G.L.len;
