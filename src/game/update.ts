/* One simulation step. dt is game time (scaled by the speed option); rdt is real time. */
import { vr } from '../vr/flag';
import { BIOME, ECOL, GUN, H, pickSpecial, PU, TYPES, W, WARDEN_BIG } from '../config';
import type { Enemy, Secret } from '../types';
import { announce } from '../dom';
import { crunch, tone } from '../audio/sfx';
import { biomeAt, dX, ease, FD, floorAt, LC, X, Y } from '../level/track';
import { popText, stepFx } from '../render/fx';
import { P, S } from '../settings';
import { G, inp, mode } from '../state';
import { bossStep, startBoss } from './boss';
import { fire, foeAt, HEAD_HP, hurt, kill, landBolt, live, makePu, rate, rolling, ROLL_OUT, ROLL_T, shoot } from './combat';
import { saveCp } from './run';
import { radio, radioOff } from '../ui/radio';
import { T } from './trophies';
import { stepSpecial, stepChest } from './special';
import { stepGates } from './gate';
import { stepTowers } from './tower';
import { aimSide } from '../render/world';
import { stepFlares } from './flares';
import { stepPacks } from './drops';
import { alliesDue, dogPos, openAt, startDogfight, stepDog, stepSat, stepWing } from './support';
import { EEL_END, EEL_LAG, EEL_N, eelAng, eelAt, WATER } from './eel';

/** a standing building or forcefield within 3 seconds' flight ahead (or still around you) */
function obstacleNear() {
  const a = G.z - 20,
    b = G.z + G.v * 3;
  return G.L.towers.some((t) => !t.gone && t.z + t.d > a && t.z < b) || G.L.gates.some((g) => !g.gone && g.z > a && g.z < b);
}

/** spawn the waves coming into range */
function spawn() {
  /* inside a secret tunnel its own waves come instead of the level's */
  const c = G.cave,
    list = c ? c.s.waves : G.L.waves;
  for (;;) {
    const i = c ? c.wi : G.wi;
    if (i >= list.length || list[i].z >= G.z + 200) break;
    if (c) c.wi++;
    else G.wi++;
    const w = list[i];
    if (w.type === 'pu') {
      G.en.push(makePu(w.z, w.offs[0][0], w.offs[0][1], w.kind!));
      continue;
    }
    if (w.type === 'worm' || w.type === 'dragon' || w.type === 'eel') {
      /* one long body: every segment has to be shot down. Dragons are longer and tougher; the giant eel
         is longest and waits under the water until you are close */
      const eel = w.type === 'eel',
        n = eel ? EEL_N : Math.min(14, (w.type === 'dragon' ? 9 : 8) + G.sector),
        grp = { n, left: n },
        t = Math.random() * 6,
        hold = eel ? 50 : 34 + Math.random() * 8,
        [bx, by] = eel ? [0, 0] : w.offs[0],
        head = HEAD_HP[w.type];
      for (let i = 0; i < n; i++)
        G.en.push({
          type: w.type,
          grp,
          idx: i,
          z: w.z + (eel ? 0 : i * 1.4),
          ox: bx,
          oy: eel ? WATER - 8 : by,
          bx,
          by,
          hp: i ? TYPES[w.type].hp : head,
          t,
          ph: 0,
          fire: eel ? 1.2 : 2 + Math.random() * 2,
          hold,
          life: 0,
          hit: 0,
          ...(eel ? { side: w.offs[0][0], u: 0, sub: 1 as const } : {}),
        });
      continue;
    }
    /* a dart squad weaves in step, and shares a count for the Squad down trophy */
    const st = Math.random() * 6,
      sq = w.to ? { left: w.offs.length } : undefined,
      /* out in the open, raiders circle you in a dogfight instead of strafing past */
      dog = w.type === 'raider' && openAt(w.z),
      /* about half of all raids come at you head-on, from far down the track, instead of up from behind */
      head = w.type === 'raider' && Math.random() < 0.5;
    w.offs.forEach((o, i) =>
      G.en.push({
        type: w.type,
        z: w.z + (w.dz ? w.dz[i] : w.type === 'imp' ? i * 7 : 0),
        ...(w.to ? { tx: w.to[i][0], ty: w.to[i][1], sq } : {}),
        ox: o[0],
        oy: o[1],
        bx: o[0],
        by: o[1],
        hp: TYPES[w.type].hp,
        t: w.to ? st : Math.random() * 6,
        ph: i * 1.3,
        /* crystals wait a little before their first shot */
        fire: (w.type === 'grub' ? 3 : 1) + Math.random() * 2.5,
        /* yellow mines, violet hulks and lantern jellies hover ahead of you for a while; glider rays sweep
           across at a steady distance */
        hold:
          w.type === 'wisp' || w.type === 'orb' || w.type === 'jelly'
            ? 42 + Math.random() * 28
            : w.type === 'manta'
              ? 34 + i * 7
              : 0,
        /* rays cross from the side they start on; jellies rise from below */
        ...(w.type === 'manta' ? { side: -o[0], ox: o[0] * 34, bx: o[0] * 34 } : {}),
        ...(w.type === 'jelly' ? { oy: o[1] - 12 } : {}),
        /* enemy fighters come up from behind you and pull ahead into a loose line abreast */
        ...(w.type === 'raider'
          ? head
            ? { z: G.z + 260 + i * 14, hold: 27 + i * 6, head: 1 as const }
            : { z: G.z - 22 - i * 9, hold: 27 + i * 6 }
          : {}),
        /* (strung out round the loop a second apart, so they come past one after another) */
        ...(dog ? { dog: 1 as const, t: 0, ph: st + i * 1.1 } : {}),
        /* the Warden: a giant hulk that holds the track until it's shot down */
        ...(w.mini ? { big: WARDEN_BIG, hp: wardenHp(), hold: 50, fire: 2.2 } : {}),
        life: 0,
        hit: 0,
      }),
    );
    if (dog) startDogfight(w.offs.length);
    else if (w.type === 'raider' && head) {
      radio('Base to Guard Vector One, enemy fighters inbound, dead ahead!', "They're coming straight at you. Shoot them down.");
      tone(880, 440, 0.35, 'square', 0.06);
    } else if (w.type === 'raider') {
      radio('Base to Guard Vector One, enemy fighters on your six!', 'They will pull ahead and strafe you. Shoot them down.');
      tone(880, 440, 0.35, 'square', 0.06);
    }
    if (w.mini) {
      radio('Base to Guard Vector One, a Warden holds the track ahead.', 'Heavy armour and wide spreads of plasma. Take it down.');
      tone(110, 70, 0.8, 'sawtooth', 0.1);
    }
  }
}
/** dragons and giant eels close up over a segment shot out of the body: each segment's place along the body
    counts only the segments left, and eases there over about a second, so the parts behind slide forward and
    join on again (a worm splits in two instead: see breakWorm) */
function closeUp(dt: number) {
  const bodies = new Map<object, Enemy[]>();
  for (const e of G.en)
    if (e.grp && !e.gone && !e.drop && (e.type === 'dragon' || e.type === 'eel')) {
      const l = bodies.get(e.grp) || [];
      l.push(e);
      bodies.set(e.grp, l);
    }
  for (const l of bodies.values()) {
    l.sort((u, v) => u.idx! - v.idx!);
    l.forEach((e, r) => (e.rank = e.rank == null ? r : e.rank + (r - e.rank) * Math.min(1, dt * 2.5)));
  }
}

/** seconds to climb out of the ground after a hidden path */
export const RISE_T = 1.4;
/** how long the swing into a hidden path takes */
export const ENTER_T = 0.7;
/** how many hits the Warden takes */
const wardenHp = () => 22 + G.sector * 6;
/** seconds the Warden holds the track before it gives up and climbs away */
const WARDEN_STAY = 30;

/** seconds a hovering enemy stays before it drops away */
const stay = (e: Enemy) => (e.dog ? Infinity : e.big ? WARDEN_STAY : e.type === 'raider' ? 8 : e.type === 'worm' || e.type === 'dragon' ? 13 : e.type === 'eel' ? 6 : 9);

function moveEnemies(dt: number, on: boolean) {
  /* (a shot rock flashes for a moment) */
  for (const d of G.L.deco) if (d.hit) d.hit = Math.max(0, d.hit - dt);
  closeUp(dt);
  for (const e of G.en) {
    e.t += dt;
    e.hit = Math.max(0, e.hit - dt);
    if (e.type === 'pu') e.oy = e.by + Math.sin(e.t * 2.2) * 0.5;
    else if (e.type === 'grub') {
      e.ox = e.bx + Math.sin(e.t * 1.3 + e.ph) * 2;
      e.oy = e.by + Math.sin(e.t * 3 + e.ph) * 0.6;
    } else if (e.type === 'imp') {
      /* dart ships charge straight at you, closing on the middle of the track while keeping their place in the squad */
      e.z -= 32 * dt;
      const k = Math.min(1, dt * 0.7);
      e.bx -= (e.bx - (e.tx ?? 0)) * k;
      e.by -= (e.by - (e.ty ?? 0)) * k;
      e.ox = e.bx + Math.sin(e.t * 7) * 0.8;
      e.oy = e.by;
    } else if (e.drop) {
      /* a dragon's ball broken loose: it falls to the floor (a tunnel's is lower) and bounces along the track
         toward you, keeping its place across it, each bounce peaking about level with you so the ones in your
         path always have to be dealt with */
      const floor = floorAt(e.z),
        g = 30;
      e.z -= 14 * dt;
      e.drop.vy -= g * dt;
      e.oy += e.drop.vy * dt;
      if (e.oy < floor) {
        e.oy = floor;
        e.drop.vy = Math.sqrt(2 * g * (1.5 - floor));
        if (e.z - G.z < 60) tone(140, 70, 0.06, 'sine', 0.05);
      }
    } else if (e.type === 'worm' || e.type === 'dragon') {
      /* the body snakes: each segment follows the one in front a beat later. Dragons coil slower and
         wider, rising and diving as they go */
      const dr = e.type === 'dragon',
        i = dr ? (e.rank ?? e.idx!) : e.idx!,
        p = e.piece,
        s = e.t * (p ? p.f : dr ? 1.1 : 1.5) - i * (dr ? 0.5 : 0.6),
        /* a piece shot off a worm drifts clear over a second and a half, writhing as it goes */
        k = p ? Math.min(1, (e.t - p.t0) / 1.5) : 0;
      if (e.z < G.z + e.hold + i * 1.4) {
        e.z = G.z + e.hold + i * 1.4 + Math.sin(s * 0.8) * 1.5;
        e.life += dt;
      }
      e.ox = e.bx + Math.sin(s) * (dr ? 11 : 9) + (p ? p.vx * k + Math.sin(e.t * 7 - i * 1.1) * 1.6 * k : 0);
      e.oy =
        e.by +
        (dr ? Math.sin(s * 1.3) * 5 + 1.5 : Math.sin(s * 1.7) * 3 + Math.cos(s * 0.6) * 1.5) +
        (p ? p.vy * k + Math.cos(e.t * 6 - i * 0.9) * 1.1 * k : 0);
      if (e.life > stay(e)) {
        e.by += dt * 16;
        if (e.by > 45) e.gone = 1;
      }
    } else if (e.type === 'eel') {
      /* the giant eel waits under the water until it is in range, then pours itself across the track: up on
         one side, arched overhead, and down into the water on the far side, every segment following the
         head along the same path, whatever has been shot off it */
      const i = e.rank ?? e.idx!;
      if (e.u! > 0 || e.z <= G.z + e.hold) {
        /* about 3 seconds for the head's arc; faster if the water runs out under it */
        const lake = biomeAt(e.z) === 'lake' || biomeAt(e.z + 10) === 'lake';
        e.u = e.u! + dt / (lake ? 3.2 : 1.2);
        const u = e.u! - i * EEL_LAG;
        if (u <= 0) {
          e.sub = 1;
          e.oy = WATER - 8;
          e.z = G.z + e.hold;
        } else {
          const [x, y, zz] = eelAt(u, e.side!);
          e.ox = x;
          e.oy = y + Math.sin(e.t * 3 - i * 0.6) * 0.4;
          e.z = G.z + e.hold + zz;
          e.ang = eelAng(u, e.side!);
          e.sub = e.oy < WATER - 0.4 ? 1 : undefined;
        }
        /* dived out of sight */
        if (u > EEL_END) e.gone = 1;
      }
    } else if (e.type === 'raider' && e.life < 90 && !openAt(G.z + 40)) {
      /* a roof ahead (a tunnel, a hall): enemy fighters never follow you under one. Any still up break off and
         climb away */
      e.dog = undefined;
      e.life = 99;
      e.bx = e.ox;
      e.by = e.oy;
      e.hold = Math.max(10, e.z - G.z);
      /* (so the friendlies don't call it a win) */
      if (G.dog && G.dog.over == null) G.dog.over = G.dog.t;
    } else if (e.dog) {
      /* a dogfight: come up from behind, then circle you, swinging out wide and past, until shot down */
      const p = dogPos(e),
        f = e.life < 2.5 ? Math.min(1, dt * 1.6) : 1;
      e.life += dt;
      e.ox += (p.x - e.ox) * f;
      e.oy += (p.y - e.oy) * f;
      e.z += (G.z + p.dz - e.z) * f;
      e.ang = p.ang;
    } else if (e.type === 'raider') {
      /* enemy fighters overtake you, settle ahead and weave, banking into each turn, then break away upward
         after eight seconds */
      const at = G.z + e.hold;
      /* (or, head-on, close in from far ahead, fast, and pull up into the same line) */
      if (!e.life && e.head && e.z > at) e.z = Math.max(at, e.z - 70 * dt);
      else if (!e.life && e.z < at) e.z = Math.min(at, e.z + (G.v + 55) * dt);
      else {
        e.z = at;
        e.life += dt;
      }
      const sw = Math.sin(e.t * 1.25 + e.ph);
      e.ox = e.bx + sw * 5;
      e.oy = e.by + Math.cos(e.t * 0.8 + e.ph) * 1.5;
      e.ang = -Math.cos(e.t * 1.25 + e.ph) * 0.5;
      if (e.life > stay(e)) {
        e.by += dt * 18;
        e.ang = (e.bx < 0 ? 1 : -1) * 0.7;
        e.bx += (e.bx < 0 ? -1 : 1) * dt * 12;
        if (e.by > 45) e.gone = 1;
      }
    } else if (e.type === 'manta') {
      /* glider rays hold their distance and sweep across in about five seconds, rising in a shallow arc */
      if (e.z < G.z + e.hold) {
        e.z = G.z + e.hold;
        e.life += dt;
      }
      const p = Math.min(1.2, e.life / 5);
      e.ox = e.bx + e.side! * 68 * p;
      e.oy = e.by + Math.sin(Math.PI * Math.min(1, p)) * 4 + Math.sin(e.t * 4.5) * 0.3;
      if (p >= 1.2) e.gone = 1;
    } else if (e.type === 'jelly') {
      /* lantern jellies rise from below, then pulse and drift */
      if (e.z < G.z + e.hold) {
        e.z = G.z + e.hold;
        e.life += dt;
      }
      const rise = Math.min(1, e.t / 3),
        pulse = Math.sin(e.t * 2.4 + e.ph);
      e.ox = e.bx + Math.sin(e.t * 0.6 + e.ph) * 3;
      e.oy = e.by - 12 * (1 - rise * rise * (3 - 2 * rise)) + pulse * 0.6;
      if (e.life > 9) {
        e.by += dt * 10;
        if (e.by > 45) e.gone = 1;
      }
    } else {
      if (e.z < G.z + e.hold) {
        e.z = G.z + e.hold;
        e.life += dt;
      }
      e.ox = e.bx + Math.sin(e.t * 1.1 + e.ph) * 5;
      e.oy = e.by + Math.cos(e.t * 0.9 + e.ph) * 2.5;
      /* after 9 seconds they drop away */
      if (e.life > stay(e)) {
        e.by += dt * 16;
        if (e.by > 45) e.gone = 1;
      }
    }
    const d = e.z - G.z;
    if (on && d > 18 && d < 150 && e.life < stay(e) && e.type !== 'pu' && e.type !== 'imp' && !e.idx && !e.sub) {
      e.fire -= dt;
      if (e.fire <= 0) {
        if (e.big)
          /* the Warden: a wide fan of five, more often than any hulk */
          for (const a of [-10, -5, 0, 5, 10]) shoot(e, a);
        else if (e.type === 'raider') {
          /* twin cannons */
          shoot(e, -2);
          shoot(e, 2);
        } else if (e.type === 'orb' || e.type === 'dragon') {
          shoot(e, -5);
          shoot(e, 0);
          shoot(e, 5);
        } else shoot(e, 0);
        e.fire = rate(e) * (e.big ? 0.55 : 1);
      }
    }
    /* (fighters still coming up from behind haven't reached you, they're overtaking) */
    if (d < 1.2 && !e.dog && !(e.type === 'raider' && !e.life)) {
      /* reached the mech: collect a power-up, or take the hit (checked against where you've side-stepped to) */
      /* (a dragon's bouncing ball hits you if it's in your lane, whatever the height of its bounce, unless you're
         climbing over it) */
      const reach = e.drop
        ? Math.abs(e.ox - (G.off || 0)) < 3.8 && e.oy - (G.lift || 0) < 4
        : Math.hypot(e.ox - (G.off || 0), e.oy - (G.lift || 0)) < (e.type === 'pu' ? 6 : 4.5);
      if (on && reach) {
        if (e.type === 'pu' || (G.pw.inv > 0 && !e.sub)) {
          /* a power-up is collected; while invincible, anything else you fly into is smashed */
          e.sx ??= W / 2;
          e.sy ??= H / 2;
          e.sr ??= 20;
          kill(e);
        } else if (G.inv <= 0 && !(e.grp && e.type !== 'worm' && e.idx !== 0 && rolling())) hurt();
      }
      e.gone = 1;
    }
  }
}

function forks(on: boolean) {
  const L = G.L;
  for (const f of L.forks) {
    const ahead = f.zc - G.z;
    if (!f.warned && on && ahead < 200 && ahead > 0) {
      f.warned = 1;
      const how = f.v ? 'up or down' : 'left or right';
      popText(W / 2, H * 0.2, `Fork ahead: steer ${how}`, GUN, 2.4);
      announce(`Fork ahead. Steer or aim ${how} to drift onto a path. The gold glow marks the bonus path.`);
    }
    /* hovering enemies clear out of the way before a fork */
    if (ahead > 0 && ahead < 150) for (const e of G.en) if (e.hold && e.life < stay(e)) e.life = stay(e);
    if (!f.s && G.z >= f.zc - 2) {
      f.s = aimSide(f);
      G.fkHeld = f.s * Math.abs(G.fkV === f.v ? (G.fk ?? 0) : 0);
      if (on) {
        const nm = f.v ? (f.s > 0 ? 'Upper' : 'Lower') : f.s < 0 ? 'Left' : 'Right';
        popText(W / 2, H * 0.2, nm + ' path', GUN, 1.4);
        announce(`${nm} path.`);
        tone(600, 900, 0.15, 'triangle', 0.07);
        if (f.s === f.rich) {
          T.bonus();
          popText(W / 2, H * 0.2 + 22, 'Bonus path!', ECOL.pu, 1.6);
          for (let i = 0; i < 7; i++)
            L.deco.push({
              z: f.zc + LC + 40 + i * 14,
              x: Math.sin(i * 1.3) * 4,
              y: Math.cos(i * 1.7) * 3,
              r: 0.6,
              a: i,
              sp: 1.5,
              cr: 1,
              hp: 1,
              hit: 0,
            });
          /* the bonus path hides a special weapon */
          G.en.push(makePu(f.zc + LC + 150, 0, 0, pickSpecial(Math.random())));
        }
      }
    }
  }
}

function checkpoints() {
  const L = G.L;
  for (const f of L.flags)
    if (!f.hit && G.z >= f.z) {
      f.hit = 1;
      G.cp = {
        seed: G.seed,
        sector: G.sector,
        score: G.score,
        bombs: G.bombs,
        sp: { ...G.sp },
        tier: G.tier,
        ammo: G.ammo,
        z: f.z,
        n: f.n,
        of: L.nflags,
        boss: f.boss,
        air: G.air,
        airK: G.airK,
      };
      saveCp(G.cp);
      popText(W / 2, H * 0.2, f.boss ? 'Checkpoint: boss ahead' : `Checkpoint ${f.n} of ${L.nflags}`, ECOL.pu, 1.8);
      announce(f.boss ? 'Checkpoint reached. Boss ahead.' : `Checkpoint ${f.n} of ${L.nflags} reached.`);
      tone(660, 990, 0.18, 'triangle', 0.08);
      tone(990, 1320, 0.22, 'triangle', 0.07, 0.12);
    }
}

/** the magnet: power-ups ahead drift into your path, and red crystals close ahead fly in and count as shot */
function magnet(dt: number) {
  const ox = G.off || 0,
    pull = Math.min(1, dt * 3);
  for (const e of G.en) {
    if (e.type !== 'pu' || e.gone) continue;
    const d = e.z - G.z;
    if (d > 0 && d < 90) {
      e.bx += (ox - e.bx) * pull;
      e.by += (0 - e.by) * pull;
      e.ox += (ox - e.ox) * pull;
    }
  }
  for (const c of G.L.deco) {
    if (!c.cr || c.gone) continue;
    const d = c.z - G.z;
    if (d < 0 || d > 45) continue;
    c.x += (ox - c.x) * pull;
    c.y += (0 - c.y) * pull;
    if (d < 6 && c.sx != null) kill(c);
  }
}

/* ---------- secret tunnels ---------- */
/** cracked walls in the crevasse: a spoken hint as one comes up, and aiming at it as you reach it smashes in */
/** which way to lean: only while a hidden path is coming up, toward the side you're steering (arrow keys or
    A and D held, or the reticle out toward that edge) */
function leanWant() {
  if (mode !== 'play' || G.boss || G.cave) return 0;
  const s = G.L.secrets.find((s) => !s.done && s.z - G.z > -4 && s.z - G.z < 140);
  if (!s) return 0;
  /* gently at first, then fully as the wall comes up */
  const ramp = 0.35 + 0.65 * Math.min(1, Math.max(0, 1 - (s.z - G.z) / 140));
  return steerSide() * ramp;
}
/** which way you're steering, left (-1) or right (1): arrow keys or A and D held, or the reticle out toward that
    edge (or, with vertical, up (1) or down (-1): arrow keys or W and S, or the reticle toward the top or bottom) */
function steerSide(vertical = false) {
  const k = inp.keys,
    dir = vertical
      ? (k.ArrowUp || k.w ? 1 : 0) - (k.ArrowDown || k.s ? 1 : 0)
      : (k.ArrowRight || k.d ? 1 : 0) - (k.ArrowLeft || k.a ? 1 : 0);
  if (dir) return dir;
  if (vertical) return inp.ry < H * 0.38 ? 1 : inp.ry > H * 0.62 ? -1 : 0;
  return inp.rx > W * 0.62 ? 1 : inp.rx < W * 0.38 ? -1 : 0;
}

/** how far the mech drifts toward a fork's branch before the split (at most this far) */
const FORK_PULL = 4.5;
/** the drift toward a fork's branch, as [across, up]: steering eases you toward a branch as the fork comes up (the
    closer, the further); the drift picks the branch at the split, then hands over to the rail as it veers that way */
function forkDrift(dt: number): [number, number] {
  if (mode !== 'play' || G.boss || G.cave) {
    G.fk = 0;
    return [0, 0];
  }
  let want = 0,
    v: 0 | 1 = 0,
    after = 0;
  for (const f of G.L.forks) {
    const ahead = f.zc - G.z;
    if (!f.s && ahead > -2 && ahead < 160) {
      v = f.v;
      want = steerSide(!!f.v) * FORK_PULL * (0.3 + 0.7 * Math.min(1, Math.max(0, 1 - ahead / 160)));
      break;
    }
    if (f.s && ahead <= 2 && -ahead < LC) {
      /* past the split: keep whatever lead the rail's own veer hasn't caught up with yet */
      v = f.v;
      after = 1;
      want = f.s * Math.max(0, Math.abs(G.fkHeld ?? 0) - FD(Math.max(0, -ahead)));
      break;
    }
  }
  G.fk = after ? want : (G.fk ?? 0) + (want - (G.fk ?? 0)) * Math.min(1, dt * 3);
  G.fkV = v;
  return v ? [0, G.fk] : [G.fk, 0];
}
function secrets(on: boolean) {
  if (!on || G.boss || G.cave) return;
  for (const s of G.L.secrets) {
    if (s.done) continue;
    const ahead = s.z - G.z,
      side = s.side < 0 ? 'left' : 'right';
    if (!s.told && ahead > 0 && ahead < 170) {
      s.told = 1;
      const where =
          s.surf === 'canyon'
            ? `Cracked rock, ${side} wall.`
            : s.surf === 'field' || s.surf === 'lake'
              ? `Cracked windows in the building on the ${side}.`
              : s.surf === 'tube'
                ? `A cracked hatch, ${side} wall.`
                : `Cracked windows, ${side} wall.`,
        what = s.skip === 'warden' ? 'the Warden' : 'an ambush';
      radio('Base to Guard Vector One, a hidden path has been found ahead.', `${where} Aim ${side} to break in and skip ${what}.`);
    }
    if (G.z >= s.z - 4) {
      /* aimed at the wall, or drifted over toward it */
      const aimed = (s.side < 0 ? inp.rx < W * 0.3 : inp.rx > W * 0.7) || (G.lean ?? 0) * s.side > 0.5;
      s.done = aimed ? 2 : 1;
      /* the call from base is over whether you took the path or flew past it */
      radioOff();
      if (aimed) enterCave(s);
    }
  }
}
/** smash through: you are carried to the tunnel's own stretch of track, past the end of the level */
function enterCave(s: Secret) {
  G.cave = { s, wi: 0 };
  G.dog = null;
  G.z = s.c0;
  G.en = [];
  G.bul = [];
  const rock = s.surf === 'canyon',
    col = rock ? '#ffe9c4' : '#c8f6ff',
    what = s.skip === 'warden' ? 'the Warden' : 'the ambush';
  /* a clean cut: a quick dip to dark, then the view swings in from the side you broke through, with a
     spray of debris streaming past that side instead of a screen-filling flash */
  G.enter = { t: 0, side: s.side, rock };
  for (let i = 0; i < 18; i++)
    G.fx.push({
      k: 'shard',
      x: s.side < 0 ? W * (0.05 + Math.random() * 0.25) : W * (0.7 + Math.random() * 0.25),
      y: H * (0.35 + Math.random() * 0.45),
      vx: -s.side * (60 + Math.random() * 160) + s.side * 420,
      vy: (Math.random() - 0.6) * 200,
      g: 300,
      drag: 0.97,
      a: Math.random() * 6,
      va: (Math.random() - 0.5) * 12,
      l: 4 + Math.random() * 8,
      col,
      t: 0,
      life: 0.8,
    });
  /* rock crunches; glass and metal shatter higher */
  crunch(0.6, 1.1, rock ? 500 : 2600);
  tone(90, 40, 0.6, 'sawtooth', 0.12);
  if (!rock) tone(2400, 900, 0.35, 'triangle', 0.06);
  popText(W / 2, H * 0.22, rock ? 'Secret tunnel!' : 'Going underground!', rock ? ECOL.pu : GUN, 1.8);
  announce(
    rock
      ? `You smashed through the rock into a secret tunnel. Fight your way through; it comes out past ${what}.`
      : `You smashed through the wall into a building. Its floor ramps down into a tunnel underground. Fight your way through; it comes out past ${what}.`,
  );
  T.secret();
}
/** out the other side: back on the main track further down, with a bonus and a special weapon just ahead */
function exitCave() {
  const s = G.cave!.s;
  G.cave = null;
  G.z = s.to;
  /* forks you went round are settled, so the track ahead doesn't shift under you */
  for (const f of G.L.forks) if (f.zc < G.z && !f.s) f.s = f.rich;
  while (G.wi < G.L.waves.length && G.L.waves[G.wi].z < G.z + 30) G.wi++;
  G.en = [];
  G.bul = [];
  G.dog = null;
  G.inv = Math.max(G.inv, 2.5);
  /* you come up out of the ground: the view rises out of a hole in the floor, with rock or rubble flying */
  const rock = s.surf === 'canyon';
  G.rise = { t: 0, z: s.to, rock };
  for (let i = 0; i < 26; i++)
    G.fx.push({
      k: 'shard',
      x: W * (0.15 + Math.random() * 0.7),
      y: H + 10,
      vx: (Math.random() - 0.5) * 260,
      vy: -260 - Math.random() * 380,
      g: 620,
      drag: 0.985,
      a: Math.random() * 6,
      va: (Math.random() - 0.5) * 14,
      l: 4 + Math.random() * 9,
      col: rock ? '#ffe9c4' : '#9fdcff',
      t: 0,
      life: 1.1,
    });
  crunch(0.9, 1.3, rock ? 400 : 900);
  tone(60, 160, 1.1, 'sawtooth', 0.1);
  const bonus = 1500;
  G.score += bonus;
  /* the treasure at the end: invincibility and a magnet side by side (fly between them to get both), then a
     special weapon */
  G.en.push(makePu(G.z + 26, -3, 0, 'inv'), makePu(G.z + 26, 3, 0, 'mag'), makePu(G.z + 46, 0, 0, pickSpecial(Math.random())));
  G.fx.push({ k: 'flash', x: W / 2, y: H / 2, r: 500, col: '#ffffff', t: 0, life: 0.35 });
  const skipped = s.skip === 'warden' ? 'Warden skipped' : 'Ambush skipped';
  popText(W / 2, H * 0.22, `Secret passage +${bonus}`, ECOL.pu, 2);
  popText(W / 2, H * 0.3, skipped, GUN, 2.2);
  announce(`You burst up out of the ground, ${Math.round(s.to - s.z)} metres further on. ${skipped}. ${bonus} bonus points. Just ahead: invincibility and a magnet side by side, then a special weapon.`);
  tone(440, 1320, 0.4, 'triangle', 0.08);
}

export function update(dt: number, rdt: number) {
  const on = G.live && mode === 'play';
  G.z += G.v * dt;
  if (G.cave && G.z >= G.cave.s.c0 + G.cave.s.len) exitCave();
  if (G.rise && (G.rise.t += rdt) > RISE_T + 2) G.rise = null;
  if (G.enter && (G.enter.t += rdt) > ENTER_T) G.enter = null;
  spawn();
  moveEnemies(dt, on);
  for (const d of G.dust) {
    d.z -= G.v * dt;
    if (d.z < 1.5) {
      d.z = 110 + Math.random() * 30;
      d.x = (Math.random() - 0.5) * 30;
      d.y = (Math.random() - 0.5) * 18;
    }
  }
  for (const y of G.L.pylons) if (y.fallT != null && y.fallT < 1) y.fallT += rdt * 1.4;
  for (const b of G.bul) {
    /* shots destroyed last frame (by the nuke or by gunfire) must not land */
    if (b.gone) continue;
    b.t += dt;
    b.hit = Math.max(0, b.hit - dt);
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    if (b.z <= G.z + 0.6) {
      if (on && !b.dec && G.inv <= 0 && Math.hypot(b.x - X(G.z) - (G.off || 0), b.y - Y(G.z) - (G.lift || 0)) < 3.2) hurt();
      b.gone = 1;
    }
  }
  for (const b of G.bo) {
    b.t += rdt;
    if (b.o && live(b.o) && !b.o.ff) {
      b.x1 = b.o.sx;
      b.y1 = b.o.sy;
    }
    if (b.t >= b.dur) {
      b.done = 1;
      if (on) landBolt(b);
    }
  }
  G.bo = G.bo.filter((b) => !b.done);
  G.en = G.en.filter((e) => !e.gone);
  G.bul = G.bul.filter((b) => !b.gone);
  stepFx(rdt);
  G.pw.spread = Math.max(0, G.pw.spread - dt);
  G.pw.rapid = Math.max(0, G.pw.rapid - dt);
  for (const k of ['inv', 'mag'] as const) {
    if (!G.pw[k]) continue;
    const was = G.pw[k];
    G.pw[k] = Math.max(0, was - dt);
    if (was > 2 && G.pw[k] <= 2) announce(`${PU[k]} running out.`);
    if (!G.pw[k]) {
      announce(`${PU[k]} over.`);
      tone(660, 330, 0.25, 'triangle', 0.05);
    }
  }
  if (G.pw.mag > 0 && on) magnet(dt);
  stepSpecial(dt, on);
  /* novas recharge: one every 25 seconds, up to 3 */
  if (on && G.bombs < 3) {
    G.nc += dt / 25;
    if (G.nc >= 1) {
      G.nc = 0;
      G.bombs++;
      popText(W / 2, H - 120, 'Nova ready', ECOL.pu, 1.2);
      announce(`Nova recharged. ${G.bombs} ready.`);
    }
  } else G.nc = 0;
  G.dodge = Math.max(0, (G.dodge || 0) - rdt);
  {
    /* a tap side-steps and comes back; holding Shift keeps the mech over on that side until released */
    /* (a barrel roll swoops out to that side and arcs back onto the rail as the spin finishes) */
    const tgt = G.brl
      ? G.brl.dir * ROLL_OUT * Math.sin(Math.PI * Math.min(1, G.brl.t / ROLL_T))
      : G.dhold
        ? G.dhold * 4.5
        : G.dodge > 0
          ? G.tdir * 4.5
          : 0;
    G.off = (G.off || 0) + (tgt - (G.off || 0)) * Math.min(1, rdt * (G.brl ? 10 : 16));
    /* with a hidden path coming up, the craft drifts the way you steer, further the closer the wall gets */
    const ln = (G.lean = (G.lean || 0) + (leanWant() - (G.lean || 0)) * Math.min(1, rdt * 4));
    /* and with a fork coming up, toward the branch you're steering for */
    const fd = forkDrift(rdt);
    G.dx = G.off + ln * 4 + fd[0];
    G.dy = fd[1];
    /* a barrel roll spins the view once round (not with Reduce motion, nor in VR, where the world never turns
       on its own) */
    if (G.brl) {
      G.brl.t += rdt;
      if (G.brl.t >= ROLL_T) G.brl = null;
    }
    G.brlCool = Math.max(0, (G.brlCool ?? 0) - rdt);
    const spin = G.brl && !S.calm && !vr.on ? -G.brl.dir * Math.PI * 2 * ease(G.brl.t / ROLL_T) : 0;
    G.droll = (S.calm ? 0 : (-G.off / 4.5) * 0.45 - ln * 0.14) + spin;
  }
  G.inv = Math.max(0, G.inv - dt);
  G.hurt = Math.max(0, G.hurt - rdt);
  G.shake = Math.max(0, G.shake - rdt);
  G.rec = G.rec.map((r) => Math.max(0, r - rdt * 7)) as [number, number];
  G.ct -= dt;
  if (G.ct <= 0) G.combo = 0;
  /* bank into curves */
  const want = S.calm ? 0 : Math.max(-0.2, Math.min(0.2, (dX(G.z + 45) - dX(G.z)) * -2.5));
  G.roll += (want - G.roll) * Math.min(1, rdt * 3);
  const sh = G.shake * 22;
  G.shx = (Math.random() - 0.5) * sh;
  G.shy = (Math.random() - 0.5) * sh;
  if (!G.cave) forks(on);
  secrets(on);
  if (on) {
    alliesDue();
    stepSat(dt);
    stepChest(dt);
  }
  stepGates(dt);
  stepTowers(dt, rdt, on);
  stepPacks(dt, on);
  stepFlares(dt, on);
  stepWing(dt);
  stepDog(dt);
  if (on) {
    const k = inp.keys,
      kx = (k.ArrowRight || k.d ? 1 : 0) - (k.ArrowLeft || k.a ? 1 : 0),
      ky = (k.ArrowDown || k.s ? 1 : 0) - (k.ArrowUp || k.w ? 1 : 0);
    /* in VR the controller aims, and can point past the edges of the flat view */
    if (!vr.on) {
      inp.rx = Math.max(10, Math.min(W - 10, inp.rx + kx * 440 * rdt));
      inp.ry = Math.max(10, Math.min(H - 10, inp.ry + ky * 440 * rdt));
    }
    if (inp.dual)
      for (const g of [0, 1]) {
        inp.gCool[g] -= rdt;
        if (inp.gCool[g] <= 0 && (inp.gFire[g] || foeAt(inp.ax[g], inp.ay[g]))) fire(g);
      }
    else {
      inp.cool -= rdt;
      if (inp.cool <= 0 && (inp.kFire || inp.pFire || foeAt())) fire();
    }
    {
      const zb = biomeAt(G.z + 20);
      if (zb !== G.zb) {
        if (G.zb && !G.boss) {
          popText(W / 2, 96, BIOME[zb], P()[0]);
          announce(`Entering ${BIOME[zb]}.`);
        }
        G.zb = zb;
      }
    }
    /* checkpoints and the boss wait while you are off the main track in a secret tunnel */
    if (!G.cave) checkpoints();
    /* the boss never turns up while you're climbing over something or about to meet a building or forcefield:
       it waits until you're clear */
    if (!G.boss && !G.cave && G.z >= G.L.len && !G.clFor && (G.lift || 0) < 1 && !obstacleNear()) startBoss();
    if (G.boss) bossStep(dt, rdt);
  } else if (mode === 'title' && G.z > G.L.len) {
    /* attract mode behind the title menu loops the sector */
    G.z = 0;
    G.wi = 0;
    G.en = [];
    G.bul = [];
    G.dog = null;
  }
}
