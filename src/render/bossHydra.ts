/* The Hydra: a sky carrier of three hulls, a great gun in the nose of each, joined by flight decks, as one solid model in the game's own
   style, so near parts hide far ones. A side hull that breaks away is drawn with the same code, flying on its own. */
import { bWorld, look } from '../game/bossShape';
import { swivel } from '../game/gunshipShape';
import { headAt, HK, hydraCore, hydraEl, hydraPos, hydraYaw, isHead, SIDE } from '../game/hydraShape';
import { S as PS } from '../settings';
import type { Boss, V3 } from '../types';
import { shadow } from './bossMil';
import { drone, jet, loft, rail, wing } from './forge';
import { windows } from './mothership';
import { dets, louvres, seams, Solid } from './solid';

const BLUE = '#2fd8ff',
  LIME = '#d9ff3d',
  PALE = '#9dffd2',
  STEEL = '#8fb8b0',
  HEAT = '#ff7a2e',
  UP = 14;
const cross = (q: (u: number, v: number) => V3): V3[][] => [[q(0.1, 0.1), q(0.9, 0.9)], [q(0.9, 0.1), q(0.1, 0.9)]];
/** a smooth pipe through some points */
const bend = (p: V3[], n = 4): V3[] => {
  const out: V3[] = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[Math.max(0, i - 1)],
      b = p[i],
      c = p[i + 1],
      d = p[Math.min(p.length - 1, i + 2)];
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push(b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)) as V3);
    }
  }
  return [...out, p[p.length - 1]];
};

/** in its drawing units, nose +z: a frame at p in the boss's */
const unit = (m: Solid, p: V3, hot?: boolean) => {
  const u = m.sub((q) => [p[0] + q[0] * HK, p[1] + q[1] * HK, p[2] - q[2] * HK], hot);
  u.size = m.size * HK;
  return u;
};
/** a side hull: fuselage, swept wing with a pod at its tip, tail fin and engine */
function sideHull(m: Solid, s: number, t: number, col: string, spikes: number, spike: string) {
  loft(m, [[-6.5, 0.9, -0.8, 1], [-4.5, 1.6, -1.25, 1.35], [1, 1.7, -1.3, 1.3], [5, 1.1, -0.95, 0.8], [6.6, 0.7, -0.6, 0.4]], col);
  loft(m, [[-3.4, 0.5, 1.2, 1.7], [-1.6, 0.7, 1.2, 2.1], [0.6, 0.6, 1.2, 1.9], [2, 0.3, 1.1, 1.4]], PALE);
  wing(m, [[s * 1.5, 0.1, 1.4], [s * 1.5, 0.1, -4.2], [s * 5.8, 0.9, -1.8], [s * 5.8, 0.9, 0.6]], 0.7, col);
  loft(m, [[-2.4, 0.3, 0.5, 1.2], [-0.4, 0.42, 0.4, 1.3], [1.8, 0.16, 0.7, 1]], STEEL, { x: s * 5.8 });
  m.glow([s * 5.8, 0.85, 1.9], 0.7, LIME, 0.6);
  wing(m.sub((p) => [p[1] * s * 0.3 + p[0] * s * 0.2, p[0] + 1, p[2]]), [[0, 0, -3], [0, 0, -6], [3.4, 0, -7.4], [3.4, 0, -6.2]], 0.4, col);
  jet(m, [0, 0.1, -6.2], 0.85, 1.1, t);
  for (const y of [0.5, 0.05]) m.lines([[[s * 1.72, y, -4], [s * 1.74, y, 1], [s * 1.3, y * 0.8, 4.4]]], STEEL, 1.6, 0.8, 0.1);
  /* Prime and Omega: spikes along the wing's leading edge */
  for (let i = 0; i < (spikes ? 3 : 0); i++) m.tube([s * (2.4 + i * 1.3), 0.3 + i * 0.22, 1.1 - i * 0.2], [s * (2.8 + i * 1.3), 0.3 + i * 0.22, 2.9 + spikes * 0.7 - i * 0.2], 0.34, 0.03, 5, spike, { lit: 0.5 });
}
/** a great gun on its ball mount: out is how far it has run out, hot how close it is to firing */
function gun(m: Solid, b: Boss, i: number, hit: boolean) {
  const g = b.segs[i],
    o = g.out ?? 0,
    w = m.sub((p) => swivel(headAt(b, i), hydraYaw(b, i), hydraEl(b, i), p), hit),
    u = unit(w, [0, 0, 1 - o * 2.4 + (g.mf ?? 0) * 10], hit),
    big = i === 1;
  w.tube([0, 0, 2.6], [0, 0, -2.2], big ? 3.6 : 3, big ? 2.9 : 2.4, 10, PALE, { dark: 0.1, lit: 0.4 });
  rail(u, [0, 0, 0], [0, 0, 1], big ? 4.7 : 3.8, big ? 0.6 : 0.5, b.t + i, look.col);
  if (o > 0.05) u.glow([0, 0, big ? 4.7 : 3.8], 1.5, look.core, 0.65 * o);
}

export function drawHydra(b: Boss, fade: number) {
  const C = look.col,
    R = look.core,
    m = new Solid((p) => bWorld(p[0], p[1], p[2], 0), false, fade),
    u = unit(m, [0, 0, 0]),
    o = b.open,
    t = PS.calm ? 0 : b.t,
    hurt = b.segs.filter((g) => g.gone).length / b.segs.length,
    heat = 0.25 + hurt * 0.35 + (PS.calm ? 0 : Math.sin(b.t * 3) * 0.06);
  /* (its shadow on the ground, unless it's high up over the rooftops) */
  if ((b.hgt ?? 0) < 50) shadow(b.segs[0]?.gone ? -18 : -38, b.segs[2]?.gone ? 18 : 38, -22, 22, -31, fade);
  /* the middle hull, its bridge, mast and engines */
  loft(u, [[-8.5, 1.5, -0.9, 1.1], [-6.5, 2.4, -1.5, 1.8], [-1, 2.7, -1.7, 2.1], [4, 2.1, -1.4, 1.5], [8, 1.15, -0.95, 0.7], [9.2, 0.8, -0.7, 0.4]], C);
  loft(u, [[-6.4, 0.9, 1.7, 3], [-4.8, 1.15, 1.8, 3.9], [-2.9, 1, 1.9, 3.5], [-1.6, 0.5, 1.9, 2.3]], PALE);
  for (const s of [-1, 1]) windows(u, [s * 1.1, 3.1, -4.6], [s * 1, 3, -2.9], 6);
  u.lines([[[0, 3.9, -4.8], [0, 6, -5.2]], [[-0.6, 5, -5], [0.6, 5, -5]]], STEEL, 1.4);
  for (const s of [-1, 1]) {
    const off = !!b.segs[s + 1]?.gone;
    jet(u, [s * 1.1, -0.1, -8.2], 0.8, 1.2, t);
    /* the flight decks, their lines painted on, and drones slung beneath */
    wing(u, [[s * 2.4, 0.35, 3.6], [s * 2.4, 0.35, -5.6], [s * 5.9, 0.2, -5.2], [s * 5.9, 0.2, 2.2]], 0.9, PALE, (q) => [[q(0.5, 0.05), q(0.5, 0.95)], [q(0.12, 0.2), q(0.88, 0.2)], [q(0.12, 0.8), q(0.88, 0.8)]]);
    for (const z of [-3.8, -1.2, 1.2]) drone(u, [s * 4.1, -0.85, z], 0.8);
    /* the canards its small turrets ride on */
    wing(u, [[s * 1.2, 0, 7], [s * 1.7, 0, 5], [s * 3.6, 0.2, 5.2], [s * 3.4, 0.2, 6.6]], 0.3, PALE);
    /* grilles along its back that glow hotter as it's hurt, and pipes down its flank */
    for (let k = 0; k < 5; k++) u.lines([[[s * 0.5, 2.12 - k * 0.02, 1.2 + k * 0.3], [s * 1.2, 2.12 - k * 0.02, 1.2 + k * 0.3]]], HEAT, 1.4, 0.4 + heat, 0.3);
    u.glow([s * 0.85, 2.2, 1.8], 1.2, HEAT, heat, 0.4);
    for (const y of [1, 0.5]) u.lines([[[s * 2.5, y, -6], [s * 2.76, y, -1], [s * 2.2, y * 0.8, 3.8]]], STEEL, 2, 0.8, 0.2);
    if (off) {
      /* where a side hull tore away: ribs of the deck, still sparking */
      for (const z of [-4.4, -2, 0.4, 1.8]) u.tube([s * 5.8, 0.25, z], [s * (6.5 + ((z * 7) % 1) * 0.3), 0.1, z + 0.2], 0.2, 0.06, 5, STEEL, { lit: 0.4 });
      for (const [z, k] of [[-3.4, 0], [1, 2]]) u.glow([s * 6, 0.2, z], 1 + (PS.calm ? 0 : Math.sin(b.t * 29 + k) * 0.35), HEAT, 0.6);
    } else sideHull(unit(m, [s * SIDE, 0, 0], b.segs[s + 1].hit > 0), s, t + s, C, b.loop, R);
  }
  for (const i of [0, 1, 2]) {
    if (!b.segs[i].gone) gun(m, b, i, b.segs[i].hit > 0);
    else if (i === 1) {
      m.tube([0, -0.6, -28], [0, -0.6, -31], 2.6, 1.8, 8, C, { dark: 0.05, lit: 0.2 });
      m.glow([0, -0.6, -31], 3.4 + (PS.calm ? 0 : Math.sin(b.t * 31) * 1.2), HEAT, 0.6);
    }
  }
  /* the reactor's housing under its chin: two shutters that slide apart */
loft(u, [[-4.6, 1, -2, -1], [-2.6, 2, -3.7, -1], [1.8, 2.3, -4.2, -1], [4.9, 2, -4, -1]], C, { side: louvres(0.15, 0.85, 0.25, 0.75, 5) });
  for (const s of [-1, 1]) {
    const x = s * o * 5.2;
    m.face([[x, -12.6, -16.4], [x + s * 4.4, -12.6, -16.4], [x + s * 6, -10, -16], [x + s * 6, -5.4, -16], [x + s * 4.4, -3.6, -16.4], [x, -3.6, -16.4]], [0, -8, 0], PALE, { dark: 0.1, lit: 0.36, lw: 1.4, bias: 1 });
    for (let k = 0; k < 4; k++) m.lines([[[x + s * 1.2, -5.6 - k * 1.6, -16.6], [x + s * 4.6, -5.6 - k * 1.6, -16.6]]], C, 1.2, 0.8, 1.4);
  }
  if (o > 0.05) {
    const c = hydraCore(b);
    m.glow([0, c[1], -16], 11, R, 0.35 * o, 2);
    /* the frame that carries the reactor out */
    for (const [x, y] of [[-5, 3.4], [5, 3.4], [-5, -3.4], [5, -3.4]]) m.lines([[[x, -8.5 + y, -12], [x * 0.7, -8.5 + y * 0.7, c[2]]]], STEEL, 2.2, 0.9 * o, 1);
  }

  for (const g of b.segs) {
    const i = g.i,
      hot = g.hit > 0;
    if (g.gone || isHead(i)) continue;
    const w = m.sub((p) => swivel(hydraPos(i, b), hydraYaw(b, i), hydraEl(b, i), p), hot);
    if (i === 3) {
      /* the railgun: split rails either side of a strip that brightens as it charges */
      const ch = b.chg ? 1 - Math.min(1, b.chg / 1.2) : 0,
        kick = (b.rec ?? 0) * 6;
      m.tube([0, 6, -7], [0, 8.8, -7], 5.2, 4.4, 8, STEEL, { dark: 0.07, lit: 0.28, bias: 8 });
      w.block([-4.4, 4.4, -5, 5.5], -1.8, [-3.4, 3.4, -4, 5], 2.2, C, { dark: 0.13, lit: 0.42, lw: 1.3, bias: UP }, { left: louvres(0.15, 0.85, 0.2, 0.8, 4), right: louvres(0.15, 0.85, 0.2, 0.8, 4), top: cross });
      for (const s of [-1, 1]) {
        w.tube([s * 2.6, 2.6, 0.5], [s * 2.6, 2.6, 6], 1.1, 1.1, 6, LIME, { lit: 0.4, bias: UP + 1 });
        for (const y of [-0.75, 0.75]) w.box([s * 2.4 - 0.55, s * 2.4 + 0.55, -20 + kick, -4 + kick], y - 0.35, y + 0.35, C, { dark: 0.14, lit: 0.42, bias: UP + 1 });
        w.lines([[[s * 2.4, 0, -19.5 + kick], [s * 2.4, 0, -4 + kick]]], ch ? '#ffffff' : BLUE, 1.6 + ch * 2, 0.7 + ch * 0.3, UP + 2);
        if (ch || (g.mf ?? 0) > 0) w.glow([s * 2.4, 0, -20], 3 + ch * 3, R, 0.3 + ch * 0.4, UP + 3);
      }
    } else if (i < 6) {
      /* a missile pod: six cells, a warhead in every loaded one */
      const s = i === 5 ? 1 : -1;
      m.tube([s * 13.4, 1.6, -6], [s * 13.4, 3.4, -6], 3, 2.4, 6, STEEL, { bias: 8 });
      w.box([-4.2, 4.2, -4.6, 4.4], -2.9, 2.9, BLUE, { dark: 0.13, lit: 0.42, lw: 1.3, bias: UP }, { left: louvres(0.15, 0.85, 0.2, 0.8, 4), right: louvres(0.15, 0.85, 0.2, 0.8, 4), top: seams(0.33, 0.66), front: cross });
      for (let k = 0; k < 6; k++) {
        const x = ((k % 3) - 1) * 2.4,
          y = Math.floor(k / 3) ? 1.2 : -1.2;
        w.face(Array.from({ length: 6 }, (_, n): V3 => [x + Math.cos(n * 1.047), y + Math.sin(n * 1.047), -4.7]), [x, y, 0], C, { dark: 0.02, lit: 0.03, bias: UP + 1 });
        if (!((g.empty ?? 0) & (1 << k))) w.tube([x, y, -6.2], [x, y, -4.7], 0.1, 0.75, 5, R, { lit: 0.5, bias: UP + 2 });
        if (g.mk === k && (g.mf ?? 0) > 0) w.glow([x, y, -6.2], 3.2, '#ff9a4a', 0.6, UP + 4);
      }
    } else if (i > 9) {
      /* an artillery mortar: twin fat barrels on a turntable, with recoil rams, a shell hoist and a feed hose */
      const [x, y, z] = hydraPos(i, b),
        s = i === 11 ? 1 : -1,
        kick = (g.mf ?? 0) * 12;
      m.tube([x, y - 5, z], [x, y - 2.4, z], 5.2, 4.6, 9, STEEL, { dark: 0.08, lit: 0.3, bias: 8 });
      m.lines([bend([[x - s * 4, y - 3, z + 2], [x - s * 7, y - 1, z + 4], [s * 9, 3, z + 3]])], HEAT, 2.2, 0.8, 7);
      for (const k of [-1, 1]) m.box([x + k * 3.8 - 0.7, x + k * 3.8 + 0.7, z - 2.2, z + 2.6], y - 2.4, y + 1.6, C, { dark: 0.13, lit: 0.4, bias: UP }, { left: louvres(0.2, 0.8, 0.2, 0.8, 3), right: louvres(0.2, 0.8, 0.2, 0.8, 3) });
      w.block([-3, 3, -2.4, 4], -2, [-2.6, 2.6, -2, 3.6], 2.6, BLUE, { dark: 0.13, lit: 0.42, bias: UP }, { top: dets(cross, seams(0.5)), front: louvres(0.15, 0.85, 0.2, 0.8, 3) });
      for (const k of [-1.9, 1.9]) {
        w.tube([k, 0.6, -9.5 + kick], [k, 0.6, -1.5 + kick], 1.35, 1.65, 8, C, { dark: 0.12, lit: 0.42, bias: UP + 1 });
        w.tube([k, 0.6, -10.2 + kick], [k, 0.6, -8.4 + kick], 1.85, 1.85, 8, LIME, { lit: 0.45, bias: UP + 2 });
        w.tube([k, 2.5, -5.5 + kick], [k, 2.5, 1], 0.5, 0.5, 5, STEEL, { bias: UP + 2 });
      }
      if ((g.mf ?? 0) > 0) w.glow([(g.mk ?? 0) % 2 ? 1.9 : -1.9, 0.6, -11.5], 4.5, '#ffb45a', 0.7, UP + 4);
    } else if (i < 8) {
      /* a small twin turret on its dome */
      const [x, y, z] = hydraPos(i, b);
      m.tube([x, y - 3, z], [x, y - 1, z], 2.8, 2.1, 8, STEEL, { bias: 8 });
      w.block([-1.8, 1.8, -2.2, 2.4], -1.1, [-1.3, 1.3, -1.6, 2], 1.4, C, { dark: 0.15, lit: 0.45, bias: UP }, { top: seams(0.5), left: seams(0.5), right: seams(0.5) });
      for (const k of [0, 1]) {
        w.tube([k ? 0.8 : -0.8, 0, -7], [k ? 0.8 : -0.8, 0, -2], 0.35, 0.45, 5, LIME, { lit: 0.5, bias: UP + 1 });
        if ((g.mk ?? 0) % 2 === k && (g.mf ?? 0) > 0) w.glow([k ? 0.8 : -0.8, 0, -7.6], 2.4, '#ffc46a', 0.7, UP + 3);
      }
    } else {
      /* the armour wall across a flight deck, in front of its mortar */
      const [x, y, z] = hydraPos(i, b),
        a = m.sub((p) => [x + p[0], y + p[1], z + p[2]], hot);
      for (const s of [-1, 1]) a.block([s * 2.7 - 2.55, s * 2.7 + 2.55, -1.2, 1.2], -3.4, [s * 2.7 - 2.2, s * 2.7 + 2.2, -0.2, 1.2], 3.2, PALE, { dark: 0.13, lit: 0.42, lw: 1.3, bias: 5 }, { back: dets(louvres(0.15, 0.85, 0.2, 0.55, 3), seams(0.5)), top: seams(0.5) });
      for (const s of [-1, 1]) a.tube([s * 4.4, -3, 4], [s * 4.4, 1.6, 0.8], 0.45, 0.45, 5, STEEL, { bias: 4 });
    }
  }
  m.heart();
  m.paint();
}

/** a side hull that has broken away, flying as a ship of its own */
export function drawHull(at: V3, bank: number, t: number, hit: boolean, yaw: number, pitch: number) {
  const K = 1.35,
    [cr, sr] = [Math.cos(bank), Math.sin(bank)],
    m = new Solid((p) => {
      const q = swivel([0, 0, 0], yaw + Math.PI, pitch, [(p[0] * cr - p[1] * sr) * K, (p[0] * sr + p[1] * cr) * K, -p[2] * K]);
      return [at[0] + q[0], at[1] + q[1], at[2] + q[2]];
    }, hit, 1);
  m.size = K;
  const k = PS.calm ? 0 : t;
  /* (trimmed to fly alone: its wing on one side, the torn edge of the deck on the other) */
  const u = m.sub((p) => [p[0] - 1.4, p[1], p[2]]);
  sideHull(u, 1, k, '#2dff9e', 0, HEAT);
  wing(u, [[-1.5, 0.2, 1.6], [-1.5, 0.2, -4.4], [-3.4, 0.15, -3.6], [-3.1, 0.15, 0.8]], 0.8, PALE);
  rail(u, [0, -0.1, 6.2], [0, 0, 1], 3.6, 0.5, k, '#2dff9e');
  u.glow([-3.4, 0.2, -1.4], 1.4, HEAT, 0.55);
  m.paint();
}

/** a drone off its decks: a spiked gem in a turning ring, with a burning eye */
export function drawSplit(at: V3, bank: number, t: number, hit: boolean, yaw: number, pitch: number) {
  const cr = Math.cos(bank),
    sr = Math.sin(bank),
    m = new Solid((p) => {
      const q = swivel([0, 0, 0], yaw + Math.PI, pitch, [p[0] * cr - p[1] * sr, p[0] * sr + p[1] * cr, p[2]]);
      return [at[0] + q[0], at[1] + q[1], at[2] + q[2]];
    }, false, 1),
    a = m.sub((p) => p, hit),
    spin = PS.calm ? 0 : t * 4,
    C = '#2dff9e';
  a.tube([0, 0, -4.2], [0, 0, 0], 0.1, 2, 4, C, { dark: 0.12, lit: 0.45 });
  a.tube([0, 0, 0], [0, 0, 3], 2, 0.1, 4, BLUE, { dark: 0.12, lit: 0.45 });
  a.lines([Array.from({ length: 13 }, (_, n): V3 => [Math.cos(n * 0.5236 + spin) * 3.4, Math.sin(n * 0.5236 + spin) * 3.4, 0])], LIME, 1.6, 0.9, 1);
  for (let n = 0; n < 4; n++) a.tube([Math.cos(spin + n * 1.571) * 2.8, Math.sin(spin + n * 1.571) * 2.8, 0.4], [Math.cos(spin + n * 1.571) * 4.4, Math.sin(spin + n * 1.571) * 4.4, -1.8], 0.4, 0.05, 4, LIME, { lit: 0.5 });
  a.glow([0, 0, -2.8], 2.4, HEAT, 0.7, 3);
  a.glow([0, 0, 3.6], 2, BLUE, 0.45, 1);
  m.paint();
}
