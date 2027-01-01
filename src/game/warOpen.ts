/* The War Machine's fight, in three acts:
     1. Its own weapons. It drops out of the sky and comes at you on four legs, never far off. Its trunk swings right across you (roll), its tusks
        charge and fire, and it rears up to stamp; between times its trunk hoses you, the missile turrets on its back legs ripple and the Gatling guns
        on its knees cross their fire. Each is lost when it's shot off.
     2. Its tower. With those gone the gun tower on its back rises out of its armour: missile boxes, a gun that turns right round, and two bays that
        let Vortexes out (the only place they're met). It starts to charge at you.
     3. Its core. The tower blown off, the reactor under it is open for good. It puts its head down and charges, twice in a row, and fights with
        what can't be shot off: its feet, the mortars on its haunches, the furnace in its chest and a beam from between its eyes.
   Down to half its health, whichever act that comes in, it sits up on its hind legs and calls Nightfall (nightfall()).
   Where its parts are is in warShape.ts; the drawing, in render/bossWar.ts. */
import { T as TROPHY } from './trophies';
import { crunch, howl, tone } from '../audio/sfx';
import { H, W } from '../config';
import { announce } from '../dom';
import { ease } from '../level/track';
import { popText } from '../render/fx';
import { S as PS } from '../settings';
import { detonate } from './nuke';
import { startCut } from './strikeCut';
import { G } from '../state';
import type { AirFight, Boss, BossSeg, V3 } from '../types';
import { radio } from '../ui/radio';
import { rollNow } from '../ui/rollWarn';
import { airVel } from './airfight';
import { beamAt } from './beam';
import { blastAt } from './blast';
import { bLocal, bWorld, levAim, look } from './bossShape';
import { hurt, shootAt } from './combat';
import { bigMissile } from './ironclad';
import { sendFoe } from './open';
import { ACT, BAY, CALL, AERIALS, crown, DISH, earGone, isBay, isEar, isFlank, isKneeGun, isRack, isTower, NECK, nightAt, SIT, SIT_LOW, sitting, STRIDE, STRIKE, SWEEPS, TOP, WALK, warArc, warAt, warLens, WAR_BASE, warPos, warStage, type WarAct } from './warShape';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  warPosNeck: V3 = warAt(...NECK),
  shake = (k: number) => {
    if (!PS.calm) G.shake = Math.max(G.shake ?? 0, k);
  };
/** how far off it likes to stay, how near it comes to strike, and how near a blow has to be to land */
const NEAR = 150,
  HITS = 96,
  REACH = 122,
  /** its charge: how long it paws the ground (the first, and straight after another), how fast it comes, and how near it gets */
  AIM = 1.4,
  AGAIN = 1,
  RUN = 92,
  LANDS = 92,
  /** how far out from the middle it may go, and how long it takes to come down out of the sky */
  EDGE = 250,
  FALL = 1.5;
/** seconds between its big moves, in each act */
const GAP = [1.5, 1.4, 1.1];
const has = (b: Boss, i: number) => !!b.segs[i] && !b.segs[i].gone;
/** a roll begun in the last moment gets you clear */
const rolled = (b: Boss) => (b.ramR ?? 9) <= 0.7;

function act(b: Boss, k: WarAct, i?: number) {
  b.wa = { k, t: 0, i };
}
const said = (b: Boss, line: string, who: string, more: string) => {
  /* (each only the first time) */
  if ((b.told ??= []).includes(line)) return;
  b.told.push(line);
  radio('copilot', who, more, true);
};
function call(big: string, spoken: string) {
  popText(W / 2, H * 0.2, big, look.core, 1.7);
  announce(spoken);
}

/** each frame: where it goes and what it's doing. How high its middle is over the ground (world units) */
export function warRoam(b: Boss, f: AirFight, dt: number): number {
  const S = b.S || 1,
    at = b.at!,
    x = f.p[0] - at[0],
    z = f.p[2] - at[1],
    d = Math.hypot(x, z) || 1,
    st = b.stg ?? 0,
    toward = (v: number, to: number, k: number) => v + (to - v) * Math.min(1, dt * k);
  /* (you circle the middle of the arena, not it: it's the one that comes to you) */
  b.hub = [f.c[0], f.c[2]];
  b.twr = toward(b.twr ?? 0, st ? 1 : 0, 1.6);
  for (const g of b.segs) if (isTower(g.i)) g.hide = st && b.twr > 0.8 ? 0 : 1;
  b.ramR = G.brl ? 0 : (b.ramR ?? 9) + dt;
  /* down out of the sky, onto the far side of the arena */
  if ((b.ent ?? 0) < FALL) return arrive(b, f, dt);
  if (b.phase === 'die') return topple(b, dt);
  if (b.phase !== 'fight') return (b.hgt = WAR_BASE) * S;

  let turn = 1.2,
    top = 0;
  const now = warStage(b);
  if (now > st) next(b, now as 1 | 2);
  if (b.wa) {
    const a = b.wa,
      A = ACT[a.k],
      was = a.t;
    a.t += dt;
    if (a.k === 'swing') {
      /* closing in as its trunk draws back, then rooted to the spot as it comes round */
      top = a.t < A.hit - 0.2 ? clamp((d - HITS) * 1.7, 0, 92) : 0;
      turn = a.t < A.hit - 0.25 ? 2.6 : 0.2;
      const warn = A.hit - 0.62;
      if (was < warn && a.t >= warn && d < REACH + 20) rollNow(a.i! > 0 ? 1 : -1, 'Trunk');
      if (was < A.hit && a.t >= A.hit) swing(b, d);
    } else if (a.k === 'lance') turn = a.t < A.hit - 0.2 ? 2.4 : 0.4;
    else if (a.k === 'stomp') {
      turn = 1.6;
      if (was < A.hit && a.t >= A.hit) stomp(b, f);
    }
    if (a.t >= A.T) {
      b.wa = undefined;
      b.ramN = GAP[b.stg ?? 0] * (b.loop ? 0.75 : 1) + Math.random();
    } else if (a.t > A.hit - 1 && a.t < A.hit + 0.2) b.fireT = Math.max(b.fireT, 0.5); /* (its guns only go quiet as the blow lands, so there's one thing to dodge) */
  } else if (b.ram) [top, turn] = charge(b, dt, d, x, z);
  else {
    /* (it stands its ground while it's calling) */
    top = b.nf ? 0 : clamp((d - NEAR) * 1.1, -40, 64);
    if ((b.ramN = (b.ramN ?? 3) - dt) <= 0 && d < 280 && !b.lz && !b.nf) big(b);
  }
  if (st === 1) vortexes(b, dt);
  nightfall(b, f, dt);
  if (b.nf?.ph !== 'fall') mortars(b, dt);
  if (st === 2) eyeBeam(b, f, dt);
  else {
    /* its head follows you */
    const q = bLocal(f.p);
    b.lzY = toward(b.lzY ?? 0, clamp(levAim(b, warPosNeck), -0.5, 0.5), 3);
    b.lzE = clamp(Math.atan2(q[1] - warPosNeck[1], Math.hypot(q[0], q[2])), -0.3, 0.25);
  }
  sitUp(b, dt);
  b.nod = toward(b.nod ?? 0, b.ram === 'aim' || b.ram === 'go' ? 1 : 0, 5);

  b.yaw = wrap((b.yaw ?? 0) + clamp(wrap(Math.atan2(-x, -z) - (b.yaw ?? 0)), -turn * dt, turn * dt));
  b.way = (b.way ?? 0) + (top - (b.way ?? 0)) * Math.min(1, dt * (Math.abs(top) > Math.abs(b.way ?? 0) ? 2.6 : 4));
  /* (edging from side to side as it comes, so it's never just standing there) */
  const side = b.wa || b.ram || b.sit ? 0 : Math.sin(b.t * 0.6) * 13,
    s = Math.sin(b.yaw),
    c = Math.cos(b.yaw);
  stride(b, side, dt);
  b.at = keep(f, at[0] - s * b.way * dt + c * side * dt, at[1] - c * b.way * dt - s * side * dt);
  /* leaning into it, rearing up to stamp, and rolling from side to side with all that weight */
  const rear = b.wa?.k === 'stomp' ? Math.sin(Math.min(1, b.wa.t / ACT.stomp.hit) ** 1.6 * Math.PI) : 0,
    lean = b.ram === 'go' ? -0.1 : b.ram === 'aim' ? -0.05 : 0;
  b.pitch = b.wa?.k === 'stomp' ? 0.3 * rear : b.sit ? SIT * sitting(b) : toward(b.pitch ?? 0, lean, 4);
  b.bob = PS.calm ? 0 : -Math.abs(Math.sin((b.gt ?? 0) * 6.283)) * 1.1 * Math.min(1, Math.hypot(...(b.stp ?? [0, 0])));
  b.hgt = WAR_BASE + b.bob - (b.ram === 'aim' ? 1.5 : 0) - SIT_LOW * sitting(b);
  return b.hgt * S;
}
const keep = (f: AirFight, x: number, z: number): [number, number] => {
  const nx = x - f.c[0],
    nz = z - f.c[2],
    k = Math.min(1, EDGE / (Math.hypot(nx, nz) || 1));
  return [f.c[0] + nx * k, f.c[2] + nz * k];
};

/** its entrance: it falls out of the sky, and lands on its feet in a ring of rubble */
function arrive(b: Boss, f: AirFight, dt: number) {
  const S = b.S || 1,
    was = b.ent ?? 0;
  b.ent = was + dt;
  if (!was) tone(900, 90, FALL, 'sawtooth', 0.07);
  const u = Math.min(1, b.ent / FALL);
  b.hgt = WAR_BASE;
  if (b.ent >= FALL) {
    crunch(0.9, 1.4, 260);
    tone(60, 26, 1.2, 'sine', 0.3);
    shake(0.5);
    for (let i = 0; i < 6; i++) blastAt(b.at![0] + Math.cos(i * 1.047) * 28, f.ground + 2, b.at![1] + Math.sin(i * 1.047) * 28, 5);
    act(b, 'wake');
    b.wa!.t = 0.8;
    b.ramN = 1.5;
  }
  const y = (WAR_BASE + 230 * (1 - u * u)) * S;
  /* (its feet hang under it as it falls) */
  b.hgt = y / S;
  if (b.ent >= FALL) b.hgt = WAR_BASE;
  return y;
}
/** beaten: its legs go, front first, and it comes down on its chest */
function topple(b: Boss, dt: number) {
  const k = ease(clamp(1 - b.dieT / 2.2, 0, 1));
  b.stp = [0, 0];
  b.pitch = (b.pitch ?? 0) + (-0.2 * k - (b.pitch ?? 0)) * Math.min(1, dt * 3);
  b.nod = k * 0.6;
  b.sit = Math.max(0, (b.sit ?? 0) - dt * 1.4);
  b.lz = undefined;
  b.wa = undefined;
  b.nf = undefined;
  b.hgt = WAR_BASE - 13 * k - SIT_LOW * sitting(b) * (1 - k);
  return b.hgt * (b.S || 1);
}
/** the next act: its tower comes up, or it's blown off and the core under it is all it has left */
function next(b: Boss, st: 1 | 2) {
  b.stg = st;
  b.ram = undefined;
  b.rip = [];
  b.ramN = 1.2;
  b.fireT = 3;
  act(b, st === 1 ? 'wake' : 'rage');
  howl();
  shake(0.4);
  if (st === 1) {
    tone(70, 300, 1.6, 'sawtooth', 0.12);
    call('Its tower is coming up!', `${look.name} has a gun tower rising out of its back. Shoot off its two missile boxes, the gun on top and the two fighter bays behind it.`);
    radio('copilot', 'There’s a whole gun tower on its back!', 'Missiles, a big gun, and fighter bays! Take it apart!');
    return;
  }
  const w = bWorld(...warAt(0, 11, -0.5), 0);
  for (let i = 0; i < 6; i++) blastAt(w[0] + Math.cos(i * 1.05) * 9, w[1] + (i % 3) * 7, w[2] + Math.sin(i * 1.05) * 9, 6);
  crunch(0.9, 1.6, 220);
  tone(60, 26, 1.2, 'sine', 0.3);
  b.lzN = 4;
  call('Its core is open!', `The tower has blown off ${look.name}’s back, and its core is open under it. It’s going to charge: roll as it reaches you.`);
  radio('guard', 'The tower’s gone! Its core is right underneath, Vector One!', 'It’s putting its head down. Finish it!');
}

/** its next big move */
function big(b: Boss) {
  b.bigN = (b.bigN ?? 0) + 1;
  const st = b.stg ?? 0;
  if (st) {
    /* charge, stamp, charge: in twos once its tower's gone */
    if (b.bigN % 3 === 2) return rearUp(b);
    b.runN = (st === 2 ? 1 : 0) + (b.loop ? 1 : 0);
    return aim(b, false);
  }
  const moves: WarAct[] = [...(has(b, 0) ? ['swing' as const] : []), ...(has(b, 1) || has(b, 2) ? ['lance' as const] : []), 'stomp'],
    k = moves[(b.bigN - 1) % moves.length];
  /* (nothing else on its way, so the only roll called for is this one) */
  b.rip = [];
  if (k === 'stomp') return rearUp(b);
  act(b, k, Math.random() < 0.5 ? -1 : 1);
  if (k === 'swing') {
    call('Trunk!', `${look.name} is drawing its trunk back and closing in. Barrel roll as it swings.`);
    said(b, 'swing', 'Watch that trunk!', 'Roll as it comes round!');
    tone(90, 420, 1.7, 'sawtooth', 0.08);
    return;
  }
  call('Railguns charging!', `The railguns in ${look.name}’s tusks are charging. Keep moving, and dodge when they fire.`);
  said(b, 'lance', 'Those tusks are railguns!', 'Shoot them off, or get ready to dodge!');
  tone(90, 1300, ACT.lance.hit, 'sawtooth', 0.06);
  const up = [1, 2].filter((i) => has(b, i)),
    n = b.loop ? 4 : 3;
  for (let q = 0; q < n; q++) (b.rip ??= []).push({ at: b.t + ACT.lance.hit + q * 0.36, i: up[q % up.length], k: q });
}
function rearUp(b: Boss) {
  act(b, 'stomp');
  b.rip = [];
  call('It’s rearing up!', `${look.name} is rearing up to stamp. Slip between the rocks it throws.`);
  said(b, 'stomp', 'It’s rearing up!', 'Gaps in the rubble! Slip through!');
  tone(80, 300, 1.1, 'sawtooth', 0.08);
}
/** its trunk comes across: on you, if you're in reach, throwing a crescent of fire ahead of it */
function swing(b: Boss, d: number) {
  tone(420, 60, 0.6, 'sawtooth', 0.12);
  crunch(0.5, 0.7, 900);
  if (!has(b, 0)) return;
  if (d < REACH) {
    if (rolled(b)) announce('Clear of its trunk.');
    else {
      hurt();
      shake(0.4);
    }
  }
  const h = warPos(0, b),
    w = bWorld(h[0], h[1], h[2], 0),
    n = b.loop ? 7 : 5;
  for (let i = -n; i <= n; i++) if (Math.abs(i) !== 2) shootAt(w, i * 6, 1.7, 0.2, { tr: true, quiet: true });
}
/** its front feet come down: walls of rubble either side of where you are, with gaps */
function stomp(b: Boss, f: AirFight) {
  crunch(0.9, 1.1, 260);
  tone(60, 26, 0.9, 'sine', 0.3);
  shake(0.45);
  for (const s of [-1, 1]) {
    const w = bWorld(...warAt(s * 2.9, 0, 4.4), 0);
    blastAt(w[0], f.ground + 2, w[2], 6);
    for (let i = 0; i < (b.loop ? 5 : 4); i++) shootAt([w[0], f.ground + 4, w[2]], s * (7 + i * 10), 1.8 + i * 0.1, 0.4, { rk: true, arc: 7 });
  }
}
/** its feet keep time with how fast it's going, and which way (and it steps on the spot as it turns) */
function stride(b: Boss, side: number, dt: number) {
  const v = Math.hypot(b.way ?? 0, side),
    k = Math.min(1, v / 14),
    to: [number, number] = v > 1 ? [(side / v) * k, (-(b.way ?? 0) / v) * k] : [0, 0],
    q = Math.min(1, dt * 6),
    now = (b.stp ??= [0, 0]),
    was = b.gt ?? 0;
  b.stp = [now[0] + (to[0] - now[0]) * q, now[1] + (to[1] - now[1]) * q];
  b.gt = (was + (dt * Math.max(v, 6)) / (b.S || 1) / STRIDE) % 1;
  /* (a thud as each pair of feet comes down) */
  if (v > 10 && Math.floor(was * 4) !== Math.floor(b.gt * 4)) tone(70, 34, 0.16, 'sine', 0.05);
}
/** the mortars on its haunches lob theirs high over, now and then */
function mortars(b: Boss, dt: number) {
  b.msT = (b.msT ?? 5) - dt;
  if (b.msT > 0 || b.ram || b.wa) return;
  b.msT = (b.nf ? 3.4 : b.stg === 2 ? 5 : b.stg ? 6 : 8) * (b.loop ? 0.8 : 1);
  for (let k = 0; k < 8; k++) (b.rip ??= []).push({ at: b.t + 0.3 + k * 0.16, i: -2, k: k % 4, sp: (k - 3.5) * 7 });
  said(b, 'mortar', 'Mortars, coming down on us!', 'Shoot them, or slip between them!');
}

/** a charge: its head goes down, it paws the ground, then it comes straight at you. Roll as it reaches you */
function aim(b: Boss, again: boolean) {
  b.ram = 'aim';
  b.ramT = 0;
  b.ramW = undefined;
  b.again = again;
  call(again ? 'It’s coming back!' : 'It’s going to charge!', again ? 'It’s turning to charge again. Roll as it reaches you.' : `${look.name} has its head down and is about to charge you. Barrel roll as it reaches you.`);
  if (!again) said(b, 'charge', 'Its head’s down! It’s going to charge!', 'Roll as it reaches us!');
  tone(110, 520, again ? AGAIN : AIM, 'sawtooth', 0.07);
}
function charge(b: Boss, dt: number, d: number, x: number, z: number): [number, number] {
  const y = b.yaw ?? 0;
  b.ramT = (b.ramT ?? 0) + dt;
  b.fireT = Math.max(b.fireT, 0.9);
  if (b.ram === 'aim') {
    if (b.ramT > (b.again ? AGAIN : AIM)) {
      b.ram = 'go';
      b.ramT = 0;
      crunch(0.5, 1.2, 400);
      tone(420, 90, 1.6, 'sawtooth', 0.09);
    }
    return [0, 2.4];
  }
  if (b.ram === 'go') {
    if (!b.ramW && d < 130) {
      b.ramW = 1;
      rollNow(Math.random() < 0.5 ? -1 : 1, 'Charging');
    }
    const ahead = -Math.sin(y) * x - Math.cos(y) * z;
    /* (it pulls up in front of you and tosses its head: it doesn't run you through) */
    if (d < LANDS) {
      b.ram = 'past';
      b.ramT = 0;
      if (rolled(b)) announce('Clear of its charge.');
      else {
        hurt();
        crunch(0.9, 0.8, 300);
        shake(0.4);
      }
    } else if (ahead < 0 || b.ramT > 5) {
      b.ram = 'past';
      b.ramT = 0;
    }
    /* (it can steer until it's nearly on you) */
    return [RUN + (b.loop ? 8 : 0), d > 100 ? 1.3 : 0.15];
  }
  if (b.ramT > 1.3) {
    if ((b.runN ?? 0) > 0) {
      b.runN!--;
      aim(b, true);
    } else {
      b.ram = undefined;
      b.ramN = GAP[b.stg ?? 0] * (b.loop ? 0.75 : 1) + Math.random();
    }
  }
  return [b.ramT < 0.25 ? 0 : -62, 1.4];
}

/** one of its bays opens and lets a Vortex go, now and then */
function vortexes(b: Boss, dt: number) {
  for (const g of b.segs) if (isBay(g.i)) g.door = clamp((g.door ?? 0) + (b.vxT != null && b.vxT < 0.9 && g.i === BAY + ((b.vxN ?? 0) % 2) ? dt : -dt) * 1.6, 0, 1);
  const left = b.segs.filter((g) => isBay(g.i) && !g.gone);
  if (!left.length) return;
  if (!has(b, BAY + ((b.vxN ?? 0) % 2))) b.vxN = (b.vxN ?? 0) + 1;
  /* (held back, with its doors shut, while one's still up or it's busy) */
  if ((b.vxT = (b.vxT ?? 3) - dt) < 0.95 && (b.ram || b.wa || G.en.filter((e) => e.type === 'vortex' && !e.gone).length >= (b.loop ? 2 : 1))) b.vxT = 1;
  if (b.vxT > 0) return;
  b.vxT = (b.loop ? 6 : 8) + Math.random() * 3;
  const g = b.segs[BAY + ((b.vxN ?? 0) % 2)],
    p = warPos(g.i, b);
  b.vxN = (b.vxN ?? 0) + 1;
  g.mf = 0.3;
  sendFoe(bWorld(p[0], p[1] + 9, p[2], 0), wrap((b.yaw ?? 0) + Math.PI), 'vortex');
  crunch(0.3, 0.6, 700);
  announce('A Vortex has launched from its back.');
  said(b, 'vortex', 'A Vortex just launched off its back!', 'Shoot the bays off and there’ll be no more of those.');
}
/** sitting back on its haunches while it calls Nightfall, then, its dish gone, down again onto its front feet with a crash */
function sitUp(b: Boss, dt: number) {
  const was = b.sit ?? 0;
  if (!b.nf && !was) return;
  b.sit = clamp(was + (b.nf ? dt / 1.3 : -dt / 0.7), 0, 1);
  if (b.nf) return;
  /* (no big moves till it's back on its feet) */
  b.ramN = Math.max(b.ramN ?? 0, 0.8);
  b.fireT = Math.max(b.fireT, 0.4);
  if (b.sit) return;
  crunch(0.7, 1.1, 260);
  tone(60, 28, 0.8, 'sine', 0.25);
  shake(0.3);
  for (const s of [-1, 1]) {
    const w = bWorld(...warAt(s * 2.85, 0.4, 3.4), 0);
    blastAt(w[0], w[1], w[2], 4);
  }
}
/** how long it takes to sit up and get its beam in the sky */
const UP = 1.6,
  /** what its dish, and its aerials, each stand up to */
  EAR = 40;
const healthOf = (b: Boss) => b.segs.reduce((n, g) => n + (g.gone || isEar(g.i) ? 0 : Math.max(0, g.hp)), 0) + Math.max(0, b.core.hp);
const callFor = (b: Boss) => CALL * (b.loop ? 0.8 : 1) * (G.helped ? 2 : 1);
/** it calls Nightfall with the dish on its head. Shoot both it and the aerials off in time and it can never call again; if not, the satellite strikes, and
    it's back to the last checkpoint, as with the Kraken's (from Chris) */
function nightfall(b: Boss, f: AirFight, dt: number) {
  const n = b.nf;
  if (!n) {
    if (b.dsh === 3) return;
    /* (from Chris: it calls once it's down to half its health, whatever it still has left to shoot with) */
    if (healthOf(b) > b.total * 0.5) return;
    /* (its next move, as soon as it's done with this one) */
    b.nfT = 0;
    b.ramN = Math.max(b.ramN ?? 0, 1.2);
    b.runN = 0;
    if (b.ram || b.wa || b.lz) return;
    b.nf = { ph: 'call', t: 0, said: 99 };
    b.rip = [];
    /* (what it signals with: its dish on one side, its aerials on the other) */
    for (const i of [DISH, AERIALS]) if (!earGone(b, i)) b.segs.push({ seg: 1, i, a: 0, hp: EAR, hit: 0, sx: null, hide: 1 });
    call('It’s calling Nightfall! Shoot off its dish and antennas!', `${look.name} has sat up on its hind legs to call down a strike from the satellite Nightfall. Shoot off the dish and the antennas on its head within ${Math.ceil(callFor(b))} seconds, or nobody survives.`);
    radio('copilot', 'It’s calling Nightfall!', 'If that satellite fires, we’re all dead! Shoot off that dish and those antennas!');
    tone(300, 1400, 1.4, 'sawtooth', 0.05);
    return;
  }
  n.t += dt;
  b.ramN = Math.max(b.ramN ?? 0, 1.2);
  if (n.ph === 'call') {
    /* (once it's sat up with its beam in the sky: a short film of what's at the top of it, the first time) */
    if (n.t >= UP && n.t - dt < UP) {
      /* (and only now can they be hit) */
      for (const g of b.segs) if (isEar(g.i)) g.hide = 0;
      startCut(...bWorld(...crown(b), 0), 1);
    }
    for (const s of SWEEPS) if (n.t >= s && n.t - dt < s) sweep(b, f);
    if (n.bm) sweeping(b, f, dt);
    const left = callFor(b) - n.t;
    for (const s of [5, 3])
      if (left <= s && n.said! > s) {
        n.said = s;
        popText(W / 2, H * 0.2, `Nightfall strikes in ${s}!`, look.core, 1.6);
        announce(`Nightfall strikes in ${s} seconds. Shoot off its dish and antennas.`);
        tone(520, 780, 0.35, 'square', 0.05);
      }
    if (left > 0) return;
    b.segs = b.segs.filter((g) => !isEar(g.i));
    b.nf = { ph: 'fall', t: 0 };
    b.rip = [];
    popText(W / 2, H * 0.2, 'Nightfall is firing!', look.core, 1.6);
    tone(1600, 60, STRIKE, 'sawtooth', 0.12);
    return;
  }
  b.fireT = Math.max(b.fireT, 1);
  if (n.t >= STRIKE && n.t - dt < STRIKE) detonate(b, f.ground);
}
/** while it's calling, Nightfall's beam finds its range: it comes down at the War Machine's feet and burns across the ground to you. Roll as it reaches you */
function sweep(b: Boss, f: AirFight) {
  b.nf!.bm = { t: 0, at: nightAt(b, f.p, 0) };
  call('Nightfall’s beam!', 'Nightfall’s beam is burning across the ground toward you. Barrel roll as it reaches you, and keep shooting its dish and antennas.');
  said(b, 'night', 'That beam’s coming at us!', 'Roll when it gets here, then back on that signal!');
  tone(1600, 60, WALK, 'sawtooth', 0.08);
  crunch(0.6, 1.4, 500);
  shake(0.3);
}
function sweeping(b: Boss, f: AirFight, dt: number) {
  const n = b.nf!.bm!,
    was = n.at,
    before = n.t;
  n.t += dt;
  /* (nothing else is fired as it reaches you) */
  if (n.t > WALK - 1.3) b.fireT = Math.max(b.fireT, 0.7);
  if (n.t < WALK) {
    n.at = nightAt(b, f.p, n.t / WALK);
    if (dt > 0) n.go = [(n.at[0] - was[0]) / dt, (n.at[1] - was[1]) / dt];
  } else {
    /* past you, it runs on a little way and goes out */
    n.at = [was[0] + (n.go?.[0] ?? 0) * dt, was[1] + (n.go?.[1] ?? 0) * dt];
    if (!n.hit) {
      n.hit = 1;
      if (rolled(b)) announce('Clear of the beam.');
      else {
        hurt();
        shake(0.45);
      }
    }
  }
  if (before < WALK - 0.6 && n.t >= WALK - 0.6) rollNow(Math.random() < 0.5 ? -1 : 1, 'Nightfall');
  if ((n.bt = (n.bt ?? 0) - dt) <= 0) {
    n.bt = 0.35;
    blastAt(n.at[0], f.ground + 2, n.at[1], 4);
  }
  if (n.t > WALK + 0.8) b.nf!.bm = undefined;
}
/** its dish or its aerials are shot off. With both gone it can never call again (from Chris) */
export function earOff(b: Boss, i: number) {
  b.dsh = (b.dsh ?? 0) | (i === DISH ? 1 : 2);
  b.segs = b.segs.filter((g) => g.i !== i);
  tone(900, 120, 0.7, 'triangle', 0.1);
  crunch(0.5, 0.6, 500);
  if (b.dsh === 3) {
    if (b.nf?.ph === 'call') TROPHY.signal(callFor(b) - b.nf.t);
    b.nf = undefined;
    call('Signal cut!', `${look.name}’s dish and antennas are both gone. It can’t call Nightfall any more.`);
    radio('copilot', 'That cut it off!', 'No signal, no Nightfall. Now finish it!');
    return;
  }
  const left = i === DISH ? 'antennas' : 'dish';
  call(`Now the ${left}!`, `One down. ${look.name} is still calling: shoot off its ${left} on the other side of its head.`);
}
/** the beam from between its eyes: it follows you as it charges, then burns across the course you were on */
function eyeBeam(b: Boss, f: AirFight, dt: number) {
  const o = warLens(b),
    q = bLocal(f.p),
    sp = (b.lz === 'aim' ? 2.6 : b.lz === 'fire' ? 0.3 : 1.4) * dt,
    y = b.lzY ?? 0,
    e = b.lzE ?? 0;
  b.lzY = y + clamp(wrap(clamp(levAim(b, warPosNeck), -0.5, 0.5) - y), -sp, sp);
  b.lzE = e + clamp(clamp(Math.atan2(q[1] - o[1], Math.hypot(q[0] - o[0], q[2] - o[2])), -0.5, 0.25) - e, -sp, sp);
  if (!b.lz) {
    b.lzN = (b.lzN ?? 3.5) - dt;
    if (b.nf || (b.nfT ?? 1) <= 0) b.lzN = Math.max(b.lzN, 2);
    if (b.lzN > 0 || b.ram || b.wa) return;
    b.lz = 'aim';
    b.lzT = 0;
    call('Its lens is burning!', `${look.name} is charging the beam between its eyes. Get ready to dodge.`);
    said(b, 'beam', 'That lens is lighting up!', 'Break off your course when it fires!');
    tone(300, 1500, 1.6, 'sawtooth', 0.05);
    return;
  }
  b.lzT = (b.lzT ?? 0) + dt;
  b.ramN = Math.max(b.ramN ?? 0, 1);
  if (b.lz === 'aim') {
    if (b.lzT < 1.7) return;
    b.lz = 'fire';
    b.lzT = 0;
    b.lzD = Math.random() < 0.5 ? -1 : 1;
    b.lzB = -b.lzD * 16;
    b.lzS = 0;
    b.lzO = { p: [...f.p], v: [...airVel(f)] };
    tone(70, 50, 1.9, 'sawtooth', 0.12);
    crunch(0.4, 1.8, 1200);
    return;
  }
  const was = b.lzS ?? 0;
  b.lzS = Math.min(32, (b.lzT / 1.8) * 32);
  const from = bWorld(...warLens(b), 0);
  for (let k = Math.floor(was / 1.6); k < Math.floor(b.lzS / 1.6); k++) shootAt(from, 0, 0.3, 0, { tr: true, quiet: true }, beamAt(b, from));
  if (b.lzT >= 1.8) {
    b.lz = undefined;
    b.lzN = (b.loop ? 6 : 8) + Math.random() * 2;
  }
}

/** its guns turn to you, each as far as it can */
export function warAim(b: Boss, f: AirFight, dt: number) {
  const q = bLocal(f.p);
  for (const g of b.segs) {
    const arc = !g.gone && warArc(g.i);
    if (!arc) continue;
    const o = warPos(g.i, b),
      on = (g.lock ?? 0) > b.t,
      sp = (on ? 4.5 : 1.8) * dt,
      want = arc[0] + clamp(wrap(levAim(b, o) - arc[0]), -arc[1], arc[1]),
      up = isRack(g.i) ? 0 : clamp(Math.atan2(q[1] - o[1], Math.hypot(q[0] - o[0], q[2] - o[2])), -0.6 - 0.5 * sitting(b), 0.7),
      was = (g.yw ??= arc[0]);
    g.yw = arc[1] > 3 ? wrap(was + clamp(wrap(want - was), -sp, sp)) : was + clamp(want - was, -sp, sp);
    g.el = (g.el ?? 0) + (up - (g.el ?? 0)) * Math.min(1, dt * 5);
    if (!g.i || isKneeGun(g.i)) g.spn = (g.spn ?? 0) + (on ? dt * 26 : 0);
  }
}
/** (a gun only fires if it can turn to face you) */
const bears = (b: Boss, i: number) => {
  const arc = warArc(i);
  return !arc || isRack(i) || Math.abs(wrap(levAim(b, warPos(i, b)) - arc[0])) < arc[1] + 0.25;
};
/** its smaller fire, between the big moves (each lost with whatever fires it) */
export function warFire(b: Boss, alive: BossSeg[]) {
  const rip = (b.rip ??= []),
    dir = Math.random() < 0.5 ? -1 : 1,
    st = b.stg ?? 0,
    up = (ok: (i: number) => boolean) => alive.filter((g) => ok(g.i) && bears(b, g.i)),
    missiles = (g: BossSeg[]) =>
      g.forEach((q, j) => {
        q.lock = b.t + 1.9 + j * 0.35;
        for (let k = 0; k < 6; k++) rip.push({ at: b.t + 0.6 + j * 0.35 + k * 0.13, i: q.i, k, sp: (k - 2.5) * (6 + j) });
      });
  if (st === 2 || (b.sit && st)) {
    /* its furnace spits a fan, back and forth: faster while it's calling Nightfall, with a big missile off its back in between if it still has the boxes for them */
    b.emit++;
    if (st === 1 && b.emit % 3 === 0 && up(isRack).length) huge(b, up(isRack)[0].i);
    for (let k = 0; k < 18; k++) rip.push({ at: b.t + 0.3 + k * 0.08, i: -1, k, sp: dir * (k < 9 ? k - 4 : 13 - k) * 4 });
    b.fireT = Math.max(Math.min(b.fireT, b.sit ? 1.7 : 2), 1.7);
    return;
  }
  const turns: (() => boolean)[] = st
    ? [
        /* the gun on top: five heavy rounds, each with one either side */
        () => up((i) => i === TOP).map((g) => {
          g.lock = b.t + 2.6;
          for (let k = 0; k < 5; k++) for (const s of [-10, 0, 10]) rip.push({ at: b.t + 0.6 + k * 0.4, i: g.i, k, sp: s });
        }).length > 0,
        () => {
          const g = up(isRack);
          if (g.length && b.emit % 5 === 0) return huge(b, g[0].i);
          missiles(g);
          return g.length > 0;
        },
      ]
    : [
        /* the storm gun in its trunk: a long stream that walks across you */
        () => up((i) => !i).map((g) => {
          g.lock = b.t + 2.4;
          for (let k = 0; k < 24; k++) rip.push({ at: b.t + 0.5 + k * 0.065, i: 0, k, sp: dir * (k - 11.5) * 1.7 });
        }).length > 0,
        /* two of its shoulder turrets at a time */
        () => {
          const g = up(isFlank);
          missiles(g.slice(0, 2));
          return g.length > 0;
        },
        /* the guns on its knees: streams that sweep in from both sides and cross */
        () => up(isKneeGun).map((g) => {
          g.lock = b.t + 2;
          const s = g.i % 2 ? 1 : -1;
          for (let k = 0; k < 12; k++) rip.push({ at: b.t + 0.45 + k * 0.1 + (g.i > 6 ? 0.05 : 0), i: g.i, k, sp: s * (22 - k * 2.6) });
        }).length > 0,
        () => {
          const g = up(isFlank);
          return g.length > 0 && huge(b, g[g.length - 1].i);
        },
      ];
  /* (two kinds of gun at a time) */
  let two = 0;
  for (let j = 0; j < turns.length && two < 2; j++) if (turns[b.emit++ % turns.length]()) two++;
  b.fireT = 1.35 + Math.random() * 0.3;
}
/** one big missile that chases you */
function huge(b: Boss, i: number) {
  const p = warPos(i, b);
  bigMissile(bWorld(p[0], p[1] + 5, p[2], 0));
  popText(W / 2, H * 0.2, 'Big missile! Shoot it down', look.core, 1.8);
  return true;
}
/** what to do now, for the top of the screen */
export function warDoing(b: Boss): string {
  if (b.nf) return b.nf.ph === 'call' ? `calling Nightfall: ${Math.ceil(callFor(b) - b.nf.t)} s` : 'Nightfall is firing!';
  if (b.wa?.k === 'swing') return 'swinging its trunk: roll';
  if (b.wa?.k === 'lance') return 'railguns charging: dodge';
  if (b.wa?.k === 'stomp') return 'stamping: slip between the rocks';
  if (b.ram === 'aim' || b.ram === 'go') return 'charging: roll';
  if (b.lz) return 'beam: dodge';
  const st = b.stg ?? 0,
    n = b.segs.filter((g) => !g.gone && isTower(g.i) === !!st).length;
  return st === 2 ? 'core exposed' : st ? `tower: ${n} left` : `weapons: ${n} left`;
}
