/* Dogfights off the rail. When an enemy carrier comes through its portal (game/carrier.ts), the game holds still and two
   buttons offer a dogfight: Join Dog Fight (or aim up and hold it there) breaks off the rail and climbs into a disc of
   open sky where everyone flies free; Stay on Rail keeps you on the track. The War Machine's charge can also take you
   off the rail, to circle it. Your Guard squadron comes with you: each picks a bandit to chase, and the bandits
   turn on them as well as on you. How you fly is an option: your craft follows the enemy and you just aim and shoot,
   as on the rail; or you steer with the reticle (the further from the middle, the harder the turn) until an enemy
   comes into view, then lock on and follow it as if on a rail; or you steer the whole time. Near the edge of the
   arena your craft eases round to follow its curve, whatever you do, until you steer back in. When the last bandit is down (or they run, after a minute and a half), you fly back onto the rail where you
   left it, and the track carries on.
   In VR the offer and the steering are the headset's own (vr/vr.ts): you steer with a thumbstick, so the reticle
   only aims; the view stays level and eases after your craft's nose, turns are gentler, and the trip back to the rail
   happens in the dark, all for comfort. */
import { F, H, W } from '../config';
import { crunch, howl, tone } from '../audio/sfx';
import { announce, $ } from '../dom';
import { biomeAt, dX, groundAt, X, Y } from '../level/track';
import { cs, toScr } from '../render/camera';
import { boom, popText } from '../render/fx';
import { S } from '../settings';
import { G, inp, mode } from '../state';
import type { AirFight, AirPilot, CarrierGun, Enemy, V3 } from '../types';
import { radio } from '../ui/radio';
import { vr } from '../vr/flag';
import { hurt, rate } from './combat';
import { ALLY } from './support';
import { carrierPush, carrierStay, foeHp, openAhead, carrierQuit } from './carrier';
import { bWorld } from './bossShape';
import { over } from '../ui/menu';
import { backPrompt, circleGuns } from './warCharge';

/** the arena: its radius, and how high above the ground its floor and ceiling are */
const R = 560,
  FLOOR = 12,
  CEIL = 240;
/** your speed, and theirs */
const YOU_SPD = 58,
  FOE_SPD = 52,
  ALLY_SPD = 56;
/** how long the offer stands, how long you hold your aim up to take it, and the climb out */
const OFFER_T = 7,
  HOLD_T = 0.45,
  IN_T = 1.8,
  BACK_T = 2.6;
/** after this long the bandits left break off and run */
const RUN_T = 90;
/** a carrier leaves after this long in a dogfight, guns or no guns (seconds), so nobody is ever stuck circling it */
const CARRIER_T = 180;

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
const isFoe = (e: Enemy) => (e.type === 'raider' || e.type === 'drone') && !e.gone;

/** an enemy squadron has come in: offer a dogfight */
export function offerAirFight(quiet = false) {
  if ((!S.dogfight && !quiet && !G.dfOnly) || G.af || mode !== 'play') return;
  /* (never from a tunnel or under any other roof) */
  if (!openAhead(20)) return;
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
  $('#h-dfo-t').textContent = G.cv ? 'Enemy carrier ahead' : 'Enemy squadron';
  $('#h-dfo').hidden = false;
  /* (the game holds still while you choose; Join is ready for Enter or Space) */
  $<HTMLButtonElement>('#dfo-join').focus({ preventScroll: true });
  announce(`${G.cv ? 'An enemy carrier is launching fighters.' : 'Enemy squadron.'} The game is paused. Join the dog fight, or stay on the rail.`);
  tone(520, 780, 0.18, 'square', 0.05);
}
/** the War Machine's charge, and you chose to fight: break off the rail and circle it, in the open round it */
export function circleBoss() {
  if (G.af || !G.boss) return;
  offerAirFight(true);
  const f = G.af as AirFight | null;
  if (!f) return;
  f.wm = 1;
  enter();
}
/** circling the War Machine: back to the rail (from its prompt, or when time's up) */
export function circleBack() {
  const f = G.af;
  if (!f?.wm || f.ph !== 'fight') return;
  backPrompt(false);
  f.ph = 'back';
  f.t = 0;
  f.from = { p: [...f.p], yaw: f.yaw, pitch: f.pitch };
  announce('Returning to the rail.');
}
function offerOff() {
  const el = $('#h-dfo');
  /* (don't strand keyboard focus on a button that's going away) */
  if (el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  el.hidden = true;
}
/** join the dogfight on offer (its button, aiming up, or Dogfight mode joining for you) */
export function joinOffer() {
  if (G.af?.ph === 'offer') enter();
}
/** the offer's two buttons */
export function initAirOffer() {
  $('#dfo-join').addEventListener('click', joinOffer);
  $('#dfo-stay').addEventListener('click', () => {
    if (G.af?.ph !== 'offer') return;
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
    dyw = wrap(wy - a.yaw);
  /* (in VR everyone turns more gently, so you can keep up without your view whipping round) */
  const yours = f.tgt?.ap === a,
    most = !vr.on ? turn : Math.min(turn * VR_FOE, yours ? VR_PREY : 9);
  a.yaw = wrap(a.yaw + clamp(dyw, -most * dt, most * dt));
  a.pitch += clamp(wp - a.pitch, -climb * dt, climb * dt);
  a.bank += (clamp(-dyw * 1.3, -1.1, 1.1) - a.bank) * Math.min(1, dt * 3);
  move(a, dt);
  a.y = clamp(a.y, f.floor + 2, f.ceil);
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
  f.ph = 'in';
  f.t = 0;
  f.z0 = z0;
  f.ground = Y(z0) + groundAt(z0);
  f.city = [0, 60, 120].some((d) => biomeAt(z0 + d) === 'city');
  f.floor = f.ground + FLOOR;
  f.ceil = f.ground + CEIL;
  f.c = [X(z0) + Math.sin(yaw) * 170, f.ground + 70, z0 + Math.cos(yaw) * 170];
  /* (with a carrier, the arena is round it: wider, and high enough to fly under it) */
  const cv = G.cv;
  if (f.wm && G.boss) {
    /* (round the War Machine: a tighter ring, low enough to strafe its flanks) */
    const w = bWorld(0, 0, 0, G.boss.yaw ?? 0);
    f.c = [w[0], f.ground + 45, w[2]];
    f.R = 190;
    f.ceil = f.ground + 110;
  } else if (cv) {
    /* (centred between you and it, so you start well inside) */
    f.c = [(cv.p[0] + X(z0)) / 2, f.ground + 70, (cv.p[2] + z0) / 2];
    f.R = 720;
    f.ceil = Math.max(f.ceil, cv.p[1] + 40);
    cv.ph = 'fight';
    cv.t = 0;
  }
  f.p = [X(z0) + (G.dx || 0), Y(z0) + (G.lift || 0), z0];
  f.yaw = yaw;
  f.pitch = 0;
  f.bank = 0;
  f.roll0 = G.off || 0;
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
      spd: FOE_SPD + Math.random() * 8,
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
  /* your Guard squadron comes with you */
  for (const s of G.dog?.ships ?? [])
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
  if (!f.allies.length)
    for (let i = 0; i < 3; i++)
      f.allies.push({
        a: { x: f.p[0] + (i - 1) * 14, y: f.p[1] + 10 + i * 3, z: f.p[2] - 30 - i * 10, yaw, pitch: 0.25, bank: 0, spd: ALLY_SPD + 6 },
        seed: i * 2.3 + 1,
        cool: 2 + Math.random(),
        tgt: null,
      });
  G.dog = null;
  G.afk = 1;
  radio('guard', 'Guard Vector One, breaking off the rail to engage!', f.allies.length ? 'Guard squadron is with you. Shoot down the bandits.' : 'Shoot down the bandits.');
  announce('Dogfight. You have broken off the rail into open sky.' + { free: ` Steer with ${vr.on ? 'the left thumbstick' : 'the reticle'}.`, lock: ` Steer with ${vr.on ? 'the left thumbstick' : 'the reticle'}. Your craft locks on to an enemy that comes into view and follows it. ${vr.on ? 'Hold the thumbstick over' : 'Hold your aim at the edge of the screen'} to break the lock.`, auto: ' Your craft follows the bandits: aim and shoot.' }[S.fly]);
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
/** slide round a point in a ring of this radius at this height, nose turned in to face it */
function orbit(c: V3, R0: number, y: number, look: number, dt: number, rdt: number) {
  const f = G.af!,
    r0 = Math.hypot(f.p[0] - c[0], f.p[2] - c[2]),
    r = r0 + clamp((R0 - r0) * 0.8, -90, 90) * dt,
    a = Math.atan2(f.p[0] - c[0], f.p[2] - c[2]) + ((vr.on ? VR_ORBIT : 55) / Math.max(40, r)) * dt,
    py = f.p[1] + (y - f.p[1]) * Math.min(1, dt * 0.8);
  f.p = [c[0] + Math.sin(a) * r, py, c[2] + Math.cos(a) * r];
  const ly = Math.atan2(c[0] - f.p[0], c[2] - f.p[2]) + 0.06,
    lp = Math.atan2(look - f.p[1], r);
  f.yaw = wrap(f.yaw + wrap(ly - f.yaw) * Math.min(1, dt * 2.5));
  f.pitch += (lp - f.pitch) * Math.min(1, dt * 2.5);
  f.bank += (0.18 - f.bank) * Math.min(1, rdt * 2);
  f.warn = 0;
  f.spd = vr.on ? VR_ORBIT : 55;
  rollSwoop();
}
/** (when not flying free) is it time for a run at the carrier's guns? They take turns with chasing its fighters:
    16 seconds at the guns, then 10 after a bandit (or back at the guns at once if none are up) */
function gunRun(dt: number) {
  const f = G.af!,
    cv = G.cv,
    was = f.gun;
  if (!cv || cv.ph !== 'fight') return (f.gun = false);
  f.cyc = (f.cyc ?? 0) + dt;
  f.gun = f.cyc % 26 < 16 || !airLeft();
  if (f.gun && !was) {
    popText(W / 2, H * 0.3, 'Gun run: shoot out its turrets', '#ff9a3d', 2);
    announce('Gun run. Circling the carrier: shoot its turrets.');
  } else if (was && !f.gun) popText(W / 2, H * 0.3, 'Back after the bandits', '#2ee8ff', 1.6);
  return f.gun;
}
/** how you're really moving through the arena, for enemies to lead their shots by */
export const airVel = (f: AirFight): V3 => {
  const v = fwd(f),
    s = f.spd ?? YOU_SPD;
  return f.vel ?? [v[0] * s, v[1] * s, v[2] * s];
};

/* ---------- crashes ---------- */

/** an explosion out in the arena, sized and heard by how far off it is */
function blast(x: number, y: number, z: number) {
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
  G.fx.push({ k: 'flash', x, y, r: clamp((3 * F) / c[2], 6, 40) * (0.7 + Math.random() * 0.6), col: Math.random() < 0.6 ? '#ff9a3d' : '#5a5a5a', t: 0, life: 0.5 });
}
/** a bandit shot down: its burning wreck spins down out of the sky, and explodes where it hits the ground */
export function airDown(e: Enemy) {
  const f = G.af;
  if (!f || !e.ap || f.ph === 'offer') return;
  (f.wrecks ??= []).push({ a: { ...e.ap }, type: e.type === 'drone' ? 'drone' : 'raider', seed: e.ph, t: 0, vy: 0 });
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

/** how long an enemy has to be in view before you lock on, how long your aim is held at the screen's edge to break
    the lock, and how long before it can lock again after that */
const LOCK_T = 0.35,
  BREAK_T = 0.5,
  RELOCK_T = 2.5;
/** (Lock on target) take, keep or drop the lock. An enemy fighter in view is locked on to (the one nearest the
    reticle); the carrier only when you hold your aim near one of its guns */
function stepLock(rdt: number) {
  const f = G.af!,
    cv = G.cv?.ph === 'fight' ? G.cv : null;
  if (f.lock) {
    if (f.lock === 'cv' ? !cv : f.lock.gone || !f.lock.ap) {
      /* (shot down: the next one in view is locked on to) */
      f.lock = null;
      f.lkT = 0;
      return;
    }
    const out = vr.on ? Math.hypot(...vr.steer) > 0.6 : Math.abs(inp.rx / W - 0.5) > 0.44 || Math.abs(inp.ry / H - 0.5) > 0.44;
    f.brk = out ? (f.brk ?? 0) + rdt : Math.max(0, (f.brk ?? 0) - rdt * 2);
    if (f.brk >= BREAK_T) {
      f.lock = null;
      f.brk = 0;
      f.lkT = -RELOCK_T;
      popText(W / 2, H * 0.3, 'Lock broken: you have control', '#2ee8ff', 1.4);
      announce('Lock broken. You have control.');
      tone(700, 420, 0.12, 'square', 0.04);
    }
    return;
  }
  f.lkT = f.lkT ?? 0;
  if (f.lkT < 0) return void (f.lkT = Math.min(0, f.lkT + rdt));
  const seen = (o: Enemy | CarrierGun) => o.sx != null && Math.abs(o.sx / W - 0.5) < (vr.on ? 0.55 : 0.42) && Math.abs(o.sy! / H - 0.5) < (vr.on ? 0.9 : 0.42),
    off = (o: Enemy | CarrierGun) => Math.hypot(o.sx! - inp.rx, o.sy! - inp.ry);
  let best: Enemy | 'cv' | null = null,
    bd = Infinity;
  for (const e of G.en)
    if (e.ap && !e.gone && seen(e) && dist(at(e.ap), f.p) < 240 && off(e) < bd) {
      bd = off(e);
      best = e;
    }
  if (!best && cv && cv.guns.some((g) => !g.gone && seen(g) && off(g) < 90)) best = 'cv';
  f.lkT = best ? f.lkT + rdt : 0;
  if (!best || f.lkT < (best === 'cv' ? 0.9 : LOCK_T)) return;
  f.lock = best;
  f.brk = 0;
  f.cyc = 0;
  const what = best === 'cv' ? 'carrier' : best.type === 'drone' ? 'Screamer' : 'bandit';
  announce(`Locked on: ${what}.`);
  tone(880, 1320, 0.09, 'square', 0.04);
}

/** locked on: carried along behind it as if on a rail, easing to a spot behind and a little above it, with your nose
    held on it so it stays in your sights */
function railBehind(t: AirPilot, dt: number, rdt: number) {
  const f = G.af!,
    tf = fwd(t),
    slot: V3 = [t.x - tf[0] * 42, t.y - tf[1] * 42 + 6, t.z - tf[2] * 42],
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
  f.pitch = clamp(f.pitch + clamp((Math.atan2(t.y - f.p[1], Math.hypot(dx, dz)) - f.pitch) * 4, -1.6, 1.6) * dt, -0.8, 0.8);
  f.bank += (clamp(-turn * 0.2, -0.3, 0.3) - f.bank) * Math.min(1, rdt * 3);
  f.spd = clamp(Math.hypot(...v), 45, 98);
  f.yr = turn;
  f.wall = undefined;
  f.warn = 0;
  rollSwoop();
  carrierPush(f.p);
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
      const you = S.fly !== 'auto' && !f.lock;
      popText(W / 2, H * 0.3, you ? 'Following the edge: steer in to turn away' : 'Following the edge of the arena', '#ffd23d', 1.8);
      announce(you ? 'Following the edge of the arena. Steer inward to turn away.' : 'Following the edge of the arena.');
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

/** you: climbing out, following a bandit or steered by the reticle, and eased round at the edge */
function stepYou(dt: number, rdt: number) {
  const f = G.af!;
  let yr = 0,
    pr = 0;
  if (f.ph === 'in') {
    /* climbing out of the rail toward the middle of the arena */
    const wy = Math.atan2(f.c[0] - f.p[0], f.c[2] - f.p[2]);
    yr = clamp(wrap(wy - f.yaw) * 1.2, -0.8, 0.8);
    pr = clamp((0.4 * (1 - f.t / IN_T) - f.pitch) * 3, -1, 1);
  } else if (f.ph === 'fight') {
    if (S.fly === 'lock' && !f.wm) stepLock(rdt);
    else f.lock = null;
    if ((!f.lock && !(vr.on && S.fly === 'auto' && !f.gun)) || f.lock === 'cv') f.lv = undefined;
    if (S.fly !== 'auto' && !f.lock && !f.wm) {
      f.tgt = null;
      /* the reticle steers: outside a small middle zone, the further out, the harder the turn */
      const dz = (v: number) => (Math.abs(v) < 0.12 ? 0 : Math.sign(v) * ((Math.abs(v) - 0.12) / 0.88)),
        ax = vr.on ? vr.steer[0] : dz((inp.rx - W / 2) / (W / 2)),
        ay = vr.on ? vr.steer[1] : dz((inp.ry - H / 2) / (H / 2));
      yr = ax * (vr.on ? VR_TURN : 1.5);
      pr = -ay * (vr.on ? VR_TURN : 1.1);
      /* (let go and the nose drifts back to level) */
      if (!ay) pr = -f.pitch * 0.5;
    } else if (f.wm) {
      /* round the War Machine, gunship-style: your craft slides round a ring about it with its nose turned in,
         so it stays in your sights while you strafe its flanks and back */
      orbit(f.c, 95, f.ground + 32 + Math.sin(f.t * 0.6) * 6, f.ground + 20, dt, rdt);
      return;
    } else if (f.lock === 'cv' ? (f.cyc = (f.cyc ?? 0) + dt) : !f.lock && gunRun(dt)) {
      /* a gun run: the same sweep round the carrier, rising over its back and dipping under its belly, so each of
         its turrets comes into your sights in turn */
      const p = G.cv!.p;
      orbit(p, 112, p[1] + Math.sin(f.cyc! * 0.55) * 34, p[1] + Math.sin(f.cyc! * 0.55) * 6, dt, rdt);
      carrierPush(f.p);
      return;
    } else {
      /* follow a bandit: the one you're locked on to, or the nearest, until it's down */
      if (f.lock) {
        f.tgt = f.lock as Enemy;
        railBehind(f.tgt.ap!, dt, rdt);
        return;
      }
      if (!f.tgt || f.tgt.gone || !f.tgt.ap) {
        let best: Enemy | null = null,
          bd = Infinity;
        for (const e of G.en)
          if (e.ap && !e.gone) {
            const d = dist(at(e.ap), f.p);
            if (d < bd) {
              bd = d;
              best = e;
            }
          }
        f.tgt = best;
      }
      const t = f.tgt?.ap;
      if (t && vr.on) {
        /* (in VR you're carried along behind it, as when locked on: smooth, and it stays in front of you) */
        railBehind(t, dt, rdt);
        return;
      }
      if (t) {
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
  if ((f.bump ?? 0) > 0) {
    /* bouncing off the carrier: pushed clear, your nose swinging away from it */
    f.bump! -= dt;
    const most = vr.on ? VR_TURN : 1.5;
    yr = clamp(wrap(f.away! - f.yaw) * 2.5, -most, most);
    f.p[0] += Math.sin(f.away!) * 45 * dt;
    f.p[2] += Math.cos(f.away!) * 45 * dt;
  }
  /* the edge of the arena: you follow its curve; the floor and ceiling pull your nose up or down */
  const kF = clamp((f.floor + 25 - f.p[1]) / 25, 0, 1),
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
    want = t ? YOU_SPD + clamp((dist(at(t), f.p) - 42) * 0.6, -18, 40) : YOU_SPD;
  f.spd = (f.spd ?? YOU_SPD) + (want - (f.spd ?? YOU_SPD)) * Math.min(1, dt * 1.5);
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
  /* (it only counts against you while you're the one steering) */
  if (carrierPush(f.p) && f.ph === 'fight' && S.fly !== 'auto' && !f.lock && !f.wm) strike();
}

/** an enemy fighter: circling, making an attack run on you or a Guard fighter, or breaking away */
export function airFoe(e: Enemy, dt: number) {
  const a = e.ap!,
    f = G.af;
  if (!f || f.ph === 'offer') return;
  a.mt = (a.mt ?? 0) - dt;
  if (f.ph === 'back' || f.ph === 'in') {
    /* (while you climb out they keep circling; once you head back they're gone) */
    const th = Math.atan2(a.x - a.cx!, a.z - a.cz!) + a.dir! * 0.6;
    fly(a, [a.cx! + Math.sin(th) * a.lr!, a.cy!, a.cz! + Math.cos(th) * a.lr!], 1.1, 0.8, dt);
  } else if (a.mode === 'loop') {
    const th = Math.atan2(a.x - a.cx!, a.z - a.cz!) + a.dir! * 0.6;
    fly(a, [a.cx! + Math.sin(th) * a.lr!, a.cy! + Math.sin(e.t * 0.7 + e.ph) * 8, a.cz! + Math.cos(th) * a.lr!], 1.1, 0.8, dt);
    if (a.mt <= 0) {
      /* an attack run: usually on you, sometimes on one of your squadron (which draws them off you) */
      const up = f.allies.filter((s) => s.down == null);
      a.vic = up.length && Math.random() < 0.4 ? up[Math.floor(Math.random() * up.length)] : null;
      a.mode = 'run';
      a.mt = 6;
      /* (a Screamer howls as it dives in) */
      if (e.type === 'drone') howl();
    }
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
      a.spd = base * 1.35;
      fly(a, lead, 1.6, 1.1, dt);
      a.spd = base;
      const af = fwd(a),
        to: V3 = [(lead[0] - a.x) / d, (lead[1] - a.y) / d, (lead[2] - a.z) / d],
        off = Math.acos(clamp(af[0] * to[0] + af[1] * to[1] + af[2] * to[2], -1, 1));
      e.fire -= dt;
      if (d < 180 && off < 0.35 && e.fire <= 0) {
        e.fire = rate(e) * 0.8;
        if (!v)
          for (const s of [-1, 1]) {
            /* twin cannons at where you'll be */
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
          /* at a Guard fighter: a tracer, and one may go down */
          G.fx.push({ k: 'tracer', x: e.sx, y: e.sy!, x2: v.sx, y2: v.sy!, col: '#ff3d6e', t: 0, life: 0.16 });
          if (!f.lost && f.t > 8 && Math.random() < 0.18) {
            f.lost = 1;
            v.down = 0;
            crunch(0.3, 0.6, 700);
            announce('A Guard fighter is hit and going down.');
            popText(W / 2, H * 0.3, 'Guard Two is hit!', ALLY, 1.4);
          }
        }
      }
      if (d < 30 || a.mt <= 0) {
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
      a.mt = 3 + Math.random() * 4;
      a.lr = 60 + Math.random() * 50;
      a.dir = Math.random() < 0.5 ? 1 : -1;
    }
  }
  /* flown right into you: it explodes, and you take the hit */
  if (f.ph === 'fight' && !e.gone && dist(at(a), f.p) < 4.5) {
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

/** your Guard squadron: each chases the bandit fewest of them are on, and shoots when it's lined up */
function stepAllies(dt: number) {
  const f = G.af!,
    foes = G.en.filter((e) => e.ap && !e.gone);
  for (const s of f.allies) {
    const a = s.a;
    if (s.down != null) {
      /* hit: rolling over and falling away trailing sparks */
      s.down += dt;
      a.pitch = Math.max(-0.9, a.pitch - dt * 0.8);
      a.bank += dt * 5;
      move(a, dt);
      a.y -= s.down * 20 * dt;
      burn(a, dt);
      if (a.y <= f.ground + 1) blast(a.x, f.ground + 1, a.z);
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
    fly(a, [t.x - tf[0] * 30 + Math.cos(t.yaw) * side, t.y - tf[1] * 30 + 3, t.z - tf[2] * 30 - Math.sin(t.yaw) * side], 1.4, 1, dt);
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
  f.allies = f.allies.filter((s) => s.down == null || s.a.y > f.ground + 1);
}

/** a shot reaching you, wherever you are in the arena */
export function airHit(b: { x: number; y: number; z: number; t: number; dec?: 1; fan?: 1 }, on: boolean) {
  const f = G.af!;
  if (on && !b.dec && G.inv <= 0 && Math.hypot(b.x - f.p[0], b.y - f.p[1], b.z - f.p[2]) < 3.2) {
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
  const want = clamp(wrap(f.yaw - f.vw) * 2.2, -VR_VIEW, VR_VIEW);
  f.vt = (f.vt ?? 0) + (want - (f.vt ?? 0)) * Math.min(1, rdt * 3);
  f.vw = wrap(f.vw + f.vt * rdt);
}

export function stepAir(dt: number, rdt: number, on: boolean) {
  const f = G.af;
  if (G.afk) G.afk = Math.max(0, G.afk - rdt * 1.8);
  if (!f) return;
  f.t += dt;
  if (f.ph === 'offer') {
    /* aim up into the top of the view, and hold it there, to accept */
    const foes = G.en.some(isFoe) || !!G.cv;
    if (!on || !foes || (!G.cv && f.t > OFFER_T)) {
      offerOff();
      G.af = null;
      return;
    }
    /* (not in VR, where you point at the buttons or push a thumbstick) */
    f.up = !vr.on && inp.ry < H * 0.28 ? f.up + rdt : Math.max(0, f.up - rdt * 2);
    $('#h-dfo').style.setProperty('--k', String(Math.min(1, f.up / HOLD_T)));
    if (f.up >= HOLD_T) enter();
    return;
  }
  const p0: V3 = [...f.p];
  stepYou(dt, rdt);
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
  } else if (f.ph === 'fight' && f.wm) {
    /* circling the War Machine: after a while, the way back is offered (aim up and hold, or its button); you
       go back anyway a little later, or as soon as it's down */
    if (G.boss) circleGuns(G.boss, dt);
    if (f.t > 14 && !f.bk) {
      f.bk = 1;
      backPrompt(true);
    }
    if (f.bk) f.up = !vr.on && inp.ry < H * 0.22 ? f.up + rdt : Math.max(0, f.up - rdt * 2);
    if (!G.boss || G.boss.phase !== 'fight' || f.t > 26 || f.up > 0.45) circleBack();
  } else if (f.ph === 'fight') {
    const left = G.en.filter((e) => e.ap && !e.gone).length,
      /* (with a carrier, not over until it has gone through its portal; and the bandits don't run while it's
         there) */
      cv = G.cv && G.cv.ph !== 'gone';
    if (f.t > CARRIER_T) carrierQuit();
    if (!cv && (!left || f.t > RUN_T)) {
      if (left) {
        radio('guard', 'The bandits are running.', 'Back to the rail, Guard Vector One.');
        for (const e of G.en) if (e.ap) e.gone = 1;
      } else {
        /* every bandit down: an All clear banner while you fly back to the rail */
        radio('guard', 'All bandits down.', 'Nice flying. Back to the rail, Guard Vector One.');
        $('#h-clear').hidden = false;
        announce('All clear. Every bandit is down. Returning to the rail.');
        tone(660, 660, 0.18, 'triangle', 0.06);
        tone(990, 990, 0.32, 'triangle', 0.06, 0.18);
      }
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

/** back on the rail: the track's enemies come back and it carries on */
function leave() {
  const f = G.af!;
  /* (the banner stays a moment into the track, then goes) */
  window.setTimeout(() => ($('#h-clear').hidden = true), 1200);
  G.en = [...G.en.filter((e) => !e.ap), ...f.stash];
  G.bul = [];
  G.af = null;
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
  G.packs = [];
  G.afk = 1;
}

/** stop any dogfight (a run ends or restarts) */
export function airOff() {
  offerOff();
  backPrompt(false);
  G.cv = null;
  $('#h-clear').hidden = true;
  G.af = null;
  G.afk = 0;
}

/** the bandits left, for the status line */
export const airLeft = () => G.en.filter((e) => e.ap && !e.gone).length;

