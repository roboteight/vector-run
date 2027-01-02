/* One simulation step. dt is game time (scaled by the speed option); rdt is real time. */
import { arrive as arriveBy, legTo } from './arriveFilm';
import { stepWarm } from './warm';
import { keepGoals, mark, sayGoals } from './goals';
import { keepTally, stepTally } from './tally';
import { bayAt, DASH, doorsAt, inArkSector } from '../level/orbit';
import { isFlier, isPlane, pickPlane } from './fliers';
import { inSpan, overSpan, roofSpan } from './span';
import { stepNuke } from './nuke';
import { arrive, arrived, stepOrb } from './orb';
import { krakenReady, stepKrak } from './krakenPass';
import { hint } from '../ui/hints';
import { caveRush, caveWay, stepCaves } from './caveIce';
import { stepArches } from './iceArch';
import { stepArrivals } from './arrivals';
import { incoming, landed, passWay, swing, runOn, stepPassage } from './passage';
import { stepWidow, widowReady } from './widowFar';
import { stepWreck } from './carrierWreck';
import { stepChase } from './hiveCity';
import { stepWorm, wormReady } from './worm';
import { rush, stepFlee } from './flee';
import { BORDER } from './bossShape';
import { keysFly } from './fly';
import { chaseYou } from './open';
import { diveRoom, ENTER_T, startDive, stepDive } from './dive';
import { flierHp, toughness } from './tough';
import { vr } from '../vr/flag';
import { BETA, BIOME, ECOL, F, GUN, H, pickSpecial, PU, W } from '../config';
import type { Enemy, Secret, V2, Wave } from '../types';
import { $, announce } from '../dom';
import { crunch, tone } from '../audio/sfx';
import { seaAt } from './sea';
import { burrows, dune } from '../level/dunes';
import { isPipe, openSky, biomeAt, canFree, dX, ease, FD, floorAt, groundAt, hopAt, LC, X, Y } from '../level/track';
import { cs, toScr } from '../render/camera';
import { boom, popText, stepFx } from '../render/fx';
import { P, S } from '../settings';
import { aimX, aimY, G, inp, mode } from '../state';
import { bossStep, sectorWon, startBoss } from './boss';
import { fire, foeAt, target, HEAD_HP, hurt, kill, landBolt, live, makePu, rate, rolling, ROLL_OUT, ROLL_T, shoot } from './combat';
import { devParam, enter, saveCp, sectorCp, gear } from './run';
import { sectorName } from './endless';
import { CODES } from './cheats';
import { stepHelp } from './help';
import { stepTour } from './tour';
import { radio, callOver } from '../ui/radio';
import { stepRollWarn } from '../ui/rollWarn';
import { headOn, loops, SPAWN, overFleet } from './inbound';
import { airLoot, airFoe, airHit, airOn, railAgain, stepAir } from './airfight';
import { carrierOver, carrierOwed, carrierDue, startCarrier, stepCarrier, openAhead } from './carrier';
import { spawnGround, stepGround } from './ground';
import { isGround } from './groundShape';
import { isSea } from './navyShape';
import { atSea } from '../level/ocean';
import { stepDocked, stepDocks } from './docks';
import { spawnBoat, stepBoat, stepNavy } from './navy';
import { stepArmour } from './armour';
import { startTrain, stepTrain } from './train';
import { T } from './trophies';
import { stepSpecial, stepLoaded } from './special';
import { stepGates } from './gate';
import { RULES } from '../level/rules';
import { stepTowers } from './tower';
import { bridgeAhead, stepCity, stepJumper } from './city';
import { stepArtillery } from './artillery';
import { stepConvoy } from './convoy';
import { stepEscort } from './escort';
import { stepCrash } from './crash';
import { flee, nerve } from './nerve';
import { slideNow, stepSlides } from './slide';
import { stepRays } from './rays';
import { stepStory } from './story';
import { aimSide } from '../render/world';
import { stepFlares } from './flares';
import { stepFusion } from './fusion';
import { stepHeat } from './heat';
import { pace } from './jets';
import { recharge } from './upgrades';
import { stepPacks } from './drops';
import { alliesDue, clearY, climbOut, dogPos, roofAhead, startDogfight, stepDog, stepSat, stepWing } from './support';
import { EEL_END, EEL_LAG, EEL_N, eelAng, eelAt, WATER } from './eel';

/** a standing building or forcefield within 3 seconds' flight ahead (or still around you) */
function obstacleNear() {
  const a = G.z - 20,
    b = G.z + G.v * 3;
  return !!bridgeAhead(3) || G.L.towers.some((t) => !t.gone && t.z + t.d > a && t.z < b) || G.L.gates.some((g) => !g.gone && g.z > a && g.z < b);
}

/** spawn the waves coming into range */
function spawn() {
  /* inside a secret tunnel its own waves come instead of the level's */
  const c = G.cave,
    list = c ? c.s.waves : G.L.waves;
  for (;;) {
    const i = c ? c.wi : G.wi;
    if (i >= list.length || list[i].z >= G.z + SPAWN) break;
    if (c) c.wi++;
    else G.wi++;
    /* (the level's own waves hold off while a boss attacks part-way through) */
    if (!c && G.boss) continue;
    /* (the armoured train has the stretch to itself, but for power-ups) */
    if (!c && G.train && G.train.ph !== 'dead' && list[i].type !== 'pu') continue;
    /* (never more than you can deal with: with plenty still about, an ordinary wave stays away) */
    if (!c && list[i].type !== 'pu' && list[i].type !== 'kami' && list[i].type !== 'eel' && !isSea(list[i].type) && !overFleet(list[i]) && !list[i].mini) {
      const room = crowdMax() - crowd();
      if (room < 1) continue;
      spawnWave(fewer(list[i], room));
    } else spawnWave(list[i]);
  }
}
/** how many enemies can be up at once (a long creature counts as two): few enough that you can shoot down every one. A wave
    that would make it more comes smaller, or not at all */
/** how many more there's room for */
export const crowdRoom = () => crowdMax() - crowd();
const crowdMax = () => 5 + Math.floor(G.sector / 3);
const fewer = (w: Wave, room: number): Wave =>
  w.offs.length <= room || isGround(w.type)
    ? w
    : { ...w, offs: w.offs.slice(0, room), ...(w.dz ? { dz: w.dz.slice(0, room) } : {}), ...(w.to ? { to: w.to.slice(0, room) } : {}) };
const crowd = () => {
  const seen = new Set<unknown>();
  let k = 0;
  for (const e of G.en) {
    if (e.gone || e.type === 'pu' || e.gv?.con != null || (e.dk && e.dk.t == null) || e.z < G.z + 6) continue;
    if (!e.grp) k++;
    else if (!seen.has(e.grp)) seen.add(e.grp), (k += 2);
  }
  return k;
};
/** one wave of enemies arrives (also called by a boss fight for fighters it calls in) */
/** never a stretch with nobody to shoot (Chris): when you've nearly cleared the sky and the level's next wave isn't on its way
    yet, a small, easy group comes in, of a kind that belongs where you are. Not while something bigger is happening */
let fillT = 0,
  fillN = 0;
function fillIn(dt: number) {
  const c = G.cave,
    end = c ? c.s.c0 + c.s.len - 25 : G.L.len - 60,
    list = c ? c.s.waves : G.L.waves;
  if ((fillT -= dt) > 0) return;
  if (G.boss || G.flee || ((G.L.moon || G.L.hive) && (!!G.wid || G.z > G.L.len - G.v * 14)) || G.cv || G.orb || G.kr || (G.wrm && G.wrm.kind !== 'ridge') || (G.L.worms && G.z > G.L.len - G.v * 13) || G.enter || G.rise || G.dive || (G.train && G.train.ph !== 'dead') || overFleet({ z: G.z, type: 'grub', offs: [] })) return;
  if (crowd() > 1 || G.en.some((e) => !e.gone && !e.dk && e.type === 'raider' && e.z < G.z + 6)) return;
  for (let i = c ? c.wi : G.wi; i < list.length && list[i].z < G.z + SPAWN + G.v * 0.8; i++) if (list[i].type !== 'pu') return;
  /* (clear of buildings, forcefields and forks, as the level's own waves are) */
  const ok = (z: number) =>
      z < end &&
      (!!c ||
        (!G.L.towers.some((t) => !t.gone && z > t.z - 10 && z < t.z + t.d + 8) &&
          !G.L.gates.some((g) => !g.gone && z > g.z - 20 && z < g.z + 20) &&
          !G.L.forks.some((f) => z > f.zc - 20 && z < f.zc + LC + 20))),
    z = [0, 15, 30, 45, 60, 80, 100, 120].map((d) => G.z + SPAWN - d).find(ok);
  if (z == null) return;
  const k = fillN++,
    r = Math.random,
    b = c ? 'tube' : biomeAt(z),
    n = G.sector,
    cx = (r() - 0.5) * 7,
    cy = (r() - 0.5) * 3,
    row = (m: number, gap: number, up = 1): Wave['offs'] => Array.from({ length: m }, (_, i) => [cx + (i - (m - 1) / 2) * gap, cy + (i % 2) * 2 * up - up]);
  spawnWave(
    b === 'lake' && k % 2
      ? { z, type: 'jelly', offs: row(2, 6) }
      : n > 1 && openSky(z) && k % 3 === 2 && G.wid?.b.kind !== 'leviathan'
        ? { z, type: 'raider', offs: [[-4, 2.5], [4, 3.5]], hd: true, boss: 1 }
        : k % 3 === 1
          ? G.L.hive ? { z, type: 'brood', offs: [[k % 2 ? 13 : -13, 0]] } : { z, type: 'wisp', offs: G.L.worms ? burrows(k, b === 'cave') : row(2, 6) }
          : G.L.cav
            ? biomeAt(z) === 'grot' ? { z, type: 'frostfang', offs: row(2, 14, 0) } : { z, type: 'creeper', offs: [[k % 2 ? 4 : -4, 0]] }
          : G.L.hive
            ? { z, type: 'stalker', offs: [[k % 2 ? 9 : -9, 0]] }
          : G.L.moon
            ? { z, type: 'frostfang', offs: row(2, 14, 0) }
          : G.L.worms
            ? { z, type: 'skiff', offs: row(2, 14, 0) }
            : { z, type: 'grub', offs: row(3, 4.5) },
  );
  fillT = 1.2;
}
/** you stayed on the rail when a carrier came: the fighters you'd have met out there come at you here instead, a squadron every few seconds from
    ahead, fighters and Screamers in turn. No more than you can shoot down, and never under a roof or into something bigger */
const STAY_GAP = 5.5;
function stepStay(dt: number) {
  const s = G.stay;
  if (!s) return;
  if (G.boss || G.af || (G.train && G.train.ph !== 'dead') || G.z > G.L.len - G.v * 5) {
    G.stay = null;
    return;
  }
  s.t += dt;
  const z = G.z + SPAWN;
  if (s.t < STAY_GAP || G.cave || G.enter || G.rise || G.dive || !openSky(G.z) || !openSky(z) || !openSky(z + 40)) return;
  const room = crowdMax() + 1 - crowd();
  if (room < 2) return;
  s.t = 0;
  s.n++;
  const n = Math.min(room, 3 + Math.min(2, Math.floor(G.sector / 5)));
  spawnWave({ z, type: s.n % 2 ? 'raider' : 'drone', offs: Array.from({ length: n }, (_, i): [number, number] => [(i - (n - 1) / 2) * 6, 2 + (i % 2) * 2]), hd: true, boss: 1 });
  if (s.n === 1) radio('copilot', 'More of them, dead ahead!', 'That carrier’s fighters are coming to us.');
  if (s.n >= s.of) G.stay = null;
}
export function spawnWave(w: Wave) {
  {
    if (isGround(w.type)) return spawnGround(w);
    if (isSea(w.type)) return spawnBoat(w);
    if (w.type === 'kami') {
      const [x, y] = w.offs[0];
      G.en.push({ type: 'kami', z: w.z, ox: x, oy: y, bx: x, by: y, hp: flierHp('kami'), t: 0, ph: 0, fire: 1e9, hold: 0, life: 0, hit: 0 });
      return;
    }
    if (w.type === 'pu') {
      G.en.push(makePu(w.z, w.offs[0][0], w.offs[0][1], w.kind!));
      return;
    }
    if (w.type === 'worm' || w.type === 'dragon' || w.type === 'eel') {
      /* one long body: every segment has to be shot down. Dragons are longer and tougher; the giant eel
         is longest and waits under the water until you are close */
      const eel = w.type === 'eel',
        n = eel ? EEL_N : Math.min(11, (w.type === 'dragon' ? 7 : 6) + Math.ceil(G.sector / 3)),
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
          hp: i ? flierHp(w.type) : Math.round(head * toughness(G.sector)),
          t,
          ph: 0,
          fire: eel ? 1.2 : 2 + Math.random() * 2,
          hold,
          life: 0,
          hit: 0,
          ...(eel ? { side: w.offs[0][0], u: 0, sub: 1 as const } : {}),
        });
      return;
    }
    /* a dart squad weaves in step, and shares a count for the Squad down trophy */
    const st = Math.random() * 6,
      sq = w.to ? { left: w.offs.length } : undefined,
      /* one raid a sector, where no carrier comes, loops wide round you with your squadron after it */
      dog = loops(w) && !G.L.worms && !G.L.moon && !G.L.hive,
      /* most other raids come at you head-on, from far down the track; the rest up from behind */
      head = w.type === 'raider' && headOn(w);
    /* (between worlds, never more than two fighters at once: there's plenty else to see) */
    if (G.L.pas && (w.type === 'raider' || w.type === 'shard') && G.en.filter((e) => !e.gone && (e.type === 'raider' || e.type === 'shard')).length + w.offs.length > 2) return;
    const pack = w.mini ? { n: w.offs.length, left: w.offs.length } : null;
    w.offs.forEach((o, i) => {
      /* (now and then one of a flight of raiders is something else) */
      const type = w.type === 'raider' && !G.L.pas && (!w.boss || G.L.worms || G.L.moon || G.L.hive) ? pickPlane('raider', true) : w.type;
      G.en.push({
        type,
        z: w.z + (w.dz ? w.dz[i] : w.type === 'imp' ? i * 7 : 0),
        ...(w.to ? { tx: w.to[i][0], ty: w.to[i][1], sq } : {}),
        ox: o[0],
        oy: o[1],
        bx: o[0],
        by: o[1],
        hp: flierHp(type),
        t: w.to ? st : Math.random() * 6,
        ph: i * 1.3,
        /* crystals wait a little before their first shot (fierce fighters hardly wait at all) */
        fire: w.fierce ? 0.4 + Math.random() * 0.8 : ((w.type === 'grub' ? 3 : 1) + Math.random() * 2.5) * Math.max(0.4, 1.1 - G.sector * 0.08),
        ...(w.fierce ? { fierce: 1 as const } : {}),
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
        /* (Burrowers lie still in the sand, a few metres one from the next, and fire one after another) */
        ...(w.type === 'wisp' && G.L.worms ? { nest: 0, hold: 0, hp: 1, z: w.z + i * 8, fire: 0.25 + i * 0.45 } : {}),
        /* (creepers hang from the roof of a tunnel, or from the tip of an icicle in a cavern) */
        ...(w.type === 'creeper' ? { oy: biomeAt(w.z) === 'grot' ? 12 : 1.5, by: 0, fire: 0.6 + Math.random() } : {}),
        /* enemy fighters come up from behind you and pull ahead into a loose line abreast */
        ...(w.type === 'raider'
          ? head
            ? { z: G.z + 260 + i * 14, hold: (G.L.pas ? 46 : 27) + i * 6, head: 1 as const }
            : { z: G.z - 22 - i * 9, hold: 27 + i * 6 }
          : {}),
        /* (strung out round the loop a second apart, so they come past one after another) */
        ...(dog ? { dog: 1 as const, t: 0, ph: st + i * 1.1 } : {}),
        /* (Wardens hold the track together, then dive at you one by one) */
        /* (the old friend comes in on its own, and hangs there where you can't miss it) */
        ...(w.old ? { old: 1 as const, hold: 34, hp: 5 } : {}),
        ...(pack ? { wd: { i, pack }, t: i * 1.7, hold: 54 + (i % 2) * 5 } : {}),
        life: 0,
        hit: 0,
      });
    });
    if (dog) {
      G.looped = 1;
      startDogfight(w.offs.length);
    } else if (w.old) {
      tone(880, 440, 0.35, 'square', 0.06);
    } else if (w.type === 'raider' && head) {
      radio('copilot', 'Bandits inbound, dead ahead!', "They're coming straight at us. Shoot them down.");
      tone(880, 440, 0.35, 'square', 0.06);
    } else if (w.type === 'raider') {
      radio('copilot', 'Bandits on your six!', 'They will pull ahead and strafe you. Shoot them down.');
      tone(880, 440, 0.35, 'square', 0.06);
    }
    if (w.mini) {
      radio('copilot', 'Wardens holding the track ahead!', 'They dive one at a time. Shoot each one as its nose flashes, or roll out of its way.');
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
/** seconds a Warden can stay before it gives up and climbs away; when the first of them dives, the gap to the next, how long each flashes first,
    and how fast it comes */
const WARDEN_STAY = 30,
  FIRST = 3.2,
  NEXT = 2.1,
  WIND = 1.1,
  DIVE = 40;
/** how near a Warden is to diving, 0 to 1 */
const wardenArm = (e: Enemy) => Math.max(0, Math.min(1, (e.life - (FIRST + e.wd!.i * NEXT - WIND)) / WIND));

/** seconds a hovering enemy stays before it drops away */
const stay = (e: Enemy) => (e.dog ? Infinity : e.wd ? WARDEN_STAY : e.raid ? 30 : isFlier(e.type) ? 8 : e.type === 'drone' ? 12 : e.type === 'worm' || e.type === 'dragon' ? 13 : e.type === 'eel' ? 6 : 9);

/** an enemy fighter breaks off what it's doing: to climb away over a tunnel, or to come to grief on the rock */
function breakOff(e: Enemy, hit?: 'mouth' | 'wall') {
  const a = Math.random() * Math.PI;
  e.esc = { t: 0, hit, x: Math.cos(a) * 13, y: 2 + Math.sin(a) * 11 };
  e.dog = undefined;
  e.life = 99;
  /* (so the friendlies don't call it a win) */
  if (hit !== 'wall' && !G.en.some((o) => o !== e && o.dog && !o.gone) && G.dog && G.dog.over == null) G.dog.over = G.dog.t;
}
function stepEscape(e: Enemy, dt: number, roof: number | null) {
  const q = e.esc!;
  q.t += dt;
  if (inArkSector() && G.z > doorsAt(G.sector) - 200) {
    /* (no way up in here: it opens its throttle and runs on down the ship) */
    const f = Math.min(1, dt * 2);
    e.ang = (e.ang ?? 0) * (1 - f);
    e.ox += (Math.sign(e.ox) * 3 - e.ox) * f;
    e.oy += (1.5 - e.oy) * f;
    e.z += (G.v * (G.ease ?? 1) + 30 + q.t * 90) * dt;
    if (e.z - G.z > 290 || q.t > 4) e.gone = 1;
    return;
  }
  if (q.hit === 'wall') {
    /* banked hard over, straight out into the crevasse wall */
    const s = Math.sign(e.ox) || 1;
    e.ang = -s * Math.min(1.1, q.t * 3);
    e.ox += s * (14 + q.t * 30) * dt;
    e.z += (G.v + 8) * dt;
    if (biomeAt(e.z) !== 'canyon' || hopAt(G.L, e.z)) q.hit = undefined;
    else if (Math.abs(e.ox) > canFree(e.oy)) crash(e, 'the mountainside');
    return;
  }
  if (q.hit && roof != null) {
    /* pulling up too late: into the rock round the tunnel's mouth */
    e.z += (G.v + 45) * dt;
    e.ox += (q.x! - e.ox) * Math.min(1, dt * 2.5);
    e.oy += (q.y! - e.oy) * Math.min(1, dt * 2.5);
    e.pit = Math.min(0.35, q.t * 0.5);
    e.ang = (e.ang ?? 0) * (1 - Math.min(1, dt * 3));
    if (e.z >= roof - 2) {
      e.z = roof - 2;
      crash(e, 'the tunnel wall');
    }
    return;
  }
  /* (one that's already past the mouth, far down the track, is out of the fight) */
  if (roof != null && e.z > roof && e.oy < 36) {
    e.gone = 1;
    return;
  }
  const s = { y: e.oy, dz: e.z - G.z, pit: 0 };
  climbOut(s, q.t, dt);
  e.oy = s.y;
  e.z = G.z + s.dz;
  e.pit = s.pit;
  e.ang = (e.ang ?? 0) * (1 - Math.min(1, dt * 3));
  if (e.oy > 110 || q.t > 5) e.gone = 1;
}
/** an enemy fighter hits the rock: a fireball, debris and smoke (no points: you didn't shoot it down) */
function crash(e: Enemy, into: string) {
  e.gone = 1;
  const d = e.z - G.z,
    c = cs(X(e.z) + e.ox, Y(e.z) + e.oy, e.z);
  crunch(Math.max(0.12, Math.min(0.6, 40 / (d + 40))), 0.9, 700);
  tone(120, 35, 0.5, 'sine', 0.12);
  if (c[2] < 2 || c[2] > 320) return;
  const [x, y] = toScr(W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F),
    s = Math.max(22, Math.min(60, (9 * F) / c[2]));
  boom(x, y, s, '#ff9a3d', true);
  boom(x, y, s * 0.6, '#ffe14d', true);
  announce(`An enemy fighter crashed into ${into}.`);
}

function moveEnemies(dt0: number, on: boolean) {
  /* (a shot rock flashes for a moment) */
  for (const d of G.L.deco) if (d.hit) d.hit = Math.max(0, d.hit - dt0);
  closeUp(dt0);
  /* (inside the Ark, fighters come through the bays and halls with you, and leave before a shaft) */
  const inside = inArkSector(),
    roof = inside ? null : roofAhead(200),
    shaft = inside && G.L.zones.some((q) => q.b === 'tube' && q.z0 > G.z - 5 && q.z0 < G.z + 200);
  stepDocks(dt0, on, crowd() >= crowdMax() - 1);
  stepArmour(dt0, on);
  for (const e of G.en) {
    /* a chilled enemy lives in slow time, and a frozen one hardly moves at all; one alight burns down by itself */
    const dt = dt0 * pace(e);
    if (e.frz) e.frz = Math.max(0, e.frz - dt0);
    if (e.burn && !e.gone) {
      e.burn = Math.max(0, e.burn - dt0);
      e.hp -= 1.6 * dt0;
      if (e.hp <= 0 && live(e)) kill(e);
      else e.hp = Math.max(e.hp, 0.01);
      if (e.gone) continue;
    }
    if (e.dk) {
      e.t += dt;
      e.hit = Math.max(0, e.hit - dt);
      stepDocked(e, dt);
      continue;
    }
    if (isPlane(e.type) && !e.ap && !e.gone) {
      /* a tunnel or a hall ahead: enemy fighters never follow you under a roof. They break off and climb over it,
         but about one in three leaves it too late and hits the rock round the mouth */
      if (!e.esc && shaft) breakOff(e);
      else if (!e.esc && roof != null) breakOff(e, Math.random() < 0.35 && e.z - G.z > 10 ? 'mouth' : undefined);
      /* and between mountains, now and then one misjudges its turn and flies into the wall */
      else if (!e.esc && isFlier(e.type) && e.life > 3 && Math.abs(e.ox) > 8 && e.oy < 22 && e.z - G.z > 25 && e.z - G.z < 130 && biomeAt(e.z) === 'canyon' && !hopAt(G.L, e.z + 60) && Math.random() < dt * 0.12)
        breakOff(e, 'wall');
    }
    e.t += dt;
    e.hit = Math.max(0, e.hit - dt);
    /* lost its nerve: fighters break off and climb away, the rest make off down the track */
    const away = nerve(e);
    /* (in space, with rocks to steer round and the carrier to keep in sight, nothing sits in front of you for long) */
    if (G.L.pas && !away && !e.esc && e.type !== 'pu' && !e.ap && e.hp > 0 && e.z - G.z < 85) {
      e.near = (e.near ?? 0) + dt;
      if (e.near > (e.type === 'raider' ? 8 : 5)) breakOff(e);
    }
    if (away && !e.gv && !e.ap && !e.esc) {
      if (isFlier(e.type) || (e.type === 'drone' && e.life > 1)) breakOff(e);
      else flee(e, dt);
      if (e.gone) continue;
    }
    if (e.gw != null) continue;
    if (e.gv) {
      if (isSea(e.type)) stepBoat(e, dt, on);
      else stepGround(e, dt, on);
      if (e.gone) continue;
    } else if (e.type === 'kami') {
      stepJumper(e, dt, on);
      continue;
    } else if (e.ap) airFoe(e, dt);
    else if (e.wp) airLoot(e, dt);
    else if (e.type === 'pu') e.oy = e.by + Math.sin(e.t * 2.2) * 0.5;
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
      const wet = biomeAt(e.z) === 'lake',
        /* (a piece floats half under) */
        floor = wet ? seaAt(e.ox, e.z) + 0.2 : floorAt(e.z),
        g = 30;
      if (e.drop.fl != null) {
        /* afloat: it bobs on the swell and loses its way, and you pass over it */
        e.drop.fl += dt;
        e.drop.cl += (G.v * (G.ease ?? 1) - e.drop.cl) * Math.min(1, dt * 0.9);
        e.z += (G.v * (G.ease ?? 1) - e.drop.cl) * dt;
        const deep = 2.2 * Math.exp(-e.drop.fl * 1.8) * Math.sin(e.drop.fl * 5);
        e.oy = floor - Math.max(-0.5, deep) + (S.calm ? 0 : Math.sin(e.t * 1.7 + e.idx! * 1.3) * 0.18);
        if (!wet || e.z < G.z - 4) e.gone = 1;
        continue;
      }
      e.z += (G.v - e.drop.cl) * dt;
      e.drop.vy -= g * dt;
      e.oy += e.drop.vy * dt;
      if (e.oy < floor && wet) {
        e.drop.fl = 0;
        if (e.z - G.z < 90) tone(220, 60, 0.18, 'sine', 0.05);
      } else if (e.oy < floor) {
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
        /* about 3 seconds for the head's arc; faster with the shore coming up, so it's all back under before the water runs out */
        const lake = biomeAt(G.z + e.hold + G.v * 1.7) === 'lake';
        e.u = e.u! + dt / (lake ? 3.2 : 1.2);
        const u = e.u! - i * EEL_LAG;
        /* (whatever hasn't left the water when it runs out never does) */
        if (u <= 0 && !lake && e.u! > 0.3) e.gone = 1;
        else if (u <= 0) {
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
    } else if (e.type === 'drone') {
      /* a drone out of the Leviathan's flank bay: it shoots out sideways, swings round onto the track ahead of you,
         weaves and banks there firing, then after twelve seconds climbs away */
      e.life += dt;
      const k = Math.min(1, e.life / 2.2),
        ez = k * k * (3 - 2 * k),
        pop = Math.sin(Math.min(1, e.life / 1.4) * Math.PI) * 9 * (1 - ez),
        out = e.rise ? 0 : pop * Math.sign(e.fx! - e.bx || 1);
      /* (keeping pace with you as it closes on its station) */
      e.z += G.v * dt + (G.z + e.hold - e.z) * Math.min(1, dt * (0.5 + ez * 2.5));
      const sw = Math.sin(e.t * 1.7 + e.ph),
        tx = e.bx + sw * 7,
        ty = e.by + Math.cos(e.t * 1.15 + e.ph) * 2.2;
      e.ox = e.fx! + (tx - e.fx!) * ez + out;
      e.oy = e.fy! + (ty - e.fy!) * ez + (e.rise ? pop : 0);
      e.ang = ez < 1 ? Math.sign(e.fx! - e.bx || 1) * 0.6 * (1 - ez) : -Math.cos(e.t * 1.7 + e.ph) * 0.6;
      if (e.life > 12) {
        e.by += dt * 18;
        e.fy = e.by;
        if (e.by > 45) e.gone = 1;
      }
    } else if (e.esc) {
      stepEscape(e, dt, roof);
    } else if (e.dog) {
      /* a dogfight: come up from behind, then circle you, swinging out wide and past, until shot down */
      const p = dogPos(e),
        f = Math.min(1, dt * (e.life < 2.5 ? 1.6 : 8));
      e.life += dt;
      e.ox += (p.x - e.ox) * f;
      e.oy += (p.y - e.oy) * f;
      e.z += (G.z + p.dz - e.z) * f;
      e.ang = p.ang;
    } else if (isFlier(e.type)) {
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
      if (biomeAt(e.z) === 'canyon') e.oy = clearY(e.ox, e.oy);
      if (e.life > stay(e) && inside) breakOff(e);
      else if (e.life > stay(e)) {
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
    } else if (e.nest != null) {
      /* dug in: it springs open as you come near, and stays exactly where it is */
      e.nest = Math.min(1, e.nest + (e.z - G.z < 175 ? dt * 2.4 : 0));
      e.oy = groundAt(e.z) + (biomeAt(e.z) === 'field' ? dune(e.ox, e.z) : 0) + 2.4;
    } else if (e.type === 'creeper') {
      const left = e.z - G.z;
      if (e.crp == null) {
        /* (it looks round at you, then lets go) */
        if (on && left < G.v * 1.45) {
          e.crp = 0;
          tone(1500, 500, 0.25, 'sawtooth', 0.04);
          hint('creeper', 'Creepers drop from the roof as you pass under. Shoot them, or roll clear.', 'Creepers drop from the roof as you pass under. Shoot them, or roll clear.', () => false);
        }
      } else {
        /* dropping, it comes for you, then holds its line for the last of the way, so a late roll gets you clear */
        e.crp += dt;
        const k = Math.min(1, e.crp / 0.45);
        e.z += (G.v - 36) * k * dt;
        if (left > 15) {
          const q = Math.min(1, dt * 2.8 * k);
          e.ox += ((G.off || 0) - e.ox) * q;
          e.oy += ((G.lift || 0) - 1.5 - e.oy) * q;
        }
      }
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
      /* (it won't leave the water: with land coming up, it's away early) */
      if (biomeAt(e.z + G.v * 2) !== 'lake') e.life = Math.max(e.life, 9.01);
      if (e.life > 9) {
        e.by += dt * 26;
        if (e.by > 45) e.gone = 1;
      }
    } else if (e.wd?.dive) {
      /* on its way: it follows you until it's close, then holds its line, so a late roll gets you clear */
      const left = e.z - G.z;
      e.z += (G.v - DIVE) * dt;
      if (left > 17) {
        const k = Math.min(1, dt * 2.6);
        e.ox += ((G.off || 0) - e.ox) * k;
        e.oy += ((G.lift || 0) - e.oy) * k;
      }
    } else if (e.wd) {
      if (e.z < G.z + e.hold) {
        e.z = G.z + e.hold;
        e.life += dt;
      }
      e.ox = e.bx + Math.sin(e.t * 0.9) * 1.4;
      e.oy = e.by + Math.cos(e.t * 1.3) * 0.7;
      e.arm = wardenArm(e);
      if (e.life > stay(e)) {
        e.by += dt * 16;
        if (e.by > 45) e.gone = 1;
      } else if (on && e.arm >= 1) {
        e.wd.dive = 1;
        tone(320, 980, 0.5, 'sawtooth', 0.05);
      }
    } else {
      if (e.z < G.z + e.hold) {
        e.z = G.z + e.hold;
        e.life += dt;
      }
      e.ox = e.bx + Math.sin(e.t * 1.1 + e.ph) * 5;
      e.oy = e.by + Math.cos(e.t * 0.9 + e.ph) * 2.5;
      if (e.pop) {
        /* (let out of a troop carrier: it flies out to its place) */
        const k = ease(Math.min(1, e.t / 1.2));
        e.ox = e.pop.x + (e.ox - e.pop.x) * k;
        e.oy = e.pop.y + (e.oy - e.pop.y) * k;
      }
      /* after 9 seconds they drop away */
      if (e.life > stay(e)) {
        e.by += dt * 16;
        if (e.by > 45) e.gone = 1;
      }
    }
    /* on the suspension bridge nothing flies through the ropes or the towers: planes and rays go over the top, the rest keep to the road */
    if (!e.ap && !e.wp && !e.gv && !e.drop && e.type !== 'pu') {
      if (isFlier(e.type) || e.type === 'manta') e.oy = Math.max(e.oy, overSpan(e.ox, e.z));
      else {
        const roof = roofSpan(e.z);
        e.ox = inSpan(e.ox, e.z);
        if (e.oy > roof) {
          /* (one that's climbing away waits until it's past the tower) */
          e.by -= e.oy - roof;
          if (e.fy != null) e.fy = e.by;
          e.oy = roof;
        }
      }
    }
    const d = e.z - G.z;
    if (on && !away && !e.ap && !e.gv && d > 18 && d < 150 && e.life < stay(e) && e.type !== 'pu' && e.type !== 'imp' && e.crp == null && (e.nest ?? 1) >= 1 && !e.wd && !e.idx && !e.sub) {
      e.fire -= dt;
      if (e.fire <= 0) {
        if (isPlane(e.type)) {
          /* twin cannons */
          shoot(e, -2);
          shoot(e, 2);
        } else if (e.type === 'orb' || e.type === 'dragon') {
          shoot(e, -5);
          shoot(e, 0);
          shoot(e, 5);
        } else shoot(e, 0);
        e.fire = rate(e) * (e.fierce ? 0.6 : 1);
      }
    }
    /* (fighters still coming up from behind haven't reached you, they're overtaking) */
    if (d < 1.2 && !e.dog && !e.ap && !e.wp && !e.esc && !((isFlier(e.type) || e.type === 'jeep') && !e.life)) {
      /* reached the mech: collect a power-up, or take the hit (checked against where you've side-stepped to) */
      /* (a dragon's bouncing ball hits you if it's in your lane, whatever the height of its bounce, unless you're
         climbing over it) */
      const reach = e.drop
        ? Math.abs(e.ox - (G.off || 0)) < 3.8 && e.oy - (G.lift || 0) < 4
        : Math.hypot(e.ox - (G.off || 0) - (G.ev?.[0] ?? 0), e.oy - (G.lift || 0) - (G.ev?.[1] ?? 0)) < (e.type === 'pu' ? 6 : 4.5);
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
          /* (it pays better because it's the harder way: from sector 3, hulks and darts are waiting in it) */
          /* (not for a fork that's already behind you, as after a checkpoint) */
          if (G.sector >= RULES.from && G.z < f.zc + 20) {
            spawnWave({ z: f.zc + LC + 95, type: 'imp', offs: [[-3, 0], [3, 0], [0, 2]] });
            spawnWave({ z: f.zc + LC + 125, type: 'orb', offs: [[0, 1]] });
          }
          popText(W / 2, H * 0.2 + 22, 'Bonus path!', ECOL.pu, 1.6);
          /* (no crystals adrift inside the Ark) */
          for (let i = 0; i < (inArkSector() ? 0 : 7); i++)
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
          G.en.push(makePu(f.zc + LC + 150, 0, 0, pickSpecial(Math.random(), G.sector)));
        }
      }
    }
  }
}

export function checkpoints() {
  const L = G.L;
  /* (the last checkpoint was passed as the carrier came, and you've fought it since: a retry from there doesn't bring it back. In sector 9 that
     was two carrier fights in a row) */
  if (G.cp?.cv && carrierOver()) {
    G.cp = { ...G.cp, cv: undefined, gl: keepGoals() };
    saveCp(G.cp);
  }
  for (const f of L.flags)
    if (!f.hit && G.z >= f.z) {
      f.hit = 1;
      G.cp = {
        seed: G.seed,
        lay: G.L.seed,
        sector: G.sector,
        ...gear(),
        st: G.g0,
        ...(L.pas ? { pas: L.pas.to } : {}),
        tly: keepTally(),
        pace: G.tr?.pace,
        gl: keepGoals(),
        ...(carrierOwed() ? { cv: 1 as const } : {}),
        z: f.z,
        n: f.n,
        of: L.nflags,
        boss: f.boss,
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
/** a hidden path or a sideways fork close enough to steer for (side: where the hidden path is; 0 for a fork) */
export function leanable(): { side: number } | null {
  if (mode !== 'play' || G.boss || G.cave || G.af || G.dive) return null;
  const s = G.L.secrets.find((s) => !s.done && s.z - G.z > -4 && s.z - G.z < 170);
  if (s) return { side: s.side };
  const r = slideNow();
  if (r) return { side: -r.s };
  const m = caveWay() ?? passWay();
  if (m) return { side: -Math.sign(m.x) || 1 };
  return G.L.forks.some((f) => !f.v && !f.s && f.zc - G.z > -2 && f.zc - G.z < 160) ? { side: 0 } : null;
}
/** which way to lean: only while a hidden path is coming up, toward the side you're steering (arrow keys or
    A and D held, or the reticle out toward that edge) */
function leanWant() {
  if (mode !== 'play' || G.boss || G.cave) return 0;
  const s = G.L.secrets.find((s) => !s.done && s.z - G.z > -4 && s.z - G.z < 140);
  /* (a rockslide: over to whichever side you steer, all the way) */
  if (!s) return slideNow() || caveWay() || passWay() ? steerSide() : 0;
  /* gently at first, then fully as the wall comes up */
  /* (more from the start in VR, where a slight drift is hard to notice) */
  const lo = vr.on ? 0.65 : 0.35,
    ramp = lo + (1 - lo) * Math.min(1, Math.max(0, 1 - (s.z - G.z) / 140));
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
  if (vertical) return aimY() < H * 0.38 ? 1 : aimY() > H * 0.62 ? -1 : 0;
  return aimX() > W * 0.62 ? 1 : aimX() < W * 0.38 ? -1 : 0;
}

/** on the rail your craft floats a little toward wherever you aim, and eases back as your aim comes back to the middle: how far, across
    and up (half that in a headset, and slower; not at all with Reduce motion). It never adds to a dodge, a roll or a drift you're steering */
const FLOAT: V2 = [2.8, 1.3];
function floatWant(): V2 {
  if (S.calm || mode !== 'play' || G.brl || G.dhold || G.dodge > 0 || G.af || G.fin || Math.abs(G.lean || 0) > 0.05 || Math.abs(G.fk || 0) > 0.2) return [0, 0];
  const k = vr.on ? 0.5 : 1,
    /* (nothing in the middle third, so small corrections don't move you) */
    past = (v: number) => Math.sign(v) * Math.min(1, Math.max(0, Math.abs(v) - 0.2) / 0.6);
  return [past((aimX() / W) * 2 - 1) * FLOAT[0] * k, -past((aimY() / H) * 2 - 1) * FLOAT[1] * k];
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
/** cracked walls: a spoken hint as one comes up, and aiming at it as you reach it smashes in */
function secrets(on: boolean, dt: number) {
  if (!on || G.boss || G.cave || G.dive) return;
  for (const s of G.L.secrets) {
    if (s.done) continue;
    const ahead = s.z - G.z,
      side = s.side < 0 ? 'left' : 'right';
    if (!s.told && ahead > 0 && ahead < Math.max(170, G.boss ? 0 : G.v * 9)) {
      s.told = 1;
      const where =
          s.surf === 'canyon'
            ? `Cracked rock, ${side} wall.`
            : isPipe(s)
              ? `A giant open pipe, in the water on the ${side}.`
            : ['field', 'city', 'road'].includes(s.surf)
              ? `Cracked windows in the building on the ${side}.`
              : s.surf === 'tube'
                ? `A cracked hatch, ${side} wall.`
                : `Cracked windows, ${side} wall.`,
        what = s.skip === 'warden' ? 'the Wardens' : 'an ambush';
      radio('base', 'Base to Guard Vector One, a hidden path has been found ahead.', `${where} Aim ${side} to ${isPipe(s) ? 'fly in' : 'break in'} and skip ${what}.`);
    }
    const last = G.z >= s.z - 4;
    if (last || G.z >= s.z - diveRoom()) {
      /* aimed at the wall (for a moment, or right as you reach it), or drifted over toward it */
      const aimed = (s.side < 0 ? aimX() < W * 0.3 : aimX() > W * 0.7) || (G.lean ?? 0) * s.side > 0.5;
      s.aim = aimed ? (s.aim ?? 0) + dt : 0;
      if (aimed && (last || s.aim > 0.2)) {
        callOver(/hidden path/);
        startDive(s);
        return;
      }
      if (last) {
        /* (the call from base is over once you've flown past, too) */
        s.done = 1;
        callOver(/hidden path/);
      }
    }
  }
}
/** through the wall: in the dark, you are carried to the tunnel's own stretch of track, past the end of the level */
function enterCave(s: Secret) {
  G.cave = { s, wi: 0 };
  G.dog = null;
  G.z = s.c0;
  G.en = [];
  G.bul = [];
  const rock = s.surf === 'canyon',
    what = s.skip === 'warden' ? 'the Wardens' : 'the ambush';
  G.enter = { t: 0, side: s.side, rock };
  popText(W / 2, H * 0.22, rock ? 'Secret tunnel!' : isPipe(s) ? 'Into the pipe!' : 'Going underground!', rock ? ECOL.pu : GUN, 1.8);
  announce(
    rock
      ? `You smashed through the rock into a secret tunnel. Fight your way through; it comes out past ${what}.`
      : isPipe(s)
        ? `You flew into the giant pipe. It runs down under the water. Fight your way through; it comes out past ${what}.`
      : `You smashed through the wall into a building. Its floor ramps down into a tunnel underground. Fight your way through; it comes out past ${what}.`,
  );
  T.secret();
  mark('secret');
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
  G.en.push(makePu(G.z + 26, -3, 0, 'inv'), makePu(G.z + 26, 3, 0, 'mag'), makePu(G.z + 46, 0, 0, pickSpecial(Math.random(), G.sector)));
  G.fx.push({ k: 'flash', x: W / 2, y: H / 2, r: 500, col: '#ffffff', t: 0, life: 0.35 });
  const skipped = s.skip === 'warden' ? 'Wardens skipped' : 'Ambush skipped';
  popText(W / 2, H * 0.22, `Secret passage +${bonus}`, ECOL.pu, 2);
  popText(W / 2, H * 0.3, skipped, GUN, 2.2);
  announce(`You burst up out of the ground, ${Math.round(s.to - s.z)} metres further on. ${skipped}. ${bonus} bonus points. Just ahead: invincibility and a magnet side by side, then a special weapon.`);
  tone(440, 1320, 0.4, 'triangle', 0.08);
}

/** (dev only) the runs whose cheats from the link have been turned on, and whose dogfight has been staged */
let cheated: object | null = null,
  staged: object | null = null;
/** dev only: ?dogfight=raiders,drones stages a dogfight a couple of seconds into the run: those fighters, and a
    carrier through its portal (offered as usual) */
function devDogfight() {
  if (!import.meta.env.DEV) return;
  const q = devParam('dogfight');
  if (q == null || staged === G || mode !== 'play' || !G.live) return;
  /* (it needs open sky: skips straight along to the first long stretch of it) */
  if (G.boss || G.cave || G.enter || G.rise || G.dive) return;
  if (!openAhead(700)) {
    let z = G.z,
      from = z;
    for (; z < G.L.len && z - from < 760; z += 20) if (!openSky(z)) from = z + 20;
    if (z - from < 760) return;
    G.z = from + 20;
    const wi = G.L.waves.findIndex((w) => w.z > G.z + 50);
    G.wi = wi < 0 ? G.L.waves.length : wi;
  }
  staged = G;
  const [nr, nd] = q.split(',').map((v) => Math.max(0, Math.min(12, parseInt(v) || 0)));
  const g = G;
  window.setTimeout(() => {
    if (G !== g || mode !== 'play') return;
    const r = nr || (q ? 0 : 5),
      d = nd ?? 4;
    if (r) spawnWave({ z: G.z + 40, type: 'raider', offs: Array.from({ length: r }, (_, i) => [(i - (r - 1) / 2) * 7, 4 + (i % 2) * 2] as [number, number]) });
    for (let i = 0; i < d; i++) {
      const ox = (i % 2 ? 1 : -1) * (8 + i * 3),
        oy = 5 + i;
      G.en.push({ type: 'drone', z: G.z + 70 + i * 6, ox, oy, fx: ox, fy: oy, bx: ox, by: oy, hold: 50 + i * 6, hp: flierHp('drone'), t: 0, ph: i * 1.4, fire: 3, life: 1, hit: 0 });
    }
    /* (and a carrier comes, to start the dogfight) */
    startCarrier(Math.max(3, G.sector));
  }, 2500);
}
/** (in beta, and dev) ?cheat=unstoppable,armed,armedtothecore turns those cheats on as each run starts (names as typed in
    play; an unknown one is reported in the console) */
function devCheats() {
  if (!(BETA || import.meta.env.DEV) || cheated === G || mode !== 'play' || !G.live) return;
  cheated = G;
  for (const c of (devParam('cheat') ?? '').split(',').map((s) => s.trim().toLowerCase()).filter((c) => c && c !== 'none'))
    if ((c.startsWith('unstop') && G.unstop) || (c === 'armedtothecore' && G.loaded) || (c === 'armed' && G.tr?.cp)) {
      /* (already on, brought back by a checkpoint: typing it again would switch it off) */
    } else if (CODES[c]) CODES[c]();
    else console.warn(`Unknown cheat in the link: ${c}`);
}
export function update(dt: number, rdt: number) {
  const on = G.live && mode === 'play';
  if (stepNuke(rdt)) return;
  stepHelp();
  stepLoaded();
  devCheats();
  devDogfight();
  if (import.meta.env.DEV) stepTour(rdt);
  /* the dogfight offer holds the game still while you choose (the music plays on); only the offer itself, and
     the carrier hanging in the sky, carry on */
  if (G.af?.ph === 'offer') {
    stepAir(dt, rdt, on);
    return;
  }
  /* (in a dogfight the rail waits where you left it) */
  const air = airOn();
  if (!air && on && !G.boss) carrierDue();
  stepCarrier(dt, on, air);
  if (G.dive) {
    const s = G.dive.s;
    if (stepDive(dt)) enterCave(s);
  } else if (!air) {
    /* (the run into the Ark Citadel) */
    if (inArkSector() && !G.fin) {
      const to = !G.flee && G.z < bayAt(G.sector) ? DASH : 1;
      G.ease = (G.ease ?? 1) + (to - (G.ease ?? 1)) * Math.min(1, dt * 1.4);
    }
    G.z += G.v * (G.ease ?? 1) * rush() * caveRush() * dt;
  }
  if (G.flee && stepFlee(rdt)) {
    G.flee = null;
    sectorWon();
    /* (no flight home this time: straight on, so the lights come back up) */
    if (!G.fin) G.afk = 0;
    $('#hud').style.opacity = '';
    return;
  }
  /* (the film of the Ark's end has begun: nothing else happens this step) */
  if (G.cut) return;
  if (G.cave && G.z >= G.cave.s.c0 + G.cave.s.len) exitCave();
  if (G.rise && (G.rise.t += rdt) > RISE_T + 2) G.rise = null;
  if (G.enter && (G.enter.t += rdt) > ENTER_T) G.enter = null;
  if (!air) spawn();
  if (!air && on) stepStay(dt);
  if (!air && on) fillIn(dt);
  moveEnemies(dt, on);
  if (!air) stepTrain(dt, on);
  if (!air) stepNavy(dt, on);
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
    if (b.due) chaseYou(b);
    if (b.ay && !b.dec) b.vy += b.ay * dt;
    if (b.rkt && (b.tt = (b.tt ?? 0) + dt) >= 0.05) {
      b.tt = 0;
      (b.trail ??= []).unshift([b.x, b.y, b.z]);
      if (b.trail.length > 16) b.trail.pop();
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    if (air) {
      /* in a dogfight a shot can come from any side: it hits you if it passes close, wherever you are */
      if (airHit(b, on)) b.gone = 1;
    } else if (b.z <= G.z + 0.6) {
      if (on && !b.dec && G.inv <= 0 && Math.hypot(b.x - X(G.z) - (G.off || 0) - (G.ev?.[0] ?? 0), b.y - Y(G.z) - (G.lift || 0) - (G.flo?.[1] ?? 0) - (G.ev?.[1] ?? 0)) < (b.fan || b.ice === 1 ? 5.5 : 3.2)) hurt();
      b.gone = 1;
    }
  }
  stepRollWarn(dt);
  for (const b of G.bo) {
    b.t += rdt;
    /* (a shot keeps to the line it was fired on: it never turns to follow what it's going to hit) */
    if (b.t >= b.dur) {
      b.done = 1;
      if (on) landBolt(b);
    }
  }
  G.bo = G.bo.filter((b) => !b.done);
  stepTally(dt);
  sayGoals(dt, on);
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
  stepHeat(rdt);
  if (on) stepFusion(dt);
  /* novas recharge: one every 25 seconds, up to 3 */
  if (on && G.bombs < 3) {
    G.nc += (dt * recharge()) / 25;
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
    G.slip = (G.slip || 0) + (tgt - (G.slip || 0)) * Math.min(1, rdt * (G.brl ? 10 : 16));
    const flo = (G.flo ??= [0, 0]),
      fw = floatWant();
    for (const i of [0, 1] as const) flo[i] += (fw[i] - flo[i]) * Math.min(1, rdt * (vr.on ? 1.4 : 2.4));
    G.off = G.slip + flo[0];
    /* with a hidden path coming up, the craft drifts the way you steer, further the closer the wall gets */
    const ln = (G.lean = (G.lean || 0) + (leanWant() - (G.lean || 0)) * Math.min(1, rdt * 4));
    /* and with a fork coming up, toward the branch you're steering for */
    const fd = forkDrift(rdt);
    const ev = swing(rdt, incoming() ? steerSide() : 0, incoming() ? steerSide(true) : 0);
    G.dx = G.off + ln * 4 + fd[0] + ev[0];
    G.dy = fd[1] + flo[1] + ev[1];
    /* a true barrel roll spins the view once round (not with Reduce motion; in VR, vr/vr.ts turns you instead) */
    if (G.brl) {
      G.brl.t += rdt;
      if (G.brl.t >= ROLL_T) G.brl = null;
    }
    G.brlCool = Math.max(0, (G.brlCool ?? 0) - rdt);
    const spin = G.brl && !S.calm && !vr.on && S.rolls === 'true' ? -G.brl.dir * Math.PI * 2 * ease(G.brl.t / ROLL_T) : 0;
    G.droll = (S.calm ? 0 : (-G.slip / 4.5) * 0.45 - flo[0] * 0.025 - ln * 0.14 - ev[0] * 0.03) + spin;
  }
  G.inv = Math.max(0, G.inv - dt);
  G.hurt = Math.max(0, G.hurt - rdt);
  G.shake = Math.max(0, G.shake - rdt);
  stepWarm(rdt);
  G.rec = G.rec.map((r) => Math.max(0, r - rdt * 7)) as [number, number];
  G.ct -= dt;
  if (G.ct <= 0) G.combo = 0;
  /* bank into curves */
  const want = S.calm ? 0 : Math.max(-0.2, Math.min(0.2, (dX(G.z + 45) - dX(G.z)) * -2.5));
  G.roll += (want - G.roll) * Math.min(1, rdt * 3);
  const sh = G.shake * 22;
  G.shx = (Math.random() - 0.5) * sh;
  G.shy = (Math.random() - 0.5) * sh;
  stepAir(dt, rdt, on);
  if (!G.cave && !air) forks(on);
  if (!air) secrets(on, dt);
  if (on) {
    alliesDue();
    stepSat(dt);
  }
  stepGates(dt);
  if (!air) stepCity(dt, on);
  if (G.crash || !air) stepCrash(dt, on);
  if (!air) stepSlides(dt, on);
  if (!air) stepRays(dt, on);
  stepStory(on);
  if (!air) stepConvoy(dt, on);
  if (!air) stepEscort(dt, on);
  if (G.orb || !air) stepOrb(dt, on);
  stepKrak(dt, on);
  stepWidow(dt, on);
  stepArrivals(on);
  stepPassage(dt, on);
  /* (down on the ice moon: there it is, getting away) */
  if (G.L.moon && !G.boss) runOn(8);
  /* (the far end of a flight between worlds: straight down into the sector it leads to) */
  if (landed()) {
    T.flown();
    sectorCp(G.sector, true);
    enter();
    G.afk = 1;
    popText(W / 2, H * 0.22, sectorName(), ECOL.pu, 2);
    announce(`${sectorName()}.`);
    if (!G.endless) arriveBy(legTo(G.sector));
    return;
  }
  if (!air) stepArches(dt, on);
  if (!air) stepCaves(dt, on);
  stepWorm(dt, on);
  if (!air) stepChase(dt, on);
  if (!air) stepWreck(dt);
  if (!air) stepArtillery(dt, on);
  stepTowers(dt, rdt, on);
  stepPacks(dt, on);
  stepFlares(dt, on);
  stepWing(dt);
  stepDog(dt);
  if (on) {
    const k = inp.keys,
      /* (W A S D aim too, except while they fly your craft) */
      l = keysFly() ? {} : k,
      kx = (k.ArrowRight || l.d ? 1 : 0) - (k.ArrowLeft || l.a ? 1 : 0),
      ky = (k.ArrowDown || l.s ? 1 : 0) - (k.ArrowUp || l.w ? 1 : 0);
    /* in VR the controller aims, and can point past the edges of the flat view */
    if (!vr.on) {
      /* (in a dogfight the keys move the reticle more slowly over a target, so it's easier to stay on it) */
      const v = air && (kx || ky) && target() ? 250 : 440;
      inp.rx = Math.max(10, Math.min(W - 10, inp.rx + kx * v * rdt));
      inp.ry = Math.max(10, Math.min(H - 10, inp.ry + ky * v * rdt));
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
          const place = zb === 'lake' && atSea(G.L, G.z + 20) ? 'Open ocean' : zb === 'tube' && G.cave && isPipe(G.cave.s) ? 'Undersea pipe' : zb === 'tube' && inArkSector() ? 'Service shaft' : zb === 'cave' && G.L.bore ? 'The worm’s tunnel' : zb === 'cave' && G.L.cav ? 'Ice tunnel' : zb === 'grot' && G.L.cav && G.z / G.v > 90 ? 'The frozen lake' : zb === 'field' && G.L.hive ? 'Hive city' : zb === 'field' && G.L.moon ? 'Frozen moon' : zb === 'space' && G.L.pas ? (G.L.pas.tr ? 'Over the mothership' : 'Deep space') : BIOME[zb];
          popText(W / 2, 96, place, P()[0]);
          announce(`Entering ${place}.`);
        }
        G.zb = zb;
      }
    }
    /* checkpoints and the boss wait while you are off the main track in a secret tunnel */
    /* (Dogfight mode has none: your place in the main game stays as it was) */
    if (!G.cave && !air && !G.dfOnly && !G.endless) checkpoints();
    /* a boss never turns up while you're climbing over something or about to meet a building or forcefield: it
       waits until you're clear */
    const clear = !air && !G.clFor && Math.abs(G.lift || 0) < 1 && !obstacleNear();
    if (clear && !G.boss && !G.cave && !G.dfOnly && G.L.mid && !G.midDone && G.z >= G.L.mid.z && G.z < G.L.mid.end) startBoss(true);
    if (G.dfOnly && !air && G.z >= G.L.len) railAgain();
    if (clear && !G.L.pas && !G.boss && !G.flee && !G.cave && G.z >= G.L.len && (!G.train || G.train.ph === 'dead')) {
      G.train = null;
      /* (the Gyre rolls in first, and is fought from where it stops) */
      /* (and the Kraken is there already, closing up as you reach it) */
      const kind = BORDER[(G.sector - 1) % BORDER.length],
        ball = kind === 'devourer' ? wormReady() : kind === 'kraken' ? krakenReady() : kind === 'widow' || kind === 'maw' || kind === 'reaper' || kind === 'hydra' || kind === 'vesper' || kind === 'stormcrow' || kind === 'ironclad' || kind === 'icebreaker' || kind === 'whiteout' || kind === 'hivequeen' || kind === 'bastion' || kind === 'leviathan' ? widowReady() : arrived();
      if (kind === 'kraken' || kind === 'devourer') ball && startBoss(false, ball);
      else if (kind !== 'gyre' || ball) startBoss(false, ball);
      else if (!G.orb) arrive();
    }
    const tr = G.L.train;
    if (tr && !G.train && !G.trainDone && !G.boss && !G.cave && !air && !G.dfOnly && G.z >= tr.z && G.z < tr.end - G.v * 12) startTrain();
    /* (a boss waits on the rail while you're off in a dogfight) */
    /* (circling the War Machine, it carries on walking and turning while you fly round it) */
    /* (nor does the Gyre stir from where it stopped while you choose) */
    if (G.boss && (!air || G.af?.bs) && !(G.boss.here && (G.af as { ph: string } | null | undefined)?.ph === 'offer')) bossStep(dt, rdt);
    /* (the scenery comes back up after a boss breaks off) */
    else if (G.arena) G.arena = Math.max(0, G.arena - rdt * 0.5);
  } else if (mode === 'title' && G.z > G.L.len) {
    /* attract mode behind the title menu loops the sector */
    G.z = 0;
    G.wi = 0;
    G.en = [];
    G.bul = [];
    G.dog = null;
  }
}
