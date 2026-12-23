/* Boss definitions and geometry, kept apart from the boss's behaviour so the renderer (and the enemy
   viewer, bestiary.html) can draw a boss without pulling in the game's menus and HUD. */
import { bastionBox, bastionCore, BASTION_H, bastionMuzzle, bastionPos } from './bastionShape';
import { X, Y } from '../level/track';
import { G } from '../state';
import { WATER } from './eel';
import { ironBox, ironCore, ironMuzzle, IRON_POS } from './ironShape';
import { GUNSHIP_BOX, gunshipCore, gunshipMuzzle, GUNSHIP_POS, isBox } from './gunshipShape';
import { hydraBox, hydraCore, hydraMuzzle, hydraPos } from './hydraShape';
import { isArm, spared, krakenBox, krakenCore, krakenMuzzle, krakenPos } from './krakenShape';
import { reaperBox, reaperCore, reaperMuzzle, reaperPos } from './reaperShape';
import { isLeg, isTurret, SPIDER_BOX, SPIDER_CORE, spiderMuzzle, spiderPos, STAND } from './spiderShape';
import type { Boss, BossDef, BossKind, BossSeg, Mesh3, Target, V3 } from '../types';

/** how high the water is at z: a lagoon on the track, or the one a boss is fought over in the open */
export const waterAt = (z: number) => (G.af?.sea ? G.af.ground : Y(z) + WATER);

/** the current boss's colours and display name */
export const look = { col: '#ff3d7f', core: '#ffe9a8', name: 'Bastion' };

export const BDEF: Record<BossKind, BossDef> = {
  bastion: {
    dist: 1.6,
    name: 'Bastion',
    title: 'The Walking Fortress',
    col: '#ff3d7f',
    core: '#ffe9a8',
    n: 10,
    ang: (i) => i * 45,
    rs: 1,
    spin: 0,
    intro:
      'a fortress that walks on two legs, with a missile turret turning on its back, a launcher on each shoulder, a heat-seeking grenade launcher each side, and Gatling guns on its thighs and under its hips; break one of its knees to bring it down, and the doors over the reactor in its chest open',
    mil: 'ground',
    base: BASTION_H + 0.3,
    sz: 0.85,
    cr: 0.8,
    hard: (i) => (i < 3 ? 1.2 : i < 5 ? 0.8 : i < 8 ? 0.7 : 5),
    pos: (i, b) => bastionPos(i, b),
    box: (i) => bastionBox(i),
    coreAt: (b) => bastionCore(b),
  },
  maw: {
    dist: 1.6,
    name: 'Maw',
    title: 'The Flying Jaws',
    col: '#b6ff3d',
    core: '#ff4a3a',
    n: 10,
    ang: (i) => i * 36,
    rs: 1,
    spin: 0,
    intro:
      'an armoured attack helicopter with jaws painted on its nose, missile boxes, rocket pods and guns on its short wings, a cannon under its chin, a gun in each side door and another under its tail; its reactor sits between its engines, behind the rotor',
    mil: 'air',
    cr: 0.6,
    tough: 1.5,
    pos: (i) => GUNSHIP_POS[i],
    box: (i) => GUNSHIP_BOX[i],
    coreAt: (b) => gunshipCore(b),
  },
  widow: {
    dist: 1.8,
    name: 'Widow',
    title: 'The Towering Terror',
    col: '#c04dff',
    core: '#ff2a4a',
    n: 16,
    ang: (i) => i * 22,
    rs: 1,
    spin: 0,
    intro:
      'a spider as tall as a tower, walking on eight legs you can fly between, with a canopy of missile racks, gun turrets and a mortar over its back and a laser under its belly; shoot out four of its knees and it falls, two missile turrets rise from its back, and the reactor in its tail opens',
    mil: 'ground',
    base: STAND,
    cr: 0.8,
    /* (each of a leg's three joints takes a little less than a gun) */
    hard: (i) => (isLeg(i) ? 0.95 : isTurret(i) ? 2.4 : 1.2),
    pos: (i, b) => spiderPos(i, b),
    box: (i) => SPIDER_BOX(i),
    coreAt: () => SPIDER_CORE,
  },
  reaper: {
    dist: 1.6,
    name: 'Reaper',
    title: 'The Harvester of War',
    col: '#ff2a55',
    core: '#ffd9b0',
    n: 10,
    ang: (i) => i * 36,
    rs: 1,
    spin: 0,
    intro:
      'a hovering war harvester behind a spinning drum of blades, with a gatling cannon each side, two missile turrets, and two scythe arms that wind up and slash; its reactor rises from the ribcage at its back, and it charges you',
    mil: 'ground',
    base: 17.8,
    sz: 0.85,
    pos: (i, b) => reaperPos(i, b),
    box: (i) => reaperBox(i),
    coreAt: (b) => reaperCore(b),
  },
  hydra: {
    dist: 1.65,
    name: 'Hydra',
    title: 'The Three-Headed Carrier',
    col: '#2dff9e',
    core: '#ff8a3d',
    n: 12,
    ang: (i) => i * 30,
    rs: 1,
    spin: 0,
    intro:
      'a three-headed sky carrier whose heads snake out and strike in turn, with a railgun on its back, artillery on its wings, two missile pods and two quick turrets; shoot a head off and it splits into two drones, and the reactor in its chest stays shut until they’re down',
    sz: 0.95,
    mil: 'air',
    pos: (i, b) => hydraPos(i, b),
    box: (i) => hydraBox(i),
    coreAt: (b) => hydraCore(b),
  },
  kraken: {
    dist: 1.6,
    name: 'Kraken',
    title: 'The Terror of the Deep',
    col: '#00e6d0',
    core: '#ffb03d',
    n: 10,
    ang: (i) => i * 36,
    rs: 1,
    spin: 0,
    intro:
      'a giant mechanical octopus that hovers over the lagoon, with eight armoured arms, a rocket launcher and a battery of guns; it grabs you and drags you toward its beak, and dives to fire torpedoes; its two front arms are the last you can destroy; then it splits open, and you have to shoot down its drone before it calls in a satellite strike',
    sz: 1,
    mil: 'air',
    sea: true,
    hard: (i) => (isArm(i) ? 1 : 1.3),
    pos: (i, b) => krakenPos(i, b),
    box: (i) => krakenBox(i),
    coreAt: (b) => krakenCore(b),
  },
  vesper: {
    dist: 1.6,
    name: 'Vesper',
    title: 'The Wings of Night',
    col: '#ffb43d',
    core: '#ff3dd0',
    n: 8,
    ang: (i) => [30, 60, 120, 150, 210, 240, 300, 330][i],
    rs: 1,
    spin: 0,
    intro: 'a giant moth that folds its wings over its heart and spreads them to strike',
  },
  gyre: {
    dist: 1.8,
    name: 'Gyre',
    title: 'The Burning Wheel',
    col: '#ffd84d',
    core: '#ff3355',
    n: 9,
    ang: (i) => i * 40,
    rs: 1,
    spin: 0,
    intro: 'an orrery of three gimbal rings turning on different axes around a burning sun',
  },
  ironclad: {
    dist: 1.75,
    name: 'Ironclad',
    title: 'The Rolling Arsenal',
    col: '#5ee8ff',
    core: '#ff5a2e',
    n: 6,
    ang: (i) => [190, 350, 150, 30, 200, 340][i],
    rs: 1,
    spin: 0,
    intro:
      'an armoured missile carrier on twelve wheels, with four rocket pods that turn to follow you, a gun turret on each front fender and a big missile on its back that chases you; its reactor rises through the roof of the housing in its middle',
    mil: 'ground',
    sz: 0.8,
    base: 20,
    pos: (i) => IRON_POS[i],
    box: (i) => ironBox(i),
    coreAt: (b) => ironCore(b),
  },
  stormcrow: {
    dist: 1.65,
    name: 'Storm Crow',
    title: 'The Black Squall',
    col: '#7fc4ff',
    core: '#ff4d6d',
    n: 12,
    tough: 1.3,
    ang: (i) => [200, 340, 215, 325, 255, 285, 235, 305, 160, 20, 190, 350][i],
    rs: 1,
    spin: 0,
    intro:
      'a jump jet hovering on its nozzles, with four rocket pods and missiles under its wings, artillery turrets on top of them and cannons under its belly; its engine sits behind belly doors',
    mil: 'air',
    mid: true,
    cr: 0.5,
    pos: (i) => HAR_POS[i],
    mesh: (i, b) => (i === 6 || i === 7 ? nozMesh(HAR_MESH[i], b.noz ?? 0) : HAR_MESH[i]),
  },
  juggernaut: {
    dist: 1.8,
    name: 'Juggernaut',
    title: 'The Unstoppable Siege',
    col: '#a6ff5c',
    core: '#ffb020',
    n: 8,
    ang: (i) => [200, 340, 160, 20, 230, 310, 250, 290][i],
    rs: 1,
    spin: 0,
    intro:
      'a super-heavy tank on four tracks, with gun turrets on the corners of its deck, mortar pods beside its main turret, two swivelling missile launchers on the turret roof and a twin rail cannon; its reactor sits behind shutters in the turret',
    mil: 'ground',
    sz: 0.85,
    base: 16,
    cr: 0.6,
    pos: (i, b) => (i < 4 ? JUG_POS[i] : jugTurn(JUG_POS[i], b.ty ?? 0)),
    box: () => [3, 3.4, 4.6],
    mesh: (i, b) => (i < 4 ? JUG_MESH[i] : i < 6 ? jugBox(b.ty ?? 0) : jugLauncherMesh(b, i)),
    coreAt: (b) => jugTurn([0, -0.2, -7.5], b.ty ?? 0),
  },
  warmachine: {
    dist: 2.15,
    name: 'War Machine',
    title: 'The Hound of War',
    col: '#4fa8ff',
    core: '#ff2e4d',
    n: 11,
    ang: (i) => [200, 340, 150, 30, 120, 60, 270, 220, 320, 100, 80][i],
    rs: 1,
    spin: 0,
    intro:
      'a heavily armoured war engine on four legs that trots like a dog, with rotary cannons on its shoulders, missile racks and mortars on its back, a chin gun, guns on its knees and a turret of twin siege cannons; its reactor sits behind blast doors in its head',
    mil: 'ground',
    sz: 1.05,
    base: 31,
    cr: 0.6,
    tough: 1.7,
    wade: true,
    pos: (i, b) => warPos(i, b),
    box: (i) => WAR_BOX[i],
    mesh: (i, b) => warMesh(i, b),
    coreAt: () => [0, -1, -37.5],
  },
  leviathan: {
    dist: 2.05,
    name: 'Leviathan',
    title: 'The Drowned Dreadnought',
    col: '#4ff0d0',
    core: '#ff5ac8',
    n: 17,
    ang: (i) => [200, 340, 160, 20, 90, 90, 230, 310, 180, 0, 90, 225, 315, 135, 45, 250, 290][i],
    rs: 1,
    spin: 0,
    intro:
      'a flying submarine carrier held up by four turbines (its guns are armoured until you shoot two of them off; then it crashes, hurls the rest at you, and fights on from the lagoon, diving and launching Screamer fighters), with gun batteries and two swivelling missile turrets along its sides, missile cells on its deck, torpedo tubes in its bow, hangars that launch fighters and a giant laser that rises from its deck; it dives under the lagoon and comes back up somewhere else, and its reactor sits behind blast doors on the front of its tower',
    mil: 'air',
    sea: true,
    cr: 0.75,
    pos: (i, b) => (i === 10 ? levLaserAt(b) : i >= 15 ? levMslAt(b, i) : LEV_POS[i]),
    mesh: (i, b) => (i === 10 ? turnY(LEV_MESH[10], b.lzY ?? 0) : i >= 15 ? levMslMesh(b, i) : LEV_MESH[i]),
    coreAt: () => [0, 16, -22.6],
  },
};
/* ---------- solids for the military bosses' armour ---------- */
/** a box of half sizes h */
export function boxMesh(h: V3): Mesh3 {
  const v: V3[] = [];
  for (let i = 0; i < 8; i++) v.push([i & 1 ? h[0] : -h[0], i & 2 ? h[1] : -h[1], i & 4 ? h[2] : -h[2]]);
  return {
    v,
    f: [
      [0, 1, 3, 2],
      [4, 5, 7, 6],
      [0, 1, 5, 4],
      [2, 3, 7, 6],
      [0, 2, 6, 4],
      [1, 3, 7, 5],
    ],
  };
}
/** a cylinder of radius r along z (or y) from a0 to a1, n sides; tip0 and tip1 make a pointed end that far
    beyond a0 or a1, otherwise the end is flat */
export function cylMesh(axis: 'y' | 'z', r: number, a0: number, a1: number, n = 8, tip0 = 0, tip1 = 0): Mesh3 {
  const P = (a: number, t: number, rr = r): V3 =>
      axis === 'z' ? [Math.cos(t) * rr, Math.sin(t) * rr, a] : [Math.cos(t) * rr, a, Math.sin(t) * rr],
    v: V3[] = [],
    f: number[][] = [];
  for (let i = 0; i < n; i++) v.push(P(a0, (i / n) * 6.283 + 0.39));
  for (let i = 0; i < n; i++) v.push(P(a1, (i / n) * 6.283 + 0.39));
  for (let i = 0; i < n; i++) f.push([i, (i + 1) % n, n + ((i + 1) % n), n + i]);
  const end = (base: number, at: number, tip: number) => {
    if (!tip) return f.push(Array.from({ length: n }, (_, i) => base + i));
    v.push(P(at, 0, 0));
    const apex = v.length - 1;
    for (let i = 0; i < n; i++) f.push([base + i, base + ((i + 1) % n), apex]);
  };
  end(0, a0 - tip0, tip0);
  end(n, a1 + tip1, tip1);
  return { v, f };
}

/* ---------- the Storm Crow: a jump jet hovering on its nozzles ---------- */
/** its armour: rocket pods under the outer wings, missiles on the inner pylons, the two belly pods (the cannon
    and its ammunition, both firing here), the two hot rear nozzles (the engines), an artillery turret on top of each
    wing, and a second rocket pod near each wingtip */
const HAR_POS: V3[] = [
  [-19, -1.9, 5],
  [19, -1.9, 5],
  [-12, -1.8, 4],
  [12, -1.8, 4],
  [-3.4, -6, 2],
  [3.4, -6, 2],
  [-6.9, -4.3, 8],
  [6.9, -4.3, 8],
  [-13.5, 4.3, 5],
  [13.5, 4.3, 5],
  [-25, -2.9, 9],
  [25, -2.9, 9],
];
const HAR_MESH: Mesh3[] = [
  cylMesh('z', 1.9, -6.5, 6.5, 8, 0, 1.5),
  cylMesh('z', 1.9, -6.5, 6.5, 8, 0, 1.5),
  cylMesh('z', 1, -8, 8, 6, 3.2),
  cylMesh('z', 1, -8, 8, 6, 3.2),
  cylMesh('z', 1.5, -8, 9, 8, 2.6, 1),
  cylMesh('z', 1.5, -8, 9, 8, 2.6, 1),
  cylMesh('y', 2.2, -2.2, 2.2, 10),
  cylMesh('y', 2.2, -2.2, 2.2, 10),
  cylMesh('y', 2.8, -1.9, 1.7, 8),
  cylMesh('y', 2.8, -1.9, 1.7, 8),
  cylMesh('z', 1.9, -6.5, 6.5, 8, 0, 1.5),
  cylMesh('z', 1.9, -6.5, 6.5, 8, 0, 1.5),
];
/** the muzzle of an artillery turret's barrel k (0 or 1): raised steeply to lob its shells */
export const harGun = (i: number, k: number): V3 => [HAR_POS[i][0] + (k % 2 ? 1.1 : -1.1), HAR_POS[i][1] + 5.2, HAR_POS[i][2] - 7.5];
export const harPos = (i: number) => HAR_POS[i];
/** a flying boss's outline across (x) and up (y), in its own units: the points that must stay clear of a
    crevasse's walls (wingtips, pods, nozzles and their plumes, the fin) */
export const AIR_HULL: Partial<Record<BossKind, [number, number][]>> = {
  stormcrow: [
    [-29, -1.5],
    [29, -1.5],
    [-29, 0.5],
    [29, 0.5],
    [-21, -4],
    [21, -4],
    [-13, -3],
    [13, -3],
    [-7, -11],
    [7, -11],
    [-25, -5],
    [25, -5],
    [-13.5, 9.5],
    [13.5, 9.5],
    [-3.4, -7.5],
    [3.4, -7.5],
    [0, 16],
  ],
};
/** turn a point about a pivot by a nozzle setting n: pointing down at 0, swung back to point behind at 1 */
export function nozTurn(p: V3, pivot: V3, n: number): V3 {
  const a = n * 1.45,
    y = p[1] - pivot[1],
    z = p[2] - pivot[2];
  return [p[0], pivot[1] + y * Math.cos(a) + z * Math.sin(a), pivot[2] - y * Math.sin(a) + z * Math.cos(a)];
}
/** a hot nozzle turned to its setting (the same faces, so its outline is worked out once) */
const NOZ = new WeakMap<Mesh3, { n: number; m: Mesh3 }>();
function nozMesh(M: Mesh3, n: number): Mesh3 {
  const c = NOZ.get(M);
  if (c && c.n === n) return c.m;
  const m = { v: M.v.map((p) => nozTurn(p, [0, 2, 0], n)), f: M.f };
  NOZ.set(M, { n, m });
  return m;
}
/** a rocket pod's launch tube k (7: one in the middle, six round it) on its front face */
export function harTube(i: number, k: number): V3 {
  const p = HAR_POS[i],
    a = ((k - 1) / 6) * 6.283;
  return k ? [p[0] + Math.cos(a) * 1.1, p[1] + Math.sin(a) * 1.1, p[2] - 6.6] : [p[0], p[1], p[2] - 6.6];
}

/** where a military boss's weapon fires from (boss units) and what it fires: armour piece i (-1 for the weapon it
    falls back on once stripped), barrel or tube k */
export function milShot(
  b: Boss,
  i: number,
  k: number,
): { p: V3; how: 'rocket' | 'missile' | 'tracer' | 'rail'; arc?: number; T?: number } {
  if (b.kind === 'maw') {
    const p = gunshipMuzzle(b, i, k);
    if (isBox(i)) return { p, how: 'rocket', arc: 2, T: 2.3 };
    if (i === 2 || i === 3) return { p, how: 'rocket', arc: 0.8, T: 2 };
    return { p, how: 'tracer' };
  }
  if (b.kind === 'kraken') {
    const p = krakenMuzzle(b, i, k);
    return i === 8 ? { p, how: 'rocket', arc: 7, T: 2.7 } : { p, how: 'tracer' };
  }
  if (b.kind === 'hydra') {
    const p = hydraMuzzle(b, i, k);
    if (i > 9) return { p, how: 'rocket', arc: 22 + Math.random() * 5, T: 3.5 };
    return i === 3 ? { p, how: 'rail' } : i === 4 || i === 5 ? { p, how: 'rocket', arc: 6, T: 2.7 } : { p, how: 'tracer' };
  }
  if (b.kind === 'bastion') {
    const p = bastionMuzzle(b, i, k);
    if (!i) return { p, how: 'rocket', arc: 13 + Math.random() * 3, T: 3.2 };
    if (i === 1 || i === 2) return { p, how: 'rocket', arc: 3, T: 2.6 };
    if (i === 3 || i === 4) return { p, how: 'rocket', arc: 13 + Math.random() * 3, T: 3.3 };
    return { p, how: 'tracer' };
  }
  if (b.kind === 'reaper') {
    const p = reaperMuzzle(b, i, k);
    return i === 2 || i === 3 ? { p, how: 'rocket', arc: 5, T: 2.6 } : { p, how: 'tracer' };
  }
  if (b.kind === 'widow') {
    const p = spiderMuzzle(b, i, k);
    if (i === 8 || i === 9) return { p, how: 'rocket', arc: 6, T: 2.8 };
    if (i === 12) return { p, how: 'rocket', arc: 20 + Math.random() * 5, T: 3.6 };
    return { p, how: 'tracer' };
  }
  if (b.kind === 'leviathan') {
    if (i < 0) return { p: [0, 23, -14], how: 'tracer' };
    if (i < 4) return { p: levMuzzle(b, i, k), how: 'tracer' };
    if (i < 6) return { p: levCell(i, k), how: 'rocket', arc: 15 + Math.random() * 4, T: 3.6 };
    if (i >= 15) return { p: levMslTube(b, i, k), how: 'rocket', arc: 2.2, T: 2.5 };
    return { p: [LEV_POS[i][0], LEV_POS[i][1], LEV_POS[i][2] - 3.4], how: 'rocket', arc: 0.5, T: 3.2 };
  }
  if (b.kind === 'warmachine') {
    const p = warMuzzle(b, i, k);
    if (i < 0 || i >= 9) return { p, how: 'rail' };
    if (i < 2 || i >= 6) return { p, how: 'tracer' };
    if (i < 4) return { p, how: 'rocket', arc: 2.4, T: 2.4 };
    return { p, how: 'rocket', arc: 11 + Math.random() * 4, T: 3 };
  }
  if (b.kind === 'juggernaut') {
    if (i < 0) return { p: jugTurn([k % 2 ? 2.4 : -2.4, JUG_RAIL_Y, JUG_MUZZLE - 2], b.ty ?? 0), how: 'rail' };
    if (i < 4) return { p: jugMuzzle(b, i, k), how: 'tracer' };
    if (i >= 6) return { p: jugLauncherTube(b, i, k), how: 'rocket', arc: 2.5, T: 2.5 };
    return { p: jugMortar(b, i, k), how: 'rocket', arc: 9 + Math.random() * 4, T: 3 };
  }
  if (b.kind === 'stormcrow') {
    if (i < 0) return { p: [0, 0.3, -43], how: 'tracer' };
    const p = HAR_POS[i];
    if (i < 2 || i >= 10) return { p: harTube(i, k), how: 'rocket', arc: 3 + Math.random() * 2, T: 2.8 };
    if (i >= 8) return { p: harGun(i, k), how: 'rocket', arc: 12 + Math.random() * 4, T: 3.4 };
    if (i < 4) return { p: [p[0], p[1], p[2] - 11.5], how: 'missile' };
    return { p: [p[0], p[1], p[2] - 14], how: 'tracer' };
  }
  const p = ironMuzzle(b, i, k);
  if (i < 0) return { p, how: 'rocket', arc: 6, T: 3 };
  if (i < 4) return { p, how: 'rocket', arc: 5 + Math.random() * 4, T: 2.9 };
  return { p, how: 'tracer' };
}

/* ---------- the Juggernaut: a super-heavy tank on four splayed tracks ---------- */
/** its armour: four gun turrets on the corners of its deck, and two mortar pods either side of the main turret */
const JUG_POS: V3[] = [
  [-18, -1, -21],
  [18, -1, -21],
  [-18, -1, 23],
  [18, -1, 23],
  [-17.5, 3, 12],
  [17.5, 3, 12],
  /* (the missile launchers' pivots, on the turret roof, in the turret's frame) */
  [-5, 10.6, 2.5],
  [5, 10.6, 2.5],
];
/** (its corner turrets are drawn this much bigger than they were first made) */
export const JUG_TK = 1.3;
const JUG_MESH: Mesh3[] = [0, 1, 2, 3].map(() => cylMesh('y', 4.6 * JUG_TK, -2 * JUG_TK, 1.6 * JUG_TK, 8, 0, 1.6 * JUG_TK));
export const jugPos = (i: number) => JUG_POS[i];
/** the rail cannon: its height, and where its muzzles end (before recoil) */
export const JUG_RAIL_Y = 2.6,
  JUG_MUZZLE = -47;
/** which way something at p on the Juggernaut would point to aim at you (radians from straight ahead) */
export function jugAimFrom(b: Boss, p: V3) {
  const S0 = b.S || 1,
    dx = -b.ox / S0 - p[0],
    dz = -b.d / S0 - p[2];
  return Math.atan2(dx, -dz) + (b.yaw ?? 0);
}
/** which way a corner turret would point to aim at you (radians from straight ahead, about the vertical) */
export function jugAim(b: Boss, i: number) {
  const p = JUG_POS[i],
    S0 = b.S || 1,
    /* (you are straight down the track from the boss, a distance d off, b.ox to the side) */
    dx = -b.ox / S0 - p[0],
    dz = -b.d / S0 - p[2];
  return Math.max(-1.2, Math.min(1.2, Math.atan2(dx, -dz) + (b.yaw ?? 0)));
}
/** where a corner turret looks while it isn't firing: each watches its own arc (the front pair ahead and a
    little out, the back pair out to the sides) at its own pace, so the four never move together */
export function jugIdle(b: Boss, i: number) {
  const t = b.t * [0.47, 0.39, 0.31, 0.53][i] + [0, 2.1, 4.2, 1.3][i];
  return [-0.35, 0.35, -1, 1][i] + [0.55, 0.5, 0.7, 0.65][i] * Math.sin(t) + 0.25 * Math.sin(t * 2.7 + i);
}
/** which way a corner turret points now */
export const jugYaw = (b: Boss, i: number) => b.segs?.[i]?.yw ?? jugAim(b, i);
/** a corner turret's barrel k (0 left, 1 right) muzzle */
export function jugMuzzle(b: Boss, i: number, k: number): V3 {
  const p = JUG_POS[i],
    a = jugYaw(b, i),
    side = (k ? 1 : -1) * JUG_TK,
    L = 11 * JUG_TK;
  return [p[0] + Math.sin(a) * L + Math.cos(a) * side * 1.1, p[1] + 0.4 * JUG_TK, p[2] - Math.cos(a) * L + Math.sin(a) * side * 1.1];
}
/** the main turret turns about an upright axis through here (z), carrying the rail cannon, the mortar pods and
    the reactor with it: a turret-frame point turned by a */
export const JUG_AXIS = 5;
export function jugTurn(p: V3, a: number): V3 {
  if (!a) return p;
  const c = Math.cos(a),
    s = Math.sin(a),
    zr = p[2] - JUG_AXIS;
  return [p[0] * c - zr * s, p[1], JUG_AXIS + p[0] * s + zr * c];
}
/** where the main turret would point to aim at you */
export function jugTurretAim(b: Boss) {
  /* from the turret's axis to you, in the world; then into the hull's frame (the hull's own swerve, yaw, turns
     the other way to a turret's turn, so it adds) */
  const c = bWorld(0, 0, JUG_AXIS, 0),
    dx = X(G.z) + (G.off || 0) - c[0],
    dz = c[2] - G.z;
  return Math.max(-1.2, Math.min(1.2, Math.atan2(dx, dz) + (b.yaw ?? 0)));
}
/** a mortar pod's tube k (of 4, in a square on its top, pointing up and forward) */
export function jugMortar(b: Boss, i: number, k: number): V3 {
  const p = JUG_POS[i];
  return jugTurn([p[0] + ((k % 2) - 0.5) * 2.6, p[1] + 4.6, p[2] - 2 + (Math.floor(k / 2) - 0.5) * 2.6], b.ty ?? 0);
}
/** a mortar pod's box, turned with the turret (cached for each turn) */
const JUG_BOX = boxMesh([3, 3.4, 4.6]);
let jugBoxAt = { a: 0, m: JUG_BOX };
function jugBox(a: number): Mesh3 {
  if (jugBoxAt.a !== a) {
    const c = Math.cos(a),
      s = Math.sin(a);
    jugBoxAt = { a, m: { v: JUG_BOX.v.map((p): V3 => [p[0] * c - p[2] * s, p[1], p[0] * s + p[2] * c]), f: JUG_BOX.f } };
  }
  return jugBoxAt.m;
}

/** boss order by sector: sector n gets BORDER[(n - 1) % BORDER.length], each one new, then they all return as
    Prime and later Omega. The military bosses take sectors 9 to 13: Ironclad, Storm Crow, Juggernaut, Leviathan and War Machine */
export const BORDER: BossKind[] = ['bastion', 'maw', 'widow', 'reaper', 'hydra', 'kraken', 'vesper', 'gyre', 'ironclad', 'stormcrow', 'juggernaut', 'leviathan', 'warmachine'];
/** which version a sector's boss is: 0 the first meeting, 1 Prime, 2 Omega */
export const bossLoop = (sector: number) => Math.floor((sector - 1) / BORDER.length);
/** how many weapons (or blocks) a boss has in that version: Prime and Omega Maws carry five more */
export const armsOf = (kind: BossKind, loop: number) => (kind === 'maw' && loop ? GUNSHIP_POS.length : BDEF[kind].n);

/** boss-local point → world, following the boss's weave, bank and size */
export function bWorld(lx: number, ly: number, lz: number, rot: number): V3 {
  const b = G.boss!,
    S = b.S || 1;
  lx *= S;
  ly *= S;
  lz *= S;
  if (b.pitch) {
    /* nose up (+) or down (-): the bow (-z) rises as pitch grows */
    const cp = Math.cos(b.pitch),
      sp = Math.sin(b.pitch);
    [ly, lz] = [ly * cp - lz * sp, ly * sp + lz * cp];
  }
  if (b.roll) {
    /* (rolled about its own length: a side that lost its lift sags) */
    const cr = Math.cos(b.roll),
      sr = Math.sin(b.roll);
    [lx, ly] = [lx * cr - ly * sr, lx * sr + ly * cr];
  }
  if (b.yaw) {
    const cy = Math.cos(b.yaw),
      sy = Math.sin(b.yaw);
    [lx, lz] = [lx * cy + lz * sy, -lx * sy + lz * cy];
  }
  rot += b.bank;
  const c = Math.cos(rot),
    s = Math.sin(rot);
  return [X(b.z) + b.ox + lx * c - ly * s, Y(b.z) + b.oy + lx * s + ly * c, b.z + lz];
}
/** the reverse of bWorld (with rot 0): a world point to the boss's own frame */
export function bLocal(w: V3): V3 {
  const b = G.boss!,
    S = b.S || 1;
  let x = w[0] - X(b.z) - b.ox,
    y = w[1] - Y(b.z) - b.oy,
    z = w[2] - b.z;
  if (b.bank) {
    const c = Math.cos(-b.bank),
      s = Math.sin(-b.bank);
    [x, y] = [x * c - y * s, x * s + y * c];
  }
  if (b.yaw) {
    const c = Math.cos(b.yaw),
      s = Math.sin(b.yaw);
    [x, z] = [x * c - z * s, x * s + z * c];
  }
  if (b.roll) {
    const c = Math.cos(-b.roll),
      s = Math.sin(-b.roll);
    [x, y] = [x * c - y * s, x * s + y * c];
  }
  if (b.pitch) {
    const c = Math.cos(-b.pitch),
      s = Math.sin(-b.pitch);
    [y, z] = [y * c - z * s, y * s + z * c];
  }
  return [x / S, y / S, z / S];
}
/* ---------- the newer bosses' moving anatomy, shared by the renderer and the boss's guns ---------- */
/** how far the Vesper's wings are spread: folded over its heart while the core is shut, wide open to strike */
export const vesperSpread = (b: Boss) => 0.42 + 0.58 * b.open + Math.sin(b.t * 5) * 0.05;
/** the Vesper's eight eyespots, two on each wing, before the wings are folded */
const VEYE: V3[] = [
  [40, 24, 0],
  [22, 38, 0],
  [-22, 38, 0],
  [-40, 24, 0],
  [-34, -22, 0],
  [-18, -36, 0],
  [18, -36, 0],
  [34, -22, 0],
];
/** fold a point on the Vesper's wings: x pulls in and the wing tips swing toward you */
export function vesperFold(p: V3, b: Boss): V3 {
  const s = vesperSpread(b);
  return [p[0] * s, p[1], p[2] - (1 - s) * Math.abs(p[0]) * 0.75];
}
/** the Gyre's three gimbal rings: their radius, and a point at angle th on ring k as they turn */
export const GYRE_R = [27, 35, 43];
export function gyrePt(k: number, th: number, b: Boss, r = GYRE_R[k]): V3 {
  const x = Math.cos(th) * r,
    y = Math.sin(th) * r,
    p = b.t * (0.45 + k * 0.2) + k * 1.3;
  if (k === 0) return [x, y, 0];
  if (k === 1) return [x * Math.cos(p), y, x * Math.sin(p)];
  return [x, y * Math.cos(p), y * Math.sin(p)];
}
/** a Gyre armour block's angle on its ring */
export const gyreTh = (i: number, b: Boss) =>
  ((i % 3) * 2.094 + b.t * 0.35 * (1 + Math.floor(i / 3) * 0.4)) * (i % 2 ? -1 : 1);

/** where an armour block actually sits, as an offset from its place on the plain ring: the Maw's ride on its
    jaws, the Vesper's on its folding wings, the Gyre's on its gimbals */
export function segOff(g: BossSeg, b: Boss): V3 {
  const ring = (): V3 => [Math.cos(g.a) * 21.5 * b.def.rs, Math.sin(g.a) * 21.5 * b.def.rs, 0],
    to = (p: V3): V3 => {
      const r = ring();
      return [p[0] - r[0], p[1] - r[1], p[2]];
    };
  switch (b.kind) {
    case 'vesper':
      return to(vesperFold(VEYE[g.i], b));
    case 'gyre':
      return to(gyrePt(Math.floor(g.i / 3), gyreTh(g.i, b), b));
    default:
      return [0, 0, 0];
  }
}
export function segPos(g: BossSeg, b: Boss, r0: number): V3 {
  if (b.def.pos) return b.def.pos(g.i, b);
  const rs = b.def.rs,
    o = segOff(g, b);
  return [Math.cos(g.a) * r0 * rs + o[0], Math.sin(g.a) * r0 * rs + o[1], o[2]];
}

/* ---------- the Leviathan: a flying submarine carrier ---------- */
/** its armour: four gun batteries along its flanks (front and back, each side), two missile-cell blocks on its
    deck, two torpedo tubes in its bow, two hangar bays in its flanks, and the laser turret (10), which rises out of
    its deck to fire and sinks back in */
const LEV_POS: V3[] = [
  [-11.2, 3.4, -26],
  [11.2, 3.4, -26],
  [-11, 3.4, 10],
  [11, 3.4, 10],
  [0, 11.7, -34],
  [0, 11.7, 31],
  [-3.6, -2.6, -54],
  [3.6, -2.6, -54],
  [-9.9, -2.4, 24],
  [9.9, -2.4, 24],
  [0, 0, 16],
  /* the four turbines that hold it up, out on pylons either side (11 to 14): front left, front right, back left, back right */
  [-23.5, -3.5, -34],
  [23.5, -3.5, -34],
  [-23, -3.5, 42],
  [23, -3.5, 42],
  /* the two missile turrets (15 and 16), on sponsons on its upper flanks: the pivot, at the launcher box's middle */
  [-8.4, 10, -8],
  [8.4, 10, -8],
];
/** the Leviathan's treads: their radius (half their height), where they sit stowed, and how far they drop */
export const TREAD_R = 3,
  TREAD_UP = -4,
  TREAD_DROP = 9.5;
/** how far below their stowed place the treads are, for how far they're let down (0 to 1): the first half drops
    them, the second half swings them out to the sides while the struts draw back in, settling the hull down low
    between them */
export const TREAD_SETTLE = 5;
export function treadDrop(e: number) {
  const dn = Math.min(1, e * 2),
    out = Math.max(0, e * 2 - 1),
    sm = (k: number) => k * k * (3 - 2 * k);
  return TREAD_DROP * sm(dn) - TREAD_SETTLE * sm(out);
}
/** its turbines: how wide (nearly as wide across as the hull, so they look able to carry it) and half how deep */
export const FAN_R = 10.5,
  FAN_D = 4;
/** their casing from the top down, as [radius, height]: an intake lip, a deep drum, and a nozzle narrowing below it */
export const FAN_CASE: [number, number][] = [
  [FAN_R * 0.93, FAN_D],
  [FAN_R, FAN_D - 1.2],
  [FAN_R, -1.6],
  [FAN_R * 0.84, -4.2],
  [FAN_R * 0.66, -7.6],
];
/** a solid turned about the vertical from a profile, flat at both ends */
function turned(P: [number, number][], n: number): Mesh3 {
  const at = (r: number, i: number) => r * n + (i % n);
  return {
    v: P.flatMap(([r, y]) => Array.from({ length: n }, (_, i): V3 => [Math.cos((i / n) * 6.2832) * r, y, Math.sin((i / n) * 6.2832) * r])),
    f: [
      Array.from({ length: n }, (_, i) => i),
      ...P.slice(1).flatMap((_, r) => Array.from({ length: n }, (_, i) => [at(r, i), at(r, i + 1), at(r + 1, i + 1), at(r + 1, i)])),
      Array.from({ length: n }, (_, i) => (P.length - 1) * n + i),
    ],
  };
}
/** the turbines among its armour pieces */
export const LEV_FANS = [11, 12, 13, 14];
/** the Leviathan's guns are armoured until two of its turbines are gone and it comes down: they take only ARMOURED of any damage, and
    never fall below WORN of their strength (its reactor stays shut) */
export const ARMOURED = 0.25,
  WORN = 0.5;
export const warded = (o: Target) => {
  const b = G.boss;
  /* (the Widow's reactor is shut in its tail until it falls) */
  if (b?.kind === 'widow') return (b.crip !== 'down' && o === b.core) || (!!o.seg && !!(o as BossSeg).hide);
  /* (the Bastion's reactor is sealed until it's brought down) */
  if (b?.kind === 'bastion') return b.downT == null && o === b.core;
  /* (the Kraken's front arms, unless they've got hold of you: then you can shoot at them to get free) */
  if (b?.kind === 'kraken') return !!o.seg && !b.grb && spared(b, (o as BossSeg).i);
  return !!b && b.kind === 'leviathan' && !b.crip && (o === b.core || (!!o.seg && !LEV_FANS.includes((o as BossSeg).i)));
};
/** the missile turrets' armour pieces */
export const LEV_MSL = [15, 16];
/** (its gun batteries are drawn this much bigger than they were first made) */
export const LEV_TK = 1.3;
const LEV_MESH: Mesh3[] = [
  ...[0, 1, 2, 3].map(() => cylMesh('y', 3 * LEV_TK, -1.4 * LEV_TK, 1.8 * LEV_TK, 8)),
  boxMesh([3.6, 1.1, 5.5]),
  boxMesh([3.6, 1.1, 5.5]),
  cylMesh('z', 1.7, -3, 3, 8),
  cylMesh('z', 1.7, -3, 3, 8),
  boxMesh([1.2, 4, 7]),
  boxMesh([1.2, 4, 7]),
  boxMesh([3.4, 2.4, 4.4]),
  ...[0, 1, 2, 3].map(() => turned(FAN_CASE, 16)),
  /* (the missile turrets' boxes are turned and raised as they aim: see levMslMesh) */
  boxMesh([3, 2.2, 4]),
  boxMesh([3, 2.2, 4]),
];
export const levPos = (i: number) => LEV_POS[i];
/** a mesh turned about the vertical by a (cached for each turn) */
const TURNED = new WeakMap<Mesh3, { a: number; m: Mesh3 }>();
function turnY(M: Mesh3, a: number): Mesh3 {
  const c0 = TURNED.get(M);
  if (c0 && c0.a === a) return c0.m;
  const c = Math.cos(a),
    s = Math.sin(a),
    m = { v: M.v.map((p): V3 => [p[0] * c - p[2] * s, p[1], p[0] * s + p[2] * c]), f: M.f };
  TURNED.set(M, { a, m });
  return m;
}
/** the laser turret's head: down inside the hull when stowed, high over the deck on its mast when out */
export const levLaserAt = (b: Boss): V3 => [0, 3.6 + (b.lzE ?? 0) * 14, 16];
/** the laser's emitter, at the end of its barrel, pointing the turret's way */
export function levLaserTip(b: Boss): V3 {
  const h = levLaserAt(b),
    a = b.lzY ?? 0;
  return [h[0] + Math.sin(a) * 12, h[1] + 0.4, h[2] - Math.cos(a) * 12];
}
/** which way something at p on the Leviathan would point to aim at you (radians about the vertical, 0 straight
    ahead, positive to its right) */
export function levAim(b: Boss, p: V3) {
  if (G.af?.bs) {
    const q = bLocal(G.af.p);
    return Math.atan2(q[0] - p[0], p[2] - q[2]);
  }
  const S0 = b.S || 1,
    dx = -b.ox / S0 - p[0],
    dz = -b.d / S0 - p[2];
  return Math.atan2(dx, -dz) + (b.yaw ?? 0);
}
/** a gun battery can turn from straight ahead, round past its own flank, to a little behind it */
export function levCanAim(i: number, a: number) {
  const s = Math.sign(LEV_POS[i][0]);
  return Math.abs(a - s * 1.3) < 1.45;
}
/** which way a battery points now */
export const levYaw = (b: Boss, i: number) => b.segs?.[i]?.yw ?? Math.sign(LEV_POS[i][0]) * 0.9;
/** a battery's barrel k (of 3) muzzle */
export function levMuzzle(b: Boss, i: number, k: number): V3 {
  const p = LEV_POS[i],
    a = levYaw(b, i),
    side = (k - 1) * LEV_TK,
    L = 10.2 * LEV_TK;
  return [p[0] + Math.sin(a) * L + Math.cos(a) * side, p[1] + LEV_TK, p[2] - Math.cos(a) * L + Math.sin(a) * side];
}
/* the Leviathan's missile turrets: a box of six tubes on a swivelling pedestal, on a sponson on each upper flank.
   Each swivels on its own (yw) and raises its box (el, 0 level to 1 up) to fire */
const LEV_LAUNCHER = boxMesh([3, 2.2, 4]);
/** how far a missile turret sinks into its sponson when stowed (it retracts while the Leviathan dives) */
export const LEV_MSL_SINK = 4.6;
/** where a missile turret's pivot is now: up out of its sponson, or down inside it */
export function levMslAt(b: Boss, i: number): V3 {
  const p = LEV_POS[i],
    e = b.msE ?? 1;
  return [p[0], p[1] - LEV_MSL_SINK * (1 - e), p[2]];
}
/** which way a missile turret points now, and how far its box is raised (radians) */
export const levMslYaw = (b: Boss, i: number) => b.segs?.[i]?.yw ?? Math.sign(LEV_POS[i][0]) * 1.1;
export const levMslEl = (b: Boss, i: number) => 0.08 + (b.segs?.[i]?.el ?? 0) * 0.5;
/** a point in a missile turret's own frame (x across, y up, z back from its face) to the boss's frame */
export function levMslPt(b: Boss, i: number, p: V3): V3 {
  const e = levMslEl(b, i),
    a = levMslYaw(b, i),
    ce = Math.cos(e),
    se = Math.sin(e),
    y = p[1] * ce - p[2] * se,
    z = p[1] * se + p[2] * ce,
    c = Math.cos(a),
    s = Math.sin(a),
    o = levMslAt(b, i);
  return [o[0] + p[0] * c - z * s, o[1] + y, o[2] + p[0] * s + z * c];
}
function levMslMesh(b: Boss, i: number): Mesh3 {
  const o = levMslAt(b, i);
  return {
    v: LEV_LAUNCHER.v.map((p) => {
      const w = levMslPt(b, i, p);
      return [w[0] - o[0], w[1] - o[1], w[2] - o[2]] as V3;
    }),
    f: LEV_LAUNCHER.f,
  };
}
/** a missile turret's tube k (3 across, 2 up) on its face */
export const levMslTube = (b: Boss, i: number, k: number): V3 =>
  levMslPt(b, i, [((k % 3) - 1) * 1.9, (Math.floor(k / 3) - 0.5) * 1.9, -4.2]);
/** a missile turret can swing from ahead, round its own flank, to well behind it */
export function levMslCan(i: number, a: number) {
  return Math.abs(a - Math.sign(LEV_POS[i][0]) * 1.1) < 2.2;
}
/** a missile-cell block's cell k (of 6, two across and three along) */
export function levCell(i: number, k: number): V3 {
  const p = LEV_POS[i];
  return [p[0] + ((k % 2) - 0.5) * 3.4, p[1] + 1.2, p[2] + (Math.floor(k / 2) - 1) * 3.4];
}

/* the Juggernaut's missile launchers (armour 6 and 7): each a box of four tubes on a swivelling pedestal on the
   main turret's roof. It carries round with the turret, swivels on its own (yw, in the hull's frame) and raises
   its box (el, 0 level to 1 fully up) to fire */
const JUG_LAUNCHER = boxMesh([2.4, 1.6, 3.4]);
/** where a launcher sits now (its box's middle, on its pivot) */
export const jugLauncherAt = (b: Boss, i: number) => jugTurn(JUG_POS[i], b.ty ?? 0);
/** which way a launcher points now (hull frame) and how far its box is raised (radians) */
export const jugLauncherYaw = (b: Boss, i: number) => b.segs?.[i]?.yw ?? b.ty ?? 0;
export const jugLauncherEl = (b: Boss, i: number) => 0.1 + (b.segs?.[i]?.el ?? 0) * 0.45;
/** a point in a launcher's own frame (x across, y up, z back from its face) to the boss's frame */
export function jugLauncherPt(b: Boss, i: number, p: V3): V3 {
  const e = jugLauncherEl(b, i),
    a = jugLauncherYaw(b, i),
    ce = Math.cos(e),
    se = Math.sin(e),
    y = p[1] * ce - p[2] * se,
    z = p[1] * se + p[2] * ce,
    c = Math.cos(a),
    s = Math.sin(a),
    o = jugLauncherAt(b, i);
  return [o[0] + p[0] * c - z * s, o[1] + y, o[2] + p[0] * s + z * c];
}
/** a launcher's box, swivelled and raised, around its pivot */
function jugLauncherMesh(b: Boss, i: number): Mesh3 {
  const o = jugLauncherAt(b, i);
  return {
    v: JUG_LAUNCHER.v.map((p) => {
      const w = jugLauncherPt(b, i, p);
      return [w[0] - o[0], w[1] - o[1], w[2] - o[2]] as V3;
    }),
    f: JUG_LAUNCHER.f,
  };
}
/** a launcher's tube k (2 across, 2 up) on its face */
export const jugLauncherTube = (b: Boss, i: number, k: number): V3 =>
  jugLauncherPt(b, i, [((k % 2) - 0.5) * 2.4, (Math.floor(k / 2) - 0.5) * 1.6, -3.6]);

/* ---------- the War Machine: a long armoured hull on four dog-like legs (sector 13, the last and hardest) ----------
   Boss frame: x across, y up, z along (its head toward you at -z). Its middle stands WAR_BASE above its feet. It
   trots: diagonal legs move together, each knee bending back, the planted feet sliding back under it as it walks
   (backwards, keeping its head and guns on you). Its armour: two shoulder cannons (0, 1), two missile racks on
   its back (2, 3), two mortars over its hindquarters (4, 5), a chin gun under its head (6), guns on its front
   knees (7, 8) and the twin siege cannons of the turret on its back (9, 10). Its reactor sits in its head */
/** (its def's base) */
export const WAR_BASE = 31;
/** how far it sinks (boss units) wading in a lagoon, legs in the water */
export const WAR_WADE = 5;
const WAR_HIP: V3[] = [
  [-10.5, -6, -25],
  [10.5, -6, -25],
  [-10.5, -6, 26],
  [10.5, -6, 26],
];
const WAR_L1 = 17,
  WAR_L2 = 18;
export const WAR_STRIDE = 10;
/** the main turret on its back turns about an upright axis through here (z) */
export const WAR_AXIS = -2;
export const warHip = (k: number) => WAR_HIP[k];
/** leg k's place in its stride, 0 to 1 (0 to 0.5 planted, then swinging forward): diagonal pairs together */
export const warPhase = (b: Boss, k: number) => ((b.gait ?? 0) + (k === 0 || k === 3 ? 0 : 0.5)) % 1;
/** leg k's foot (boss frame): planted on the ground sliding back, or lifted and swinging forward */
export function warFoot(b: Boss, k: number): V3 {
  const h = WAR_HIP[k],
    ph = warPhase(b, k),
    gy = -WAR_BASE + 0.3,
    x = h[0] + Math.sign(h[0]) * 2.5,
    z0 = h[2] + (k < 2 ? -2 : 3);
  if (ph < 0.5) return [x, gy, z0 + WAR_STRIDE * (1 - 4 * ph)];
  const u = (ph - 0.5) / 0.5,
    e = u * u * (3 - 2 * u);
  return [x, gy + Math.sin(u * Math.PI) * 6.5, z0 + WAR_STRIDE * (-1 + 2 * e)];
}
/** leg k's knee: bent back (toward its tail), like a dog's */
export function warKnee(b: Boss, k: number): V3 {
  const h = WAR_HIP[k],
    f = warFoot(b, k),
    d: V3 = [f[0] - h[0], f[1] - h[1], f[2] - h[2]],
    L = Math.max(Math.abs(WAR_L1 - WAR_L2) + 0.5, Math.min(WAR_L1 + WAR_L2 - 0.5, Math.hypot(d[0], d[1], d[2]))),
    u: V3 = [d[0] / L, d[1] / L, d[2] / L],
    a = (WAR_L1 * WAR_L1 - WAR_L2 * WAR_L2 + L * L) / (2 * L),
    hh = Math.sqrt(Math.max(0, WAR_L1 * WAR_L1 - a * a)),
    /* (the knee goes back, a little out) */
    w: V3 = [Math.sign(h[0]) * 0.15, 0, 1],
    dot = w[0] * u[0] + w[1] * u[1] + w[2] * u[2],
    p: V3 = [w[0] - dot * u[0], w[1] - dot * u[1], w[2] - dot * u[2]],
    pm = Math.hypot(p[0], p[1], p[2]) || 1;
  return [h[0] + u[0] * a + (p[0] / pm) * hh, h[1] + u[1] * a + (p[1] / pm) * hh, h[2] + u[2] * a + (p[2] / pm) * hh];
}
/** how far its siege cannons dip to aim down at you (radians): their barrels run from the breech at z -13 */
export function warDip(_b?: Boss) {
  const w = bWorld(0, 15.5, -13, 0);
  return Math.max(0, Math.min(0.6, Math.atan2(w[1] - (Y(G.z) + (G.lift || 0)), Math.max(20, w[2] - G.z))));
}
/** a point along a siege cannon (turret frame, before turning) dipped down by the barrels' aim */
export function warBarrel(p: V3, dip: number): V3 {
  const r = p[2] + 13;
  return [p[0], p[1] + Math.sin(dip) * r * (r < 0 ? 1 : 0), r < 0 ? -13 + Math.cos(dip) * r : p[2]];
}
/** a turret-frame point turned with the main turret (by a) */
export function warTurn(p: V3, a: number): V3 {
  if (!a) return p;
  const c = Math.cos(a),
    s = Math.sin(a),
    zr = p[2] - WAR_AXIS;
  return [p[0] * c - zr * s, p[1], WAR_AXIS + p[0] * s + zr * c];
}
/** where its armour sits: fixed places on its hull, the knee guns on its knees, the siege cannons on the turret */
const WAR_POS: V3[] = [
  [-15, 1, -17],
  [15, 1, -17],
  [-7.5, 12.5, 10],
  [7.5, 12.5, 10],
  [-7, 10.5, 25],
  [7, 10.5, 25],
  [0, -9.5, -35],
  [-14, 0, 0],
  [14, 0, 0],
  [-5, 15.5, -6],
  [5, 15.5, -6],
];
export function warPos(i: number, b: Boss): V3 {
  if (i === 7 || i === 8) {
    const k = warKnee(b, i - 7);
    return [k[0] + Math.sign(k[0]) * 2.6, k[1] + 1.2, k[2] - 1];
  }
  if (i >= 9) return warTurn(WAR_POS[i], b.ty ?? 0);
  return WAR_POS[i];
}
/** which way a piece points (its own yaw, or the turret's) and how far it's raised */
export const warYaw = (b: Boss, i: number) => (i >= 9 ? (b.ty ?? 0) : (b.segs?.[i]?.yw ?? 0));
export const warEl = (b: Boss, i: number) => (i === 2 || i === 3 ? 0.08 + (b.segs?.[i]?.el ?? 0) * 0.5 : 0);
/** a point in a piece's own frame (x across, y up, z back from its face) to the boss's frame */
export function warPt(b: Boss, i: number, p: V3): V3 {
  const e = warEl(b, i),
    a = warYaw(b, i),
    ce = Math.cos(e),
    se = Math.sin(e),
    y = p[1] * ce - p[2] * se,
    z = p[1] * se + p[2] * ce,
    c = Math.cos(a),
    s = Math.sin(a),
    o = warPos(i, b);
  return [o[0] + p[0] * c - z * s, o[1] + y, o[2] + p[0] * s + z * c];
}
const WAR_BOX: V3[] = [
  [3.4, 3.4, 6],
  [3.4, 3.4, 6],
  [3.2, 2.4, 4.2],
  [3.2, 2.4, 4.2],
  [3.4, 3, 3.8],
  [3.4, 3, 3.8],
  [3, 2.6, 3.6],
  [2.4, 2.4, 3.2],
  [2.4, 2.4, 3.2],
  [2.8, 3, 7],
  [2.8, 3, 7],
];
const WAR_MESH = WAR_BOX.map((h) => boxMesh(h));
/** a piece's box, turned (and raised) about its middle */
function warMesh(i: number, b: Boss): Mesh3 {
  const M = WAR_MESH[i],
    o = warPos(i, b);
  if (i >= 4 && i <= 5) return M;
  return {
    v: M.v.map((p) => {
      const w = warPt(b, i, p);
      return [w[0] - o[0], w[1] - o[1], w[2] - o[2]] as V3;
    }),
    f: M.f,
  };
}
/** where its weapons fire from: a shoulder cannon's 6 rotary barrels (k), a rack's 6 tubes, a mortar's 4, the
    chin gun, a knee gun, a siege cannon's muzzle */
export function warMuzzle(b: Boss, i: number, k: number): V3 {
  if (i < 0) return warTurn(warBarrel([k % 2 ? 5 : -5, 15.5, -43], warDip(b)), b.ty ?? 0);
  if (i < 2) {
    const a = (k / 6) * 6.283 + (b.t * 14) % 6.283;
    return warPt(b, i, [Math.cos(a) * 1.3, Math.sin(a) * 1.3, -14]);
  }
  if (i < 4) return warPt(b, i, [((k % 3) - 1) * 1.9, (Math.floor(k / 3) - 0.5) * 1.6, -4.4]);
  if (i < 6) {
    const p = WAR_POS[i];
    return [p[0] + ((k % 2) - 0.5) * 2.8, p[1] + 4.4, p[2] - 1 + (Math.floor(k / 2) - 0.5) * 2.8];
  }
  if (i === 6) return warPt(b, i, [k % 2 ? 0.9 : -0.9, 0, -9]);
  if (i < 9) return warPt(b, i, [0, 0, -6]);
  return warTurn(warBarrel([WAR_POS[i][0], WAR_POS[i][1], -43], warDip(b)), b.ty ?? 0);
}
/** where the main turret would point to aim at you */
export function warTurretAim(b: Boss) {
  const c = bWorld(0, 0, WAR_AXIS, 0),
    dx = X(G.z) + (G.off || 0) - c[0],
    dz = c[2] - G.z;
  return Math.max(-1.1, Math.min(1.1, Math.atan2(dx, dz) + (b.yaw ?? 0)));
}

/** the drone bays along each flank (boss-local z), on the lower hull */
export const LEV_BAYS = [-34, -10];
/** the torpedo compartment on its back (boss-local z) */
export const LEV_TORP_Z = 5;

/** how many hits a boss of sector n takes: each armour piece, and its core. A tough one has more of both, and a boss's
    first, mid-sector attack is half as strong again, since it only has to be driven off. (Nearly every boss has a third
    to a half as much armour again as it first had, the Storm Crow a little less, since its fighters and shells already
    soak up so many of your shots.) */
export function bossHits(kind: BossKind, n: number, mid = false, more = 1): [number, number] {
  const def = BDEF[kind],
    tough = (def.tough ?? 1) * (mid ? 1.6 : 1) * (kind === 'stormcrow' ? 0.9 : def.n > 10 ? 1.3 : n < 3 ? 1.4 : 1.55) * more;
  return [Math.round((8 + n * 2) * Math.min(1, 7 / (kind === 'widow' ? 14 : kind === 'bastion' ? 8 : armsOf(kind, bossLoop(n)))) * tough), Math.round((30 + n * 10) * tough)];
}
