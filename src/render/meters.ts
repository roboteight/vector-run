/* Power meters: how much strength is left in the things worth tracking, and nothing else, so the view stays clear. Fighters in
   a dogfight, a Warden and a train's reactor always carry one; fighters on the rail, ground vehicles, the train's guns and a city's guns show theirs
   once you've damaged them, until you've left them alone for a couple of seconds. A pale strip marks what your last shots took off, then drains away. Bosses have the
   meter at the top of the screen, and a carrier's guns their own. The headset draws the same list (vr/vr.ts). */
import { isPlane } from '../game/fliers';
import { ECOL, F, H, HIT, TYPES, W } from '../config';
import { ctx } from '../dom';
import { allT, target } from '../game/combat';
import { bossLeft, coreOpen } from '../game/boss';
import { bWorld, warded } from '../game/bossShape';
import { isGround } from '../game/groundShape';
import { isSea } from '../game/navyShape';
import { X, Y } from '../level/track';
import { S } from '../settings';
import { G, inp } from '../state';
import type { BossSeg, Enemy, Target, V3 } from '../types';
import { nearAim } from './nearAim';
import { C, cs, toScr } from './camera';
import { rec } from './record';

export interface Meter {
  /** strength left and what it was a moment ago (0 to 1), and where armour plates come off, if it has any */
  k: number;
  was: number;
  arm?: number;
  /** its bottom middle on the flat view's screen, its width there, and how far off it is */
  x: number;
  y: number;
  w: number;
  cz: number;
  /** (in a dogfight in VR) its bottom middle in camera space: a fighter can be beside or behind you */
  at?: V3;
  hit: boolean;
  /** how solid it is: less than 1 as it fades away */
  a: number;
}
/** the most strength each target has had, and what its meter last showed */
const seen = new WeakMap<Target, { max: number; was: number; t: number; at?: number }>();
/** one that comes up when you hit something goes again once you've left it alone this long (seconds), fading at the end */
const LINGER = 2,
  FADE = 0.4;
/** bandits further off than this are too small for one */
const AIR_FAR = 420,
  /** and the train's guns further off than this would show theirs on top of each other */
  TRAIN_FAR = 80;

/** always (2), once damaged (1) or never (0): only squadron fighters, ground vehicles, the carrier, big guns and bosses */
function wants(o: Target): 0 | 1 | 2 {
  if (o.gone || o.hp <= 0) return 0;
  if ('ox' in o) {
    const e = o as Enemy;
    if (e.sub) return 0;
    if (e.ap) return 2;
    return e.wd || isPlane(e.type) || isGround(e.type) || isSea(e.type) ? 1 : 0;
  }
  /* (a weapon on a boss you're flying round) */
  if (G.af?.bs && G.boss?.segs.includes(o as BossSeg)) return 1;
  const kind = (o as { kind?: string }).kind;
  if ('tp' in o) return kind === 'drone' || (o.cz ?? 0) > TRAIN_FAR ? 0 : kind === 'eng' ? 2 : 1;
  if ('cg' in o) return kind === 'hull' ? 2 : 0;
  /* (a city's rooftop guns and gun posts, never its cars, bridges or roofs) */
  return o.ct && o.foe && ['msl', 'flak', 'art', 'post'].includes(kind ?? '') ? 1 : 0;
}

/** every meter to show this frame; vr: with those beside and behind you too */
export function meters(vr = false): Meter[] {
  if (!S.meters) return [];
  const out: Meter[] = [],
    now = performance.now() / 1000,
    /* what you're aiming at (either hand, in VR) */
    aim: (Target | null)[] = inp.dual ? [target(inp.ax[0], inp.ay[0]), target(inp.ax[1], inp.ay[1])] : [target()];
  for (const o of allT()) {
    let m = seen.get(o);
    const full = (o as { max?: number }).max ?? 0;
    if (!m) seen.set(o, (m = { max: Math.max(full, o.hp), was: 1, t: now }));
    m.max = Math.max(m.max, full, o.hp);
    const want = wants(o),
      k = Math.max(0, Math.min(1, o.hp / m.max));
    /* the strip your last shots took off drains over about half a second */
    const dt = Math.min(0.1, now - m.t);
    m.t = now;
    m.was = Math.max(k, m.was - dt * 0.9);
    if (o.hit > 0 || aim.includes(o)) m.at = now;
    if (!want || (want === 1 && k > 0.995)) continue;
    const a = want === 2 ? 1 : Math.min(1, ((m.at ?? -9) + LINGER + FADE - now) / FADE);
    if (a <= 0) continue;
    const arm = (o as { arm?: number }).arm,
      base = { a, k, was: m.was, hit: o.hit > 0, ...(arm != null ? { arm: arm / m.max } : {}) },
      e = o as Enemy;
    if (e.ap) {
      const c = cs(X(e.z) + e.ox, Y(e.z) + e.oy, e.z),
        d = Math.hypot(...c);
      if (d > AIR_FAR || d < 6) continue;
      const w = Math.max(vr ? 40 : 30, Math.min(80, (TYPES[e.type].r * 2.2 * F) / d));
      if (vr) out.push({ ...base, x: 0, y: 0, w, cz: d, at: [c[0], c[1] + TYPES[e.type].r + (10 * d) / F, c[2]] });
      else if (o.sx != null) out.push({ ...base, x: o.sx, y: o.sy! - o.sr! - 8, w, cz: d });
      continue;
    }
    if (o.sx == null) continue;
    const r = o.sr ?? 10,
      [x, y] = o.rc ? toScr((o.rc[0] + o.rc[2]) / 2, o.rc[1]) : [o.sx, o.sy! - r],
      big = o.rc || o.ff ? 110 : 90,
      /* (a boss's many weapons: theirs fade away from your aim, as their brackets do) */
      dim = 'seg' in o ? nearAim(x, y, r, 0.25) : 1;
    out.push({ ...base, a: a * dim, x, y: y - 12, w: Math.max(vr ? 40 : 30, Math.min(big, r * 1.7)), cz: o.cz ?? 40 });
  }
  const top = vr ? bossMeter() : null;
  if (top) out.push(top);
  return out;
}
/** (in the headset, which has no meter along the top) a boss's own, floating over it: always there while you fight it */
function bossMeter(): Meter | null {
  const b = G.nk ? null : G.boss;
  if (!b || b.phase !== 'fight') return null;
  const w = bWorld(0, 32, -8, 0),
    /* (while it's underwater, just over the surface) */
    c = cs(w[0], G.af ? Math.max(w[1], G.af.ground + 14) : w[1], w[2]),
    k = Math.max(0, Math.min(1, bossLeft() / b.total));
  bossWas = Math.max(k, Math.min(1, bossWas) - 0.006);
  if (b.t < 1) bossWas = k;
  const at = overBoss(c, b.t < 1);
  return { k, was: bossWas, x: 0, y: 0, w: 190, cz: Math.hypot(...at), at, hit: false, a: 1 };
}
let high = 0;
/** just over the highest part of it you can see, and nearer than any of it: a fixed height was inside the taller ones (the Devourer
    hid its own). c: where it goes with nothing to go by. How high eases down, so it doesn't bob as jaws and necks move */
function overBoss(c: V3, now: boolean): V3 {
  const out = Math.hypot(c[0], c[2]) || 1;
  let up = -9,
    near = out;
  for (const p of rec.boss)
    if (p.faces && !p.beam)
      for (const v of p.v) {
        const d = Math.hypot(v[0], v[2]);
        if (d < 1 || v[0] * c[0] + v[2] * c[2] < 0) continue;
        up = Math.max(up, v[1] / d);
        near = Math.min(near, d);
      }
  /* (none of it in sight: under water) */
  const want = up < -8 ? c[1] / out : Math.min(0.72, up + 0.035);
  high = now || want > high ? want : high + (want - high) * 0.03;
  const d = Math.max(12, near * 0.92);
  return [(c[0] / out) * d, high * d, (c[2] / out) * d];
}
let bossWas = 1;

/** corner brackets round what you can shoot on a boss you're flying round: each weapon in reach, and its core while that's open */
export interface Mark {
  x: number;
  y: number;
  r: number;
  cz: number;
  core: boolean;
  hit: boolean;
  /** how solid: faint until your aim comes near; and how far along each side its corners reach (0 to 1) */
  a: number;
  arm: number;
}
export function marks(): Mark[] {
  const b = G.nk ? null : G.boss;
  if (!b || b.phase !== 'fight' || !G.af?.bs) return [];
  const out: Mark[] = [],
    add = (o: Target, core: boolean) => {
      if (o.sx == null || o.gone) return;
      const rc = o.rc,
        [x, y] = rc ? toScr((rc[0] + rc[2]) / 2, (rc[1] + rc[3]) / 2) : [o.sx, o.sy!];
      const full = Math.max(9, Math.min(46, (rc ? Math.max(rc[2] - rc[0], rc[3] - rc[1]) / 2 : o.sr ?? 10) * 1.1)),
        /* away from your aim it's also smaller, with only the tips of its corners */
        near = nearAim(x, y, full, 0);
      /* (its core, the one thing that finishes it, never goes as faint) */
      out.push({ x, y, r: Math.min(full, 22 + 24 * near) * (0.8 + 0.2 * near), cz: o.cz ?? 100, core, hit: o.hit > 0, a: nearAim(x, y, full, core ? 0.35 : undefined), arm: 0.22 + 0.28 * near });
    };
  for (const g of b.segs) if (!g.hide && !warded(g)) add(g, false);
  if (coreOpen()) add(b.core, true);
  return out;
}
/** a mark's four corners, as lines round its middle */
export const corners = (r: number, arm = 0.5): [number, number, number, number][] =>
  [-1, 1].flatMap((i) => [-1, 1].flatMap((j): [number, number, number, number][] => [
    [i * r, j * r, i * r * (1 - arm), j * r],
    [i * r, j * r, i * r, j * r * (1 - arm)],
  ]));
export const MARK = '#ffe14d',
  MARK_CORE = '#ffffff';

/** green, then amber under half, then red under a quarter (its length says the same) */
export const meterCol = (k: number) => (k > 0.5 ? '#6dff9c' : k > 0.25 ? '#ffd23d' : '#ff5a5a');
/** how tall a meter is, on the flat view's screen */
export const METER_H = 6;

/** the flat view's: level whatever the view is doing, and kept clear of the display along the top */
export function drawMeters() {
  for (const m of marks()) {
    ctx.globalAlpha = m.a;
    ctx.beginPath();
    for (const [a, b, c, d] of corners(m.r, m.arm)) {
      ctx.moveTo(m.x + a, m.y + b);
      ctx.lineTo(m.x + c, m.y + d);
    }
    /* (dark behind, so they stand out on the hull) */
    ctx.strokeStyle = '#000000c0';
    ctx.lineWidth = 4.5;
    ctx.stroke();
    ctx.strokeStyle = m.hit ? HIT : m.core ? MARK_CORE : MARK;
    ctx.lineWidth = m.core ? 2.6 : 1.8;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  /* (far to near) */
  for (const m of meters().sort((a, b) => b.cz - a.cz)) {
    if (m.x < 0 || m.x > W || m.y > H || m.y < -160) continue;
    const x = Math.round(Math.max(4, Math.min(W - m.w - 4, m.x - m.w / 2))),
      y = Math.round(Math.max(62, m.y)) - METER_H;
    ctx.globalAlpha = m.a;
    ctx.fillStyle = '#000000d0';
    ctx.fillRect(x - 2, y - 2, m.w + 4, METER_H + 4);
    ctx.strokeStyle = m.hit && !S.calm ? '#ffffff' : '#c8d6e0';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 1.5, y - 1.5, m.w + 3, METER_H + 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, m.w * m.was, METER_H);
    ctx.fillStyle = meterCol(m.k);
    ctx.fillRect(x, y, m.w * m.k, METER_H);
    /* (a tick where its armour comes off) */
    if (m.arm != null) {
      ctx.fillStyle = ECOL.pu;
      ctx.fillRect(x + m.w * m.arm - 1, y - 4, 2, METER_H + 8);
    }
  }
  ctx.globalAlpha = 1;
}

/** how far off the one enemy you're aiming at is, in metres, to the nearest ten; it lingers a moment as your aim slips off, so it never flickers. Only
    ever one number, and never for scenery, crates or anything too near to matter */
let far = { m: 0, on: -9, from: -9, at: 0 as number };
export function rangeNow(): { m: number; a: number; z: number } | null {
  if (!S.range || G.nk) return null;
  const now = performance.now() / 1000,
    o = inp.dual ? (target(inp.ax[1], inp.ay[1]) ?? target(inp.ax[0], inp.ay[0])) : target(),
    foe = o && !o.pk && o.type !== 'pu' && !(o.ct && !o.foe) && !o.sk ? o : null,
    d = foe ? (foe as Enemy).ap ? Math.hypot((foe as Enemy).ap!.x - C.x, (foe as Enemy).ap!.y - C.y, (foe as Enemy).ap!.z - C.z) : (foe.cz ?? 0) : 0;
  if (d > 30 && d < 1500) {
    if (now - far.on > 0.35) far.from = now;
    far = { ...far, m: Math.round(d / 10) * 10, on: now, at: d };
  }
  const a = Math.min(1, (now - far.from - 0.12) / 0.15, 1 - (now - far.on - 0.15) / 0.2);
  return a > 0 && now - far.on < 0.35 ? { m: far.m, a, z: far.at } : null;
}
/** a number in plain strokes, for the headset: lines from [x, y] to [x, y], each figure 1 wide and 2 tall */
export function strokes(n: number): [number, number, number, number][] {
  const SEG: [number, number, number, number][] = [[0, 2, 1, 2], [1, 2, 1, 1], [1, 1, 1, 0], [0, 0, 1, 0], [0, 1, 0, 0], [0, 2, 0, 1], [0, 1, 1, 1]],
    ON = ['012345', '12', '01643', '01623', '5612', '05623', '056234', '012', '0123456', '012356'],
    s = String(n),
    out = [...s].flatMap((c, i) => [...ON[+c]].map((k): [number, number, number, number] => { const [a, b, e, f] = SEG[+k]; return [a + i * 1.55, b, e + i * 1.55, f]; })),
    x = s.length * 1.55 + 0.25;
  /* (and an m after it) */
  return [...out, [x, 0, x, 1.1], [x, 1.1, x + 0.6, 1.1], [x + 0.6, 1.1, x + 0.6, 0], [x + 0.6, 1.1, x + 1.2, 1.1], [x + 1.2, 1.1, x + 1.2, 0]];
}
