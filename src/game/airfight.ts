/* Dogfights off the rail. When an enemy carrier comes through its portal (game/carrier.ts), the game holds still and two
   buttons offer a dogfight: Join Dog Fight (or aim up and hold it there) breaks off the rail and climbs into a disc of
   open sky where everyone flies free; Stay on Rail keeps you on the track. The War Machine's charge can also take you
   off the rail, to circle it. Your Guard squadron comes with you: each picks a bandit to chase, and the bandits
   turn on them as well as on you. How you fly is an option: your craft follows the enemy and you just aim and shoot,
   as on the rail (Auto-follow); or you steer the whole time, with a boost, a brake and a light assist that keeps you
   on a fighter's tail (Free flight: the usual way). Near the edge of the
   arena your craft eases round to follow its curve, whatever you do, until you steer back in. When the last bandit is down (or they run, after a minute and a half), you fly back onto the rail where you
   left it, and the track carries on.
   In VR the offer and the steering are the headset's own (vr/vr.ts): you steer with a thumbstick, so the reticle
   only aims; the view stays level and eases after your craft's nose, turns are gentler, and the trip back to the rail
   happens in the dark, all for comfort. */
import { mark } from './goals';
import { raiseTowers, ringClear, roundTower, stepTowers, towerPush, towerStops } from './towers';
import { takeAll } from './drops';
import { isHive } from '../level/moon';
import { atSea } from '../level/ocean';
import { isPlane, isUnit, planeName, planeSpd, wantLifter } from './fliers';
import { heldStep, krakenHolds } from './kraken';
import { ALLY, F, H, KINDS, pickSpecial, TYPES, W } from '../config';
import { sendArmour } from './armour';
import { hullPush, placeBoss, ringFor } from './open';
import { SQUAD } from './support';
import { flies, keysFly, keyStick } from './fly';
import { isBoss, leadAt, stepFollow, trailSlot } from './follow';
import { byPad, byTouch } from '../ui/hints';
import { crunch, howl, tone } from '../audio/sfx';
import { announce, $ } from '../dom';
import { biomeAt, dX, groundAt, X, Y } from '../level/track';
import { cs, toScr } from '../render/camera';
import { boom, popText } from '../render/fx';
import { S } from '../settings';
import { aimX, aimY, G, inp, mode } from '../state';
import type { AirAlly, AirFight, AirPilot, CarrierGun, Enemy, V3 } from '../types';
import { radio } from '../ui/radio';
import { vr } from '../vr/flag';
import { hurt, kill, makePu, rate, target } from './combat';
import { leaveWreck } from './carrierWreck';
import { maxShield } from './upgrades';
import { shipName } from './flotilla';
import { carrierFoeDown, carrierTargets, carrierPush, carrierStay, CV_NAME, foeHp, openAhead } from './carrier';
import { look } from './bossShape';
import { WATER } from './eel';
import { cvWorld } from './carrierShape';
import { over } from '../ui/menu';

/** (round a boss in the open) the arena */
const R_BOSS = 430,
  /** (the Hydra's is wider and higher: it's big, and needs room to get round) */
  R_HYDRA = 640,
  /** (the Leviathan's lagoon: room to get right round a hull 190 long, and for it to surface somewhere new) */
  R_LEV = 760;
/** the arena: its radius, and how high above the ground its floor and ceiling are */
const R = 900,
  /** (and with a carrier in the middle of it) */
  R_CV = 1200,
  FLOOR = 12,
  CEIL = 300;
/** your speed, and theirs */
const YOU_SPD = 58,
  FOE_SPD = 52,
  ALLY_SPD = 56;
/** how long the offer stands, how long you hold your aim up to take it, and the climb out */
const OFFER_T = 7,
  HOLD_T = 0.6,
  CHOOSE_T = 0.7,
  IN_T = 1.8,
  BACK_T = 2.6;

/** (VR) how fast your craft and the view may turn, in radians a second, and how fast you slide round a target */
const VR_TURN = 0.8,
  VR_VIEW = 0.65,
  VR_ORBIT = 36,
  /** (VR) how hard the other fighters turn, against the flat game */
  VR_FOE = 0.55,
  /** (VR) and the most the one you're following turns: slower than your view can */
  VR_PREY = 0.45;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const fwd = (a: AirPilot | { yaw: number; pitch: number }): V3 => [
  Math.sin(a.yaw) * Math.cos(a.pitch),
  Math.sin(a.pitch),
  Math.cos(a.yaw) * Math.cos(a.pitch),
];
const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const at = (a: AirPilot): V3 => [a.x, a.y, a.z];

/** a dogfight is on (past the offer): the rail waits and the camera is yours */
export const airOn = () => !!G.af && G.af.ph !== 'offer';

/* ---------- the offer ---------- */

/** enemy fighters taken into the arena: every fighter and drone still up */
const isFoe = (e: Enemy) => isPlane(e.type) && !e.gone;

/** an enemy squadron has come in: offer a dogfight */
export function offerAirFight(quiet = false, boss = false) {
  if ((!S.dogfight && !quiet && !G.dfOnly) || G.af || mode !== 'play') return;
  /* (never from a tunnel or under any other roof) */
  if (!boss && !openAhead(20)) return;
  G.af = {
    ph: 'offer',
    t: 0,
    up: 0,
    z0: 0,
    ground: 0,
    c: [0, 0, 0],
    R,
    floor: 0,
    ceil: 0,
    p: [0, 0, 0],
    yaw: 0,
    pitch: 0,
    bank: 0,
    tgt: null,
    warn: 0,
    allies: [],
    stash: [],
  };
  if (quiet) return;
  offerText(false);
  $('#h-dfo-t').textContent = G.cv ? 'Enemy carrier ahead' : 'Enemy squadron';
  $('#h-dfo').hidden = false;
  /* (the game holds still while you choose; Join is ready for Enter or Space) */
  $<HTMLButtonElement>('#dfo-join').focus({ preventScroll: true });
  announce(
    `${G.cv ? 'An enemy carrier is launching fighters.' : 'Enemy squadron.'} The game is paused. Join the dog fight, or stay on the rail.`,
  );
  tone(520, 780, 0.18, 'square', 0.05);
}
/** a boss that's fought in the open has come: choose to fly free, or stay on the rail and circle it. (With Dogfights off,
    you stay on the rail without being asked) */
export function offerBoss() {
  const b = G.boss;
  if (!b || mode !== 'play') return;
  if (G.af) airOff();
  offerAirFight(true, true);
  const f = G.af as AirFight | null;
  if (!f) return;
  f.bs = 'ring';
  f.sea = !!b.def.sea;
  /* (the water, till you set off: a boss that's already here is standing in it) */
  if (f.sea) f.ground = Y(G.z) + WATER;
  if (!S.dogfight) return enter();
  offerText(true);
  $('#h-dfo-t').textContent = `${look.name}: ${b.def.title}`;
  $('#h-dfo').hidden = false;
  $<HTMLButtonElement>('#dfo-join').focus({ preventScroll: true });
  announce(`Warning. ${look.name}, ${b.def.title}, is ahead: ${b.def.intro}. The game is paused. Fly free round it, or stay on the rail and circle it.`);
}
/** a carrier has come, in the sky or on the water, and it's fought like a boss (Chris): fly free round it, or stay on the rail and circle it. There's no going past.
    (With Dogfights off, you circle it without being asked) */
export function offerShip() {
  if (G.af || mode !== 'play') return;
  offerAirFight(true, true);
  const f = G.af as AirFight | null;
  if (!f) return;
  f.ship = 'ring';
  if (!S.dogfight) return enter();
  offerText(true);
  const c = G.cv!,
    name = c.flat ? 'Aircraft carrier' : c.kind ? CV_NAME[c.kind] : 'Enemy carrier';
  $('#h-dfo-t').textContent = `${name} ahead`;
  $('#h-dfo').hidden = false;
  $<HTMLButtonElement>('#dfo-join').focus({ preventScroll: true });
  announce(`Warning. ${c.flat ? 'An enemy aircraft carrier is ahead, with eight guns and four escort ships' : `${name} ahead, with ${c.guns.length} guns`}. The game is paused. Fly free round it, or stay on the rail and circle it.`);
}
/** the offer's words: for a dogfight, or for a boss */
function offerText(boss: boolean) {
  $('#dfo-j').textContent = boss ? 'Fly free' : 'Join Dog Fight';
  $('#dfo-b').hidden = boss;
  $('#dfo-stay').textContent = boss ? 'Stay and circle it' : 'Stay on Rail';
}
/** how to take it by aiming. What's on offer is often high up, just where you're already aiming at it, and that isn't a choice (Chris): your aim has to come down first */
function offerHow(f: AirFight) {
  const t = `or ${f.low ? '' : 'lower your aim, then '}aim up and hold to ${f.bs || f.ship ? 'fly free' : 'join'}`,
    el = $('#dfo-h');
  if (el.textContent !== t) el.textContent = t;
}
/** (a click or a tap in its first moment was meant for what you were shooting at) */
const hasty = () => G.af?.ph === 'offer' && G.af.t < CHOOSE_T;
function offerOff() {
  const el = $('#h-dfo');
  /* (don't strand keyboard focus on a button that's going away) */
  if (el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  el.hidden = true;
}
/** join the dogfight on offer (its button, or aiming up) */
function joinOffer() {
  if (G.af?.ph !== 'offer') return;
  if (G.af.bs) G.af.bs = 'free';
  if (G.af.ship) G.af.ship = 'free';
  enter();
}
/** the offer's two buttons */
export function initAirOffer() {
  $('#dfo-join').addEventListener('click', () => void (hasty() || joinOffer()));
  $('#dfo-stay').addEventListener('click', () => {
    if (G.af?.ph !== 'offer' || hasty()) return;
    if (G.af.bs || G.af.ship) return enter();
    offerOff();
    G.af = null;
    /* (a carrier sends a squadron after you, and leaves) */
    carrierStay();
    announce('Staying on the rail.');
  });
}

/* ---------- flying ---------- */

function move(a: AirPilot, dt: number) {
  const f = fwd(a);
  a.x += f[0] * a.spd * dt;
  a.y += f[1] * a.spd * dt;
  a.z += f[2] * a.spd * dt;
}
/** turn toward a point (at most turn radians a second across, climb up or down), banking into the turn, and fly on */
function fly(a: AirPilot, t: V3, turn: number, climb: number, dt: number) {
  const f = G.af!,
    dx = t[0] - a.x,
    dz = t[2] - a.z;
  /* (a fighter near the edge of the arena turns back in) */
  let tx = t[0],
    tz = t[2];
  if (Math.hypot(a.x - f.c[0], a.z - f.c[2]) > f.R - 60) {
    tx = f.c[0];
    tz = f.c[2];
  }
  const ty = clamp(t[1], f.floor + 10, f.ceil - 10),
    wy = Math.atan2(tx - a.x, tz - a.z),
    wp = clamp(Math.atan2(ty - a.y, Math.hypot(dx, dz)), -0.6, 0.6),
    bend = roundTower(a),
    dyw = bend ? bend * 1.4 : wrap(wy - a.yaw);
  /* (in VR everyone turns more gently, so you can keep up without your view whipping round) */
  const yours = f.tgt?.ap === a,
    most = !vr.on ? turn : Math.min(turn * VR_FOE, yours ? VR_PREY : 9);
  a.yaw = wrap(a.yaw + clamp(dyw, -most * dt, most * dt));
  a.pitch += clamp(wp - a.pitch, -climb * dt, climb * dt);
  a.bank += (clamp(-dyw * 1.3, -1.1, 1.1) - a.bank) * Math.min(1, dt * 3);
  move(a, dt);
  a.y = clamp(a.y, f.floor + 2, f.ceil);
  if (f.towers) {
    const p = at(a);
    if (towerPush(p, 4) != null) [a.x, a.y, a.z] = p;
  }
}
/** a point somewhere in the arena, not too far from you, for a bandit to circle or break away to (the arena is
    wide, and the fight stays round you) */
function somewhere(): V3 {
  const f = G.af!,
    th = Math.random() * Math.PI * 2,
    r = 60 + Math.random() * 200,
    x = f.p[0] + Math.sin(th) * r - f.c[0],
    z = f.p[2] + Math.cos(th) * r - f.c[2],
    k = Math.min(1, (f.R - 120) / Math.max(1, Math.hypot(x, z)));
  return [f.c[0] + x * k, f.floor + 30 + Math.random() * (f.ceil - f.floor - 60), f.c[2] + z * k];
}

/* ---------- into the arena ---------- */

function enter() {
  const f = G.af!,
    z0 = G.z,
    yaw = Math.atan(dX(z0));
  offerOff();
  /* (a satellite strike on its way is for the rail: it's called off, and yours to use again) */
  if (G.sat) {
    if (!G.sat.hit) G.sats++;
    G.sat = null;
  }
  f.ph = 'in';
  f.t = 0;
  f.z0 = z0;
  f.ground = Y(z0) + groundAt(z0);
  f.city = [0, 60, 120].some((d) => biomeAt(z0 + d) === 'city');
  /* (wherever you break off over water, it's water below you) */
  const wet = biomeAt(z0);
  f.open = atSea(G.L, z0);
  if (!f.bs && (wet === 'lake' || wet === 'bridge')) {
    f.sea = true;
    f.ground = Y(z0) + (wet === 'bridge' ? -50 : WATER);
  }
  /* (up in orbit there's nothing below you at all, and in the Ark it's the floor of the reactor hall) */
  f.space = wet === 'space';
  f.hall = wet === 'bay';
  /* (and in the Ice caves the biggest cavern of all, with a roof on it) */
  f.grot = !!G.L.cav;
  if (f.space) f.ground = Y(z0) - 150;
  if (f.hall) f.ground = Y(z0) - 80;
  f.floor = f.ground + FLOOR;
  f.ceil = f.ground + CEIL;
  f.c = [X(z0) + Math.sin(yaw) * 170, f.ground + 70, z0 + Math.cos(yaw) * 170];
  /* (with a carrier, the arena is round it: wider, and high enough to fly under it) */
  const cv = G.cv;
  if (cv) {
    /* (centred between you and it, so you start well inside) */
    f.c = [(cv.p[0] + X(z0)) / 2, f.ground + 70, (cv.p[2] + z0) / 2];
    f.R = R_CV;
    f.ceil = Math.max(f.ceil, cv.p[1] + 40);
    /* (one that floats is on the arena's water) */
    if (cv.flat) cv.p[1] = cv.pp[1] = f.ground;
    cv.ph = 'fight';
    cv.t = 0;
    /* (the one you circle: the arena is round it, and reaches back to where you are) */
    if (f.ship) {
      f.c = [cv.p[0], f.ground + 70, cv.p[2]];
      f.R = Math.max(520, Math.hypot(X(z0) - cv.p[0], z0 - cv.p[2]) + 40);
    }
  }
  if (f.bs && G.boss) {
    /* (a boss: the arena is round it, out ahead of you. Over a lagoon the ground is the water) */
    if (f.sea) f.ground = Y(z0) + WATER;
    f.floor = f.ground + 7;
    const k = G.boss.kind,
      away = k === 'leviathan' ? 320 : 250;
    f.ceil = f.ground + (k === 'leviathan' ? 260 : k === 'hydra' ? 240 : 190);
    if (k === 'nightfall') f.ceil = f.ground + 330;
    if (k === 'matriarch') f.ceil = f.ground + 230;
    f.R = k === 'nightfall' ? 720 : k === 'leviathan' ? R_LEV : k === 'hydra' ? R_HYDRA : R_BOSS;
    f.c = [X(z0) + Math.sin(yaw) * away, f.ground + 40, z0 + Math.cos(yaw) * away];
    /* (one that's come in on its own is fought where it stands) */
    const b = G.boss;
    if (b.here) f.c = [X(b.z) + b.ox, f.ground + 40, b.z];
  }
  f.p = [X(z0) + (G.dx || 0), Y(z0) + (G.lift || 0), z0];
  f.yaw = yaw;
  f.pitch = 0;
  f.bank = 0;
  f.roll0 = G.off || 0;
  if (f.ship) f.ph = 'fight';
  if (f.bs) {
    placeBoss(f);
    /* (no climb out: circling starts at once, or the controls are yours at once) */
    f.ph = 'fight';
  }
  /* the rail's own shots and enemies wait (the shots just go) */
  G.bul = [];
  f.stash = G.en.filter((e) => !isFoe(e) && !e.gone);
  G.en = G.en.filter(isFoe);
  for (const e of G.en) {
    const p = somewhere();
    e.ap = {
      x: X(e.z) + e.ox,
      y: Y(e.z) + e.oy,
      z: e.z,
      yaw,
      pitch: 0,
      bank: 0,
      spd: planeSpd(e.type) ?? FOE_SPD + Math.random() * 8,
      mode: 'loop',
      mt: 2 + Math.random() * 3,
      cx: p[0],
      cy: p[1],
      cz: p[2],
      lr: 60 + Math.random() * 50,
      dir: Math.random() < 0.5 ? 1 : -1,
    };
    e.fire = 1.5 + Math.random() * 2;
    e.dog = 1;
    /* (tougher out here, so the Guard can't take them all before you get a shot in) */
    e.hp = Math.max(e.hp, foeHp(e.type, cv?.lvl ?? Math.max(0, G.sector - 3)));
  }
  /* (now and then a transport has come with them, well back) */
  if (!f.bs && !f.ship && wantLifter()) addPlane('lifter', [f.p[0] + Math.sin(yaw) * 230, f.floor + 70, f.p[2] + Math.cos(yaw) * 230], yaw + 1.2, 'loop');
  /* your Guard squadron comes with you */
  /* (all but in the Ark Citadel, where they're holding outside, and on the hive's worlds, where nobody followed you) */
  const alone = f.hall || isHive(G.sector);
  for (const s of alone ? [] : [...(G.dog?.ships ?? []), ...(G.wing?.ships ?? []).map((w, i) => ({ ...w, seed: i * 2.3 + 1, down: undefined }))].slice(0, SQUAD))
    if (s.down == null) {
      const z = G.z + s.dz;
      f.allies.push({
        a: { x: X(z) + s.x, y: Y(z) + s.y, z, yaw, pitch: 0.2, bank: 0, spd: ALLY_SPD },
        seed: s.seed,
        cool: 1 + Math.random(),
        tgt: null,
      });
    }
  /* (with no squadron already up, three Guard fighters scramble and climb out with you) */
  if (!f.allies.length && !alone)
    for (let i = 0; i < 3; i++)
      f.allies.push({
        a: {
          x: f.p[0] + (i - 1) * 14,
          y: f.p[1] + 10 + i * 3,
          z: f.p[2] - 30 - i * 10,
          yaw,
          pitch: 0.25,
          bank: 0,
          spd: ALLY_SPD + 6,
        },
        seed: i * 2.3 + 1,
        cool: 2 + Math.random(),
        tgt: null,
      });
  G.dog = G.wing = null;
  G.afk = 1;
  /* vehicles on the ground below, wherever there is any */
  if (f.bs && f.city && G.boss?.kind === 'vesper') raiseTowers(f);
  if (!f.bs && !f.space && ![0, 60, 120].some((d) => biomeAt(z0 + d) === 'lake')) sendArmour(f, cv?.lvl ?? Math.max(0, G.sector - 3));
  if (f.bs && G.boss?.kind === 'leviathan') radio('guard', `Guard Vector One, ${look.name} ahead!`, 'Its guns are armoured. Take out two of its turbines first!');
  else if (f.bs && G.boss?.kind === 'widow') radio('guard', `Guard Vector One, ${look.name} ahead!`, 'Go for its legs, bottom joint first. Take out four and it comes down!');
  else if (f.bs && G.boss?.kind === 'bastion') radio('guard', `Guard Vector One, ${look.name} ahead!`, 'Break one of its knees to bring it down, then hit the reactor in its chest. If it squats, get ready to roll!');
  else if (f.bs && G.boss?.kind === 'nightfall') radio('guard', 'That’s Nightfall. It’s even uglier up close.', 'Break its guns and claws. When it turns on you, move, then hit the reactor!');
  else if (f.bs && G.boss?.kind === 'matriarch') radio('copilot', 'Oh, that is alive. That is definitely alive.', 'Take her weapons off first. When she opens her mouth, get out of the way!');
  else if (f.bs && G.boss?.kind === 'gyre') radio('guard', `Guard Vector One, there’s ${look.name}!`, 'Shoot those guns off its sides first. When it opens up, go for its knees!');
  else if (f.bs && G.boss?.kind === 'maw') radio('guard', `Guard Vector One, ${look.name} ahead!`, 'Stay off its nose. Strip its guns, then hit the reactor behind the rotor.');
  else if (f.bs && G.boss?.kind === 'stormcrow') radio('guard', `Guard Vector One, ${look.name} ahead!`, 'Get on its tail, but watch the gun back there. It can stop on a dime!');
  else if (f.bs && G.boss?.kind === 'vesper') radio('guard', `Guard Vector One, ${look.name} ahead!`, 'Watch its rotors. When they tip forward, it’s coming at you!');
  else if (f.bs && G.boss?.kind === 'ironclad') radio('guard', `Guard Vector One, ${look.name} ahead!`, 'Watch the big missile on its back: it follows you. Shoot it down, or roll.');
  else if (f.bs && G.boss?.kind === 'kraken') radio('guard', `Guard Vector One, ${look.name} ahead!`, 'Shoot off its arms, and roll when it reaches for you!');
  else if (f.bs && G.boss?.kind === 'hydra') radio('guard', `Guard Vector One, ${look.name} ahead!`, 'Three hulls, and a great gun in each. Take them off one at a time.');
  else if (f.bs && G.boss?.kind === 'reaper') radio('guard', `Guard Vector One, ${look.name} ahead!`, 'Watch those scythes, and roll when it charges. Its reactor is round the back.');
  else if (f.bs && G.boss?.kind === 'juggernaut') radio('guard', `Guard Vector One, ${look.name} ahead!`, 'Strip every gun and its core opens. When the cannon’s rails light up, move!');
  else if (f.bs && G.boss?.kind === 'warmachine') radio('guard', `Guard Vector One, look up! ${look.name}!`, 'Tusks, trunk, guns all over it. Take them off it one at a time!');
  else if (f.bs && G.boss?.kind === 'hivequeen') radio('copilot', 'Pincers, guns, that lamp on her tail. In any order you like.', 'Then that glowing thing she’s carrying. That’s what matters to her!');
  else if (f.bs && G.boss?.kind === 'whiteout') radio('copilot', 'Four arms, and they all shoot.', 'Take them off, then the racks on its back. Its heart’s behind those ribs!');
  else if (f.bs && G.boss?.kind === 'icebreaker') radio('copilot', 'It’s only got us to look at.', 'Break its tracks to slow it, and take off those guns. Its heart’s in the cage on its deck!');
  else if (f.bs && G.boss?.kind === 'devourer') radio('copilot', 'It’s just us out here.', 'Break those rings. When it rears back, get ready to roll!');
  else if (f.bs) radio('guard', `Guard Vector One, ${look.name} ahead!`, 'It isn’t going anywhere. Neither are we.');
  else if (!f.ship) radio(
    'guard',
    'Guard Vector One, breaking off the rail to engage!',
    f.allies.length ? 'Guard squadron is with you. Shoot down the bandits.' : 'Shoot down the bandits.',
  );
  const round = f.bs ?? f.ship,
    flying = round ? round === 'free' : S.pilot !== 'auto',
    wasd = !vr.on && flying && S.letters && !byTouch() && !byPad();
  announce(
    (round ? (flying ? 'Flying free.' : 'Circling it.') : 'Dogfight. You have broken off the rail into open sky.') +
      (!flying
        ? round ? ' Aim and shoot.' : " Your craft takes on the bandits and the carrier's guns one at a time: aim and shoot."
        : ` Steer with ${vr.on ? 'the left thumbstick: click it to boost, hold the click to brake' : `${wasd ? (S.fly === 'keys' ? 'W A S D, and aim with the mouse or arrow keys' : 'your aim, or W A S D') : 'your aim'}. Tap T to boost, hold it to brake`}.`),
  );
  if (round && !flying) popText(W / 2, H * 0.3, 'Circling it. Just aim and shoot', '#2ee8ff', 3);
  if (vr.on && flying) popText(W / 2, H * 0.3, 'Left stick flies. Click: boost. Hold: brake', '#2ee8ff', 3);
  crunch(0.2, 0.6, 600);
  tone(330, 660, 0.4, 'sawtooth', 0.05);
}

/* ---------- the fight ---------- */

/** a barrel roll swoops you out to the side and back, as on the rail */
function rollSwoop() {
  const f = G.af!,
    off = G.off || 0,
    side = off - (f.roll0 ?? off);
  f.roll0 = off;
  f.p[0] += Math.cos(f.yaw) * side;
  f.p[2] -= Math.sin(f.yaw) * side;
}
/** locked on to one of the carrier's guns: hold off to its side of the ship, swaying so you're no easy target, with your
    nose on the gun. If it's round the far side, you slide round the hull to it */
function gunStation(g: CarrierGun, dt: number, rdt: number) {
  const f = G.af!,
    cv = G.cv!,
    w = cvWorld(cv, g.l),
    m = cvWorld(cv, [0, 0, g.l[2]]),
    o: V3 = [w[0] - m[0], w[1] - m[1], w[2] - m[2]],
    flat = Math.hypot(o[0], o[2]),
    side = flat > Math.abs(o[1]),
    up = side ? 0.15 : Math.sign(o[1]),
    r0 = Math.hypot(f.p[0] - cv.p[0], f.p[2] - cv.p[2]),
    a0 = Math.atan2(f.p[0] - cv.p[0], f.p[2] - cv.p[2]),
    sway = vr.on ? 0.5 : 1,
    /* (a gun on its back or belly can be reached from any side) */
    want = side ? Math.atan2(w[0] + (o[0] / flat) * 95 - cv.p[0], w[2] + (o[2] / flat) * 95 - cv.p[2]) : (f.az ??= a0),
    most = (vr.on ? VR_ORBIT : 85) / Math.max(40, r0),
    turn = clamp(wrap(want + Math.sin(f.t * 0.7) * 0.32 * sway - a0) * 1.4, -most, most),
    a = a0 + turn * dt,
    rr = r0 + clamp(((side ? 120 : 95) - r0) * 0.8, -95, 95) * dt,
    wy = clamp(w[1] + up * 46 + Math.sin(f.t * 1.1) * 12 * sway, f.floor, f.ceil + 30);
  if (side) f.az = undefined;
  f.p = [
    cv.p[0] + Math.sin(a) * rr,
    f.p[1] + clamp((wy - f.p[1]) * Math.min(1, dt * 1.2), -60 * dt, 60 * dt),
    cv.p[2] + Math.cos(a) * rr,
  ];
  carrierPush(f.p);
  const ly = Math.atan2(w[0] - f.p[0], w[2] - f.p[2]),
    lp = Math.atan2(w[1] - f.p[1], Math.hypot(w[0] - f.p[0], w[2] - f.p[2])),
    nose = vr.on ? VR_TURN * 1.4 : 2.4;
  f.yaw = wrap(f.yaw + clamp(wrap(ly - f.yaw) * 3, -nose, nose) * dt);
  f.pitch = clamp(f.pitch + (lp - f.pitch) * Math.min(1, dt * 3), -0.9, 0.9);
  f.bank += (clamp(turn * 0.5, -0.25, 0.25) - f.bank) * Math.min(1, rdt * 2);
  f.warn = 0;
  f.wall = undefined;
  f.spd = YOU_SPD;
  rollSwoop();
}
/** how you're really moving through the arena, for enemies to lead their shots by */
export const airVel = (f: AirFight): V3 => {
  const v = fwd(f),
    s = f.spd ?? YOU_SPD;
  return f.vel ?? [v[0] * s, v[1] * s, v[2] * s];
};

/* ---------- crashes ---------- */

/** an explosion out in the arena, sized and heard by how far off it is */
export function blast(x: number, y: number, z: number) {
  const c = cs(x, y, z),
    d = Math.hypot(c[0], c[1], c[2]);
  crunch(clamp(50 / (d + 60), 0.1, 0.6), 0.9, 700);
  tone(120, 35, 0.5, 'sine', clamp(14 / (d + 60), 0.04, 0.2));
  if (c[2] < 2 || c[2] > 600) return;
  const [sx, sy] = toScr(W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F),
    s = clamp((9 * F) / c[2], 20, 60);
  boom(sx, sy, s, '#ff9a3d', true);
  boom(sx, sy, s * 0.6, '#ffe14d', true);
}
/** flames and smoke streaming off a falling craft */
function burn(a: AirPilot, dt: number) {
  if (Math.random() > dt * 40) return;
  const c = cs(a.x, a.y, a.z);
  if (c[2] < 2 || c[2] > 500) return;
  const [x, y] = toScr(W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F);
  G.fx.push({
    k: 'flash',
    x,
    y,
    r: clamp((3 * F) / c[2], 6, 40) * (0.7 + Math.random() * 0.6),
    col: Math.random() < 0.6 ? '#ff9a3d' : '#5a5a5a',
    t: 0,
    life: 0.5,
  });
}
/** a bandit shot down: its burning wreck spins down out of the sky, and explodes where it hits the ground */
export function airDown(e: Enemy) {
  const f = G.af;
  if (!f || !e.ap || f.ph === 'offer') return;
  carrierFoeDown();
  drop(e.ap);
  (f.wrecks ??= []).push({ a: { ...e.ap }, type: e.type, seed: e.ph, t: 0, vy: 0 });
}
/** a fighter shot down often leaves a power-up (every second one for certain): a shield if you need one, a nova if you're
    out, otherwise any */
function drop(a: Pick<AirPilot, 'x' | 'y' | 'z'>) {
  const f = G.af!;
  f.dry = (f.dry ?? 0) + 1;
  if (f.dry < 2 && Math.random() > 0.4) return;
  f.dry = 0;
  const r = Math.random(),
    kind =
      G.shield < maxShield() && r < 0.5
        ? 'shield'
        : !G.bombs && r < 0.7
          ? 'nova'
          : Math.random() < 0.35
            ? pickSpecial(Math.random(), G.sector)
            : KINDS[Math.floor(Math.random() * KINDS.length)],
    p = makePu(a.z, a.x - X(a.z), a.y - Y(a.z), kind);
  p.wp = [a.x, a.y, a.z];
  G.en.push(p);
}
/** a vehicle destroyed below: sometimes it was carrying something */
export function armourDown(e: Enemy) {
  if (G.af) drop({ x: X(e.z) + e.ox, y: Y(e.z) + e.oy + 4, z: e.z });
}
/** it hangs where the fighter was for a moment, then flies to you, faster and faster; shooting it collects it too */
export function airLoot(e: Enemy, dt: number) {
  const f = G.af,
    p = e.wp!;
  if (!f) {
    e.gone = 1;
    return;
  }
  const d = dist(p, f.p),
    s = e.t < 0.8 ? 0 : Math.min(d, (30 + (e.t - 0.8) * 70) * dt);
  for (let i = 0; i < 3; i++) p[i] += ((f.p[i] - p[i]) / (d || 1)) * s;
  e.z = p[2];
  e.ox = p[0] - X(p[2]);
  e.oy = p[1] - Y(p[2]);
  if (d < 10) collect(e);
}
function collect(e: Enemy) {
  [e.sx, e.sy, e.sr] = [W / 2, H * 0.6, 20];
  kill(e);
}
function stepWrecks(dt: number) {
  const f = G.af!;
  for (const w of f.wrecks ?? []) {
    w.t += dt;
    w.vy -= 34 * dt;
    w.a.pitch = Math.max(-1.1, w.a.pitch - dt * 0.9);
    w.a.bank += dt * (w.seed % 2 < 1 ? 6 : -6);
    w.a.x += Math.sin(w.a.yaw) * 34 * dt;
    w.a.z += Math.cos(w.a.yaw) * 34 * dt;
    w.a.y += w.vy * dt;
    burn(w.a, dt);
    if (w.a.y <= f.ground + 1) blast(w.a.x, f.ground + 1, w.a.z);
  }
  f.wrecks = (f.wrecks ?? []).filter((w) => w.a.y > f.ground + 1);
}

/* ---------- lock on target ---------- */

type Mark = Enemy | CarrierGun;
export const isGun = (o: Mark): o is CarrierGun => 'cg' in o;
/** can it (still) be locked on to */
const lockable = (o: Mark) => !o.gone && (isGun(o) ? carrierTargets().includes(o) : !!o.ap);
const spot = (o: Mark): V3 => (isGun(o) ? cvWorld(G.cv!, o.l) : at(o.ap!));
/** what's under your reticle, if it can be locked on to */
function aimedAt(): Mark | null {
  const t = target() as unknown as Mark | null;
  return t && ('cg' in t || 'ap' in t) && lockable(t) ? t : null;
}
function lockOn(o: Mark) {
  const f = G.af!;
  f.lock = o;
  f.cand = null;
  f.brk = f.idle = f.want = f.lkA = 0;
  f.az = undefined;
  announce(`Locked on: ${isGun(o) ? (o.kind === 'ship' ? shipName(o) : 'carrier gun') : planeName(o.type)}.`);
  tone(880, 1320, 0.09, 'square', 0.04);
}
/** (Auto-follow) something to go after, and you stay on it until it's destroyed: fighters flying across your view never take you off it, so
    your view doesn't swing from one to the next. In the headset: the carrier's guns and its fighters in turn. On a flat screen: a fighter
    for as long as there is one, and the carrier's guns only when there's none. Aiming at another and firing steadily moves you on to
    that (not with auto-fire, which shoots at whatever goes by), and so does getting nowhere for a good while, so you're never stuck */
function autoLock(rdt: number) {
  const f = G.af!,
    was = f.lock;
  f.lkA = (f.lkA ?? 0) + rdt;
  if (was && lockable(was)) {
    const t = aimedAt(),
      firing = inp.kFire || inp.pFire || inp.gFire.some(Boolean);
    f.idle = was.hit > 0 || t === was ? 0 : (f.idle ?? 0) + rdt;
    f.want = t && t !== was && firing && (vr.on ? isGun(t) : !S.auto || isGun(was)) ? (f.want ?? 0) + rdt : 0;
    if (f.want > 0.8) return lockOn(t!);
    if (f.idle < (vr.on ? 25 : 14)) return;
  }
  /* (the nearest, but sooner one ahead of you than one behind, and never one that's running if there's another) */
  const far = (o: Mark) => {
      const q = spot(o),
        off = Math.abs(wrap(Math.atan2(q[0] - f.p[0], q[2] - f.p[2]) - f.yaw));
      return dist(q, f.p) + (vr.on ? 0 : off * 130) + (!isGun(o) && o.ap!.mode === 'flee' ? 2000 : 0) + (isGun(o) && o.kind === 'ship' ? 260 : 0);
    },
    near = (l: Mark[]) => l.filter((o) => o !== was && lockable(o) && (isGun(o) || isFoe(o))).sort((a, b) => far(a) - far(b))[0],
    gun = near(carrierTargets()),
    foe = near(G.en);
  const next = (!vr.on || (was && isGun(was)) ? foe : gun) ?? gun ?? foe;
  if (next) lockOn(next);
  /* (nothing else left: keep at it) */
  else if (was && lockable(was)) f.idle = 0;
  else f.lock = null;
}

/** (flat screen) how far you're steering for yourself, 0 to 1: not at all while your aim is near the fighter you're
    following or anywhere round the middle, and fully once it's well out toward the edge */
function steering(e: Enemy | null): number {
  if (e && e.sx != null && Math.hypot(e.sx - inp.rx, e.sy! - inp.ry) < 110) return 0;
  return clamp((Math.max(Math.abs(aimX() / W - 0.5), Math.abs(aimY() / H - 0.5)) * 2 - 0.5) / 0.22, 0, 1);
}

/** following a boss, you can slide well above or below it (the weapons slung under its wings only show from below), and you stay
    where you leave it: W and S, the stick, or your aim held near the top or bottom of the screen */
const ABOVE = 62,
  BELOW = 72,
  slide = (k: number) => (k > 0 ? k * ABOVE : k * BELOW);
function riseNow(rdt: number): number {
  const f = G.af!,
    key = vr.on ? vr.steer[1] : keysFly() ? keyStick()[1] : 0,
    /* (only right out near the edge: the weapons you're aiming at are nearer the middle) */
    by = key || (vr.on || (S.fly === 'keys' && keysFly()) ? 0 : push(0.5)[1]);
  return (f.rise = clamp((f.rise ?? 0) - by * rdt * 0.85, -1, 1));
}
/** locked on: carried along behind it as if on a rail, easing to a spot behind and a little above it, with your nose
    held on it so it stays in your sights */
function railBehind(t: AirPilot, dt: number, rdt: number, gap = 42, trail?: { at: V3; dir: V3 }) {
  const f = G.af!,
    tf = trail?.dir ?? fwd(t),
    slot: V3 = trail ? [trail.at[0], trail.at[1] + 12 + slide(f.rise ?? 0), trail.at[2]] : [t.x - tf[0] * gap, t.y - tf[1] * gap + 6, t.z - tf[2] * gap],
    v = (f.lv ??= [...airVel(f)]),
    w = [0, 1, 2].map((i) => tf[i] * t.spd + (slot[i] - f.p[i]) * 0.9) as V3,
    top = Math.min(1, 105 / Math.max(1, Math.hypot(...w))),
    k = Math.min(1, dt * 2.2);
  for (let i = 0; i < 3; i++) {
    v[i] += (w[i] * top - v[i]) * k;
    f.p[i] += v[i] * dt;
  }
  f.p[1] = clamp(f.p[1], f.floor, f.ceil);
  const dx = t.x - f.p[0],
    dz = t.z - f.p[2],
    most = vr.on ? VR_TURN * 1.4 : 2.4,
    turn = clamp(wrap(Math.atan2(dx, dz) - f.yaw) * 4, -most, most);
  f.yaw = wrap(f.yaw + turn * dt);
  f.pitch = clamp(
    f.pitch + clamp((Math.atan2(t.y - f.p[1], Math.hypot(dx, dz)) - f.pitch) * 4, -1.6, 1.6) * dt,
    -0.8,
    0.8,
  );
  f.bank += (clamp(-turn * 0.2, -0.3, 0.3) - f.bank) * Math.min(1, rdt * 3);
  f.spd = clamp(Math.hypot(...v), 45, 98);
  f.yr = turn;
  f.wall = undefined;
  f.warn = 0;
  rollSwoop();
  carrierPush(f.p);
  if (f.bs) hullPush(f.p);
}

/* ---------- the arena's edge ---------- */

/** near the edge your craft eases round to follow its curve: the least it turns inward is whatever keeps it on that
    curve, so steering out just keeps you on it and steering in takes you off it. Returns the turn to make */
function alongWall(yr: number, dt: number) {
  const f = G.af!,
    x = f.p[0] - f.c[0],
    z = f.p[2] - f.c[2],
    r = Math.hypot(x, z),
    /* your heading against straight out (0), and how far out from the edge's own direction that is */
    h = wrap(f.yaw - Math.atan2(x, z)),
    dir = f.wall ?? (Math.abs(h) < 0.2 && Math.abs(yr) > 0.1 ? (yr > 0 ? 1 : -1) : h >= 0 ? 1 : -1),
    out = Math.PI / 2 - dir * h,
    line = f.R - 45,
    spd = f.spd ?? YOU_SPD;
  if (f.wall) {
    /* (steered back in, or well clear of it: yours again) */
    if (out < -0.3 || r < line - 110) {
      f.wall = undefined;
      return yr;
    }
  } else {
    /* (begin early enough to come round gently from this heading) */
    const room = spd * (1 - Math.cos(clamp(out, 0, Math.PI / 2))) + spd * 0.35;
    if (out <= 0.02 || r < line - room) return yr;
    f.wall = dir;
    if (!f.warned) {
      f.warned = 1;
      const you = S.pilot !== 'auto';
      popText(
        W / 2,
        H * 0.3,
        you ? 'Following the edge: steer in to turn away' : 'Following the edge of the arena',
        '#ffd23d',
        1.8,
      );
      announce(
        you ? 'Following the edge of the arena. Steer inward to turn away.' : 'Following the edge of the arena.',
      );
      window.setTimeout(() => (f.warned = undefined), 8000);
    }
  }
  const inward = clamp((r - line) / 60, -0.12, 0.6),
    need = clamp(spd / r + 1.8 * (out + inward), -0.4, 1.3),
    want = dir * Math.max(yr * dir, need),
    was = f.yr ?? yr;
  return was + (want - was) * Math.min(1, dt * 5);
}

/** how many times you can fly into the carrier's hull in a dogfight and only bounce off: the next one is a crash */
const BUMPS = 2;
/** you've flown into the carrier's hull while steering: thrown clear with a warning the first times, then a crash
    (never with the Unstoppable cheat or Invincibility, which just bounce) */
function strike() {
  const f = G.af!,
    c = G.cv;
  if (!c || (f.safe ?? 0) > 0) return;
  f.safe = 2.4;
  f.bump = 1;
  f.away = Math.atan2(f.p[0] - c.p[0], f.p[2] - c.p[2]);
  crunch(0.6, 0.4, 350);
  tone(140, 50, 0.35, 'sawtooth', 0.12);
  G.shake = S.calm ? 0 : 0.3;
  if (G.unstop || G.pw.inv > 0) {
    popText(W / 2, H * 0.3, 'Bounced off its hull', '#ffd23d', 1.6);
    announce('You bounced off the carrier.');
    return;
  }
  f.hits = (f.hits ?? 0) + 1;
  const left = BUMPS - f.hits;
  if (left < 0) {
    boom(W / 2, H / 2, 160, '#ff9a3d', true);
    announce('You crashed into the carrier.');
    G.shield = 0;
    over();
    return;
  }
  const say = left ? 'Hull strike! One more bump before you crash' : 'Hull strike! Next one is a crash';
  popText(W / 2, H * 0.3, say, '#ff5a5a', 2.2);
  announce(`${say}.`);
}

/** boost and brake, on one control: a tap boosts, holding it brakes. How fast each is, how long a boost lasts and how long
    from one to the next, and how long a press is before it's a hold */
const BOOST_SPD = 115,
  BOOST_T = 2.5,
  BOOST_COOL = 5,
  BRAKE_SPD = 28,
  /** (you turn this much tighter with the brake on) */
  BRAKE_TURN = 1.5,
  HOLD = 0.28;
/** are you the one flying (not with Auto-follow, nor on the way in or out) */
export const youFly = () => {
  const f = G.af;
  return !!f && f.ph === 'fight' && flies(f);
};
/** a burst of speed; says whether it started (not while the last one is still recharging) */
export function boost() {
  const f = G.af;
  if (!f || mode !== 'play' || !youFly() || (f.bcool ?? 0) > 0) return false;
  f.boost = BOOST_T;
  f.bcool = BOOST_COOL;
  popText(W / 2, H * 0.3, 'Boost!', '#2ee8ff', 1);
  announce('Boost.');
  tone(140, 700, 0.6, 'sawtooth', 0.06);
  crunch(0.18, 0.7, 700);
  return true;
}
/** the boost and brake control pressed or let go; says whether that started a boost */
export function thrust(down: boolean) {
  const f = G.af;
  if (!f || mode !== 'play') return false;
  if (down) {
    if (youFly()) f.held = 0;
    else if (f.ph === 'fight' && !f.bs && !f.ship) {
      /* (say why, rather than nothing happening) */
      popText(W / 2, H * 0.3, 'Boost needs Free flight', '#ffd23d', 1.6);
      announce('Boost and brake need Free flight, in Options.');
    }
    return false;
  }
  const tap = f.held != null && f.held < HOLD;
  f.held = undefined;
  f.brake = 0;
  return tap && boost();
}
function stepThrust(dt: number, rdt: number) {
  const f = G.af!,
    free = youFly() && !((f.bump ?? 0) > 0);
  f.bcool = Math.max(0, (f.bcool ?? 0) - dt);
  if (!free) f.held = undefined;
  if (f.held != null && (f.held += rdt) >= HOLD && !f.brake) {
    f.brake = 1;
    tone(420, 160, 0.35, 'triangle', 0.05);
  }
  if (!free) f.brake = 0;
  f.boost = free && !f.brake ? Math.max(0, (f.boost ?? 0) - dt) : 0;
}

/** your aim pushed out toward the edge of the screen, past a still zone in the middle. Never while it's over a button, or down
    among them, so reaching for one doesn't turn you */
function push(still: number): [number, number] {
  if (aimY() / H > 0.86 || document.querySelector('#hud :is(button, [id^="roll-"]):hover')) return [0, 0];
  return [aimX() / W, aimY() / H].map((u) => {
    const v = (u - 0.5) * 2;
    return Math.abs(v) < still ? 0 : Math.sign(v) * clamp((Math.abs(v) - still) / (0.92 - still), 0, 1);
  }) as [number, number];
}
/** what your stick is asking for: a thumbstick in VR, else your aim and W A S D together */
const STILL = 0.24;
function stickNow(rdt: number): [number, number] {
  const f = G.af!;
  if (vr.on) return [vr.steer[0], vr.steer[1]];
  if (!keysFly()) return push(STILL);
  /* (keys are all or nothing, so the stick they stand for eases across) */
  const st = (f.stick = keyStick().map((v, i) => (f.stick?.[i] ?? 0) + clamp(v - (f.stick?.[i] ?? 0), -rdt * 6, rdt * 6)) as [number, number]),
    m = S.fly === 'keys' ? [0, 0] : push(STILL);
  return [clamp(st[0] + m[0], -1, 1), clamp(st[1] + m[1], -1, 1)];
}
/** what you circle: the boss (or, while it's away, the middle of the arena), or the aircraft carrier; and how high, how far out, and the height you
    look at. (Off its bow there's clear water between you and it) */
const SHIP_RING = { y: 60, r: 185, look: 14 };
const hub = (): [number, number] | undefined => (G.af?.ship ? (G.cv ? [G.cv.p[0], G.cv.p[2]] : [G.af.c[0], G.af.c[2]]) : (G.boss?.hub ?? G.boss?.at));
/** (one in the sky: a little below it, where its guns and its belly can both be seen) */
const ringNow = () => (G.af?.ship ? (G.cv && !G.cv.flat ? { y: Math.max(46, G.cv.pp[1] - G.af.ground - 26), r: 175, look: G.cv.pp[1] - G.af.ground } : SHIP_RING) : ringFor(G.boss));
/** round a boss in the open: flying free, how you're turning; carried round it (staying on the rail, or with the
    controls let go), null */
function roundBoss(dt: number, rdt: number): [number, number] | null {
  const f = G.af!;
  f.lock = null;
  f.tgt = null;
  f.gun = false;
  const free = (f.bs ?? f.ship) === 'free',
    mid = hub();
  if (free) {
    if (tagAlong(dt, rdt)) return null;
    if (G.boss?.kind === 'stormcrow') return freeHand(rdt);
  }
  if (free) {
    const [ax, ay] = stickNow(rdt),
      byKeys = vr.on || (keysFly() && keyStick().some(Boolean)),
      /* (steered by your aim: only once it's well out from the middle, and not while it's on the boss) */
      k = byKeys ? 1 : S.fly === 'keys' && keysFly() ? 0 : steering(target() as Enemy | null),
      busy = (byKeys ? !!(ax || ay) : k > 0) || !!f.boost || !!f.brake || (f.bump ?? 0) > 0,
      tight = f.brake ? BRAKE_TURN : 1;
    f.rest = busy ? 0 : (f.rest ?? 0) + rdt;
    if (busy) f.flown = 1;
    if (!f.flown && f.t < 8) return glide(dt), null;
    if (f.rest < 0.4 || !mid) {
      f.way = undefined;
      /* (coming off the ring, your sideways drift dies away rather than stopping dead) */
      if (f.cv) {
        const v = fwd(f);
        for (let i = 0; i < 3; i++) {
          f.cv[i] *= Math.exp(-dt * 2.5);
          f.p[i] += (f.cv[i] - v[i] * Math.max(0, f.cv[0] * v[0] + f.cv[1] * v[1] + f.cv[2] * v[2])) * dt;
        }
        if (Math.hypot(...f.cv) < 2) f.cv = undefined;
      }
      return [ax * k * (vr.on ? VR_TURN : 1.5) * tight, ay ? -ay * k * (vr.on ? VR_TURN : 1.1) * tight : -f.pitch * 0.5];
    }
  }
  if (!mid) return [0, 0];
  /* (while it's away you circle the middle of the arena, among its planes) */
  carry(mid, dt, rdt);
  return null;
}
/** following something because you asked to: flown along behind it. Says whether you are */
function tagAlong(dt: number, rdt: number): boolean {
  const f = G.af!,
    o = f.fol;
  if (!o) return false;
  f.flown = 1;
  f.own = 0;
  f.way = f.cv = undefined;
  if (isBoss(o)) {
    const p = leadAt(o);
    railBehind({ x: p[0], y: p[1], z: p[2], yaw: wrap((o.yaw ?? 0) + Math.PI), pitch: 0, bank: 0, spd: o.way ?? 0 }, dt, rdt, 0, trailSlot(o, 170 - 22 * Math.abs(riseNow(rdt))));
  } else {
    f.tgt = o;
    railBehind(o.ap!, dt, rdt, 28 + TYPES[o.type].r * 3.6);
  }
  return true;
}
/** flying free: it's all yours. Nothing steers you toward anything */
function freeHand(rdt: number): [number, number] {
  const f = G.af!,
    [ax, ay] = stickNow(rdt),
    tight = f.brake ? BRAKE_TURN : 1;
  f.way = f.cv = undefined;
  if (ax || ay) f.flown = 1;
  else if (!f.flown && !f.told && f.t > 0.6) {
    f.told = 1;
    const how = vr.on ? 'Steer with the left stick' : keysFly() ? (S.fly === 'keys' ? 'Fly with W A S D' : 'Your mouse steers, or W A S D') : 'Aim where you want to fly';
    popText(W / 2, H * 0.36, how, '#ffd23d', 4);
    announce(`${how}.`);
  }
  f.own = 1;
  /* (let go and the nose drifts back to level) */
  return [ax * (vr.on ? VR_TURN : 1.5) * tight, ay ? -ay * (vr.on ? VR_TURN : 1.1) * tight : -f.pitch * 0.5];
}
/** flying free, before you've touched the controls: level and straight on, then hovering to wait for you a little way out,
    nose on the boss (and backing off if it comes at you) */
function glide(dt: number) {
  const f = G.af!,
    b = f.ship ? hub() : G.boss?.at,
    far = b ? Math.hypot(b[0] - f.p[0], b[1] - f.p[2]) - ringNow().r : 99;
  f.spd = (f.spd ?? YOU_SPD) + (clamp(far * 0.8, -20, YOU_SPD) - (f.spd ?? YOU_SPD)) * Math.min(1, dt * 2);
  f.p[0] += Math.sin(f.yaw) * f.spd * dt;
  f.p[2] += Math.cos(f.yaw) * f.spd * dt;
  f.p[1] += clamp((f.ground + (f.space || f.hall || f.towers ? ringFor(G.boss).y : 28) - f.p[1]) * 0.5, -7, 7) * dt;
  if (b) f.yaw = wrap(f.yaw + clamp(wrap(Math.atan2(b[0] - f.p[0], b[1] - f.p[2]) - f.yaw), -0.5 * dt, 0.5 * dt));
  f.pitch -= f.pitch * Math.min(1, dt * 3);
  f.bank -= f.bank * Math.min(1, dt * 3);
  f.warn = 0;
  f.yr = 0;
  if (f.ship) carrierPush(f.p);
  else hullPush(f.p);
  rollSwoop();
}
/** slide round a boss with your nose turned in to it, easing into it from however you were flying */
function carry(at: [number, number], dt: number, rdt: number) {
  const f = G.af!,
    ring = ringNow(),
    x = f.p[0] - at[0],
    z = f.p[2] - at[1],
    r = Math.hypot(x, z) || 1,
    v = (f.cv ??= [...airVel(f)]),
    /* (the way round you were already going) */
    way = (f.way ??= v[0] * z - v[2] * x >= 0 ? 1 : -1),
    sp = vr.on ? VR_ORBIT : 50,
    out = clamp((ringClear(at, ring.r) - r) * 0.9, -sp * 1.3, sp),
    y = f.ground + ring.y + Math.sin(f.t * 0.5) * 8,
    want: V3 = [(x / r) * out + (z / r) * way * sp, clamp((y - f.p[1]) * 0.8, -20, f.t < 4 ? 9 : 20), (z / r) * out - (x / r) * way * sp],
    most = vr.on ? VR_VIEW : 1.2,
    /* (the War Machine comes to you: you slide round the middle of the arena, but your nose stays on it, and holds while it's right under you) */
    foe = G.boss?.kind === 'warmachine' && G.boss.phase === 'fight' ? G.boss.at! : null,
    [nx, nz] = foe ? [foe[0] - f.p[0], foe[1] - f.p[2]] : [-x, -z],
    away = foe ? Math.hypot(nx, nz) : r,
    turn = away < 30 ? 0 : clamp(wrap(Math.atan2(nx, nz) - f.yaw) * 2.5, -most, most);
  for (let i = 0; i < 3; i++) {
    v[i] += (want[i] - v[i]) * Math.min(1, dt * 1.6);
    f.p[i] += v[i] * dt;
  }
  f.p[1] = clamp(f.p[1], f.floor, f.ceil);
  f.yaw = wrap(f.yaw + turn * dt);
  f.pitch += (Math.atan2(f.ground + ring.look - f.p[1], Math.max(away, 45)) - f.pitch) * Math.min(1, dt * 1.8);
  f.bank += (-way * 0.14 - f.bank) * Math.min(1, rdt * 2);
  f.warn = 0;
  f.yr = 0;
  f.spd = Math.max(YOU_SPD * 0.6, Math.hypot(...v));
  if (f.ship) carrierPush(f.p);
  else hullPush(f.p);
  rollSwoop();
}

/** you: climbing out, following a bandit or steered by the reticle, and eased round at the edge */
function stepYou(dt: number, rdt: number) {
  const f = G.af!;
  if (krakenHolds()) f.fol = null;
  stepFollow(rdt);
  let yr = 0,
    pr = 0;
  if (f.ph === 'in') {
    /* climbing out of the rail toward the middle of the arena */
    const wy = Math.atan2(f.c[0] - f.p[0], f.c[2] - f.p[2]);
    yr = clamp(wrap(wy - f.yaw) * 1.2, -0.8, 0.8);
    pr = clamp((0.4 * (1 - f.t / IN_T) - f.pitch) * 3, -1, 1);
  } else if (f.ph === 'fight' && krakenHolds()) {
    return heldStep(krakenHolds()!, f, dt, vr.on);
  } else if (f.ph === 'fight' && (f.bs || f.ship)) {
    const go = roundBoss(dt, rdt);
    if (!go) return;
    [yr, pr] = go;
  } else if (f.ph === 'fight') {
    f.own = 0;
    if (flies(f)) f.lock = null;
    else autoLock(rdt);
    f.gun = !!f.lock && isGun(f.lock);
    /* (flying free, the one you were on is remembered from frame to frame) */
    if (!flies(f)) f.tgt = f.lock && !isGun(f.lock) ? f.lock : null;
    if (!f.tgt && !f.fol) f.lv = undefined;
    if (flies(f)) {
      f.tgt = null;
      if (tagAlong(dt, rdt)) return;
      [yr, pr] = freeHand(rdt);
    } else if (f.gun) {
      gunStation(f.lock as CarrierGun, dt, rdt);
      return;
    } else {
      /* follow the bandit you're locked on to: carried along behind it (in VR always: smooth, and it stays in front) */
      const t = f.tgt?.ap;
      if (t && vr.on) {
        railBehind(t, dt, rdt);
        return;
      }
      if (t && !vr.on) {
        /* nose on it, so it stays in front of you (your speed holds you a little behind) */
        const dx = t.x - f.p[0],
          dz = t.z - f.p[2];
        /* (and it swings round to a new one gently) */
        const most = Math.min(1.5, 0.35 + (f.lkA ?? 9) * 0.9);
        yr = clamp(wrap(Math.atan2(dx, dz) - f.yaw) * 2.4, -most, most);
        pr = clamp((Math.atan2(t.y - f.p[1], Math.hypot(dx, dz)) - f.pitch) * 2.4, -0.9, 0.9);
      } else if (t) {
        /* sit a little behind and above it, so it stays in front of you */
        const tf = fwd(t),
          aim: V3 = [t.x - tf[0] * 38, t.y - tf[1] * 38 + 5, t.z - tf[2] * 38],
          wy = Math.atan2(aim[0] - f.p[0], aim[2] - f.p[2]),
          wp = clamp(Math.atan2(aim[1] - f.p[1], Math.hypot(aim[0] - f.p[0], aim[2] - f.p[2])), -0.6, 0.6);
        yr = clamp(wrap(wy - f.yaw) * 2.2, vr.on ? -VR_TURN : -1.3, vr.on ? VR_TURN : 1.3);
        pr = clamp((wp - f.pitch) * 2.5, -0.9, 0.9);
      }
    }
  }
  f.safe = Math.max(0, (f.safe ?? 0) - dt);
  stepThrust(dt, rdt);
  if ((f.bump ?? 0) > 0) {
    /* bouncing off the carrier: pushed clear, your nose swinging away from it */
    f.bump! -= dt;
    const most = vr.on ? VR_TURN : 1.5;
    yr = clamp(wrap(f.away! - f.yaw) * 2.5, -most, most);
    f.p[0] += Math.sin(f.away!) * 45 * dt;
    f.p[2] += Math.cos(f.away!) * 45 * dt;
  }
  /* the edge of the arena: you follow its curve; the floor and ceiling pull your nose up or down */
  const low = f.bs ? 12 : 25,
    kF = clamp((f.floor + low - f.p[1]) / low, 0, 1),
    kC = clamp((f.p[1] - (f.ceil - 25)) / 25, 0, 1);
  yr = f.ph === 'fight' ? alongWall(yr, dt) : yr;
  f.yr = yr;
  if (kF > 0) pr = Math.max(pr, 0.9 * kF);
  if (kC > 0) pr = Math.min(pr, -0.9 * kC);
  f.warn = f.ph === 'fight' ? Math.max(kF, kC, f.wall ? 0.3 : 0) : 0;
  f.yaw = wrap(f.yaw + yr * dt);
  f.pitch = clamp(f.pitch + pr * dt, -0.7, 0.7);
  f.bank += (clamp(-yr * 0.25, -0.3, 0.3) - f.bank) * Math.min(1, rdt * 3);
  /* (following a bandit, your craft speeds up to close in and eases off to hold about 40 behind it) */
  const t = f.ph === 'fight' ? f.tgt?.ap : null,
    want = f.brake
      ? BRAKE_SPD
      : f.boost
        ? BOOST_SPD
        : t
          ? /* (one well off to the side or behind: slower, to come round on it) */
            !vr.on && Math.abs(wrap(Math.atan2(t.x - f.p[0], t.z - f.p[2]) - f.yaw)) > 1
            ? YOU_SPD - 14
            : YOU_SPD + clamp((dist(at(t), f.p) - 42) * 0.6, -18, 40)
          : YOU_SPD;
  f.spd = (f.spd ?? YOU_SPD) + (want - (f.spd ?? YOU_SPD)) * Math.min(1, dt * (f.boost || f.brake ? 4 : 1.5));
  const v = fwd(f);
  f.p[0] += v[0] * f.spd * dt;
  f.p[1] += v[1] * f.spd * dt;
  f.p[2] += v[2] * f.spd * dt;
  rollSwoop();
  /* (and never through the edge, the floor or the ceiling) */
  const r2 = Math.hypot(f.p[0] - f.c[0], f.p[2] - f.c[2]);
  if (r2 > f.R + 15) {
    const k = (f.R + 15) / r2;
    f.p[0] = f.c[0] + (f.p[0] - f.c[0]) * k;
    f.p[2] = f.c[2] + (f.p[2] - f.c[2]) * k;
  }
  f.p[1] = clamp(f.p[1], f.floor, f.ceil + 10);
  /* (round the aircraft carrier it's as with a boss: its hull throws you clear, and costs you nothing) */
  const mid = f.ship && carrierPush(f.p) ? hub()! : null,
    off = mid ? Math.atan2(f.p[0] - mid[0], f.p[2] - mid[1]) : hullPush(f.p);
  if (off != null && !((f.safe ?? 0) > 0)) {
    /* (off a boss's hull: thrown clear, but it costs you nothing) */
    f.safe = 1.5;
    f.bump = 0.8;
    f.away = off;
    popText(W / 2, H * 0.3, 'Too close! Bounced off its hull', '#ffd23d', 1.6);
    announce('Too close. You bounced off its hull.');
    crunch(0.4, 0.4, 350);
    if (!S.calm) G.shake = Math.max(G.shake ?? 0, 0.2);
  }
  /* (it only counts against you while you're the one steering) */
  if (!f.ship && carrierPush(f.p) && youFly()) strike();
}

/** planes that fly in during a boss fight circle the boss, and keep breaking off to come at you until it's destroyed */
const escorts = () => (G.af?.ship ? !!G.cv && ['fight', 'pull'].includes(G.cv.ph) && hub() : G.af?.bs && G.boss?.phase === 'fight' && hub());
/** the last few, with the carrier out of it: they stop circling and come after you, so you never have to hunt for them */
const lastFew = () => !escorts() && airLeft() <= 3 && (!G.cv || ['crash', 'down', 'leave', 'gone'].includes(G.cv.ph));
/** one more enemy plane in the arena */
function addPlane(type: Enemy['type'], p: V3, yaw: number, mode: AirPilot['mode'], dir?: number) {
  const c = somewhere();
  G.en.push({
    type, z: p[2], ox: 0, oy: 0, fx: 0, fy: 0, bx: 0, by: 0, hold: 0, hp: foeHp(type, Math.max(0, G.sector - 3)), t: 0, ph: Math.random() * 6, fire: 2, life: 1, hit: 0, dog: 1,
    ap: { x: p[0], y: p[1], z: p[2], yaw, pitch: 0, bank: 0, spd: planeSpd(type) ?? FOE_SPD, mode, mt: 1.6, cx: c[0], cy: c[1], cz: c[2], lr: 60 + Math.random() * 50, dir: dir ?? (Math.random() < 0.5 ? 1 : -1) },
  });
}
/** what the bigger planes do besides (or instead of) making attack runs */
function stepUnit(e: Enemy, f: AirFight, dt: number) {
  const a = e.ap!,
    d = dist(at(a), f.p),
    foes = airLeft();
  if (e.type === 'lifter') {
    a.lr = 150;
    e.brood = (e.brood ?? 5) - dt;
    if (e.brood <= 0) {
      e.brood = 9;
      if (foes < 7 && (e.kids ?? 0) < 4) {
        e.kids = (e.kids ?? 0) + 1;
        const v = fwd(a);
        addPlane('hornet', [a.x - v[0] * 26, a.y - 4, a.z - v[2] * 26], wrap(a.yaw + Math.PI), 'break', a.dir);
        tone(180, 520, 0.4, 'sawtooth', 0.05);
      }
    }
    if ((e.fire -= dt) <= 0) {
      e.fire = rate(e);
      if (d < 260) for (const s of [-1, 1]) spit(e, f, s * 6, 14, d / 120);
    }
  } else if (e.type === 'rook') {
    /* two heat seekers at the start of each run */
    if (a.mode === 'run' && !a.vic && !e.shot && d < 210 && f.fol !== e) {
      e.shot = 1;
      const v = fwd(a);
      for (const s of [-1, 1]) G.bul.push({ x: a.x + Math.cos(a.yaw) * s * 5, y: a.y - 1, z: a.z - Math.sin(a.yaw) * s * 5, vx: v[0] * 50 + Math.cos(a.yaw) * s * 14, vy: 4, vz: v[2] * 50 - Math.sin(a.yaw) * s * 14, t: 0, hp: 1, hit: 0, hm: 1, sk: 1, rkt: 1 });
      announce('A Rook has fired heat seekers.');
      tone(160, 620, 0.5, 'sawtooth', 0.06);
    }
  } else if (e.type === 'vortex') {
    if (e.chg) {
      e.chg = Math.max(0, e.chg - dt);
      a.mt = Math.max(a.mt ?? 0, 0.5);
      /* it draws you in as it winds up. Rolling breaks its hold; flying clear does too */
      if (d < 210 && d > 40 && !G.brl && youFly() && !f.fol) for (const [i, q] of [a.x, a.y, a.z].entries()) f.p[i] += ((q - f.p[i]) / d) * 16 * dt;
      if (!e.chg) {
        for (let i = 0; i < 7; i++) spit(e, f, 0, i < 3 ? 4 : 26, d / 120);
        crunch(0.35, 0.5, 300);
        a.mode = 'break';
        a.mt = 3;
      }
    } else if (a.mode === 'run' && !a.vic && d < 190 && f.fol !== e) {
      e.chg = 1.8;
      tone(90, 700, 1.7, 'sawtooth', 0.06);
      popText(W / 2, H * 0.3, 'Vortex winding up: roll!', '#c58bff', 1.6);
      announce('A Vortex is pulling you in. Roll as it fires.');
    }
  }
}
/** one shot from a plane at where you'll be in T seconds, from s to its side, straying by up to j */
function spit(e: Enemy, f: AirFight, s: number, j: number, T: number) {
  const a = e.ap!,
    v = airVel(f),
    q: V3 = [a.x + Math.cos(a.yaw) * s, a.y, a.z - Math.sin(a.yaw) * s],
    [vx, vy, vz] = [0, 1, 2].map((i) => (f.p[i] + v[i] * T + (Math.random() - 0.5) * j - q[i]) / Math.max(0.4, T));
  G.bul.push({ x: q[0], y: q[1], z: q[2], vx, vy, vz, t: 0, hp: 1, hit: 0 });
}
/** an enemy fighter: circling, making an attack run on you or a Guard fighter, or breaking away */
export function airFoe(e: Enemy, dt: number) {
  const a = e.ap!,
    f = G.af;
  if (!f || f.ph === 'offer') return;
  a.mt = (a.mt ?? 0) - dt;
  /* (the transport never attacks: it circles, letting Stingers go, with its door guns on you; and a Vortex winds up its blast) */
  if (f.ph === 'fight' && isUnit(e.type)) stepUnit(e, f, dt);
  /* (you're following it: it runs for it, on wide turns, rather than diving on you) */
  const led = f.fol === e;
  if (led && a.mode !== 'flee') {
    if (a.mode !== 'loop') {
      a.mode = 'loop';
      [a.cx, a.cy, a.cz] = [a.x + Math.cos(a.yaw) * 150 * a.dir!, clamp(a.y, f.floor + 30, f.floor + 130), a.z - Math.sin(a.yaw) * 150 * a.dir!];
    }
    a.lr = 150;
    a.mt = 1.5;
  } else if (a.mode === 'loop' && lastFew()) a.mt = Math.min(a.mt, 0.6);
  if (f.ph === 'back' || f.ph === 'in') {
    /* (while you climb out they keep circling; once you head back they're gone) */
    const th = Math.atan2(a.x - a.cx!, a.z - a.cz!) + a.dir! * 0.6;
    fly(a, [a.cx! + Math.sin(th) * a.lr!, a.cy!, a.cz! + Math.cos(th) * a.lr!], 1.1, 0.8, dt);
  } else if (a.mode === 'loop') {
    const hub = !led && escorts();
    if (hub) [a.cx, a.cy, a.cz] = [hub[0], f.floor + 38 + (e.ph % 1) * 24, hub[1]];
    const th = Math.atan2(a.x - a.cx!, a.z - a.cz!) + a.dir! * 0.6;
    fly(
      a,
      [a.cx! + Math.sin(th) * a.lr!, a.cy! + Math.sin(e.t * 0.7 + e.ph) * 8, a.cz! + Math.cos(th) * a.lr!],
      1.1,
      0.8,
      dt,
    );
    if (e.type === 'lifter') a.mt = 1;
    if (a.mt <= 0) {
      e.shot = undefined;
      /* an attack run: usually on you, sometimes on one of your squadron (which draws them off you) */
      const up = f.allies.filter((s) => s.down == null);
      a.vic = up.length && !lastFew() && Math.random() < (escorts() ? 0.15 : 0.4) ? up[Math.floor(Math.random() * up.length)] : null;
      a.mode = 'run';
      /* (the slower ones keep coming for longer) */
      a.mt = isUnit(e.type) ? 13 : 6;
      /* (a Screamer howls as it dives in) */
      if (e.type === 'drone') howl();
    }
  } else if (a.mode === 'flee') {
    /* lost its nerve: flat out, straight away from you, and gone once it's well clear */
    const d = Math.max(1, dist(at(a), f.p)),
      base = a.spd;
    a.spd = base * 1.45;
    fly(a, [a.x + ((a.x - f.p[0]) / d) * 200, a.y + 40, a.z + ((a.z - f.p[2]) / d) * 200], 1.3, 0.9, dt);
    a.spd = base;
    if (d > 520 || (e.nv!.t! += dt) > 14) e.gone = 1;
  } else if (a.mode === 'run') {
    const v = a.vic;
    if (v && v.down != null) {
      a.mode = 'break';
      a.mt = 0;
    } else {
      const vp: V3 = v ? at(v.a) : f.p,
        vf = v ? fwd(v.a) : airVel(f),
        vs = v ? v.a.spd : 1,
        d = dist(at(a), vp),
        T = d / 110,
        lead: V3 = [vp[0] + vf[0] * vs * T, vp[1] + vf[1] * vs * T, vp[2] + vf[2] * vs * T];
      /* (on a run it opens up the throttle) */
      const base = a.spd;
      /* (a Vortex winding up holds off in front of you, backing away as you come on) */
      a.spd = e.chg ? clamp((d - 90) * 2, -90, 40) : base * 1.35;
      fly(a, lead, 1.6, 1.1, dt);
      a.spd = base;
      const af = fwd(a),
        to: V3 = [(lead[0] - a.x) / d, (lead[1] - a.y) / d, (lead[2] - a.z) / d],
        off = Math.acos(clamp(af[0] * to[0] + af[1] * to[1] + af[2] * to[2], -1, 1));
      e.fire -= dt;
      if (d < 180 && off < 0.35 && e.fire <= 0 && !(e.type === 'vortex' && !v)) {
        e.fire = rate(e) * (escorts() ? 0.5 : 0.8);
        if (!v)
          for (const s of e.type === 'hornet' ? [-1, 0, 1] : [-1, 1]) {
            /* twin cannons (or a Stinger's three darts) at where you'll be */
            const from: V3 = [a.x + Math.cos(a.yaw) * s * 1.6, a.y, a.z - Math.sin(a.yaw) * s * 1.6];
            G.bul.push({
              x: from[0],
              y: from[1],
              z: from[2],
              vx: (lead[0] + (Math.random() - 0.5) * 16 - from[0]) / T,
              vy: (lead[1] + (Math.random() - 0.5) * 12 - from[1]) / T,
              vz: (lead[2] + (Math.random() - 0.5) * 16 - from[2]) / T,
              t: 0,
              hp: 1,
              hit: 0,
            });
            tone(300, 520, 0.12, 'triangle', 0.04);
          }
        else if (e.sx != null && v.sx != null) {
          /* at a Guard fighter: a tracer, and one may have to pull out for repairs */
          G.fx.push({ k: 'tracer', x: e.sx, y: e.sy!, x2: v.sx, y2: v.sy!, col: '#ff3d6e', t: 0, life: 0.16 });
          if (!f.lost && f.t > 8 && Math.random() < 0.18) {
            guardHit(f, v);
          }
        }
      }
      if (!e.chg && (d < 30 || a.mt <= 0)) {
        a.mode = 'break';
        a.mt = 2.4;
        const p = somewhere();
        [a.cx, a.cy, a.cz] = p;
      }
    }
  } else {
    /* breaking away, then circling somewhere new */
    fly(a, [a.cx!, a.cy!, a.cz!], 1.3, 1, dt);
    if (a.mt <= 0) {
      a.mode = 'loop';
      a.mt = (escorts() ? 2.5 : 3) + Math.random() * (escorts() ? 3 : 4);
      a.lr = (escorts() ? 75 : 60) + Math.random() * 50;
      a.dir = Math.random() < 0.5 ? 1 : -1;
    }
  }
  /* flown right into you: it explodes, and you take the hit */
  if (f.ph === 'fight' && !e.gone && !led && dist(at(a), f.p) < Math.max(4.5, TYPES[e.type].r * 0.7)) {
    e.gone = 1;
    blast(a.x, a.y, a.z);
    if (G.inv <= 0) hurt();
  }
  /* (keep its place in track terms too, which the rest of the game draws and aims by) */
  e.z = a.z;
  e.ox = a.x - X(a.z);
  e.oy = a.y - Y(a.z);
  e.ang = a.bank;
}

/** one of them's hit: it pulls out for repairs, and is back a while later */
export function guardHit(f: AirFight, v: AirAlly) {
  f.lost = 1;
  v.down = 0;
  crunch(0.3, 0.6, 700);
  announce('A Guard fighter is hit and pulling out for repairs. It will be back.');
  radio('guard', 'Guard Two is hit!', 'Pulling out for repairs. Hold them off until I’m back.');
}
/** a Guard fighter that's hit: how long it takes to climb out of sight, and when it's back from repairs */
export const AWAY_T = 5,
  REPAIR_T = 20;
/** your Guard squadron: each chases the bandit fewest of them are on, and shoots when it's lined up */
function stepAllies(dt: number) {
  const f = G.af!,
    foes = G.en.filter((e) => e.ap && !e.gone);
  for (const s of f.allies) {
    const a = s.a;
    if (s.down != null) {
      /* hit: it breaks off smoking, climbs away for repairs, and comes back a while later from behind you */
      s.down += dt;
      if (s.down < AWAY_T) {
        const d = Math.max(1, dist(at(a), f.p)),
          base = a.spd;
        a.spd = base * 1.35;
        fly(a, [a.x + ((a.x - f.p[0]) / d) * 200, a.y + 90, a.z + ((a.z - f.p[2]) / d) * 200], 1.3, 0.9, dt);
        a.spd = base;
        if (!s.home) burn(a, dt);
      } else if (!s.home && s.down > REPAIR_T && f.ph === 'fight') {
        const v = fwd(f);
        Object.assign(a, { x: f.p[0] - v[0] * 60, y: f.p[1] + 14, z: f.p[2] - v[2] * 60, yaw: f.yaw, pitch: 0, bank: 0 });
        s.down = undefined;
        s.tgt = null;
        f.lost = undefined;
        radio('guard', 'Guard Two, back in the fight.', 'All patched up. Let’s finish this.');
      }
      continue;
    }
    if (f.ph === 'back' || !foes.length) {
      /* nothing left: form up ahead of you */
      const v = fwd(f);
      fly(a, [f.p[0] + v[0] * 60 + (s.seed - 3) * 8, f.p[1] + 8, f.p[2] + v[2] * 60], 1.4, 1, dt);
      continue;
    }
    if (!s.tgt || s.tgt.gone) {
      let best: Enemy | null = null,
        n = Infinity;
      for (const e of foes) {
        const c = f.allies.filter((o) => o.tgt === e && o.down == null).length + (e === f.tgt ? 0.5 : 0);
        if (c < n) {
          n = c;
          best = e;
        }
      }
      s.tgt = best;
    }
    const t = s.tgt?.ap;
    if (!t) continue;
    const tf = fwd(t),
      side = (s.seed % 2 ? 1 : -1) * 6;
    fly(
      a,
      [t.x - tf[0] * 30 + Math.cos(t.yaw) * side, t.y - tf[1] * 30 + 3, t.z - tf[2] * 30 - Math.sin(t.yaw) * side],
      1.4,
      1,
      dt,
    );
    s.cool -= dt;
    const d = dist(at(a), at(t));
    if (s.cool <= 0 && d < 120) {
      s.cool = 0.8 + Math.random() * 0.5;
      const e = s.tgt!;
      if (s.sx != null && e.sx != null) {
        G.fx.push({ k: 'tracer', x: s.sx, y: s.sy!, x2: e.sx, y2: e.sy!, col: ALLY, t: 0, life: 0.14 });
        tone(1700, 900, 0.05, 'square', 0.012);
        /* they don't often hit, and never finish one off: the kills are yours */
        if (Math.random() < 0.1 && e.hp > 1) {
          e.hp -= 1;
          e.hit = 0.12;
        }
      }
    }
  }
}

/** a shot reaching you, wherever you are in the arena */
export function airHit(b: { x: number; y: number; z: number; vx: number; vy: number; vz: number; tr?: 1 | boolean; t: number; dec?: 1; fan?: 1; big?: 1 }, on: boolean) {
  const f = G.af!;
  if (towerStops(b)) return true;
  if (on && !b.dec && G.inv <= 0 && Math.hypot(b.x - f.p[0], b.y - f.p[1], b.z - f.p[2]) < (b.fan || b.big ? 5.5 : 3.2)) {
    hurt();
    return true;
  }
  /* (shots that miss fly on for a while, then fade) */
  return b.t > 5;
}

/* ---------- each frame ---------- */

/** (VR) the view eases after your craft's nose, never turning fast or suddenly */
function easeView(rdt: number) {
  const f = G.af!;
  f.vw ??= f.yaw;
  /* (steering yourself, the view keeps up with the stick, so you go where you look) */
  const you = youFly(),
    most = you ? VR_TURN * 1.15 * (f.brake ? BRAKE_TURN : 1) : VR_VIEW,
    want = clamp(wrap(f.yaw - f.vw) * (you ? 4 : 2.2), -most, most);
  f.vt = (f.vt ?? 0) + (want - (f.vt ?? 0)) * Math.min(1, rdt * (you ? 6 : 3));
  f.vw = wrap(f.vw + f.vt * rdt);
}

export function stepAir(dt: number, rdt: number, on: boolean) {
  const f = G.af;
  if (G.afk) G.afk = Math.max(0, G.afk - rdt * 1.8);
  if (!f) return;
  f.t += dt;
  if (f.ph === 'offer') {
    /* aim up into the top of the view, and hold it there, to accept */
    const foes = G.en.some(isFoe) || !!G.cv || (!!f.bs && !!G.boss);
    if (!on || !foes || (!G.cv && !f.bs && f.t > OFFER_T)) {
      offerOff();
      G.af = null;
      return;
    }
    /* (not in VR, where you point at the buttons or push a thumbstick) */
    if (aimY() > H * 0.34) f.low = 1;
    offerHow(f);
    f.up = !vr.on && f.low && aimY() < H * 0.28 ? f.up + rdt : Math.max(0, f.up - rdt * 2);
    $('#h-dfo').style.setProperty('--k', String(Math.min(1, f.up / HOLD_T)));
    if (f.up >= HOLD_T) joinOffer();
    return;
  }
  const p0: V3 = [...f.p];
  stepYou(dt, rdt);
  stepTowers(dt, youFly(), on && f.ph === 'fight');
  if (dt > 0) {
    const was = f.vel ?? airVel(f),
      k = Math.min(1, dt * 5);
    f.vel = [0, 1, 2].map((i) => was[i] + ((f.p[i] - p0[i]) / dt - was[i]) * k) as V3;
  }
  stepAllies(dt);
  stepWrecks(dt);
  if (f.ph === 'in' && f.t >= IN_T) {
    f.ph = 'fight';
    f.t = 0;
  } else if (f.ph === 'fight' && !f.bs) {
    /* (the aircraft carrier is sinking, and that's the fight, as with a boss: its planes come down with it) */
    if (f.ship && (!G.cv || ['crash', 'down', 'gone'].includes(G.cv.ph))) planesFall(dt);
    const left = G.en.filter((e) => e.ap && !e.gone).length,
      /* (it's never over while the carrier is there, unless it has been a wreck on the ground for a moment, or while anything it sent is
         still flying) */
      cv = G.cv && G.cv.ph !== 'gone' && !(G.cv.ph === 'down' && G.cv.t > 3);
    if (!cv && !left) {
      /* every bandit down: an All clear banner while you fly back to the rail */
      radio('guard', 'All bandits down.', 'Nice flying. Back to the rail, Guard Vector One.');
      $('#h-clear').hidden = false;
      announce('All clear. Every bandit is down. Returning to the rail.');
      if (!f.ship || !G.L.flat) mark('dogfight');
      tone(660, 660, 0.18, 'triangle', 0.06);
      tone(990, 990, 0.32, 'triangle', 0.06, 0.18);
      f.ph = 'back';
      f.t = 0;
      f.from = { p: [...f.p], yaw: f.yaw, pitch: f.pitch };
    }
  } else if (f.ph === 'back') {
    /* fly back onto the rail where you left it: ease there from wherever you are, the screen dipping dark at
       the end as the track comes back */
    const k = Math.min(1, f.t / (vr.on ? 1.5 : BACK_T)),
      e = k * k * (3 - 2 * k),
      o = f.from!,
      ry = Math.atan(dX(f.z0)),
      rp: V3 = [X(f.z0) + (G.dx || 0), Y(f.z0) + (G.lift || 0), f.z0];
    f.p = [o.p[0] + (rp[0] - o.p[0]) * e, o.p[1] + (rp[1] - o.p[1]) * e, o.p[2] + (rp[2] - o.p[2]) * e];
    f.yaw = wrap(o.yaw + wrap(ry - o.yaw) * e);
    f.pitch = o.pitch * (1 - e);
    f.bank *= 1 - Math.min(1, rdt * 3);
    /* (in VR it goes dark almost at once, and you turn to the track unseen) */
    if (vr.on) G.afk = Math.max(G.afk ?? 0, clamp((k - 0.08) / 0.35, 0, 1));
    else if (k > 0.8) G.afk = Math.max(G.afk ?? 0, (k - 0.8) / 0.2);
    if (k >= 1) leave();
  }
  if (vr.on && G.af) {
    easeView(rdt);
    if (f.ph === 'back' && (G.afk ?? 0) >= 1) {
      f.vw = Math.atan(dX(f.z0));
      f.vt = 0;
    }
  } else f.vw = undefined;
  /* (your view banks with your turns; not with Reduce motion, or in VR) */
  G.roll = S.calm || vr.on ? 0 : f.bank;
}

/** the boss is beaten, and that's the fight: its planes lose power one after another (every third of a second, so their fires
    never flash too fast) and fall out of the sky. Nothing more can hurt you. all: every one that's left */
export function planesFall(dt: number, all = false) {
  G.bul = [];
  G.inv = Math.max(G.inv, 0.5);
  const f = G.af;
  if (!f) return;
  f.drop = (f.drop ?? 0.3) - dt;
  for (const e of G.en) {
    if (!e.ap || e.gone || (f.drop > 0 && !all)) continue;
    f.drop = 0.34;
    e.gone = 1;
    (f.wrecks ??= []).push({ a: { ...e.ap }, type: e.type, seed: e.ph, t: 0, vy: 0 });
  }
}

/** back on the rail: the track's enemies come back and it carries on */
function leave() {
  const f = G.af!;
  /* (the banner stays a moment into the track, then goes) */
  window.setTimeout(() => ($('#h-clear').hidden = true), 1200);
  /* (anything still on its way to you is yours) */
  for (const e of [...G.en]) if (e.wp && !e.gone) collect(e);
  G.en = [...G.en.filter((e) => !e.ap && !e.wp && e.gw == null), ...f.stash];
  G.bul = [];
  G.af = null;
  /* (a carrier you brought down is still there, burning beside the track) */
  leaveWreck();
  G.cv = null;
  /* (Dogfight mode: the next carrier is tougher) */
  if (G.dfOnly) {
    G.dfOnly++;
    /* (and once you're well along the track, you come back down at its start, in the dark, where the sky is open) */
    if (G.z > G.L.len * 0.4) railAgain();
  }
  G.afk = 1;
  G.roll = 0;
  announce('Back on the rail.');
}

/** (Dogfight mode) back to the start of the track: it never runs out, and never reaches a boss */
export function railAgain() {
  G.z = 0;
  G.wi = 0;
  G.en = [];
  G.bul = [];
  takeAll();
  G.packs = [];
  G.afk = 1;
}

/** stop any dogfight (a run ends or restarts) */
export function airOff() {
  offerOff();
  G.cv = null;
  $('#h-clear').hidden = true;
  G.af = null;
  G.afk = 0;
}

/** the bandits left, for the status line */
export const airLeft = () => G.en.filter((e) => e.ap && !e.gone).length;
