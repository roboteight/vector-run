/* Dev server only: the play-anything page's checklist (levels.html). Everything on that page is ticked off as you meet it in
   play, whichever link you came in by: a scene once it has played out a while, a boss and its sector once the sector is clear.
   And Free play (?free=1): one sector after another, passing over the ones already ticked, each laid out to hold as many of
   the scenes you haven't met as it can. */
import { isArkIn, isOrbit } from '../level/orbit';
import { END, H, W } from '../config';
import { spdOf } from '../level/rules';
import { FALL_T } from '../level/crash';
import { level } from '../level/generate';
import { popText } from '../render/fx';
import { G, mode } from '../state';
import type { Level, Wave } from '../types';
import { artAt } from './artillery';
import { BORDER, bossLoop } from './bossShape';

/** (the page lists the sectors up to the end of the game) */
const LAST = Math.min(26, END);
const got = (id: string) => {
  try {
    return localStorage.getItem(`played-${id}`) === '1';
  } catch {
    return false;
  }
};
function tick(id: string) {
  if (got(id)) return false;
  try {
    localStorage.setItem(`played-${id}`, '1');
  } catch {
    /* storage blocked */
  }
  return true;
}

/** an enemy redrawn or new: whether a layout holds it (a pack of Wardens is a wave of hulks with mini set), and whether one's in plain view (from well off, as a good gun has most of them before they're near) */
export const meets = (L: Level, k: string) => L.waves.some((w) => waveIs(w, k));
export const waveIs = (w: Wave, k: string) => (k === 'warden' ? !!w.mini : w.type === k && !w.mini);
const inView = (k: string) => G.en.some((e) => (k === 'warden' ? !!e.wd : e.type === k && !e.wd) && !e.gone && !e.sub && e.z - G.z < 170 && e.z > G.z);
/** each scene, by its name on the page: what to call it, the sector it's at home in, whether a layout holds it, whether it's
    going on now, and for how many seconds before it counts */
interface Scene {
  id: string;
  name: string;
  at: number;
  has: (L: Level, n: number) => unknown;
  on: () => unknown;
  t: number;
}
const past = (z: number) => G.z > z && G.z < z + 60;
const SCENES: Scene[] = [
  { id: 'crash-1', name: 'Plane crash', at: 5, has: (L) => L.crash, on: () => G.crash && G.crash.t > FALL_T, t: 1 },
  { id: 'train-1', name: 'Armoured train', at: 2, has: (L) => L.train, on: () => G.train, t: 8 },
  { id: 'convoy-1', name: 'Supply convoy', at: 10, has: (L) => L.convoy && !L.convoy.br, on: () => G.con, t: 2 },
  { id: 'bridge-1', name: 'Bridge escort', at: 9, has: (L) => L.convoy?.br, on: () => G.esc, t: 8 },
  { id: 'ocean-1', name: 'Ocean and the enemy fleet', at: 12, has: (L) => L.sea, on: () => G.sea?.told && G.L.fleet && G.z > G.L.fleet.z && G.z < G.L.fleet.end, t: 10 },
  { id: 'road-1', name: 'Roadblock', at: 5, has: (L) => L.city?.roads.find((r) => !r.br), on: () => G.L.city?.roads.some((r) => !r.br && (r.done || past(r.z - 30))), t: 0.5 },
  { id: 'art-1', name: 'Friendly artillery', at: 5, has: (L, n) => artAt(L, n, spdOf(n)) != null, on: () => G.art, t: 6 },
  { id: 'city-1-hop-1', name: 'Switching streets', at: 5, has: (L) => L.hops?.some((h) => !h.valley), on: () => G.L.hops?.some((h) => !h.valley && h.told && past(h.z)), t: 0.5 },
  { id: 'valley-1', name: 'Switching valleys', at: 11, has: (L) => L.hops?.some((h) => h.valley), on: () => G.L.hops?.some((h) => h.valley && h.told && past(h.z)), t: 0.5 },
  { id: 'slide-1', name: 'Rockslide', at: 2, has: (L) => L.slides?.[0], on: () => G.L.slides?.some((s) => s.t != null && past(s.z)), t: 0.2 },
  { id: 'orb-1', name: 'Gyre rolls past, close', at: 8, has: (L) => L.orbs?.some((o) => o.kind === 'chase'), on: () => G.orb?.kind === 'chase', t: 4 },
  { id: 'orb-far', name: 'Gyre rolls past, far off', at: 8, has: (L) => L.orbs?.some((o) => o.kind === 'far'), on: () => G.orb?.kind === 'far', t: 4 },
  { id: 'krak-1', name: 'Kraken’s shadow', at: 11, has: (L) => L.kraks?.some((o) => o.kind === 'shadow'), on: () => G.kr?.kind === 'shadow', t: 4 },
  { id: 'widow-far', name: 'Widow on the horizon', at: 3, has: (_, n) => n === 3, on: () => G.wid?.b.kind === 'widow' && G.wid.t > 0, t: 6 },
  { id: 'lev-far', name: 'Leviathan’s entrance', at: 12, has: (_, n) => n === 12, on: () => G.wid?.b.kind === 'leviathan', t: 5 },
  { id: 'bastion-far', name: 'Bastion’s entrance', at: 1, has: (_, n) => n === 1, on: () => G.wid?.b.kind === 'bastion', t: 5 },
  { id: 'kraken-film', name: 'Kraken’s satellite scene', at: 11, has: (_, n) => n === 11, on: () => !!G.cut, t: 4 },
  { id: 'iron-far', name: 'Ironclad’s entrance', at: 9, has: (_, n) => n === 9, on: () => G.wid?.b.kind === 'ironclad', t: 5 },
  { id: 'slabs-1', name: 'Falling skybridge pieces', at: 5, has: (L) => L.city?.spans.length, on: () => G.L.city?.spans.some((s) => s.slabs), t: 1 },
  { id: 'carrier-wreck', name: 'Wrecked carrier beside the track', at: 7, has: (L) => L.carriers.length, on: () => G.wrk, t: 4 },
  { id: 'krak-smash', name: 'Kraken smashes the boats', at: 11, has: (L) => L.kraks?.some((o) => o.kind === 'smash'), on: () => G.kr?.kind === 'smash', t: 6 },
  { id: 'boss-stormcrow-mid-1', name: 'Storm Crow mid-sector attack', at: 10, has: (L, n) => L.mid && BORDER[(n - 1) % BORDER.length] === 'stormcrow', on: () => G.boss?.mid && G.boss.kind === 'stormcrow', t: 8 },
  ...(
    [
      ['warden', 'Wardens', 1],
      ['grub', 'Horned crystals', 1],
      ['wisp', 'Spike mines', 1],
      ['orb', 'Spiked hulk', 4],
      ['worm', 'Neon worm', 2],
      ['dragon', 'Rose dragon', 4],
      ['eel', 'Giant eel', 6],
      ['hound', 'Robot dogs', 3],
    ] as const
  ).map(([k, name, at]): Scene => ({ id: `meet-${k}`, name, at, has: (L) => meets(L, k), on: () => inView(k), t: 0.6 })),
  { id: 'war-shape', name: 'War Machine: second shape', at: 13, has: () => false, on: () => G.boss?.kind === 'warmachine' && (G.boss.xf ?? 0) >= 1, t: 3 },
  { id: 'orbit-1', name: 'Into orbit', at: 14, has: (_, n) => isOrbit(n), on: () => isOrbit(G.sector) && !G.boss && G.z > 600, t: 10 },
  { id: 'ark-1', name: 'Into the Ark Citadel', at: 15, has: (_, n) => isArkIn(n), on: () => isArkIn(G.sector) && !G.boss && !G.flee && G.z > 700, t: 15 },
  { id: 'dock-1', name: 'Fighters launching off their racks', at: 15, has: (_, n) => isArkIn(n), on: () => G.dkSaid && !G.boss, t: 6 },
  { id: 'flee-1', name: 'Escape from the Ark', at: 15, has: (_, n) => isArkIn(n), on: () => G.flee, t: 15 },
  { id: 'post-1', name: 'Gun posts with missiles', at: 3, has: (L) => L.towers.some((t) => !t.tall), on: () => G.L.towers.some((t) => !t.tall && past(t.z - 30)), t: 0.5 },
  { id: 'dogfight', name: 'Dogfight with a carrier', at: 3, has: () => false, on: () => G.af && !G.af.bs && G.af.ph !== 'offer', t: 8 },
];

let run: object | null = null,
  began = 0,
  seen: Record<string, number> = {};
/** every frame of play */
export function stepTour(rdt: number) {
  if (!G.live || mode !== 'play') return;
  if (run !== G) {
    run = G;
    began = 0;
    seen = {};
  }
  /* (flown from its beginning, not joined part-way by a link) */
  if (G.z < 60) began = G.sector;
  for (const s of SCENES) {
    if (!s.on() || got(s.id)) continue;
    seen[s.id] = (seen[s.id] ?? 0) + rdt;
    if (seen[s.id] >= s.t && tick(s.id)) popText(W / 2, H * 0.4, `Ticked off: ${s.name}`, '#7fffd4', 2);
  }
}
/** the sector is clear: its boss is ticked, and the sector too if you flew it from the start (or carried on from a checkpoint) */
export function tourClear(resumed: boolean) {
  if (G.dfOnly) return;
  tick(`boss-${BORDER[(G.sector - 1) % BORDER.length]}${bossLoop(G.sector) ? '-prime-1' : ''}`);
  if (began === G.sector || resumed) tick(`sector-${G.sector}`);
}

/** Free play: is any sector still to be flown? */
export const tourLeft = () => Array.from({ length: LAST }, (_, i) => i + 1).some((n) => !got(`sector-${n}`));

/** Free play: the next sector after this one that isn't ticked, going round to the start again; with them all ticked, the home of a
    scene you haven't met; with nothing left at all, simply the next */
export function tourSector(after: number): number {
  for (let i = 0; i < LAST; i++) {
    const n = ((after + i) % LAST) + 1;
    if (!got(`sector-${n}`)) return n;
  }
  return SCENES.find((s) => !got(s.id) && s.at !== after)?.at ?? (after % LAST) + 1;
}
/** Free play: of a number of layouts for this sector, the one with the most scenes you haven't met */
export function tourSeed(seed: number, n: number): number {
  const want = SCENES.filter((s) => !got(s.id));
  let best = seed,
    most = 0;
  const until = performance.now() + 700;
  for (let i = 0; want.length && i < 60 && performance.now() < until; i++) {
    const L = level(seed + i, n, false),
      k = want.filter((s) => s.has(L, n)).length;
    if (k > most) [best, most] = [seed + i, k];
  }
  return best;
}
