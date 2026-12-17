/* Shared shapes for the whole game. Coordinates: x right, y up, z down the track. */

export type V2 = [number, number];
export type V3 = [number, number, number];

export type EnemyType = 'grub' | 'wisp' | 'imp' | 'orb' | 'worm' | 'dragon' | 'eel' | 'jelly' | 'manta' | 'raider' | 'pu';
/** enemies built from a chain of segments that all have to be shot down */
export type Chain = 'worm' | 'dragon' | 'eel';
export type SpecialKind = 'seek' | 'swarm' | 'laser' | 'nuke';
export type PowerKind = 'spread' | 'rapid' | 'shield' | 'nova' | 'inv' | 'mag' | SpecialKind;
export type Biome = 'tube' | 'hall' | 'field' | 'canyon' | 'lake' | 'cave' | 'bldg' | 'under';
export type Mode = 'title' | 'play' | 'pause' | 'clear' | 'over';
export type BossKind = 'bastion' | 'maw' | 'widow' | 'reaper' | 'hydra' | 'kraken' | 'vesper' | 'gyre';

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
  /** a rock formation in the scenery: shoot it and it bursts */
  rk?: 1;
  /** a forcefield across the track (see Gate), or one of the generator pylons holding it up */
  ff?: 1;
  gp?: 1;
  /** a tower standing across the open range (see Tower) */
  tw?: 1;
  /** a care package (see Pack) */
  pk?: 1;
  /** a target bigger than a point: its outline on the unrolled screen [x0, y0, x1, y1], hit anywhere inside */
  rc?: [number, number, number, number] | null;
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
  /** a Warden: a mini-boss drawn this many times bigger, that holds the track until it is shot down */
  big?: number;
  life: number;
  /** neon worms: the shared body and this segment's place in it (0 is the head) */
  grp?: { n: number; left: number };
  idx?: number;
  /** neon worms: a piece shot off the body, squirming away on its own (shared by the segments in it) */
  piece?: { f: number; vx: number; vy: number; t0: number };
  /** a dragon's body ball broken loose when its head was shot: bouncing down the track toward you (its upward
      speed) */
  drop?: { vy: number };
  /** an enemy fighter coming at you head-on, from far ahead, rather than up from behind */
  head?: 1;
  /** dragons and giant eels: this segment's place along the body counting only the segments left (so the body
      closes up over a gap), eased toward that place as the parts behind slide forward */
  rank?: number;
  /** giant eels: which side it leaps from (-1 left, 1 right), and the head's progress along the leap */
  side?: number;
  u?: number;
  /** giant eels: the direction this segment is travelling, as an angle in the x-y plane */
  ang?: number;
  /** below the water: not drawn and can't be targeted */
  sub?: 1;
  /** dart ships: the spot this ship closes in on (its place in the squad), so a squad keeps its shape */
  tx?: number;
  ty?: number;
  /** dart ships: the squad this ship flies in, for the Squad down trophy */
  sq?: { left: number };
  /** raiders out in the open: they circle you in a dogfight until every one is shot down */
  dog?: 1;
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

/** a decoy flare: across and up from the rail, how far ahead of you, its drift, and how long it's burned */
export interface Flare {
  x: number;
  y: number;
  rz: number;
  vx: number;
  vy: number;
  t: number;
}

export interface Bullet extends Target {
  /** lured away by a flare: it can no longer hit you */
  dec?: 1;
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
  /** a power-up hidden inside this rock, which pops out when it's shot apart */
  loot?: PowerKind;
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
  /** the Warden mini-boss */
  mini?: 1;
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
  /** secret tunnels: a cracked stretch of crevasse wall on one side; aim at it to smash through */
  secrets: Secret[];
  /** where a friendly squadron flies in to help */
  allies: number[];
  /** forcefields across the track, each held up by two generator pylons */
  gates: Gate[];
  /** buildings standing in the way on the open range: low ones to climb over, tall ones to shoot down */
  towers: Tower[];
  /** where care packages are dropped, ahead of enemy-heavy stretches (the drop comes as you pass each one) */
  drops: number[];
}

/** A care package by parachute (game/drops.ts): shot open, a first-aid kit restores shield and an ammo crate
    refills your cannons. x is its place across the track. */
export interface Pack extends Target {
  pk: 1;
  kind: 'aid' | 'ammo';
  t: number;
  x: number;
  /** seconds since it was shot open */
  open?: number;
  /** under a roof it isn't parachuted in: it rises out of a floor hatch at this point along the track */
  zw?: number;
  /** a roadside crate: standing on the ground beside the rail at this point along the track (x across) */
  gz?: number;
}

/** A building across the track on the open range. You climb over either kind by aiming up (higher for a tall
    one), or shoot a tall one down (it collapses into rubble low enough to fly over); crash into it and you lose
    shield.
    Coordinates are world units: x across from the track's centre line, heights up from the ground (5 below the
    rail), z along the track from its front face. */
export interface Tower extends Target {
  tw: 1;
  z: number;
  /** how deep it runs along the track */
  d: number;
  x: number;
  hw: number;
  h: number;
  tall: boolean;
  max: number;
  /** for its window pattern and cracks */
  seed: number;
  /** seconds since it came down (shot, nuked or crashed into) */
  fall?: number;
  /** the radio call or climb cue has been given; it's badly damaged (said once) */
  warned?: 1;
  told?: 1;
}
/** A forcefield across the whole track: shots crack it like glass, and enough damage shatters it. Each of the two
    generator pylons at its sides is a weak point: one down sends a great crack across it, both down bring it down.
    Fly into it whole and you crash through, losing shield. Coordinates are across (u) and up (v) from the centre
    line, in world units, in the field's plane at z. */
export interface Gate extends Target {
  ff: 1;
  z: number;
  /** its outline, and the lines of its hexagonal lattice */
  out: V2[];
  hex: [V2, V2][];
  /** its extent: half its width, its floor and its top */
  hw: number;
  bot: number;
  top: number;
  max: number;
  /** an open-range gate's pylons stand on towers; a tunnel's or a hall's are mounted on the walls */
  open: boolean;
  pyl: GatePylon[];
  /** its crack lines, each a jagged polyline */
  cracks: V2[][];
  /** the radio warning has been given; it's cracking (said once) */
  warned?: 1;
  told?: 1;
  /** seconds since it shattered, and its flying pieces */
  broke?: number;
  shards?: Shard[];
}
export interface GatePylon extends Target {
  gp: 1;
  gate: Gate;
  side: -1 | 1;
  u: number;
  v: number;
  /** seconds since it was destroyed */
  down?: number;
}
/** a piece of a shattered forcefield: a triangle round its centre (u, v, and dz from the field), flying and
    tumbling */
export interface Shard {
  p: V2[];
  u: number;
  v: number;
  dz: number;
  vu: number;
  vv: number;
  vz: number;
  a: number;
  sa: number;
  tb: number;
  st: number;
}
export interface Secret {
  z: number;
  side: -1 | 1;
  /** the surface it is hidden in: rock (canyon) leads into a cave; a tube or hall wall, or a building beside
      the open range, leads into a building's hidden floor */
  surf: Biome;
  /** the hard part of the main track that the hidden path goes round */
  skip: 'warden' | 'ambush';
  /** 1 once you have passed it, 2 if you smashed through */
  done?: 1 | 2;
  /** the hint has been spoken */
  told?: 1;
  /** the tunnel itself: a stretch of track of its own past the end of the level, from c0 for len units, with
      its own enemy waves; you come out on the main track at to */
  c0: number;
  len: number;
  waves: Wave[];
  to: number;
}

export type FxKind = 'flash' | 'ball' | 'spark' | 'shard' | 'smoke' | 'ring' | 'arc' | 'star' | 'txt' | 'tracer';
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
  /** fired by one cannon on its own (0 left, 1 right), when each hand has its own */
  g?: number;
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
  /** the start of a sector, banked when the boss before it fell */
  start?: boolean;
  /** boss airstrikes earned, and kills toward the next */
  air?: number;
  airK?: number;
}

export interface Dust {
  x: number;
  y: number;
  z: number;
}

/** One run in progress (also used, not live, as the attract-mode backdrop behind the title menu). */
/** what trophies need to know about the current run */
export interface RunTrack {
  /** lost a shield this sector */
  hit: boolean;
  /** restarted from a checkpoint at some point */
  cp: boolean;
  /** used the skip-to-boss cheat */
  cheat: boolean;
  /** special weapons fired this run */
  used: SpecialKind[];
}

/** a friendly fighter: its place in the formation, where it is now (relative to the track ahead of you) and when
    it can fire next */
export interface Ally {
  fx: number;
  fy: number;
  x: number;
  y: number;
  dz: number;
  cool: number;
  sx?: number | null;
  sy?: number;
}
/** a friendly fighter in a dogfight: chasing a circling raider, or going down in flames */
export interface DogShip {
  x: number;
  y: number;
  dz: number;
  ang: number;
  cool: number;
  seed: number;
  tgt: Enemy | null;
  /** seconds since it was hit, while it falls */
  down?: number;
  sx?: number | null;
  sy?: number;
}
/** a dogfight on the scene: friendlies tangling with the raiders circling you */
export interface Dog {
  t: number;
  ships: DogShip[];
  /** when the last raider went down: the friendlies climb away */
  over?: number;
  /** one friendly at most is lost per dogfight */
  lost?: 1;
  /** the next time a raider snaps a shot at a friendly */
  snap: number;
}
/** a friendly squadron on the scene: helping out along the track, or an airstrike on the boss */
export interface Wing {
  t: number;
  mode: 'assist' | 'strike';
  ships: Ally[];
}
/** a satellite strike in progress: t counts from the call; the beam lands after a second of targeting */
export interface Sat {
  t: number;
  hit?: 1;
  /** the next impact flash along the beam's path */
  fx: number;
}
/** inside a secret tunnel: which one, and the next of its waves to spawn */
export interface Cave {
  s: Secret;
  wi: number;
}
export interface Game {
  tr?: RunTrack;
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
  /** seconds left on each timed power-up: inv is invincibility, mag the crystal and power-up magnet */
  pw: { spread: number; rapid: number; inv: number; mag: number };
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
  /** set while you are inside a secret tunnel */
  cave?: Cave | null;
  /** satellite strikes left this sector (one per sector), and one in progress */
  sats: number;
  sat?: Sat | null;
  /** the ARMED supply drop on its way in: seconds since it was called */
  /** the ARMED cheat's chest: seconds since it came, and where it rises from the floor (under a roof) */
  chest?: { t: number; zw?: number } | null;
  /** care packages falling or sliding in, and how many of the level's drops have come */
  packs: Pack[];
  pi?: number;
  /** where along the track the next roadside crate stands, and seconds to the next one in a boss fight */
  sideZ?: number;
  sideT?: number;
  /** coming up out of a hidden path: seconds since you broke the surface, and where */
  rise?: { t: number; z: number; rock: boolean } | null;
  /** breaking into a hidden path: a short swing in from the side you came through */
  enter?: { t: number; side: number; rock: boolean } | null;
  /** leaning toward a hidden path you're steering for: -1 left to 1 right */
  lean?: number;
  /** climbing: how high above the rail the mech is now (world units), and the building it's climbing for
      (it stays up until it's past that one) */
  lift?: number;
  clFor?: Tower | null;
  /** a barrel roll: seconds into it, which way (-1 left, 1 right), and seconds until another is ready */
  brl?: { t: number; dir: number } | null;
  brlCool?: number;
  /** the view's lift for a vertical fork's drift; the drift toward a fork's branch, whether that fork is vertical,
      and the drift held at the split */
  dy?: number;
  fk?: number;
  fkV?: 0 | 1;
  fkHeld?: number;
  /** decoy flares burning, salvos left this sector, and seconds before another can go */
  fl?: Flare[];
  flares?: number;
  flCool?: number;
  /** a building ahead needs climbing over and you're not up yet: the flashing arrow shows */
  cue?: boolean;
  /** friendly fighters on the scene */
  wing?: Wing | null;
  dog?: Dog | null;
  /** boss airstrikes earned (up to 2), and kills toward the next one */
  air: number;
  airK: number;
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
