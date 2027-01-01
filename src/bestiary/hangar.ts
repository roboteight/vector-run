/* The model viewer: any boss, enemy or civilian. One boss at a time in the middle of a neon floor (or over it, or over water), with its versions, conditions
   and attacks on a panel to the left, after Chris's own mockups. The game's drawing code makes every frame, so what's here is what's
   in play; this only poses the boss (see fights.ts), flies its shots and turns the camera. The others just drive, fly or
   hover (see their cards' pictures in main.ts, and render/civ.ts). */
import { rename, tips } from '../ui/tip';
import { picker } from '../ui/picker';
import { XENO } from '../render/xenoCraft';
import * as THREE from 'three';
import { CRAFT_R, drawCraft } from '../render/craft';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { batch, crisp, softDot } from './batch';
import { NEAR } from '../config';
import { BDEF, BORDER, bLocal, bWorld, levAim, look, milShot } from '../game/bossShape';
import { bossDraw } from '../render/boss';
import { drawHull, drawSplit } from '../render/bossHydra';
import { clip, cs, setCam, wsOf } from '../render/camera';
import { polyPart, rec, startRecording, stopRecording, type Part } from '../render/record';
import { makeStage, type Stage } from '../render3d/stage';
import { S as PS, shade } from '../settings';
import { G } from '../state';
import type { AirFight, Boss, BossKind, V3 } from '../types';
import { airSize, tailNumber } from '../game/civShape';
import { CIVS, civCol, drawCiv, FLYERS } from '../render/civ';
import { boatAtSea, drawBoat, BOATS, CIV_BOATS, OUR_BOATS, type BoatKind } from '../render/boats';
import { Solid } from '../render/solid';
import { swell } from '../game/swell';
import { scenes } from './three';
import { able, allAtOnce, FIGHTS, type Attack, type How, type Show } from './fights';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
type Set3 = 'boss' | 'enemy' | 'friend' | 'civ';
/** a unit that isn't a boss: its name, how it's drawn, and whether it flies. solid3: it's a hand-built model, not a drawing */
interface Unit {
  id: string;
  name: string;
  air: boolean;
  col: string;
  draw: (t: number, col: string) => void;
  solid3?: number;
  /** it's afloat: which boat it is, on water with waves in it */
  boat?: BoatKind;
}
const ON_LAND = ['jeep', 'apc', 'tank', 'heavy', 'truck', 'hound', 'train', 'sandtrain', 'fort'];
/** the ones on wheels, tracks or legs */
const ROAD = ['jeep', 'apc', 'tank', 'heavy', 'truck', 'hound', 'sledge', 'gjeep', 'gtank', 'gapc', 'gtruck'];
/** units drawn standing on the floor already, whatever of them is under it */
const sits = (id: string) => id in XENO && !XENO[id].air;
/** where the boss stands, down the track */
const BZ = 600,
  FOV = 46,
  VERSIONS = ['Base', 'Prime', 'Omega'],
  IDLE: Attack = { name: 'Idle', T: 1e9 };

interface Shot {
  p: V3;
  to: V3;
  how: How;
  arc: number;
  T: number;
  t: number;
  big: number;
}

/** hand over a picture as a file */
function download(blob: Blob | null, name: string) {
  if (!blob) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `vector-run-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
/** how fast the auto-orbit goes round, and every card with it */
export const ORBIT = 0.35;
/** a palette on something drawn in its own colours: whatever is near its main colour takes the new hue, and its steel, lamps and glass keep theirs */
const hues = new Map<string, string>();
function recolour(parts: Part[], own: string, to: string) {
  const o = { h: 0, s: 0, l: 0 },
    c = new THREE.Color(),
    h0 = c.set(own).getHSL(o).h,
    n = c.set(to).getHSL({ h: 0, s: 0, l: 0 }).h,
    turn = (x: string) => {
      const k = own + to + x;
      let y = hues.get(k);
      if (y == null) {
        if (hues.size > 6000) hues.clear();
        c.set(x).getHSL(o);
        const d = Math.abs(o.h - h0);
        hues.set(k, (y = o.s > 0.22 && Math.min(d, 1 - d) < 0.09 ? '#' + c.setHSL(n, o.s, o.l).getHexString() : x));
      }
      return y;
    };
  for (const p of parts) {
    p.col = turn(p.col);
    if (p.fill) p.fill = turn(p.fill);
  }
}
/** the big viewer is drawing: its own camera is set, so nothing drawn in it may bring another */
export const viewing = { on: false };

export function startHangar(makeBoss: (k: BossKind, loop: number) => Boss, enemies: Record<string, (t: number) => void>, friends: Record<string, (t: number) => void>) {
  const box = $('viewer'),
    bay = $('bay'),
    canvas = $<HTMLCanvasElement>('hg-cv'),
    stage = makeStage(canvas);
  /* (without WebGL the cards below still show every boss) */
  if (!stage) return;
  box.hidden = false;
  crisp(stage);

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches,
    mats = new Map<number, LineMaterial>(),
    face = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 }),
    dots = softDot(),
    spare: THREE.SpriteMaterial[] = [];
  PS.calm = calm;

  /* everything else to look at */
  const cards = new Map([...document.querySelectorAll<HTMLElement>('.card[data-id]')].map((c) => [c.dataset.id!, c])),
    LISTS: Record<Exclude<Set3, 'boss'>, Unit[]> = {
      friend: [...cards].filter(([, c]) => c.dataset.side).map(([id, c]) => ({
        id,
        name: c.querySelector('h3')!.textContent!.trim(),
        air: !['sledge', 'gjeep', 'gtank', 'gapc', 'gtruck'].includes(id),
        col: '#2ee8ff',
        /* (built round z 60: carried out to where everything here stands) */
        draw: friends[id],
      })),
      enemy: [...cards].filter(([, c]) => !c.dataset.side).map(([id, c]) => ({
        id,
        name: c.querySelector('h3')!.textContent!.trim(),
        air: !ON_LAND.includes(id) && !sits(id),
        col: c.style.getPropertyValue('--c').trim() || '#2ee8ff',
        draw: enemies[id],
        /* (plasma is a hand-built model, this far across) */
        solid3: ({ bul: 2.2 } as Record<string, number>)[id],
      })),
      civ: [...CIVS.map(([id, name]): Unit => ({
        id,
        name,
        air: FLYERS.includes(id) || id === 'hover' || id === 'hoverpod',
        col: civCol(id) ?? '#58c8ff',
        draw(t, col) {
          const k = airSize(id),
            /* (facing you, like everything else here: they're built facing down the track) */
            m = new Solid((p) => [-p[0] * k, p[1] * k, BZ - p[2] * k]);
          drawCiv(m, id, col, 2, t * 9, t, regs.get(id));
          m.paint();
        },
      })), ...CIV_BOATS.map((id): Unit => ({ id, name: BOATS[id].name, air: false, col: BOATS[id].col, draw() {} }))],
    },
    /* (each aircraft's tail number: a new one every time you open it) */
    regs = new Map<string, string>(),
    /* the hand-built models live in the world: this carries them into the camera's space */
    world = new THREE.Group(),
    models = scenes({ root: world } as unknown as Stage);
  world.matrixAutoUpdate = false;
  for (const [g, side] of [['civ', 'civ'], ['enemy', 'foe'], ['friend', 'ours']] as const)
    for (const u of LISTS[g]) {
      const k = OUR_BOATS[u.id] ?? (u.id in BOATS ? (u.id as BoatKind) : null);
      if (!k) continue;
      if (side === 'ours') u.col = '#8fd4ff';
      Object.assign(u, { boat: k, draw: (t: number, col: string) => boatAtSea(k, col, 2, t, side, (p) => [-p[0], p[1], BZ - p[2]], (x, z) => water(-x - X0, BZ - z - Z0)) });
    }
  let set: Set3 = 'boss',
    unit: Unit | null = null,
    /** where the middle of the floor is */
    Z0 = BZ,
    X0 = 0;

  let kind: BossKind = 'bastion',
    loop = 0,
    st = 0,
    atk: Attack = IDLE,
    pal = '',
    playing = !calm,
    seen = false,
    last: ReturnType<typeof batch> | null = null,
    shots: Shot[] = [],
    booms: { p: V3; t: number; big: number }[] = [],
    was = 0,
    /** how far the floor has slid, across and away, as you look at it */
    drift = [0, 0],
    /** the left edge of the boss, whether your craft is parked beside it, and whether the camera is on your craft */
    edge = 0,
    beside = true,
    close = false;
  /* the camera: round it, over it, and how near */
  const eye = { yaw: 0.6, tilt: 0.2, zoom: 1 };
  /** where its middle is, how far it reaches, and how high it rides */
  let mid: V3 = [0, 0, Z0],
    R = 60,
    rise = 0;

  const f = () => FIGHTS[kind],
    state = () => f().states[st];
  const show: Show = {
    b: null!,
    a: 0,
    t: 0,
    dt: 0,
    at: [0, 0, 0],
    ground: 0,
    gait: 0,
    walk: 1,
    slide: 0,
    when: (at) => was < at && show.a >= at,
    fire(i, k, sp = 0) {
      const g = show.b.segs[i];
      if (i >= 0 && (!g || g.gone || g.hide)) return;
      const m = milShot(show.b, i, k);
      if (g) {
        g.mf = 0.09;
        g.mk = k;
        g.lock = show.b.t + 0.5;
        if (g.chm != null || (kind === 'bastion' && (i === 1 || i === 2))) g.chm = (g.chm ?? 0) + 1;
      }
      show.shot(m.p, m.how, { arc: m.arc, T: m.T, sp });
    },
    shot(from, how, o = {}) {
      const p = o.world ? from : bWorld(from[0], from[1], from[2], 0),
        t = show.at,
        d = Math.hypot(t[0] - p[0], t[2] - p[2]) || 1,
        sp = o.sp ?? 0,
        /* to one side of the target, as you'd see it from there */
        to: V3 = [t[0] + ((t[2] - p[2]) / d) * -sp, t[1], t[2] + ((t[0] - p[0]) / d) * sp];
      shots.push({ p, to, how, arc: o.arc ?? 0, T: o.T ?? (how === 'rail' ? 0.4 : how === 'missile' ? 1.3 : 0.85), t: 0, big: o.big ?? 1 });
    },
  };

  /** how big the waves are beside this one, and how high they stand at a place across and along from the middle of the floor. The water slides by with it,
      and turns with the model, like the floor */
  const waves = () => Math.max(0.35, R / 15),
    water = (x: number, z: number, s = waves()) => {
      const c = Math.cos(eye.yaw),
        n = Math.sin(eye.yaw);
      return swell(x * c - z * n - drift[0], x * n + z * c - drift[1], show.t, s, PS.calm);
    };

  /** put a fresh one on the floor, in the version and condition chosen */
  function build() {
    const b = (show.b = makeBoss(kind, loop)),
      gone = state().gone ?? [];
    for (const g of b.segs) if (gone.includes(g.i)) g.gone = 1;
    b.open = state().open ? 1 : 0;
    shots = [];
    booms = [];
    show.a = was = 0;
  }
  /** how big it is, and how high it should ride: from its own drawing, standing whole */
  function measure() {
    if (unit) return size(unit);
    Z0 = BZ;
    X0 = 0;
    const keep = [st, atk, show.t] as const;
    st = 0;
    atk = IDLE;
    show.t = 0;
    build();
    rise = (f().high ?? 0) * show.b.S;
    pose(0);
    setCam({ x: 0, y: rise, z: 0, cy: 1, sy: 0, cp: 1, sp: 0, yaw: 0, pitch: 0 });
    const lo: V3 = [1e9, 1e9, 1e9],
      hi: V3 = [-1e9, -1e9, -1e9];
    for (const p of record(() => bossDraw()))
      for (const v of p.v) {
        const w = wsOf(v);
        for (let i = 0; i < 3; i++) {
          lo[i] = Math.min(lo[i], w[i]);
          hi[i] = Math.max(hi[i], w[i]);
        }
      }
    R = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2;
    edge = lo[0];
    /* (a vehicle's weight settles it into the floor a little) */
    if (f().high == null) rise = -lo[1] + (f().air ? R * 0.3 : -R * 0.012);
    const up = f().high == null ? rise : 0;
    mid = [0, (lo[1] + hi[1]) / 2 + up, Z0];
    [st, atk, show.t] = keep;
    build();
  }
  function size(u: Unit) {
    show.ground = 0;
    show.t = 0.6;
    let lo: V3 = [1e9, 1e9, 1e9],
      hi: V3 = [-1e9, -1e9, -1e9];
    if (u.solid3) {
      world.removeFromParent();
      world.matrix.identity();
      models[u.id](show.t, false);
      world.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(world);
      lo = b.min.toArray();
      hi = b.max.toArray();
    } else {
      /* (from far enough back that all of a train is in front of you) */
      setCam({ x: 0, y: 0, z: u.id.endsWith('train') ? -140 : 0, cy: 1, sy: 0, cp: 1, sp: 0, yaw: 0, pitch: 0 });
      /* (a boat's measured without its wake, which trails a long way behind) */
      const b = u.boat;
      for (const p of record(() => (b ? drawBoat(new Solid((q) => [-q[0], q[1], BZ - q[2]]), b, u.col, 0, 0, 'civ', new Solid(() => [0, 0, BZ])) : u.draw(show.t, u.col))))
        for (const v of p.v) {
          const w = wsOf(v);
          for (let i = 0; i < 3; i++) {
            lo[i] = Math.min(lo[i], w[i]);
            hi[i] = Math.max(hi[i], w[i]);
          }
        }
    }
    R = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2;
    edge = lo[0];
    mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    X0 = mid[0];
    Z0 = mid[2];
    /* (a hover car flies as high as your craft beside it) */
    if (u.boat) {
      /* (its waterline stays where it is, whatever is under it) */
      mid[1] = hi[1] / 2;
      show.ground = 0;
    } else if (sits(u.id)) {
      show.ground = 0;
      mid[1] = hi[1] / 2;
    } else show.ground = lo[1] - (u.id.startsWith('hover') ? 5 : u.air ? R * 0.45 : 0);
  }
  /** (a bit of drawing, recorded as shapes in the camera's space) */
  function record(draw: () => void): Part[] {
    const b = show.b,
      was = { boss: G.boss, af: G.af, z: G.z, en: G.en, bul: G.bul, c: look.col, k: look.core };
    G.boss = unit ? null : b;
    G.af = unit ? null : air();
    G.z = unit ? 0 : Z0 - 200;
    G.en = [];
    G.bul = [];
    look.col = pal || (unit?.col ?? b.def.col);
    look.core = b?.def.core ?? '#ffffff';
    rec.full = viewing.on = true;
    startRecording();
    try {
      draw();
    } finally {
      viewing.on = false;
      const p = stopRecording();
      rec.full = false;
      Object.assign(G, { boss: was.boss, af: was.af, z: was.z, en: was.en, bul: was.bul });
      look.col = was.c;
      look.core = was.k;
      return p;
    }
  }
  const air = () =>
    ({ bs: 'ring', sea: !!f().sea, ph: 'fight', t: 9, ground: show.ground, floor: 0, ceil: 999, c: [0, 0, Z0], R: 300, p: show.at, yaw: 0, pitch: 0, bank: 0, allies: [] }) as unknown as AirFight;

  /** move everything on by dt: its condition, its attack, its feet, its guns and its shots */
  function pose(dt: number) {
    if (unit) {
      show.t += dt;
      if (unit.boat) slip(dt * Math.min(BOATS[unit.boat].v, R * 1.6));
      /* (whatever drives or runs has the floor going by under it; the Buzz Hound's keeps pace with its paws) */
      else if ((set === 'civ' && !unit.air) || ROAD.includes(unit.id)) slip(dt * (unit.id === 'hound' ? 11.5 : 9));
      return;
    }
    const b = show.b,
      F = f(),
      keep = { boss: G.boss, af: G.af, z: G.z };
    show.dt = dt;
    show.t += dt;
    b.t += dt;
    b.rot += dt * 0.35;
    b.rot2 -= dt * 0.5;
    was = show.a;
    show.a += dt;
    if (show.a >= atk.T) {
      show.a -= atk.T;
      was = -1;
    }
    /* it walks while it has nothing better to do */
    const going = atk === IDLE && !state().tag;
    show.walk += ((going ? 1 : 0) - show.walk) * (dt ? Math.min(1, dt * 4) : 0);
    Object.assign(b, { ox: 0, z: Z0, pitch: 0, roll: 0, sag: 0, yaw: 0, hgt: undefined, ram: undefined, lz: undefined });
    const far = Math.max(120, R * 1.7);
    show.at = [Math.sin(show.t * 0.55) * far * 0.22, mid[1] * 0.92 + Math.sin(show.t * 0.8) * 5, Z0 - far];
    G.boss = b;
    G.af = air();
    G.z = Z0 - 200;
    const bob = F.air && !calm ? Math.sin(show.t * 0.9) * R * 0.015 : 0,
      seat = () => (b.oy = (b.hgt != null ? b.hgt * b.S : rise) + (b.hgt != null ? 0 : bob));
    state().pose?.(show);
    seat();
    F.live?.(show);
    atk.pose?.(show);
    seat();
    F.feet?.(show);
    show.gait = (show.gait + (dt / 1.7) * show.walk) % 1;
    slip(show.slide * show.walk * dt);
    G.af!.p = show.at;
    /* its guns turn to follow the target */
    const q = bLocal(show.at);
    for (const g of b.segs) {
      g.mf = Math.max(0, (g.mf ?? 0) - dt);
      const arc = !g.gone && F.arc?.(b, g.i);
      if (!arc) continue;
      const p = b.def.pos!(g.i, b),
        want = arc[0] + clamp(wrap(levAim(b, p) - arc[0]), -arc[1], arc[1]),
        e = dt ? Math.min(1, dt * 7) : 1,
        lob = milShot(b, g.i, 0).arc ?? 0,
        tip = F.tips && !(kind === 'widow' && (g.i < 8 || (g.i > 9 && g.i < 13))),
        el = tip ? ((g.lock ?? 0) > b.t ? 1 : 0.15) : lob > 10 ? 0.8 : clamp(Math.atan2(q[1] - p[1], Math.hypot(q[0] - p[0], q[2] - p[2])), -0.6, 0.6) + (lob > 3 ? 0.15 : 0);
      g.yw = (g.yw ?? want) + wrap(want - (g.yw ?? want)) * e;
      g.el = (g.el ?? el) + (el - (g.el ?? el)) * e;
    }
    /* and fire, each in its turn */
    for (const w of atk.w ?? []) {
      let n = 0;
      for (const i of w.i) {
        if (!b.segs[i] || b.segs[i].gone || b.segs[i].hide) continue;
        for (let k = 0; k < w.n; k++)
          if (show.when((w.at ?? 0) + n * (w.gap ?? 0) + k * w.every)) show.fire(i, k, w.n > 1 ? (k / (w.n - 1) - 0.5) * 2 * (w.sweep ?? 0) : 0);
        n++;
      }
    }
    for (const s of shots) {
      s.t += dt;
      if (s.t >= s.T && s.how !== 'rail') booms.push({ p: s.to, t: 0, big: s.big * (s.how === 'tracer' ? 0.35 : 1) });
    }
    shots = shots.filter((s) => s.t < s.T);
    for (const x of booms) x.t += dt;
    booms = booms.filter((x) => x.t < 0.45);
    Object.assign(G, keep);
  }

  /** a line in the world */
  const line = (pts: V3[], col: string, lw: number) => {
    for (let i = 1; i < pts.length; i++) {
      let a = cs(...pts[i - 1]),
        c = cs(...pts[i]);
      if (a[2] < NEAR && c[2] < NEAR) continue;
      if (a[2] < NEAR) a = clip(a, c);
      else if (c[2] < NEAR) c = clip(c, a);
      rec.parts.push(polyPart([a, c], col, lw, { k: -1 }));
    }
  };
  const glow = (p: V3, r: number, col: string) => {
    const c = cs(...p);
    if (c[2] > NEAR) rec.parts.push({ v: [], e: [], col, lw: 0, solid: false, core: { at: c, r } });
  };
  const ring = (c: V3, r: number, n = 48): V3[] => Array.from({ length: n + 1 }, (_, i) => [c[0] + Math.cos((i / n) * 6.2832) * r, c[1], c[2] + Math.sin((i / n) * 6.2832) * r]);

  /** where your craft is parked: level with the boss, off its right wing tip, at the same scale */
  const you = (): V3 => [edge - (unit ? 9 : 13), unit?.id.startsWith('hover') ? mid[1] : show.ground + Math.max(unit ? 3.5 : 8, (mid[1] - show.ground) * 0.6), Z0];
  /** slide the floor along under it, whichever way it's turned */
  const slip = (d: number) => {
    drift[0] -= Math.sin(eye.yaw) * d;
    drift[1] += Math.cos(eye.yaw) * d;
  };
  /** the floor it stands on, or the water under it, sliding by as it walks. It keeps still as you turn the model: only the model turns */
  function floor() {
    if (unit?.boat) return ocean();
    const cell = R / 4,
      N = 24,
      y = show.ground,
      base = !unit && f().sea ? '#1f8fb8' : look.col,
      [na, nc] = drift.map((d) => Math.floor(d / cell)),
      oa = drift[0] - na * cell,
      off = drift[1] - nc * cell,
      ca = Math.cos(eye.yaw),
      sa = Math.sin(eye.yaw),
      at = (a: number, c: number): V3 => [X0 + a * ca + c * sa, y, Z0 - a * sa + c * ca];
    /* (solid, so whatever stands on it is seen to: only just darker than the space round it) */
    if (unit || !f().sea) {
      const far = R * 5,
        d = y - R * 0.004,
        v = ([[-far, -far], [far, -far], [far, far], [-far, far]] as const).map(([a, c]) => [X0 + a, d, Z0 + c] as V3);
      rec.parts.push({ v: v.map((q) => cs(...q)), e: [], col: base, lw: 0, solid: false, faces: [[0, 1, 2, 3]], fill: '#000000' });
    }
    for (let i = -N; i <= N; i++) {
      const x = i * cell + oa;
      for (let j = -N; j < N; j++) {
        /* (fading out into the dark) */
        const z = j * cell + off,
          k1 = 1 - Math.hypot(x, z + cell / 2) / (N * cell),
          k2 = 1 - Math.hypot(z, x + cell / 2) / (N * cell),
          h = (i - na) % 6 === 0 ? 0.42 : 0.22;
        if (k1 > 0.03) line([at(x, z), at(x, z + cell)], shade(base, h * k1), 0.5);
        if (k2 > 0.03 && i < N) line([at(x, z), at(x + cell, z)], shade(base, 0.22 * k2), 0.5);
      }
    }
    line(ring([X0, y + R * 0.002, Z0], R * 0.75), shade(base, 0.7), 1);
  }
  /** open water, rising and falling: solid, so hulls sit in it, with the crests brighter than the troughs and foam breaking along the highest */
  function ocean() {
    const cell = R / 5,
      N = 28,
      s = waves(),
      top = Math.pow(s, 0.6) * (PS.calm ? 0.45 : 1),
      [na, nc] = drift.map((d) => Math.floor(d / cell)),
      oa = drift[0] - na * cell,
      oc = drift[1] - nc * cell,
      ca = Math.cos(eye.yaw),
      sa = Math.sin(eye.yaw),
      W1 = N * 2 + 1,
      P: V3[] = [],
      H: number[] = [];
    for (let i = -N; i <= N; i++)
      for (let j = -N; j <= N; j++) {
        const a = i * cell + oa,
          c = j * cell + oc,
          h = swell(a - drift[0], c - drift[1], show.t, s, PS.calm);
        H.push(h / top);
        P.push(cs(X0 + a * ca + c * sa, h, Z0 - a * sa + c * ca));
      }
    const at = (i: number, j: number) => i * W1 + j,
      dark: number[][] = [];
    for (let i = 0; i < W1; i++)
      for (let j = 0; j < W1; j++) {
        const q = at(i, j),
          k = 1 - Math.hypot(i - N, j - N) / N;
        if (k <= 0.02) continue;
        const seg = (e: number, kk: number) => {
          if (P[q][2] < NEAR || P[e][2] < NEAR) return;
          const h = (H[q] + H[e]) / 2,
            lift = clamp(0.5 + h * 0.62, 0, 1),
            fade = Math.min(1, k * 1.6);
          rec.parts.push(polyPart([P[q], P[e]], h > 0.62 && kk === 1 ? shade('#bfeeff', 0.7 * fade) : shade('#1fa2d8', (0.16 + lift * 0.62) * fade * kk), h > 0.62 && kk === 1 ? 1 : 0.5, { k: -1 }));
        };
        /* (crests run across; the lines along are fainter) */
        if (i < W1 - 1) seg(at(i + 1, j), 1);
        if (j < W1 - 1) seg(at(i, j + 1), 0.55);
        if (i < W1 - 1 && j < W1 - 1) {
          const f = [q, at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
          if (f.every((e) => P[e][2] > NEAR)) dark.push(f);
        }
      }
    rec.parts.push({ v: P, e: [], col: '#1fa2d8', lw: 0, solid: false, faces: dark, fill: '#02111c' });
  }
  /** where its wheels, treads or feet meet the floor: bright marks, so you can see its weight on it */
  function contact(from: number) {
    const y = show.ground,
      deep = R * 0.02,
      seen = new Set<string>();
    for (const p of rec.parts.slice(from)) {
      if (p.fill === '#050102') continue;
      for (let i = 0; i < p.e.length && seen.size < 260; i += 2) {
        const a = wsOf(p.v[p.e[i]]),
          b = wsOf(p.v[p.e[i + 1]]);
        if (a[1] > y + deep || b[1] > y + deep) continue;
        const k = [a[0], a[2], b[0], b[2]].map((q) => Math.round((q / R) * 60)).join();
        if (seen.has(k)) continue;
        seen.add(k);
        line([[a[0], y + R * 0.003, a[2]], [b[0], y + R * 0.003, b[2]]], shade(p.col, 0.9), 1.6);
      }
    }
  }
  function fly() {
    const at = (s: Shot, u: number): V3 => [s.p[0] + (s.to[0] - s.p[0]) * u, s.p[1] + (s.to[1] - s.p[1]) * u + Math.sin(u * Math.PI) * s.arc, s.p[2] + (s.to[2] - s.p[2]) * u],
      hot = show.b.def.core,
      z = R / 55;
    for (const s of shots) {
      const u = s.t / s.T,
        p = at(s, u);
      if (s.how === 'tracer') line([at(s, Math.max(0, u - 0.05)), p], '#ffd98a', 1.2);
      else if (s.how === 'ball') {
        glow(p, 1.7 * z, '#ff8a2a');
        line(ring(p, 1.5 * z, 10), '#ffc46b', 0.8);
      } else if (s.how === 'rail') {
        line([s.p, s.to], hot, 3.4 * (1 - u) + 0.3);
        glow(s.p, 5 * (1 - u) * z, hot);
      } else {
        /* a rocket: its body, its flame and the trail it leaves */
        const q = at(s, Math.max(0, u - 0.035 * s.big));
        line([q, p], '#e8f0ff', 2.4 * s.big);
        glow(q, 1.2 * s.big * z, '#ff9a4a');
        for (let k = 1; k < 7; k++) if (u - k * 0.035 > 0) line([at(s, u - k * 0.035), at(s, u - (k - 0.7) * 0.035)], shade('#ff9a4a', 0.7 - k * 0.09), 1);
      }
    }
    for (const x of booms) {
      const u = x.t / 0.45;
      glow(x.p, (1 - u) * 5 * x.big * z, '#ff9a4a');
      line(ring(x.p, (1 + u * 9) * x.big * z, 16), shade('#ffb35c', 1 - u), 0.8);
    }
    /* what it's shooting at: a small cyan marker, standing in for you */
    if (atk !== IDLE) {
      const [x, y, zz] = show.at,
        r = 3.4 * z;
      line([[x, y + r, zz], [x + r, y, zz], [x, y - r, zz], [x - r, y, zz], [x, y + r, zz]], '#2ee8ff', 1.2);
      line([[x, y, zz - r], [x, y, zz + r]], '#2ee8ff', 1.2);
    }
    if (kind === 'hydra' && state().tag === 'drones')
      for (let i = 0; i < 4; i++) {
        const a = show.t * 0.7 + i * 1.571,
          r = R * 0.95;
        (i % 2 ? drawSplit : drawHull)([Math.sin(a) * r, mid[1] + Math.sin(a * 2 + i) * R * 0.22, Z0 + Math.cos(a) * r], 0.4, show.t, false, a + Math.PI / 2, 0);
      }
  }

  /** draw it (pic: for a saved picture, the model alone on black, this many pixels square) */
  function paint(pic = 0) {
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    const dpr = pic ? pic / 460 : Math.min(2, devicePixelRatio || 1),
      w = pic || Math.round(r.width * dpr),
      h = pic || Math.round(r.height * dpr),
      withYou = beside && !pic,
      /* (it sits in the middle of what the panel leaves free) */
      free = pic || matchMedia('(max-width: 900px)').matches || body.hidden ? 0 : 344 * dpr,
      fit = Math.min(1, (w - free) / h),
      near = close && withYou,
      look0 = near ? you() : mid,
      reach = near ? CRAFT_R * 1.15 : withYou ? Math.max(R, X0 - you()[0] + CRAFT_R) : R,
      dist = ((reach * 1.02) / Math.tan(((FOV / 2) * Math.PI) / 180) / fit) * eye.zoom,
      cy = Math.cos(eye.yaw),
      sy = Math.sin(eye.yaw),
      cp = Math.cos(eye.tilt),
      sp = Math.sin(-eye.tilt),
      /* (never under the floor) */
      y = Math.max(show.ground + (unit?.boat ? Math.pow(waves(), 0.6) * 1.2 + R * 0.04 : Math.min(1.5, R * 0.05)), look0[1] - dist * sp);
    stage!.size(w, h, FOV);
    stage!.camera.far = 6000;
    stage!.camera.setViewOffset(w, h, -free / 2, 0, w, h);
    setCam({ x: look0[0] - dist * cp * sy, y, z: look0[2] - dist * cp * cy, cy, sy, cp, sp, yaw: eye.yaw, pitch: -eye.tilt });
    const parts = record(() => {
      if (!pic) floor();
      const from = rec.parts.length;
      if (!unit) bossDraw();
      else if (!unit.solid3) unit.draw(show.t, pal || unit.col);
      if (unit && pal && set !== 'civ') recolour(rec.parts.slice(from), unit.col, pal);
      if (!pic && (unit ? !unit.air && !unit.solid3 && !unit.boat : !f().air && !f().sea)) contact(from);
      if (withYou && unit?.id !== 'craft') drawCraft(you(), 0, show.t);
      if (!unit) fly();
    });
    const next = batch(parts, dpr, mats, face, dots, spare);
    for (const m of mats.values()) m.resolution.set(w, h);
    stage!.root.clear();
    stage!.root.add(next.g);
    if (unit?.solid3) {
      models[unit.id](show.t, false);
      const o = cs(0, 0, 0),
        ax = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as V3[]).map((a) => new THREE.Vector3(...cs(...a)).sub(new THREE.Vector3(...o)));
      world.matrix.makeBasis(ax[0], ax[1], ax[2]).setPosition(...o);
      world.matrixWorldNeedsUpdate = true;
      stage!.root.add(world);
    }
    stage!.render();
    last?.drop();
    last = next;
  }

  /* (testing: names every model that ignores the camera, so turning and zooming would only move the floor) */
  if (import.meta.env.DEV)
    (window as unknown as { __stuck: () => string[] }).__stuck = () => {
      const keep = [unit, kind] as const,
        out: string[] = [];
      /* (a drawing that brings its own camera leaves the viewer's moved) */
      const try2 = (id: string, draw: () => void) => {
        setCam({ x: -20, y: 6, z: -90, cy: Math.cos(0.08), sy: Math.sin(0.08), cp: 1, sp: 0, yaw: 0.08, pitch: 0 });
        const was = cs(3, 4, 50).join(),
          n = record(draw).length;
        if (cs(3, 4, 50).join() !== was) out.push(id);
        else if (!n) out.push(`${id} drew nothing`);
      };
      for (const l of Object.values(LISTS))
        for (const u of l) {
          unit = u;
          if (u.boat || u.solid3) continue;
          try2(u.id, () => u.draw(0.6, u.col));
        }
      unit = null;
      for (const k of BORDER) {
        kind = k;
        measure();
        try2(k, () => bossDraw());
      }
      [unit, kind] = keep;
      measure();
      return out;
    };

  /* ---------- the panel ---------- */
  const body = $('hg-body'),
    pick = $<HTMLSelectElement>('hg-boss'),
    playBtn = $('hg-play'),
    orbit = $<HTMLInputElement>('hg-orbit');
  /** the names in the group showing, from A to Z (from Chris; "The" doesn't count) */
  const az = (n: string) => n.replace(/^The /, '');
  const roll = (of = set): [string, string][] =>
    (of === 'boss' ? BORDER.map((k): [string, string] => [k, BDEF[k].name]) : LISTS[of].map((u): [string, string] => [u.id, u.name])).sort((a, b) => az(a[1]).localeCompare(az(b[1]), 'en', { numeric: true }));
  /** a set of keys: real radio buttons */
  function keys(id: string, names: string[], on: number, choose: (i: number) => void, off: (i: number) => boolean = () => false) {
    const at = $(id);
    at.replaceChildren(
      ...names.map((n, i) => {
        const l = document.createElement('label'),
          r = document.createElement('input');
        Object.assign(r, { type: 'radio', name: id, value: String(i), checked: i === on, disabled: off(i) });
        r.addEventListener('change', () => choose(i));
        const k = document.createElement('span');
        l.className = 'well';
        k.className = 'key';
        k.textContent = n;
        l.append(r, k);
        return l;
      }),
    );
  }
  const list = () => [IDLE, ...f().attacks, allAtOnce(f())];
  const label = () =>
    canvas.setAttribute(
      'aria-label',
      unit ? `3D model of the ${unit.name}, ${set === 'civ' ? 'a civilian' : set === 'friend' ? 'on your side' : 'an enemy'}.${beside ? (close ? ' The view is close up on your craft beside it.' : ' Your craft is beside it, at the same scale.') : ''}` : `3D model of the ${BDEF[kind].name}, ${VERSIONS[loop]} version. Condition: ${state().name}. ${atk === IDLE ? 'Idle.' : `Attack: ${atk.name}.`}${beside ? (close ? ' The view is close up on your craft, parked beside it.' : ' Your craft is beside it, to scale.') : ''}`,
    );
  function attacks() {
    const all = list();
    let n = Math.max(0, all.findIndex((a) => a.name === atk.name));
    if (n && !can(all[n])) n = 0;
    atk = all[n];
    keys('hg-attack', all.map((a) => a.name), n, (i) => begin(list()[i]), (i) => !can(all[i]));
    label();
  }
  const can = (a: Attack) => a === IDLE || able(state(), a, show.b);
  function begin(a: Attack) {
    if (unit) {
      label();
      return paint();
    }
    atk = a;
    show.a = was = 0;
    shots = [];
    /* (paused, it's shown part-way through, so there's something to see) */
    if (!playing && a !== IDLE) for (let i = 0; i < 48; i++) pose(1 / 30);
    label();
    paint();
  }
  function restate() {
    build();
    pose(0);
    attacks();
    begin(atk);
  }
  /** the address follows what you're looking at, so every unit has a link you can copy (not on arrival, before you've picked anything) */
  let linked = false;
  const link = (key: 'boss' | 'unit', id: string) => {
    if (!linked) return;
    const u = new URL(location.href);
    u.searchParams.delete('boss');
    u.searchParams.delete('unit');
    u.searchParams.set(key, id);
    history.replaceState(null, '', u);
  };
  /** show one of a group */
  function go(to: Set3, id: string) {
    if (set !== to || !pick.options.length) {
      set = to;
      pick.replaceChildren(...roll().map(([v, n]) => new Option(n, v)));
      picker(pick);
      /* (only bosses have versions, conditions and attacks; every other control works on everything) */
      for (const x of bay.querySelectorAll<HTMLElement>('[data-for=boss]')) x.hidden = to !== 'boss';
    }
    for (const r of document.querySelectorAll<HTMLInputElement>('[name=hg-set]')) r.checked = r.value === String(SETS.indexOf(to));
    if (to === 'boss') {
      unit = null;
      return choose(id as BossKind);
    }
    unit = LISTS[to].find((u) => u.id === id) ?? LISTS[to][0];
    if (to === 'civ' && unit.air) regs.set(unit.id, tailNumber());
    pick.value = unit.id;
    link('unit', unit.id);
    shots = [];
    booms = [];
    atk = IDLE;
    $('hg-name').textContent = unit.name;
    $('hg-aka').textContent = to === 'civ' ? 'Civilian' : to === 'friend' ? 'On your side' : 'Enemy';
    dyes(unit.col);
    pal = '';
    bay.style.setProperty('--a', unit.col);
    measure();
    label();
    paint();
  }
  function choose(k: BossKind) {
    kind = k;
    st = 0;
    atk = IDLE;
    pick.value = k;
    link('boss', k);
    const d = BDEF[k];
    $('hg-name').textContent = d.name;
    $('hg-aka').textContent = document.querySelector(`[data-boss="${k}"] .aka`)?.textContent ?? '';
    /* the palette: its own colour first */
    dyes(d.col);
    keys('hg-state', f().states.map((s) => s.name), 0, (i) => {
      st = i;
      restate();
    });
    dye('');
    remodel();
  }
  function dyes(own: string) {
    const cols: [string, string][] = [['Game colour', own], ['Crimson', '#ff2a55'], ['Cyan', '#00f0ff'], ['Violet', '#b026ff'], ['Amber', '#ffaa00']];
    $('hg-pal').replaceChildren(
      ...cols.map(([n, c], i) => {
        const l = document.createElement('label'),
          r = document.createElement('input');
        l.style.setProperty('--c', c);
        Object.assign(r, { type: 'radio', name: 'hg-pal', checked: !i });
        r.setAttribute('aria-label', n);
        r.dataset.tooltip = n;
        r.addEventListener('change', () => dye(i ? c : ''));
        l.append(r);
        return l;
      }),
    );
    tips(bay);
  }
  function remodel() {
    measure();
    pose(0);
    attacks();
    begin(atk);
  }
  function dye(c: string) {
    pal = c;
    bay.style.setProperty('--a', c || (unit?.col ?? BDEF[kind].col));
    if (show.b) paint();
  }
  keys('hg-vers', VERSIONS, 0, (i) => {
    loop = i;
    remodel();
  });
  const SETS: Set3[] = ['boss', 'enemy', 'friend', 'civ'];
  keys('hg-set', ['Bosses', 'Enemies', 'Friendly', 'Civilians'], 0, (i) => go(SETS[i], SETS[i] === 'boss' ? kind : roll(SETS[i])[0][0]));
  pick.addEventListener('change', () => go(set, pick.value));
  const turn = (d: number) => {
    const n = pick.options.length;
    go(set, pick.options[(pick.selectedIndex + d + n) % n].value);
  };
  $('hg-prev').addEventListener('click', () => turn(-1));
  $('hg-next').addEventListener('click', () => turn(1));
  const setPlay = (p: boolean) => {
    playing = p;
    playBtn.textContent = p ? 'Pause' : 'Play';
  };
  setPlay(playing);
  playBtn.addEventListener('click', () => setPlay(!playing));
  const craft = $<HTMLInputElement>('hg-craft'),
    nearBtn = $('hg-near'),
    aimCam = (on: boolean) => {
      close = on;
      nearBtn.textContent = on ? 'Back' : 'Focus';
      nearBtn.ariaLabel = on ? 'Back to the model' : 'Focus on your craft';
      eye.zoom = 1;
      label();
      paint();
    };
  craft.addEventListener('change', () => {
    beside = craft.checked;
    nearBtn.hidden = !beside;
    aimCam(false);
  });
  nearBtn.addEventListener('click', () => aimCam(!close));
  $('hg-hide').addEventListener('click', (e) => {
    body.hidden = !body.hidden;
    const t = e.currentTarget as HTMLElement;
    t.setAttribute('aria-expanded', String(!body.hidden));
    t.firstChild!.textContent = body.hidden ? 'Show' : 'Hide';
    paint();
  });

  /* ---------- turning the model: buttons, or drag it (it's the camera that goes round, and the floor goes with it) ---------- */
  const move = (yaw: number, tilt: number, zoom = 1) => {
    eye.yaw = wrap(eye.yaw + yaw);
    eye.tilt = clamp(eye.tilt + tilt, -0.35, 1.35);
    eye.zoom = clamp(eye.zoom * zoom, 0.2, 2.6);
    if (!playing) paint();
  };
  const CAM: Record<string, () => void> = {
    left: () => move(0.2, 0),
    right: () => move(-0.2, 0),
    up: () => move(0, 0.14),
    down: () => move(0, -0.14),
    in: () => move(0, 0, 0.85),
    out: () => move(0, 0, 1 / 0.85),
    reset() {
      Object.assign(eye, { yaw: 0.6, tilt: 0.2, zoom: 1 });
      paint();
    },
  };
  for (const b of bay.querySelectorAll<HTMLElement>('[data-cam]')) b.addEventListener('click', () => CAM[b.dataset.cam!]());
  const held = new Map<number, [number, number]>();
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    held.set(e.pointerId, [e.clientX, e.clientY]);
    canvas.classList.add('held');
  });
  canvas.addEventListener('pointermove', (e) => {
    /* (a real move over the model, not the page sliding under a still pointer) */
    if (e.movementX || e.movementY) over = true;
    const p = held.get(e.pointerId);
    if (!p) return;
    const gap = () => {
        const [a, b] = [...held.values()];
        return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
      },
      two = held.size === 2,
      g0 = two ? gap() : 1,
      dx = e.clientX - p[0],
      dy = e.clientY - p[1];
    held.set(e.pointerId, [e.clientX, e.clientY]);
    /* (two fingers pinch to zoom) */
    if (two) move(0, 0, g0 / gap());
    else move(dx * 0.008, dy * 0.006);
  });
  const drop = (e: PointerEvent) => {
    held.delete(e.pointerId);
    if (!held.size) canvas.classList.remove('held');
  };
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(n, drop);
  /* scrolling zooms once you've moved over the model. Scrolling down the page, with the model only passing under the pointer, still scrolls the page */
  let over = false,
    paged = 0;
  canvas.addEventListener('pointerleave', () => (over = false));
  addEventListener('scroll', () => ((paged = performance.now()), (over = false)), { passive: true });
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!e.ctrlKey && !e.metaKey && !document.fullscreenElement && (!over || performance.now() - paged < 250)) return;
      e.preventDefault();
      move(0, 0, Math.exp(clamp(e.deltaY, -60, 60) * 0.004));
    },
    { passive: false },
  );
  /* (the civilians have no cards, so no picture to save) */
  $('hg-save').addEventListener('click', () => {
    /* (whatever you're looking at, from where you're looking, in the colour you've picked) */
    paint(2048);
    canvas.toBlob((blob) => download(blob, unit?.name ?? BDEF[kind].name), 'image/png');
    paint();
  });
  const full = $('hg-full'),
    hint = () => {
      const on = document.fullscreenElement === bay;
      rename(full, on ? 'Exit full screen' : 'Full screen');
      full.querySelector('path')!.setAttribute('d', on ? 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5' : 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5');
      $('hg-hint').textContent = 'Drag to turn • Scroll or pinch to zoom';
    };
  if (!document.fullscreenEnabled) full.hidden = true;
  full.addEventListener('click', () => void (document.fullscreenElement ? document.exitFullscreen() : bay.requestFullscreen()));
  document.addEventListener('fullscreenchange', hint);
  hint();

  /* a way here from each card, and from a link (?boss=kraken, ?unit=tank or ?unit=taxi) */
  for (const c of document.querySelectorAll<HTMLElement>('.card')) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'view';
    b.textContent = 'View in 3D';
    const n = document.createElement('span');
    n.className = 'vh';
    n.textContent = `: ${c.querySelector('h3')!.textContent}`;
    b.append(n);
    b.addEventListener('click', () => {
      if (c.dataset.boss) go('boss', c.dataset.boss);
      else go(c.dataset.side ? 'friend' : 'enemy', c.dataset.id!);
      box.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
      box.focus({ preventScroll: true });
    });
    c.append(b);
  }
  const q = new URLSearchParams(location.search),
    /* (Nightfall, the Matriarch and the hive's bosses were units here once: their old links still find them) */
    ask = (q.get('boss') ?? q.get('unit'))?.replace(/^sandworm$/, 'devourer') as BossKind | null,
    one = q.get('unit'),
    of = one && (['civ', 'friend', 'enemy'] as const).find((k) => LISTS[k].some((u) => u.id === one));
  go('boss', ask && BORDER.includes(ask) ? ask : 'bastion');
  if (of) go(of, one);
  linked = true;
  if (of || (ask && BORDER.includes(ask))) box.scrollIntoView();
  /* (&alone=1: the one model fills the window, with nothing beside it and the controls folded away) */
  if (q.has('alone')) {
    document.documentElement.classList.add('alone');
    if (craft.checked) craft.click();
    if (!body.hidden) $('hg-hide').click();
    const all = document.createElement('a');
    all.href = location.pathname;
    all.textContent = 'All models';
    full.after(all);
  }

  new IntersectionObserver((es) => (seen = es[es.length - 1].isIntersecting)).observe(bay);
  new ResizeObserver(() => paint()).observe(bay);
  let then = performance.now();
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - then) / 1000);
    then = now;
    if (seen && !document.hidden && (playing || orbit.checked)) {
      if (playing) pose(dt);
      if (orbit.checked) eye.yaw = wrap(eye.yaw + dt * ORBIT);
      paint();
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  if (import.meta.env.DEV) Object.assign(window, { __hg: { go, LISTS, choose, begin, list, show, eye, can, setState: (i: number) => ((st = i), restate()), setLoop: (i: number) => ((loop = i), remodel()), pose, paint, setPlay } });
}
