/* Player options, best score and the per-sector colour themes. */
import { PAL } from './config';
import { G } from './state';
import type { Biome } from './types';
import { vr } from './vr/flag';

export interface Settings {
  speed: string;
  assist: boolean;
  auto: boolean;
  /** auto-fire at power-ups too (works on its own, without auto-fire at enemies) */
  autoPu: boolean;
  calm: boolean;
  /** cannons fired without a break overheat and lock for two seconds */
  heat: boolean;
  /** flash the barrel roll button to press whenever enemy fire is about to hit you */
  rollFlash: boolean;
  /** glow the edge of the screen that incoming fire will hit, yellow turning red as it closes in */
  edgeGlow: boolean;
  /** the radar, low in the middle of the view */
  radar: boolean;
  /** offer a dogfight off the rail when an enemy squadron comes in over open ground */
  dogfight: boolean;
  /** how you fly in a dogfight: your craft follows the enemy and you just aim (auto); you steer with the reticle
      until an enemy is in view, then it's locked on to and followed (lock); or you steer all the time (free) */
  fly: 'auto' | 'lock' | 'free';
  /** the same in the headset, where a thumbstick steers and your hands only aim: free unless you change it */
  flyVR: 'auto' | 'lock' | 'free';
  /** (VR) darken the edges of the view while it turns in a dogfight, for comfort */
  vig: boolean;
  pal: 'red' | 'bone';
  sound: boolean;
  music: boolean;
  mvol: number;
}

const read = (...keys: string[]) => {
  try {
    for (const k of keys) {
      const v = localStorage.getItem(k);
      if (v != null) return v;
    }
  } catch {
    /* storage blocked: fall back to defaults */
  }
  return null;
};
const write = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* storage blocked */
  }
};

export const S: Settings = {
  speed: '1',
  assist: false,
  auto: false,
  autoPu: false,
  calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
  heat: true,
  rollFlash: true,
  edgeGlow: true,
  radar: true,
  dogfight: true,
  fly: 'auto',
  flyVR: 'free',
  vig: true,
  pal: 'red',
  sound: true,
  music: true,
  mvol: 0.6,
};
try {
  const { freeFly, ...was } = JSON.parse(read('vector-run-settings', 'rail-shooter-settings', 'rr-settings') || '{}');
  /* (Free flight used to be a tick box of its own) */
  Object.assign(S, freeFly ? { fly: 'free' } : {}, was);
  if (!['auto', 'lock', 'free'].includes(S.fly)) S.fly = 'auto';
  if (!['auto', 'lock', 'free'].includes(S.flyVR)) S.flyVR = 'free';
} catch {
  /* corrupt settings: keep defaults */
}
/** how you fly in a dogfight, here or in the headset */
export const flying = () => (vr.on ? S.flyVR : S.fly);
export const save = () => write('vector-run-settings', JSON.stringify(S));

export let best = +(read('vector-run-best', 'rail-shooter-best', 'rr-best') || 0);
export function setBest(v: number) {
  best = v;
  write('vector-run-best', String(v));
}

/* ---------- colour helpers ---------- */
export const hx = (a: string) => [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
export const sh = (c: number[], f: number) =>
  '#' +
  c
    .map((v) =>
      Math.min(255, Math.round(v * f))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
/** darken (or brighten) a hex colour by a factor */
export const shade = (c: string, f: number) => sh(hx(c), f);
/** mix a hex colour toward white */
export const mixW = (c: string, f: number) =>
  '#' +
  hx(c)
    .map((v) =>
      Math.round(v + (255 - v) * f)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');

/* each sector has its own landscape colours; the cannons, enemies and HUD keep theirs */
export interface Theme {
  name: string;
  line: string[];
  fill: string[];
  sky: Record<Extract<Biome, 'field' | 'canyon'>, string[]>;
  haze: string[];
}
export const THEMES: Theme[] = (
  [
    ['Crimson', '#ff2e2e', '#8a2bd8'],
    ['Cobalt', '#4d7dff', '#ff4f9a'],
    ['Amber', '#ffaa2e', '#ff3b3b'],
    ['Silver', '#d6deea', '#4d7dff'],
  ] as const
).map(([name, a, b]) => {
  const c = hx(a),
    d = hx(b);
  return {
    name,
    line: [a, sh(c, 0.74), sh(c, 0.46), sh(c, 0.22)],
    fill: [sh(c, 0.11), sh(c, 0.075), sh(c, 0.045), sh(c, 0.02)],
    sky: { field: [sh(c, 0.13), sh(c, 0.32), sh(c, 0.2)], canyon: [sh(d, 0.15), sh(d, 0.33), sh(d, 0.2)] },
    haze: [sh(c, 0.35), sh(c, 0.11)],
  };
});
export const THM = () => THEMES[((G ? G.sector : 1) - 1) % THEMES.length];
/** the four line shades for the landscape, near to far */
export const P = () => (S.pal === 'bone' ? PAL.bone : THM().line);
