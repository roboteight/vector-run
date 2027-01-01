/* Everything afloat: civilian boats, the enemy's navy and the Guard's, after Chris's showroom. Each is built bow forward (z), in metres, with the
   waterline at y 0, from a hull lofted through a few stations and then the fittings that make it itself. Military glass is red on the
   enemy's and amber on the Guard's. fine: 0 far off (hull and main blocks), 1 closer, 2 with everything on it. sea: the same place, but
   lying on the water rather than riding with the boat, for its wake. */
import { DECK, DECK_PLANES } from '../game/carrierShape';
import { droneOn, SCREAMER } from './drone';
import { drawFlatGuns, restingGuns } from './flattop';
import { RAIDER, raiderOn } from './raider';
import { ROOK, rook, UNIT_COL } from './units';
import { S, shade } from '../settings';
import type { V3 } from '../types';
import { pale, words } from './civ';
import { dets, louvres, piping, rotY, seams, Solid, type Det, type Look } from './solid';

/** (the one in the fight: which of the planes on its deck are away) */
export const deckNow: { out: { out: number }[] | null } = { out: null };

export type BoatKind =
  | 'speedboat' | 'racer' | 'coastguard' | 'tug' | 'cargo' | 'tanker' | 'cruise'
  | 'gunboat' | 'wavebike' | 'hovercraft' | 'hydrofoil' | 'skimmer' | 'sub' | 'corvette' | 'destroyer' | 'flattop';
/** its name, its colour, how long it is and how fast it goes (in the viewer) */
export const BOATS: Record<BoatKind, { name: string; col: string; len: number; v: number }> = {
  speedboat: { name: 'Speedboat', col: '#58c8ff', len: 9, v: 16 },
  racer: { name: 'Offshore racer', col: '#ff9ad2', len: 15, v: 26 },
  coastguard: { name: 'Coast guard cutter', col: '#eaf4ff', len: 24, v: 14 },
  tug: { name: 'Tugboat', col: '#ffb060', len: 20, v: 7 },
  cargo: { name: 'Cargo ship', col: '#6fb7ff', len: 170, v: 12 },
  tanker: { name: 'Oil tanker', col: '#ff8f7a', len: 180, v: 11 },
  cruise: { name: 'Cruise ship', col: '#cfe2ff', len: 190, v: 13 },
  gunboat: { name: 'Gunboat', col: '#ff6b6b', len: 11, v: 16 },
  wavebike: { name: 'Wave bike', col: '#ffd84d', len: 4.6, v: 18 },
  hovercraft: { name: 'Hovercraft', col: '#b9dc4e', len: 16, v: 14 },
  hydrofoil: { name: 'Hydrofoil', col: '#ff70b8', len: 18, v: 22 },
  skimmer: { name: 'Skimmer', col: '#c08bff', len: 30, v: 30 },
  sub: { name: 'Attack sub', col: '#7d8dff', len: 64, v: 9 },
  corvette: { name: 'Missile corvette', col: '#ffb35c', len: 44, v: 13 },
  destroyer: { name: 'Destroyer', col: '#ff5f57', len: 110, v: 12 },
  flattop: { name: 'Aircraft carrier', col: '#d86bff', len: 210, v: 11 },
};
export const CIV_BOATS: BoatKind[] = ['speedboat', 'racer', 'coastguard', 'tug', 'cargo', 'tanker', 'cruise'];
export const FOE_BOATS: BoatKind[] = ['wavebike', 'gunboat', 'hovercraft', 'hydrofoil', 'skimmer', 'sub', 'corvette', 'destroyer', 'flattop'];
/** the Guard's: the same boats in its own colours */
export const OUR_BOATS: Record<string, BoatKind> = { ggunboat: 'gunboat', gfrigate: 'destroyer' };
export const OUR_COL = '#8fd4ff';

const FIT = '#b4c6d8',
  AMBER = '#ffb52e',
  LAMP = '#fff0c8',
  PORT = '#ff2f4a',
  STAR = '#2aff88',
  FOAM = '#dff6ff';
/** a section of a hull: [along at the deck, along at the water, half width at the deck, at the water, height of the deck] */
type Station = [number, number, number, number, number];
/** a cabin: from z0 to z1, w to each side, y0 up to y1, its back and front leaning in and its sides too */
interface House { z0: number; z1: number; w: number; y0: number; y1: number; rb?: number; rf?: number; tp?: number }
type Sides = Parameters<Solid['block']>[6];

export function drawBoat(m: Solid, k: BoatKind, col: string, fine: 0 | 1 | 2, t: number, side: 'civ' | 'foe' | 'ours' = 'civ', sea: Solid = m, dip = -99, bare = false) {
  const trim = pale(col, 0.38),
    fit = side === 'civ' ? (/^#ff[8-d]/i.test(col) ? '#9fe6ff' : AMBER) : FIT,
    warn = side === 'ours' ? '#ffffff' : '#ffd23d',
    glass = side === 'foe' ? '#ff4a5e' : side === 'ours' ? '#ffb52e' : '#9ff4ff',
    now = S.calm ? 0.7 : t,
    foam = (p: V3[][], lw = 1.2, a = 0.7, bias = 0.4) => sea.lines(p, FOAM, lw, a, bias),
    sw = (speed: number, amp: number, off = 0) => Math.sin(now * speed + off) * amp;

  /* ---------- the parts they're made of ---------- */
  const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, c: string, o: Look = {}, d: Sides = {}) =>
      m.box([x - sx / 2, x + sx / 2, z - sz / 2, z + sz / 2], y - sy / 2, y + sy / 2, c, { dark: 0.1, lit: 0.32, lw: 0.8, bias: 1.4, ...o }, d),
    rod = (a: V3, b: V3, r: number, c: string, n = 6, o: Look = {}) => m.tube(a, b, r, r, n, c, { lit: 0.42, lw: 0.7, bias: 1.6, ...o }),
    lines = (p: V3[][], c: string, lw = 1, a = 0.9, bias = 2) => m.lines(p, c, lw, a, bias),
    both = (f: (s: number) => void) => (f(-1), f(1)),
    /** the hull: flared sides with a rubbing strake and a boot line at the water, a deck, and a flat stern */
    hull = (st: Station[], draft: number, o: { deck?: string; det?: Det; top?: (i: number) => Det | undefined; open?: boolean; dark?: number } = {}) => {
      const mid = (i: number): V3 => [0, st[i][4] * 0.4, (st[i][0] + st[Math.min(i + 1, st.length - 1)][0]) / 2];
      for (let i = 0; i + 1 < st.length; i++) {
        const [za, wa, da, fa, ha] = st[i],
          [zb, wb, db, fb, hb] = st[i + 1];
        both((s) =>
          m.face([[s * fa, -draft, wa], [s * fb, -draft, wb], [s * db, hb, zb], [s * da, ha, za]], mid(i), col, {
            dark: o.dark ?? 0.08,
            lit: 0.34,
            det: fine ? (q) => [[q(0, 0.88), q(1, 0.88)], [q(0, draft / (ha + draft) + 0.1), q(1, draft / (hb + draft) + 0.1)], ...(o.det?.(q) ?? [])] : undefined,
          }),
        );
        if (!o.open) m.face([[-da, ha, za], [da, ha, za], [db, hb, zb], [-db, hb, zb]], [0, 0, za], o.deck ?? trim, { dark: 0.07, lit: 0.16, lw: 0.8, det: fine ? o.top?.(i) : undefined });
      }
      const [z, w, d, f, h] = st[0];
      m.face([[-f, -draft, w], [f, -draft, w], [d, h, z], [-d, h, z]], [0, 0, Math.max(z, w) + 1], col, { dark: 0.09, lit: 0.3, det: fine ? louvres(0.08, 0.92, 0.3, 0.9, 0) : undefined });
    },
    /** how wide the deck is, and how high, at z */
    at = (st: Station[], z: number): [number, number] => {
      let i = 0;
      while (i + 2 < st.length && st[i + 1][0] < z) i++;
      const u = Math.max(0, Math.min(1, (z - st[i][0]) / (st[i + 1][0] - st[i][0])));
      return [st[i][2] + (st[i + 1][2] - st[i][2]) * u, st[i][4] + (st[i + 1][4] - st[i][4]) * u];
    },
    /** how far out the hull's side is at this height and place along it */
    skin = (st: Station[], draft: number, y: number, z: number) => {
      const p = st.map(([zd, zw, d, f, h]) => { const v = (y + draft) / (h + draft); return [zw + (zd - zw) * v, f + (d - f) * v]; });
      let i = 0;
      while (i + 2 < p.length && p[i + 1][0] < z) i++;
      return p[i][1] + ((p[i + 1][1] - p[i][1]) * (z - p[i][0])) / (p[i + 1][0] - p[i][0]);
    },
    /** guard rails round the deck edge: posts and two wires */
    rails = (st: Station[], z0: number, z1: number, n: number, h = 1, inset = 0.12) => {
      if (fine < 2) return;
      both((s) => {
        const p = Array.from({ length: n + 1 }, (_, i): V3 => {
          const z = z0 + ((z1 - z0) * i) / n,
            [w, y] = at(st, z);
          return [s * Math.max(0.03, w - inset), y, z];
        });
        lines([p.map((q): V3 => [q[0], q[1] + h, q[2]]), p.map((q): V3 => [q[0], q[1] + h * 0.55, q[2]]), ...p.map((q): V3[] => [q, [q[0], q[1] + h, q[2]]])], fit, 0.8, 0.75);
      });
    },
    house = (h: House, c: string, d: Sides = {}, o: Look = {}) => {
      const w1 = h.w * (h.tp ?? 0.9);
      m.block([-h.w, h.w, h.z0, h.z1], h.y0, [-w1, w1, h.z0 + (h.rb ?? 0), h.z1 - (h.rf ?? 0)], h.y1, c, { dark: 0.1, lit: 0.36, bias: 0.8, ...o }, fine ? d : {});
    },
    /** glass round a cabin, between heights v0 and v1 (0 at its foot, 1 at its roof): across the front in n panes, and down the sides from u0 to u1 in ns */
    glaze = (h: House, v0: number, v1: number, n: number, ns = 0, u0 = 0.1, u1 = 0.95, c = glass) => {
      const W = (v: number) => h.w * (1 + ((h.tp ?? 0.9) - 1) * v) + 0.03,
        Y = (v: number) => h.y0 + (h.y1 - h.y0) * v,
        F = (v: number) => h.z1 - (h.rf ?? 0) * v + 0.03,
        A = (v: number) => h.z0 + (h.rb ?? 0) * v,
        look: Look = { dark: 0.22, lit: 0.34, lw: 0.8, bias: 1.7 },
        split = (k: number): Det => seams(...Array.from({ length: k - 1 }, (_, i) => (i + 1) / k));
      m.face([[-W(v0) * 0.94, Y(v0), F(v0)], [W(v0) * 0.94, Y(v0), F(v0)], [W(v1) * 0.94, Y(v1), F(v1)], [-W(v1) * 0.94, Y(v1), F(v1)]], [0, h.y0, (h.z0 + h.z1) / 2], c, { ...look, dw: 0.8, det: split(n) });
      if (ns)
        both((s) => {
          const z = (u: number, v: number) => A(v) + (F(v) - A(v)) * u;
          m.face([[s * W(v0), Y(v0), z(u0, v0)], [s * W(v0), Y(v0), z(u1, v0)], [s * W(v1), Y(v1), z(u1, v1)], [s * W(v1), Y(v1), z(u0, v1)]], [0, Y(v0), (h.z0 + h.z1) / 2], c, { ...look, dw: 0.8, det: split(ns) });
        });
    },
    /** a row of lit windows along both sides */
    ports = (x: number, y: number, z0: number, z1: number, h: number, n: number, c = LAMP) => {
      if (fine) both((s) => m.face([[s * x, y, z0], [s * x, y, z1], [s * x, y + h, z1], [s * x, y + h, z0]], [0, y, (z0 + z1) / 2], c, { dark: 0.42, lit: 0.1, lw: 0.6, edge: shade(c, 0.55), dw: 1.4, bias: 1.2, det: seams(...Array.from({ length: n - 1 }, (_, i) => (i + 1) / n)) }));
    },
    mast = (x: number, y: number, z: number, h: number, w = h * 0.5) => {
      m.tube([x, y, z], [x, y + h, z - h * 0.06], h * 0.045, h * 0.02, 6, fit, { lit: 0.42, lw: 0.7, bias: 1.6 });
      if (fine) lines([[[x - w / 2, y + h * 0.62, z], [x + w / 2, y + h * 0.62, z]], [[x - w * 0.3, y + h * 0.82, z], [x + w * 0.3, y + h * 0.82, z]], ...[-0.5, -0.25, 0.25, 0.5].map((q): V3[] => [[x + w * q, y + h * 0.62, z], [x + w * q, y + h * (Math.abs(q) > 0.3 ? 1.08 : 0.8), z]])], trim, 1, 0.9);
      m.glow([x, y + h, z - h * 0.06], 0.7, PORT, now % 1.6 < 0.8 ? 0.9 : 0.25, 1);
    },
    /** a bar turning on a post */
    radar = (x: number, y: number, z: number, w: number, off = 0) => {
      const r = m.sub((p) => { const q = rotY(p, now * 2.4 + off); return [q[0] + x, q[1] + y, q[2] + z]; });
      rod([x, y - w * 0.3, z], [x, y, z], w * 0.07, fit);
      r.box([-w / 2, w / 2, -w * 0.07, w * 0.07], 0, w * 0.14, warn, { bias: 2, lw: 0.8 }, { front: seams(0.2, 0.4, 0.6, 0.8), back: seams(0.2, 0.4, 0.6, 0.8) });
    },
    /** its own frame, turned to yaw and s times the size */
    turn = (x: number, y: number, z: number, yaw: number, s = 1) => m.sub((p) => { const q = rotY([p[0] * s, p[1] * s, p[2] * s], yaw); return [q[0] + x, q[1] + y, q[2] + z]; }),
    /** a gun house: a ring, a faceted shell, and its barrels in sleeves */
    turret = (x: number, y: number, z: number, s: number, yaw: number, n = 2, len = 2.6) => {
      const g = turn(x, y, z, yaw, s);
      g.tube([0, 0, 0], [0, 0.22, 0], 0.78, 0.72, 10, fit, { lit: 0.4, bias: 1.4, lw: 0.8 });
      g.block([-0.68, 0.68, -0.85, 0.9], 0.2, [-0.44, 0.44, -0.55, 0.35], 1, col, { lit: 0.42, bias: 1.8 }, fine ? { left: seams(0.4), right: seams(0.4), back: louvres(0.15, 0.85, 0.2, 0.8, 3), top: louvres(0.2, 0.8, 0.2, 0.7, 0) } : {});
      for (let i = 0; i < n; i++) {
        const bx = (i - (n - 1) / 2) * 0.42;
        g.tube([bx, 0.56, 0.6], [bx, 0.6, 0.6 + len * 0.42], 0.13, 0.11, 7, trim, { lit: 0.46, bias: 2, lw: 0.7, det: seams(0.5) });
        g.tube([bx, 0.6, 0.6 + len * 0.42], [bx, 0.64, 0.6 + len], 0.065, 0.065, 6, fit, { lit: 0.5, bias: 2.1, lw: 0.7 });
        if (fine) g.tube([bx, 0.635, 0.5 + len], [bx, 0.64, 0.66 + len], 0.11, 0.11, 6, warn, { lit: 0.5, bias: 2.2, lw: 0.7 });
      }
      if (fine > 1) g.box([0.44, 0.62, -0.2, 0.25], 0.72, 1.05, fit, { bias: 2 });
    },
    /** a six-barrelled gun on a tripod, with a shield and an ammunition drum */
    gatling = (x: number, y: number, z: number, s: number, yaw: number) => {
      const g = turn(x, y, z, yaw, s),
        spin = now * 14;
      if (fine)
        for (const a of [0.5, 2.6, 4.7]) rod([x + Math.cos(a) * 0.72 * s, y, z + Math.sin(a) * 0.72 * s], [x, y + 0.82 * s, z], 0.06 * s, fit);
      m.tube([x, y + 0.66 * s, z], [x, y + 0.92 * s, z], 0.3 * s, 0.26 * s, 8, warn, { lit: 0.4, bias: 1.8, lw: 0.7 });
      g.box([-0.32, 0.32, -0.7, 0.5], 0.9, 1.42, col, { lit: 0.42, bias: 2 }, fine ? { left: louvres(0.15, 0.85, 0.2, 0.8, 4), right: louvres(0.15, 0.85, 0.2, 0.8, 4), back: seams(0.5) } : {});
      both((e) => g.face([[e * 0.2, 0.62, 0.62], [e * 1, 0.7, 0.42], [e * 0.86, 1.75, 0.36], [e * 0.2, 1.9, 0.56]], [0, 1, -1], trim, { two: true, lit: 0.4, bias: 2.2, det: louvres(0.14, 0.86, 0.12, 0.88, 1) }));
      if (fine) g.tube([-0.36, 1.1, -0.15], [-0.82, 1.1, -0.15], 0.34, 0.34, 9, warn, { lit: 0.38, bias: 2.1, lw: 0.7 });
      for (let i = 0; i < 6; i++) {
        const a = spin + (i * Math.PI) / 3,
          p = (q: number): V3 => [Math.cos(a) * 0.15, 1.18 + Math.sin(a) * 0.15, q];
        g.tube(p(0.5), p(2.2), 0.05, 0.05, 5, fit, { lit: 0.5, lw: 0.6, bias: 2.3 });
      }
      for (const q of [1.2, 2.05]) g.tube([0, 1.18, q], [0, 1.18, q + 0.1], 0.25, 0.25, 9, warn, { lit: 0.45, lw: 0.7, bias: 2.4 });
    },
    /** a box of missiles: c across and r high, their noses showing */
    pod = (x: number, y: number, z: number, s: number, yaw: number, c = 3, r = 2) => {
      const g = turn(x, y, z, yaw, s),
        w = 0.24 * c + 0.1,
        h = 0.46 * r;
      g.tube([0, 0, 0], [0, 0.5, 0], 0.5, 0.36, 8, fit, { lit: 0.4, bias: 1.6, lw: 0.8 });
      const tip = (py: number, pz: number): [number, number] => [0.5 + py + pz * 0.26, pz - py * 0.26],
        P = (px: number, py: number, pz: number): V3 => { const [a, b] = tip(py, pz); return [px, a, b]; },
        cen = P(0, h / 2, 0),
        f = (p: V3[], det?: Det, cc = col) => g.face(p, cen, cc, { lit: 0.42, bias: 2, lw: 0.9, det: fine ? det : undefined });
      f([P(-w, 0, 0.95), P(w, 0, 0.95), P(w, h, 0.95), P(-w, h, 0.95)], (q) => [...Array.from({ length: c - 1 }, (_, i) => [q((i + 1) / c, 0), q((i + 1) / c, 1)]), ...Array.from({ length: r - 1 }, (_, i) => [q(0, (i + 1) / r), q(1, (i + 1) / r)])]);
      f([P(-w, 0, -0.85), P(w, 0, -0.85), P(w, h, -0.85), P(-w, h, -0.85)], louvres(0.1, 0.9, 0.15, 0.85, 3));
      both((e) => f([P(e * w, 0, -0.85), P(e * w, 0, 0.95), P(e * w, h, 0.95), P(e * w, h, -0.85)], dets(seams(0.3, 0.7), louvres(0.36, 0.64, 0.25, 0.75, 2))));
      f([P(-w, h, -0.85), P(w, h, -0.85), P(w, h, 0.95), P(-w, h, 0.95)], seams(0.5));
      f([P(-w, 0, -0.85), P(w, 0, -0.85), P(w, 0, 0.95), P(-w, 0, 0.95)]);
      for (let i = 0; i < c; i++)
        for (let j = 0; j < r; j++) {
          const px = ((i + 0.5) / c - 0.5) * 2 * w,
            py = ((j + 0.5) / r) * h;
          g.tube(P(px, py, 0.9), P(px, py, 1.3), 0.14, 0.02, 6, warn, { dark: 0.3, lit: 0.4, lw: 0.6, bias: 2.4 });
        }
    },
    /** hatches over upright missile tubes, let into the deck */
    cells = (x: number, y: number, z: number, w: number, l: number, nx: number, nz: number) =>
      box(x, y + 0.12, z, w, 0.24, l, trim, { dark: 0.14 }, fine ? { top: (q) => Array.from({ length: nx * nz }, (_, i) => { const a = (i % nx) / nx, b = Math.floor(i / nx) / nz, u = 0.12 / nx, v = 0.12 / nz; return [q(a + u, b + v), q(a + 1 / nx - u, b + v), q(a + 1 / nx - u, b + 1 / nz - v), q(a + u, b + 1 / nz - v), q(a + u, b + v), q(a + 1 / nx - u, b + 1 / nz - v)]; }) } : {}),
    /** a bank of slats on both flanks */
    vents = (x: number, y: number, z: number, h: number, l: number, n = 5) => fine && both((s) => box(s * x, y, z, 0.14, h, l, fit, { bias: 1.8 }, { left: louvres(0.04, 0.96, 0.08, 0.92, n), right: louvres(0.04, 0.96, 0.08, 0.92, n) })),
    /** a pipe through these points, with clamps */
    pipe = (p: V3[], r: number, c = fit) => {
      if (fine < 2) return;
      p.slice(1).forEach((q, i) => rod(p[i], q, r, c));
      p.slice(1, -1).forEach((q) => m.tube([q[0], q[1], q[2] - r * 1.4], [q[0], q[1], q[2] + r * 1.4], r * 1.7, r * 1.7, 7, trim, { lit: 0.4, lw: 0.7, bias: 1.8 }));
    },
    /** its name, or its number, along both sides */
    name = (txt: string, x: number | [Station[], number], y: number, z: number, h: number, c: string, lw = 1.3) => {
      /* (on a hull it follows the plating, however that curves and leans) */
      const out = (py: number, pz: number) => (typeof x === 'number' ? x : skin(x[0], x[1], py, pz)) + h * 0.05;
      if (fine) both((s) => m.sees([s * out(y, z), y, z], [s, 0, 0]) && lines(words(txt, [0, y, z], [0, 0, s], h).map((l) => l.map((p): V3 => [s * out(p[1], p[2]), p[1], p[2]])), c, lw, 1, 2.6));
    },
    nav = (x: number, y: number, z: number, r = 0.6) => {
      m.glow([-x, y, z], r, PORT, 0.9, 1.5);
      m.glow([x, y, z], r, STAR, 0.9, 1.5);
    },
    cleats = (st: Station[], zs: number[], s = 1) => {
      if (fine > 1) both((e) => zs.forEach((z) => { const [w, y] = at(st, z); lines([[[e * (w - 0.2 * s), y + 0.16 * s, z - 0.2 * s], [e * (w - 0.2 * s), y + 0.16 * s, z + 0.2 * s]], [[e * (w - 0.2 * s), y, z], [e * (w - 0.2 * s), y + 0.16 * s, z]]], fit, 1.6); }));
    },
    /** the anchor in its pipe on each bow */
    anchor = (x: number, y: number, z: number, s: number) => fine > 1 && both((e) => lines([Array.from({ length: 9 }, (_, i): V3 => [e * x, y + Math.sin((i / 8) * 6.283) * s * 0.4, z + Math.cos((i / 8) * 6.283) * s * 0.4]), [[e * x, y, z], [e * (x + 0.05), y - s, z]], [[e * x, y - s * 0.6, z - s * 0.45], [e * x, y - s, z], [e * x, y - s * 0.6, z + s * 0.45]]], fit, 1.6)),
    /** life rafts in drums along the rail */
    rafts = (x: number, y: number, zs: number[], r = 0.35) => fine > 1 && both((e) => zs.forEach((z) => m.tube([e * x, y + r, z - r * 1.7], [e * x, y + r, z + r * 1.7], r, r, 8, pale(col, 0.7), { lit: 0.4, lw: 0.7, bias: 1.8, det: seams(0.5) }))),
    /** a funnel, raked back, with bands and hot uptakes */
    funnel = (x: number, y: number, z: number, w: number, l: number, h: number, c = trim) => {
      m.block([x - w / 2, x + w / 2, z - l / 2, z + l / 2], y, [x - w * 0.38, x + w * 0.38, z - l * 0.55, z + l * 0.28], y + h, c, { lit: 0.38, bias: 1.4 }, fine ? { left: dets(louvres(0.15, 0.85, 0.12, 0.5, 5), piping(0.75)), right: dets(louvres(0.15, 0.85, 0.12, 0.5, 5), piping(0.75)), top: louvres(0.12, 0.88, 0.12, 0.88, 3) } : {});
      m.glow([x, y + h, z - l * 0.14], w * 0.7, '#ff8a3d', 0.45, 1);
    },
    /** a screw or a water jet pushing it along */
    jet = (x: number, y: number, z: number, r: number) => {
      m.tube([x, y, z], [x, y, z - r * 2], r, r * 0.82, 9, fit, { lit: 0.4, lw: 0.8, bias: 1.5 });
      m.glow([x, y, z - r * 2.3], r * 2.2, '#bfeaff', 0.6, 1);
    },
    /** white water: a wave curling off each side of the bow, and the churned wake behind */
    wake = (bow: number, stern: number, w: number, k2 = 1) => {
      const l = bow - stern,
        n = fine > 1 ? 12 : 6,
        q = (i: number) => Math.sin(i * 2.1 - now * 7) * w * 0.05;
      both((s) => {
        foam([Array.from({ length: n + 1 }, (_, i): V3 => { const u = i / n; return [s * (w * 0.12 + u * w * (1.5 * k2) + q(i)), 0.1 + (1 - u) * w * 0.1, bow - u * l * 0.9]; }), Array.from({ length: n }, (_, i): V3 => { const u = i / n; return [s * (w * 0.16 + u * w * (1.15 * k2) + q(i + 3)), 0.08 + (1 - u) * w * 0.05, bow - l * 0.04 - u * l * 0.7]; })], 1.4, 0.8, 0.5);
        foam([Array.from({ length: n + 1 }, (_, i): V3 => [s * (w * 0.5 + (i / n) * w * 0.7) + q(i * 1.7), 0.06, stern - (i / n) * l * 0.55])], 1.2, 0.6, 0.3);
      });
      if (fine) foam(Array.from({ length: 7 }, (_, i): V3[] => { const z = stern - ((i + ((now * 1.6) % 1)) / 7) * l * 0.5, e = w * (0.35 + i * 0.07); return [[-e, 0.05, z], [-e * 0.3, 0.12, z + w * 0.12], [e * 0.3, 0.05, z - w * 0.06], [e, 0.1, z + w * 0.08]]; }), 1, 0.5, 0.3);
    };

  /* ---------- each of them ---------- */
  const DRAW: Record<BoatKind, () => void> = {
    speedboat() {
      const H: Station[] = [[-4.1, -4, 1.25, 1.05, 0.95], [-2.4, -2.4, 1.38, 1.12, 0.95], [0.7, 0.6, 1.32, 0.95, 1.08], [2.9, 2.3, 0.86, 0.42, 1.26], [4.7, 3.6, 0, 0, 1.42]];
      hull(H, 0.3, { top: (i) => (i > 1 ? seams(0.5) : undefined) });
      /* the cockpit let into the deck, with two bucket seats and a bench */
      box(0, 1.02, -1.5, 2.1, 0.1, 3, '#23384c', { bias: 0.6 }, { top: louvres(0.05, 0.95, 0.04, 0.96, 6) });
      both((s) => {
        box(s * 0.52, 1.22, -0.75, 0.62, 0.3, 0.62, fit);
        m.block([s * 0.52 - 0.31, s * 0.52 + 0.31, -1.12, -0.95], 1.3, [s * 0.52 - 0.27, s * 0.52 + 0.27, -1.3, -1.15], 1.95, fit, { bias: 1.5 }, { front: seams(0.33, 0.66), back: seams(0.33, 0.66) });
        /* the windscreen, wrapped round */
        m.face([[0, 1.12, 0.95], [s * 0.95, 1.12, 0.6], [s * 0.86, 1.72, 0.1], [0, 1.78, 0.36]], [0, 1, -2], glass, { dark: 0.16, lit: 0.34, two: true, bias: 1.8 });
        m.face([[s * 0.95, 1.12, 0.6], [s * 1.12, 1.1, -0.6], [s * 1.02, 1.5, -0.6], [s * 0.86, 1.72, 0.1]], [0, 1, -0.5], glass, { dark: 0.16, lit: 0.34, two: true, bias: 1.8 });
        rod([s * 1.12, 1.05, -2.35], [s * 0.92, 2.35, -2.6], 0.06, fit);
        /* twin outboards: a cowling, a leg and a screw */
        m.block([s * 0.5 - 0.27, s * 0.5 + 0.27, -4.75, -4.05], 0.95, [s * 0.5 - 0.2, s * 0.5 + 0.2, -4.65, -4.2], 1.72, trim, { lit: 0.42, bias: 1.8 }, { back: louvres(0.15, 0.85, 0.25, 0.8, 4), left: louvres(0.15, 0.85, 0.2, 0.75, 3), right: louvres(0.15, 0.85, 0.2, 0.75, 3) });
        box(s * 0.5, 0.35, -4.4, 0.2, 1.2, 0.36, fit);
        pipe([[s * 0.4, 1.05, -3.3], [s * 0.45, 1.3, -3.7], [s * 0.5, 1.2, -4.1]], 0.04);
        /* a stripe, swept up toward the bow */
        lines([[[s * 1.3, 0.55, -3.9], [s * 1.32, 0.62, 0.6], [s * 0.72, 0.92, 2.8]], [[s * 1.29, 0.42, -3.9], [s * 1.28, 0.48, 0.6], [s * 0.66, 0.78, 2.75]]], fit, 1.5, 0.95, 2.6);
      });
      rod([-0.92, 2.35, -2.6], [0.92, 2.35, -2.6], 0.06, fit);
      box(0, 1.16, -2.75, 1.9, 0.34, 0.6, fit, {}, { top: seams(0.33, 0.66) });
      m.tube([-0.52, 1.5, -0.02], [-0.52, 1.62, -0.18], 0.17, 0.17, 9, FIT, { lw: 0.8, bias: 2 });
      rails(H, 1.1, 4.4, 5, 0.42);
      cleats(H, [-3.4, 2.5]);
      m.glow([0, 2.5, -2.6], 0.5, '#ffffff', 0.7);
      nav(0.7, 1.35, 3);
      name('VR-07', [H, 0.3], 0.68, -2.2, 0.34, '#ffffff');
      wake(3.6, -4.2, 1.5, 1.5);
    },
    racer() {
      const H: Station[] = [[-6, -5.9, 1.25, 1.05, 0.95], [-3, -3, 1.42, 1.1, 1.02], [1, 0.8, 1.22, 0.75, 1.12], [5, 4, 0.66, 0.3, 1.22], [9, 6.8, 0, 0, 1.3]];
      hull(H, 0.3, { top: (i) => (i > 0 ? seams(0.3, 0.7) : undefined) });
      /* racing stripes the length of the bow, and a flash down each side */
      lines([-0.3, -0.18, 0.18, 0.3].map((x): V3[] => [[x, 1.15, 0.9], [x, 1.25, 5], [x * 0.2, 1.33, 8.4]]), fit, 2, 1, 1.5);
      both((s) => {
        lines([[[s * 1.33, 0.62, -5.8], [s * 1.35, 0.7, -2.6], [s * 1.08, 0.86, 1.6], [s * 0.5, 1.02, 5.6]], [[s * 1.3, 0.46, -5.8], [s * 1.31, 0.52, -2.6], [s * 0.98, 0.7, 1.6], [s * 0.42, 0.9, 5.4]]], fit, 1.6, 1, 2.6);
        /* the canopy's shoulders, scoops, trim tabs and wing struts */
        m.block([s * 0.95 - 0.2, s * 0.95 + 0.2, -4.6, -2.2], 0.98, [s * 0.92 - 0.12, s * 0.92 + 0.12, -4.4, -3], 1.5, col, { bias: 1.4, lit: 0.4 }, { front: louvres(0.1, 0.9, 0.15, 0.85, 3), left: seams(0.4), right: seams(0.4) });
        box(s * 0.9, 0.2, -6.25, 0.6, 0.08, 0.6, trim);
        m.block([s * 1.02 - 0.05, s * 1.02 + 0.05, -5.8, -5.3], 0.98, [s * 1.02 - 0.05, s * 1.02 + 0.05, -6.1, -5.6], 1.85, trim, { bias: 1.8 });
      });
      const cab: House = { z0: -3.6, z1: -0.3, w: 0.74, y0: 1.02, y1: 1.74, rb: 0.9, rf: 1.5, tp: 0.7 };
      house(cab, col);
      glaze(cab, 0.18, 0.92, 2, 3, 0.12, 0.9);
      box(0, 1.9, -5.85, 2.5, 0.08, 0.62, fit, { bias: 2 }, { top: seams(0.25, 0.5, 0.75) });
      box(0, 1.1, -4.9, 1.5, 0.26, 1.6, trim, { bias: 1.2 }, { top: louvres(0.08, 0.92, 0.1, 0.9, 7), back: louvres(0.1, 0.9, 0.2, 0.8, 1) });
      /* three drives, their exhausts glowing */
      for (const x of [-0.7, 0, 0.7]) {
        m.tube([x, 0.62, -5.9], [x, 0.62, -6.6], 0.17, 0.2, 9, FIT, { lit: 0.44, lw: 0.8, bias: 1.8 });
        m.glow([x, 0.62, -6.8], 0.6, '#ff8a3d', 0.8, 1);
        pipe([[x * 0.8, 1.25, -4.6], [x * 0.95, 1.3, -5.3], [x, 0.85, -5.95]], 0.05);
        rod([x, 0.2, -5.95], [x, -0.05, -6.7], 0.08, fit);
      }
      vents(1.38, 0.66, -4.2, 0.3, 1.5, 3);
      cleats(H, [-5.4, 3.5, 6]);
      nav(1.2, 1.18, 0.6);
      name('13', [H, 0.3], 0.72, 3.2, 0.5, '#ffffff', 1.8);
      wake(6.6, -6.2, 1.4, 2);
    },
    coastguard() {
      const H: Station[] = [[-11.5, -11.3, 2.7, 2.3, 1.9], [-6, -6, 3, 2.6, 1.9], [2, 2, 2.95, 2.3, 2.1], [7.4, 6.6, 1.95, 1.1, 2.7], [12.2, 10, 0, 0, 3.3]];
      hull(H, 0.8, { top: (i) => (i < 2 ? louvres(0.06, 0.94, 0.05, 0.95, 5) : seams(0.5)) });
      /* the slanted red and blue stripe every coast guard wears */
      both((s) => {
        const w = (z: number, v: number) => { const [d] = at(H, z); return s * (d - (1 - v) * 0.32 + 0.05); },
          bar = (z: number, l: number, c: string) => m.face([[w(z, 0), -0.1, z], [w(z + l, 0), -0.1, z + l], [w(z + l - 1.3, 1), 2.05, z + l - 1.3], [w(z - 1.3, 1), 2.05, z - 1.3]], [0, 1, z], c, { dark: 0.7, lit: 0.25, lw: 0.5, bias: 1.8 });
        bar(4.4, 1.5, '#ff3b4e');
        bar(3.7, 0.4, '#3d7bff');
        lines([Array.from({ length: 11 }, (_, i): V3 => [s * 2.28, 3.3 + Math.sin((i / 10) * 6.283) * 0.42, -4.4 + Math.cos((i / 10) * 6.283) * 0.42]), Array.from({ length: 11 }, (_, i): V3 => [s * 2.28, 3.3 + Math.sin((i / 10) * 6.283) * 0.26, -4.4 + Math.cos((i / 10) * 6.283) * 0.26])], '#ff8a3d', 2.4, 1, 2.6);
      });
      const low: House = { z0: -6.2, z1: 4.4, w: 2.2, y0: 1.95, y1: 4.2, rf: 1.1, tp: 0.94 },
        top: House = { z0: -2.6, z1: 2.9, w: 1.9, y0: 4.2, y1: 6, rf: 0.7, rb: 0.3, tp: 0.86 };
      house(low, trim, { left: seams(0.2, 0.36), right: seams(0.2, 0.36), back: dets(seams(0.5), louvres(0.58, 0.9, 0.1, 0.8, 0)), top: seams(0.3) });
      house(top, col, { back: louvres(0.15, 0.85, 0.2, 0.7, 4) });
      glaze(top, 0.3, 0.84, 5, 5, 0.18, 0.96);
      ports(2.16, 3, -0.6, 3, 0.55, 5, glass);
      /* red and blue lights, flashing by turns: slowly enough to be safe to look at */
      const on = now % 1.6 < 0.8;
      box(-0.55, 6.2, 1, 0.9, 0.3, 0.45, PORT, { dark: on ? 0.8 : 0.2 });
      box(0.55, 6.2, 1, 0.9, 0.3, 0.45, '#3d8bff', { dark: on ? 0.2 : 0.8 });
      m.glow([on ? -0.55 : 0.55, 6.4, 1], 1.3, on ? PORT : '#3d8bff', 0.8, 2);
      mast(0, 6, -1.4, 4.6);
      radar(0, 7.6, -0.4, 1.9);
      /* a water cannon on the bow, a rescue launch on its cradle, and a crane to swing it out */
      m.tube([0, 2.7, 6.6], [0, 3.3, 6.6], 0.42, 0.34, 8, fit);
      const g = turn(0, 3.4, 6.6, sw(0.6, 0.5));
      g.tube([0, 0, -0.3], [0, 0.5, 1.7], 0.2, 0.13, 8, fit, { lit: 0.44, bias: 2 });
      m.block([-0.85, 0.85, -10.8, -7.2], 2.3, [-1.15, 1.15, -10.9, -6.6], 3.1, '#ff8a3d', { bias: 1.4, lit: 0.4 }, { left: piping(0.6), right: piping(0.6), top: louvres(0.12, 0.88, 0.05, 0.85, 3) });
      rod([1.9, 1.9, -6.8], [1.9, 5, -6.8], 0.18, fit, 8);
      rod([1.9, 5, -6.8], [0.2, 5.5, -9.4], 0.13, fit);
      lines([[[0.2, 5.5, -9.4], [0.2, 3.1, -9.4]]], fit, 1);
      vents(2.24, 2.6, -5.2, 0.7, 1.7);
      rafts(2, 4.25, [-4.6, -3.4]);
      rails(H, -11.2, 11, 13);
      cleats(H, [-10, -2, 7.5], 1.5);
      anchor(1.62, 1.9, 8.6, 0.8);
      nav(1.85, 5.6, 1.6, 0.8);
      name('RESCUE', [H, 0.8], 1.1, -3.2, 0.95, '#ff5a6e', 2.2);
      wake(9.8, -11.5, 3);
    },
    tug() {
      const H: Station[] = [[-9.6, -9.2, 3, 2.7, 1.7], [-6, -6, 3.5, 3.2, 1.7], [2, 2, 3.6, 3.2, 2.2], [7, 6.4, 2.7, 2, 3], [9.8, 8.6, 1.1, 0.7, 3.4], [10.2, 9, 0, 0, 3.5]];
      hull(H, 0.9, { top: (i) => (i < 2 ? louvres(0.06, 0.94, 0.05, 0.95, 5) : undefined) });
      const low: House = { z0: -2.6, z1: 5, w: 2.35, y0: 2.1, y1: 4.5, rf: 0.5, tp: 0.96 },
        top: House = { z0: -0.4, z1: 4.1, w: 1.85, y0: 4.5, y1: 6.9, rf: -0.25, tp: 1.03 };
      house(low, trim, { left: dets(seams(0.18, 0.3), piping(0.12)), right: dets(seams(0.18, 0.3), piping(0.12)), back: seams(0.36, 0.64) });
      house(top, col);
      glaze(top, 0.36, 0.84, 5, 4, 0.06, 0.96);
      ports(2.34, 3.2, 1, 4, 0.6, 3);
      box(0, 7, 1.8, 4.2, 0.2, 5, trim, { bias: 1.8 }, { top: seams(0.5) });
      both((s) => {
        /* stacks with a band, tyres for fenders on chains, and pushing knees at the bow */
        m.tube([s * 1.55, 3.6, -3.2], [s * 1.55, 7.8, -3.6], 0.5, 0.42, 9, fit, { lit: 0.4, lw: 0.9, bias: 1.6, det: seams(0.5) });
        m.tube([s * 1.55, 6.5, -3.48], [s * 1.55, 7.1, -3.54], 0.52, 0.5, 9, col, { dark: 0.4, lit: 0.4, bias: 1.9 });
        m.glow([s * 1.55, 7.9, -3.6], 0.7, '#ff8a3d', 0.5, 1);
        if (fine)
          for (const z of [-7.4, -4.9, -2.4, 0.1, 2.6, 5]) {
            const [w, y] = at(H, z),
              x = s * (w + 0.12),
              ring = (r: number, e: number) => Array.from({ length: 12 }, (_, i): V3 => [x + s * e, y * 0.5 + Math.sin((i / 11) * 6.283) * r, z + Math.cos((i / 11) * 6.283) * r]);
            lines([ring(0.72, 0.1), ring(0.62, 0.26), ring(0.32, 0.26), [[s * w, y, z - 0.5], [x, y * 0.5 + 0.7, z]], [[s * w, y, z + 0.5], [x, y * 0.5 + 0.7, z]]], FIT, 1.5, 0.95, 2.4);
          }
        m.block([s * 1.25 - 0.4, s * 1.25 + 0.4, 7.7, 9.3], 0.2, [s * 1.25 - 0.4, s * 1.25 + 0.4, 8.3, 10.1], 4.3, fit, { bias: 2 }, { front: louvres(0.1, 0.9, 0.04, 0.96, 9) });
        /* a searchlight on each corner of the roof */
        m.tube([s * 1.5, 7.4, 3.6], [s * 1.5, 7.4, 4.1], 0.2, 0.3, 8, FIT, { bias: 2 });
        m.glow([s * 1.5, 7.4, 4.2], 1, LAMP, 0.7, 1.5);
      });
      /* the towing winch and its hook */
      m.tube([-1.1, 2.6, -5.2], [1.1, 2.6, -5.2], 0.72, 0.72, 12, fit, { lit: 0.4, bias: 1.5, det: seams(0.2, 0.4, 0.6, 0.8) });
      both((s) => box(s * 1.25, 2.4, -5.2, 0.2, 1.4, 1.6, trim));
      rod([0, 2.6, -5.9], [0, 2.3, -9.4], 0.09, FIT);
      vents(2.4, 3, -1.4, 0.8, 1.6);
      mast(0, 7.1, 0.6, 4.4, 2.6);
      radar(0, 8.2, 2.2, 1.7);
      rails(H, -9.2, 1.6, 7);
      cleats(H, [-8.4, -3.6, 6.5], 1.8);
      nav(1.95, 6.3, 3.6, 0.8);
      name('TITAN', [H, 0.9], 1.5, 6.5, 0.5, '#ffffff', 1.8);
      wake(8.6, -9.4, 3.4);
    },
    cargo() {
      const H: Station[] = [[-84, -81, 12.5, 10, 13], [-70, -70, 14, 13, 12], [48, 46, 14, 13, 12], [70, 66, 9.5, 5.5, 13.5], [86, 77, 0, 0, 16]];
      hull(H, 5, { det: seams(0.25, 0.5, 0.75), top: () => louvres(0.05, 0.95, 0.05, 0.95, 4) });
      /* containers: stacks of them, each tier its own colour along the outside, corrugated */
      const cols = [col, AMBER, '#ff7f9a', '#6fe0b0', pale(col, 0.5)];
      for (let r = 0; r < 11; r++) {
        const z = -48 + r * 9.6,
          tall = (c: number) => 3 + ((r * 7 + c * 5) % 3);
        for (const c of fine ? [-2, 2] : [])
          for (let h = 0; h < tall(c); h++) {
            const o = cols[(r * 3 + h * 2 + c + 12) % 5],
              cor = (q: (u: number, v: number) => V3) => Array.from({ length: 11 }, (_, i) => [q((i + 1) / 12, 0.1), q((i + 1) / 12, 0.9)]);
            m.box([c * 5.1 - 2.45, c * 5.1 + 2.45, z - 4.4, z + 4.4], 12.6 + h * 2.75, 15.2 + h * 2.75, o, { lit: 0.34, bias: 1, lw: 0.9 }, fine > 1 ? { left: cor, right: cor, front: seams(0.5), back: dets(seams(0.5), louvres(0.1, 0.9, 0.1, 0.9, 0)), top: louvres(0.06, 0.94, 0.04, 0.96, 0) } : {});
          }
        for (const c of fine ? [-1, 0, 1] : [0]) {
          const n = fine ? tall(c) : 4,
            tiers: Det = (q) => [...Array.from({ length: n - 1 }, (_, i) => [q(0, (i + 1) / n), q(1, (i + 1) / n)]), [q(0.5, 0), q(0.5, 1)]];
          m.box(fine ? [c * 5.1 - 2.45, c * 5.1 + 2.45, z - 4.4, z + 4.4] : [-12.6, 12.6, z - 4.4, z + 4.4], 12.6, 12.45 + n * 2.75, cols[(r * 2 + c + 5) % 5], { lit: 0.32, bias: 0.8, lw: 0.9 }, { front: tiers, back: tiers, top: louvres(0.06, 0.94, 0.04, 0.96, 0) });
        }
        /* lashing bridges between the rows */
        if (fine > 1) lines([[[-13, 12, z + 4.8], [-13, 20.5, z + 4.8], [13, 20.5, z + 4.8], [13, 12, z + 4.8]], [[-13, 16.5, z + 4.8], [13, 16.5, z + 4.8]]], FIT, 1, 0.7, 1);
      }
      /* the bridge block at the stern, its wings out over the side */
      const b: House = { z0: -72, z1: -58, w: 11, y0: 12, y1: 34, tp: 0.98 },
        w: House = { z0: -70.5, z1: -58.5, w: 14.6, y0: 34, y1: 38, rf: -0.8, tp: 1 };
      house(b, trim, { left: seams(0.7), right: seams(0.7) });
      house(w, col);
      glaze(w, 0.32, 0.82, 14, 6, 0.4, 0.97);
      for (const y of [15, 19, 23, 27, 31]) {
        ports(11.05 - (y - 12) * 0.01, y, -70, -60, 1.3, 6);
        if (fine) m.face([[-9.5, y, -57.9], [9.5, y, -57.9], [9.5, y + 1.3, -57.9], [-9.5, y + 1.3, -57.9]], [0, y, -65], LAMP, { dark: 0.42, lit: 0.1, lw: 0.6, edge: shade(LAMP, 0.5), dw: 1.4, bias: 1.4, det: seams(0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9) });
      }
      funnel(0, 12, -77, 8, 7, 26, col);
      mast(0, 38, -63, 11, 7);
      radar(0, 43, -60, 6);
      both((s) => {
        /* free-fall lifeboats, and deck cranes folded away */
        m.tube([s * 12.4, 17, -71], [s * 12.4, 17, -62.5], 1.3, 1.1, 8, '#ff8a3d', { dark: 0.3, lit: 0.4, bias: 2, det: seams(0.5) });
        pipe([[s * 13.2, 12.6, -54], [s * 13.3, 12.8, -10], [s * 13.3, 12.8, 30], [s * 12.6, 12.8, 50]], 0.3);
      });
      box(0, 14.8, 68, 6, 2, 6, fit, {}, { top: louvres(0.1, 0.9, 0.1, 0.9, 3) });
      mast(0, 15, 73, 12, 4);
      vents(14, 8.5, -64, 2.6, 9, 6);
      rails(H, 52, 84, 9, 1.4, 0.4);
      anchor(7.6, 8, 70, 2.6);
      nav(14.6, 37, -59, 1.8);
      name('NOSTROMO', [H, 5], 6.6, 6, 5.4, '#ffffff', 2.6);
      wake(77, -82, 14, 0.9);
    },
    tanker() {
      const H: Station[] = [[-90, -87, 13, 10.5, 11], [-74, -74, 15, 14, 9.5], [52, 50, 15, 14, 9.5], [76, 71, 10, 6, 11], [90, 82, 0, 0, 13]];
      hull(H, 6, { deck: pale(col, 0.15), det: seams(0.33, 0.66), top: () => seams(0.17, 0.34, 0.5, 0.66, 0.83) });
      /* three great tanks lying along the deck, each strapped down by hoops and saddles, with a dome on top */
      for (const z of [-34, 2, 38]) {
        m.tube([0, 15, z - 15], [0, 15, z + 15], 8.4, 8.4, fine > 1 ? 18 : 10, trim, { lit: 0.36, bias: 0.8, lw: 0.8 });
        for (const e of [-1, 1]) m.tube([0, 15, z + e * 15], [0, 15, z + e * 17.4], 8.4, 5, fine > 1 ? 18 : 10, trim, { lit: 0.36, bias: 0.8, lw: 0.8 });
        if (fine)
          for (const d of [-11, -3.7, 3.7, 11]) {
            lines([Array.from({ length: 19 }, (_, i): V3 => [Math.cos((i / 18) * 6.283) * 8.65, 15 + Math.sin((i / 18) * 6.283) * 8.65, z + d])], fit, 2.2, 1, 1.4);
            box(0, 9.2, z + d, 15, 2.6, 1.2, fit, { bias: 0.4 }, { front: seams(0.25, 0.5, 0.75), back: seams(0.25, 0.5, 0.75) });
          }
        m.tube([0, 23, z], [0, 25.4, z], 1.7, 1.4, 9, fit, { bias: 1.5 });
        lines([[[0, 25.4, z], [0, 27, z]], [[-1, 26.4, z], [1, 26.4, z]]], AMBER, 1.6);
      }
      /* pipes overhead from tank to tank, a walkway beside them, and the loading arms amidships */
      both((s) => {
        for (const [x, y, r] of [[3.2, 26.4, 0.55], [5.2, 25.6, 0.4]] as const) if (fine) rod([s * x, y, -52], [s * x, y, 56], r, r > 0.5 ? AMBER : fit, 7, { det: seams(0.5) });
        if (fine) for (const z of [-52, -16, 20, 56]) {
          rod([s * 3.2, 9.5, z], [s * 3.2, 26.4, z], 0.5, fit);
          lines([[[s * 1, 26.9, z], [s * 6, 26.9, z]], [[s * 6, 9.5, z], [s * 6, 26.9, z]], [[s * 1, 18, z], [s * 6, 26.9, z]]], fit, 1.4);
        }
        if (fine > 1) lines([[[s * 1, 27.6, -52], [s * 1, 27.6, 56]], [[s * 1, 26.8, -52], [s * 1, 26.8, 56]], ...Array.from({ length: 16 }, (_, i): V3[] => [[s * 1, 26.6, -52 + i * 7.2], [s * 1, 27.6, -52 + i * 7.2]])], AMBER, 1, 0.8);
        rod([s * 9, 9.5, -56], [s * 12, 18, -56], 0.7, AMBER, 8);
        rod([s * 12, 18, -56], [s * 14.6, 11.5, -56], 0.5, AMBER, 8);
        m.tube([s * 13.2, 14, -84], [s * 13.2, 14, -76], 1.4, 1.2, 8, '#ff8a3d', { dark: 0.3, lit: 0.4, bias: 2, det: seams(0.5) });
      });
      const b: House = { z0: -84, z1: -66, w: 12, y0: 9.5, y1: 28, tp: 0.98 },
        w: House = { z0: -81, z1: -66.5, w: 15.6, y0: 28, y1: 32.5, rf: -0.9, tp: 1 };
      house(b, trim);
      house(w, col);
      glaze(w, 0.32, 0.82, 14, 6, 0.4, 0.97);
      for (const y of [12, 16, 20, 24]) {
        ports(12.05, y, -82, -68, 1.4, 7);
        if (fine) m.face([[-10.5, y, -65.9], [10.5, y, -65.9], [10.5, y + 1.4, -65.9], [-10.5, y + 1.4, -65.9]], [0, y, -70], LAMP, { dark: 0.42, lit: 0.1, lw: 0.6, edge: shade(LAMP, 0.5), dw: 1.4, bias: 1.4, det: seams(0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9) });
      }
      funnel(0, 28, -79.5, 8, 6, 13, col);
      mast(0, 32.5, -70, 11, 7);
      radar(0, 38, -67.5, 6);
      mast(0, 12, 78, 12, 4);
      vents(14.6, 6, -70, 2.4, 9, 6);
      rails(H, 54, 88, 9, 1.4, 0.4);
      anchor(8.2, 6.6, 75, 2.6);
      nav(15.6, 31, -67, 1.8);
      name('FLAMMABLE', [H, 6], 5.2, 0, 4.4, AMBER, 2.4);
      wake(82, -88, 15, 0.9);
    },
    cruise() {
      const H: Station[] = [[-92, -88, 13, 10.5, 15], [-78, -78, 15.5, 14, 14], [44, 42, 15.5, 13.5, 14], [74, 66, 10, 5, 16], [98, 84, 0, 0, 19]];
      hull(H, 5, { det: undefined, top: () => louvres(0.05, 0.95, 0.05, 0.95, 5) });
      for (const y of [5, 9]) ports(15.1, y, -74, 40, 1.1, 38);
      /* the decks, each a little shorter than the one below, cabin windows and balconies all the way along */
      for (let d = 0; d < 7; d++) {
        const z0 = -80 + d * 3.4,
          z1 = 54 - d * 5,
          w = 14.6 - d * 0.35,
          y = 14 + d * 3.5;
        house({ z0, z1, w, y0: y, y1: y + 3.5, rf: 3.4, rb: 0.8, tp: 0.985 }, d % 2 ? trim : col, { back: louvres(0.06, 0.94, 0.2, 0.7, 1) }, { lw: 0.8, bias: 0.5 + d * 1.2 });
        ports(w + 0.05, y + 1, z0 + 5, z1 - 6, 1.5, Math.round((z1 - z0) / 3.2), d === 2 ? '#9ff4ff' : LAMP);
        if (fine > 1) both((s) => lines([[[s * (w + 0.9), y + 0.9, z0 + 4], [s * (w + 0.9), y + 0.9, z1 - 5]]], fit, 0.9, 0.7, 1.5));
        /* a curved run of glass at the front of each */
        if (fine) m.face([[-w * 0.86, y + 0.8, z1 - 0.7], [w * 0.86, y + 0.8, z1 - 0.7], [w * 0.84, y + 2.6, z1 - 2.45], [-w * 0.84, y + 2.6, z1 - 2.45]], [0, y, z1 - 20], glass, { dark: 0.24, lit: 0.34, lw: 0.7, dw: 0.8, bias: 1.4, det: seams(0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9) });
      }
      /* the bridge, its wings out over the water; the pool deck, a slide and two raked funnels */
      const b: House = { z0: 6, z1: 18, w: 18, y0: 38.5, y1: 42.4, rf: -0.8, tp: 1 };
      house(b, col);
      glaze(b, 0.26, 0.82, 16, 4, 0.3, 0.97);
      box(0, 38.9, -36, 13, 0.5, 20, fit, { bias: 1.6 });
      m.face([[-5.6, 39.25, -45], [5.6, 39.25, -45], [5.6, 39.25, -27], [-5.6, 39.25, -27]], [0, 30, -36], '#2fd8ff', { dark: 0.6, lit: 0.2, bias: 2, det: seams(0.2, 0.4, 0.6, 0.8) });
      if (fine > 1) lines([Array.from({ length: 26 }, (_, i): V3 => [-9 + Math.cos(i * 0.6) * 2.6, 39 + i * 0.36, -22 + Math.sin(i * 0.6) * 2.6])], '#ff9ad2', 3.4, 1, 2);
      for (const z of [-54, -10]) funnel(0, 38.4, z, 9, 12, 15, AMBER);
      mast(0, 42.4, 11, 13, 8);
      radar(0, 48.5, 13.5, 6);
      radar(0, 55, -10, 4, 2);
      /* lifeboats hung in a row down each side */
      both((s) => {
        for (let i = 0; i < (fine ? 9 : 0); i++) {
          const z = -62 + i * 11;
          m.block([s * 16.6 - 1.1, s * 16.6 + 1.1, z - 3.2, z + 3.2], 16, [s * 16.6 - 1.4, s * 16.6 + 1.4, z - 3.8, z + 3.8], 17.6, '#ff8a3d', { dark: 0.25, lit: 0.36, bias: 1.8, lw: 0.8 });
          m.block([s * 16.6 - 1.4, s * 16.6 + 1.4, z - 3.8, z + 3.8], 17.6, [s * 16.6 - 0.8, s * 16.6 + 0.8, z - 3, z + 3], 18.9, '#ffffff', { dark: 0.2, lit: 0.3, bias: 1.8, lw: 0.7 });
        }
      });
      rails(H, 56, 95, 10, 1.4, 0.4);
      anchor(8.4, 10, 72, 2.8);
      nav(18, 41.5, 17, 1.8);
      name('PALE HORSE', [H, 5], 12.2, 24, 2.5, '#ffffff', 2.2);
      wake(84, -89, 15.5, 0.9);
    },
    gunboat() {
      const H: Station[] = [[-5, -4.8, 1.6, 1.4, 1.15], [-2.6, -2.6, 1.8, 1.5, 1.15], [1.2, 1.1, 1.75, 1.25, 1.3], [3.8, 3.2, 1.1, 0.55, 1.55], [6, 4.6, 0, 0, 1.8]];
      hull(H, 0.4, { det: seams(0.33, 0.66), top: (i) => (i < 1 ? louvres(0.06, 0.94, 0.08, 0.92, 3) : seams(0.5)) });
      /* bolted armour along each flank, a slab-sided cab with slits for windows, and the big gun astern */
      both((s) => {
        for (const z of [-3.6, -1.7, 0.2]) m.block([s * 1.86 - 0.12, s * 1.86 + 0.12, z - 0.88, z + 0.88], 0.35, [s * 1.94 - 0.1, s * 1.94 + 0.1, z - 0.84, z + 0.84], 1.42, trim, { bias: 1.8, lit: 0.36 }, { left: louvres(0.08, 0.92, 0.12, 0.88, 0), right: louvres(0.08, 0.92, 0.12, 0.88, 0) });
        m.tube([s * 0.95, 0.5, -5], [s * 0.95, 0.5, -5.5], 0.26, 0.3, 9, FIT, { lit: 0.42, bias: 1.6 });
        m.glow([s * 0.95, 0.5, -5.7], 0.8, '#bfeaff', 0.6, 1);
        rod([s * 1.2, 1.2, -4.2], [s * 1.35, 1.75, -4.9], 0.13, FIT, 7);
        pipe([[s * 0.95, 1.5, -0.5], [s * 1.25, 1.45, -1.4], [s * 0.5, 1.3, -2.3]], 0.06, warn);
        m.tube([s * 0.72, 2.75, 1.15], [s * 0.72, 2.75, 1.5], 0.15, 0.2, 8, FIT, { bias: 2 });
        m.glow([s * 0.72, 2.75, 1.6], 0.7, LAMP, 0.7, 1.5);
      });
      const cab: House = { z0: -0.9, z1: 2.3, w: 1.22, y0: 1.2, y1: 2.6, rf: 0.8, rb: 0.2, tp: 0.84 };
      house(cab, col, { left: seams(0.18, 0.46), right: seams(0.18, 0.46), back: dets(seams(0.34, 0.66), louvres(0.7, 0.94, 0.2, 0.7, 3)), top: louvres(0.2, 0.8, 0.2, 0.6, 0) });
      glaze(cab, 0.46, 0.8, 2, 2, 0.5, 0.92);
      gatling(0, 1.15, -2.7, 1.05, sw(0.9, 0.9));
      box(0, 1.62, 3.4, 0.9, 0.1, 0.9, trim, {}, { top: dets(louvres(0.12, 0.88, 0.12, 0.88, 0), seams(0.5)) });
      box(0.7, 1.35, -4.3, 0.7, 0.42, 0.6, warn, { bias: 1.8 }, { back: seams(0.5), top: seams(0.5) });
      mast(-0.75, 2.6, -0.2, 2.1, 1);
      rails(H, 1.4, 5.6, 5, 0.5);
      cleats(H, [-4.3, 3.2]);
      nav(1.5, 1.6, 2.6, 0.5);
      name(side === 'ours' ? 'GV-2' : 'K-09', [H, 0.4], 0.92, 2.35, 0.5, warn, 1.5);
      wake(4.6, -5.2, 1.9, 1.4);
    },
    wavebike() {
      const H: Station[] = [[-1.9, -1.85, 0.56, 0.5, 0.5], [-0.8, -0.8, 0.64, 0.5, 0.52], [0.7, 0.6, 0.6, 0.38, 0.66], [2.5, 1.8, 0, 0, 0.92]];
      hull(H, 0.18, { top: (i) => (i ? undefined : louvres(0.1, 0.9, 0.08, 0.92, 4)) });
      /* the rider's saddle, a nose cowl over two guns, and handlebars */
      m.block([-0.24, 0.24, -1.6, 0.05], 0.52, [-0.17, 0.17, -1.5, 0], 0.95, '#2c3f55', { bias: 1, edge: fit }, { left: seams(0.5), right: seams(0.5), top: seams(0.5) });
      m.block([-0.46, 0.46, 0, 1.7], 0.62, [-0.22, 0.22, -0.05, 0.75], 1.18, col, { lit: 0.42, bias: 1.2 }, { left: louvres(0.12, 0.6, 0.2, 0.75, 3), right: louvres(0.4, 0.88, 0.2, 0.75, 3), front: seams(0.5) });
      m.face([[-0.24, 1.14, 0.62], [0.24, 1.14, 0.62], [0.17, 1.5, 0.3], [-0.17, 1.5, 0.3]], [0, 1, -1], glass, { dark: 0.24, lit: 0.36, two: true, bias: 2 });
      rod([-0.58, 1.26, 0.02], [0.58, 1.26, 0.02], 0.04, FIT);
      both((s) => {
        rod([s * 0.42, 1.26, 0.02], [s * 0.62, 1.24, -0.12], 0.06, warn);
        m.tube([s * 0.42, 0.86, 0.55], [s * 0.42, 0.86, 1.35], 0.1, 0.09, 7, FIT, { lit: 0.44, bias: 1.8, det: seams(0.5) });
        m.tube([s * 0.42, 0.86, 1.35], [s * 0.42, 0.86, 2.05], 0.045, 0.045, 6, warn, { lit: 0.5, bias: 1.9 });
        /* a rocket on each flank */
        m.tube([s * 0.74, 0.62, -1.1], [s * 0.74, 0.62, 0.2], 0.11, 0.11, 7, trim, { lit: 0.42, bias: 1.8 });
        m.tube([s * 0.74, 0.62, 0.2], [s * 0.74, 0.62, 0.48], 0.11, 0.01, 7, warn, { dark: 0.3, lit: 0.4, bias: 1.8 });
        lines([[[s * 0.6, 0.36, -1.7], [s * 0.6, 0.42, 0.5], [s * 0.2, 0.62, 1.9]]], warn, 1.5, 1, 2.4);
        rod([s * 0.3, 0.56, -1.9], [s * 0.3, 0.86, -2], 0.03, FIT);
      });
      rod([-0.3, 0.86, -2], [0.3, 0.86, -2], 0.035, FIT);
      jet(0, 0.28, -1.9, 0.16);
      nav(0.5, 0.72, 0.95, 0.25);
      name('9', [H, 0.18], 0.32, -0.6, 0.26, warn, 1.5);
      wake(1.8, -2.1, 0.7, 1.8);
    },
    hovercraft() {
      const D: Station[] = [[-7, -7, 3.9, 3.9, 2], [-5, -5, 4.2, 4.2, 2], [4, 4, 4.1, 4.1, 2], [6.8, 6.8, 2.8, 2.8, 2], [7.9, 7.9, 0, 0, 2]];
      /* the skirt: a fat cushion in segments, bulging over the water */
      const sk = (y: number, k2: number): V3[] => { const r = D.map(([z, , w]): V3 => [w * k2, y, z * (z > 0 ? 1 + (k2 - 1) * 0.6 : k2)]); return [...r, ...r.slice(0, -1).reverse().map((p): V3 => [-p[0], p[1], p[2]])]; },
        rings = [sk(0.05, 0.98), sk(0.7, 1.14), sk(1.5, 1.08)],
        n = rings[0].length;
      for (let r = 0; r < 2; r++)
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n,
            long = Math.hypot(rings[r][i][0] - rings[r][j][0], rings[r][i][2] - rings[r][j][2]);
          m.face([rings[r][i], rings[r][j], rings[r + 1][j], rings[r + 1][i]], [0, 0.8, 0], trim, { dark: 0.07, lit: 0.26, lw: 0.9, det: fine ? seams(...Array.from({ length: Math.max(0, Math.round(long / 0.75) - 1) }, (_, e, a = Math.round(long / 0.75)) => (e + 1) / a)) : undefined });
        }
      const deck: Station[] = D.map(([z, a, w, b]) => [z * 0.97, a * 0.99, w * 0.98, b * 1.03, 2.15]),
        up = m;
      for (let i = 0; i + 1 < deck.length; i++) {
        const [za, , da] = deck[i],
          [zb, , db] = deck[i + 1];
        up.face([[-da, 2.15, za], [da, 2.15, za], [db, 2.15, zb], [-db, 2.15, zb]], [0, 0, 0], col, { dark: 0.08, lit: 0.18, det: louvres(0.05, 0.95, 0.05, 0.95, 2) });
        both((s) => up.face([[s * da, 1.5, za], [s * db, 1.5, zb], [s * db, 2.15, zb], [s * da, 2.15, za]], [0, 1.8, 0], col, { det: piping(0.4) }));
      }
      m.face([[-3.8, 1.5, -6.8], [3.8, 1.5, -6.8], [3.8, 2.15, -6.8], [-3.8, 2.15, -6.8]], [0, 1.8, 0], col, { det: seams(0.2, 0.4, 0.6, 0.8) });
      const cab: House = { z0: -0.6, z1: 5.2, w: 1.9, y0: 2.15, y1: 4.1, rf: 1.5, rb: 0.3, tp: 0.82 };
      house(cab, col, { left: seams(0.2, 0.46), right: seams(0.2, 0.46), back: louvres(0.15, 0.85, 0.15, 0.8, 4), top: louvres(0.1, 0.9, 0.65, 0.95, 2) });
      glaze(cab, 0.42, 0.82, 4, 3, 0.44, 0.94);
      gatling(0, 4.1, 1.6, 0.95, sw(0.8, 1, 1));
      /* two ducted fans, blades turning, with rudders behind them */
      both((s) => {
        const c: V3 = [s * 1.9, 4.05, -4.6],
          ring = (r: number, z: number) => Array.from({ length: 17 }, (_, i): V3 => [c[0] + Math.cos((i / 16) * 6.283) * r, c[1] + Math.sin((i / 16) * 6.283) * r, z]);
        for (let i = 0; i < 16; i++) {
          const o = [ring(1.62, -5.2), ring(1.72, -4.1)],
            h = ring(1.42, -4.1);
          m.face([o[0][i], o[0][i + 1], o[1][i + 1], o[1][i]], c, trim, { lit: 0.4, lw: 0.8, bias: 1.2 });
          m.face([o[1][i], o[1][i + 1], h[i + 1], h[i]], [c[0], c[1], -5.2], col, { lit: 0.4, lw: 0.7, bias: 1.4, two: true });
        }
        for (let i = 0; i < 5; i++) {
          const a = now * 13 * s + (i * 6.283) / 5,
            q = (r: number, w: number): V3 => [c[0] + Math.cos(a + w) * r, c[1] + Math.sin(a + w) * r, -4.55 + w * 0.5];
          m.face([q(0.25, -0.2), q(1.4, -0.12), q(1.4, 0.12), q(0.25, 0.2)], [c[0], c[1], -6], FIT, { two: true, lit: 0.4, lw: 0.7, bias: 1 });
        }
        m.tube([c[0], c[1], -5.1], [c[0], c[1], -4], 0.34, 0.2, 9, warn, { lit: 0.4, bias: 1.4 });
        rod([c[0], 2.15, -4.6], [c[0], 2.6, -4.6], 0.4, fit, 8);
        for (const x of [-0.6, 0, 0.6]) m.box([c[0] + x - 0.05, c[0] + x + 0.05, -6.3, -5.5], 2.75, 5.35, trim, { bias: 1.2 });
        pipe([[s * 1.3, 2.4, 0], [s * 1.9, 2.45, -1.7], [s * 1.9, 2.9, -3.6]], 0.1, warn);
        box(s * 3.1, 2.55, 0.2, 0.9, 0.7, 3.2, trim, { bias: 1.4 }, { left: louvres(0.05, 0.95, 0.15, 0.85, 4), right: louvres(0.05, 0.95, 0.15, 0.85, 4), top: seams(0.33, 0.66) });
      });
      mast(-1.1, 4.1, 0, 2.6, 1.3);
      rails(deck, -5, 6.4, 8, 0.75, 0.3);
      nav(3.7, 2.4, 4.6, 0.6);
      name('H-13', 4.04, 1.82, -2.2, 0.52, warn, 1.5);
      wake(7.6, -7.2, 4.4, 1.1);
    },
    hydrofoil() {
      const U = 2.5,
        H: Station[] = [[-8, -7.8, 2.1, 1.6, U + 1.6], [-4, -4, 2.45, 1.7, U + 1.6], [2, 2, 2.35, 1.4, U + 1.75], [6, 5.2, 1.4, 0.5, U + 2.05], [10, 8, 0, 0, U + 2.4]];
      /* up on its foils, the hull clear of the water */
      const h2 = H.map((s): Station => [s[0], s[1], s[2], s[3], s[4]]);
      hull(h2, -U, { det: seams(0.33, 0.66), top: (i) => (i < 1 ? louvres(0.05, 0.95, 0.1, 0.9, 3) : seams(0.5)) });
      for (let i = 0; i + 1 < H.length; i++) m.face([[-H[i][3], U, H[i][1]], [H[i][3], U, H[i][1]], [H[i + 1][3], U, H[i + 1][1]], [-H[i + 1][3], U, H[i + 1][1]]], [0, U + 1, 0], col, { dark: 0.05, lit: 0.1 });
      for (const [z, w] of [[-5.6, 4.4], [3.6, 3.4]] as const) {
        both((s) => {
          m.block([s * 1.3 - 0.12, s * 1.3 + 0.12, z - 0.65, z + 0.65], 0, [s * 1.3 - 0.16, s * 1.3 + 0.16, z - 0.8, z + 0.8], U + 0.3, trim, { bias: 0.4, lit: 0.36 }, { left: seams(0.4), right: seams(0.4) });
          m.face([[0, -0.15, z - 0.55], [s * w, 0.5, z - 0.4], [s * w, 0.5, z + 0.2], [0, -0.15, z + 0.65]], [0, -4, z], warn, { dark: 0.24, lit: 0.36, two: true, bias: 0.4, det: seams(0.3, 0.6) });
          foam([[[s * w, 0.5, z], [s * (w + 0.3), 0.6, z - 2.6], [s * (w + 0.7), 0.1, z - 5]], [[s * 1.3, 0.3, z - 0.7], [s * 1.5, 0.5, z - 2.2], [s * 1.8, 0.1, z - 4]]], 1.3, 0.75, 0.4);
          pipe([[s * 1.55, U + 0.5, z - 0.3], [s * 1.52, U - 0.3, z - 0.3], [s * 1.5, 0.9, z - 0.2]], 0.07, warn);
        });
      }
      const cab: House = { z0: -2.6, z1: 3.2, w: 1.55, y0: U + 1.65, y1: U + 3.6, rf: 1.4, rb: 0.4, tp: 0.8 };
      house(cab, col, { left: seams(0.2, 0.4), right: seams(0.2, 0.4), back: louvres(0.15, 0.85, 0.15, 0.8, 4), top: seams(0.5) });
      glaze(cab, 0.44, 0.84, 3, 3, 0.42, 0.94);
      turret(0, U + 1.95, 5.2, 0.9, sw(0.9, 0.7), 2, 2.8);
      pod(0, U + 1.6, -5, 1.05, Math.PI + sw(0.7, 0.6, 2), 3, 2);
      both((s) => {
        jet(s * 1, U + 0.5, -7.9, 0.34);
        m.tube([s * 2.3, U + 1.75, -3.6], [s * 2.3, U + 1.75, -0.6], 0.24, 0.24, 8, trim, { lit: 0.4, bias: 1.8, det: seams(0.5) });
        m.tube([s * 2.3, U + 1.75, -0.6], [s * 2.3, U + 1.75, 0], 0.24, 0.02, 8, warn, { dark: 0.3, lit: 0.4, bias: 1.8 });
      });
      mast(0, U + 3.6, -1.2, 3, 1.7);
      radar(0, U + 4.6, 0.2, 1.4);
      rails(H, 0.6, 9.4, 7, 0.6);
      nav(2, U + 2, 3.4, 0.6);
      name('X-31', [H, -U], U + 1, -1.4, 0.62, warn, 1.5);
    },
    skimmer() {
      const U = 1.1,
        H: Station[] = [[-14, -13, 0.7, 0.4, U + 2.6], [-9, -9, 1.6, 1.2, U + 2.6], [4, 4, 1.8, 1.3, U + 2.7], [10, 9.4, 1.35, 0.8, U + 2.3], [14, 12.8, 0, 0, U + 1.5]];
      hull(H, -U, { det: seams(0.25, 0.5, 0.75), top: () => seams(0.5) });
      for (let i = 0; i + 1 < H.length; i++) m.face([[-H[i][3], U, H[i][1]], [H[i][3], U, H[i][1]], [H[i + 1][3], U, H[i + 1][1]], [-H[i + 1][3], U, H[i + 1][1]]], [0, U + 1, 0], col, { dark: 0.05, lit: 0.1 });
      const cab: House = { z0: 3, z1: 9.4, w: 1.3, y0: U + 2.55, y1: U + 3.9, rf: 2.8, rb: 0.8, tp: 0.66 };
      house(cab, trim);
      glaze(cab, 0.12, 0.85, 4, 3, 0.4, 0.95);
      both((s) => {
        /* short, very broad wings that ride on the air squeezed under them, with floats at their tips */
        const w = (x: number, y: number, z: number): V3 => [s * x, U + y, z],
          top: V3[] = [w(1.6, 2, -6.4), w(1.6, 2, 3), w(12, 0.9, -0.6), w(12, 0.9, -6)],
          bot = top.map((p): V3 => [p[0], p[1] - 0.5, p[2]]),
          cen: V3 = [s * 6, U + 1.2, -2.5];
        m.face(top, cen, col, { lit: 0.38, bias: 0.4, det: dets(seams(0.18, 0.82), louvres(0.86, 0.98, 0.1, 0.95, 3)) });
        m.face(bot, cen, col, { lit: 0.2, bias: 0.2 });
        top.forEach((p, i) => { const j = (i + 1) % 4; m.face([bot[i], bot[j], top[j], p], cen, trim, { bias: 0.5 }); });
        m.tube(w(12, 0.5, -7), w(12, 0.5, 0.4), 0.55, 0.55, 9, trim, { lit: 0.4, bias: 1 });
        m.tube(w(12, 0.5, 0.4), w(12, 0.5, 2), 0.55, 0.08, 9, warn, { dark: 0.24, lit: 0.4, bias: 1 });
        m.face([w(12, 0.9, -6.8), w(12, 0.9, -4), w(12.5, 3, -6), w(12.5, 3, -7.4)], cen, trim, { two: true, bias: 1.2, det: seams(0.5) });
        /* four engines ahead of the wing on stubs, blowing under it */
        for (const [x, y] of [[3, 3.1], [5.1, 3]] as const) {
          m.tube(w(x, y, 3.2), w(x, y, 6.6), 0.72, 0.92, 12, trim, { lit: 0.4, bias: 1.2, lw: 0.8, det: seams(0.5) });
          m.tube(w(x, y, 2.2), w(x, y, 3.2), 0.46, 0.72, 12, FIT, { lit: 0.36, bias: 1.2, lw: 0.8 });
          m.glow(w(x, y, 2), 1.3, '#ff8a3d', 0.8, 1);
          m.face(Array.from({ length: 12 }, (_, i): V3 => w(x + Math.cos((i / 12) * 6.283) * 0.8, y + Math.sin((i / 12) * 6.283) * 0.8, 6.62)), w(x, y, 5), '#22384c', { edge: fit, dark: 0.2, bias: 1.5 });
          if (fine) lines([0, 1, 2, 3].map((i): V3[] => { const a = now * 15 + i * 0.7854; return [w(x - Math.cos(a) * 0.74, y - Math.sin(a) * 0.74, 6.68), w(x + Math.cos(a) * 0.74, y + Math.sin(a) * 0.74, 6.68)]; }), '#dff4ff', 0.9, 0.9);
        }
        box(s * 3.4, U + 3, 4.6, 5, 0.3, 1.5, FIT, { bias: 0.8 });
        /* the tailplane, high on the fin */
        const q = (x: number, z: number, e = 0): V3 => [s * x, U + 8.6 + e, z];
        m.face([q(0, -15.6), q(0, -12.6), q(5.6, -14.6), q(5.6, -16)], [0, U + 8.2, -14], trim, { two: true, lit: 0.4, bias: 1, det: seams(0.35, 0.7) });
        m.face([q(0, -15.6, -0.3), q(0, -12.6, -0.3), q(5.6, -14.6, -0.2), q(5.6, -16, -0.2)], [0, U + 9, -14], trim, { two: true, lit: 0.4, bias: 1 });
        /* missile tubes in pairs along its back */
        for (const z of [-7.4, -3.6]) {
          m.tube([s * 0.6, U + 3, z - 1.6], [s * 0.6, U + 4.3, z + 1.7], 0.46, 0.46, 9, col, { lit: 0.42, bias: 1.4, det: seams(0.5) });
          m.tube([s * 0.6, U + 4.3, z + 1.7], [s * 0.6, U + 4.42, z + 2], 0.52, 0.4, 9, warn, { dark: 0.24, lit: 0.4, bias: 1.6 });
          rod([s * 0.6, U + 2.6, z + 0.6], [s * 0.6, U + 3.7, z + 0.6], 0.14, FIT);
        }
        pipe([[s * 1.3, U + 2.9, 3.4], [s * 1.9, U + 3.2, 4], [s * 2.4, U + 3.2, 4.6]], 0.12, warn);
        /* spray torn up under the wing */
        foam(Array.from({ length: 4 }, (_, i): V3[] => { const x = 2.6 + i * 2.8; return [w(x, -U + 0.1, 0.5), w(x + 0.5, -U + 0.7 + sw(6, 0.2, i), -4), w(x + 1.1, -U + 0.1, -10)]; }), 1.2, 0.65, 0.3);
      });
      m.face([[-0.16, U + 2.5, -8.6], [-0.16, U + 2.5, -13.6], [-0.1, U + 8.7, -15.8], [-0.1, U + 8.7, -12.8]], [1, U + 5, -12], col, { two: true, lit: 0.38, det: seams(0.3, 0.6) });
      m.face([[0.16, U + 2.5, -8.6], [0.16, U + 2.5, -13.6], [0.1, U + 8.7, -15.8], [0.1, U + 8.7, -12.8]], [-1, U + 5, -12], col, { two: true, lit: 0.38, det: seams(0.3, 0.6) });
      turret(0, U + 2.6, 0.6, 0.85, sw(0.9, 0.9, 1), 2, 2.4);
      nav(12.4, U + 1, -2, 0.9);
      name('S-66', [H, -U], U + 1.7, -2.6, 0.9, warn, 1.6);
    },
    sub() {
      const R = 4.6,
        N = fine > 1 ? 16 : 10,
        /* [along, radius, middle] */
        P: [number, number, number][] = [[-32, 0.6, 0.6], [-26, 2.2, 0.4], [-18, 4, 0.2], [-10, R, 0], [16, R, 0], [23, 4, -0.1], [28, 2.6, -0.3], [30.6, 0.5, -0.4]],
        ring = ([z, r, y]: [number, number, number]) => Array.from({ length: N }, (_, i): V3 => [Math.cos(((i + 0.5) / N) * 6.283) * r * 1.06, y + Math.sin(((i + 0.5) / N) * 6.283) * r * 0.94, z]);
      for (let j = 0; j + 1 < P.length; j++) {
        const a = ring(P[j]),
          b = ring(P[j + 1]);
        for (let i = 0; i < N; i++) {
          const e = (i + 1) % N;
          const q4 = [a[i], a[e], b[e], b[i]];
          /* (afloat, only what's above the water shows) */
          if (q4.every((p) => p[1] <= dip)) continue;
          if (q4.some((p) => p[1] < dip)) {
            m.face(over(q4, dip), [0, P[j][2], (P[j][0] + P[j + 1][0]) / 2], col, { dark: 0.07, lit: 0.34, lw: 0.8 });
            continue;
          }
          /* (rows of rubber tiles) */
          m.face([a[i], a[e], b[e], b[i]], [0, P[j][2], (P[j][0] + P[j + 1][0]) / 2], col, { dark: 0.07, lit: 0.34, lw: 0.8, det: fine > 1 && j === 3 ? (q) => [0.14, 0.28, 0.42, 0.56, 0.7, 0.84].map((v) => [q(0, v), q(1, v)]) : undefined });
        }
      }
      wake(dip > 0 ? 24 : 29, dip > 0 ? -23 : -30, dip > 0 ? 3.4 : 4.8, 0.9);
      /* the masts are the first of it to break the surface, then the sail, its planes, and at last its back */
      rod([0, 10.2, 9.6], [0, 14.6, 9.6], 0.2, FIT, 7);
      rod([0.4, 10.2, 7.4], [0.4, 13.2, 7.4], 0.14, FIT);
      if (dip > 10) return;
      const sail: House = { z0: 2, z1: 13.4, w: 1.5, y0: 3.6, y1: 10.4, rf: 1.8, rb: 0.8, tp: 0.72 };
      house(sail, trim, { left: dets(seams(0.25, 0.75), louvres(0.34, 0.66, 0.08, 0.3, 4)), right: dets(seams(0.25, 0.75), louvres(0.34, 0.66, 0.08, 0.3, 4)), top: louvres(0.15, 0.85, 0.1, 0.9, 2) });
      glaze(sail, 0.76, 0.92, 3, 2, 0.72, 0.95);
      both((s) => {
        m.face([[s * 1.2, 7.4, 7], [s * 1.2, 7.4, 10.2], [s * 6.2, 7.2, 8.9], [s * 6.2, 7.2, 7.2]], [0, 7, 8], trim, { two: true, lit: 0.4, bias: 1.2, det: seams(0.3, 0.7) });
        /* torpedo doors in the bow, one ajar and glowing, and a bank of ballast vents */
        if (dip < 0) for (const [y, z] of [[0.9, 25.6], [-0.3, 26.4]] as const) {
          const x = s * (y > 0 ? 3.2 : 3);
          lines([Array.from({ length: 11 }, (_, i): V3 => [x, y + Math.sin((i / 10) * 6.283) * 0.62, z + Math.cos((i / 10) * 6.283) * 0.72])], warn, 1.8, 1, 2);
          m.glow([x, y, z], 0.9, PORT, 0.35 + 0.35 * Math.sin(now * 2), 1);
        }
        if (dip < 0) vents(4.75, 1.3, -4, 1.1, 8, 4);
        if (dip < 3.5) pipe([[s * 1.6, 4.35, 0], [s * 2.1, 4.1, -8], [s * 1.7, 3.6, -17]], 0.18, warn);
        /* fins */
        if (dip < 0) m.face([[0, 0.6, -28.6], [0, 0.6, -24], [s * 6.4, 0.6, -27], [s * 6.4, 0.6, -29]], [0, 0, -26], trim, { two: true, lit: 0.4, bias: 0.8, det: seams(0.6) });
      });
      if (dip < 6) m.face([[0.05, Math.max(1, dip), -24], [0.05, Math.max(1, dip), -29], [0.05, 7.2, -29.8], [0.05, 7.2, -27]], [-1, 3, -27], trim, { two: true, lit: 0.4, bias: 0.8, det: seams(0.6) });
      if (dip > 4.6) return;
      /* a flat casing along its back with hatches over the missile tubes */
      m.block([-1.3, 1.3, -17, 2], 4, [-1, 1, -16.4, 2], 4.9, col, { bias: 0.6 }, { left: seams(0.2, 0.4, 0.6, 0.8), right: seams(0.2, 0.4, 0.6, 0.8) });
      for (let i = 0; i < 6; i++) box(0, 5, -14.6 + i * 2.8, 1.7, 0.2, 2.1, trim, { bias: 1.4 }, { top: dets(louvres(0.12, 0.88, 0.12, 0.88, 0), seams(0.5)) });
      m.block([-0.9, 0.9, 13.4, 21], 4.1, [-0.7, 0.7, 13.4, 20], 4.75, col, { bias: 0.6 }, { top: louvres(0.15, 0.85, 0.1, 0.9, 2) });
      box(0, 14.7, 9.8, 0.6, 0.5, 0.9, trim);
      m.glow([0, 14.7, 10.4], 0.8, PORT, 0.9, 1.5);
      radar(-0.3, 12.4, 5.6, 1.9);
      name(side === 'ours' ? 'GV-20' : 'U-13', 1.42, 5.7, 7.4, 1.1, warn, 1.7);
      if (fine > 1) both((s) => lines([Array.from({ length: 9 }, (_, i): V3 => [s * 1.2, 5.9, -16 + i * 2.2]), ...Array.from({ length: 9 }, (_, i): V3[] => [[s * 1.1, 4.8, -16 + i * 2.2], [s * 1.2, 5.9, -16 + i * 2.2]])], FIT, 0.9, 0.8));
      nav(1.6, 9.6, 8, 0.9);
    },
    corvette() {
      const H: Station[] = [[-21, -20.6, 3.8, 3.3, 3], [-12, -12, 4.6, 3.9, 3], [6, 6, 4.5, 3.4, 3.3], [15, 13.8, 2.6, 1.3, 4.1], [23, 19.4, 0, 0, 5]];
      hull(H, 1.4, { det: seams(0.33, 0.66), top: () => louvres(0.05, 0.95, 0.05, 0.95, 3) });
      const low: House = { z0: -10, z1: 8.4, w: 3.7, y0: 3.05, y1: 6, rf: 2.2, rb: 0.8, tp: 0.84 },
        top: House = { z0: -3, z1: 5.8, w: 2.9, y0: 6, y1: 8.8, rf: 1.5, rb: 0.8, tp: 0.8 };
      house(low, trim, { left: seams(0.2, 0.4, 0.6, 0.8), right: seams(0.2, 0.4, 0.6, 0.8), back: dets(seams(0.36, 0.64), louvres(0.7, 0.94, 0.2, 0.8, 4)) });
      house(top, col, { left: seams(0.24), right: seams(0.24), back: louvres(0.12, 0.88, 0.2, 0.8, 4) });
      glaze(top, 0.44, 0.8, 5, 5, 0.3, 0.95);
      turret(0, 3.75, 12.4, 1.65, sw(0.7, 0.8), 2, 3);
      pod(0, 6, -6.2, 1.9, Math.PI + sw(0.55, 0.6, 1), 4, 2);
      both((s) => {
        turret(s * 3.7, 3.3, 7.6, 0.85, s * 1.1 + sw(1.1, 0.5, s), 2, 2.4);
        /* missile canisters slung across the stern deck, and torpedo tubes */
        for (const z of [-15.4, -13.8]) {
          m.tube([-s * 2.2, 3.6, z + s * 0.4], [s * 3.2, 5, z + s * 0.4], 0.62, 0.62, 9, col, { lit: 0.42, bias: 1.4, det: seams(0.5) });
          m.tube([s * 3.2, 5, z + s * 0.4], [s * 3.5, 5.08, z + s * 0.4], 0.74, 0.6, 9, warn, { dark: 0.24, lit: 0.4, bias: 1.6 });
        }
        for (const y of [3.5, 4.1]) m.tube([s * 4.1, y, -9.6], [s * 4.1, y, -5.4], 0.27, 0.27, 8, FIT, { lit: 0.42, bias: 1.7, det: seams(0.5) });
        pipe([[s * 3.2, 5, 6.6], [s * 3, 3.9, 9.4], [s * 1.2, 4, 11.6]], 0.12, warn);
        m.tube([s * 1.8, 9.2, 4.2], [s * 1.8, 9.2, 4.8], 0.24, 0.36, 8, FIT, { bias: 2 });
        m.glow([s * 1.8, 9.2, 5], 1.1, LAMP, 0.7, 1.5);
        jet(s * 1.8, 0.6, -20.6, 0.6);
      });
      funnel(0, 6, -3.6, 2.4, 2.6, 3.4);
      vents(3.55, 4.4, -1.4, 1.3, 5);
      mast(0, 8.8, 1.4, 6.4, 3.4);
      radar(0, 10.6, 3.2, 3);
      cells(0, 3.45, 9.6, 2.6, 1.9, 4, 2);
      rafts(3.2, 6, [-8.6, -7.2, 0.8, 2.2], 0.4);
      rails(H, -20.4, 21, 17, 1.05, 0.2);
      cleats(H, [-19, -11, 12], 1.8);
      anchor(2.2, 2.9, 15.6, 1);
      nav(2.8, 8, 4, 1);
      name('P-404', [H, 1.4], 1.95, -1, 1.5, warn, 2);
      wake(19, -21, 4.6);
    },
    destroyer() {
      const H: Station[] = [[-52, -51, 7, 6, 6.4], [-36, -36, 8.4, 7, 6.4], [14, 14, 8.4, 6.6, 7], [36, 33, 5, 2.4, 8.6], [58, 49, 0, 0, 10.6]];
      hull(H, 3, { det: seams(0.17, 0.33, 0.5, 0.67, 0.83), top: () => louvres(0.04, 0.96, 0.04, 0.96, 4) });
      const a: House = { z0: -26, z1: 20, w: 7.2, y0: 6.6, y1: 12.4, rf: 3.4, rb: 2, tp: 0.88 },
        b: House = { z0: 0, z1: 15.6, w: 5.9, y0: 12.4, y1: 18.4, rf: 2.6, rb: 1.4, tp: 0.82 },
        c: House = { z0: 3, z1: 11, w: 3.9, y0: 18.4, y1: 22, rf: 1.4, rb: 1.2, tp: 0.7 };
      house(a, trim, { left: dets(seams(0.12, 0.24, 0.36, 0.48, 0.6, 0.72, 0.84), piping(0.86)), right: dets(seams(0.12, 0.24, 0.36, 0.48, 0.6, 0.72, 0.84), piping(0.86)), back: dets(seams(0.3, 0.7), louvres(0.34, 0.66, 0.05, 0.85, 6)), front: seams(0.33, 0.66) });
      house(b, col, { left: seams(0.3, 0.6), right: seams(0.3, 0.6), back: louvres(0.12, 0.88, 0.15, 0.8, 5), front: seams(0.5) });
      glaze(b, 0.62, 0.84, 11, 9, 0.3, 0.97);
      house(c, trim, { left: louvres(0.15, 0.85, 0.15, 0.85, 2), right: louvres(0.15, 0.85, 0.15, 0.85, 2) });
      ports(7.05, 9.2, -22, -4, 0.8, 9, glass);
      /* flat radar faces on the bridge's corners */
      both((s) => {
        const f = (z: number) => m.face(Array.from({ length: 8 }, (_, i): V3 => { const q = ((i + 0.5) / 8) * 6.283, v = 0.3 + Math.sin(q) * 0.19; return [s * (5.9 * (1 - 0.18 * v) + 0.12), 12.4 + 6 * v, z + Math.cos(q) * 1.5]; }), [0, 14, z], warn, { dark: 0.16, lit: 0.3, bias: 2, lw: 1.2 });
        f(3.4);
        f(9.4);
      });
      /* a railgun on the bow: a long split barrel with glowing coils */
      const g = turn(0, 8.5, 33, sw(0.45, 0.6), 1),
        hot = 0.5 + 0.5 * Math.sin(now * 2.2);
      g.tube([0, -0.4, 0], [0, 0.6, 0], 3.1, 2.9, 14, fit, { lit: 0.38, bias: 1 });
      g.block([-2.5, 2.5, -3.6, 3.4], 0.6, [-1.6, 1.6, -2.4, 0.8], 3.6, col, { lit: 0.42, bias: 1.4 }, { left: dets(seams(0.35), louvres(0.45, 0.85, 0.2, 0.7, 3)), right: dets(seams(0.35), louvres(0.15, 0.55, 0.2, 0.7, 3)), back: louvres(0.15, 0.85, 0.2, 0.8, 4), front: seams(0.5), top: louvres(0.2, 0.8, 0.2, 0.8, 0) });
      both((s) => g.box([s * 0.55 - 0.28, s * 0.55 + 0.28, 1.4, 15], 1.5, 2.4, trim, { lit: 0.44, bias: 1.7 }, { left: seams(0.2, 0.4, 0.6, 0.8), right: seams(0.2, 0.4, 0.6, 0.8), top: seams(0.5) }));
      for (let i = 0; i < 5; i++) {
        g.box([-1, 1, 3 + i * 2.5, 3.6 + i * 2.5], 1.2, 2.7, FIT, { lit: 0.4, bias: 1.9 });
        g.glow([0, 1.95, 3.3 + i * 2.5], 1.4, look2(side), 0.25 + 0.5 * hot, 2);
      }
      cells(0, 7.2, 24.5, 8, 6.4, 8, 4);
      cells(0, 12.4, -20.5, 8, 6, 8, 4);
      both((s) => {
        pod(s * 5.2, 12.4, -11.5, 2.4, s * 1.2 + sw(0.5, 0.5, s * 2), 4, 2);
        turret(s * 7.2, 7, 17.6, 1.5, s * 0.9 + sw(1, 0.5, s), 2, 2.8);
        turret(s * 7, 6.4, -31, 1.3, s * 2.2 + sw(1.1, 0.5, s * 3), 2, 2.8);
        /* canisters, boats under covers, and searchlights on the bridge wings */
        for (let i = 0; i < 4; i++) m.tube([s * 1, 13.2, -7.6 + i * 1.7], [s * 5, 15, -7.6 + i * 1.7], 0.66, 0.66, 9, i % 2 ? col : trim, { lit: 0.42, bias: 1.4, det: seams(0.5) });
        m.block([s * 7.3 - 0.8, s * 7.3 + 0.8, -26.6, -20.6], 8.2, [s * 7.3 - 1.05, s * 7.3 + 1.05, -27, -19.8], 9.4, fit, { lit: 0.4, bias: 2 }, { left: piping(0.6), right: piping(0.6) });
        lines([[[s * 6.6, 10.8, -25.6], [s * 7.6, 10.9, -25.6], [s * 7.6, 9.4, -25.6]], [[s * 6.6, 10.8, -21.4], [s * 7.6, 10.9, -21.4], [s * 7.6, 9.4, -21.4]]], FIT, 1.6);
        box(s * 6.6, 16.9, 11.4, 2.6, 0.4, 2.6, trim, { bias: 1.6 }, { top: louvres(0.12, 0.88, 0.12, 0.88, 1) });
        m.tube([s * 7.2, 17.6, 11.6], [s * 7.2, 17.6, 12.6], 0.36, 0.55, 8, FIT, { bias: 2 });
        m.glow([s * 7.2, 17.6, 12.9], 1.6, LAMP, 0.7, 1.5);
        pipe([[s * 5.6, 10, 18.6], [s * 5.6, 8, 23], [s * 2.4, 8.2, 29.6]], 0.26, warn);
        jet(s * 3.2, 1.2, -51.4, 1.1);
      });
      funnel(0, 12.4, -4, 5.4, 5.4, 7.6, col);
      funnel(0, 12.4, -15.6, 4.8, 4.6, 6, col);
      vents(7.2, 8.6, -12, 1.9, 9, 6);
      /* the helicopter deck: a ring, an H and lights round it, with the hangar's shutter ahead */
      lines([Array.from({ length: 25 }, (_, i): V3 => [Math.cos((i / 24) * 6.283) * 5.2, 6.55, -40 + Math.sin((i / 24) * 6.283) * 5.2]), [[-1.8, 6.55, -42.4], [-1.8, 6.55, -37.6]], [[1.8, 6.55, -42.4], [1.8, 6.55, -37.6]], [[-1.8, 6.55, -40], [1.8, 6.55, -40]]], warn, 2.2, 1, 0.8);
      if (fine > 1) both((s) => [-46, -42, -38, -34].forEach((z) => m.glow([s * 6.6, 6.7, z], 0.8, STAR, 0.7, 0.8)));
      mast(0, 22, 6.4, 13, 7);
      radar(0, 25.5, 9, 5.6);
      radar(0, 20.6, -4.2, 4, 1.5);
      rafts(6.2, 12.4, [-24.4, -3, 1.4], 0.7);
      rails(H, -51, 55, 30, 1.3, 0.3);
      cleats(H, [-48, -30, 28, 40], 3);
      anchor(4.3, 6, 36.5, 2.2);
      nav(6.4, 17.6, 13.4, 1.6);
      name(side === 'ours' ? 'GV-91' : 'D-91', [H, 3], 4.4, 27, 2.9, warn, 2.6);
      wake(48.5, -52, 8.4);
    },
    flattop() {
      const H: Station[] = [[-98, -95, 11, 9.5, 15], [-80, -80, 14.5, 12.5, 15], [50, 48, 14.5, 12, 15], [78, 73, 9, 5, 15], [98, 87, 1.6, 0.4, 15]];
      hull(H, 6, { det: dets(seams(0.2, 0.4, 0.6, 0.8), piping(0.5)), open: true, dark: 0.2 });
      /* (its sides twist, so seen nearly edge-on one can be taken for facing away and left out: behind them is a plain dark skin seen from both sides, and
         a floor under the deck, so there's never a way to see through it) */
      const inner = shade(col, 0.2),
        skinned: Look = { two: true, dark: 1, lit: 0, edge: inner, lw: 0.6, bias: -6 };
      for (let i = 0; i + 1 < H.length; i++) {
        const [za, wa, da, fa, ha] = H[i],
          [zb, wb, db, fb, hb] = H[i + 1];
        both((s) => {
          m.face([[s * fa * 0.97, -6, wa], [s * fb * 0.97, -6, wb], [s * db * 0.97, hb, zb]], [0, 5, (za + zb) / 2], inner, skinned);
          m.face([[s * fa * 0.97, -6, wa], [s * db * 0.97, hb, zb], [s * da * 0.97, ha, za]], [0, 5, (za + zb) / 2], inner, skinned);
        });
      }
      /* the flight deck, overhanging both sides, with an angled strip sticking out to port */
      const D: V3[] = ([[11, -101], [21, -84], [22, 34], [13, 84], [7, 103], [-7, 103], [-12, 84], [-16, 48], [-29, 26], [-30, -46], [-19, -84], [-11, -101]] as const).map(([x, z]) => [x, 17.6, z]),
        U = D.map((p): V3 => [p[0] * 0.93, 15, p[2] * 0.985]);
      m.face(D, [0, 0, 0], trim, { dark: 0.06, lit: 0.13, lw: 1.4, bias: 0.4 });
      m.face(U, [0, 30, 0], col, { dark: 0.05, lit: 0.08 });
      D.forEach((p, i) => { const j = (i + 1) % D.length; m.face([U[i], U[j], D[j], p], [0, 16, 0], col, { lit: 0.34, bias: 0.3, det: seams(0.25, 0.5, 0.75) }); });
      const y = 17.75,
        dash = (a: V3, b: V3, n: number, c: string, lw: number) => lines(Array.from({ length: n }, (_, i): V3[] => [0, 0.55].map((e): V3 => { const u = (i + e) / n; return [a[0] + (b[0] - a[0]) * u, y, a[2] + (b[2] - a[2]) * u]; })), c, lw, 1, 0.7);
      dash([0, y, -94], [-19, y, 30], 14, '#ffffff', 2.4);
      lines([[[7, y, -96], [-12, y, 30]], [[-8, y, -96], [-27, y, 24]], [[3.4, y, 26], [3.4, y, 98]], [[10, y, 26], [6.6, y, 92]]], warn, 2, 1, 0.7);
      dash([3.4, y, 26], [3.4, y, 98], 9, warn, 4);
      /* arrester wires, blast deflectors, and lights running up the landing strip */
      for (let i = 0; i < 4; i++) lines([[[-9.5 - i * 1.1, y, -72 + i * 7], [4.6 - i * 1.1, y, -70 + i * 7]]], FIT, 1.4, 0.9, 0.7);
      for (const x of [3.4, 12]) m.face([[x - 4, y, 20], [x + 4, y, 20], [x + 4, y + 3.4, 17.6], [x - 4, y + 3.4, 17.6]], [x, y, 30], warn, { two: true, dark: 0.12, lit: 0.34, bias: 1.2, det: dets(seams(0.25, 0.5, 0.75), louvres(0.03, 0.97, 0.1, 0.9, 1)) });
      const run = (now * 1.4) % 1;
      if (fine) for (let i = 0; i < 9; i++) { const u = (i + run) / 9; m.glow([-u * 19, y + 0.2, -94 + u * 124], 1.4, '#ffffff', 0.7 * (1 - u * 0.5), 1); }
      /* lifts let into the edges */
      for (const [x, z] of [[19, 48], [21, -56], [-26, -36]] as const) if (fine) box(x, y - 0.1, z, 9, 0.3, 15, fit, { bias: 0.9 }, { top: dets(louvres(0.06, 0.94, 0.04, 0.96, 0), (q) => [[q(0.06, 0.04), q(0.94, 0.96)], [q(0.94, 0.04), q(0.06, 0.96)]]) });
      /* two islands to starboard */
      for (const [z, h, s] of [[18, 15, 1], [-24, 13, 0.9]] as const) {
        const i = m.sub((p) => [p[0] + 17, p[1] + 17.6, p[2] + z]),
          isl = (z0: number, z1: number, w: number, y0: number, y1: number, tp: number, rf: number, cc: string, d: Sides) => i.block([-w, w, z0, z1], y0, [-w * tp, w * tp, z0 + 0.8, z1 - rf], y1, cc, { lit: 0.38, bias: 1.2 }, fine ? d : {});
        isl(-9 * s, 9 * s, 3.8, 0, h * 0.62, 0.92, 1.4, trim, { left: dets(seams(0.2, 0.4, 0.6, 0.8), louvres(0.44, 0.56, 0.1, 0.5, 4)), right: dets(seams(0.2, 0.4, 0.6, 0.8), louvres(0.44, 0.56, 0.1, 0.5, 4)), back: louvres(0.12, 0.88, 0.1, 0.8, 5) });
        isl(-7 * s, 8.4 * s, 4.6, h * 0.62, h, 0.86, 1.3, col, { back: seams(0.33, 0.66) });
        const v = (q: number) => 4.6 * (1 - 0.14 * q) + 0.05,
          Y = (q: number) => h * (0.62 + 0.38 * q);
        i.face([[-v(0.4), Y(0.4), 8.4 * s - 0.5], [v(0.4), Y(0.4), 8.4 * s - 0.5], [v(0.8), Y(0.8), 8.4 * s - 1], [-v(0.8), Y(0.8), 8.4 * s - 1]], [0, h, 0], glass, { dark: 0.24, lit: 0.34, bias: 1.8, dw: 0.8, det: seams(0.17, 0.33, 0.5, 0.67, 0.83) });
        both((e) => i.face([[e * v(0.4), Y(0.4), -6 * s], [e * v(0.4), Y(0.4), 8 * s - 0.5], [e * v(0.8), Y(0.8), 8 * s - 1], [e * v(0.8), Y(0.8), -6 * s]], [0, h, 0], glass, { dark: 0.24, lit: 0.34, bias: 1.8, dw: 0.8, det: seams(0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9) }));
        mast(17, 17.6 + h, z - 2, 15, 8);
        radar(17, 22 + h, z + 4, 6.4, z);
      }
      funnel(17, 17.6, -4, 6, 9, 13);
      /* the planes on its deck: the same Rooks, Raiders and Screamers it launches, engines off (one that's just gone leaves its place empty) */
      if (fine)
        DECK_PLANES.forEach((d, i) => {
          if ((deckNow.out?.[i]?.out ?? 0) > 0) return;
          /* (Raiders are built nose forward, the others nose back) */
          const k = d.k === 'rook' ? ROOK : d.k === 'raider' ? RAIDER : SCREAMER,
            f = d.k === 'raider' ? k : -k,
            j = m.sub((p) => { const q = rotY([p[0] * f, 0, p[2] * f], d.yaw); return [d.x + q[0], DECK + 0.3 + (d.k === 'rook' ? 5.6 : d.k === 'raider' ? 1.5 : 1.7) * k + p[1] * k, d.z + q[2]]; });
          j.cold = true;
          if (d.k === 'rook') rook(j, 0, 0, UNIT_COL.rook);
          else if (d.k === 'raider') raiderOn(j, 0, 0, fine > 1);
          else droneOn(j, 0, fine > 1, 1);
        });
      /* its guns: Gatling mounts and missile launchers on ledges under the deck edge, and two great cannons (in the fight they're drawn as they stand) */
      if (!bare) drawFlatGuns(m, restingGuns(now), warn);
      both((s) => {
        jet(s * 5, 1, -96, 1.7);
      });
      vents(14.7, 9, -34, 3, 20, 7);
      ports(14.55, 11.8, -66, 40, 0.9, 30);
      anchor(9.6, 9, 77, 3);
      nav(20, 16.4, 60, 2);
      name('66', [H, 6], 6.4, 34, 6, warn, 3);
      wake(87, -96, 14.5, 0.9);
    },
  };
  DRAW[k]();
}
/** the glow in a railgun's coils */
const look2 = (side: string) => (side === 'foe' ? '#ff5a3d' : '#7fe0ff');

/** a boat at sea, k times life size, at at() (which turns and places it): it heaves, pitches and rolls on the water, whose height
    level(x, z) gives in the boat's own metres; its wake lies along the surface */
/** how deep a surfaced submarine sits: the middle of its hull this far under the water */
const SUB_LOW = 3.1;
/** the part of a face that's above a height */
function over(f: V3[], y: number): V3[] {
  const out: V3[] = [];
  f.forEach((a, i) => {
    const b = f[(i + 1) % f.length];
    if (a[1] >= y) out.push(a);
    if (a[1] >= y !== b[1] >= y) {
      const k = (y - a[1]) / (b[1] - a[1]);
      out.push([a[0] + (b[0] - a[0]) * k, y, a[2] + (b[2] - a[2]) * k]);
    }
  });
  return out;
}
export function boatAtSea(k: BoatKind, col: string, fine: 0 | 1 | 2, t: number, side: 'civ' | 'foe' | 'ours', at: (p: V3) => V3, level: (x: number, z: number) => number, size = 1, hot = false, under = 0, bare = false) {
  const l = BOATS[k].len,
    /* (up on foils or on a cushion of air it hardly feels them) */
    soft = k === 'hydrofoil' || k === 'skimmer' ? 0.25 : k === 'hovercraft' ? 0.6 : 1,
    /* (a submarine rides low, with little but its sail and its back above the water; under: how much deeper it still is, coming up) */
    dip = k === 'sub' ? SUB_LOW + under : -99,
    b = level(0, l * 0.36),
    s = level(0, -l * 0.36),
    e = l * 0.12,
    up = ((b + s + level(0, 0)) / 3) * soft,
    pitch = Math.atan2(b - s, l * 0.72) * soft,
    roll = Math.atan2(level(e, 0) - level(-e, 0), e * 2) * soft * 0.7,
    cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    cr = Math.cos(roll),
    sr = Math.sin(roll),
    m = new Solid(([x, y0, z]) => {
      const y = dip > 0 ? Math.max(0, y0 - dip) : y0,
        u = x * cr - y * sr,
        v = x * sr + y * cr;
      return at([u, v * cp + z * sp + up, z * cp - v * sp]);
    }, hot),
    w = new Solid(([x, y, z]) => at([x, y + level(x, z), z]));
  m.size = w.size = size;
  drawBoat(m, k, col, fine, t, side, w, dip, bare);
  w.paint();
  m.paint();
}
