/* The ending: the last boss is down, and you're shown from outside for the first time, flying home with your squadron in one unbroken flight over the
   mountains, a lagoon, the suspension bridge, a crevasse and the city, and out to sea, under fireworks all the way, with sparks drifting down past you.
   Nothing can hurt you and there's nothing to shoot. Skip ends it at any time. (Drawn by render/finale.ts.) With Reduce motion on, the view holds
   steady, nobody rolls, and the fireworks are fewer and slower. */
import { crunch, tone } from '../audio/sfx';
import { $, announce } from '../dom';
import { buildCity, districts } from '../level/city';
import { build } from '../level/generate';
import { placeLagoonBoats } from '../level/ocean';
import { dX, ease, X, Y, zoneAt } from '../level/track';
import { stepFx } from '../render/fx';
import { S } from '../settings';
import { G, mode, setMode } from '../state';
import type { Biome, Level, V3 } from '../types';
import { stepCity } from './city';
import { stepNavy } from './navy';
import { enter } from './run';

/** how fast it flies, where each landscape begins, and how long it lasts (seconds) */
const V = 80,
  LANDS: [number, Biome][] = [[-60, 'field'], [420, 'lake'], [860, 'bridge'], [1500, 'lake'], [1660, 'canyon'], [2200, 'city'], [3080, 'lake']],
  SEA = 3080,
  SPAN = 3620,
  LAST = 52,
  /** when the squadron breaks formation, and you pull away */
  PART = 46;
/** firework colours (cyan is yours alone) */
export const COLS = ['#ff4a5e', '#ffd23d', '#ff52ea', '#6dff8a', '#ff9a3d', '#a78bff', '#5b8cff'];

export interface Burst { at: V3; t: number; up: number; life: number; r: number; col: string; col2: string; n: number; spin: number; drop: number }
export interface Bit { x: number; y: number; z: number; a: number; va: number; ph: number; s: number; col: string }
/** one of the four craft: across, up and ahead of the camera's own line, its roll, nose up, and turn */
export interface Flier { x: number; y: number; dz: number; roll: number; pitch: number; yaw: number }
export interface Fin { t: number; fw: Burst[]; next: number; bits: Bit[]; you: Flier; guard: Flier[]; done: () => void; side: number }

const any = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
/** a level with no enemies in it: the landscapes in turn */
function route(): Level {
  const seed = 1977,
    n = 3,
    L = build(seed, n, null, [], true);
  L.len = 9000;
  L.zones = LANDS.map(([z0, b]) => ({ z0, b }));
  L.forks = [];
  L.flags = [];
  L.gates = [];
  L.towers = [];
  L.secrets = [];
  L.carriers = [];
  L.drops = [];
  L.allies = [];
  L.pylons = [];
  L.deco = [];
  L.sea = { z0: SEA, forts: [], ships: [], br: SPAN };
  L.convoy = { z: 860, end: 1500, br: { z0: 860, z1: 1500, stops: [] } };
  districts(L, seed, n);
  for (const q of L.zones) if (q.b === 'city') q.dk = 0;
  const C = buildCity(L, seed, n);
  if (C) {
    /* (just the buildings and the traffic: no guns or roadblocks, and nothing in the avenue) */
    C.guns = [];
    C.roads = [];
    C.spans = [];
    C.wires = [];
    C.blocks = C.blocks.filter((b) => b.x0 > 11 || b.x1 < -11 || b.top < -14);
  }
  L.city = C;
  L.hops = [];
  L.slides = [];
  placeLagoonBoats(L, seed, n, V);
  L.waves = [];
  const far = ['cruise', 'cargo', 'flattop', 'cruise', 'tanker', 'cargo'] as const,
    near = ['speedboat', 'racer', 'tug', 'coastguard', 'speedboat', 'racer'] as const;
  far.forEach((k, i) => L.sea!.ships.push({ k, z: SEA + 330 + i * 260, x: (i % 2 ? -1 : 1) * (190 + (i % 3) * 40), dir: i % 2 ? 1 : -1, far: 1 }));
  near.forEach((k, i) => L.sea!.ships.push({ k, z: SEA + 200 + i * 190, x: (i % 2 ? 1 : -1) * (42 + (i % 3) * 12), dir: 1 }));
  L.sea.ships.sort((a, b) => a.z - b.z);
  return L;
}

/** "Victory", as it begins: it swells in, holds, and fades (with Reduce motion on it only fades) */
export const TITLE = 5.5;
function title(t: number) {
  const e = $<HTMLElement>('#fin-t'),
    k = Math.max(0, Math.min(1, (t - 0.3) / 0.9, (TITLE - t) / 1));
  e.style.opacity = String(k);
  e.style.transform = S.calm ? '' : `scale(${(0.8 + 0.2 * ease(Math.max(0, Math.min(1, (t - 0.3) / 0.9))) + t * 0.012).toFixed(3)})`;
  if (t > TITLE) e.hidden = true;
}
/** the credits, one after another once "Victory" has gone: when each comes up, what for, who, and a line under it */
const CREDITS: [number, string, string, string][] = [
  [10, 'Created and directed by', 'Chris Simari', 'chrissimari.com'],
  [17.4, 'Designed and built with', 'Claude', 'by Anthropic'],
  [24.8, 'Original soundtrack by', 'Chris Simari', 'produced with Google Gemini'],
  [32.2, 'With love and thanks to', 'Bunny & Fiona', 'my two beautiful boxers, for their patience and background snoring while I worked on this game'],
  [39.6, 'Thank you for flying', 'Vector Run', 'chrissimari.com'],
];
/** how long each stays up */
const CREDIT_T = 7;
/** the one up now, if any, and how strongly it shows */
export function creditNow(t: number) {
  const c = CREDITS.find(([a]) => t >= a && t < a + CREDIT_T);
  return c ? { as: c[1], who: c[2], more: c[3], k: Math.min(1, (t - c[0]) / 0.9, (c[0] + CREDIT_T - t) / 0.9) } : null;
}
let shown = '';
function credits(t: number) {
  const e = $<HTMLElement>('#fin-c'),
    c = creditNow(t),
    id = c ? c.as : '';
  if (id !== shown) {
    shown = id;
    e.hidden = !c;
    if (c) {
      e.querySelector('.as')!.textContent = c.as;
      e.querySelector('.who')!.textContent = c.who;
      e.querySelector('.more')!.textContent = c.more;
      announce(`${c.as} ${c.who}, ${c.more}.`);
    }
  }
  if (c) e.style.opacity = String(c.k);
}
const still = (): Flier => ({ x: 0, y: 0, dz: 30, roll: 0, pitch: 0, yaw: 0 });
/** start it. done runs when it's over, or skipped */
export function startFinale(done: () => void) {
  const { shield } = G;
  enter(route());
  G.shield = shield;
  G.z = 0;
  G.v = V;
  G.roll = G.droll = G.off = G.dhold = 0;
  G.flo = [0, 0];
  G.shx = G.shy = 0;
  G.live = false;
  G.fin = { t: 0, fw: [], next: 0.8, bits: Array.from({ length: S.calm ? 26 : 110 }, () => bit(4 + Math.random() * 50)), you: still(), guard: [still(), still(), still()], done, side: 1 };
  G.afk = 1;
  setMode('end');
  $('#hud').hidden = true;
  $('#fin-t').hidden = false;
  title(0);
  const b = $<HTMLButtonElement>('#fin-skip');
  b.hidden = $('#fin-pause').hidden = false;
  b.focus({ preventScroll: true });
  announce('Victory! You fly home with your squadron, over the mountains, the bridge, the city and out to sea, under fireworks. Choose Skip to end it, or Pause for more choices.');
}
/** everything over the view put away: it's over, or paused */
function veil() {
  $('#fin-skip').hidden = $('#fin-pause').hidden = $('#fin-t').hidden = $('#fin-c').hidden = true;
  shown = '';
}
/** hold it while the pause menu is up, and carry on from the same place */
export function holdFinale() {
  setMode('pause');
  veil();
}
export function goFinale() {
  setMode('end');
  $('#fin-t').hidden = G.fin!.t > TITLE;
  $('#fin-skip').hidden = $('#fin-pause').hidden = false;
  $('#fin-skip').focus({ preventScroll: true });
}
export function endFinale() {
  if (mode !== 'end' || !G.fin) return;
  veil();
  G.afk = 0;
  G.fin.done();
}
$('#fin-skip').addEventListener('click', endFinale);

/** a falling spark, somewhere in front of the camera */
const bit = (z: number, y = (Math.random() - 0.4) * z * 1.5): Bit => ({ x: (Math.random() - 0.5) * 2 * (7 + z * 0.8), y, z, a: Math.random() * 6, va: (Math.random() - 0.5) * 7, ph: Math.random() * 6, s: 0.09 + Math.random() * 0.12, col: any(COLS) });

/** where each of the squadron flies, from you: closer in where there's less room, and above you between the canyon walls */
const FORM: Record<'open' | 'close' | 'rock', V3[]> = {
  open: [[-13, 1.2, 9], [13, 1.2, 9], [0, 7.2, 19]],
  close: [[-8, 2.6, 13], [8, 2.6, 13], [0, 6.6, 24]],
  rock: [[-8, 6, 13], [8, 6, 13], [0, 11, 24]],
};
const formAt = (z: number) => {
  const b = zoneAt(G.L, z);
  return b === 'canyon' ? FORM.rock : b === 'bridge' || b === 'city' ? FORM.close : FORM.open;
};
/** a barrel roll that starts at a and takes d seconds: how far round it is */
const spin = (t: number, a: number, d = 1.3) => (S.calm ? 0 : t <= a || t >= a + d ? 0 : Math.PI * 2 * ease((t - a) / d));

export function stepFinale(rdt: number) {
  const f = G.fin!;
  f.t += rdt;
  const t = f.t,
    calm = S.calm,
    k = Math.min(1, rdt * 1.5);
  G.z += V * rdt;
  /* (up out of the dark, slowly) */
  G.afk = 1 - ease(Math.min(1, t / 2.6));
  title(t);
  credits(t);
  stepCity(rdt, false);
  stepNavy(rdt, false);
  stepFx(rdt);
  /* the camera: a little behind and above you, drifting from side to side. In a crevasse it keeps to the middle */
  const tight = zoneAt(G.L, G.z + 20) === 'canyon' ? 0.35 : 1;
  G.dx += ((calm ? 0 : Math.sin(t * 0.34) * 5 * tight) - G.dx) * k;
  G.lift = (G.lift ?? 0) + (3.4 + (calm ? 0 : Math.sin(t * 0.23 + 1) * 1.5) - (G.lift ?? 0)) * k;
  /* you, rolling now and then for the joy of it; and at the end you pull away */
  const off = Math.max(0, t - PART),
    y = f.you,
    form = formAt(G.z + 60),
    turnAt = (dz: number) => Math.atan(dX(G.z + dz)),
    lean = (dz: number) => (calm ? 0 : Math.max(-0.5, Math.min(0.5, (dX(G.z + dz + 30) - dX(G.z + dz)) * -5)));
  y.x = calm ? 0 : Math.sin(t * 0.5) * 2;
  y.y = -1.2 + (calm ? 0 : Math.sin(t * 0.8) * 0.5) + off * off * 0.5;
  y.dz = 27 + off * off * 7;
  y.yaw = turnAt(y.dz);
  y.pitch = Math.min(0.35, off * 0.1);
  y.roll = lean(y.dz) + (calm ? 0 : Math.cos(t * 0.5) * -0.12) + spin(t, 8.5) + spin(t, 36.2) + spin(t, PART + 1);
  f.guard.forEach((g, i) => {
    const [a, b, c] = form[i],
      s = i === 0 ? -1 : 1,
      /* (they come up from behind to join you, and peel away at the end: left, right and straight up) */
      join = 1 - ease(Math.max(0, Math.min(1, (t - 1.6 - i * 0.9) / 2.6)));
    if (t < rdt * 2) (g.x = a), (g.y = b), (g.dz = 27 + c);
    g.x += (a - g.x) * k;
    g.y += (b - g.y) * k;
    g.dz += (27 + c - g.dz) * k;
    g.yaw = turnAt(27 + c);
    g.pitch = Math.min(0.5, off * (i === 2 ? 0.22 : 0.08));
    g.roll = lean(27 + c) + (calm ? 0 : Math.sin(t * 0.7 + i * 2) * 0.1) + s * spin(t, 20.6 + i * 0.45) + s * spin(t, 41 + i * 0.35) + (off && i < 2 ? -s * Math.min(0.9, off * 0.8) : 0);
    const o = off * off * 2.6;
    guardAt[i] = [g.x + (calm ? 0 : Math.sin(t * 0.6 + i * 1.7) * 0.6) + (i < 2 ? s * o * 2 : 0) + (i === 2 ? 1 : s) * join * 22, g.y + (calm ? 0 : Math.sin(t * 0.9 + i) * 0.4) + (i === 2 ? o * 1.6 : o * 0.5) + join * (i === 2 ? 14 : 2), g.dz - join * 48 + off * off * 5];
  });
  /* fireworks */
  if ((f.next -= rdt) <= 0 && t < LAST - 1.5) {
    f.next = (calm ? 1.5 : t > PART - 5 ? 0.32 : 0.5) * (0.7 + Math.random() * 0.6);
    const z = G.z + V * 1 + 95 + Math.random() * 120,
      s = (f.side = -f.side),
      rock = zoneAt(G.L, z) === 'canyon';
    f.fw.push({
      at: [X(z) + s * (rock ? 6 + Math.random() * 20 : 12 + Math.random() * 62), Y(z) + (rock ? 46 : 27) + Math.random() * 34, z],
      t: 0,
      up: 0.9,
      life: calm ? 3.4 : 2.4,
      r: 19 + Math.random() * 17,
      col: any(COLS),
      col2: any(COLS),
      n: calm ? 30 : 56,
      spin: Math.random() * 6,
      drop: 3 + Math.random() * 3,
    });
    tone(320, 900, 0.8, 'sine', 0.012);
  }
  for (const b of f.fw) {
    const was = b.t;
    b.t += rdt;
    if (was < b.up && b.t >= b.up) crunch(0.16, 0.7, 520);
  }
  f.fw = f.fw.filter((b) => b.t < b.up + b.life && b.at[2] > G.z + 2);
  /* sparks drifting down past the camera */
  for (const [i, b] of f.bits.entries()) {
    b.y -= (calm ? 1.1 : 2.6 + b.s * 8) * rdt;
    b.z -= (calm ? 0.6 : 5) * rdt;
    b.x += calm ? 0 : Math.sin(t * 1.3 + b.ph) * 1.1 * rdt;
    b.a += calm ? 0 : b.va * rdt;
    if (b.z < 2.2 || b.y < -(4 + b.z * 0.56)) f.bits[i] = bit(b.z < 2.2 ? 30 + Math.random() * 26 : 4 + Math.random() * 50, 0), (f.bits[i].y = 3 + f.bits[i].z * (0.56 + Math.random() * 0.8));
  }
  if (t >= LAST) endFinale();
}
/** where the squadron is this frame: across, up, ahead */
export const guardAt: V3[] = [];
