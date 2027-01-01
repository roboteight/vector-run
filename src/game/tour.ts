/* Dev server only: the play-anything page's checklist (levels.html). Everything on that page is ticked off as you meet it in
   play, whichever link you came in by: a scene once it has played out a while, a boss and its sector once the sector is clear.
   And Free play (?free=1): one sector after another, passing over the ones already ticked. */
import { legTo } from './arriveFilm';
import './tickMove';
import { inArkSector, isArkIn, isOrbit } from '../level/orbit';
import { END, H, W } from '../config';
import { spdOf } from '../level/rules';
import { FALL_T } from '../level/crash';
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
export const SCENES: Scene[] = [
  { id: 'crash-1', name: 'Plane crash', at: 4, has: (L) => L.crash, on: () => G.crash && G.crash.t > FALL_T, t: 1 },
  { id: 'train-1', name: 'Armoured train', at: 2, has: (L) => !L.worms && L.train, on: () => !G.L.worms && G.train, t: 8 },
  { id: 'train-sand', name: 'Desert train', at: 11, has: (L) => L.worms && L.train, on: () => G.L.worms && G.train, t: 8 },
  { id: 'convoy-1', name: 'Supply convoy', at: 10, has: (L) => L.convoy && !L.convoy.br, on: () => G.con, t: 2 },
  { id: 'bridge-1', name: 'Bridge escort', at: 5, has: (L) => L.convoy?.br, on: () => G.esc, t: 8 },
  { id: 'flattop', name: 'Aircraft carrier', at: 16, has: (L) => L.flat, on: () => !!G.cv?.flat && ['fight', 'pull', 'crash'].includes(G.cv.ph), t: 6 },
  { id: 'ocean-1', name: 'Ocean and the enemy fleet', at: 16, has: (L) => L.sea, on: () => G.sea?.told && G.L.fleet && G.z > G.L.fleet.z && G.z < G.L.fleet.end, t: 10 },
  { id: 'road-1', name: 'Roadblock', at: 4, has: (L) => L.city?.roads.find((r) => !r.br), on: () => G.L.city?.roads.some((r) => !r.br && (r.done || past(r.z - 30))), t: 0.5 },
  { id: 'art-1', name: 'Friendly artillery', at: 7, has: (L, n) => artAt(L, n, spdOf(n)) != null, on: () => G.art, t: 6 },
  { id: 'city-1-hop-1', name: 'Switching streets', at: 4, has: (L) => L.hops?.some((h) => !h.valley), on: () => G.L.hops?.some((h) => !h.valley && h.told && past(h.z)), t: 0.5 },
  { id: 'valley-1', name: 'Switching valleys', at: 15, has: (L) => L.hops?.some((h) => h.valley), on: () => G.L.hops?.some((h) => h.valley && h.told && past(h.z)), t: 0.5 },
  { id: 'slide-1', name: 'Rockslide', at: 15, has: (L) => L.slides?.[0], on: () => G.L.slides?.some((s) => s.t != null && past(s.z)), t: 0.2 },
  { id: 'rays-1', name: 'Nightfall’s ranging shots', at: 17, has: (L) => L.rays?.[0], on: () => G.L.rays?.some((s) => s.past), t: 0.2 },
  { id: 'orb-1', name: 'Gyre rolls past, close', at: 7, has: (L) => L.orbs?.some((o) => o.kind === 'chase'), on: () => G.orb?.kind === 'chase', t: 4 },
  { id: 'orb-far', name: 'Gyre rolls past, far off', at: 7, has: (L) => L.orbs?.some((o) => o.kind === 'far'), on: () => G.orb?.kind === 'far', t: 4 },
  { id: 'krak-1', name: 'Kraken’s shadow', at: 15, has: (L) => L.kraks?.some((o) => o.kind === 'shadow'), on: () => G.kr?.kind === 'shadow', t: 4 },
  { id: 'worm-far', name: 'Worm on the horizon', at: 11, has: (L) => L.worms, on: () => G.wrm?.kind === 'far', t: 6 },
  { id: 'worm-swim', name: 'Worm swims beside you', at: 11, has: (L) => L.worms, on: () => G.wrm?.kind === 'swim', t: 8 },
  { id: 'worm-bore', name: 'Through the worm’s tunnel', at: 11, has: (L) => L.bore, on: () => !!G.L.bore && G.z > G.L.bore[0] + 60 && G.z < G.L.bore[1], t: 6 },
  { id: 'worm-leap', name: 'Worm arches over you', at: 11, has: (L) => L.worms, on: () => G.wrm?.kind === 'leap', t: 8 },
  { id: 'worm-maw', name: 'Worm’s jaws ahead', at: 11, has: (L) => L.worms, on: () => G.wrm?.kind === 'maw', t: 9 },
  { id: 'worm-key', name: 'Carrier climbs away into space', at: 11, has: (L) => L.worms, on: () => (G.L.said ?? 0) > 1 && !!G.cv, t: 3 },
  { id: 'widow-far', name: 'Widow on the horizon', at: 9, has: (_, n) => n === 9, on: () => G.wid?.b.kind === 'widow' && G.wid.t > 0, t: 6 },
  { id: 'ice-cross', name: 'Icebreaker smashes through a ridge', at: 12, has: (L) => L.moon, on: () => !!G.wid?.pass, t: 6 },
  { id: 'ice-arch', name: 'Shoot down an ice bridge', at: 12, has: (L) => L.moon, on: () => !!G.L.moon?.ice.some((q) => q.fall != null), t: 1 },
  { id: 'cave-1', name: 'Into the Ice caves', at: 13, has: (L) => L.cav, on: () => G.L.cav && G.z > 900, t: 10 },
  { id: 'cave-in', name: 'Outrun the cave-in', at: 13, has: (L) => L.cav, on: () => G.L.cav?.say === 2, t: 1 },
  { id: 'cave-tite', name: 'Shoot down a stalactite', at: 13, has: (L) => L.cav, on: () => !!G.L.cav?.ice.some((q) => q.k === 'tite' && q.fall != null), t: 0.5 },
  { id: 'white-far', name: 'Whiteout breaks out of the ice', at: 13, has: (L) => L.cav, on: () => G.wid?.b.kind === 'whiteout', t: 4 },
  { id: 'hive-1', name: 'Into the Hive city', at: 14, has: (L) => L.hive, on: () => G.L.hive && G.z > 500, t: 10 },
  { id: 'hive-door', name: 'Open a living door', at: 14, has: (L) => L.hive, on: () => G.L.gates.some((g) => g.iris && g.gone), t: 1 },
  { id: 'hive-bridge', name: 'Shoot down a bone bridge', at: 14, has: (L) => L.hive, on: () => !!G.L.hive?.sc.some((q) => q.fall != null), t: 1 },
  { id: 'hive-chase', name: 'Bring down the carrier with the key', at: 14, has: (L) => L.hive, on: () => G.L.hive?.down, t: 2 },
  { id: 'queen-far', name: 'Hive Queen’s entrance', at: 14, has: (L) => L.hive, on: () => G.wid?.b.kind === 'hivequeen', t: 5 },
  { id: 'lev-far', name: 'Leviathan’s entrance', at: 16, has: (_, n) => n === 16, on: () => G.wid?.b.kind === 'leviathan', t: 5 },
  { id: 'bastion-far', name: 'Bastion’s entrance', at: 1, has: (_, n) => n === 1, on: () => G.wid?.b.kind === 'bastion', t: 5 },
  { id: 'key-film', name: 'The firing key is stolen (scene after the Storm Crow)', at: 10, has: (_, n) => n === 10, on: () => G.cut?.film?.k === 'key', t: 4 },
  { id: 'sink-film', name: 'The firing key sinks (scene after the Kraken)', at: 15, has: (_, n) => n === 15, on: () => G.cut?.film?.k === 'sink', t: 4 },
  { id: 'snatch-film', name: 'The firing key is snatched (scene after the Leviathan)', at: 16, has: (_, n) => n === 16, on: () => G.cut?.film?.k === 'snatch', t: 4 },
  { id: 'ice-film', name: 'The Icebreaker falls through the ice (scene)', at: 12, has: (_, n) => n === 12, on: () => G.cut?.film?.k === 'ice', t: 4 },
  { id: 'arrive-film', name: 'Coming down onto a new world (scene)', at: 11, has: (_, n) => !!legTo(n), on: () => G.cut?.film?.k === 'arrive', t: 6 },
  { id: 'kraken-film', name: 'Kraken’s satellite scene', at: 15, has: (_, n) => n === 15, on: () => !!G.cut, t: 4 },
  { id: 'vesper-far', name: 'Vesper’s entrance', at: 6, has: (_, n) => n === 6, on: () => G.wid?.b.kind === 'vesper', t: 5 },
  { id: 'crow-far', name: 'Storm Crow comes back', at: 10, has: (_, n) => n === 10, on: () => G.wid?.b.kind === 'stormcrow', t: 5 },
  { id: 'vesper-towers', name: 'The Vesper among the towers', at: 6, has: (_, n) => n === 6, on: () => G.af?.towers && G.af.ph === 'fight', t: 20 },
  { id: 'maw-far', name: 'Maw’s entrance', at: 2, has: (_, n) => n === 2, on: () => G.wid?.b.kind === 'maw', t: 5 },
  { id: 'reaper-far', name: 'Reaper’s entrance', at: 3, has: (_, n) => n === 3, on: () => G.wid?.b.kind === 'reaper', t: 5 },
  { id: 'hydra-far', name: 'Hydra’s entrance', at: 4, has: (_, n) => n === 4, on: () => G.wid?.b.kind === 'hydra', t: 5 },
  { id: 'iron-far', name: 'Ironclad’s entrance', at: 8, has: (_, n) => n === 8, on: () => G.wid?.b.kind === 'ironclad', t: 5 },
  { id: 'slabs-1', name: 'Falling skybridge pieces', at: 4, has: (L) => L.city?.spans.length, on: () => G.L.city?.spans.some((s) => s.slabs), t: 1 },
  { id: 'carrier-wreck', name: 'Wrecked carrier beside the track', at: 7, has: (L) => L.carriers.length, on: () => G.wrk, t: 4 },
  { id: 'krak-smash', name: 'Kraken smashes the boats', at: 15, has: (L) => L.kraks?.some((o) => o.kind === 'smash'), on: () => G.kr?.kind === 'smash', t: 6 },
  { id: 'boss-stormcrow-mid-1', name: 'Storm Crow mid-sector attack', at: 10, has: (L, n) => L.mid && BORDER[(n - 1) % BORDER.length] === 'stormcrow', on: () => G.boss?.mid && G.boss.kind === 'stormcrow', t: 8 },
  ...(
    [
      ['warden', 'Wardens', 1],
      ['grub', 'Horned crystals', 1],
      ['wisp', 'Spike mines', 1],
      ['orb', 'Spiked hulk', 4],
      ['worm', 'Neon worm', 2],
      ['dragon', 'Rose dragon', 4],
      ['eel', 'Giant eel', 8],
      ['hound', 'Buzz Hounds', 3],
      ['creeper', 'Roof creepers', 13],
    ] as const
  ).map(([k, name, at]): Scene => ({ id: `meet-${k}`, name, at, has: (L) => meets(L, k), on: () => inView(k), t: 0.6 })),
  { id: 'war-shape', name: 'War Machine: its tower', at: 17, has: () => false, on: () => G.boss?.kind === 'warmachine' && (G.boss.twr ?? 0) > 0.8, t: 3 },
  { id: 'orbit-1', name: 'Into orbit', at: 18, has: (_, n) => isOrbit(n), on: () => isOrbit(G.sector) && !G.boss && G.z > 600, t: 10 },
  { id: 'ark-1', name: 'Into the Ark Citadel', at: 19, has: (_, n) => isArkIn(n), on: () => inArkSector() && !G.boss && !G.flee && G.z > 700, t: 15 },
  { id: 'dock-1', name: 'Fighters launching off their racks', at: 19, has: (_, n) => isArkIn(n), on: () => G.dkSaid && !G.boss, t: 6 },
  { id: 'ark-film', name: 'The Ark blows up behind you (scene)', at: 19, has: (_, n) => isArkIn(n), on: () => G.cut?.film?.k === 'ark', t: 7 },
  { id: 'flee-1', name: 'Escape from the Ark', at: 19, has: (_, n) => isArkIn(n), on: () => G.flee, t: 15 },
  { id: 'post-1', name: 'Gun posts with missiles', at: 3, has: (L) => L.towers.some((t) => !t.tall), on: () => G.L.towers.some((t) => !t.tall && past(t.z - 30)), t: 0.5 },
  { id: 'dogfight', name: 'Dogfight with a carrier', at: 3, has: () => false, on: () => G.af && !G.af.bs && !!G.cv && !G.cv.flat && !G.cut && G.af.ph !== 'offer', t: 8 },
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
  if (G.dfOnly || G.endless) return;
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

