/* How far you've ever got in Story mode, for Level select. Kept by the sector's boss, so it still holds when sectors are added. */
import { END } from '../config';
import { G } from '../state';
import { BORDER } from './bossShape';

const KEY = 'vector-run-reached';
const read = (k: string) => {
  try {
    return JSON.parse(localStorage.getItem(k) || 'null');
  } catch {
    return null;
  }
};
export function markReached(n: number) {
  n = Math.min(END, n);
  if (n <= BORDER.indexOf(read(KEY)) + 1) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(BORDER[n - 1]));
  } catch {
    /* storage blocked */
  }
}
/** the furthest sector: from that, or from what earlier versions kept (a percentage, stars or a trophy means you've beaten that boss) */
export function reached(cp = 0): number {
  const beaten = [read('vector-run-shot-down'), read('vector-run-stars'), read('vector-run-trophies')?.got].flatMap((o) => (o && typeof o === 'object' ? Object.keys(o) : []));
  return Math.min(END, Math.max(1, cp, BORDER.indexOf(read(KEY)) + 1, ...beaten.map((k) => BORDER.indexOf(k as (typeof BORDER)[number]) + 2)));
}
/** entering a sector of the story */
export const reachedNow = () => {
  if (G.live && !G.endless && !G.sky && !G.L.pas) markReached(G.sector);
};
