/* The enemy viewer (bestiary.html): draws every enemy and boss with the game's own renderer.
   A minimal straight-track run is set up so the renderer has a world to draw in; each subject is drawn into
   the shared hidden game canvas, bloomed like the game does it, and the middle square copied into its card. */
import { WAR_BASE, WAR_LOW } from '../game/warShape';
import './style.css';
import { F, H, TYPES, W } from '../config';
import { armsOf, BDEF, BORDER, bossHits, bossLoop, look } from '../game/bossShape';
import { makeCarrier, makeThief } from '../game/carrierShape';
import { floor, GROUND } from '../game/groundShape';
import { makeCars, PITCH } from '../game/trainShape';
import { drawCarrier } from '../render/carrier';
import { drawTrain } from '../render/train';
import { EEL_LAG, EEL_N, EEL_POSE, eelAng, eelAt } from '../game/eel';
import { bossDraw } from '../render/boss';
import { setCam } from '../render/camera';
import { drawObjects } from '../render/objects';
import { drawUnit } from '../render/units';
import { setG } from '../state';
import type { Boss, BossKind, Bullet, Enemy, EnemyType, Game, GroundType, UnitType, V3 } from '../types';
import { makeStage } from '../render3d/stage';
import { BALL, G_LIES, G_STAND } from '../game/gyreShape';
import { crate } from '../render/crate';
import { drawCraft } from '../render/craft';
import { drawGuard } from '../render/fighter';
import { drawSledge } from '../render/sledge';
import { drawGround } from '../render/ground';
import { BOATS, drawBoat, FOE_BOATS, OUR_BOATS, OUR_COL } from '../render/boats';
import { Solid } from '../render/solid';
import { drawTurret, FORT_COL, fortress } from '../render/navy';
import { FORT_GUNS } from '../game/navyShape';
import { drawMothership, MS } from '../render/mothership';
import { XENO } from '../render/xenoCraft';
import { rec } from '../render/record';
import { startHangar, viewing } from './hangar';
import { crisp } from './batch';
import { FOV_SQUARE, FOV_WIDE, recordedScene, scenes, type Scene3 } from './three';

/* a flat, straight rail: X(z) = Y(z) = 0 everywhere */
const G = {
  L: { px: [], py: [], forks: [], secrets: [], zones: [{ z0: 0, b: 'field' }], len: 1e9 },
  en: [],
  bul: [],
  boss: null,
  roll: 0,
  droll: 0,
  shx: 0,
  shy: 0,
  sector: 1,
  z: 0,
} as unknown as Game;
setG(G);
/** the plain camera, at the origin looking straight down the track */
const home = () => {
  if (!viewing.on) setCam({ x: 0, y: 0, z: 0, cy: 1, sy: 0, cp: 1, sp: 0, yaw: 0, pitch: 0 });
};
home();
/** look at a place from a distance, round it by yaw and from above by tilt, while something is drawn */
function from(at: V3, dist: number, yaw: number, tilt: number, draw: () => void) {
  /* (in the big viewer you move the camera: turning, and zooming in and out) */
  if (viewing.on) return draw();
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    cp = Math.cos(tilt),
    sp = Math.sin(-tilt);
  setCam({ x: at[0] - dist * cp * sy, y: at[1] - dist * sp, z: at[2] - dist * cp * cy, cy, sy, cp, sp, yaw, pitch: -tilt });
  draw();
  home();
}

/** the pose every still picture is drawn at */
const STILL_T = 0.6;
/** the cards that take a wide strip instead of a square */
const WIDE = new Set(['worm', 'dragon', 'eel', 'warden', 'train', 'sandtrain', 'carrier', 'thief', 'mothership']);
/** a still's file name, shared by the generator and the page */
const stillName = (id: string, loop = 0, open = false, reach = false) =>
  `${id}${id in BDEF ? '-' + ['base', 'prime', 'omega'][loop] : ''}${open ? '-open' : ''}${reach ? '-reach' : ''}`;
/** half the size of the square the subject should fill, in the game's virtual pixels */
const FILL = 150;

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let playing = !calm,
  clock = 0,
  hitFx = false;

/** one enemy at distance d straight ahead */
const enemy = (type: EnemyType, d: number, extra: Partial<Enemy> = {}): Enemy => ({
  type,
  z: d,
  ox: 0,
  oy: 0,
  bx: 0,
  by: 0,
  t: 0,
  ph: 0.6,
  fire: 99,
  hold: 0,
  life: 0,
  hp: TYPES[type].hp,
  hit: 0,
  ...extra,
});

/** how far away each model sits: chosen so its outermost points reach FILL */
const reach = (r: number) => (F * r) / FILL;

type Draw = (t: number) => void;
const ENEMY: Record<string, Draw> = {};
for (const [id, r] of [
  ['grub', 3.4],
  ['wisp', 3.4],
  ['imp', 2.6],
  ['orb', 3.9],
  ['jelly', 4.6],
  ['manta', 4.4],
] as const) {
  /* the jelly sits a little high so its tentacles fit; the ray glides left to right */
  const e = enemy(
    id,
    reach(r),
    id === 'imp' ? { ox: 0.001 } : id === 'jelly' ? { oy: 2.2 } : id === 'manta' ? { side: 1, oy: 0.6 } : {},
  );
  ENEMY[id] = (t) => {
    e.t = t;
    e.hit = hitFx ? 0.1 : 0;
    G.en = [e];
    G.bul = [];
    drawObjects();
  };
}
{
  /* the worm: a head and seven body segments snaking left to right, seen slightly from the side */
  const grp = { n: 8, left: 8 },
    segs = Array.from({ length: 8 }, (_, i) => enemy('worm', 0, { idx: i, grp }));
  ENEMY.worm = (t) => {
    for (const e of segs) {
      const i = e.idx!,
        s = t * 1.5 - i * 0.6;
      e.t = t;
      e.hit = hitFx ? 0.1 : 0;
      e.z = 11 + i * 1.1;
      e.ox = -4.6 + i * 1.3 + Math.sin(s) * 0.5;
      e.oy = Math.sin(s * 1.7) * 0.7;
    }
    G.en = segs;
    G.bul = [];
    drawObjects();
  };
}
{
  /* a dragon coiling across the card */
  const grp = { n: 10, left: 10 },
    segs = Array.from({ length: 10 }, (_, i) => enemy('dragon', 0, { idx: i, grp }));
  ENEMY.dragon = (t) => {
    for (const e of segs) {
      const i = e.idx!,
        s = t * 1.1 - i * 0.5;
      e.t = t;
      e.hit = hitFx ? 0.1 : 0;
      e.z = 19 + i * 1.4;
      e.ox = -10 + i * 2.3 + Math.sin(s) * 0.6;
      e.oy = Math.sin(s * 1.3 + i * 0.4) * 1.4 - 0.4;
    }
    G.en = segs;
    G.bul = [];
    drawObjects();
  };
}
{
  /* the giant eel mid-leap, its body arched over the track from one side to the other */
  const grp = { n: EEL_N, left: EEL_N },
    segs = Array.from({ length: EEL_N }, (_, i) => enemy('eel', 0, { idx: i, grp, side: 1 }));
  ENEMY.eel = (t) => {
    for (const e of segs) {
      const i = e.idx!,
        u = EEL_POSE - i * EEL_LAG,
        [x, y, zz] = eelAt(u, 1);
      e.t = t;
      e.hit = hitFx ? 0.1 : 0;
      /* set left and back so the head is well inside the frame; the tail end, mostly under water, may run off
         the left edge */
      e.z = 56 + zz;
      e.ox = x - 7.5;
      e.oy = y - 4 + Math.sin(t * 1.6 - i * 0.5) * 0.5;
      /* the part still under the water isn't drawn, as in play */
      e.sub = e.oy + 4 < -6 ? 1 : undefined;
      e.ang = eelAng(u, 1);
    }
    G.en = segs;
    G.bul = [];
    drawObjects();
  };
}
{
  /* a raider, seen from behind and banking as it weaves */
  const e = enemy('raider', reach(7.5), { oy: -1.6 });
  ENEMY.raider = (t) => {
    e.t = t;
    e.ang = Math.sin(t * 1.1) * 0.35;
    e.hit = hitFx ? 0.1 : 0;
    G.en = [e];
    G.bul = [];
    drawObjects();
  };
}
/* the bigger planes, turned a little to show their shape, their attacks winding up now and then */
for (const [k, r, yaw] of [['lifter', 26, 2.5], ['hornet', 6.6, 2.5], ['vortex', 12.6, 2.7], ['rook', 14, 0.6]] as [UnitType, number, number][]) {
  const d = reach(r);
  ENEMY[k] = (t) => {
    home();
    drawUnit(k, [0, k === 'lifter' ? -5 : 0, d], Math.sin(t * 1.1) * 0.12, t, hitFx, yaw + Math.sin(t * 0.4) * 0.35, 0.12, Math.max(0, Math.sin(t * 0.9 - 1)));
  };
}
{
  /* a pack of Wardens in their V, the middle one arming itself */
  const d = reach(7.2),
    pack = { n: 3, left: 3 },
    es = [-1, 1, 0].map((s) => enemy('orb', d - (s ? 0 : 4), { ox: s * 5.6, oy: s ? 1.2 : -0.6, t: s * 2, wd: { i: 0, pack } }));
  ENEMY.warden = (t) => {
    es.forEach((o, i) => {
      o.t = t + i * 2;
      o.arm = i === 2 ? Math.max(0, Math.sin(t * 0.8)) : 0;
      o.hit = hitFx ? 0.1 : 0;
    });
    G.en = es;
    G.bul = [];
    drawObjects();
  };
}
{
  /* a Screamer, banking as it weaves */
  const e = enemy('drone', reach(8.5), { life: 9 });
  ENEMY.drone = (t) => {
    e.t = t;
    e.ang = Math.sin(t * 1.1) * 0.35;
    e.hit = hitFx ? 0.1 : 0;
    G.en = [e];
    G.bul = [];
    drawObjects();
  };
}
{
  /* a jumper in mid-leap, coming at you with his charges flashing */
  const e = enemy('kami', reach(3.4), { oy: -0.9, km: { ph: 'fly', t: 0.5 } });
  ENEMY.kami = (t) => {
    e.t = t;
    e.ox = Math.sin(t * 1.3) * 0.5;
    e.hit = hitFx ? 0.1 : 0;
    G.en = [e];
    G.bul = [];
    /* (its card shows it from one side and a little below, wings and jets and all) */
    from([e.ox, -0.6, e.z], reach(3.9), 0.75, -0.12, drawObjects);
  };
}
/** one of the convoy's vehicles, standing where the friendly models stand */
const ours = (id: GroundType, t: number) => drawGround(enemy(id, 60, { t, oy: GROUND[id].h - 2.6, gw: 0, gv: { yw: 0 } }), undefined, true);
/* your side: your craft, a Guard fighter, a Sledge, the convoy and the supply crates */
const FRIEND: Record<string, [number, number, number, (t: number) => void]> = {
  craft: [7.4, 0.62, 0.2, (t) => drawCraft([0, 0, 60], 0, t)],
  guard: [6.4, 0.62, 0.2, (t) => void drawGuard([0, 0, 60], 0, t, 1)],
  sledge: [10.5, 0.62, 0.26, (t) => drawSledge([0, -2.6, 60], 0, { yaw: 3.1416 + Math.sin(t * 0.5) * 0.4, up: 0.3, mf: 0 }, t * 3)],
  gjeep: [7, 0.62, 0.26, (t) => ours('jeep', t)],
  gtank: [8.6, 0.62, 0.26, (t) => ours('tank', t)],
  gapc: [8, 0.62, 0.26, (t) => ours('apc', t)],
  gtruck: [8.4, 0.62, 0.26, (t) => ours('truck', t)],
  ammo: [8, 0.4, 0.1, (t) => crate([60, -4.4], Math.min(1, t), 0, 'ammo', 0, null)],
  aid: [8, 0.4, 0.1, (t) => crate([60, -4.4], Math.min(1, t), 0, 'aid', 0, null)],
};
/* everything afloat, the enemy's and the Guard's: each from ahead of its bow, whatever its real size */
for (const [id, k, side] of [...FOE_BOATS.map((k) => [k, k, 'foe'] as const), ...Object.entries(OUR_BOATS).map(([id, k]) => [id, k, 'ours'] as const)]) {
  const s = 13 / BOATS[k].len;
  ENEMY[id] = (t) =>
    from([0, 0.6, 60], reach(6), 2.5 + Math.sin(t * 0.5) * 0.35, 0.24, () => {
      const m = new Solid((p) => [p[0] * s, p[1] * s, 60 + p[2] * s]);
      m.size = s;
      drawBoat(m, k, side === 'ours' ? OUR_COL : BOATS[k].col, 2, t, side);
      m.paint();
    });
}
/* a sea fortress, its five guns swinging */
ENEMY.fort = (t) =>
  from([0, 5.4, 60], reach(12), 2.7 + Math.sin(t * 0.4) * 0.5, 0.26, () => {
    const k = viewing.on ? 1 : 0.5,
      m = new Solid((p) => [p[0] * k, p[1] * k, 60 + p[2] * k]);
    m.size = k;
    fortress(m, FORT_COL, true, false, t);
    FORT_GUNS.forEach((at, i) => {
      const a = Math.PI + Math.atan2(at[0], at[2]) * (i < 4 ? 1 : 0) + Math.sin(t * 0.7 + i) * 0.4,
        [s, c] = [Math.sin(a), Math.cos(a)];
      drawTurret(m.sub((p) => [at[0] + p[0] * c + p[2] * s, at[1] + p[1], at[2] + p[2] * c - p[0] * s]), '#ffb35c', i % 2 === 1, 0);
    });
    m.paint();
  });
for (const [id, [r, yaw, tilt, draw]] of Object.entries(FRIEND)) ENEMY[id] = (t) => from([0, 0, 60], reach(r), yaw + Math.sin(t * 0.5) * 0.7, tilt, () => draw(t));
/* the vehicles on a turntable, their turrets swinging */
for (const [id, r, up] of [['jeep', 5, 1.2], ['apc', 6.2, 1.5], ['tank', 6.8, 1.2], ['heavy', 10, 2.2], ['truck', 6.6, 1.4], ['hound', 6.4, 1.8]] as const) {
  const e = enemy(id, 60, { oy: floor(60) + GROUND[id as GroundType].h, gv: { yw: 0 } });
  ENEMY[id] = (t) => {
    e.t = t;
    e.hit = hitFx ? 0.1 : 0;
    G.en = [e];
    G.bul = [];
    from([0, floor(60) + up, 60], reach(r), 0.62 + Math.sin(t * 0.5) * 0.9, 0.3, drawObjects);
  };
}
{
  /* the armoured train: its engine and the first cars behind it, from up alongside */
  const cars = makeCars(8, false, () => 60).slice(0, 4);
  const show = (sand: boolean) => (t: number) => {
    for (const c of cars) for (const p of c.parts) p.hit = hitFx ? 0.1 : 0;
    G.train = { ph: 'fight', t, z: 60, v: 30, adv: 0, sg: 0, surges: 0, side: 1, cars, q: [], boomT: 0, total: 1 };
    from([0, -1, 60 - PITCH * 1.9], 104, -0.95 + Math.sin(t * 0.4) * 0.22, 0.2, () => drawTrain(sand));
    G.train = null;
  };
  ENEMY.train = show(false);
  ENEMY.sandtrain = show(true);
}
{
  /* the enemy carrier, out of its portal */
  const at: V3 = [0, 0, 300],
    cv = makeCarrier(at, 0.5, 8);
  Object.assign(cv, { ph: 'fight', em: 1, p: at });
  ENEMY.carrier = (t) => {
    cv.yaw = 2.2 + Math.sin(t * 0.35) * 0.4;
    for (const g of cv.guns) g.hit = hitFx ? 0.1 : 0;
    G.cv = cv;
    from(at, 165, 0, 0.16, drawCarrier);
    G.cv = null;
  };
  /* and the one that takes the firing key */
  const th = makeThief(at, 0.5);
  ENEMY.thief = (t) => {
    th.yaw = 2.2 + Math.sin(t * 0.35) * 0.4;
    G.cv = th;
    from(at, 185, 0, 0.2, drawCarrier);
    G.cv = null;
  };
}
/** something far too big for the cards' usual distance: life size and level in the big viewer (its bow your way), scaled down on its card */
const giant = (k: number, card: number, r: number, yaw: number, tilt: number, up: number, draw: (m: Solid, t: number) => void) => (t: number, col?: string) => {
  /* (only the big viewer says what colour it's showing) */
  const life = !!col,
    s = life ? k : card,
    z = life ? 600 : 60,
    m = new Solid((p) => [-p[0] * s, p[1] * s, z - p[2] * s]);
  m.size = s;
  const go = () => {
    draw(m, t);
    m.paint();
  };
  if (life) go();
  else from([0, up, 60], reach(r), yaw + Math.sin(t * 0.3) * 0.25, tilt, go);
};
/** 0 to 1 and back over T seconds, resting at each end */
/* the hive's machines for the worlds still to come: life size in the big viewer, each scaled to fill its card */
for (const [id, x] of Object.entries(XENO)) {
  let fit: [number, number, number] | null = null;
  ENEMY[id] = (t, col?: string) => {
    if (col) return giant(x.k, 1, 1, 0, 0, 0, (m, u) => x.draw(m, u, {}))(t, col);
    if (!fit) {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      /* (measured away from any recording under way: these points aren't part of the picture) */
      const was = rec.on;
      rec.on = false;
      x.draw(new Solid((p) => {
        for (let i = 0; i < 3; i++) {
          lo[i] = Math.min(lo[i], p[i]);
          hi[i] = Math.max(hi[i], p[i]);
        }
        return [0, 0, 60];
      }), STILL_T, {});
      rec.on = was;
      fit = [Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    }
    const [r, y, z] = fit,
      s = 11.4 / r;
    giant(x.k, s, 7.6, -0.62, 0.2, 0, (m, u) => x.draw(m.sub((p) => [p[0], p[1] - y, p[2] - z]), u, {}))(t);
  };
}
const swing = (t: number, T: number) => Math.max(0, Math.min(1, 0.5 - 0.9 * Math.cos(((t + T * 0.32) / T) * 6.2832)));
/* the mothership, its bow doors sliding open and shut */
ENEMY.mothership = giant(MS, 0.42, 8, -0.8, 0.26, 0, (m, t) => drawMothership(m, t, { door: swing(t, 16) }));
/* what lives inside it: her armour comes away, she opens her jaws and fires, then she folds her wings and it all begins again */
/* the satellite: it opens, charges, fires and folds away again */
{
  const b: Bullet = { x: 0, y: 0, z: 2.2, vx: -3, vy: 1.5, vz: -16, t: 0, hp: 1, hit: 0 };
  ENEMY.bul = (t) => {
    b.t = t;
    b.hit = hitFx ? 0.1 : 0;
    G.en = [];
    G.bul = [b];
    drawObjects();
  };
}

/** (with Reduce motion the pictures hold still, so show it standing) */
const calmCard = matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).has('stills');
/** each boss's reach from its centre and how far its middle sits above the core, in boss units */
const FRAME: Record<BossKind, [number, number]> = {
  bastion: [46, -6],
  maw: [56, 3],
  widow: [92, -24],
  reaper: [50, 0],
  hydra: [56, 2],
  kraken: [66, -6],
  vesper: [76, 4],
  gyre: [60, -14],
  devourer: [92, -10],
  icebreaker: [58, 6],
  whiteout: [56, -6],
  hivequeen: [80, -6],
  ironclad: [40, 0],
  stormcrow: [84, 4],
  juggernaut: [42, 0],
  leviathan: [50, -4],
  warmachine: [66, 0],
  nightfall: [150, 0],
  matriarch: [112, 4],
};
/** a boss in the given version (0 base, 1 Prime, 2 Omega) */
function makeBoss(kind: BossKind, loop: number): Boss {
  const def = BDEF[kind],
    S = Math.min(1.45, 1 + 0.15 * loop) * (def.sz ?? 1);
  return {
    kind,
    def,
    loop,
    S,
    phase: 'fight',
    t: 0,
    d: 0,
    z: reach(Math.max(loop && !def.mil ? 82 : 0, FRAME[kind][0]) * S),
    ox: 0,
    oy: -FRAME[kind][1] * S,
    bank: 0,
    lg: 0,
    open: 0,
    rot: 0,
    rot2: 0,
    fireT: 99,
    minT: 0,
    wasOpen: 0,
    dieT: 0,
    nextBoom: 0,
    emit: 0,
    segs: Array.from({ length: armsOf(kind, loop) }, (_, i) => ({
      seg: 1 as const,
      i,
      a: (def.ang(i) * Math.PI) / 180,
      hp: 1,
      hit: 0,
      sx: null,
    })),
    core: { core: 1 as const, hp: 1, max: 1, hit: 0, sx: null },
    total: 1,
  };
}
interface BossCard {
  kind: BossKind;
  loop: number;
  open: boolean;
  reach: boolean;
  b: Boss;
}
function drawBoss(c: BossCard, t: number) {
  const b = c.b;
  if (b.loop !== c.loop) c.b = makeBoss(c.kind, c.loop);
  const B = c.b;
  look.col = B.def.col;
  look.core = B.def.core;
  B.t = t;
  B.rot = t * 0.35;
  B.rot2 = -t * 0.5;
  B.open = c.open ? 1 : 0;
  if (c.kind === 'matriarch') B.jw = c.open ? 1 : 0.35;
  if (c.kind === 'kraken') {
    B.cleft = B.open;
    B.crip = c.open ? 'down' : undefined;
    for (const g of B.segs) g.gone = c.open ? 1 : undefined;
  }
  if (c.kind === 'warmachine') {
    /* (its core only opens in its second shape, on its legs) */
    B.xf = B.open;
    B.hgt = c.open ? WAR_LOW : WAR_BASE;
    for (const g of B.segs) {
      g.gone = c.open && g.i < 12 ? 1 : undefined;
      g.hide = !c.open && g.i > 11 ? 1 : 0;
    }
  }
  if (c.kind === 'gyre') {
    /* (it rolls, opens, stands, and folds up again; with its core open it's down) */
    const u = t % 14,
      e = (a: number) => Math.max(0, Math.min(1, a));
    B.crip = c.open ? 'down' : undefined;
    B.orb = c.open || calmCard ? 0 : 1 - e((u - 3) / 2) + e((u - 11) / 1.6);
    B.rla = B.orb < 1 ? 0 : u < 3 ? u * 2.0944 : 0;
    B.hgt = c.open ? G_LIES : BALL + (G_STAND - BALL) * (1 - B.orb) ** 2 * (3 - 2 * (1 - B.orb));
    B.legs = undefined;
    B.segs.forEach((g) => (g.gone = c.open && [1, 2, 5].includes(g.i) ? 1 : undefined));
  }
  B.lg = c.reach ? 1 : 0;
  for (const g of B.segs) g.hit = hitFx ? 0.1 : 0;
  B.core.hit = hitFx && c.open ? 0.1 : 0;
  G.en = [];
  G.bul = [];
  G.boss = B;
  /* (the military machines are seen from a little to one side and above, turning: head-on they're hard to read) */
  if (B.def.mil) {
    B.yaw = 0.7 + Math.sin(B.t * 0.45) * 0.4;
    from([0, 0, B.z], B.z, 0, 0.2, bossDraw);
  } else bossDraw();
  G.boss = null;
}


/* the live models need WebGL; without it the cards show their still pictures */
const stage = makeStage(),
  S3: Record<string, Scene3> = stage ? scenes(stage) : {};
if (stage) crisp(stage);
const stillUrl = (file: string) => `${import.meta.env.BASE_URL}enemies/${file}-3d.webp`;
const showStill = (img: HTMLImageElement, file: string) => (img.src = stillUrl(file));

interface Card {
  el: HTMLElement;
  canvas: HTMLCanvasElement;
  img: HTMLImageElement;
  draw: Draw;
  draw3?: Scene3;
  /** the still picture's file name */
  file: () => string;
  wide: boolean;
  name: string;
  visible: boolean;
}
const cards: Card[] = [];
for (const el of document.querySelectorAll<HTMLElement>('.card')) {
  const canvas = el.querySelector('canvas')!,
    img = el.querySelector<HTMLImageElement>('img.still')!,
    id = el.dataset.id,
    kind = el.dataset.boss as BossKind | undefined,
    name = el.querySelector('h3')!.textContent!.trim();
  let draw: Draw,
    file = () => stillName(id!);
  if (kind) {
    const c: BossCard = { kind, loop: 0, open: false, reach: false, b: makeBoss(kind, 0) },
      v = el.querySelector<HTMLSelectElement>('.var')!,
      o = el.querySelector<HTMLInputElement>('.open'),
      r = el.querySelector<HTMLInputElement>('.reach');
    /* the still picture follows the version and pose controls too */
    file = () => stillName(kind, c.loop, c.open, c.reach);
    const base = img.alt,
      still = () => {
        showStill(img, file());
        canvas.style.backgroundImage = `url("${img.src}")`;
        const extra = [
          v.selectedOptions[0].text,
          c.open && o?.closest('label')!.textContent!.trim().toLowerCase(),
          c.reach && r?.closest('label')!.textContent!.trim().toLowerCase(),
        ].filter(Boolean);
        img.alt = c.loop || c.open || c.reach ? `${base} Shown: ${extra.join(', ')}.` : base;
        paint();
      };
    v.addEventListener('change', () => ((c.loop = +v.value), still()));
    o?.addEventListener('change', () => ((c.open = !!o.checked), still()));
    r?.addEventListener('change', () => ((c.reach = !!r.checked), still()));
    draw = (t) => drawBoss(c, t);
  } else draw = ENEMY[id!];
  const card: Card = {
    el,
    canvas,
    img,
    draw,
    /* the original enemies have hand-built models; the new ones and every boss are rebuilt from the 2D shapes */
    draw3: id && S3[id] ? S3[id] : stage ? recordedScene(stage, draw) : undefined,
    file,
    wide: el.classList.contains('wide'),
    name,
    visible: true,
  };
  cards.push(card);
  el.querySelector('.save')!.addEventListener('click', () => save(card));
}

/** draw a card's picture into its own canvas at the screen's resolution */
function paintCard(c: Card) {
  const box = c.canvas.getBoundingClientRect();
  if (!box.width) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1),
    pw = Math.round(box.width * dpr),
    ph = Math.round(box.height * dpr);
  if (c.canvas.width !== pw || c.canvas.height !== ph) {
    c.canvas.width = pw;
    c.canvas.height = ph;
  }
  if (!c.draw3 || !stage) return;
  const to = c.canvas.getContext('2d')!;
  /* (the browser can take the 3D away for a while, with a lot of tabs open: the still picture behind shows till it's back) */
  if (stage.renderer.getContext().isContextLost()) return to.clearRect(0, 0, pw, ph);
  render3(c, pw, ph);
  to.drawImage(stage.renderer.domElement, 0, 0, pw, ph);
}
function render3(c: Card, w: number, h: number) {
  stage!.size(w, h, c.wide ? FOV_WIDE : FOV_SQUARE);
  c.draw3!(clock, hitFx);
  stage!.render();
}
function paint() {
  for (const c of cards) if (c.visible) paintCard(c);
}
/** the cards on screen in turn, as many as there's time for, so a slow computer still scrolls smoothly */
let turn = 0;
function paintSome() {
  const on = cards.filter((c) => c.visible),
    t0 = performance.now();
  for (let i = 0; i < on.length && (!i || performance.now() - t0 < 14); i++) paintCard(on[turn++ % on.length]);
}

/** export a 2048-pixel picture on pure black (the worm card exports wide) */
function save(c: Card) {
  if (!c.draw3 || !stage) return;
  const h = 2048,
    w = c.wide ? Math.round((h * 0.9 * W) / (0.6 * H)) : h;
  render3(c, w, h);
  stage.renderer.domElement.toBlob((blob) => download(blob, c.name), 'image/png');
  paint();
}
function download(blob: Blob | null, name: string) {
  if (!blob) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `vector-run-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* only animate the cards on screen */
const io = new IntersectionObserver((es) => {
  for (const e of es) {
    const c = cards.find((k) => k.el === e.target);
    if (!c) continue;
    c.visible = e.isIntersecting;
    if (!c.visible) continue;
    /* (its still picture is behind it until it's drawn, and it's drawn even while the turning is paused) */
    c.canvas.style.backgroundImage = `url("${stillUrl(c.file())}")`;
    if (!playing) paintCard(c);
  }
}, { rootMargin: '300px 0px' });
for (const c of cards) {
  c.visible = false;
  io.observe(c.el);
}

/* controls: play and pause, the pose slider and the hit flash */
const play = document.querySelector<HTMLButtonElement>('#play')!,
  pose = document.querySelector<HTMLInputElement>('#pose')!,
  hit = document.querySelector<HTMLInputElement>('#hitfx')!;
const setPlay = (p: boolean) => {
  playing = p;
  play.setAttribute('aria-pressed', String(p));
  play.textContent = p ? 'Pause turning' : 'Start turning';
};
setPlay(playing);
play.addEventListener('click', () => setPlay(!playing));
pose.addEventListener('input', () => {
  /* moving the slider takes over from the animation */
  if (playing) setPlay(false);
  clock = +pose.value / 100;
  paint();
});
hit.addEventListener('change', () => {
  hitFx = hit.checked;
  paint();
});

/* still pictures instead of the live canvases: the default with reduced motion, and remembered */
const stillsBox = document.querySelector<HTMLInputElement>('#stills')!,
  liveOnly = [play, pose, hit];
let stills = calm;
try {
  const v = localStorage.getItem('vector-run-bestiary-stills');
  if (v != null) stills = v === '1';
} catch {
  /* storage blocked */
}
const setStills = (v: boolean) => {
  stills = v;
  stillsBox.checked = v;
  for (const c of cards) {
    c.img.hidden = !v;
    c.canvas.hidden = v;
  }
  for (const el of liveOnly) el.disabled = v;
  setPlay(!v && !calm);
  paint();
};
stillsBox.addEventListener('change', () => {
  setStills(stillsBox.checked);
  try {
    localStorage.setItem('vector-run-bestiary-stills', stillsBox.checked ? '1' : '0');
  } catch {
    /* storage blocked */
  }
});
setStills(stills || !stage);
if (!stage) {
  /* (no WebGL: stills are all there is) */
  stillsBox.disabled = true;
  document.querySelector('#stills-help')!.textContent = "This browser can't show the live 3D models, so you're seeing still pictures.";
  for (const b of document.querySelectorAll<HTMLButtonElement>('.save')) b.disabled = true;
}

/* the big 3D viewer, and a way to it from every card */
startHangar(makeBoss, ENEMY, Object.fromEntries(Object.entries(FRIEND).map(([id, f]) => [id, f[3]])));

/* keep the sector table in step with the boss data */
const rows = document.querySelectorAll<HTMLTableRowElement>('#sectors tr');
rows.forEach((tr, i) => {
  const n = i + 1,
    kind = BORDER[(n - 1) % BORDER.length],
    def = BDEF[kind];
  const [each, core] = bossHits(kind, n);
  tr.cells[4].textContent = def.hard ? `24 joints × ${Math.round(each * def.hard(0))}, 6 × ${Math.round(each * def.hard(9))}, 2 × ${Math.round(each * def.hard(14))}` : `${armsOf(kind, bossLoop(n))} × ${each}`;
  tr.cells[5].textContent = String(core);
});

let last = performance.now(),
  acc = 0;
function tick(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (playing) {
    clock = (clock + dt) % 6283.2;
    acc += dt;
    pose.value = String(Math.round((clock * 100) % 628));
    /* about 30 frames a second is plenty and keeps a page full of bloomed canvases light */
    if (acc >= 1 / 30) {
      acc = 0;
      paintSome();
    }
  }
  requestAnimationFrame(tick);
}
new ResizeObserver(paint).observe(document.body);
requestAnimationFrame((t) => {
  last = t;
  paint();
  tick(t);
});

/* ---------- still pictures ----------
   `npm run stills` opens this page as bestiary.html?stills in headless Chrome (dev server only) and saves
   what this writes into #stills-out as public/enemies/*.webp: every enemy, and every boss in each version
   and pose its card offers, drawn at the same fixed pose. */
function renderStills() {
  const out: Record<string, string> = {};
  /* 720 pixels tall: sharp at twice the card size */
  const shot3 = (name: string, wide: boolean, scene: Scene3) => {
    if (!stage) return;
    const h = 720,
      w = wide ? Math.round((h * 0.9 * W) / (0.6 * H)) : h;
    stage.size(w, h, wide ? FOV_WIDE : FOV_SQUARE);
    scene(STILL_T, false);
    stage.render();
    out[name + '-3d'] = stage.renderer.domElement.toDataURL('image/webp', 0.9);
  };
  hitFx = false;
  for (const id of Object.keys(ENEMY)) {
    shot3(stillName(id), WIDE.has(id), S3[id] ?? recordedScene(stage!, ENEMY[id]));
  }
  for (const kind of BORDER)
    for (const loop of [0, 1, 2])
      for (const open of [false, true])
        for (const reach of [false]) {
          const c: BossCard = { kind, loop, open, reach, b: makeBoss(kind, loop) };
          if (stage)
            shot3(
              stillName(kind, loop, open, reach),
              false,
              recordedScene(stage, (t) => drawBoss(c, t)),
            );
        }
  if (!stage) out.error = 'no WebGL';
  const pre = document.createElement('pre');
  pre.id = 'stills-out';
  pre.textContent = JSON.stringify(out);
  document.body.append(pre);
}
if (import.meta.env.DEV && new URLSearchParams(location.search).has('stills')) renderStills();
