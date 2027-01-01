/* Coming down onto a new world, or leaving ours (game/arriveFilm.ts): the world hanging ahead, your craft burning down through its air, and the ground
   rising under it */
import { vr } from '../vr/flag';
import { F, H, W } from '../config';
import { clipN, cs } from './camera';
import { fbm } from './globe';
import { rec } from './record';
import { ctx } from '../dom';
import { burning, craftAt, height, inSpace, legTime, type Leg, SWAP, through, turnTo, WORLD } from '../game/arriveFilm';
import { type Cut, cutCam } from '../game/strikeCut';
import { S, shade } from '../settings';
import type { V3 } from '../types';
import { ark, flatPen, heavens } from './ark';
import { drawCraft } from './craft';
import { drawNightfall } from './nightfall';
import { FROM } from '../game/departFilm';
import { drawDepart } from './departFilm';
import { dustRock, earth, hiveRock, iceMoon } from './passage';
import { Solid } from './solid';

const n = (i: number, j = 0) => {
    const q = Math.sin(i * 127.1 + j * 311.7) * 43758.5;
    return q - Math.floor(q);
  },
  TAU = 6.2832,
  /** each world's sky low down and at its rim */
  LOOK: Record<Leg, { sky: string; rim: string; face: string; line: string; far: string }> = {
    dunes: { sky: '#3a2408', rim: '#b9782c', face: '#3a2510', line: '#f0a83c', far: '#8a5a24' },
    moon: { sky: '#14143a', rim: '#6d68c8', face: '#1c1c48', line: '#a9a4ff', far: '#5e58b0' },
    hive: { sky: '#1c1520', rim: '#6a5478', face: '#241c22', line: '#d9cfae', far: '#75667c' },
    home: { sky: '#0a1c48', rim: '#4b7be0', face: '#08183a', line: '#5f8ff0', far: '#2c4f9c' },
    launch: { sky: '#0a1c48', rim: '#4b7be0', face: '#0c1a24', line: '#4fb8a8', far: '#2a5c66' },
    ark: { sky: '#010208', rim: '#010208', face: '#010208', line: '#ff3358', far: '#a3324a' },
  };

/** behind it all: space, and the sky coming up over it (the headset has only the stars: its sky is black) */
export function filmSky(c: Cut, k: number) {
  const L = LOOK[c.out ? FROM[c.out] : (c.leg ?? 'moon')];
  if (c.film?.k === 'sink') {
    /* (under the sea: blue above, black below) */
    const d = ctx.createLinearGradient(0, 0, 0, H),
      u = Math.max(0.12, 1 + cutCam(c).y / 190);
    d.addColorStop(0, `rgb(${Math.round(8 * u)},${Math.round(62 * u)},${Math.round(104 * u)})`);
    d.addColorStop(1, '#01060e');
    ctx.fillStyle = d;
    ctx.fillRect(-W, -H, W * 3, H * 3);
    return;
  }
  ctx.fillStyle = '#010208';
  ctx.fillRect(-W, -H, W * 3, H * 3);
  heavens(flatPen(), 1 - k, 0);
  if (k <= 0) return;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, L.sky);
  g.addColorStop(0.75, L.rim);
  g.addColorStop(1, L.sky);
  ctx.globalAlpha = k * 0.75;
  ctx.fillStyle = g;
  ctx.fillRect(-W, -H, W * 3, H * 3);
  ctx.globalAlpha = 1;
}

/** what each world's ground is made of, low to high, and the line where one gives way to the next (the first two at home are sea) */
const SOIL: Record<Exclude<Leg, 'ark'>, { cols: string[]; at: number[]; line: string; on: number; q: number }> = {
  launch: { cols: ['#164aa8', '#2a72d8', '#d8cf9a', '#3f9a58', '#5fae5c', '#a8a878'], at: [-9, -0.09, 0, 0.025, 0.2, 0.36], line: '#bfe6ff', on: 2, q: 460 },
  home: { cols: ['#123f94', '#1b55bc', '#2f76e0'], at: [-9, -0.05, 0.16], line: '#a9ccff', on: 9, q: 260 },
  dunes: { cols: ['#8f5d2a', '#bf8234', '#dda24a', '#f0c470'], at: [-9, -0.16, 0.05, 0.27], line: '#ffe6b0', on: 3, q: 300 },
  moon: { cols: ['#6964bc', '#8b86dc', '#aeabf6', '#e2e3ff'], at: [-9, -0.14, 0.04, 0.25], line: '#f4f5ff', on: 3, q: 330 },
  hive: { cols: ['#3f3156', '#5f4c78', '#87746c', '#c6b893'], at: [-9, -0.12, 0.06, 0.24], line: '#ffb13d', on: 2, q: 300 },
};
type Ground = keyof typeof SOIL;
/** what's on the ground at a spot: which of those, by how high this is */
const soil = (leg: Ground, x: number, z: number) => fbm([x / SOIL[leg].q, 0.37, z / SOIL[leg].q], 1, leg === 'launch' ? 12.4 : 31, 4) + (leg === 'launch' ? 0.07 : 0);
/** how the ground lies: coasts and hills, dunes, broken ice, the hive's humps, or the open sea */
function land(leg: Ground, x: number, z: number) {
  const a = Math.abs(x),
    s = soil(leg, x, z);
  if (leg === 'dunes') return 13 * Math.sin(z * 0.021 + x * 0.006) + 8 * Math.sin(x * 0.03 + 1) * Math.min(1, a / 60) + 16 * s;
  if (leg === 'moon') return 16 * Math.max(0, Math.sin(z * 0.017 + x * 0.023)) * Math.min(1, a / 70) + 5 * Math.sin(x * 0.05 + z * 0.04) + 26 * Math.max(0, s);
  if (leg === 'hive') return 20 * Math.abs(Math.sin(z * 0.015 + x * 0.011)) * Math.min(1, a / 60) + 20 * s;
  if (leg === 'home') return S.calm ? 0 : 1.6 * Math.sin(z * 0.05 + x * 0.03);
  return s <= 0 ? 0 : 3 + 95 * Math.max(0, s - 0.1) ** 1.2;
}
const toward = (a: string, b: string, k: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
/** the ground of a world h below you, and go along it (it streams by under you): coasts and colours cut cleanly along their edges, hazier the further off */
export function ground(leg: Leg, h: number, go: number) {
  if (leg === 'ark') return;
  const L = LOOK[leg],
    G0 = SOIL[leg],
    N = 40,
    NX = 17,
    z0 = Math.floor(go / N),
    bend = (x: number, z: number) => (x * x + (z - go) ** 2) / 5200,
    put = (x: number, y: number, z: number): V3 => [x, y - bend(x, z) - h, z - go],
    m = new Solid((p) => p);
  m.size = 12;
  type Pt = { p: V3; s: number };
  const row = (j: number): Pt[] => Array.from({ length: NX * 2 + 1 }, (_, i) => {
    const q = i - NX,
      x = q * N * (1 + Math.abs(q) * 0.045),
      z = (z0 + j) * N;
    return { p: put(x, land(leg, x, z), z), s: soil(leg, x, z) };
  });
  let back = row(25);
  for (let j = 24; j >= -6; j--) {
    const near = row(j),
      fills = new Map<string, V3[][]>(),
      edges: [V3, V3][] = [],
      haze = Math.min(4, Math.max(0, Math.floor(j / 5.5))) * 0.17;
    for (let i = 0; i < NX * 2; i++)
      for (const T of [[near[i], near[i + 1], back[i + 1]], [near[i], back[i + 1], back[i]]] as Pt[][]) {
        const [a, b, c] = T.map((t) => t.p),
          u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
          w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
          nn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]],
          l = Math.hypot(...nn) * (nn[1] < 0 ? -1 : 1) || 1,
          sun = (nn[0] * -0.5 + nn[1] * 0.75 + nn[2] * -0.4) / l,
          lit = Math.round(Math.max(0, Math.min(1, 0.28 + sun * 0.62)) * 12) / 12;
        let poly = T;
        G0.at.forEach((t, k) => {
          if (poly.length < 3) return;
          const hi: Pt[] = [],
            lo: Pt[] = [],
            cut: V3[] = [];
          poly.forEach((p, n2) => {
            const q = poly[(n2 + 1) % poly.length];
            (p.s >= t ? hi : lo).push(p);
            if (p.s >= t !== q.s >= t) {
              const f = (t - p.s) / (q.s - p.s),
                x = { p: p.p.map((v, o) => v + (q.p[o] - v) * f) as V3, s: t };
              hi.push(x);
              lo.push(x);
              cut.push(x.p);
            }
          });
          const add = (P: Pt[], c: string | undefined) => {
            if (!c || P.length < 3) return;
            const col = toward(shade(c, 0.12 + 0.7 * lit), L.rim, haze),
              g = fills.get(col) ?? [];
            fills.set(col, g);
            g.push(P.map((v) => v.p));
          };
          add(lo, G0.cols[k - 1]);
          if (k === G0.on && cut.length === 2) edges.push([cut[0], cut[1]]);
          poly = hi;
          if (k === G0.at.length - 1) add(hi, G0.cols[k]);
        });
      }
    sheet(fills, edges, toward(G0.line, L.rim, haze));
    back = near;
  }
  /* what stands on it */
  const city = leg === 'launch';
  for (let k = city ? 190 : 46; k >= 0; k--) {
    const zz = Math.floor((go - 200) / (city ? 5 : 30)) + k,
      s = n(zz, 1) < 0.5 ? -1 : 1,
      z = zz * (city ? 5 : 30),
      /* (home's cities: blocks on a grid, where it's low and dry) */
      x = city ? Math.round((s * (40 + n(zz, 2) ** 1.4 * 420)) / 26) * 26 : s * (46 + n(zz, 2) * 330),
      g = soil(leg, x, z),
      y = land(leg, x, z),
      r = n(zz, 3),
      at = (dx: number, dy: number, dz = 0) => put(x + dx, y + dy, z + dz);
    if (city) {
      if (g < 0.03 || g > 0.24 || fbm([x / 170, 2, z / 170], 1, 5, 2) < -0.08) continue;
      const w = 6 + n(zz, 5) * 5,
        t = 9 + r ** 3 * 74,
        c = ['#8fb6cc', '#6f97b8', '#a8b4c4', '#74b8b0'][Math.floor(n(zz, 6) * 4)];
      m.tube(at(0, -3), at(0, t), w, w * (n(zz, 7) > 0.6 ? 0.72 : 1), 4, c, { dark: 0.14, lit: 0.5 });
      if (t > 34) m.tube(at(0, t), at(0, t + 9), w * 0.45, 0.3, 4, c, { dark: 0.16, lit: 0.5 });
      if (z - go < 420) for (let f = 1; f * 7 < t; f++) if (n(zz + f, 8) > 0.3) m.lines([[at(-w * 0.62, f * 7, -w * 0.62 - 0.3), at(w * 0.62, f * 7, -w * 0.62 - 0.3)]], '#ffd27a', 1.1, 0.75, 4);
      continue;
    }
    if (n(zz, 4) > (leg === 'hive' ? 0.75 : 0.45)) continue;
    if (leg === 'hive') m.tube(at(0, -4), at((r - 0.5) * 14, 40 + r * 60), 7 + r * 5, 0.8, 6, '#d9cfae', { dark: 0.14, lit: 0.44 });
    else if (leg === 'moon') m.tube(at(0, -3), at((r - 0.5) * 20, 16 + r * 34), 7 + r * 6, 0.4, 5, r > 0.5 ? '#c9c6ff' : '#8a83e0', { dark: 0.16, lit: 0.5 });
    else if (leg === 'dunes') m.tube(at(0, -4), at(s * 6, 9 + r * 16), 8 + r * 7, 2.5, 5, r > 0.5 ? '#b08a66' : '#c79a5a', { dark: 0.12, lit: 0.46 });
  }
  m.paint();
}
/** a soft puff, drawn once: [lit from above, in shade] */
const puffs: HTMLCanvasElement[] = [];
function puff(k: number) {
  if (puffs[k]) return puffs[k];
  const c = document.createElement('canvas'),
    g = c.getContext('2d')!,
    d = g.createRadialGradient(64, 64, 4, 64, 64, 64),
    col = ['246,250,255', '150,178,222'][k];
  c.width = c.height = 128;
  for (const [t, a] of [[0, 0.95], [0.35, 0.78], [0.62, 0.38], [0.84, 0.1], [1, 0]]) d.addColorStop(t, `rgba(${col},${a})`);
  g.fillStyle = d;
  g.fillRect(0, 0, 128, 128);
  return (puffs[k] = c);
}
/** banks of cloud that you fly up (or down) through: heaps of soft puffs, some thick and some barely there, each gone as it reaches you. Those beyond
    your craft first, then (near) the ones this side of it */
export function clouds(leg: Leg, h: number, go: number, split: number, near: boolean) {
  if (leg !== 'launch' && leg !== 'home') return;
  const list: { c: V3; r: number; a: number; k: number }[] = [],
    few = rec.on ? 5 : 10;
  for (let j = 13; j >= -3; j--) {
    const zz = Math.floor(go / 74) + j;
    for (let s = 0; s < 3; s++) {
      const id = zz * 3 + s,
        thick = 0.16 + 0.84 * n(id, 21) ** 1.5,
        big = 30 + 46 * n(id, 22),
        x = (n(id, 23) - 0.5) * (s ? 760 : 130),
        y = 150 + n(id, 24) * 190,
        z = zz * 74 + n(id, 25) * 74;
      for (let i = 0; i < few; i++) {
        const u = (n(id, i + 40) - 0.5) * 2,
          up = n(id, i + 60) * (1 - u * u),
          r = big * (0.45 + 0.5 * n(id, i + 80)),
          c = cs(x + u * big * 1.9, y + up * big * 0.75 - h, z - go + (n(id, i + 100) - 0.5) * big * 1.3),
          d = c[2];
        if (d < 4 || d > 950 || (d < split) !== near) continue;
        list.push({ c, r, a: thick * Math.min(1, (d - 4) / 70, (950 - d) / 260), k: up < 0.25 ? 1 : 0 });
      }
    }
  }
  if (rec.on) {
    for (const q of list) if (q.a > 0.05) rec.parts.push({ v: [], e: [], col: shade(q.k ? '#7f9ccc' : '#dfeaff', Math.round(q.a * 10) / 14), lw: 0, solid: false, core: { at: q.c, r: q.r * 0.5 } });
    return;
  }
  list.sort((p, q) => q.c[2] - p.c[2]);
  for (const { c, r, a, k } of list) {
    const q = Math.min(1400, (r * F) / c[2]),
      x = W / 2 + (c[0] / c[2]) * F,
      y = H / 2 - (c[1] / c[2]) * F;
    if (x + q < 0 || x - q > W || y + q < 0 || y - q > H) continue;
    ctx.globalAlpha = a * 0.8;
    ctx.drawImage(puff(k), x - q, y - q * 0.72, q * 2, q * 1.44);
  }
  ctx.globalAlpha = 1;
}
/** how far off your craft is */
export const craftOff = (p: V3) => cs(...p)[2];
/** a strip of ground: every face of one colour at once, then the coast along it */
function sheet(fills: Map<string, V3[][]>, edges: [V3, V3][], line: string) {
  if (rec.on) {
    for (const [col, F0] of fills) {
      const v: V3[] = [];
      rec.parts.push({ v, e: [], col, lw: 0.4, quiet: 1, solid: false, fill: col, faces: F0.map((f) => f.map((p) => v.push(cs(...p)) - 1)) });
    }
    if (edges.length) rec.parts.push({ v: edges.flatMap(([a, b]) => [cs(...a), cs(...b)]), e: edges.flatMap((_, i) => [i * 2, i * 2 + 1]), col: line, lw: 0.6, k: 0.5, quiet: 1, solid: false });
    return;
  }
  const trace = (p: V3[], shut: boolean) => {
    const q = clipN(p.map((v) => cs(...v)));
    if (q.length < 2) return;
    q.forEach((c, i) => {
      const x = W / 2 + (c[0] / c[2]) * F,
        y = H / 2 - (c[1] / c[2]) * F;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    if (shut) ctx.closePath();
  };
  ctx.lineJoin = 'round';
  for (const [col, F0] of fills) {
    ctx.beginPath();
    for (const f of F0) trace(f, true);
    ctx.fillStyle = ctx.strokeStyle = col;
    ctx.lineWidth = 0.9;
    ctx.fill();
    ctx.stroke();
  }
  if (!edges.length) return;
  ctx.beginPath();
  for (const e of edges) trace(e, false);
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.3;
  ctx.stroke();
}
/** home: a tunnel's lit mouth in the side of an island, that you fly into (the Kraken's sector begins inside it) */
function mouth(c: Cut) {
  const k = through(c),
    z = 900 - 890 * Math.min(1, k * k * 0.5 + k * 0.5),
    m = new Solid((p) => [p[0], p[1], p[2] + z]),
    R = 17,
    at = (a: number, r: number, d = 0): V3 => [Math.cos(a) * r, Math.sin(a) * r, d];
  m.size = 8;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU,
      b = ((i + 1) / 16) * TAU,
      out = (g: number): V3 => {
        const [x, y] = [Math.cos(g), Math.sin(g)];
        return y > -0.2 ? [x * (150 + 40 * n(Math.round(g * 9))), y * (90 + 50 * n(Math.round(g * 9), 2)), 60] : [x * 190, -height(c) - 6, 30];
      };
    m.face([at(a, R), at(b, R), out(b), out(a)], [0, 0, 200], i % 2 ? '#3f74b8' : '#355f9c', { dark: 0.16, lit: 0.36, two: true });
    m.face([at(a, R), at(b, R), at(b, R * 0.9, 90), at(a, R * 0.9, 90)], [0, 0, 45], '#e08a2a', { dark: 0.12, lit: 0.3, two: true });
  }
  for (let j = 0; j < 5; j++) m.lines([Array.from({ length: 17 }, (_, i) => at((i / 16) * TAU, R * (1 - j * 0.02), j * 20))], '#ffb13d', 2.4 - j * 0.3, 0.9);
  m.paint();
}
/** the air burning round it as it comes in: a bright bow wave, and fire streaming back off its nose, wings and belly */
function fire(c: Cut) {
  const k = burning(c),
    t = S.calm ? 0.4 : legTime(c);
  if (k < 0.02) return;
  const q = craftAt(c),
    [cp, sp] = [Math.cos(q.pitch), Math.sin(q.pitch)],
    /* (its own frame: x right, y up, z ahead) */
    m = new Solid(([x, y, z]) => [q.p[0] + x, q.p[1] + y * cp + z * sp, q.p[2] + z * cp - y * sp]);
  for (let i = 0; i < 54; i++) {
    const a = n(i, 1) * TAU,
      r = 1.2 + n(i, 2) * 3.4,
      u = (n(i, 3) + t * (1.6 + n(i, 4))) % 1,
      z = 7.5 - u * 34,
      w = r * (0.5 + Math.min(1, u * 3) * 0.7),
      len = 3 + n(i, 5) * 6,
      p: V3 = [Math.cos(a) * w * 1.5, Math.sin(a) * w * 0.8 - 0.8, z];
    m.lines([[p, [p[0] * 1.04, p[1] * 1.04, z - len]]], i % 3 ? '#ff7a2e' : i % 2 ? '#ffd08a' : '#ff4a2a', 1.4 + n(i, 6) * 1.6, k * (1 - u) * 0.9);
  }
  for (const [r, a] of [[3.4, 0.95], [5, 0.6], [7, 0.3]]) m.lines([Array.from({ length: 17 }, (_, i): V3 => { const g = -1.75 + (i / 16) * 3.5; return [Math.sin(g) * r * 1.2, -Math.abs(Math.sin(g)) * 0.4 - 0.5, 8.2 - (1 - Math.cos(g)) * r * 1.5]; })], '#ffb45a', 2.6, a * k);
  m.glow([0, -0.4, 7], 4.4, '#ff7a2e', 0.55 * k);
  m.glow([0, -0.8, 1], 6.5, '#ff5a24', 0.25 * k);
  m.paint();
}

export function drawArrive(c: Cut) {
  if (c.out) return drawDepart(c);
  const leg = c.leg!,
    q = craftAt(c),
    t = S.calm ? 0 : legTime(c);
  if (leg === 'ark') {
    /* (whichever is further from you first) */
    const cam = cutCam(c),
      ship = () => ark([0, 0, 0], 0, 0),
      you = () => { if (legTime(c) < SWAP || through(c) < (vr.on ? 2 : 0.93)) drawCraft(q.p, turnTo(c) + Math.PI, legTime(c), q.roll, q.pitch); };
    if (Math.hypot(q.p[0] - cam.x, q.p[1] - cam.y, q.p[2] - cam.z) > Math.hypot(cam.x, cam.y, cam.z)) return you(), ship();
    return ship(), you();
  }
  if (inSpace(c)) {
    if (leg === 'launch') {
      /* (there it is, far off, its mirrors turning toward the world) */
      const m = new Solid((p) => [60 + p[0] * 5, 40 + p[1] * 5, 640 + p[2] * 5]);
      m.size = 5;
      drawNightfall(m, t, { open: 0.7, charge: 0.4, fine: 0 });
      m.paint();
    } else if (leg === 'home') {
      earth(WORLD);
    } else ({ dunes: dustRock, moon: iceMoon, hive: hiveRock })[leg](WORLD);
  } else {
    const go = (S.calm ? 0 : legTime(c) * 190) + 400;
    ground(leg, height(c), go);
    if (leg === 'home') mouth(c);
    clouds(leg, height(c), go, craftOff(q.p), false);
  }
  /* (once you're nearly in your seat, you don't see it from outside) */
  if (leg === 'launch' || inSpace(c) || through(c) < (vr.on ? 2 : 0.93)) drawCraft(q.p, Math.PI, legTime(c), q.roll, q.pitch);
  if (!inSpace(c)) fire(c);
  if (!inSpace(c)) clouds(leg, height(c), (S.calm ? 0 : legTime(c) * 190) + 400, craftOff(q.p), true);
}
