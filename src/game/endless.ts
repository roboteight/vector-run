/* Endless mode: one life, and sector after sector made up fresh by the generator, in an order that's different every run. First the early bosses, shuffled,
   then the later ones, then all of them again as Primes, then Omegas, for as long as you last. The sectors laid out by hand (the hive's worlds, orbit and the
   Ark Citadel) belong to the story, and aren't in it; nor are the story's films, or checkpoints. Your saved run is left alone. */
import { voicesAfresh } from '../audio/voice';
import { rng } from '../level/rng';
import { G } from '../state';
import type { BossKind } from '../types';
import { BORDER } from './bossShape';
import { makeRun } from './run';

const EARLY: BossKind[] = ['bastion', 'maw', 'reaper', 'hydra', 'juggernaut', 'vesper'],
  LATE: BossKind[] = ['gyre', 'ironclad', 'widow', 'stormcrow', 'kraken', 'leviathan', 'warmachine'],
  /** any of these can come first */
  OPENERS = 3;

/** the sector (as the normal game numbers them) that comes d-th, from 1 */
export function endlessSector(seed: number, d: number): number {
  const lap = Math.floor((d - 1) / (EARLY.length + LATE.length)),
    r = rng(seed + lap * 7717 + 99),
    mix = <T>(l: T[]) => l.map((x) => [r(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  let run: BossKind[];
  if (lap) {
    run = mix([...EARLY, ...LATE]);
    /* (never the boss you've just beaten) */
    if (endlessSector(seed, lap * run.length) === BORDER.indexOf(run[0]) + 1 + (lap - 1) * BORDER.length) run.push(run.shift()!);
  } else {
    const first = EARLY[Math.floor(r() * OPENERS)];
    run = [first, ...mix(EARLY.filter((k) => k !== first)), ...mix(LATE)];
  }
  return BORDER.indexOf(run[(d - 1) % run.length]) + 1 + lap * BORDER.length;
}

export function startEndless() {
  const seed = Math.floor(Math.random() * 1e6);
  voicesAfresh();
  makeRun(seed, endlessSector(seed, 1), 0, 5, true, 1, 1, false, 1);
}
/** what to call the sector you're in */
export const sectorName = () => (G.endless ? `Endless ${G.endless}` : G.L?.pas ? { dunes: 'Into space', moon: 'To the ice moon', hive: 'To the hive', home: 'The way home', ark: 'Over the mothership' }[G.L.pas.to] : `Sector ${G.sector}`);

/* ---------- how far you've got ---------- */
const KEY = 'vector-run-endless';
export interface EndlessBest {
  /** sectors cleared, and the score */
  d: number;
  s: number;
}
export function endlessBest(): EndlessBest | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    return v && v.d >= 0 && v.s >= 0 ? v : null;
  } catch {
    return null;
  }
}
/** the run is over: true if it's your best (further, or as far with a higher score) */
export function endEndless(): boolean {
  const d = G.endless! - 1,
    b = endlessBest();
  if (G.tr?.cheat || (b && (d < b.d || (d === b.d && G.score <= b.s)))) return false;
  try {
    localStorage.setItem(KEY, JSON.stringify({ d, s: G.score }));
  } catch {
    /* storage blocked */
  }
  return true;
}
