/* The Hydra in the open: a flying carrier of three hulls that hovers round the arena, its great guns firing in turn while its railgun
   charges, its artillery drops shells on you, and its missile pods and small turrets keep you moving. It bears down on you, then falls
   back behind a flight of drones, and now and then it charges. Shoot off the gun of a side hull and the whole hull breaks away as a ship of its own,
   with a drone off its deck; lose the middle one and two drones launch. The reactor under its chin stays shut until they're down. */
import { H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { popText } from '../render/fx';
import { S as PS } from '../settings';
import { G } from '../state';
import type { AirFight, Boss, BossSeg, V2 } from '../types';
import { radio } from '../ui/radio';
import { bLocal, bWorld, levAim, look } from './bossShape';
import { ramming, startRam } from './gunship';
import { headAt, hydraArc, hydraPos, isHead, isMortar } from './hydraShape';
import { sendFoe } from './open';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** how far from the middle it ranges, how fast, how quickly it turns, and how high it flies */
const RANGE = 125,
  SPEED = 27,
  TURN = 0.38,
  HIGH = 33;

/** what has broken away or launched off it that's still flying */
export const splitLeft = () => G.en.filter((e) => e.split && !e.gone).length;
/** a great gun's been shot off: its hull breaks away as a ship, with a drone off the deck beside it (off the middle one, two drones) */
export function headOff(b: Boss, i: number) {
  const h = headAt(b, i),
    out = i - 1,
    p = bWorld(h[0], h[1], h[2] + 16, 0),
    first = b.segs.filter((g) => isHead(g.i) && g.gone).length === 1;
  if (out) {
    sendFoe(p, wrap((b.yaw ?? 0) + Math.PI + out * 0.7), 'rook', 2);
    sendFoe(bWorld(out * 13, 7, 14, 0), wrap((b.yaw ?? 0) + Math.PI - out * 0.5), 'drone', 1);
    popText(W / 2, H * 0.2, 'A hull breaks away!', look.core, 2);
    announce('Its side hull has broken away as a ship of its own, with a drone. The reactor stays shut until you shoot them both down.');
  } else {
    for (const s of [-1, 1]) sendFoe(bWorld(s * 13, 7, 12, 0), wrap((b.yaw ?? 0) + Math.PI + s * 0.8), 'drone', 1);
    popText(W / 2, H * 0.2, 'It’s launching drones!', look.core, 2);
    announce('Middle gun destroyed. It has launched two drones. Its reactor stays shut until you shoot them down.');
  }
  tone(700, 160, 0.7, 'sawtooth', 0.07);
  crunch(0.4, 0.8, 900);
  if (first) radio('copilot', out ? 'That piece is still flying!' : 'Drones off the deck!', 'Shoot them down, or its reactor stays shut.');
}

/** falling back, it launches another flight of drones from under its decks to cover itself (a few times a fight, and never on top of a crowd) */
function launch(b: Boss) {
  if ((b.wvN ?? 0) >= (b.loop ? 5 : 4) || splitLeft() > 3) return;
  b.wvN = (b.wvN ?? 0) + 1;
  const n = b.loop ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const s = i - (n - 1) / 2;
    sendFoe(bWorld(s * 26, -5, 4, 0), wrap((b.yaw ?? 0) + Math.PI + s * 0.7), 'drone', 1);
  }
  popText(W / 2, H * 0.2, 'It’s launching drones!', look.core, 1.8);
  announce(`${look.name} is falling back and has launched ${n} drones. Its reactor stays shut until you shoot them down.`);
  tone(320, 900, 0.6, 'sawtooth', 0.06);
}
/** attack and retreat: it bears down on you with everything firing, then backs off across the arena behind its drones. (The point
    you circle stays put meanwhile, so it really does come closer) */
function pass(b: Boss, f: AirFight, near: number, dt: number) {
  if (!b.wave) {
    b.wvIn = (b.wvIn ?? 7) - dt;
    if (b.wvIn > 0) return;
    b.wave = 'in';
    b.wvT = 0;
    b.hub ??= [...b.at!];
    b.fireT = Math.min(b.fireT, 0.6);
    popText(W / 2, H * 0.2, 'It’s closing in!', look.core, 1.4);
    announce(`${look.name} is closing in.`);
    return;
  }
  b.wvT = (b.wvT ?? 0) + dt;
  if (b.wave === 'in') {
    b.fireT -= dt * 0.5;
    if (b.wvT < 4.5 && (near > 88 || b.wvT < 2.5)) return;
    b.wave = 'out';
    b.wvT = 0;
    launch(b);
    /* (straight away from you, as far as the arena lets it) */
    const x = b.at![0] - f.p[0],
      z = b.at![1] - f.p[2],
      d = Math.hypot(x, z) || 1,
      gx = b.at![0] + (x / d) * 170 - f.c[0],
      gz = b.at![1] + (z / d) * 170 - f.c[2],
      k = Math.min(1, 165 / (Math.hypot(gx, gz) || 1));
    b.goal = [f.c[0] + gx * k, f.c[2] + gz * k];
  } else if (b.wvT > 4) {
    b.wave = b.hub = b.goal = undefined;
    b.wvIn = (b.loop ? 6 : 8) + Math.random() * 3;
  }
}

/** where it goes; returns its height over the ground */
export function hydraFly(b: Boss, f: AirFight, dt: number): number {
  const at = b.at!,
    me: V2 = [f.p[0] - at[0], f.p[2] - at[1]],
    still = b.phase !== 'fight',
    lost = b.segs.filter((g) => g.gone).length / b.segs.length;
  if (still) b.ram = b.wave = undefined;
  if (b.ram) return ramming(b, f, dt);
  if (!still) pass(b, f, Math.hypot(...me), dt);
  b.pncT = (b.pncT ?? 13) - dt;
  if (b.pncT <= 0 && !b.rip?.length && !b.wave && !still) {
    b.pncT = (b.loop ? 13 : 17) + Math.random() * 4;
    startRam(b);
  }
  if (b.wave === 'in') {
    const n = Math.hypot(...me) || 1;
    b.goal = [f.p[0] - (me[0] / n) * 74, f.p[2] - (me[1] / n) * 74];
  } else if (!b.goal || Math.hypot(b.goal[0] - at[0], b.goal[1] - at[1]) < 14) {
    const a = Math.random() * 6.283,
      r = Math.sqrt(Math.random()) * RANGE;
    b.goal = [f.c[0] + Math.sin(a) * r, f.c[2] + Math.cos(a) * r];
  }
  const gx = b.goal[0] - at[0],
    gz = b.goal[1] - at[1],
    gd = Math.hypot(gx, gz) || 1,
    sp = still ? 0 : b.wave ? Math.min(62, gd * 1.5) : SPEED * (1 + lost * 0.5),
    v = (b.mv ??= [0, 0]),
    k = Math.min(1, dt * (b.wave ? 1.8 : 0.8));
  v[0] += ((gx / gd) * sp - v[0]) * k;
  v[1] += ((gz / gd) * sp - v[1]) * k;
  b.at = [at[0] + v[0] * dt, at[1] + v[1] * dt];
  const y = b.yaw ?? 0,
    right = Math.cos(y) * v[0] - Math.sin(y) * v[1],
    e = Math.min(1, dt * 1.5);
  if (!still) b.yaw = wrap(y + clamp(wrap(Math.atan2(-me[0], -me[1]) - y), -TURN * dt * (b.wave ? 3 : 1), TURN * dt * (b.wave ? 3 : 1)));
  b.roll = (b.roll ?? 0) + (clamp(-right * 0.008, -0.16, 0.16) + (PS.calm ? 0 : Math.sin(b.t * 1.1) * 0.03) - (b.roll ?? 0)) * e;
  /* (nose down as it comes in, up as it backs away) */
  b.pitch = (b.pitch ?? 0) + ((b.wave === 'in' ? -0.16 : b.wave ? 0.2 : 0) - (b.pitch ?? 0)) * e;
  if (b.phase === 'die') return (b.hgt = Math.max(14, (b.hgt ?? HIGH) - dt * 8));
  const up = HIGH + Math.sin(b.t * 0.6) * (PS.calm ? 1.5 : 5);
  return (b.hgt = (b.hgt ?? up) + (up - (b.hgt ?? up)) * Math.min(1, dt * 2));
}

/** its guns, railgun, pods and turrets following you; a great gun runs out and lights up just before it fires */
export function hydraAim(b: Boss, f: AirFight, dt: number) {
  const q = bLocal(f.p);
  for (const g of b.segs) {
    if (g.gone || g.i === 8 || g.i === 9) continue;
    const [rest, half] = hydraArc(g.i),
      o = hydraPos(g.i, b),
      on = (g.lock ?? 0) > b.t,
      now = wrap((g.yw ?? rest) - rest),
      want = clamp(wrap(levAim(b, o) - rest), -half, half),
      sp = (g.i === 6 || g.i === 7 ? 4 : on ? 3 : 1.5) * dt,
      step = half > 3 ? wrap(want - now) : want - now,
      box = g.i === 4 || g.i === 5,
      el = isMortar(g.i) ? (on ? 1.15 : 0.9) : box ? (on ? 0.55 : 0.25) : clamp(Math.atan2(q[1] - o[1], Math.hypot(q[0] - o[0], q[2] - o[2])), isHead(g.i) ? -0.4 : -0.1, isHead(g.i) ? 0.4 : 1.1);
    g.yw = wrap(rest + now + clamp(step, -sp, sp));
    g.el = (g.el ?? 0) + (el - (g.el ?? 0)) * Math.min(1, dt * 3);
    if (isHead(g.i)) g.out = (g.out ?? 0) + ((on ? 1 : 0) - (g.out ?? 0)) * Math.min(1, dt * (on ? 5 : 2));
  }
  if (b.ram) return;
  /* its small turrets keep up short bursts between its big attacks */
  b.gunT = (b.gunT ?? 4) - dt;
  if (b.gunT > 0) return;
  b.gunT = (b.loop ? 2 : 2.4) * (0.85 + Math.random() * 0.3);
  const up = b.segs.filter((g) => (g.i === 6 || g.i === 7) && !g.gone);
  if (!up.length) return;
  const g = up[(b.gunN = (b.gunN ?? 0) + 1) % up.length],
    dir = Math.random() < 0.5 ? -1 : 1;
  for (let k = 0; k < 4; k++) (b.rip ??= []).push({ at: b.t + 0.2 + k * 0.09, i: g.i, k, sp: dir * (k - 1) * 5 });
}

/** its attacks in turn: the great guns, its artillery, the railgun, the great guns again, the missile pods, more artillery. Stripped, flak from under its chin */
export function hydraFire(b: Boss, alive: BossSeg[], bare: boolean) {
  const rip = (b.rip ??= []),
    has = (i: number) => alive.some((g) => g.i === i),
    heads = [0, 1, 2].filter(has),
    pods = [4, 5].filter(has),
    arty = [10, 11].filter(has);
  if (bare || !(heads.length || pods.length || arty.length || has(3))) {
    for (let r = 0; r < 2; r++) for (let k = 0; k < 8; k++) rip.push({ at: b.t + 0.3 + r * 0.6 + k * 0.02, i: -1, k, sp: (k - 3.5) * 4.5 });
    b.fireT *= 0.8;
    return;
  }
  const order = ['head', 'art', 'rail', 'head', 'pod', 'art'],
    can = (w: string) => (w === 'head' ? heads.length : w === 'rail' ? has(3) : w === 'art' ? arty.length : pods.length);
  let s = b.emit++ % 6;
  for (let n = 0; n < 6 && !can(order[s]); n++) s = (s + 1) % 6;
  const w = order[s];
  if (w === 'head') {
    /* each fires in turn: it runs out, its coils light, and it lets go */
    const from = Math.floor(Math.random() * heads.length);
    heads.forEach((_, j) => {
      const i = heads[(j + from) % heads.length],
        at = b.t + 0.7 + j * 0.55;
      b.segs[i].lock = at + 0.5;
      for (let k = 0; k < 4; k++) rip.push({ at: at + k * 0.1, i, k, sp: (k - 1) * 8 });
    });
    tone(120, 420, 0.7, 'sawtooth', 0.05);
  } else if (w === 'rail') {
    b.segs[3].lock = b.t + 1.7;
    b.chg = 1.2;
    popText(W / 2, H * 0.2, 'Railgun charging!', look.core, 1.2);
    tone(90, 900, 1.2, 'sawtooth', 0.05);
    for (let k = 0; k < (b.loop ? 4 : 2); k++) rip.push({ at: b.t + 1.2 + k * 0.4, i: 3, k, sp: 0 });
  } else if (w === 'art') {
    /* a barrage lobbed high: the first shell of each gun comes down on you, the rest around you */
    arty.forEach((i, j) => {
      const at = b.t + 0.6 + j * 0.3;
      b.segs[i].lock = at + 2;
      for (let k = 0; k < (b.loop ? 6 : 5); k++) rip.push({ at: at + k * 0.32, i, k: k % 2, sp: k ? (Math.random() - 0.5) * 34 : 0 });
    });
    popText(W / 2, H * 0.2, 'Artillery!', look.core, 1.2);
    tone(70, 45, 0.5, 'sine', 0.14);
  } else
    pods.forEach((i, j) => {
      const at = b.t + 0.5 + j * 0.4;
      b.segs[i].lock = at + 0.8;
      for (let k = 0; k < 6; k++) rip.push({ at: at + k * 0.1, i, k, sp: (k - 2.5) * 8 });
    });
  /* (quicker as it loses them) */
  b.fireT *= (b.loop ? 0.75 : 0.65) - 0.2 * (1 - alive.length / b.segs.length);
}
