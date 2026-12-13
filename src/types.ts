/* Shared shapes for the whole game. Coordinates: x right, y up, z down the track. */

export type V2 = [number, number];
export type V3 = [number, number, number];

export type EnemyType = 'grub' | 'wisp' | 'imp' | 'orb' | 'worm' | 'pu';
export type SpecialKind = 'seek' | 'swarm' | 'laser' | 'nuke';
export type PowerKind = 'spread' | 'rapid' | 'shield' | 'nova' | SpecialKind;
export type Biome = 'tube' | 'hall' | 'field' | 'canyon';
export type Mode = 'title' | 'play' | 'pause' | 'clear' | 'over';
export type BossKind = 'bastion' | 'maw' | 'widow' | 'reaper';

/** Anything the reticle can lock on to and shoot. Screen position is filled in each frame by the renderer. */
export interface Target {
  sx?: number | null;
  sy?: number;
  sr?: number;
  cz?: number;
  hp: number;
  hit: number;
  gone?: number;
  type?: EnemyType;
  seg?: 1;
  core?: 1;
  pole?: 1;
  cr?: 1;
  fl?: number;
  flc?: number;
}
/** A target the renderer has placed on screen this frame. */
export type OnScreen = Target & { sx: number; sy: number; sr: number; cz: number };

export interface Enemy extends Target {
  type: EnemyType;
  kind?: PowerKind;
  z: number;
  ox: number;
  oy: number;
  bx: number;
  by: number;
  t: number;
  ph: number;
  fire: number;
  hold: number;
  life: number;
  /** neon worms: the shared body and this segment's place in it (0 is the head) */
  grp?: { n: number; left: number };
  idx?: number;
  /** dart ships: the spot this ship closes in on (its place in the squad), so a squad keeps its shape */
  tx?: number;
  ty?: number;
}

/** a player missile, flown in screen space */
export interface Missile {
  kind: 'seek' | 'swarm' | 'nuke';
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  o: OnScreen | null;
  trail: V2[];
  gone?: 1;
}

export interface Bullet extends Target {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  t: number;
}

export interface Deco extends Target {
  z: number;
  x: number;
  y: number;
  r: number;
  a: number;
  sp: number;
  rock?: 1;
}

export interface Pylon extends Target {
  z: number;
  x: number;
  h: number;
  sd: number;
  prev?: number;
  fallT?: number;
  landed?: 1;
}

export interface Wave {
  z: number;
  type: EnemyType;
  kind?: PowerKind;
  offs: V2[];
  /** dart ship squads: how far behind the leader each ship flies, and where each one ends up relative to the
      squad's centre as the squad closes in on the middle of the track */
  dz?: number[];
  to?: V2[];
}
export interface Zone {
  z0: number;
  b: Biome;
}
export interface Fork {
  zc: number;
  /** 1: the branches split up and down (1 is up) instead of left and right (1 is right) */
  v: 0 | 1;
  s: -1 | 1 | null;
  rich: -1 | 1;
  warned: number;
}
export interface Flag {
  z: number;
  boss: boolean;
  hit: number;
  n: number;
}
export interface Wav {
  a: number;
  f: number;
  p: number;
}

export interface Level {
  px: Wav[];
  py: Wav[];
  len: number;
  cw: number;
  zones: Zone[];
  forks: Fork[];
  flags: Flag[];
  nflags: number;
  biome: Biome;
  waves: Wave[];
  deco: Deco[];
  pylons: Pylon[];
  hills: number[];
}

export type FxKind = 'flash' | 'ball' | 'spark' | 'shard' | 'smoke' | 'ring' | 'arc' | 'star' | 'txt';
export interface Fx {
  k: FxKind;
  x: number;
  y: number;
  t: number;
  life: number;
  col?: string;
  r?: number;
  vx?: number;
  vy?: number;
  drag?: number;
  g?: number;
  a?: number;
  va?: number;
  l?: number;
  w?: number;
  gr?: number;
  x2?: number;
  y2?: number;
  txt?: string;
}

/** A cannon bolt in flight from a muzzle to its target. */
export interface Bolt {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t: number;
  dur: number;
  o: Target | null;
  dmg?: number;
  tier: number;
  arc?: boolean;
  done?: number;
}

export interface BossDef {
  dist: number;
  name: string;
  col: string;
  core: string;
  n: number;
  ang: (i: number) => number;
  rs: number;
  spin: number;
  intro: string;
}
export interface BossSeg extends Target {
  seg: 1;
  i: number;
  a: number;
}
export interface BossCore extends Target {
  core: 1;
  max: number;
}
export interface Boss {
  kind: BossKind;
  def: BossDef;
  loop: number;
  S: number;
  phase: 'in' | 'fight' | 'die';
  t: number;
  d: number;
  z: number;
  ox: number;
  oy: number;
  bank: number;
  lg: number;
  open: number;
  rot: number;
  rot2: number;
  fireT: number;
  minT: number;
  wasOpen: number;
  dieT: number;
  nextBoom: number;
  emit: number;
  tip?: number;
  segs: BossSeg[];
  core: BossCore;
  total: number;
}

export interface Checkpoint {
  sp?: Record<SpecialKind, number>;
  seed: number;
  sector: number;
  score: number;
  bombs: number;
  tier: number;
  ammo: number;
  z: number;
  n: number;
  of: number;
  boss: boolean;
}

export interface Dust {
  x: number;
  y: number;
  z: number;
}

/** One run in progress (also used, not live, as the attract-mode backdrop behind the title menu). */
export interface Game {
  seed: number;
  sector: number;
  score: number;
  shield: number;
  live: boolean;
  bombs: number;
  /** nova recharge, 0 to 1 */
  nc: number;
  /** special weapon ammunition, the selected one, and missiles in flight */
  sp: Record<SpecialKind, number>;
  ssel: SpecialKind | null;
  ms: Missile[];
  /** laser seconds left */
  lz: number;
  /** deflector shield: on, energy 0 to 1, and a short ripple when it soaks a hit */
  df: 0 | 1;
  de: number;
  dhit: number;
  tier: number;
  ammo: number;
  chg: number;
  roll: number;
  shx: number;
  shy: number;
  rec: [number, number];
  side: number;
  dust: Dust[];
  mz: V2[][];
  L: Level;
  z: number;
  wi: number;
  en: Enemy[];
  bul: Bullet[];
  fx: Fx[];
  bo: Bolt[];
  pw: { spread: number; rapid: number };
  inv: number;
  hurt: number;
  shake: number;
  combo: number;
  ct: number;
  boss: Boss | null;
  arena: number;
  zb: Biome | null;
  v: number;
  cp?: Checkpoint;
  /** dodge: tap timer, tap direction, held side, which Shifts are down, lateral offset, camera offset, roll */
  dodge: number;
  tdir: number;
  dhold: number;
  sh: Record<number, number>;
  off: number;
  dx: number;
  droll: number;
  sk?: { f: number; c: number; h: number };
}

/** Run state carried across a reload by the artifact host. */
export interface Saved {
  seed?: number;
  sector?: number;
  score?: number;
  shield?: number;
  bombs?: number;
  tier?: number;
  ammo?: number;
}
