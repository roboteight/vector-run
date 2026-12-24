/* The model viewer: any boss, enemy or civilian. One boss at a time in the middle of a neon floor (or over it, or over water), with its versions, conditions
   and attacks on a panel to the left, after Chris's own mockups. The game's drawing code makes every frame, so what's here is what's
   in play; this only poses the boss (see fights.ts), flies its shots and turns the camera. The others just drive, fly or
   hover (see their cards' pictures in main.ts, and render/civ.ts). */
import * as THREE from 'three';
import { CRAFT_R, drawCraft } from '../render/craft';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { NEAR } from '../config';
import { BDEF, BORDER, bLocal, bWorld, levAim, look, milShot } from '../game/bossShape';
import { bossDraw } from '../render/boss';
import { drawSplit } from '../render/bossHydra';
import { clip, cs, setCam, wsOf } from '../render/camera';
import { polyPart, rec, startRecording, stopRecording, type Part } from '../render/record';
import { makeStage, type Stage } from '../render3d/stage';
import { S as PS, shade } from '../settings';
import { G } from '../state';
import type { AirFight, Boss, BossKind, V3 } from '../types';
import { airSize, tailNumber } from '../game/civShape';
import { CIVS, civCol, drawCiv, FLYERS } from '../render/civ';
import { Solid } from '../render/solid';
import { scenes } from './three';
import { able, allAtOnce, FIGHTS, type Attack, type How, type Show } from './fights';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
type Set3 = 'boss' | 'enemy' | 'civ';
/** a unit that isn't a boss: its name, how it's drawn, and whether it flies. solid3: it's a hand-built model, not a drawing */
interface Unit {
  id: string;
  name: string;
  air: boolean;
  col: string;
  draw: (t: number, col: string) => void;
  solid3?: number;
}
const ON_LAND = ['jeep', 'apc', 'tank', 'heavy', 'truck', 'train'];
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

/** one frame's shapes as a few big meshes: every face in one, and the lines in one for each width. Much quicker than one apiece */
function batch(list: Part[], px: number, mats: Map<number, LineMaterial>, face: THREE.Material, dots: THREE.Texture, spare: THREE.SpriteMaterial[]) {
  const g = new THREE.Group(),
    pos: number[] = [],
    col: number[] = [],
    lines = new Map<number, { p: number[]; c: number[] }>(),
    tint = new Map<string, [number, number, number]>();
  let glows = 0;
  /* (the bloom goes by how bright a colour looks, so blue and purple would barely glow beside green and cyan: every colour's
     lines are brought to the same brightness, keeping their hue, and its panels kept below where they'd glow themselves) */
  const luma = (c: [number, number, number]) => Math.max(0.02, 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]),
    even = (c: [number, number, number]) => Math.max(0.45, Math.min(2.6, 0.4 / luma(c))),
    calm = (c: [number, number, number]) => Math.min(1, 0.15 / luma(c));
  const rgb = (c: string) => {
    let v = tint.get(c);
    if (!v) {
      const q = new THREE.Color(c);
      tint.set(c, (v = [q.r, q.g, q.b]));
    }
    return v;
  };
  for (const p of list) {
    if (p.faces && p.fill) {
      const f0 = rgb(p.fill),
        q = calm(f0),
        c = [f0[0] * q, f0[1] * q, f0[2] * q];
      for (const f of p.faces)
        for (let i = 1; i + 1 < f.length; i++)
          for (const j of [f[0], f[i], f[i + 1]]) {
            pos.push(...p.v[j]);
            col.push(...c);
          }
    }
    if (p.e.length) {
      /* (fine detail is thinner and dimmer than an outline) */
      const lw = p.tube ? p.tube / 0.24 : p.lw,
        w = lw <= 0.3 ? 0.8 : lw < 1 ? 1.3 : lw < 2 ? 2 : lw < 4 ? 4 : 8,
        c = rgb(p.col),
        k = (lw <= 0.3 ? 0.45 : 1) * (p.k === -1 ? 1 : even(c));
      let l = lines.get(w);
      if (!l) lines.set(w, (l = { p: [], c: [] }));
      for (let i = 0; i < p.e.length; i += 2) {
        l.p.push(...p.v[p.e[i]], ...p.v[p.e[i + 1]]);
        l.c.push(c[0] * k, c[1] * k, c[2] * k, c[0] * k, c[1] * k, c[2] * k);
      }
    }
    if (p.core && glows < 160) {
      const m = (spare[glows] ??= new THREE.SpriteMaterial({ map: dots, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })),
        s = new THREE.Sprite(m);
      glows++;
      m.color.set(p.col);
      m.opacity = 0.5;
      s.position.set(...p.core.at);
      s.scale.setScalar(p.core.r * 5);
      g.add(s);
    }
  }
  if (pos.length) {
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    q.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.add(new THREE.Mesh(q, face));
  }
  for (const [w, l] of lines) {
    let m = mats.get(w);
    if (!m) mats.set(w, (m = new LineMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    m.linewidth = w * px;
    g.add(new LineSegments2(new LineSegmentsGeometry().setPositions(l.p).setColors(l.c), m));
  }
  return {
    g,
    drop() {
      for (const c of g.children) if (c instanceof THREE.Mesh) c.geometry.dispose();
    },
  };
}

function softDot() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!,
    r = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff');
  r.addColorStop(0.25, '#fffa');
  r.addColorStop(1, '#fff0');
  x.fillStyle = r;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function startHangar(makeBoss: (k: BossKind, loop: number) => Boss, enemies: Record<string, (t: number) => void>, reach: (r: number) => number) {
  const box = $('viewer'),
    bay = $('bay'),
    canvas = $<HTMLCanvasElement>('hg-cv'),
    stage = makeStage(canvas);
  /* (without WebGL the cards below still show every boss) */
  if (!stage) return;
  box.hidden = false;
  stage.renderer.toneMapping = THREE.NoToneMapping;
  Object.assign(stage.composer.passes[1] as UnrealBloomPass, { strength: 0.2, radius: 0.2, threshold: 0.35 });

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches,
    mats = new Map<number, LineMaterial>(),
    face = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 }),
    dots = softDot(),
    spare: THREE.SpriteMaterial[] = [];
  PS.calm = calm;

  /* everything else to look at */
  const cards = new Map([...document.querySelectorAll<HTMLElement>('.card[data-id]')].map((c) => [c.dataset.id!, c])),
    LISTS: Record<Exclude<Set3, 'boss'>, Unit[]> = {
      enemy: [...cards].map(([id, c]) => ({
        id,
        name: c.querySelector('h3')!.textContent!.trim(),
        air: !ON_LAND.includes(id),
        col: c.querySelector<HTMLElement>('.chip')?.style.getPropertyValue('--c').trim() || '#2ee8ff',
        draw: enemies[id],
        /* (the first enemies are hand-built models, this far across) */
        solid3: ({ grub: 2.2, wisp: 2.4, imp: 2.6, orb: 3.5, worm: 5.6, bul: 2.2 } as Record<string, number>)[id],
      })),
      civ: CIVS.map(([id, name]) => ({
        id,
        name,
        air: FLYERS.includes(id) || id === 'hover' || id === 'hoverpod',
        col: civCol(id) ?? '#58c8ff',
        draw(t, col) {
          const k = airSize(id),
            m = new Solid((p) => [p[0] * k, p[1] * k, BZ + p[2] * k]);
          drawCiv(m, id, col, 2, t * 9, t, regs.get(id));
          m.paint();
        },
      })),
    },
    /* (each aircraft's tail number: a new one every time you open it) */
    regs = new Map<string, string>(),
    /* the hand-built models live in the world: this carries them into the camera's space */
    world = new THREE.Group(),
    models = scenes({ root: world } as unknown as Stage, reach);
  world.matrixAutoUpdate = false;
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
    scroll = 0,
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
      setCam({ x: 0, y: 0, z: 0, cy: 1, sy: 0, cp: 1, sp: 0, yaw: 0, pitch: 0 });
      for (const p of record(() => u.draw(show.t, u.col)))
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
    show.ground = lo[1] - (u.id.startsWith('hover') ? 5 : u.air ? R * 0.45 : 0);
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
    rec.full = true;
    startRecording();
    try {
      draw();
    } finally {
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
      if (set === 'civ' && !unit.air) scroll -= dt * 9;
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
    scroll += show.slide * show.walk * dt;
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
        tip = F.tips && !(kind === 'widow' && g.i > 9 && g.i < 13),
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
  /** the floor it stands on, or the water under it, sliding by as it walks */
  function floor() {
    const cell = R / 4,
      N = 24,
      y = show.ground,
      base = !unit && f().sea ? '#1f8fb8' : look.col,
      off = scroll % cell;
    /* (solid, so whatever stands on it is seen to: only just darker than the space round it) */
    if (unit || !f().sea) {
      const far = R * 5,
        d = y - R * 0.004,
        v = ([[-far, -far], [far, -far], [far, far], [-far, far]] as const).map(([a, c]) => [X0 + a, d, Z0 + c] as V3);
      rec.parts.push({ v: v.map((q) => cs(...q)), e: [], col: base, lw: 0, solid: false, faces: [[0, 1, 2, 3]], fill: '#000000' });
    }
    for (let i = -N; i <= N; i++) {
      const x = i * cell;
      for (let j = -N; j < N; j++) {
        /* (fading out into the dark) */
        const z = j * cell + off,
          k1 = 1 - Math.hypot(x, z + cell / 2) / (N * cell),
          k2 = 1 - Math.hypot(z, x + cell / 2) / (N * cell),
          h = i % 6 === 0 ? 0.42 : 0.22;
        if (k1 > 0.03) line([[X0 + x, y, Z0 + z], [X0 + x, y, Z0 + z + cell]], shade(base, h * k1), 0.5);
        if (k2 > 0.03 && i < N) line([[X0 + x, y, Z0 + z], [X0 + x + cell, y, Z0 + z]], shade(base, 0.22 * k2), 0.5);
      }
    }
    line(ring([X0, y + R * 0.002, Z0], R * 0.75), shade(base, 0.7), 1);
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
        drawSplit([Math.sin(a) * r, mid[1] + Math.sin(a * 2 + i) * R * 0.22, Z0 + Math.cos(a) * r], 0.4, show.t, false, a + Math.PI / 2, 0);
      }
  }

  function paint() {
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    const dpr = Math.min(2, devicePixelRatio || 1),
      w = Math.round(r.width * dpr),
      h = Math.round(r.height * dpr),
      /* (it sits in the middle of what the panel leaves free) */
      free = matchMedia('(max-width: 900px)').matches || body.hidden ? 0 : 344 * dpr,
      fit = Math.min(1, (w - free) / h),
      near = close && beside,
      look0 = near ? you() : mid,
      reach = near ? CRAFT_R * 1.15 : beside ? Math.max(R, X0 - you()[0] + CRAFT_R) : R,
      dist = ((reach * 1.02) / Math.tan(((FOV / 2) * Math.PI) / 180) / fit) * eye.zoom,
      cy = Math.cos(eye.yaw),
      sy = Math.sin(eye.yaw),
      cp = Math.cos(eye.tilt),
      sp = Math.sin(-eye.tilt),
      /* (never under the floor) */
      y = Math.max(show.ground + Math.min(1.5, R * 0.05), look0[1] - dist * sp);
    stage!.size(w, h, FOV);
    stage!.camera.far = 6000;
    stage!.camera.setViewOffset(w, h, -free / 2, 0, w, h);
    setCam({ x: look0[0] - dist * cp * sy, y, z: look0[2] - dist * cp * cy, cy, sy, cp, sp, yaw: eye.yaw, pitch: -eye.tilt });
    const parts = record(() => {
      floor();
      const from = rec.parts.length;
      if (!unit) bossDraw();
      else if (!unit.solid3) unit.draw(show.t, pal || unit.col);
      if (unit ? !unit.air && !unit.solid3 : !f().air && !f().sea) contact(from);
      if (beside) drawCraft(you(), 0, show.t);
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

  /* ---------- the panel ---------- */
  const body = $('hg-body'),
    pick = $<HTMLSelectElement>('hg-boss'),
    playBtn = $('hg-play'),
    orbit = $<HTMLInputElement>('hg-orbit');
  /** the names in the group showing */
  const roll = (): [string, string][] => (set === 'boss' ? BORDER.map((k) => [k, BDEF[k].name]) : LISTS[set].map((u) => [u.id, u.name]));
  /** a set of keys: real radio buttons */
  function keys(id: string, names: string[], on: number, choose: (i: number) => void, off: (i: number) => boolean = () => false) {
    const at = $(id);
    at.replaceChildren(
      ...names.map((n, i) => {
        const l = document.createElement('label'),
          r = document.createElement('input');
        Object.assign(r, { type: 'radio', name: id, value: String(i), checked: i === on, disabled: off(i) });
        r.addEventListener('change', () => choose(i));
        l.append(r, n);
        return l;
      }),
    );
  }
  const list = () => [IDLE, ...f().attacks, allAtOnce(f())];
  const label = () =>
    canvas.setAttribute(
      'aria-label',
      unit ? `3D model of the ${unit.name}, ${set === 'civ' ? 'a civilian' : 'an enemy'}.${beside ? (close ? ' The view is close up on your craft beside it.' : ' Your craft is beside it, at the same scale.') : ''}` : `3D model of the ${BDEF[kind].name}, ${VERSIONS[loop]} version. Condition: ${state().name}. ${atk === IDLE ? 'Idle.' : `Attack: ${atk.name}.`}${beside ? (close ? ' The view is close up on your craft, parked beside it.' : ' Your craft is beside it, to scale.') : ''}`,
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
  /** show one of a group */
  function go(to: Set3, id: string) {
    if (set !== to || !pick.options.length) {
      set = to;
      pick.replaceChildren(...roll().map(([v, n]) => new Option(n, v)));
      /* (versions, conditions and attacks are for bosses; enemies keep their own colours) */
      for (const x of bay.querySelectorAll<HTMLElement>('[data-for=boss]')) x.hidden = to !== 'boss';
      $('hg-dye').hidden = to === 'enemy';
    }
    for (const r of document.querySelectorAll<HTMLInputElement>('[name=hg-set]')) r.checked = r.value === String(SETS.indexOf(to));
    if (to === 'boss') {
      unit = null;
      return choose(id as BossKind);
    }
    unit = LISTS[to].find((u) => u.id === id) ?? LISTS[to][0];
    if (to === 'civ' && unit.air) regs.set(unit.id, tailNumber());
    pick.value = unit.id;
    shots = [];
    booms = [];
    atk = IDLE;
    $('hg-name').textContent = unit.name;
    $('hg-aka').textContent = to === 'civ' ? 'Civilian' : 'Enemy';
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
        l.title = n;
        Object.assign(r, { type: 'radio', name: 'hg-pal', checked: !i });
        r.setAttribute('aria-label', n);
        r.addEventListener('change', () => dye(i ? c : ''));
        l.append(r);
        return l;
      }),
    );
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
  const SETS: Set3[] = ['boss', 'enemy', 'civ'];
  keys('hg-set', ['Bosses', 'Enemies', 'Civilians'], 0, (i) => go(SETS[i], SETS[i] === 'boss' ? kind : LISTS[SETS[i] as 'civ'][0].id));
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
      nearBtn.textContent = on ? 'Back to the model' : 'See it up close';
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

  /* ---------- the camera: buttons, or drag it ---------- */
  const move = (yaw: number, tilt: number, zoom = 1) => {
    eye.yaw = wrap(eye.yaw + yaw);
    eye.tilt = clamp(eye.tilt + tilt, -0.35, 1.35);
    eye.zoom = clamp(eye.zoom * zoom, 0.4, 2.2);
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
  /* (on the page, plain scrolling still scrolls the page) */
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!e.ctrlKey && !e.metaKey && !document.fullscreenElement) return;
      e.preventDefault();
      move(0, 0, Math.exp(clamp(e.deltaY, -60, 60) * 0.004));
    },
    { passive: false },
  );
  const full = $('hg-full'),
    hint = () => {
      const on = document.fullscreenElement === bay;
      full.textContent = on ? 'Exit full screen' : 'Full screen';
      $('hg-hint').textContent = on ? 'Drag to turn • Scroll to zoom' : 'Drag to turn • Ctrl or ⌘ + scroll to zoom';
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
      else go('enemy', c.dataset.id!);
      box.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
      box.focus({ preventScroll: true });
    });
    c.querySelector('.save')!.before(b);
  }
  const q = new URLSearchParams(location.search),
    ask = q.get('boss') as BossKind | null,
    one = q.get('unit'),
    of = one && (['civ', 'enemy'] as const).find((k) => LISTS[k].some((u) => u.id === one));
  go('boss', ask && BORDER.includes(ask) ? ask : 'bastion');
  if (of) go(of, one);
  if (of || (ask && BORDER.includes(ask))) box.scrollIntoView();

  new IntersectionObserver((es) => (seen = es[es.length - 1].isIntersecting)).observe(bay);
  new ResizeObserver(() => paint()).observe(bay);
  let then = performance.now();
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - then) / 1000);
    then = now;
    if (seen && !document.hidden && (playing || orbit.checked)) {
      if (playing) pose(dt);
      if (orbit.checked) eye.yaw = wrap(eye.yaw + dt * 0.35);
      paint();
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  if (import.meta.env.DEV) Object.assign(window, { __hg: { go, LISTS, choose, begin, list, show, eye, can, setState: (i: number) => ((st = i), restate()), setLoop: (i: number) => ((loop = i), remodel()), pose, paint, setPlay } });
}
