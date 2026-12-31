/* Automatic picture quality: when the frames come too slowly the picture is drawn a little less sharp, a step at a time, until they keep up.
   It never changes what's in the game. The step a device settled on is remembered, and each visit starts one step sharper, in case it was
   only busy last time. (Options > Picture can hold it at the sharpest or the smoothest instead.) */
import { S } from '../settings';
import { G, mode } from '../state';
import { vr } from '../vr/flag';
import { sharpness } from './canvas';

/** the most pixels per virtual unit at each step (768 units across), and whether the wide, soft half of the glow is drawn too */
const STEPS: [cap: number, soft: boolean][] = [
  [2.5, true],
  [2, true],
  [1.6, true],
  [1.3, false],
  [1, false],
];
const END = STEPS.length - 1,
  KEY = 'vector-run-picture-2',
  /** each spell measured, in seconds; slower than SLOW ms a frame twice running (about 50 a second) is too slow */
  SPELL = 1.2,
  SLOW = 19.5;
const kept = () => {
  try {
    return Math.max(0, Math.min(END, (Number(localStorage.getItem(KEY)) || 0) - 1));
  } catch {
    return 0;
  }
};
let at = kept(),
  last = 0,
  sum = 0,
  n = 0,
  work = 0,
  late = 0,
  /* (the first moments of a run are always slow: everything is being made for the first time) */
  rest = 2,
  shown = -1;

/** whether small and distant things are drawn more simply (the device couldn't keep up with everything) */
export const lighter = () => now() > 0;
/** whether the wide, soft half of the glow is drawn */
export const softGlow = () => STEPS[now()][1];
const now = () => (S.pic === 'sharp' ? 0 : S.pic === 'smooth' ? END : at);

/** once a frame, before it's drawn: t the time now, busy how long the last frame took to work out, in ms */
export function pace(t: number, busy: number) {
  if (shown !== now()) {
    shown = now();
    sharpness(STEPS[shown][0]);
    rest = Math.max(rest, 0.5);
  }
  const d = t - last;
  last = t;
  /* (only while you play: not in menus, in the headset, or after the page was out of sight) */
  if (mode !== 'play' || vr.on || document.hidden || d > 400 || d <= 0) {
    sum = n = work = 0;
    return;
  }
  if (rest > 0) {
    rest -= d / 1000;
    return;
  }
  sum += d;
  work += busy;
  n++;
  if (sum < SPELL * 1000) return;
  const ms = sum / n;
  if (import.meta.env.DEV && document.querySelector('.touch'))
    fetch(`/perf?ms=${ms.toFixed(1)}&js=${(work / n).toFixed(1)}&step=${shown}&px=${document.querySelector('canvas')!.width}&s=${G.sector}&b=${G.boss ? 1 : 0}&air=${G.af ? 1 : 0}`).catch(() => {});
  sum = n = work = 0;
  late = ms > SLOW ? late + 1 : 0;
  if (S.pic !== 'auto' || late < 2 || at === END) return;
  at++;
  late = 0;
  try {
    localStorage.setItem(KEY, String(at));
  } catch {
    /* storage blocked: it finds its step again next time */
  }
}
