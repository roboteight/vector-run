/* The game's own layouts: one per sector, picked from the best of hundreds the generator made, so every run flies the same sectors and a
   sector can be learned, tuned and fairly scored. Each is the generator's seed for it. (Named by boss, since the sectors' order can change.
   Changing the generator or the order changes what a seed makes: `npm run check:locked` says so.)
   Dogfight mode, and any sector not listed, still make theirs up. */
import { BORDER } from '../game/bossShape';
import type { BossKind } from '../types';

const SEEDS: Partial<Record<BossKind, number>> = {
  bastion: 11545,
  maw: 2702,
  reaper: 11249,
  hydra: 2369,
  juggernaut: 7031,
  vesper: 10583,
  gyre: 7771,
  ironclad: 223,
  widow: 5144,
  stormcrow: 2924,
  devourer: 1,
  icebreaker: 1,
  whiteout: 1,
  hivequeen: 1,
  kraken: 11545,
  leviathan: 3109,
  warmachine: 815,
  nightfall: 1,
  matriarch: 1,
};
export const lockedSeed = (n: number, sky = false): number | undefined => (sky || n > BORDER.length ? undefined : SEEDS[BORDER[n - 1]]);
