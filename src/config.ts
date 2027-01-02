/* Fixed numbers and palettes. The canvas is drawn in a virtual space, 768×448 on a computer, and scaled up to the screen. */
import type { Biome, BossKind, EnemyType, PowerKind, SpecialKind } from './types';

/** the view's size on a computer and in the headset */
export const W0 = 768,
  H0 = 448;
/** the view's size now. A phone or tablet fills its whole screen (render/canvas.ts): the same view, with more of the world to the sides or
    above and below */
export let W = W0,
  H = H0;
export function view(w: number, h: number) {
  W = w;
  H = h;
}
/** the smallest view at least 768×448 in the shape of a w×h screen */
export const viewFor = (w: number, h: number): [number, number] => {
  const k = Math.max(W0 / w, H0 / h);
  return [Math.round(w * k), Math.round(h * k)];
};
/** focal length, near and far clip, and the spacing of track rings */
export const F = 430;
export const NEAR = 0.8;
export const FAR = 230;
export const SP = 10;

export const PAL = {
  red: ['#ff2e2e', '#c4141a', '#7c0b0e', '#3c0406'],
  bone: ['#fff3e6', '#c2b6ab', '#7a716a', '#3d3835'],
};
export const ECOL: Record<EnemyType | 'bul', string> = {
  grub: '#3dff8a',
  wisp: '#ffe14d',
  imp: '#ff52ea',
  orb: '#b48cff',
  worm: '#ff7a1a',
  dragon: '#ff4f8b',
  eel: '#6a78ff',
  jelly: '#ffa3e6',
  manta: '#c7f25a',
  raider: '#ff3d6e',
  drone: '#ff5a3d',
  lifter: '#a4d65e',
  hornet: '#ffe03d',
  vortex: '#c58bff',
  rook: '#ff7d6e',
  jeep: '#ffc35a',
  apc: '#c9dc5c',
  tank: '#ff9f43',
  heavy: '#ff6f4d',
  truck: '#e0a45c',
  hound: '#ff62c0',
  skiff: '#e8a04a',
  trike: '#e08a3c',
  barge: '#d98a3a',
  sandwasp: '#ffb347',
  carrion: '#f0934e',
  creeper: '#a08bff',
  frostfang: '#8d8bff',
  icecrawler: '#7d7bff',
  frostmoth: '#b7a8ff',
  stalker: '#ff3d86',
  crestguard: '#e85ab8',
  spitter: '#ff8a4d',
  lamprey: '#ff6fa8',
  brood: '#c45cff',
  shard: '#9fb0ff',
  kami: '#f4ff4d',
  wavebike: '#ffd84d',
  gunboat: '#ff6b6b',
  hovercraft: '#b9dc4e',
  hydrofoil: '#ff70b8',
  skimmer: '#c08bff',
  sub: '#7d8dff',
  corvette: '#ffb35c',
  destroyer: '#ff5f57',
  mount: '#ffb35c',
  pu: '#ffd23d',
  bul: '#ff8a2a',
};
/** cyan is reserved for the player's mech */
export const GUN = '#2ee8ff';
/** the outline of anything you've just hit, everywhere: a colour, never a white glow, so you can still see what you're aiming at */
export const HIT = '#ff7a1a';
export const PU: Record<PowerKind, string> = {
  spread: 'Spread shot',
  rapid: 'Rapid fire',
  shield: 'Shield cell',
  nova: 'Nova bomb',
  inv: 'Invincibility',
  mag: 'Magnet',
  seek: 'Seeker missiles',
  swarm: 'Swarm missiles',
  laser: 'Laser cannon',
  flame: 'Furnace',
  cryo: 'Cryo lance',
  nuke: 'Nuke',
};
/** special weapons: picked up as cyan diamonds, fired with F, switched with Q */
export const SPECIALS: SpecialKind[] = ['seek', 'swarm', 'laser', 'flame', 'cryo', 'nuke'];
export const SPEC: Record<SpecialKind, { name: string; per: number; unit: string }> = {
  seek: { name: 'Seekers', per: 8, unit: 'pairs' },
  swarm: { name: 'Swarm', per: 3, unit: 'volleys' },
  laser: { name: 'Laser', per: 3, unit: 'bursts' },
  flame: { name: 'Furnace', per: 3, unit: 'bursts' },
  cryo: { name: 'Cryo', per: 3, unit: 'bursts' },
  nuke: { name: 'Nuke', per: 1, unit: 'warheads' },
};
export const isSpecial = (k: PowerKind): k is SpecialKind => (SPECIALS as string[]).includes(k);
/** guns taken from bosses: beat this one and its weapon is yours, and turns up as a pickup from the next sector on */
export const PRIZE: Partial<Record<BossKind, 'flame' | 'cryo'>> = { maw: 'flame', reaper: 'cryo' };
/** the sector whose boss holds each of them */
const FROM = { flame: 2, cryo: 4 };
/** a random special for sector n: seekers and swarms are common, the nuke is rare */
export function pickSpecial(u: number, n: number): SpecialKind {
  const odds: [SpecialKind, number][] = [['seek', 35], ['swarm', 30], ['laser', 25], ['flame', n > FROM.flame ? 22 : 0], ['cryo', n > FROM.cryo ? 22 : 0], ['nuke', 10]];
  let at = u * odds.reduce((s, o) => s + o[1], 0);
  for (const [k, w] of odds) if ((at -= w) < 0) return k;
  return 'nuke';
}
export const TYPES: Record<EnemyType, { hp: number; pts: number; r: number }> = {
  grub: { hp: 1, pts: 100, r: 1.7 },
  wisp: { hp: 2, pts: 150, r: 1.8 },
  imp: { hp: 1, pts: 200, r: 1.8 },
  orb: { hp: 4, pts: 400, r: 2.4 },
  worm: { hp: 1, pts: 60, r: 1.6 },
  dragon: { hp: 2, pts: 90, r: 1.9 },
  eel: { hp: 2, pts: 80, r: 3.6 },
  jelly: { hp: 2, pts: 180, r: 2.2 },
  manta: { hp: 2, pts: 250, r: 3 },
  raider: { hp: 3, pts: 300, r: 3 },
  drone: { hp: 2, pts: 250, r: 4.1 },
  lifter: { hp: 26, pts: 1500, r: 12 },
  hornet: { hp: 3, pts: 350, r: 3.4 },
  vortex: { hp: 11, pts: 900, r: 6.5 },
  rook: { hp: 14, pts: 1000, r: 7 },
  jeep: { hp: 3, pts: 200, r: 3 },
  apc: { hp: 10, pts: 500, r: 3.9 },
  tank: { hp: 8, pts: 400, r: 3.9 },
  heavy: { hp: 24, pts: 1200, r: 6 },
  truck: { hp: 6, pts: 300, r: 3.9 },
  hound: { hp: 5, pts: 450, r: 3.4 },
  /* (the Dune sea's) */
  skiff: { hp: 4, pts: 300, r: 3.4 },
  trike: { hp: 9, pts: 500, r: 4 },
  barge: { hp: 26, pts: 1400, r: 7 },
  sandwasp: { hp: 4, pts: 400, r: 3.6 },
  carrion: { hp: 15, pts: 1000, r: 6.5 },
  /* (the Hive city's) */
  stalker: { hp: 5, pts: 500, r: 4 },
  crestguard: { hp: 15, pts: 1300, r: 6 },
  spitter: { hp: 7, pts: 700, r: 5 },
  lamprey: { hp: 1, pts: 200, r: 3 },
  brood: { hp: 6, pts: 800, r: 5.5 },
  /* (the Frozen moon's) */
  creeper: { hp: 3, pts: 400, r: 3.4 },
  frostfang: { hp: 3, pts: 350, r: 3.4 },
  icecrawler: { hp: 9, pts: 700, r: 4.6 },
  frostmoth: { hp: 11, pts: 1000, r: 6.5 },
  shard: { hp: 3, pts: 450, r: 3.8 },
  kami: { hp: 2, pts: 350, r: 2.6 },
  wavebike: { hp: 3, pts: 250, r: 3.2 },
  gunboat: { hp: 7, pts: 400, r: 4.4 },
  hovercraft: { hp: 10, pts: 500, r: 5 },
  hydrofoil: { hp: 6, pts: 450, r: 5 },
  skimmer: { hp: 12, pts: 800, r: 6.5 },
  sub: { hp: 16, pts: 1000, r: 6 },
  corvette: { hp: 22, pts: 1200, r: 8 },
  destroyer: { hp: 44, pts: 2500, r: 11 },
  mount: { hp: 8, pts: 400, r: 3.8 },
  pu: { hp: 1, pts: 0, r: 2.2 },
};
export const BIOME: Record<Biome, string> = {
  tube: 'Neon bore',
  space: 'Orbit',
  bay: 'Docking bay',
  coil: 'Reactor coils',
  works: 'Engine works',
  hall: 'Grid hall',
  field: 'Open range',
  canyon: 'Crevasse',
  lake: 'Neon lagoon',
  cave: 'Secret tunnel',
  grot: 'Ice cavern',
  bldg: 'Hidden floor',
  under: 'Underground',
  city: 'Neon city',
  road: 'Expressway',
  bridge: 'Suspension bridge',
};
/** landscape draw weights: tunnels come up twice as often */
export const BLW: Biome[] = ['tube', 'tube', 'hall', 'field', 'canyon', 'lake'];
/** how long the secret-tunnel power-ups last, in seconds */
export const INV_T = 10,
  MAG_T = 15;
export const KINDS: PowerKind[] = ['spread', 'rapid', 'shield', 'nova', 'spread', 'rapid'];

/** cannon Marks: cooldown, damage, chain-lightning jumps, and shots per Mark (Mk I is unlimited) */
export const TIER = [
  null,
  { cd: 0.2, dmg: 1.5, arcs: 0, name: 'Mk I twin cannon' },
  { cd: 0.12, dmg: 1, arcs: 0, name: 'Mk II rotary cannon' },
  { cd: 0.14, dmg: 1.5, arcs: 1, name: 'Mk III plasma core' },
  { cd: 0.12, dmg: 1, arcs: 2, name: 'Mk IV storm gatling' },
] as const;
export const AMMO = [0, 0, 20, 30, 40];
export const ROMAN = ['', 'I', 'II', 'III', 'IV'];
/** crystals needed to reach the next Mark */
export const need = (t: number) => 10 + t * 4;

/** the friendly fighters' colour: white-hot with the player's cyan, so they read as on your side */
export const ALLY = '#c9fbff';
/** the red of a first-aid kit's cross, and the seconds a supply crate falls for */
export const AID_COL = '#ff2d3d',
  CHEST_FALL = 1.4;

/** the last sector: beat its boss and you've won. 18 is each boss once (Chris: the thirteen and the hive's, then Nightfall and the
    Matriarch). The harder rounds are all still here, the Prime bosses in 19 to 36 and Omega from 37: set this to Infinity to have them back */
export const END: number = 19;

/** the game is in beta: chosen testers' links turn on test help (game/help.ts), and ?cheat= links work on the live site. Set this to
    false when the beta label comes off */
export const BETA: boolean = true;
