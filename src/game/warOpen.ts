/* The War Machine's fight, the last of the thirteen, in four acts:
     1. Its arms. It drops out of the sky and glides at you, never far off. Each arm has a move of its own, and it's lost with the arm: the
        hammer comes down on you, the blade sweeps across you (roll for either), the rail lance charges and fires, the storm gun hoses you.
     2. Its halo. With its arms and shoulders gone, the ring behind its back opens out and burns: six blades that fire walls of shots
        with a gap to slip through, and let Vortexes out (the only place they're met). It dives at you with the ring spinning.
     3. Its second shape. The burner dies, the spike under it splits into four legs, and it slams down onto them: it hunts you over the
        ground, pounces, and stabs with two claws that unfold over its back. A gun wakes on each knee, and two cannons rise over its shoulders, a missile turret on each.
     4. Its core. Those gone, the doors fall open for good; but its legs, its cannons and the mortars on its back can't be shot off, so it only gets
        wilder: two pounces in a row, a stamp that throws up rubble, fire from its furnace and a beam from its eye.
   Where its parts are is in warShape.ts; the drawing, in render/bossWar.ts. */
import { crunch, howl, tone } from '../audio/sfx';
import { H, W } from '../config';
import { announce } from '../dom';
import { ease } from '../level/track';
import { popText } from '../render/fx';
import { S as PS } from '../settings';
import { G } from '../state';
import type { AirFight, Boss, BossSeg } from '../types';
import { radio } from '../ui/radio';
import { rollNow } from '../ui/rollWarn';
import { airVel } from './airfight';
import { beamAt } from './beam';
import { blastAt } from './blast';
import { bLocal, bWorld, levAim, look } from './bossShape';
import { hurt, shootAt } from './combat';
import { bigMissile } from './ironclad';
import { sendFoe } from './open';
import { ACT, DUTY, inCannon, isClaw, isHalo, isKneeGun, isTurret, STRIDE, warEye, warLens, WAR_BASE, WAR_LOW, warPos, warStage, type WarAct } from './warShape';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  shake = (k: number) => {
    if (!PS.calm) G.shake = Math.max(G.shake ?? 0, k);
  };
/** how far off it likes to stay, how near it comes to strike, and how near a blow has to be to land */
const NEAR = 118,
  STRIKE = 76,
  REACH = 104,
  /** its dive: how long it aims (the first, and straight after another), how fast it comes, how close it has to pass */
  AIM = 1.3,
  AGAIN = 0.95,
  RUN = 88,
  HITS = 34,
  LANDS = 74,
  /** how far out from the middle it may go, and how long it takes to come down out of the sky */
  EDGE = 250,
  FALL = 1.5;
/** seconds between its big moves, in each act */
const GAP = [3.6, 4.2, 1.7, 1.3];
const has = (b: Boss, i: number) => !!b.segs[i] && !b.segs[i].gone;
/** a roll begun in the last moment gets you clear */
const rolled = (b: Boss) => (b.ramR ?? 9) <= 0.7;

function act(b: Boss, k: WarAct) {
  b.wa = { k, t: 0 };
}
const said = (b: Boss, line: string, who: string, more: string) => {
  /* (each only the first time) */
  if ((b.told ??= []).includes(line)) return;
  b.told.push(line);
  radio('copilot', who, more);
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
    st = b.stg ?? 0;
  /* (you circle the middle of the arena, not it: it's the one that comes to you) */
  b.hub = [f.c[0], f.c[2]];
  for (const g of b.segs) if (g.i > 5) g.hide = isHalo(g.i) ? (st ? 0 : 1) : st > 1 && (b.xf ?? 0) > 0.95 ? 0 : 1;
  if (st > 1) change(b, f, dt);
  b.hsp = ((b.hsp ?? 0) + dt * (PS.calm ? 0.12 : 0.22 + (b.halo ?? 0) * (b.ram ? 3.2 : 0.55))) % 6.2832;
  b.halo = (b.halo ?? 0) + ((st ? 1 : 0) - (b.halo ?? 0)) * Math.min(1, dt * 1.6);
  b.ramR = G.brl ? 0 : (b.ramR ?? 9) + dt;
  /* down out of the sky, onto the far side of the arena */
  if ((b.ent ?? 0) < FALL) return arrive(b, f, dt);
  if (b.phase === 'die') return topple(b, dt);
  if (b.phase !== 'fight') return (b.hgt = WAR_BASE) * S;

  let turn = 1.3,
    top = 0;
  const now = warStage(b);
  if (now > st) next(b, now as 1 | 2 | 3);
  if (b.wa) {
    const a = b.wa,
      A = ACT[a.k],
      was = a.t;
    a.t += dt;
    if (a.k === 'slam' || a.k === 'sweep') {
      /* closing in as it winds up, then rooted to the spot as the blow falls */
      top = a.t < A.hit - 0.1 ? clamp((d - STRIKE) * 1.7, 0, 92) : 0;
      turn = a.t < A.hit - 0.25 ? 2.6 : 0.2;
      const warn = A.hit - 0.62;
      if (was < warn && a.t >= warn && d < REACH + 20) rollNow(a.k === 'sweep' ? 1 : Math.random() < 0.5 ? -1 : 1, a.k === 'slam' ? 'Hammer' : 'Blade');
      if (was < A.hit && a.t >= A.hit) a.k === 'slam' ? slam(b, f, d) : sweep(b, d);
    } else if (a.k === 'lance') turn = a.t < A.hit - 0.2 ? 2.4 : 0.4;
    else if (a.k === 'stab') {
      top = a.t < A.hit - 0.1 ? clamp((d - 96) * 2, -60, 104) : 0;
      turn = a.t < A.hit - 0.25 ? 3 : 0.3;
      if (was < A.hit - 0.62 && a.t >= A.hit - 0.62 && d < REACH + 20) rollNow(a.i === 12 ? -1 : 1, 'Claw');
      if (was < A.hit && a.t >= A.hit) stab(b, d);
    } else if (a.k === 'stomp') {
      turn = 2;
      if (was < A.hit && a.t >= A.hit) stomp(f);
    }
    if (a.t >= A.T) {
      b.wa = undefined;
      b.ramN = GAP[b.stg ?? 0] * (b.loop ? 0.75 : 1) + Math.random();
    } else b.fireT = Math.max(b.fireT, a.k === 'lance' ? 0.5 : 0.8);
  } else if (b.ram) [top, turn] = dive(b, dt, d, x, z);
  else {
    /* (on its legs it's broader, claws and all: it gives you more room, and backs off faster) */
    top = st > 1 ? clamp((d - 132) * 1.4, -70, 80) : clamp((d - NEAR) * 1.1, -26, 74);
    if ((b.ramN = (b.ramN ?? 3) - dt) <= 0 && d < 260 && !b.lz) big(b);
  }
  if ((b.stg ?? 0) === 1) vortexes(b, dt);
  if ((b.stg ?? 0) > 1 && (b.xf ?? 0) > 0.95) {
    cannons(b, f, dt);
    missiles(b, dt);
  }
  if ((b.stg ?? 0) === 3) eyeBeam(b, f, dt);
  else {
    /* its head follows you */
    const q = bLocal(f.p);
    b.lzY = (b.lzY ?? 0) + (levAim(b, [0, 28, 0]) - (b.lzY ?? 0)) * Math.min(1, dt * 3);
    b.lzE = clamp(Math.atan2(q[1] - 28, Math.hypot(q[0], q[2])), -0.4, 0.3);
  }

  b.yaw = wrap((b.yaw ?? 0) + clamp(wrap(Math.atan2(-x, -z) - (b.yaw ?? 0)), -turn * dt, turn * dt));
  b.way = (b.way ?? 0) + (top - (b.way ?? 0)) * Math.min(1, dt * (Math.abs(top) > Math.abs(b.way ?? 0) ? 2.6 : 4));
  /* (drifting from side to side as it comes, so it's never just standing there) */
  const side = b.wa || b.ram ? 0 : Math.sin(b.t * (st > 1 ? 1.1 : 0.7)) * (st > 1 ? 34 : 15),
    s = Math.sin(b.yaw),
    c = Math.cos(b.yaw);
  if (st > 1) stride(b, side, dt);
  b.at = keep(f, at[0] - s * b.way * dt + c * side * dt, at[1] - c * b.way * dt - s * side * dt);
  /* leaning into it, and riding up and down on its burner */
  const lean = st > 1 ? (b.ram === 'go' ? -0.16 : b.ram === 'aim' || (b.wa?.k === 'stomp' && b.wa.t < ACT.stomp.hit) ? 0.22 : -0.05) : b.ram === 'go' ? -0.5 : b.ram === 'aim' ? 0.2 : clamp(-b.way * 0.0022, -0.16, 0.08);
  b.pitch = (b.pitch ?? 0) + (lean - (b.pitch ?? 0)) * Math.min(1, dt * 4);
  if (st > 1) {
    /* on its legs: crouching before it pounces, and up off the ground as it does */
    const down = b.ram === 'aim' ? 9 : 0,
      x = b.xf ?? 0;
    b.leap = (b.leap ?? 0) + ((b.ram === 'go' && d > 62 ? 1 : 0) - (b.leap ?? 0)) * Math.min(1, dt * 5);
    if (x >= 1) b.hgt = (b.hgt ?? WAR_LOW) + (WAR_LOW - down + b.leap * 17 - (b.hgt ?? WAR_LOW)) * Math.min(1, dt * 9);
    b.bob = x < 1 || PS.calm ? 0 : Math.sin((b.gt ?? 0) * 12.566) * 1.1;
    return (b.hgt! + b.bob) * S;
  }
  b.hgt = (b.hgt ?? WAR_BASE) + (WAR_BASE - (b.hgt ?? WAR_BASE)) * Math.min(1, dt * 1.2);
  return (b.hgt + Math.sin(b.t * 1.3) * (PS.calm ? 0.6 : 1.8)) * S;
}
const keep = (f: AirFight, x: number, z: number): [number, number] => {
  const nx = x - f.c[0],
    nz = z - f.c[2],
    k = Math.min(1, EDGE / (Math.hypot(nx, nz) || 1));
  return [f.c[0] + nx * k, f.c[2] + nz * k];
};

/** its entrance: it falls out of the sky, and lands in a ring of rubble */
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
    ringOf(b, f, 26, 6);
    act(b, 'wake');
    b.wa!.t = 0.4;
    b.ramN = 1.5;
  }
  return (WAR_BASE + 230 * (1 - u * u)) * S;
}
function ringOf(b: Boss, f: AirFight, r: number, n: number) {
  for (let i = 0; i < n; i++) blastAt(b.at![0] + Math.cos((i / n) * 6.283) * r, f.ground + 2, b.at![1] + Math.sin((i / n) * 6.283) * r, 5);
}
/** beaten: its burner dies, and it goes down on its face */
function topple(b: Boss, dt: number) {
  const k = ease(clamp(1 - b.dieT / 2.2, 0, 1));
  b.leap = 0;
  b.stp = [0, 0];
  b.pitch = (b.pitch ?? 0) + ((b.xf ? -0.3 : -0.7) * k - (b.pitch ?? 0)) * Math.min(1, dt * 3);
  b.lz = undefined;
  b.wa = undefined;
  return (b.hgt! - 18 * k) * (b.S || 1);
}
/** the next act: its halo wakes, or its core is all it has left */
function next(b: Boss, st: 1 | 2 | 3) {
  b.stg = st;
  b.ram = undefined;
  b.rip = [];
  b.ramN = 1.2;
  b.fireT = 3;
  act(b, st === 1 ? 'wake' : st === 2 ? 'change' : 'rage');
  howl();
  shake(0.4);
  tone(70, 300, 1.6, 'sawtooth', 0.12);
  if (st === 1) {
    call('Its halo is waking!', `${look.name} has lost its arms. The halo behind it is opening: shoot off its six blades.`);
    radio('copilot', 'It’s not finished! The halo is opening!', 'Shoot the blades off that ring!');
  } else if (st === 2) {
    b.xf = 0;
    call('It’s changing shape!', `${look.name} is changing shape. The spike under it is splitting into four legs. Shoot off its two claws, the guns on its knees and the missile turrets on its shoulders.`);
    radio('copilot', 'It’s got LEGS?', 'New weapons! Claws, knees and missiles!');
  } else {
    b.lzN = 4;
    call('Its core is open!', `${look.name}’s core is open for good, but its cannons and mortars are still firing. Roll when it pounces, and watch for the beam from its eye.`);
    radio('guard', 'The core’s wide open, Vector One!', 'It’s gone wild! Finish it!');
  }
}

/** its next big move: each of its arms in turn while it has them, or a dive */
function big(b: Boss) {
  b.bigN = (b.bigN ?? 0) + 1;
  const st = b.stg ?? 0;
  if (st > 1) {
    /* on its legs: claw, claw, pounce; then, with its claws gone, pounces in twos and a stamp between */
    const claws = [12, 13].filter((i) => has(b, i)),
      n = b.bigN % 3;
    if (claws.length && n) {
      act(b, 'stab');
      b.wa!.i = claws[n % claws.length];
      b.rip = [];
      call('Claw!', `${look.name} is drawing a claw back. Barrel roll as it strikes.`);
      said(b, 'stab', 'Watch that claw!', 'Roll as it strikes!');
      tone(500, 1200, 1.1, 'triangle', 0.08);
      return;
    }
    if (!claws.length && b.bigN % 2 === 0) {
      act(b, 'stomp');
      call('It’s rearing up!', `${look.name} is rearing up to stamp. Slip between the rocks it throws.`);
      tone(80, 300, 1.1, 'sawtooth', 0.08);
      return;
    }
    b.runN = (st === 3 ? 1 : 0) + (b.loop ? 1 : 0);
    return aim(b, false);
  }
  if (st > 0) {
    b.runN = b.loop ? 1 : 0;
    return aim(b, false);
  }
  const moves = ([['slam', 2], ['lance', 1], ['sweep', 3]] as [WarAct, number][]).filter(([, i]) => has(b, i));
  if (!moves.length) {
    /* (only its guns are left on it: it comes at you itself) */
    b.runN = 0;
    return aim(b, false);
  }
  const k = moves[(b.bigN - 1) % moves.length][0];
  act(b, k);
  /* (nothing else on its way, so the only roll called for is this one) */
  b.rip = [];
  if (k === 'slam') {
    call('Hammer!', `${look.name} is raising its hammer and closing in. Barrel roll as it comes down.`);
    said(b, 'slam', 'It’s raising that hammer!', 'Roll as it swings!');
    tone(90, 420, 1.7, 'sawtooth', 0.08);
  } else if (k === 'sweep') {
    call('Blade!', `${look.name} is drawing its blade back and closing in. Barrel roll as it swings.`);
    said(b, 'sweep', 'Watch the blade!', 'Roll as it comes across!');
    tone(300, 900, 1.6, 'triangle', 0.08);
  } else {
    call('Lance charging!', `${look.name}’s rail lance is charging. Keep moving, and dodge when it fires.`);
    said(b, 'lance', 'It’s charging that lance!', 'Shoot it off, or get ready to dodge!');
    tone(90, 1300, ACT.lance.hit, 'sawtooth', 0.06);
    const n = b.loop ? 4 : 3;
    for (let q = 0; q < n; q++) (b.rip ??= []).push({ at: b.t + ACT.lance.hit + q * 0.32, i: 1, k: q });
  }
}
/** the hammer comes down: on you, if you're under it, with a wall of rubble thrown up either way */
function slam(b: Boss, f: AirFight, d: number) {
  const h = warPos(2, b),
    w = bWorld(h[0], h[1], h[2], 0);
  crunch(0.9, 1.1, 260);
  tone(60, 26, 0.9, 'sine', 0.3);
  shake(0.45);
  for (let i = 0; i < 5; i++) blastAt(w[0] + Math.cos(i * 1.257) * 11, f.ground + 2, w[2] + Math.sin(i * 1.257) * 11, 5);
  if (d < REACH && has(b, 2)) {
    if (rolled(b)) announce('Clear of its hammer.');
    else hurt();
  }
  /* (gaps between the rocks, wide enough to slip through) */
  const n = b.loop ? 4 : 3;
  for (let i = -n; i <= n; i++) if (i) shootAt([w[0], f.ground + 4, w[2]], i * 11, 1.8, 0.4, { rk: true, arc: 7 });
}
/** it comes out of the sky as one thing and lands as another: its burner dies, the spike opens into legs, and it slams down onto them */
function change(b: Boss, f: AirFight, dt: number) {
  const was = b.xf ?? 0;
  if (was >= 1) return;
  b.xf = Math.min(1, was + dt / ACT.change.hit);
  const x = b.xf,
    p = b.at!;
  /* (what's left of its arms blows off first) */
  if (!was)
    for (const i of [0, 1, 2, 3]) {
      const w = bWorld((i % 2 ? -1 : 1) * 22, i < 2 ? 10 : -4, -3, 0);
      blastAt(w[0], w[1], w[2], 5);
    }
  if (was < 0.35 && x >= 0.35) tone(160, 900, 0.7, 'square', 0.05);
  b.hgt = x < 0.7 ? WAR_BASE + 8 * ease(x / 0.7) : WAR_BASE + 8 + (WAR_LOW - 6 - WAR_BASE - 8) * ((x - 0.7) / 0.3) ** 2;
  if (x < 1) return;
  crunch(0.9, 1.4, 260);
  tone(60, 26, 1.2, 'sine', 0.3);
  shake(0.5);
  for (const [a, c] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) blastAt(p[0] + a * 38, f.ground + 2, p[1] + c * 38, 5);
  b.cnT = 1.2;
}
/** its feet keep time with how fast it's going, and which way (and it steps on the spot as it turns) */
function stride(b: Boss, side: number, dt: number) {
  const S = b.S || 1,
    on = b.wa || b.ram ? 0 : side,
    v = Math.hypot(b.way ?? 0, on),
    k = Math.min(1, v / 14),
    to: [number, number] = v > 1 ? [(on / v) * k, (-(b.way ?? 0) / v) * k] : [0, 0],
    q = Math.min(1, dt * 6),
    now = (b.stp ??= [0, 0]);
  b.stp = [now[0] + (to[0] - now[0]) * q, now[1] + (to[1] - now[1]) * q];
  b.gt = ((b.gt ?? 0) + (dt * Math.max(v, 10)) / S / (STRIDE / DUTY)) % 1;
}
/** its two cannons, which never stop: one after the other, whatever else it's doing (but not into the moment you have to roll) */
function cannons(b: Boss, f: AirFight, dt: number) {
  const q = bLocal(f.p),
    F = (b.cnF ??= [0, 0]),
    wild = b.stg === 3;
  F[0] = Math.max(0, F[0] - dt);
  F[1] = Math.max(0, F[1] - dt);
  b.cnY = (b.cnY ?? 0) + clamp(wrap(clamp(wrap(levAim(b, [0, 29, 3])), -1, 1) - (b.cnY ?? 0)), -3 * dt, 3 * dt);
  b.cnE = (b.cnE ?? 0) + (clamp(Math.atan2(q[1] - 29, Math.hypot(q[0], q[2])), -0.6, 0.8) - (b.cnE ?? 0)) * Math.min(1, dt * 5);
  b.cnT = (b.cnT ?? 1) - dt;
  if (b.cnT > 0 || b.ram === 'go' || (b.wa?.k === 'stab' && b.wa.t > 0.4 && b.wa.t < ACT.stab.hit)) return;
  if (Math.abs(wrap(levAim(b, [0, 29, 3]) - b.cnY)) > 0.5) return;
  const k = Math.abs(b.cnY) > 0.35 ? (b.cnY > 0 ? 0 : 1) : (b.cnN = (b.cnN ?? 0) + 1) % 2,
    m = inCannon(b, k, [0, 0, -30]),
    w = bWorld(m[0], m[1], m[2], 0);
  F[k] = 0.25;
  b.cnT = (wild ? 0.95 : 1.7) * (b.loop ? 0.8 : 1);
  /* (a heavy round at you, and one either side of it when it's wild) */
  for (const s of wild ? [-9, 0, 9] : [0]) shootAt(w, s, 1.7, 0.4, { tr: true, quiet: !!s });
  crunch(0.3, 0.4, 500);
}
/** its missiles: the turrets on its cannons ripple six each, or now and then let go one big one that chases you; once they've been shot off, the
    mortars on its back lob theirs high over instead */
function missiles(b: Boss, dt: number) {
  b.msT = (b.msT ?? 2.2) - dt;
  if (b.msT > 0 || b.ram || b.wa) return;
  const left = b.segs.filter((g) => isTurret(g.i) && !g.gone),
    rip = (b.rip ??= []),
    n = (b.msN = (b.msN ?? 0) + 1);
  b.msT = (b.stg === 3 ? 4 : 5) * (b.loop ? 0.8 : 1);
  if (!left.length) {
    for (let k = 0; k < 8; k++) rip.push({ at: b.t + 0.3 + k * 0.16, i: -2, k: k % 4, sp: (k - 3.5) * 6 });
    said(b, 'mortar', 'Mortars, coming down on us!', 'Shoot them, or slip between them!');
  } else if (n % 3 === 0) {
    const p = warPos(left[n % left.length].i, b);
    bigMissile(bWorld(p[0], p[1] + 5, p[2], 0));
    popText(W / 2, H * 0.2, 'Big missile! Shoot it down', look.core, 1.8);
  } else left.forEach((g, j) => {
    for (let k = 0; k < 6; k++) rip.push({ at: b.t + 0.3 + j * 0.45 + k * 0.13, i: g.i, k, sp: (k - 2.5) * 6 });
  });
}
/** a claw comes down over its shoulder: on you, if you're in reach */
function stab(b: Boss, d: number) {
  const p = warPos(b.wa!.i ?? 12, b),
    w = bWorld(p[0], p[1], p[2], 0);
  crunch(0.5, 0.6, 1400);
  tone(900, 120, 0.35, 'sawtooth', 0.1);
  if (d < REACH && has(b, b.wa!.i ?? 12)) {
    if (rolled(b)) announce('Clear of its claw.');
    else hurt();
  }
  for (let i = -3; i <= 3; i++) if (i % 2) shootAt(w, i * 6, 1.6, 0.2, { tr: true, quiet: true });
}
/** its front feet come down: walls of rubble either side of where you are, with gaps */
function stomp(f: AirFight) {
  crunch(0.9, 1.1, 260);
  tone(60, 26, 0.9, 'sine', 0.3);
  shake(0.45);
  for (const s of [-1, 1]) {
    const w = bWorld(s * 40, 0, -34, 0);
    blastAt(w[0], f.ground + 2, w[2], 6);
    for (let i = 0; i < 4; i++) shootAt([w[0], f.ground + 4, w[2]], s * (7 + i * 10), 1.7 + i * 0.1, 0.4, { rk: true, arc: 7 });
  }
}
/** the blade comes across: on you, if you're in reach, throwing a crescent of fire ahead of it */
function sweep(b: Boss, d: number) {
  tone(1400, 160, 0.5, 'sawtooth', 0.1);
  crunch(0.35, 0.5, 2400);
  if (d < REACH && has(b, 3)) {
    if (rolled(b)) announce('Clear of its blade.');
    else hurt();
  }
  const h = warPos(3, b),
    w = bWorld(h[0], h[1], h[2], 0),
    n = b.loop ? 7 : 5;
  for (let i = -n; i <= n; i++) if (Math.abs(i) !== 2) shootAt(w, i * 6, 1.7, 0.2, { tr: true, quiet: true });
}

/** a dive: it rears back, then comes straight at you, its ring spinning. Roll as it reaches you */
function aim(b: Boss, again: boolean) {
  b.ram = 'aim';
  b.ramT = 0;
  b.ramW = undefined;
  b.again = again;
  const what = b.xf ? 'pounce' : 'dive';
  call(again ? 'It’s coming back!' : b.xf ? 'It’s going to pounce!' : 'It’s diving at you!', again ? `It’s turning to ${what} again. Roll as it reaches you.` : `${look.name} is about to ${what} at you. Barrel roll as it reaches you.`);
  if (!again) said(b, what, b.xf ? 'It’s going to jump us!' : 'It’s diving on us!', 'Roll as it reaches us!');
  tone(110, 520, again ? AGAIN : AIM, 'sawtooth', 0.07);
}
function dive(b: Boss, dt: number, d: number, x: number, z: number): [number, number] {
  const y = b.yaw ?? 0;
  b.ramT = (b.ramT ?? 0) + dt;
  b.fireT = Math.max(b.fireT, 0.7);
  if (b.ram === 'aim') {
    if (b.ramT > (b.again ? AGAIN : AIM)) {
      b.ram = 'go';
      b.ramT = 0;
      crunch(0.5, 1.2, 400);
      tone(420, 90, 1.6, 'sawtooth', 0.09);
    }
    return [0, 2.6];
  }
  if (b.ram === 'go') {
    if (!b.ramW && d < 108) {
      b.ramW = 1;
      rollNow(Math.random() < 0.5 ? -1 : 1, b.xf ? 'Pouncing' : 'It’s diving');
    }
    const ahead = -Math.sin(y) * x - Math.cos(y) * z;
    /* (on its legs it lands in front of you and strikes: it doesn't run you through) */
    if (d < (b.xf ? LANDS : HITS)) {
      b.ram = 'past';
      b.ramT = 0;
      if (rolled(b)) announce(b.xf ? 'Clear of its pounce.' : 'Clear of its dive.');
      else {
        hurt();
        crunch(0.9, 0.8, 300);
        shake(0.4);
      }
      if (b.xf) for (const s of [-1, 1]) blastAt(b.at![0] + s * 30, G.af!.ground + 2, b.at![1], 5);
    } else if ((ahead < 0 && d > 40) || b.ramT > 5) {
      b.ram = 'past';
      b.ramT = 0;
    }
    /* (it can steer until it's nearly on you) */
    return [RUN + (b.loop ? 8 : 0), d > 60 ? 1.4 : 0.15];
  }
  if (b.ramT > 1.2) {
    if ((b.runN ?? 0) > 0) {
      b.runN!--;
      aim(b, true);
    } else {
      b.ram = undefined;
      b.ramN = GAP[b.stg ?? 0] * (b.loop ? 0.75 : 1) + Math.random();
    }
  }
  /* (on its legs, it springs back) */
  if (b.xf) return [b.ramT < 0.25 ? 0 : -78, 1.6];
  return [RUN * Math.max(0, 1 - b.ramT / 1.2), 0.1];
}

/** a blade of its halo lets a Vortex go, now and then */
function vortexes(b: Boss, dt: number) {
  b.vxT = (b.vxT ?? 6) - dt;
  if (b.vxT > 0 || b.ram || b.wa) return;
  b.vxT = (b.loop ? 9 : 12) + Math.random() * 3;
  const left = b.segs.filter((g) => isHalo(g.i) && !g.gone);
  if (!left.length || G.en.filter((e) => e.type === 'vortex' && !e.gone).length >= (b.loop ? 2 : 1)) return;
  const g = left[Math.floor(Math.random() * left.length)],
    p = warPos(g.i, b);
  g.mf = 0.3;
  sendFoe(bWorld(p[0], p[1], p[2] - 10, 0), wrap((b.yaw ?? 0) + Math.PI), 'vortex');
  crunch(0.3, 0.6, 700);
  announce('The halo has let a Vortex out.');
  said(b, 'vortex', 'A Vortex just came out of that ring!', 'Fewer blades, fewer of those.');
}
/** the beam from its eye: it follows you as it charges, then burns across the course you were on */
function eyeBeam(b: Boss, f: AirFight, dt: number) {
  const o = warEye(),
    q = bLocal(f.p),
    sp = (b.lz === 'aim' ? 2.6 : b.lz === 'fire' ? 0.3 : 1.4) * dt,
    y = b.lzY ?? 0,
    e = b.lzE ?? 0;
  b.lzY = y + clamp(wrap(levAim(b, o) - y), -sp, sp);
  b.lzE = e + clamp(clamp(Math.atan2(q[1] - o[1], Math.hypot(q[0] - o[0], q[2] - o[2])), -0.4, 0.3) - e, -sp, sp);
  if (!b.lz) {
    b.lzN = (b.lzN ?? 3.5) - dt;
    if (b.lzN > 0 || b.ram || b.wa) return;
    b.lz = 'aim';
    b.lzT = 0;
    call('Its eye is burning!', `${look.name} is charging the beam in its eye. Get ready to dodge.`);
    said(b, 'beam', 'Its eye’s lighting up!', 'Break off your course when it fires!');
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

/** its guns turn to you: the storm gun and the lance in its hands, and the boxes on its shoulders */
export function warAim(b: Boss, f: AirFight, dt: number) {
  const q = bLocal(f.p);
  for (const g of b.segs) {
    if (g.gone || g.i === 2 || g.i === 3 || isHalo(g.i) || isTurret(g.i)) continue;
    const o = warPos(g.i, b),
      on = (g.lock ?? 0) > b.t || (g.i === 1 && b.wa?.k === 'lance'),
      s = g.i % 2 ? -1 : 1,
      way = clamp(wrap(levAim(b, o)), -1.4, 1.4),
      y = on || g.i > 3 ? way : way * 0.6 + s * 0.12,
      e = clamp(Math.atan2(q[1] - o[1], Math.hypot(q[0] - o[0], q[2] - o[2])), -0.7, 0.7) + (g.i > 3 && on ? 0.25 : 0),
      sp = (on ? 5 : 2) * dt;
    g.yw = (g.yw ?? 0) + clamp(wrap(y - (g.yw ?? 0)), -sp, sp);
    g.el = (g.el ?? 0) + (e - (g.el ?? 0)) * Math.min(1, dt * 5);
    if (!g.i) g.spn = (g.spn ?? 0) + dt * (on ? 26 : 1.5);
  }
}
/** its smaller fire, between the big moves (each lost with whatever fires it) */
export function warFire(b: Boss, alive: BossSeg[]) {
  const rip = (b.rip ??= []),
    dir = Math.random() < 0.5 ? -1 : 1,
    st = b.stg ?? 0;
  b.emit++;
  if (st === 2) {
    const guns = alive.filter((g) => isKneeGun(g.i)),
      claws = alive.filter((g) => isClaw(g.i));
    /* (only its missile turrets left: they keep their own time, with its cannons) */
    if (!guns.length && !claws.length) return;
    if (!guns.length || (b.emit % 3 === 0 && claws.length))
      /* bolts from the tips of its claws, back and forth */
      for (let k = 0; k < 10; k++) rip.push({ at: b.t + 0.3 + k * 0.12, i: claws[k % claws.length].i, k, sp: dir * (k - 4.5) * 5 });
    /* the guns on its knees: streams that sweep in from both sides and cross */ else
      guns.forEach((g) => {
        g.lock = b.t + 2;
        const s = g.i % 2 ? -1 : 1;
        for (let k = 0; k < 14; k++) rip.push({ at: b.t + 0.4 + k * 0.09 + (g.i > 15 ? 0.045 : 0), i: g.i, k, sp: s * (22 - k * 2.3) });
      });
    b.fireT = Math.max(b.fireT, 1.9);
    return;
  }
  if (st === 3) {
    /* its furnace spits a fan, back and forth */
    for (let k = 0; k < 18; k++) rip.push({ at: b.t + 0.3 + k * 0.08, i: -1, k, sp: dir * (k < 9 ? k - 4 : 13 - k) * 4 });
    return;
  }
  if (st === 1) {
    const up = alive.filter((g) => isHalo(g.i)),
      n = up.length;
    if (b.emit % 2) {
      /* a wall of shots from every blade at once, twice, with a gap that's somewhere else each time */
      for (let r = 0; r < 2; r++) {
        const gap = Math.floor(Math.random() * 7) - 3;
        for (let k = -6; k <= 6; k++) if (Math.abs(k - gap) > 1) rip.push({ at: b.t + 0.5 + r * 1.1, i: up[(k + 6) % n].i, k: 0, sp: k * 6 });
      }
      tone(200, 700, 0.5, 'triangle', 0.06);
    } /* or one after another round the ring */ else for (let k = 0; k < 20; k++) rip.push({ at: b.t + 0.3 + k * 0.09, i: up[k % n].i, k: 0, sp: dir * (k - 9.5) * 2 });
    b.fireT = Math.max(b.fireT, 2.4);
    return;
  }
  const boxes = [4, 5].filter((i) => has(b, i));
  if (has(b, 0) && (b.emit % 2 || !boxes.length)) {
    /* the storm gun: a long stream that walks across you */
    b.segs[0].lock = b.t + 2.4;
    for (let k = 0; k < 24; k++) rip.push({ at: b.t + 0.5 + k * 0.065, i: 0, k, sp: dir * (k - 11.5) * 1.7 });
  } else if (boxes.length) {
    if (b.emit % 4 === 0) {
      /* (every other time: one big missile that chases you) */
      const p = warPos(boxes[0], b);
      bigMissile(bWorld(p[0], p[1] + 5, p[2], 0));
      popText(W / 2, H * 0.2, 'Big missile! Shoot it down', look.core, 1.8);
      return;
    }
    boxes.forEach((i, j) => {
      b.segs[i].lock = b.t + 1.9 + j * 0.4;
      for (let k = 0; k < 6; k++) rip.push({ at: b.t + 0.6 + j * 0.4 + k * 0.13, i, k, sp: (k - 2.5) * 5 });
    });
  }
}
/** what to do now, for the top of the screen */
export function warDoing(b: Boss): string {
  if (b.wa?.k === 'slam') return 'swinging its hammer: roll';
  if (b.wa?.k === 'sweep') return 'swinging its blade: roll';
  if (b.wa?.k === 'lance') return 'lance charging: dodge';
  if (b.wa?.k === 'change') return 'changing shape';
  if (b.wa?.k === 'stab') return 'striking with a claw: roll';
  if (b.wa?.k === 'stomp') return 'stamping: slip between the rocks';
  if (b.lz) return 'eye beam: dodge';
  const st = b.stg ?? 0,
    n = b.segs.filter((g) => !g.gone && (st > 1 ? g.i > 11 : st ? isHalo(g.i) : g.i < 6)).length;
  return st === 3 ? 'core exposed' : st === 2 ? `claws, guns and missiles: ${n} left` : st ? `halo: ${n} blade${n === 1 ? '' : 's'} left` : `arms and shoulders: ${n} left`;
}
