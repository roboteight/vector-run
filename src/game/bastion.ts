/* The Bastion in the open: it stalks round the arena on its two legs, its body turning to face you more slowly than you can
   circle it. Its Gatling guns pour streams of fire across you, its grenades seek you out, the revolver launchers on its shoulders send
   heat seekers after you, one at a time or in a chain, and
   its back turret drops more on you from above. Every so often it squats down, braces, and fires everything it has left at once. */
import { H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { popText } from '../render/fx';
import { S as PS } from '../settings';
import { G } from '../state';
import { radio } from '../ui/radio';
import type { AirFight, Boss, BossSeg, V2, V3 } from '../types';
import { guardHit } from './airfight';
import { bastionArc, bastionPos, BASTION_H, bastionGuns, CHAMBER, footRest, isDrum, isKnee, isMini } from './bastionShape';
import { bLocal, levAim, look } from './bossShape';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** how far from the middle it ranges, how fast it walks, and how quickly its body and its hips turn */
const RANGE = 115,
  WALK = 15,
  TURN = 0.36,
  STEER = 0.6,
  /** a stride (left and right): how far it carries it, how much of it each foot is down for, and how high a foot lifts */
  STRIDE = 32,
  DOWN = 0.58,
  LIFT = 9,
  /** bracing: seconds to squat, until it's back up, and between times; and how low it goes */
  SQUAT = 1.8,
  RISE = 5.6,
  EVERY = 15,
  LOW = 31,
  /** how high its middle lies once it has fallen */
  LIES = 30,
  /** and how fast its body turns there: quick enough to stay on you as you circle */
  SPIN = 0.75,
  /** and, lying there, how long it shoots at a Guard fighter for, and how often */
  AT_ALLY = 2.6,
  ALLY_EVERY = 6;

/** where it goes; returns its height over the ground */
export function bastionWalk(b: Boss, f: AirFight, dt: number): number {
  const at = b.at!,
    S = b.S || 1,
    y = b.yaw ?? 0,
    still = b.phase !== 'fight',
    /* (down, its body still turns on the ring at its waist, to face you or a Guard fighter) */
    turn = b.downT != null ? SPIN : TURN,
    face = b.aly ? [b.aly.s.a.x, b.aly.s.a.z] : [f.p[0], f.p[2]],
    v = (b.mv ??= [0, 0]);
  if (still || b.downT != null) b.brc = undefined;
  if (b.downT != null && !still) {
    const was = b.downT;
    b.downT += dt;
    if (was < 0.4 && b.downT >= 0.4) {
      crunch(0.8, 1, 420);
      tone(60, 24, 0.7, 'sine', 0.28);
      if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.4);
    }
  }
  if (!b.goal || Math.hypot(b.goal[0] - at[0], b.goal[1] - at[1]) < 20) {
    const a = Math.random() * 6.283,
      r = Math.sqrt(Math.random()) * RANGE;
    b.goal = [f.c[0] + Math.sin(a) * r, f.c[2] + Math.cos(a) * r];
  }
  /* its hips turn the way it's going, and it walks that way (v: its speed, and how far it's walked) */
  b.hips ??= y;
  const off = wrap(Math.atan2(at[0] - b.goal[0], at[1] - b.goal[1]) - b.hips),
    top = still || b.brc != null || b.downT != null ? 0 : WALK * (Math.abs(off) > 1 ? 0.4 : 1);
  v[0] += clamp(top - v[0], -20 * dt, 10 * dt);
  v[1] += v[0] * dt;
  if (top) b.hips = wrap(b.hips + clamp(off, -STEER * dt, STEER * dt));
  b.at = [at[0] - Math.sin(b.hips) * v[0] * dt, at[1] - Math.cos(b.hips) * v[0] * dt];
  if (!still) b.yaw = wrap(y + clamp(wrap(Math.atan2(at[0] - face[0], at[1] - face[1]) - y), -turn * dt, turn * dt));
  b.ty = wrap((b.yaw ?? 0) - b.hips);
  /* it dips over the foot it's standing on with each step, and sinks as it braces (or as its legs give way) */
  const e = Math.min(1, dt * 4),
    sway = PS.calm ? 0 : v[0] / WALK,
    up = b.legs?.reduce((s, l, i) => s + (l.t < 1 ? (i ? -1 : 1) * Math.sin(l.t * Math.PI) : 0), 0) ?? 0,
    h = b.phase === 'die' ? 24 : b.downT != null ? LIES : b.brc != null && b.brc < RISE - 0.6 ? LOW : BASTION_H - 0.6 - Math.abs(up) * 1.5 * sway;
  /* (it lies leaning toward the broken leg, whichever way its body turns on top) */
  const lr = b.downT != null ? 0.34 * (b.lame ?? 1) : 0,
    lp = b.phase === 'die' ? -0.2 : b.downT != null ? -0.17 : 0,
    ct = Math.cos(b.ty),
    st = Math.sin(b.ty);
  b.roll = (b.roll ?? 0) + (up * 0.13 * sway + lr * ct + lp * st - (b.roll ?? 0)) * Math.min(1, dt * 8);
  b.pitch = (b.pitch ?? 0) + (lp * ct - lr * st - 0.035 * sway - (b.pitch ?? 0)) * e;
  b.hgt = (b.hgt ?? BASTION_H) + (h - (b.hgt ?? BASTION_H)) * Math.min(1, dt * 5);
  return b.hgt * S;
}
/** its feet, once its body is in place: a steady left, right, left. A foot stays planted for a bit over half of each stride
    while its body passes over it, then swings through to land as far ahead as it was behind */
export function bastionFeet(b: Boss, f: AirFight, dt: number) {
  const S = b.S || 1,
    hips = b.hips ?? 0,
    c = Math.cos(hips),
    s = Math.sin(hips),
    v = b.mv?.[0] ?? 0,
    rest = (i: number): V2 => {
      const r = footRest(i);
      return [b.at![0] + (r[0] * c + r[1] * s) * S, b.at![1] + (-r[0] * s + r[1] * c) * S];
    },
    legs = (b.legs ??= [0, 1].map((i) => ({ now: [0, 0, 0] as V3, at: rest(i), from: rest(i), to: rest(i), t: 1 }))),
    /* (turning on the spot takes steps too, and a foot in the air always comes down) */
    turn = dt > 0 ? (Math.abs(wrap(hips - (b.hipWas ?? hips))) / dt) * 15 : 0,
    pace = Math.max(v + turn, legs.some((l) => l.t < 1) ? 11 : 0);
  b.hipWas = hips;
  b.gait = ((b.gait ?? 0.5) + (pace * dt) / (STRIDE * S)) % 1;
  legs.forEach((l, i) => {
    const ph = (b.gait! + i * 0.5) % 1,
      air = ph >= DOWN;
    let up = 0;
    if (air || l.t < 1) {
      if (l.t >= 1) l.from = [...l.at];
      l.t = air ? Math.min(0.999, (ph - DOWN) / (1 - DOWN)) : 1;
      const e = l.t * l.t * (3 - 2 * l.t),
        r = rest(i),
        ahead = DOWN * 0.5 * STRIDE * S * Math.min(1, v / WALK);
      l.to = [r[0] - s * ahead, r[1] - c * ahead];
      l.at = [l.from[0] + (l.to[0] - l.from[0]) * e, l.from[1] + (l.to[1] - l.from[1]) * e];
      up = Math.sin(l.t * Math.PI) * LIFT * S;
      if (l.t >= 1) {
        up = 0;
        if (b.phase === 'fight') {
          tone(54, 26, 0.32, 'sine', 0.11);
          if (!PS.calm && Math.hypot(l.at[0] - f.p[0], l.at[1] - f.p[2]) < 90) G.shake = Math.max(G.shake ?? 0, 0.08);
        }
      }
    }
    l.now = bLocal([l.at[0], f.ground + up, l.at[1]]);
  });
}

/** down, it takes turns: mostly at you, and now and then its Gatling guns swing onto a Guard fighter. A burst may send one off for
    repairs, no more often than its planes do (its grenades and missiles still come after you) */
export function bastionAllies(b: Boss, f: AirFight, dt: number) {
  const m = b.aly;
  if (b.downT == null || b.phase !== 'fight') {
    b.aly = null;
    return;
  }
  if (!m) {
    b.alyT = (b.alyT ?? 3) - dt;
    const up = f.allies.filter((s) => s.down == null && Math.hypot(s.a.x - b.at![0], s.a.z - b.at![1]) < 230);
    if (b.alyT > 0 || !up.length || !b.segs.some((g) => isMini(g.i) && !g.gone)) return;
    b.aly = { s: up[Math.floor(Math.random() * up.length)], t: 0, n: 0 };
    return;
  }
  m.t += dt;
  if (m.t > AT_ALLY || m.s.down != null) {
    b.aly = null;
    b.alyT = ALLY_EVERY + Math.random() * 3;
    return;
  }
  /* (its barrels come round first) */
  if (m.t < 0.8 || (m.n += dt) < 0.09) return;
  m.n = 0;
  let shot = false;
  for (const g of b.segs) {
    if (!isMini(g.i) || g.gone) continue;
    const [rest, half] = bastionArc(b, g.i);
    if (Math.abs(wrap(aimFrom(bastionPos(g.i, b), [m.s.a.x, m.s.a.y, m.s.a.z]) - rest)) > half + 0.2) continue;
    shot = true;
    g.mf = 0.12;
    g.mk = (g.mk ?? 0) + 1;
    if (g.sx != null && m.s.sx != null)
      G.fx.push({ k: 'tracer', x: g.sx, y: g.sy!, x2: m.s.sx + (Math.random() - 0.5) * 26, y2: m.s.sy! + (Math.random() - 0.5) * 26, col: '#ff3d6e', t: 0, life: 0.1 });
  }
  if (!shot) return;
  tone(190, 70, 0.05, 'square', 0.02);
  if (!m.hit && m.t > 1.8) {
    m.hit = 1;
    if (!f.lost && Math.random() < 0.18) guardHit(f, m.s);
  }
}
/** which way a point in the world is from a weapon at p, in its own frame */
const aimFrom = (p: V3, w: V3) => {
  const q = bLocal(w);
  return Math.atan2(q[0] - p[0], p[2] - q[2]);
};

/** its weapons turning to follow you */
export function bastionAim(b: Boss, f: AirFight, dt: number) {
  const you = bLocal(f.p),
    aly: V3 | null = b.aly ? [b.aly.s.a.x, b.aly.s.a.y, b.aly.s.a.z] : null,
    them = aly && bLocal(aly);
  for (const g of b.segs) {
    if (g.gone || isKnee(g.i)) continue;
    const at = isMini(g.i) && aly ? aly : null,
      q = at ? them! : you;
    const i = g.i,
      [rest, half] = bastionArc(b, i),
      o = bastionPos(i, b),
      on = (g.lock ?? 0) > b.t,
      now = wrap((g.yw ?? rest) - rest),
      want = clamp(wrap((at ? aimFrom(o, at) : levAim(b, o)) - rest), -half, half),
      sp = (on ? 3 : 1.4) * dt,
      /* (the turret goes whichever way is shorter) */
      step = half > 3 ? wrap(want - now) : want - now,
      to = Math.atan2(q[1] - o[1], Math.hypot(q[0] - o[0], q[2] - o[2])),
      el = !i ? (on ? 0.65 : 0.35) : i < 3 ? clamp(to, -0.35, 0.5) : i < 5 ? (on ? 0.75 : 0.25) : clamp(to, -0.2, 1);
    g.yw = wrap(rest + clamp(now, -half, half) + clamp(step, -sp, sp));
    g.el = (g.el ?? 0) + (el - (g.el ?? 0)) * Math.min(1, dt * 3);
    if (isDrum(i)) {
      /* the cylinder turns to line up its next missile with the open bay; bracing, the whole cover opens */
      const lag = (g.chm ?? 0) * CHAMBER - (g.spn ?? 0);
      g.spn = (g.spn ?? 0) + Math.min(lag, Math.max(2.6, lag * 13) * dt);
      g.door = clamp((g.door ?? 0) + (b.brc != null && b.brc < RISE - 1.5 ? dt : -dt) * 2, 0, 1);
    }
  }
}

type Rip = NonNullable<Boss['rip']>;
/** weapon i's own burst, starting at t: a Gatling gun's stream, swept across you, or a ripple of missiles or grenades */
function burst(b: Boss, rip: Rip, i: number, at: number, more: number, chain = false) {
  if (isMini(i)) {
    /* (the thighs sweep in from either side, the one under its hips from whichever) */
    const dir = i === 5 ? -1 : i === 6 ? 1 : Math.random() < 0.5 ? -1 : 1,
      n = 26 + more * 6;
    b.segs[i].lock = at + n * 0.05 + 0.4;
    for (let k = 0; k < n; k++) rip.push({ at: at + k * 0.05, i, k, sp: dir * ((k / (n - 1)) * 2 - 1) * (more ? 15 : 24) });
    tone(50, 420, 0.7, 'sawtooth', 0.025);
    return;
  }
  if (isDrum(i)) {
    /* one at a time as the cylinder turns, all six in a chain, or (bracing, its cover open) all six at once */
    const n = b.brc != null || chain ? 6 : 2 + Math.min(2, more),
      gap = b.brc != null ? 0 : chain ? 0.13 : 0.75;
    b.segs[i].lock = at + n * gap + 0.5;
    for (let k = 0; k < n; k++) rip.push({ at: at + k * gap, i, k });
    return;
  }
  b.segs[i].lock = at + 1.3;
  /* (grenades all seek you, so there are fewer of them, close enough together for one roll to shake them) */
  const n = !i ? 6 + more : 1 + Math.min(2, more);
  for (let k = 0; k < n; k++) rip.push({ at: at + k * (!i ? 0.12 : 0.3), i, k, sp: (k - (n - 1) / 2) * (!i ? 8 : 6) });
}
/** can weapon i be brought to bear on you now (what's lobbed always can) */
function bears(b: Boss, i: number) {
  if (!i || i === 3 || i === 4) return true;
  const [rest, half] = bastionArc(b, i);
  return Math.abs(wrap(levAim(b, bastionPos(i, b)) - rest)) < half + 0.2;
}
/** its attacks in turn. Stripped, it fires from its visor */
export function bastionFire(b: Boss, alive: BossSeg[], bare: boolean) {
  if (b.brc != null) return;
  const rip = (b.rip ??= []);
  if (bare) {
    const n = b.loop ? 12 : 7;
    for (let k = 0; k < n; k++) rip.push({ at: b.t + 0.3 + k * 0.12, i: -1, k, sp: ((k % 6) - 2.5) * 5 });
    b.fireT *= b.loop ? 0.8 : 1.15;
    return;
  }
  const up = (...q: number[]) => q.filter((i) => alive.some((g) => g.i === i) && bears(b, i)),
    /* (in its first form, its thigh guns and the one under its hips take turns) */
    guns = b.loop ? up(5, 6, 7) : b.emit % 8 < 4 ? up(5, 6) : up(7),
    sets = [guns.length ? guns : up(5, 6, 7), up(1, 2), up(3, 4), up(0)];
  let set = b.emit++ % 4;
  for (let n = 0; n < 4 && !sets[set].length; n++) set = (set + 1) % 4;
  if (!sets[set].length) {
    b.fireT *= 0.4;
    return;
  }
  /* (down, it lets two kinds go at once) */
  const two = b.downT != null ? [1, 2, 3].map((n) => sets[(set + n) % 4]).find((q) => q.length) ?? [] : [];
  const go = [...sets[set], ...two],
    /* (every other turn its shoulders let the whole cylinder go, both together, so one roll at the right moment shakes them all) */
    chain = go.some(isDrum) && (b.chn = (b.chn ?? 0) + 1) % 2 === 0;
  if (chain) {
    popText(W / 2, H * 0.2, 'Missile chain: get ready to roll', look.core, 2);
    announce('Its revolver launchers are spinning up. A chain of heat seekers is coming. Get ready to roll.');
    tone(160, 520, 0.9, 'square', 0.04);
  }
  go.forEach((i, j) => burst(b, rip, i, b.t + (chain && isDrum(i) ? 1 : 0.6 + (isMini(i) ? (i === 7 ? 0.7 : 0) : j * (i > 2 ? 0.15 : 0.37))), b.loop, chain));
  /* (on the ground it fires faster) */
  if (b.downT != null) b.fireT *= 0.7;
  b.fireT *= (b.loop ? 0.92 : 1.5) - 0.25 * (1 - alive.length / b.segs.length);
}
/** a knee has gone: it falls to that side for good, still shooting, and the doors over its reactor can open */
export function bastionFall(b: Boss, i: number) {
  b.downT = 0;
  b.lame = i % 2 ? -1 : 1;
  b.brc = undefined;
  b.rip = [];
  b.fireT = 1.6;
  /* (the other knee no longer matters) */
  for (const g of b.segs)
    if (isKnee(g.i) && !g.gone) {
      b.total -= g.hp;
      g.gone = 1;
      g.sx = null;
    }
  const n = bastionGuns(b),
    guns = n ? ` and its last ${n === 1 ? 'weapon' : `${n} weapons`}` : '';
  popText(W / 2, H * 0.2, 'It’s down!', look.core, 2.4);
  popText(W / 2, H * 0.2 + 22, 'Its reactor can open now', look.col, 2.4);
  announce(`${look.name}'s leg is broken and it has fallen${n ? ', but it is still shooting' : ''}. Destroy the reactor in its chest${guns}.`);
  radio('copilot', n ? 'It’s down, but it’s still shooting!' : 'That leg’s gone. It’s down!', n ? 'Finish off its guns, and hit that reactor.' : 'Hit that reactor.');
}
/** its reactor's gone before its guns: they fight on by themselves */
export function bastionDead(b: Boss) {
  const n = bastionGuns(b);
  popText(W / 2, H * 0.2, `Reactor destroyed! ${n} weapon${n === 1 ? '' : 's'} left`, look.core, 2.4);
  announce(`${look.name}'s reactor is destroyed. Destroy its last ${n === 1 ? 'weapon' : `${n} weapons`} to finish it.`);
}
/** every so often it squats, braces, and lets everything go at once */
export function bastionBrace(b: Boss, dt: number) {
  if (b.downT != null) return;
  if (b.brc == null) {
    b.actT = (b.actT ?? EVERY * 0.8) - dt;
    /* (only with enough left to be worth it) */
    if (b.actT > 0 || b.rip?.length || bastionGuns(b) < 2) return;
    b.brc = 0;
    b.volley = undefined;
    popText(W / 2, H * 0.2, 'It’s bracing: full barrage!', look.core, 2);
    announce(`${look.name} is squatting down to brace itself. In a moment it will fire everything it has left. Get ready to roll.`);
    tone(90, 260, SQUAT, 'sawtooth', 0.06);
    crunch(0.25, 0.5, 300);
  }
  b.brc += dt;
  b.fireT = Math.max(b.fireT, 0.6);
  if (b.brc >= SQUAT && !b.volley) {
    b.volley = 1;
    const rip = (b.rip ??= []);
    b.segs.filter((g) => !g.gone && !isKnee(g.i) && bears(b, g.i)).forEach((g, j) => burst(b, rip, g.i, b.t + (isDrum(g.i) ? 0.5 : 0.1 + j * 0.22), b.loop));
  }
  if (b.brc >= RISE) {
    b.brc = undefined;
    b.actT = EVERY * (b.loop ? 0.75 : 1) + Math.random() * 4;
  }
}
