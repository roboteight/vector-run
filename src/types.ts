/* Shared shapes for the whole game. Coordinates: x right, y up, z down the track. */

export type V2 = [number, number];
export type V3 = [number, number, number];
/** a solid's corners and its faces (flat, convex, as lists of corner indices) */
export interface Mesh3 {
  v: V3[];
  f: number[][];
}

import type { BoatKind } from './render/boats';
import type { Worm } from './game/wormShape';
export type EnemyType = 'grub' | 'creeper' | 'wisp' | 'imp' | 'orb' | 'worm' | 'dragon' | 'eel' | 'jelly' | 'manta' | 'raider' | 'drone' | 'kami' | UnitType | GroundType | SeaType | 'pu';
/** the enemy's boats (game/navy.ts), and a gun mounted on a sea fortress */
export type SeaType = 'wavebike' | 'gunboat' | 'hovercraft' | 'hydrofoil' | 'skimmer' | 'sub' | 'corvette' | 'destroyer' | 'mount';
/** a sea fortress: where it stands, its guns, and how long ago it was finished off */
export interface Fort { z: number; x: number; guns: Enemy[]; dead?: number; boom?: number }
/** a ship or boat going about its business: which way it heads, whether it's far off on the horizon, and the ends of its water */
export interface Ship { k: BoatKind; z: number; x: number; dir: number; far?: 1; lim?: [number, number]; off?: 1 }
/** the bigger enemy planes (game/fliers.ts) */
export type UnitType = 'lifter' | 'hornet' | 'vortex' | 'rook' | 'sandwasp' | 'carrion' | 'frostmoth' | 'shard';
/** vehicles that drive on the open range and through grid halls (game/ground.ts) */
export type GroundType = 'jeep' | 'apc' | 'tank' | 'heavy' | 'truck' | 'hound' | 'skiff' | 'trike' | 'barge' | 'frostfang' | 'icecrawler' | 'stalker' | 'crestguard' | 'spitter' | 'lamprey' | 'brood';
/** enemies built from a chain of segments that all have to be shot down */
export type Chain = 'worm' | 'dragon' | 'eel';
export type SpecialKind = 'seek' | 'swarm' | 'laser' | 'flame' | 'cryo' | 'nuke';
/** upgrades picked between sectors (game/upgrades.ts) and fused power-ups (game/fusion.ts) */
export type UpKind = 'plate' | 'cool' | 'aim' | 'racks' | 'mags' | 'cap';
export type FuseKind = 'storm' | 'fire' | 'spear';
export type PowerKind = 'spread' | 'rapid' | 'shield' | 'nova' | 'inv' | 'mag' | SpecialKind;
export type Biome = 'tube' | 'hall' | 'field' | 'canyon' | 'lake' | 'cave' | 'grot' | 'bldg' | 'under' | 'city' | 'road' | 'bridge' | 'space' | 'bay' | 'coil' | 'works';
export type Mode = 'title' | 'play' | 'pause' | 'clear' | 'over' | 'end';
export type BossKind =
  | 'nightfall'
  | 'matriarch'
  | 'bastion'
  | 'maw'
  | 'widow'
  | 'reaper'
  | 'hydra'
  | 'kraken'
  | 'vesper'
  | 'gyre'
  | 'ironclad'
  | 'stormcrow'
  | 'devourer'
  | 'icebreaker'
  | 'whiteout'
  | 'hivequeen'
  | 'juggernaut'
  | 'leviathan'
  | 'warmachine';

/** A place where you can cross over a row of buildings into the next street: s is the side you took (0: you stay in this
    one), on how far the rail has swung to it (0 to 1), set once you've chosen or passed it. fall is a tower that comes down
    across the avenue there: the side it stands on, seconds since it began to go, and whether you hit it */
export interface Hop {
  z: number;
  len: number;
  s: -1 | 0 | 1;
  on: number;
  set?: 1;
  told?: 1;
  /** seconds you've been holding your aim to one side */
  held?: number;
  fall?: { s: -1 | 1; t?: number; hit?: 1; seed: number };
  /** over a low ridge into the next valley, rather than over the roofs into the next street; and how far either side of it
      the neighbours are laid out, if not HOP_RUN */
  valley?: 1;
  run?: number;
}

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
  /** something in a city (CityBit), and one that fires at you */
  ct?: 1;
  foe?: 1;
  /** a rock formation in the scenery: shoot it and it bursts */
  rk?: 1;
  /** a forcefield across the track (see Gate), or one of the generator pylons holding it up */
  ff?: 1;
  gp?: 1;
  /** a tower standing across the open range (see Tower) */
  tw?: 1;
  /** a care package (see Pack) */
  pk?: 1;
  /** a gun on the enemy carrier */
  cg?: 1;
  /** a tall tower in the Vesper's fight */
  sk?: 1;
  /** a ring on the Devourer, or its throat, on the rail */
  wm?: 1;
  /** a gun, hut, drone or the reactor on the armoured train (see TrainPart) */
  tp?: 1;
  /** a target bigger than a point: its outline on the unrolled screen [x0, y0, x1, y1], hit anywhere inside */
  rc?: [number, number, number, number] | null;
  fl?: number;
  flc?: number;
}
/** a flare off a boss. The ones it drops to break your lock (bait) are targets too: your reticle takes them for the real thing,
    until you've been fooled by that one (known) */
export interface Decoy extends Target {
  p: V3;
  v: V3;
  t: number;
  life: number;
  bait?: 1;
  known?: 1;
}
/** A target the renderer has placed on screen this frame. */
export type OnScreen = Target & { sx: number; sy: number; sr: number; cz: number };

export interface Enemy extends Target {
  /** (a Roof creeper) seconds since it let go of the roof */
  crp?: number;
  /** around while a boss was up, so it isn't counted (game/tally.ts) */
  nt?: 1;
  /** drawn as a very old friend (render/oldDrone.ts) */
  old?: 1;
  /** racked in the Ark's docking bay (game/docks.ts): which way it faces; once it sets off, how long ago and from where */
  dk?: { yaw: number; t?: number; z?: number };
  /** one of the fighters after the airliner: it stays until it's shot down (or for a good while) */
  raid?: 1;
  /** its nerve (game/nerve.ts): its full strength, the strength it runs at (0: never), and once it does, for how long */
/** (in space: how long it has been close in front of you) */
  near?: number;
  nv?: { hp: number; at?: number; t?: number; life?: number };
  /** seconds left alight, and how deep the chill is (game/jets.ts) */
  burn?: number;
  frz?: number;
  /** flying free in a dogfight, off the rail */
  ap?: AirPilot;
  /** a power-up dropped in a dogfight: where it is in the arena (it flies to you) */
  wp?: V3;
  /** a fighter getting clear of a tunnel ahead: climbing over it (t: seconds so far), or one that won't make it and
      flies into the rock round the mouth, or into a crevasse wall */
  esc?: { t: number; hit?: 'mouth' | 'wall'; x?: number; y?: number };
  /** nose up this far (radians) */
  pit?: number;
  type: EnemyType;
  /** a ground vehicle: which way it's steering, pulling off (and how fast sideways), shots left in this burst and
      when the next goes, its turn of weapons, recoil and muzzle flash, and the troop carrier's ramp */
  gv?: { yw: number; leave?: 1; lt?: number; wait?: number; vx?: number; q?: number; qt?: number; n?: number; turn?: number; rec?: number; mf?: number; ramp?: number; out?: number;
    /** in a convoy: its row, from the back; and whether it got away */
    con?: number; lost?: 1; on?: 1;
    /** a Buzz Hound: how long since it stopped to pounce, how far off the ground it is, how far its nose is up, and where it's jumping to (across, up) from how far off */
    pn?: number; up?: number; pt?: number; to?: [number, number, number];
    /** a gun on a sea fortress: whose, where on it, and whether it's one of the light ones */
    fort?: Fort; at?: V3; side?: 1;
    /** (its fortress is the aircraft carrier) */
    ship?: 1 };
  /** a vehicle under a dogfight: which way it faces in the world */
  gw?: number;
  /** a jumper: waiting on a roof, or in the air (t seconds in), from where to where */
  km?: { ph: 'wait' | 'run' | 'fly'; t: number; a?: V3; b?: V3; warned?: 1 };
  /** a mine let out of a troop carrier: where it came from, so it flies out to its place */
  pop?: { x: number; y: number };
  /** a drone going straight up off the train's flatbed, full size, instead of out of a bay */
  rise?: 1;
  /** a fighter called in for a boss's second battle: fires faster */
  /** a drone off the Hydra (1), or one of its side hulls, broken away as a ship (2): its reactor stays shut while any are flying */
  split?: 1 | 2;
  /** a Vortex winding up (seconds left), and whether it's been called out; a Broodlifter's next Stinger, and how many it has let go;
      a Rook's heat seekers fired on this run */
  chg?: number;
  told?: 1;
  brood?: number;
  /** (a Burrower) dug into the sand at the side of the track: it never moves. How far it has sprung open, 0 to 1 */
  nest?: number;
  kids?: number;
  shot?: 1;
  fierce?: 1;
  /** a drone's launch point (offsets from the track, like ox and oy): where it came out of the Leviathan's bay */
  fx?: number;
  fy?: number;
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
  /** a Warden, one of a pack of attack drones that hold the track and dive at you in turn: which it is, the pack's count, and once it dives */
  arm?: number;
  wd?: { i: number; pack: { n: number; left: number }; dive?: 1 };
  life: number;
  /** neon worms: the shared body and this segment's place in it (0 is the head) */
  grp?: { n: number; left: number };
  idx?: number;
  /** neon worms: a piece shot off the body, squirming away on its own (shared by the segments in it) */
  piece?: { f: number; vx: number; vy: number; t0: number };
  /** a dragon's body ball broken loose when its head was shot: bouncing down the track toward you (its upward
      speed) */
  /** (cl: how fast it closes on you, whatever your own speed) */
  /** (fl: seconds since it landed in water, where it floats) */
  drop?: { vy: number; cl: number; fl?: number };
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
  /** in a dogfight it flies through the arena, not across the screen: where it is, its velocity, where it has been, and
      what it's after (which may be behind you) */
  air?: { p: V3; v: V3; tr: V3[]; o: Target | null; fl?: Decoy };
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
  /** the Ironclad's big missile: large, chases you, takes a few hits to shoot down */
  big?: 1;
  /** ice thrown at you: 1 a boulder, 2 a shard */
  ice?: 1 | 2;
  /** the Hive Queen's: an egg, or a spine off her crest */
  egg?: 1 | 2;
  /** a lift fan thrown at you in the open: when it's due to reach you */
  due?: number;
  /** (and the curve it's on till then, clear of the boss's hull: where it starts, and the point it swings out and up to) */
  lob?: [V3, V3];
  /** (the Bastion) a grenade, which seeks you, and a round from its Gatling guns */
  gr?: 1;
  gt?: 1;
  /** a heat seeker: it steers after you */
  hm?: 1;
  /** (one fired by a plane) */
  sk?: 1;
  /** lured away by a flare: it can no longer hit you */
  dec?: 1;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  t: number;
  /** a rocket (from a boss's rocket pod): it climbs, then arcs down onto you, pulled down by ay */
  rkt?: 1;
  ay?: number;
  /** where a rocket has been, newest first (its smoke trail), and seconds since the last puff */
  trail?: V3[];
  tt?: number;
  /** a tracer round from a boss's gun: fast and bright; rl, a rail cannon slug, bigger and faster still */
  tr?: 1;
  rl?: 1;
  /** a lift fan torn off the crippled Leviathan and hurled at you: big, spinning, takes a few hits */
  /** a Leviathan torpedo, burst up out of the lagoon */
  trp?: 1;
  fan?: 1;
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
  /** a torn piece of the Ark, coming down round you on the way out (drawn by render/ark.ts): never a rock in there, from Chris */
  hull?: 1;
  /** one of the Matriarch's eggs, laid on the floor along the way out of the Ark (drawn by render/nest.ts): how far across the floor it is, 0 to 1 */
  egg?: number;
  /** a boulder from a rockslide: amber, so it stands out from the wall behind it */
  sl?: 1;
  /** a boulder still coming down in a rockslide: from where to where, and how long after the others it starts */
  roll?: { from: V2; to: V2; at: number };
  /** and once you're level with it */
  past?: 1;
}
/** a rockslide in a crevasse: where, which wall it comes down, and once it has started, seconds since and its boulders */
export interface Slide {
  z: number;
  s: -1 | 1;
  seed: number;
  t?: number;
  rocks?: Deco[];
  /** one of Nightfall's beams, not a rockslide (game/rays.ts): the next burst at its foot, and that you've gone by */
  night?: 1;
  past?: 1;
  /** seconds since it fired */
  lit?: number;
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
  /** a pack of Wardens */
  mini?: 1;
  /** dart ship squads: how far behind the leader each ship flies, and where each one ends up relative to the
      squad's centre as the squad closes in on the middle of the track */
  dz?: number[];
  to?: V2[];
  /** fighters called in during a boss fight: always head-on, never a dogfight; fierce ones fire sooner and
      faster */
  boss?: 1;
  fierce?: 1;
  /** (fighters) they come head-on rather than up from behind: see game/inbound.ts */
  hd?: boolean;
  /** the very old friend, on its own (see the secret trophy) */
  old?: 1;
}
export type District = 'core' | 'homes' | 'works';
export interface Zone {
  z0: number;
  b: Biome;
  /** a stretch of city: what kind of district, and how run down it is (0 gleaming, 1 ruined) */
  dt?: District;
  dk?: number;
}
/** a building: along z from its front, across from x0 to x1, its roof at `top` (from the rail), its style and decay.
    back: a second row; over: across the avenue, under your path; prop: something stands on its roof */
export interface Block {
  /** how many street crossings come before it */
  k?: number;
  z: number;
  d: number;
  x0: number;
  x1: number;
  top: number;
  st: number;
  dk: number;
  seed: number;
  back?: 1;
  over?: 1;
  /** it stands between two streets, where your rail crosses from one to the other */
  mid?: 1;
  prop?: 1;
  /** coming down (game/crash.ts): seconds since it began to go */
  fell?: number;
}
export type CarKind2 = 'sedan' | 'sport' | 'van' | 'pickup' | 'suv' | 'hover' | 'coupe' | 'muscle' | 'camper' | 'farmtruck' | 'wagon' | 'hoverpod' | 'taxi' | 'bigsuv' | 'offroad' | 'offroadopen' | 'police' | 'policesuv' | 'ambulance' | 'firetruck';
/** every civilian, aircraft too */
export type CivKind = CarKind2 | 'newsheli' | 'airliner' | 'privatejet';
/** something to shoot in a city: a rooftop gun, a roadblock's gun post or barrier, a dish or tank, an air bridge, or
    a car. x across from the rail, y from its height. foe: it fires at you */
export interface CityBit extends Target {
  /** how many street crossings come before it */
  k?: number;
  ct: 1;
  kind: 'msl' | 'flak' | 'art' | 'post' | 'bar' | 'dish' | 'tank' | 'span' | 'car' | 'light' | 'slab' | 'ice';
  foe?: 1;
  /** a gun on the wall of the mothership's trench (game/trench.ts) */
  tr?: 1;
  x: number;
  y: number;
  z: number;
  max: number;
  /** its clock, the shots left in this burst, when the next goes, and the muzzle flash */
  t: number;
  q?: number;
  qt?: number;
  mf?: number;
  /** (traffic lights) which side of the avenue it stands on, and seconds since it was brought down */
  sd?: -1 | 1;
  fall?: number;
}
/** one length of an arch of ice on the Frozen moon (game/iceArch.ts): which arch, which length, and whether it has come down */
export interface IceBit extends CityBit {
  arch: IceForm;
  i: number;
  landed?: 1;
  /** it has hit an enemy */
  struck?: 1;
}
/** ice standing on the Frozen moon. An arch can be shot down: its lengths, seconds since it was first hit, since it broke, the length that
    broke, and whether it broke too near to be allowed to hit you */
export interface IceForm {
  z: number;
  k: 'arch' | 'spire' | 'ribs';
  /** big enough to be seen from far off */
  far?: 1;
  x: number;
  s: number;
  a: number;
  bits?: IceBit[];
  shed?: number;
  fall?: number;
  from?: number;
  safe?: boolean;
}
/** ice in the Ice caves (game/caveIce.ts): a stalactite, which can be shot off the roof; a stalagmite (way: one that stands in your way); or a lump
    of the roof that comes down in the cave-in. How high it stands, seconds since it began to fall, and how far down it has come */
export interface CaveIce {
  z: number;
  k: 'tite' | 'mite' | 'rock';
  x: number;
  s: number;
  h: number;
  a: number;
  way?: 1;
  /** a great asteroid coming straight at you: which ways past it are open (l, r, u, d), and where it meets you */
  open?: string;
  z0?: number;
  bit?: CaveBit;
  fall?: number;
  dy?: number;
  down?: 1;
  /** you've gone by it; it broke too near to be allowed to hit you; and it has hit an enemy */
  past?: 1;
  safe?: boolean;
  struck?: number;
  /** it's going to pieces: for how long, how far it had fallen when it did, and whether it broke on the floor (from its tip up) */
  crum?: { t: number; dy: number; land: boolean };
}
export interface CaveBit extends CityBit {
  /** an asteroid adrift beside your way: auto-fire takes these too, when nothing else is under the reticle */
  ast?: number;
  cave: CaveIce;
}
export interface Span extends Omit<CityBit, 't'> {
  t?: number;
  /** half its height, its depth, whether it's at your height, decay */
  th: number;
  d: number;
  low: boolean;
  dk: number;
  seed: number;
  /** seconds since it was brought down */
  fall?: number;
  warned?: 1;
  /** (an overhead one, shot about) whether it has been decided if an end gives way; then the side still holding it up,
      how long ago the other end went, and whether you've been told to roll */
  sagged?: 1;
  /** (one you shot down) the big pieces left hanging by their bars, till they drop on you */
  slabs?: Slab[];
  hold?: -1 | 1;
  sag?: number;
  told?: 1;
  /** the lumps of it that have already landed on a vehicle */
  struck?: number[];
}
/** a piece of a broken air bridge: where it is across the bridge, how long it has been dropping, and how far it has come */
export interface Slab extends CityBit {
  u: number;
  drop?: number;
  dy: number;
  struck?: 1;
  seed: number;
}
/** a car: its model, speed, and which way it goes (along the road, or across on a side street) */
export interface Car extends CityBit {
  car: CarKind2;
  v: number;
  dir: -1 | 1;
  want: number;
  cross?: 1;
  /** the middle of the street it's on */
  cx: number;
  /** its lane, from the middle of the road, how far along it is (level/city.ts laneAt), and how far it turns to follow the bends */
  ln?: number;
  s?: number;
  yaw?: number;
  col: number;
  wreck?: 1;
}
export interface RoadBlock {
  /** a blockade on the suspension bridge, in the way of the convoy you're escorting (game/flotilla.ts) */
  br?: 1;
  /** how many street crossings come before it */
  k?: number;
  z: number;
  posts: CityBit[];
  bars: CityBit[];
  told?: 1;
  /** 1: you left it standing; 2: cleared; 3: a hidden path took you past it */
  done?: 1 | 2 | 3;
  /** 1 once it has pulled back up the street and set up again (game/city.ts) */
  rounds?: number;
}
export interface WireEnd {
  x: number;
  roof: number;
  y: number;
}
export interface City {
  blocks: Block[];
  spans: Span[];
  guns: CityBit[];
  props: CityBit[];
  roads: RoadBlock[];
  /** the middle of each side street */
  stops: number[];
  /** the traffic lights there, made as you come to them, by place */
  lights: Map<string, CityBit>;
  /** power lines across the avenue: at each end (left, then right) a roof, how far across from the middle of the street it
      is, and the mast on it that holds them */
  wires: { z: number; n: number; dk: number; ends: [WireEnd, WireEnd] }[];
}
/** what a sector is built round, and the two things that turn up in it more than usual (they change every sector) */
export type Extra = 'gates' | 'ground' | 'towers' | 'eel' | 'dragons';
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
  /** the seed it was laid out from */
  seed?: number;
  /** how long its last stretch is, if longer than usual */
  tail?: number;
  /** (and how much of the end is kept quiet for a boss's entrance) */
  hush?: number;
  /** (while it's being generated) adds a flight of enemy fighters at z */
  flight?: (z: number) => void;
  /** a stretch where the rail runs dead straight: down the Ark Citadel's trench */
  str?: { z0: number; z1: number };
  px: Wav[];
  py: Wav[];
  /** the open ocean (level/ocean.ts): where it begins, its fortresses, its ships, and the great bridge across it; and the fleet's battle */
  sea?: { z0: number; forts: { z: number; x: number }[]; ships: Ship[]; br: number };
  fleet?: { z: number; end: number; open: number };
  /** boats out on the lagoons */
  boats?: Ship[];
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
  /** how many airliners and jets have flown over so far (counting from 1 where there's only to be one): two at most */
  air?: number;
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
  /** where enemy carriers come through */
  carriers: number[];
  /** the ocean's carrier is a ship, on this side of your way */
  flat?: { side: number };
  /** a layout for dogfights: open sky from end to end */
  sky?: 1;
  /** the sector's two extras, the hard stretch before its main event, and the crystal run after it */
  extras?: Extra[];
  test?: { z: number; end: number };
  reward?: { z: number; end: number };
  /** its streets and buildings, if any of it is city (an expressway has only traffic) */
  city?: City | null;
  /** where the rail crosses over a row of city buildings into the next street: where it starts, how long it takes, which
      way it goes */
  hops?: Hop[];
  slides?: Slide[];
  /** where Nightfall fires on the way (level/rays.ts) */
  rays?: Slide[];
  /** where the Gyre rolls by before its fight (level/orbs.ts): far off, coming at you, or cutting straight across in front of you */
  orbs?: { z: number; kind: 'far' | 'chase' | 'cross'; done?: 1 }[];
  /** where the Kraken is seen on its way to its fight (level/kraks.ts) */
  kraks?: { z: number; kind: 'shadow' | 'smash'; done?: 1 }[];
  /** the Dune sea (level/dunes.ts): where the worm turns up, and what stands in the sand */
  worms?: { z: number; kind: 'far' | 'swim' | 'leap' | 'maw'; done?: 1 }[];
  /** the Frozen moon (level/moon.ts): where the Icebreaker crosses and the side it goes off to, and the ice */
  moon?: {
    cross: number; side: number; crossed?: 1; said?: number;
    ice: IceForm[];
  };
  /** the Hive city (level/hive.ts): its towers and bridges of bone, and the stretch where the carrier with the key is caught */
  hive?: { sc: IceForm[]; cv: number; end: number; side: 1 | -1; met?: 1; down?: 1; from?: V3; z1?: number; /** (the carrier: how far through its weaving it is, and how hard it has been hit) */ sw?: number; wild?: number };
  /** the Ice caves (level/caves.ts): the ice in them, and where the cave-in starts and ends */
  cav?: { ice: CaveIce[]; z0: number; z1: number; say?: number; next?: number };
  /** what else stands on the hive's open worlds (level/land.ts) */
  land?: import('./level/land').Land[];
  /** a flight from one world to the next (level/passage.ts): no boss, and no number of its own */
/** (a world you've come down to from space) where the ground has finished rising to meet you: see level/descend.ts */
  fall?: number;
  pas?: import('./level/passage').Passage;
  /** how much of its story you've heard */
  said?: number;
  /** where the tunnel the worm bored starts and ends */
  bore?: [number, number];
  bored?: 1;
  sand?: { z: number; k: 'ribs' | 'wreck'; x: number; s: number; a: number; /** seconds since the worm went through it, and which way it was going */ t?: number; go?: number }[];
  /** the stretch it does that in, in place of a train */
  chase?: { z: number; end: number; open: number };
  /** where you catch up with a supply convoy, and where it gets away */
  /** (br: a friendly one instead, over a suspension bridge from z0 to z1, with blockades at these places) */
  convoy?: { z: number; end: number; done?: 1; br?: { z0: number; z1: number; stops: number[] } };
  /** where an airliner comes down (level/crash.ts), and which side of it burns */
  crash?: { z: number; end: number; open: number; pass: 1; side: number; hit: number; told?: 1; done?: 1 };
  /** how many layouts were tried to get this one */
  tries?: number;
  /** a boss that first attacks part-way through the sector, then breaks off: where it comes and the open
      stretch kept clear for the fight */
  mid?: { z: number; end: number; open: number };
  /** a stretch with a railway alongside, and an armoured train on it: where it comes, where the battle ends, how far
      the line runs on, and which side it's on */
  train?: { z: number; end: number; open: number; side: -1 | 1; /** one you catch up with and overtake */ pass?: 1;
    /** where your rail crosses over the railway to its other side (the middle of each crossing), and how long one is */
    cross: number[]; clen: number };
}

export type CarKind = 'loco' | 'gat' | 'msl' | 'can' | 'flat' | 'haul';
/** something to shoot on the armoured train, at p in its car's frame */
export interface TrainPart extends Target {
  tp: 1;
  kind: 'gat' | 'msl' | 'can' | 'hut' | 'drone' | 'eng';
  p: V3;
  max: number;
  /** still behind its armour plates: they blow off once its strength is down to this */
  arm?: number;
  /** muzzle flash, recoil, and when (in train time) a charging cannon fires */
  mf?: number;
  rec?: number;
  chg?: number;
}
export interface TrainCar {
  /** broken off the end: which way it tips (away from the side you were on) */
  sd?: -1 | 1;
  kind: CarKind;
  /** (haul) which piece of the War Machine is on it */
  load?: 'leg' | 'tusk' | 'head' | 'dish';
  z: number;
  /** its half length, if it's longer than the others (a flatbed) */
  half?: number;
  parts: TrainPart[];
  fireT: number;
  launchT: number;
  /** seconds since it was wrecked; off the train (its own speed), tipping over and sliding off the line */
  wreck?: number;
  off?: 1;
  v?: number;
  roll?: number;
  slide?: number;
  /** you've gone past it (heard once) */
  by?: 1;
}
export interface Train {
  /** sector 8's: it's carrying the War Machine in pieces and always gets away, however many of its guns you shoot off. Seconds until more of them, and how many
      squadrons have come */
  haul?: { t: number; n: number };
  /** crossings over it you've been told about */
  xs?: number;
  /** one you catch up with, and work along from its last car to its engine */
  pass?: 1;
  /** its own speed along the track */
  v: number;
  /** how far you've moved up alongside it from its tail; whether you're gaining on it; seconds since that changed;
      and how many times you have */
  adv: number;
  up?: boolean;
  sg: number;
  surges: number;
  near?: number;
  /** its reactor has been announced as exposed */
  bare?: 1;
  /** only the engine is left to fight (said once) */
  alone?: 1;
  ph: 'in' | 'fight' | 'out' | 'dead';
  t: number;
  /** the engine's place along the track */
  z: number;
  side: -1 | 1;
  cars: TrainCar[];
  /** shots waiting to go */
  q: { at: number; c: TrainCar; p: TrainPart; k: number; sp: number; done?: 1 }[];
  boomT: number;
  total: number;
  /** you've been told about the armour plates */
  told?: 1;
}

/** A care package by parachute (game/drops.ts): shot open, a first-aid kit restores shield and an ammo crate
    refills your cannons. x is its place across the track. */
export interface Pack extends Target {
  pk: 1;
  /** no parachute: it's drifting in, out in orbit */
  bare?: 1;
  /** (chest: the ARMED cheat's ammo chest, which is yours if you reach it, too) */
  kind: 'aid' | 'ammo' | 'chest';
  t: number;
  x: number;
  /** seconds since it was shot open */
  open?: number;
  /** under a roof it isn't parachuted in: it rises out of a floor hatch at this point along the track */
  zw?: number;
  /** a roadside crate: standing on the ground beside the rail at this point along the track (x across) */
  gz?: number;
  /** out in the open (a dogfight, or a boss fought there): hanging under its parachute here in the world, and which side of you it came */
  wp?: V3;
  sd?: 1 | -1;
}

/** A building across the track on the open range. You climb over either kind by aiming up (higher for a tall
    one), or shoot a tall one down (it collapses into rubble low enough to fly over); crash into it and you lose
    shield.
    Coordinates are world units: x across from the track's centre line, heights up from the ground (5 below the
    rail), z along the track from its front face. */
export interface Tower extends Target {
  tw: 1;
  /** you flew into it */
  rammed?: 1;
  /** (in a city) how much further down the street is than open ground */
  dn?: number;
  z: number;
  /** how deep it runs along the track */
  d: number;
  x: number;
  hw: number;
  h: number;
  tall: boolean;
  max: number;
  /** its turrets: when the next one fires, and which */
  ft?: number;
  fn?: number;
  /** for its window pattern and cracks */
  seed: number;
  /** seconds since it came down (shot, nuked or crashed into) */
  fall?: number;
  /** only there for the Ironclad to drive through: it doesn't fire and isn't in your way */
  prop?: 1;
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
  /** (the Hive city) a door that opens like an iris, held shut by two living knots */
  iris?: 1;
  /** (in space) a great ring adrift across your way, its field held up by three generators round the rim */
  ring?: 1;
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
      the open range, leads into a building's hidden floor; over water (lake, bridge) it's a giant open pipe */
  surf: Biome;
  /** the hard part of the main track that the hidden path goes round */
  skip: 'warden' | 'ambush';
  /** 1 once you have passed it, 2 if you smashed through */
  done?: 1 | 2;
  /** the hint has been spoken */
  told?: 1;
  /** seconds you've been aiming at it, within reach */
  aim?: number;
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
  /** (Spread's fan) how far to the side of your aim it goes, in screen units */
  fan?: number;
  /** (VR) the straight line it flies: from the muzzle, along the controller's own line as it was when you fired */
  ray?: [V3, V3];
}

export interface BossDef {
  dist: number;
  name: string;
  /** what it's known as, shown with its name when it appears */
  title: string;
  col: string;
  core: string;
  n: number;
  ang: (i: number) => number;
  rs: number;
  spin: number;
  intro: string;
  /** a military boss (sector 9 on): 'ground' drives along the ground, 'air' flies. Its armour blocks are
      turrets, pods and engines: boxes at fixed places on its body (pos, the centre, and box, the half sizes,
      in boss units), not blocks on a ring */
  mil?: 'ground' | 'air';
  /** its size against the other bosses (1 if not given) */
  sz?: number;
  /** for a ground boss, how far its core sits above its wheels' contact with the ground */
  base?: number;
  pos?: (i: number, b: Boss) => V3;
  box?: (i: number) => V3;
  /** an armour piece's own shape (around its pos), when it isn't a box: a pod, a missile, a nozzle */
  mesh?: (i: number, b: Boss) => Mesh3;
  /** it first attacks part-way through its sector, then breaks off and returns for the real fight at the end */
  mid?: boolean;
  /** the core's size against the usual (1 if not given), and where it sits if not at the boss's centre */
  cr?: number;
  coreAt?: (b: Boss) => V3;
  /** its armour and core are this much tougher than usual (the War Machine) */
  tough?: number;
  /** a walker that fights over land and lagoons alike, wading through the water (the War Machine) */
  wade?: boolean;
  /** how much tougher than the rest each of its pieces is (1 if not given) */
  hard?: (i: number) => number;
  /** it fights over a lagoon, diving under it and coming back up (the Leviathan) */
  sea?: boolean;
}
export interface BossSeg extends Target {
  /** (the War Machine's panels) when the Vortex inside comes out */
  reload2?: number;
  /** (armoured for now) its full strength, and what it had left last frame */
  full?: number;
  last?: number;
  seg: 1;
  i: number;
  a: number;
  /** a military boss's weapon just fired: the flash (seconds left) and which tube or barrel it came from */
  mf?: number;
  mk?: number;
  /** a rocket pod's tubes that have fired and not yet reloaded (bit k for tube k), and seconds to the reload */
  empty?: number;
  reload?: number;
  /** a turret that turns on its own: which way it points (radians from straight ahead), and until when (boss
      time) it stays turned on you to fire */
  yw?: number;
  lock?: number;
  /** how far a launcher's box is raised to fire, 0 to 1 */
  el?: number;
  /** out of reach and out of sight for now (a weapon stowed inside the hull) */
  hide?: number;
  /** a Widow's leg: how many of its three joints are broken (from the bottom up), and what the unbroken ones above can take */
  stg?: number;
  more?: number;
  /** how far a Hydra's great gun has run out to fire, or a Kraken's arm is raised to slap the water, 0 to 1 */
  out?: number;
  /** how far a hatch or door on this piece is open, 0 to 1 */
  door?: number;
  /** (the Bastion's revolver launchers) how many missiles have gone, so which chamber is next, and how far its cylinder has turned (radians) */
  chm?: number;
  spn?: number;
}
export interface BossCore extends Target {
  core: 1;
  max: number;
}
export interface Boss {
  /** (the Leviathan) what its reactor had left when it began to burn out */
  lastGo?: number;
  /** it has come in on its own and is fought where it stands (the Gyre) */
  here?: 1;
  /** (the War Machine) seconds to its next big move and its next Vortex */
  ramN?: number;
  /** the Leviathan going down: seconds */
  sunk?: number;
  /** the War Machine: which act of its fight it's in (0 to 2), and its big moves so far */
  stg?: number;
  bigN?: number;
  /** (the War Machine) the big move it's making, for how long and to which side; how far its tower has risen and its head is down to charge (0 to 1);
      its stride, which way it's stepping, and how far it rides up and down; seconds to its next mortars; and which bay's next */
  wa?: { k: 'swing' | 'lance' | 'stomp' | 'wake' | 'rage'; t: number; i?: number };
  twr?: number;
  /** (the War Machine) calling Nightfall down: the call, then the strike; 0 once it's ready to; and which of its dish and aerials are gone (earGone) */
  nf?: { ph: 'call' | 'fall'; t: number; said?: number; /** the beam sweeping over the ground at you, while it's still calling */ bm?: { t: number; at: [number, number]; go?: [number, number]; hit?: 1; bt?: number } };
  /** (the War Machine) how far it has sat back on its haunches to call Nightfall, 0 to 1 */
  sit?: number;
  nfT?: number;
  dsh?: number;
  gt?: number;
  stp?: [number, number];
  bob?: number;
  msT?: number;
  vxN?: number;
  /** (the Icebreaker) how far it has torn open, 0 to 1 */
  xf?: number;
  /** (the War Machine) how long since it dropped out of the sky, which of its moves have been called out, charges still to come in this run, and
      whether this is one of them */
  ent?: number;
  told?: string[];
  runN?: number;
  again?: boolean;
  vxT?: number;
  /** (the Gyre) which way it faced last frame */
  wasY?: number;
  kind: BossKind;
  def: BossDef;
  loop: number;
  S: number;
  phase: 'in' | 'fight' | 'flee' | 'die';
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
  /** (the Maw) breaking off: flying out, away while its planes cover it (nothing on it can be hit), or coming back;
      seconds in this stage, how many times it has, and when it last did */
  ret?: 'out' | 'away' | 'back';
  /** (the Maw) charging you: rearing up to face you, coming, or past you; seconds in this stage; whether the roll warning has
      shown; and seconds since you last rolled */
  ram?: 'aim' | 'go' | 'past';
  ramT?: number;
  ramW?: 1;
  ramR?: number;
  retT?: number;
  retN?: number;
  retAt?: number;
  /** where you circle meanwhile */
  hub?: V2;
  /** (the Maw) when its cannon turrets next fire on their own, and whose turn it is */
  gunT?: number;
  gunN?: number;
  wasOpen: number;
  /** (the Whiteout) how far out of its block of ice it is; its shoulder wheels: how far round, how much a windmill, where they're turning to and
      seconds to the next turn; seconds left of a windmill; seconds into a pound; the cracks it has made in the lake; its blizzard, seconds to the
      next change and how thick it is */
  wake?: number;
  whl?: { a: number; w: number; to: number; next?: number }[];
  mil?: number;
  pnd?: number;
  crk?: { x: number; z: number; t: number; a: number }[];
  blow?: boolean;
  bzT?: number;
  bzK?: number;
  dieT: number;
  nextBoom: number;
  emit: number;
  tip?: number;
  /** rockets waiting to leave their tubes in a ripple: when (in boss time), which pod and which tube */
  rip?: { at: number; i: number; k: number; sp?: number }[];
  /** launch smoke hanging where rockets left their tubes: boss-local points, and seconds since */
  smk?: { p: V3; t: number; hurt?: 1 }[];
  /** (flying, every weapon on one side gone) how far that has tipped it, which side, and seconds to the next puff of smoke */
  sag?: number;
  sagS?: number;
  sagT?: number;
  /** what's streaming off its wrecked side, in the world: smoke, fire and sparks */
  wr?: { k: 'smoke' | 'fire' | 'spark'; p: V3; v: V3; t: number; life: number; r: number }[];
  /** (the Storm Crow) flares it has dropped to draw off your missiles, each good for one, and seconds till it can drop more */
  flr?: Decoy[];
  flrT?: number;
  /** a run of flares still to come (waves left, seconds to the next) as it breaks your lock; and what it had when you started
      following: which lock that was, its weapons, and all its strength */
  slv?: { n: number; t: number };
  led?: { at: number; n: number; hp: number };
  /** how much its toughest weapon takes */
  one?: number;
  /** a ground boss turns a little as it swerves (radians, about the vertical) */
  yaw?: number;
  /** a jump jet's nozzles: 0 pointing down at the ground (hovering), 1 pointing back (flying) */
  noz?: number;
  /** its first, mid-sector attack (it breaks off before it's beaten), or its return at the end (fiercer) */
  mid?: 1;
  back?: 1;
  /** (mid) how much of its strength has gone (0 to 1), which speeds up its fire, and that it has called for help */
  rage?: number;
  raged?: 1 | 2;
  /** seconds since it broke off, and which way it turned */
  ft?: number;
  fside?: number;
  /** where the Leviathan holds itself across the track (it comes back up somewhere new after a dive) */
  lox?: number;
  /** seconds until it calls in the next squadron of fighters */
  sqT?: number;
  /** the Juggernaut's rail cannon: charging (seconds left until it fires) and its recoil after firing */
  chg?: number;
  rec?: number;
  /** its main turret's turn (radians from straight ahead) and the countdown to its next spell tracking you */
  gait?: number;
  ty?: number;
  trk?: number;
  /** how far a flying boss has climbed above its usual height to clear a crevasse's walls */
  lift?: number;
  /** nose up (+) or down (-), radians */
  pitch?: number;
  /** the Leviathan's dive: up (fighting), down (diving), under (out of sight), rise (breaching); the time in it;
      how deep it is below its hover (boss units); and the splashes and spray it has thrown up */
  dv?: 'up' | 'down' | 'under' | 'rise';
  dvT?: number;
  sink?: number;
  spl?: { p: V3; t: number; big: number; w?: V3 }[];
  /** its laser turret: how far out of the hull (0 stowed, 1 up), its stage (out, aim, fire, back), the time in
      it, which way it points, the sweep's start and how far it has swept, and the time to its next attack */
  lz?: 'out' | 'aim' | 'fire' | 'back';
  lzE?: number;
  /** the Vesper: how far its rotors are tipped forward, and how many passes it has made */
  tlt?: number;
  /** the Storm Crow in the open: what it's doing, for how long and until when, which side it favours, the height it's making for, and
      how long you've been on its tail */
  man?: 'loop' | 'run' | 'break' | 'hang' | 'lead' | 'dash';
  /** (the Storm Crow) where it has been, newest last: you fly along this when you follow it */
  path?: V3[];
  manT?: number;
  manN?: number;
  tack?: 1 | -1;
  climb?: number;
  onIt?: number;
  runs?: number;
  lzT?: number;
  lzY?: number;
  lzB?: number;
  lzS?: number;
  lzD?: number;
  lzN?: number;
  /** the Leviathan crippled (two lift fans shot off): falling, then down (floating on the lagoon, or on its treads
      over land); cy and cvy its height (rail-relative, before dives) and how fast it's falling */
  crip?: 'fall' | 'down';
  /** seconds to the Hydra's next charge, or to the Widow's next pounce once it's on the ground, and whether it's dropping back out of one */
  pncT?: number;
  /** the Hydra: coming in at you, or falling back; for how long; seconds to its next pass; and the flights of drones it has launched */
  wave?: 'in' | 'out';
  wvT?: number;
  wvIn?: number;
  wvN?: number;
  /** the Kraken: reaching for you or holding you, since when, how far its arms are out (0 to 1), and the damage its arms have taken since it caught you;
      how far its beak is open; seconds to its next big move, and how many it has made; to its next torpedoes */
  grb?: 'aim' | 'held';
  grT?: number;
  gr?: number;
  grH?: number;
  bk?: number;
  actT?: number;
  actN?: number;
  tpT?: number;
  /** how far it has split open, 0 to 1, and the drone that came out of it (world place; seconds to its next swoop and squadron) */
  cleft?: number;
  dr?: { p: V3; v: V3; yaw: number; pitch: number; bank: number; a: number; t: number; /** which way round it's going, seconds to its next change of mind, and how long and which way it's breaking away */ dir?: number; turn?: number; brk?: number; up?: number; more?: 1 };
  /** the satellite strike the drone is calling down: how long it has been guiding it, the last warning given, and once it fires, for how long */
  /** (off: how far it has been cut off, 0 to 1) */
  /** (the Kraken) seconds until the film of the satellite charging; the countdown waits for it */
  film?: number;
  sky?: { t: number; said: number; hit?: number; off?: number };
  /** how long it had been about before the fight (so its arms carry on moving without a jump) */
  t0?: number;
  /** (swimming by) how wide its arms are spread behind it, 0 to 1 */
  swim?: number;
  /** (the Gyre) how far shut it is (1 a ball, 0 open on its legs), what it's doing and for how long, how far the ball has turned, which way its
      top half points, how high it was as it began to fold, and how many times it has charged this roll */
  orb?: number;
  orbP?: 'walk' | 'shut' | 'roll' | 'open';
  orbT?: number;
  rla?: number;
  tw?: number;
  from?: number;
  /** (the Devourer) its body; what it's doing and for how long; how far up it is and which way it leans; its hole, its next, and its leap; sand in the air */
  wm?: Worm;
  wp?: 'up' | 'aim' | 'over' | 'under';
  wpT?: number;
  wpE?: number;
  /** (on its card in the viewer) */
  card?: 1;
  /** which of its attacks it used last */
  wpN?: number;
  lean?: number;
  hole?: V3;
  next?: V3;
  arc?: { a: V3; p: V3; b: V3 };
  bit?: 1;
  puffs?: { p: V3; t: number }[];
  rams?: number;
  /** it can't turn until then (b.t): it's just landed */
  stun?: number;
  air?: 1;
  /** how many of its lift fans have been shot off (for the warnings) */
  fanL?: number;
  cy?: number;
  cvy?: number;
  /** its tank treads let down (0 stowed under the hull, 1 down on the ground), and whether it was over the lagoon */
  trd?: number;
  wet?: boolean;
  /** its drone bays: how far open (0 to 1), seconds into this launch, and seconds to the next */
  bay?: number;
  bayT?: number;
  bayN?: number;
  /** which flank the drones are launching from (-1 left, 1 right), and when each pair came out (for the flash) */
  bayS?: number;
  /** how far its missile turrets are out of their sponsons (1 up, 0 stowed while it dives) */
  msE?: number;
  /** its torpedo compartment's hatches, open for this long after a launch */
  tpo?: number;
  bayF?: number[];
  /** a roll about its own length (radians, + lifts its right side): listing toward a side that lost a lift fan */
  roll?: number;
  /** (the Widow) how high its middle is; each leg's foot (now, in its own frame; planted in the world; and mid-step, from
      where to where); and the legs shot off, falling, then lying where they fell */
  hgt?: number;
  /** Nightfall and the Matriarch (game/ark.ts): how far its canopy or her jaws are open, how long the reactor stays open after the beam, how much
      of her armour is left, and how far her wings are folded */
  jw?: number;
  hot?: number;
  arm?: number;
  fld?: number;
  bared?: 1;
/** the Bastion: which way its hips and legs point, how long it's been bracing, and whether that barrage has gone */
  hips?: number;
  /** (the Hive Queen) how far through a throw each great arm is, the throws to come, and how far she has come down on her legs */
  thr?: [number, number];
  thw?: { at: number; i: number }[];
  low?: number;
  brc?: number;
  volley?: 1;
  /** (the Bastion) which way its hips pointed last frame */
  hipWas?: number;
  /** (the Bastion) seconds since a leg was broken and it fell, still fighting with whatever weapons it has left, and which side it lies toward */
  downT?: number;
  lame?: number;
  /** (it, once down) the Guard fighter it's shooting at instead of you: for how long, and when it last fired; and when it next picks one */
  aly?: { s: AirAlly; t: number; n: number; hit?: 1 } | null;
  alyT?: number;
  /** (the Bastion) how many turns its shoulder launchers have had: every other one is a chain */
  chn?: number;
  /** seconds since it blew up: a small mushroom cloud stands where it fell */
  cloud?: number;
  legs?: { now: V3; at: V2; from: V2; to: V2; t: number }[];
  /** (the Whiteout) how far its head has dropped with its step, 0 to 1 */
  nod?: number;
  wreck?: { a: V3; m: V3; b: V3; t: number }[];
  /** (the Widow) seconds until its leg miniguns next fire */
  kgT?: number;
  /** (the Widow) how far its missile turrets have risen, 0 to 1, and whose turn it is */
  tur?: number;
  turN?: number;
  /** (the Maw) its speed across the arena, the seconds left of a gun run, and to the next */
  mv?: V2;
  /** (the Vesper, over a city) up over the rooftops, and seconds till it changes */
  top?: 1;
  lvT?: number;
  dash?: number;
  /** (the Ironclad) its big missile: how far raised (0 to 1), seconds to the next, and that this one has gone */
  msl?: number;
  mslT?: number;
  gone1?: 1;
  dashN?: number;
  /** (fought in the open: game/open.ts) where it is in the world, where it's heading, its speed, that it has picked where
      to come up, your course as its laser fired, and seconds since you called an airstrike */
  at?: V2;
  goal?: V2;
  way?: number;
  ran?: 1;
  lzO?: { p: V3; v: V3 };
  /** (the Matriarch) her line is locked: she holds still until the beam's burnt out */
  lzK?: 1 | 0;
  strk?: number;
  /** (the Hive Queen) how far the flaps down her back are up, and until when they're held open */
  flp?: number;
  flpT?: number;
  segs: BossSeg[];
  core: BossCore;
  total: number;
  /** (the Whiteout) the copilot has pointed out its blizzard, and its pound */
  bzS?: 1;
  pnS?: 1;
}

/** how long a run has been played, in seconds (game/clock.ts). part: some of it was before the game kept count */
export interface Clock {
  s: number;
  part?: 1;
}

export interface Checkpoint {
  /** which running order of sectors it was saved in (2: with the Dune sea) */
  v?: number;
  sp?: Partial<Record<SpecialKind, number>>;
  up?: Partial<Record<UpKind, number>>;
  /** how long the run had been played (none: from before the game kept count) */
  time?: Clock;
  seed: number;
  /** the seed its sector was laid out from */
  lay?: number;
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
  /** (the start of one you fly to first) that you've made the flight; or, part-way through the flight, which one it is */
  landed?: boolean;
  pas?: import('./level/passage').PassTo;
  /** boss airstrikes earned, and kills toward the next */
  air?: number;
  airK?: number;
  /** satellite strikes left, and the lasting cheats that were on */
  sats?: number;
  /** the Devourer's rings already broken */
  worm?: number[];
  /** enemies shot down and missed so far this sector */
  /** how slow the sector had been played at its slowest */
  pace?: number;
  tly?: { hit: number; df: number; miss: Record<string, number>; part?: 1 };
  gl?: import('./game/goals').Marks;
  unstop?: boolean;
  loaded?: boolean;
  helped?: boolean;
  cheat?: boolean;
  /** nothing started again since the story began */
  whole?: boolean;
  /** an enemy carrier was here, or due, and hadn't been dealt with: it comes again */
  cv?: 1;
  /** what you came into the sector with, to start it again (title screen: Sector X: new run) */
  st?: Partial<Checkpoint>;
}

export interface Dust {
  x: number;
  y: number;
  z: number;
}

/** One run in progress (also used, not live, as the attract-mode backdrop behind the title menu). */
/** what trophies need to know about the current run */
/** a sector's count of enemies shot down and missed (game/tally.ts): what's in view now and for how long, what has been counted, and the result */
export interface Tally {
  hit: number;
  /** dogfighters shot down, counted on their own */
  df: number;
  miss: Record<string, number>;
  seen: Map<object, number>;
  done: WeakSet<object>;
  /** part of the sector wasn't counted */
  part?: 1;
  end?: { all: number; pct: number; was?: number; nb?: boolean };
}
export interface RunTrack {
  /** lost a shield this sector */
  hit: boolean;
  /** restarted from a checkpoint at some point */
  cp: boolean;
  /** this whole story, from sector 1, without starting anything again */
  whole: boolean;
  /** this flight between worlds from its start, without losing a shield */
  fly: boolean;
  /** used the skip-to-boss cheat */
  cheat: boolean;
  /** the slowest game speed it's been played at since the sector began */
  pace: number;
  /** special weapons fired this run */
  used: SpecialKind[];
}

/** a friendly fighter: its place in the formation, where it is now (relative to the track ahead of you) and when
    it can fire next */
export interface Ally {
  /** nose up this far as it climbs away (radians) */
  pit?: number;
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
  /** nose up this far as it climbs away (radians) */
  pit?: number;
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
/** a fighter flying free in a dogfight arena: where it is (world), which way it points (yaw about the vertical, 0
    down the track, positive to the right; pitch, positive nose up), how it's banked, and its speed. Enemies also
    keep what they're doing: circling (loop), making an attack run on you or an ally (run), or breaking away */
export interface AirPilot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  bank: number;
  spd: number;
  mode?: 'loop' | 'run' | 'break' | 'flee';
  /** seconds left in this mode */
  mt?: number;
  /** the loop's middle, radius and direction, or where it breaks away to */
  cx?: number;
  cy?: number;
  cz?: number;
  lr?: number;
  dir?: number;
  /** who an attack run is on: you (null) or a Guard fighter */
  vic?: AirAlly | null;
}
/** a Guard fighter in a dogfight arena */
export interface AirAlly {
  a: AirPilot;
  seed: number;
  cool: number;
  tgt: Enemy | null;
  /** seconds since it was hit, while it's away for repairs */
  down?: number;
  /** heading home for good, not hit */
  home?: 1;
  sx?: number | null;
  sy?: number;
}
/** a dogfight off the rail: the offer (aim up to accept), flying out to the arena, the fight, then back to the rail.
    The arena is a disc of open sky: c its middle, R its radius, floor and ceil the heights you're held between */
/** a tall tower in the Vesper's fight (game/towers.ts): where, its place on the city's grid, half its width and depth, its height now and when it was
    whole, and the strength it has left; where it's been hit (which side, how far along it, how high), the middle of all that damage (dw: how much),
    and which way that side faces; cut: it has snapped, and this is the stump */
export interface Skyscraper extends Target {
  sk: 1;
  x: number;
  z: number;
  i: number;
  j: number;
  w: number;
  d: number;
  h: number;
  full: number;
  max: number;
  seed: number;
  scars: { p: V3; r: number }[];
  dw: number;
  dy: number;
  dir: V2;
  cut?: 1;
}
/** the top of one coming down: the tower it was, from this height up. It sinks into the break (eat: metres of it gone so far, v: how fast), leaning (a)
    over the side that was hit; next: where the next few floors burst */
export interface TowerTop {
  t: Skyscraper;
  y0: number;
  len: number;
  dir: V2;
  a: number;
  eat: number;
  v: number;
  next: number;
  age: number;
}
/** a piece of a building in the air: its middle, its speed, half its size each way, how far it has turned and how fast, and its tower's colour */
export interface TowerBlock {
  p: V3;
  v: V3;
  s: V3;
  a: V2;
  va: V2;
  col: string;
  seed: number;
}
/** rubble (how wide, how high), a chunk in the air, and a puff of dust */
export interface Rubble {
  x: number;
  z: number;
  r: number;
  h: number;
  i?: number;
  j?: number;
}
export interface Chunk {
  p: V3;
  v: V3;
  r: number;
  a: number;
  t: number;
}
export interface TowerDust {
  p: V3;
  r: number;
  t: number;
}
/** a car in the streets under the Vesper's fight: which way its street runs, where along it, which way it's going and how far to the side, its speed
    and heading; out: seconds since it was crushed */
export interface StreetCar {
  k: CarKind2;
  ns: boolean;
  line: number;
  s: number;
  dir: number;
  off: number;
  v: number;
  max: number;
  h: number;
  col: number;
  t: number;
  wait?: number;
  out?: number;
}
export interface AirFight {
  /** (the Vesper's) its tall towers; how long one has hidden you from it, and whether you've been told; when it next brings one down; and seconds
      until you can be warned of one ahead again */
  towers?: Skyscraper[];
  /** how many towers the enemy has brought down: too many, and the city is lost */
  lostN?: number;
  tops?: TowerTop[];
  blocks?: TowerBlock[];
  /** where pieces have landed since the streets were last told */
  fell?: V2[];
  fellT?: number;
  heaps?: Rubble[];
  chunks?: Chunk[];
  dust?: TowerDust[];
  /** (and in its streets, game/below.ts) the traffic, the blockade and the crossing it holds, and what you've been told */
  cars?: StreetCar[];
  block?: Enemy[];
  hold?: V2;
  toldB?: 1;
  toldC?: 1;
  freed?: 1;
  hidT?: number;
  hidTold?: 1;
  wreckT?: number;
  tallT?: number;
  /** a boss fought in the open (game/open.ts): you fly free, or you're carried round it in a ring; and whether it's a lagoon */
  bs?: 'free' | 'ring';
  /** the same, round the enemy's aircraft carrier (game/flattop.ts) */
  ship?: 'free' | 'ring';
  /** the boss is down: seconds until the next of its planes falls */
  drop?: number;
  /** (flying free round a boss) you've taken the controls */
  flown?: 1;
  /** it's over water; and that water is the open ocean, with nothing on the horizon but ships */
  sea?: boolean;
  open?: boolean;
  /** it's in orbit, with nothing below; or inside the Ark Citadel, in its reactor hall */
  space?: boolean;
  /** (or a cavern of ice) */
  grot?: boolean;
  hall?: boolean;
  /** which way Nightfall was as it died: the Ark Citadel is out there behind it */
  seen?: number;
  /** (it) your speed while carried round it, and how long the controls have been let go */
  cv?: V3;
  rest?: number;
  /** (it) which way round it you're going */
  way?: 1 | -1;
  /** it's over a city */
  city?: boolean;
  /** (on offer) your aim has been down from the top of the view since it came, so holding it up there is a choice */
  low?: 1;
  ph: 'offer' | 'in' | 'fight' | 'back';
  /** fighters shot down since the last power-up */
  dry?: number;
  t: number;
  /** (offer) how long you've held your aim up */
  up: number;
  z0: number;
  ground: number;
  c: V3;
  R: number;
  floor: number;
  ceil: number;
  /** you */
  p: V3;
  spd?: number;
  yaw: number;
  pitch: number;
  bank: number;
  /** the bandit your craft is following (when not flying free) */
  tgt: Enemy | null;
  /** (not flying free) what you're locked on to until it's destroyed: a bandit, or one of the carrier's guns; the one
      in view that's about to be; how long it has been in view (below 0: how long until it can lock again); how long
      you've held your aim at the screen's edge to break it; how long since the locked one was hit or aimed at; and
      how long you've been firing at another of the carrier's guns */
  lock?: Enemy | CarrierGun | null;
  cand?: Enemy | CarrierGun | null;
  idle?: number;
  want?: number;
  lkT?: number;
  brk?: number;
  /** (flat screen) seconds since you locked on, so your nose swings round to it gently; and how far you're
      steering for yourself instead, 0 to 1 */
  lkA?: number;
  /** (W A S D) the stick those keys stand for, easing across */
  stick?: [number, number];
  own?: number;
  /** (flying free) what you've chosen to follow, how long you've been steering out of it, and when you began; what's in your reticle that could be,
      for how long, and how long since it left; when that was last read out; and whether you've been told how to steer */
  fol?: Enemy | Boss | null;
  folT?: number;
  folAt?: number;
  /** following a boss: how far above (1) or below (-1) it you've slid */
  rise?: number;
  /** shots at something else while following (three quick ones end it), and set when what you followed has shaken you off */
  astray?: number;
  shook?: 1;
  seek?: { o: Enemy | Boss | Decoy; t: number; off: number; said?: 1 } | null;
  toldAt?: number;
  told?: 1;
  /** your velocity while carried along behind it */
  lv?: V3;
  /** following the curve of the arena's edge: which way round; and your turn last frame */
  wall?: 1 | -1;
  yr?: number;
  /** how strongly the screen's edges glow: near the floor, the ceiling or the edge (0 to 1) */
  warn: number;
  warned?: 1;
  allies: AirAlly[];
  /** columns of vehicles on the ground: the road each is on, how far along its leader is, and its units */
  arm?: { pts: V2[]; s: number; units: Enemy[] }[];
  /** one Guard fighter at most is away for repairs at a time */
  lost?: 1;
  /** the rest of the track's enemies, put aside until you're back on the rail */
  stash: Enemy[];
  /** where the return to the rail started */
  from?: { p: V3; yaw: number; pitch: number };
  /** how far the barrel roll had carried you sideways last frame */
  roll0?: number;
  /** flying into the carrier's hull: how many times so far, how long until another counts, and while you're thrown
      clear, how long is left and which way */
  hits?: number;
  safe?: number;
  bump?: number;
  away?: number;
  /** (VR) which way the view faces, and how fast it's turning: it eases after your craft's nose and never turns
      fast, for comfort */
  vw?: number;
  /** a boost: seconds of it left, and seconds until you can boost again */
  boost?: number;
  bcool?: number;
  /** how long the boost and brake control has been held, and whether the brake is on */
  held?: number;
  brake?: 0 | 1;
  vt?: number;
  /** how you're really moving (smoothed): on a gun run you slide sideways round the carrier */
  vel?: V3;
  /** (a gun on its back or belly) which side of it you're holding off to */
  az?: number;
  /** you're on one of the carrier's guns (rather than a bandit) */
  gun?: boolean;
  /** shot-down bandits, burning as they fall */
  wrecks?: AirWreck[];
}
/** a shot-down bandit falling in flames: it explodes when it hits the ground */
export interface AirWreck {
  a: AirPilot;
  type: EnemyType;
  seed: number;
  t: number;
  vy: number;
}
/** a dogfight on the scene: friendlies tangling with the raiders circling you */
export interface Dog {
  t: number;
  ships: DogShip[];
  /** when the last raider went down: the friendlies climb away */
  over?: number;
  /** one friendly at most pulls out for repairs per dogfight */
  lost?: 1;
  /** the next time a raider snaps a shot at a friendly */
  snap: number;
}
/** a friendly squadron on the scene: helping out along the track, or an airstrike on the boss */
export interface Wing {
  /** seconds longer (or less) than usual that they stay: they stick with the Gyre while it's rolling by */
  ext?: number;
  t: number;
  mode: 'assist' | 'strike';
  ships: Ally[];
  /** how long they've had nothing to shoot at */
  idle?: number;
  /** broken off, and on its way */
  out?: 1;
}
/** a satellite strike in progress: t counts from the call; the beam lands after a second of targeting */
export interface Sat {
  t: number;
  /** how far down the track it can reach: as far as the next roof */
  end: number;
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
  /** the ending, while it plays and behind the results after it (game/finale.ts) */
  fin?: import('./game/finale').Fin | null;
  /** the film of Nightfall charging, while it plays (game/strikeCut.ts) */
  cut?: import('./game/strikeCut').Cut;
  tr?: RunTrack;
  tly?: Tally;
  /** what this sector's goals have counted so far (game/goals.ts) */
  gl?: import('./game/goals').Marks;
  /** how long you've played this run */
  time: Clock;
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
  /** laser seconds left; and a burst from the Furnace or the Cryo lance */
  lz: number;
  jet?: { k: 'flame' | 'cryo'; t: number } | null;
  /** cannon heat from 0 to 1, seconds locked, seconds since the last shot, and auto-fire letting them cool */
  heat?: number;
  lock?: number;
  since?: number;
  rest?: 0 | 1;
  /** upgrades picked so far; the last power-up, while it can still fuse with the next; the fusion running */
  up?: Partial<Record<UpKind, number>>;
  last?: { k: PowerKind; t: number } | null;
  fuse?: { k: FuseKind; t: number } | null;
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
  /** how red each cannon glows from firing, 0 to 1, and how long since it last fired. It's only for show (heat, further down, is what locks them) */
  warm?: [number, number];
  warmS?: [number, number];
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
  /** the UNSTOPPABLE cheat: the shield stays full and nothing takes it down */
  unstop?: boolean;
  /** the ARMEDTOTHECORE cheat: every kind of ammo kept topped up */
  loaded?: boolean;
  /** those two came from the beta's test help (game/help.ts) */
  helped?: boolean;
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
  /** what off is made of on the rail: the dodge or roll, and how far you've floated toward your aim (across, up) */
  slip?: number;
  flo?: [number, number];
  dx: number;
  droll: number;
  sk?: { f: number; c: number; h: number; s?: number; w?: number };
  /** racing out of the Ark Citadel (game/flee.ts): how long so far, and until the next blast */
  flee?: { t: number; n: number; ship?: number } | null;
  /** the empty Guard fighter in the Ark's bay has been pointed out */
  /** your guns have been seen to on the way into the last two sectors */
  fit?: 1 | 0;
  /** the Ark's docked fighters: how far down the rail they're out, seconds to the next launch, and whether you've been told */
  dkz?: number;
  dkt?: number;
  dkSaid?: 1 | 0;
  /** which of the Hive city's own you've been warned about */
  hvSaid?: { stalker?: 1; crestguard?: 1; spitter?: 1; brood?: 1 };
  /** set while you are inside a secret tunnel */
  cave?: Cave | null;
  /** satellite strikes left this sector (one per sector), and one in progress */
  sats: number;
  /** how many finds have come out of the ice (game/iceArch.ts) */
  dug?: number;
  sat?: Sat | null;
  /** the ARMED supply drop on its way in: seconds since it was called */
  /** care packages falling or sliding in, and how many of the level's drops have come */
  packs: Pack[];
  pi?: number;
  /** where along the track the next roadside crate stands, and seconds to the next one in a boss fight */
  sideZ?: number;
  /** this sector's mid-sector boss attack has happened */
  midDone?: 0 | 1;
  /** the armoured train, while it's here, and whether this sector's has been */
  train?: Train | null;
  /** Base has said that Nightfall is being aimed from the ground (game/rays.ts) */
  rayT?: 1;
  /** the story calls already made this sector (game/story.ts) */
  told?: string[];
  trainDone?: 0 | 1;
  sideT?: number;
  /** coming up out of a hidden path: seconds since you broke the surface, and where */
  rise?: { t: number; z: number; rock: boolean } | null;
  /** breaking into a hidden path: a short swing in from the side you came through */
  enter?: { t: number; side: number; rock: boolean } | null;
  /** leaning toward a hidden path you're steering for: -1 left to 1 right */
  lean?: number;
  /** getting clear of a great asteroid: how far across and up you've swung */
  ev?: [number, number];
  /** climbing: how high above the rail the mech is now (world units), and the building it's climbing for
      (it stays up until it's past that one) */
  lift?: number;
  clFor?: Tower | null;
  /** a barrel roll: seconds into it, which way (-1 left, 1 right), and seconds until another is ready */
  brl?: { t: number; dir: number } | null;
  brlCool?: number;
  /** the view's lift for a vertical fork's drift; the drift toward a fork's branch, whether that fork is vertical,
      and the drift held at the split */
  /** when you last lost a shield (performance.now()), for the shields shown large in front of you */
  hitAt?: number;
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
  /** going round a low air bridge: over it or under; and the cue for one coming */
  duck?: { s: Span; dir: -1 | 1 } | null;
  cueB?: boolean;
  /** the traffic in view, how far ahead it has been filled in, and the traffic lights' clock */
  /** when you last shot a civilian vehicle, and when you were last told off for it (seconds) */
  civ?: { last: number; told: number };
  traf?: { cars: Car[]; z: number; t: number; airT?: number; air?: { k: CivKind; reg: string; x: number; y: number; z: number; vx: number; vz: number; t: number; /** how far ahead it keeps (0: a helicopter, over the roofs), and how much it has faded in */ far: number; on: number } } | null;
  /** friendly fighters on the scene */
  wing?: Wing | null;
  dog?: Dog | null;
  /** this sector's raid that circles you has been (one at most, and only where no carrier comes) */
  looped?: 1;
  /** a dogfight off the rail, in open sky (or the offer of one) */
  af?: AirFight | null;
  /** the enemy carrier: it comes through a portal and starts a dogfight */
  cv?: Carrier | null;
  /** you turned a carrier's dogfight down: its fighters come at you on the rail instead (game/update.ts): seconds, how many waves have come, and of how many */
  stay?: { t: number; n: number; of: number } | null;
  /** the carrier you shot down in the dogfight, lying wrecked beside the track, and seconds since you came back to it (game/carrierWreck.ts) */
  wrk?: { c: Carrier; t: number; told?: 1 } | null;
  /** where this sector's carriers come (track z), worked out for each new sector */
  cvAt?: number[];
  /** one is owed to you: see carrierOwed (game/carrier.ts) */
  cvOwed?: 1;
  cvL?: object;
  /** Dogfight mode from the menu: carrier after carrier, nothing else */
  dfOnly?: number;
  /** Endless mode: how many sectors in you are, from 1 (game/endless.ts) */
  endless?: number;
  /** Level select: one sector on its own, which leaves the saved story alone (game/levels.ts) */
  solo?: number;
  /** what you came into this sector with */
  g0?: Partial<Checkpoint>;
  /** its layouts are open sky from end to end */
  sky?: boolean;
  /** the screen dips dark for a moment as you leave or rejoin the rail (1 dark, fading to 0) */
  afk?: number;
  /** a nuclear strike has landed: seconds since, and where (see game/nuke.ts) */
  nk?: { t: number; at: V3 } | null;
  /** banking over to a cracked wall to smash into a hidden path: seconds so far of len, and along the track from z0 to z1 */
  dive?: { s: Secret; t: number; len: number; z0: number; z1: number } | null;
  /** a city under blockade (game/city.ts): the roadblocks to clear, how many are, and whether you've been told and paid */
  siege?: { all: number; got: number; paid?: 1 } | null;
  /** friendly artillery alongside (game/artillery.ts): seconds, what you're marking and for how long, the wait between salvoes, its
      two guns, shells in the air and hits so far; and whether this sector's has been */
  art?: {
    t: number;
    /** how far ahead of you they are */
    d: number;
    bye?: number;
    on: Target | null;
    /** they've been told about the Gyre */
    orb?: 1;
    k: number;
    off?: number;
    cool: number;
    n: number;
    guns: { s: number; z: number; yaw: number; up: number; mf: number }[];
    shells: { g: number; o: Target; t: number; from: V3; to: V3; out?: 1; done?: 1 }[];
  } | null;
  artDone?: 0 | 1;
  /** the Gyre rolling by on the rail (game/orb.ts): seconds, how long it's here, which side it came from, how far ahead it is, to its next
      burst, the shots still to come, and how many bursts */
  /** out on the ocean: the fortresses standing, and what's been called out; and how far your craft has eased off beside one (1 full speed) */
  sea?: { forts: Fort[]; seen: Set<object>; told?: 1; br?: 1 };
  ease?: number;
  orb?: { b: Boss; kind: 'far' | 'chase' | 'cross' | 'arrive'; /** (arriving for the fight: where it rolls in from, and where it stops, across and along the world) */ way?: [V2, V2]; t: number; T: number; side: number; d: number; fire: number; q: { at: number; i: number; sp: number }[]; x: number; last?: boolean; to: number } | null;
  /** the Kraken on its way to the fight (game/krakenPass.ts): seconds, how long, which side it's from, how far ahead, how clearly it's seen, its arms
      up out of the water, the boats it's after (when an arm comes down on each, and seconds since), and seconds since it began to close up */
  kr?: {
    b: Boss; kind: 'shadow' | 'smash' | 'arrive'; t: number; T: number; side: number; d: number; fade: number; shut?: number;
    tips: { base: V3; h: number; tip: V3 }[]; boats: { k: BoatKind; x: number; z: number; at: number; hit?: number; z0?: number }[];
  } | null;
  /** the Widow on the horizon, walking to where it's fought (game/widowFar.ts): seconds, where you were when it was first seen, and the side it comes from */
  /** (or the Ironclad driving in: its dust, how far till the next puff, and the gun post it goes through; or the Leviathan: how far through its breach) */
  wid?: { b: Boss; t: number; z0: number; side: number; dust?: { x: number; y: number; z: number; t: number; r: number }[]; next?: number; wall?: Tower; go?: number;
    /** (the Icebreaker: where it crosses, if it's only going by; and the ridge it goes through, each lump with how long ago it broke) */
    pass?: number; ridge?: { x: number; z: number; s: number; a: number; y?: number; t?: number }[]; wall0?: 1; fell?: number;
    /** (the Storm Crow: how far it leans, and what it leaves in the sky: r, how high the roofs are) */
    lean?: number; sky?: { r: number; trail: { l: V3; r: V3; t: number }[]; flare: { p: V3; v: V3; t: number }[]; ring: { p: V3; n: V3; t: number } | null; next?: number; said?: 1 } } | null;
  /** the side it went off to: it always comes back on the same side */
  orbSide?: number;
  /** the Devourer on the rail (game/worm.ts): its body, what it's doing and for how long, the side it's on, where its head is (across, ahead, over the
      sand), its rings or throat to shoot, sand in the air, the hole it's using, and the barge it's after; and the rings broken so far */
  wrm?: {
    w: Worm; kind: 'ridge' | 'far' | 'swim' | 'leap' | 'maw' | 'arrive'; t: number; side: number; rx: number; d: number; h: number; go: number; fire: number;
    tg: Target[]; puffs: { p: V3; t: number }[]; from?: V3; fromW?: V3; hole?: V3; barge?: { x: number; z: number; t: number }; told?: number;
  } | null;
  wormOff?: number[];
  /** the airliner coming down over the city (game/crash.ts): seconds; where you were when it began, and where it hits; the side that burns; its
      place and how it leans; its fire and smoke; the fighters after it; when they next hit a car, and the shot */
  crash?: {
    t: number; z0: number; zi: number; side: number; reg: string; p: V3; roll: number; pitch: number; yaw: number;
    wr: NonNullable<Boss['wr']>; emit: number; foes: Enemy[]; said: number; next: number;
    zap: { from: V3; to: V3; t: number } | null; torn?: 1; blown?: 1; over?: 1; sx?: number | null; sy?: number; sr?: number;
  } | null;
  /** a supply convoy (game/convoy.ts): seconds, how long it lasts, its units and how many trucks */
  con?: { side: number; rows: number; t: number; T: number; units: Enemy[]; all: number } | null;
  /** the friendly convoy you're escorting over a bridge (game/flotilla.ts): seconds, and its vehicles, the leader first; out: the mission's over */
  esc?: { t: number; units: { type: GroundType; x: number; z: number; t: number; gone?: 1 }[]; out?: 1 } | null;
  /** boss airstrikes earned (up to 2), and kills toward the next one */
  air: number;
  airK: number;
}

/** Run state carried across a reload by the artifact host. */
export interface Saved {
  time?: Clock;
  seed?: number;
  sector?: number;
  score?: number;
  shield?: number;
  bombs?: number;
  tier?: number;
  ammo?: number;
  up?: Partial<Record<UpKind, number>>;
}

/** a gun on the enemy carrier: a gatling turret round its middle, or the heat-seeker turret underneath */
export interface CarrierGun extends Target {
  cg: 1;
  kind: 'gat' | 'msl' | 'can' | 'hull' | 'ship';
  /** (one of the aircraft carrier's escorts, game/flotilla.ts) which ship, where it is in the world and its heading; how long it's been sinking */
  sh?: { k: 'destroyer' | 'corvette' | 'gunboat'; i: number; p: V3; yaw: number; dead?: number };
  /** where it sits on the carrier (its own frame: x across, y up, z toward its nose) */
  l: V3;
  hp: number;
  max: number;
  fire: number;
  /** which way it's turned to aim (radians, in the carrier's frame), and its last shot's flash */
  yw: number;
  mf?: number;
}
/** the enemy carrier: a huge, bulbous airship that comes through a portal in the sky, launches fighters and
    Screamers from tubes on its sides, and leaves through another portal once its guns are gone */
export interface Carrier {
  /** the one that stole the firing key, and that you follow between worlds: it has a shape of its own (render/thief.ts) */
  thief?: 1;
  /** the aircraft carrier, out on the ocean (game/flattop.ts) */
  flat?: 1;
  /** what sort it is, past the ordinary one: launches swarms of Screamers, is thick with guns, or makes a run for its portal */
  kind?: 'swarm' | 'guns' | 'run';
  /** the ships with it, and seconds until one of them may fire again */
  esc?: CarrierGun[];
  escT?: number;
  /** the planes on its deck, in their places: seconds until there's one there again */
  deck?: { k: 'rook' | 'raider' | 'drone'; out: number }[];
  /** pull: guns gone, getting ready to leave; crash: shot down and falling; down: wrecked on the ground */
  ph: 'portal' | 'emerge' | 'wait' | 'fight' | 'pull' | 'crash' | 'down' | 'leave' | 'gone';
  t: number;
  /** its middle (world), and which way its nose points */
  p: V3;
  yaw: number;
  /** how hard it is (more guns, quicker launches), from the sector */
  lvl: number;
  guns: CarrierGun[];
  /** its guns all gone, its hull can be shot while it gets ready to leave: enough hits and it goes down */
  hull?: CarrierGun;
  /** going down: how fast it's falling, and how far it has tipped nose-down and leant over (radians) */
  vy?: number;
  tilt?: number;
  list?: number;
  /** smoke and fire pouring off it: where, how big, how old and how long each puff lasts */
  puffs?: { p: V3; v: V3; r: number; t: number; life: number; hot?: 1 }[];
  /** how far it's out of the portal (0 to 1), and the portal's light (0 to 1) */
  em: number;
  portal: number;
  /** where its portal is (world) */
  pp: V3;
  launchT: number;
  tube: number;
  /** each tube's launch flash */
  tf: number[];
  /** you chose to stay on the rail: it sends a squadron after you and leaves */
  stay?: 1;
}
