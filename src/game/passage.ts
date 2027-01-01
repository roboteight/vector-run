/* Flying from one world to the next after the stolen firing key (level/passage.ts): the carrier running ahead of you, the asteroids in your way, and
   what's said. At the far end you go straight down into the next sector. */
import { T as TROPHY } from './trophies';
import { crunch, tone } from '../audio/sfx';
import { H, W } from '../config';
import { announce } from '../dom';
import { BESIDE, BIG, lane, SIDE, SWING } from '../level/passage';
import { dX, groundAt, X, Y } from '../level/track';
import { boom, popText } from '../render/fx';
import { S } from '../settings';
import { G, mode } from '../state';
import type { CaveBit, CaveIce, V2 } from '../types';
import { hint } from '../ui/hints';
import { radio } from '../ui/radio';
import { makeThief } from './carrierShape';
import { grant, hurt, makePu } from './combat';
import { heavier } from './drops';
import { stepTrench } from './trench';

/** how big an asteroid across your way is, and how much it takes */
export const ROCK_R = 3.3;
/** how far off anything adrift can be shot: as soon as you can see it, or you'd fire at it for nothing and heat your cannons (from Chris) */
export const SHOOT_AT = 660;
/** (as tough as a stalagmite in the Ice caves: a good gun gets through it, a weak one is better off steering round) */
const HP = 9,
  /** (a great one takes real work: getting out of its way is quicker) */
  GREAT = 100,
  /** how long the dark lasts either side of the change of worlds, and how far ahead the carrier keeps */
  DIM = 1,
  AHEAD = 620;

/** the asteroid to get round next, if you're nearly at one */
export function passWay(): CaveIce | null {
  const P = G.L.pas;
  if (!P || G.af || mode !== 'play') return null;
  return P.rocks.find((q) => !q.open && !q.bit?.gone && !q.past && q.z - G.z > -2 && q.z - G.z < G.v * 1.9) ?? null;
}
/** the great one coming at you, from when the arrows come up until it's by you */
export function incoming(): CaveIce | null {
  const P = G.L.pas;
  if (!P || G.af || mode !== 'play') return null;
  return P.rocks.find((q) => q.open && !q.bit?.gone && !q.past && q.z0! - G.z > -2 && q.z0! - G.z < G.v * WARN) ?? null;
}
/** where the ones beside it are: every way that isn't open */
export const beside = (q: CaveIce): V2[] => ([['l', -1, 0], ['r', 1, 0], ['u', 0, 1], ['d', 0, -1]] as const).filter(([k]) => !q.open!.includes(k)).map(([, x, y]) => [x * BESIDE, y * BESIDE]);
/** you swing out the way you steer, a roll or a dodge counting as well, and back once it's gone by */
export function swing(rdt: number, x: number, y: number) {
  const e = (G.ev ??= [0, 0]),
    /* (just after it's by, stay out until its tail is clear) */
    on = incoming(),
    hold = G.L.pas?.rocks.some((q) => q.open && q.past && !q.bit?.gone && G.z - q.z0! < G.v * 0.18),
    /* (steering two ways at once: whichever of them is open) */
    into = on && x && y && !on.open!.includes(x < 0 ? 'l' : 'r') && on.open!.includes(y > 0 ? 'u' : 'd'),
    side = G.brl?.dir || G.dhold || (G.dodge > 0 ? G.tdir : 0) || (into ? 0 : x);
  if (!hold) {
    const to: V2 = !on ? [0, 0] : side ? [side * SWING, 0] : [0, y * SWING];
    for (const i of [0, 1] as const) e[i] += (to[i] - (i ? 0 : on ? (G.slip || 0) * Math.sign(Math.abs(to[0])) : 0) - e[i]) * Math.min(1, rdt * (on ? 6 : 3.2));
  }
  return e;
}
/** seconds' warning */
export const WARN = 1.9;
const SAY: Record<string, string> = { l: 'left', r: 'right', u: 'up', d: 'down' };
export const passTargets = (): CaveBit[] => [...(G.L.pas?.rocks ?? []), ...(G.L.pas?.drift ?? []).flatMap((q) => (q.ice ? [q.ice] : []))].flatMap((q) => (q.bit && !q.bit.gone && q.bit.sx != null ? [q.bit] : []));
/** one of them shot apart */
export function passDown(b: CaveBit) {
  b.gone = 1;
  b.hp = 0;
  /* (the bigger it is, the more it's worth) */
  const pts = b.cave.open ? 400 : b.cave.way ? 75 : b.max > 6 ? 200 : b.max > 1 ? 100 : b.ast ? 50 : 25;
  G.score += pts;
  if (b.cave.open) TROPHY.rock();
  b.cave.crum = { t: 0, dy: 0, land: false };
  /* (a flash and a ring of sparks, as big as the rock was) */
  if ((b.ast || b.cave.way) && b.sx != null) boom(b.sx, b.sy!, Math.max(18, Math.min(60, (b.sr ?? 20) * 0.7)), '#9db8f0', (b.sr ?? 0) > 34);
  popText(b.sx ?? W / 2, (b.sy ?? H / 2) - 12, `+${pts}`, '#fff3e6');
  const q = b.ast ? G.L.pas?.drift.find((d) => d.ice === b.cave) : null;
  if (q?.gold === 'ammo') {
    const got = heavier();
    popText(W / 2, H * 0.3, `In the asteroid: ${got}`, '#ffd23d', 2);
    announce(`Found in the asteroid: ${got}.`);
    tone(220, 880, 0.35, 'square', 0.06);
  } else if (q?.gold) grant(Object.assign(makePu(q.z, 0, 0, q.gold), { sx: W / 2, sy: H * 0.36 }));
  crunch(b.ast || b.cave.way ? 0.6 : 0.25, b.max > 2 ? 1.4 : 0.9, b.max > 2 ? 420 : 700);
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
  if (P.to === 'ark') {
    stepTrench(dt, on);
    if ((end - G.z) / v < DIM) G.afk = Math.max(G.afk ?? 0, 1 - Math.max(0, end - G.z) / v / DIM);
    return;
  }
  /* (leaving home for the first time, Base speaks first: your guns have been seen to, game/drops.ts) */
  const first = P.to === 'dunes';
  /* what's said, in turn */
  const WHEN = [v * (first ? 4.6 : 1.4), P.belt[0] - v * 1.2, (P.belt[0] + P.belt[1]) / 2 - v * 5.5, P.belt[1] + v * 0.8];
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
      /* (one or two hits for most, a few for the great ones: they have to go up while you're still looking at them, from Chris) */
      hp = q.k !== 'rock' ? 1 : q.r < 12 ? 1 : q.r < 20 ? 2 : q.r < 40 ? 3 : 7,
      b = (e.bit ??= { ct: 1, kind: 'ice', x: q.x, y: q.y, z: q.z, hp, max: hp, hit: 0, t: 0, sx: null, cave: e, ...(q.k === 'rock' ? { ast: q.r } : {}) });
    b.hit = Math.max(0, b.hit - dt);
    if (e.crum) e.crum.t += dt;
    if (dz < 3) b.sx = null;
  }
  /* asteroids across the way */
  for (const q of P.rocks) {
    /* (a great one closes much faster than you're flying, so it swells up out of nothing) */
    if (q.open) q.z = q.z0! + Math.max(0, q.z0! - G.z) * 0.7;
    const dz = q.z - G.z,
      hp = q.open ? GREAT : HP,
      b = (q.bit ??= { ct: 1, kind: 'ice', x: q.x, y: 0, z: q.z, hp, max: hp, hit: 0, t: 0, sx: null, cave: q });
    b.z = q.z;
    if (dz > (q.open ? 620 : 340) || dz < -20) {
      b.sx = null;
      continue;
    }
    b.hit = Math.max(0, b.hit - dt);
    if (q.crum) q.crum.t += dt;
    if (dz < 1) b.sx = null;
    if (q.open && on && !b.gone && !q.past && !q.safe && q.z0! - G.z < v * WARN) {
      q.safe = true;
      const ways = [...q.open].map((k) => SAY[k]).join(' or ');
      announce(`Asteroid coming at you! Go ${ways}.`);
      tone(520, 260, 0.35, 'sawtooth', 0.06);
      /* (the arrow down says so itself, just where this would be) */
      if (!q.open.includes('d')) hint('boulder', 'Asteroid coming! Aim the way the arrow shows and hold it there', 'Asteroid coming! Hold the side of the screen the arrow shows', () => Math.hypot(...(G.ev ?? [0, 0])) > 5);
    }
    if (!q.open && on && dz < v * 2.2 && dz > 0)
      hint('mite', 'Aim to the side the arrow shows and hold to steer round the rock, or shoot it', 'Hold the side of the screen the arrow shows to steer round the rock, or shoot it', () => Math.abs(G.lean ?? 0) > 0.5);
    if (!on || b.gone || q.past || dz >= 1.2) continue;
    q.past = 1;
    if (q.open) {
      const [ex, ey] = [(G.off || 0) + (G.ev?.[0] ?? 0), (G.lift || 0) + (G.ev?.[1] ?? 0)];
      if (Math.hypot(ex, ey) >= BIG * 0.9 + 1 && !beside(q).some(([x, y]) => Math.hypot(ex - x, ey - y) < SIDE + 1)) {
        G.score += 150;
        popText(W / 2, H * 0.3, 'Clear! +150', '#7fffd4', 1.2);
        tone(300, 900, 0.25, 'triangle', 0.07);
        continue;
      }
    } else if (Math.abs(q.x - (G.off || 0) - (G.lean || 0) * 4.5) >= ROCK_R * q.s * 0.85 + 1.1) continue;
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
