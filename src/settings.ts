/* Player options, best score and the per-sector colour themes. */
import { BETA, PAL } from './config';
import { G } from './state';
import type { Biome } from './types';

export interface Settings {
  speed: string;
  /** (beta) help for chosen testers: can't die and every weapon, just can't die, or off; none is everyone else (game/help.ts) */
  help: 'full' | 'life' | 'off' | 'none';
  assist: boolean;
  /** whether aim assist has been switched on once for a touch screen (after that it's up to you) */
  thumbs: boolean;
  auto: boolean;
  /** auto-fire at power-ups too (works on its own, without auto-fire at enemies) */
  autoPu: boolean;
  /** barrel roll for you whenever the game says to roll (ordinary shots are still yours to dodge) */
  autoRoll: boolean;
  calm: boolean;
  /** letter keys work as shortcuts; off, only the arrows, Space, Shift and Escape do, and everything else has its button */
  letters: boolean;
  /** cannons fired without a break overheat and lock for two seconds */
  heat: boolean;
  /** flash the barrel roll button to press whenever enemy fire is about to hit you */
  rollFlash: boolean;
  /** glow the edge of the screen that incoming fire will hit, yellow turning red as it closes in */
  edgeGlow: boolean;
  /** the radar, low in the middle of the view */
  radar: boolean;
  /** power meters over big enemies, bandits and damaged obstacles */
  meters: boolean;
  /** how far off the one thing you're aiming at is, by the reticle */
  range: boolean;
  /** target markers on bosses, carriers and trains always solid, not only near your aim */
  marks: boolean;
  /** offer a dogfight off the rail when an enemy squadron comes in over open ground */
  dogfight: boolean;
  /** who flies in a dogfight: you, the whole time (free), or the game, going after one enemy at a time while you just
      aim (auto) */
  pilot: 'free' | 'auto';
  /** (flying yourself, with a keyboard and mouse) W A S D fly and the mouse aims, or the mouse does both */
  fly: 'mouse' | 'keys';
  /** (VR) darken the edges of the view while it turns in a dogfight, for comfort */
  vig: boolean;
  /** a true barrel roll turns the whole view right round; a simulated one keeps it level: you swoop out to the side, and
      in VR your guns spin instead (Reduce motion always keeps it level) */
  rolls: 'true' | 'sim';
  pal: 'red' | 'bone';
  /** how sharp the picture is: as sharp as the device keeps up with (auto), always the sharpest, or always the smoothest (render/pace.ts) */
  pic: 'auto' | 'sharp' | 'smooth';
  /** (a phone or tablet) full screen and sideways as you start to play */
  wide: boolean;
  /** (a touch screen) the aiming pad: a joystick, which keeps moving your aim while you hold it, or a trackpad, which follows your slide */
  pad: 'stick' | 'slide';
  /** a phone or a game controller buzzes when you're hit */
  buzz: boolean;
  sound: boolean;
  /** the announcer's voice over your headset, and the copilot's (they need sound effects on too) */
  announcer: 'on' | 'polite' | 'off';
  voices: boolean;
  music: boolean;
  /** the music stops while the game is paused, and picks up where it left off */
  musPause: boolean;
  /** keep the music in this browser, for playing offline */
  musSave: boolean;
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
  help: 'none',
  assist: false,
  thumbs: false,
  auto: false,
  autoPu: false,
  autoRoll: false,
  calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
  letters: true,
  heat: true,
  rollFlash: true,
  edgeGlow: true,
  radar: true,
  meters: true,
  range: true,
  marks: false,
  dogfight: true,
  pilot: 'free',
  fly: 'mouse',
  vig: true,
  rolls: 'true',
  pal: 'red',
  pic: 'auto',
  wide: true,
  pad: 'stick',
  buzz: true,
  sound: true,
  announcer: 'on',
  voices: true,
  music: true,
  musPause: true,
  musSave: false,
  mvol: 0.6,
};
try {
  /* (older versions kept this as freeFly, fly and flyVR, saved whether or not you'd chosen it: everyone starts out flying) */
  const { freeFly: _a, fly: _b, flyVR: _c, ...was } = JSON.parse(read('vector-run-settings', 'rail-shooter-settings', 'rr-settings') || '{}');
  Object.assign(S, was);
  if (S.pilot !== 'auto') S.pilot = 'free';
  if (S.fly !== 'keys') S.fly = 'mouse';
  if (S.pic !== 'sharp' && S.pic !== 'smooth') S.pic = 'auto';
  if (S.pad !== 'slide') S.pad = 'stick';
  if (S.rolls !== 'sim') S.rolls = 'true';
  /* (it was only ever on or off before) */
  if ((S.announcer as unknown) === false) S.announcer = 'off';
  else if (S.announcer !== 'polite' && S.announcer !== 'off') S.announcer = 'on';
  if (!['full', 'life', 'off'].includes(S.help)) S.help = 'none';
} catch {
  /* corrupt settings: keep defaults */
}
/* a thumb is less exact than a mouse, so aim assist starts on for phones and tablets (from Chris) */
if (!S.thumbs && matchMedia('(hover: none) and (pointer: coarse)').matches) S.assist = S.thumbs = true;
/** (beta) a chosen tester's link, /play?test=1: test help on in this browser from now on, unless they've since turned it off */
if (BETA && S.help === 'none' && new URLSearchParams(location.search).get('test') === '1') {
  S.help = 'full';
  write('vector-run-settings', JSON.stringify(S));
}
/** dev only: ?opts=assist:1,speed:0.85 sets those options for this page alone (levels.html makes these links). What
    you'd chosen yourself is kept here and is what gets saved, unless you change that option in play */
const lent = new Map<string, { own: unknown; now: unknown }>();
if (import.meta.env.DEV) {
  const all = S as unknown as Record<string, unknown>;
  for (const [k, v] of (new URLSearchParams(location.search.replace(/\?/g, '&')).get('opts') ?? '').split(',').map((o) => o.split(':'))) {
    if (!v || !Object.hasOwn(all, k)) continue;
    const own = all[k],
      now = typeof own === 'boolean' ? v === '1' : typeof own === 'number' ? +v : v;
    lent.set(k, { own, now });
    all[k] = now;
  }
}
export const save = () => {
  const out: Record<string, unknown> = { ...S };
  for (const [k, { own, now }] of lent)
    if (out[k] === now) out[k] = own;
    else lent.delete(k);
  write('vector-run-settings', JSON.stringify(out));
};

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
    /* (only the Ice caves: the red that fell to their sector looked wrong on ice) */
    ['Glacier', '#8f8aff', '#6f78ff'],
    /* (only the Hive city: old bone, so the hive's own stand out against it) */
    ['Marrow', '#bdb48c', '#8a4fd8'],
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
export const THM = () => THEMES[G?.L?.pas ? { dunes: 1, moon: 2, hive: 3, home: 2, ark: 3 }[G.L.pas.to] : G?.L?.cav ? 4 : G?.L?.hive ? 5 : ((G ? G.sector : 1) - 1) % 4];
/** the four line shades for the landscape, near to far */
export const P = () => (S.pal === 'bone' ? PAL.bone : THM().line);
