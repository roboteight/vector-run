/* Level select: any sector you've reached in Story mode, played on its own. You start with the kind of cannons and upgrades you'd have by then, and it
   has its own checkpoints. It never touches your saved story. Your best percentage and stars are kept, but trophies are only for Story mode (from Chris). */
import { voicesAfresh } from '../audio/voice';
import { END } from '../config';
import { SPECIALS } from '../config';
import { G } from '../state';
import type { UpKind } from '../types';
import { BDEF, BORDER } from './bossShape';
import { starsOf } from './goals';
import { reached } from './reached';
import { devParam, loadCp, makeRun } from './run';
import { noSpecials } from './special';
import { bestOf } from './tally';
import { magazine, maxShield } from './upgrades';

/** what you'd have picked up on the way, one a sector */
const FITTED: UpKind[] = ['plate', 'mags', 'aim', 'racks', 'cap', 'plate', 'cool', 'mags', 'racks', 'aim', 'cap', 'plate', 'cool', 'cap', 'cool'];
/** (dev only: &all=1 opens every one) */
export const openTo = () => (import.meta.env.DEV && devParam('all') ? END : reached(loadCp()?.sector));
export function startLevel(n: number) {
  const tier = n < 3 ? 1 : n < 6 ? 2 : n < 11 ? 3 : 4;
  voicesAfresh();
  makeRun(Math.floor(Math.random() * 1e6), n, 0, 5, true, 2, tier);
  G.solo = 1;
  G.up = {};
  for (const k of FITTED.slice(0, n - 1)) G.up[k] = (G.up[k] ?? 0) + 1;
  G.shield = maxShield();
  G.ammo = magazine(tier);
  if (n > 3) {
    G.sp = { ...noSpecials(), swarm: 3, laser: n > 7 ? 2 : 0 };
    G.ssel = SPECIALS.find((k) => G.sp[k] > 0) ?? null;
  }
}
/** each sector you can choose: its number, its boss, and how well you've done */
export const levelList = (): { n: number; name: string }[] =>
  BORDER.slice(0, openTo()).map((k, i) => {
    const pct = bestOf(k),
      st = starsOf(k);
    return { n: i + 1, name: `${i + 1}. ${BDEF[k].name.replace(/^The /, '')}${pct == null ? '' : ` · ${pct}%`}${st ? ` · ${st}/3 stars` : ''}` };
  });
