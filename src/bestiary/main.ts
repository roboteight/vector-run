/* The enemy viewer (bestiary.html): draws every enemy and boss with the game's own renderer.
   A minimal straight-track run is set up so the renderer has a world to draw in; each subject is drawn into
   the shared hidden game canvas, bloomed like the game does it, and the middle square copied into its card. */
import './style.css';
import { F, H, TYPES, W, WARDEN_BIG } from '../config';
import { ctx, cv } from '../dom';
import { armsOf, BDEF, BORDER, bossHits, bossLoop, look } from '../game/bossShape';
import { makeCarrier } from '../game/carrierShape';
import { floor, GROUND } from '../game/groundShape';
import { makeCars, PITCH } from '../game/trainShape';
import { drawCarrier } from '../render/carrier';
import { drawTrain } from '../render/train';
import { EEL_LAG, EEL_N, EEL_POSE, eelAng, eelAt } from '../game/eel';
import { bossDraw } from '../render/boss';
import { setCam } from '../render/camera';
import { sm, sm2, sm2x, smx } from '../render/canvas';
import { drawObjects } from '../render/objects';
import { setG } from '../state';
import type { Boss, BossKind, Bullet, Enemy, EnemyType, Game, GroundType, V3 } from '../types';
import { makeStage } from '../render3d/stage';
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
const home = () => setCam({ x: 0, y: 0, z: 0, cy: 1, sy: 0, cp: 1, sp: 0, yaw: 0, pitch: 0 });
home();
/** look at a place from a distance, round it by yaw and from above by tilt, while something is drawn */
function from(at: V3, dist: number, yaw: number, tilt: number, draw: () => void) {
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
const WIDE = new Set(['worm', 'dragon', 'eel', 'warden', 'train', 'carrier']);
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
/** how much fainter the 3D look draws each line of the most detailed models, so their glow doesn't run together */
const dimOf = (id: string) => (id === 'widow' ? 0.9 : BDEF[id as BossKind]?.mil || id === 'train' ? 0.55 : id === 'carrier' ? 0.65 : id in GROUND ? 0.75 : 1);
const reach = (r: number) => (F * r) / FILL;

type Draw = (t: number) => void;
const ENEMY: Record<string, Draw> = {};
for (const [id, r] of [
  ['grub', 2.2],
  ['wisp', 2.4],
  ['imp', 2.6],
  ['orb', 3.5],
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
  /* a raider: the friendly fighters' airframe in hostile red, seen from behind and banking as it weaves */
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
{
  /* the Warden: the violet hulk at its full mini-boss size, with the yellow mines that flank it for scale */
  const d = reach(3.5 * WARDEN_BIG * 1.15),
    e = enemy('orb', d, { big: WARDEN_BIG }),
    mines = [-1, 1].map((s) => enemy('wisp', d, { ox: s * 3.5 * WARDEN_BIG * 1.55, oy: 2, ph: s }));
  ENEMY.warden = (t) => {
    for (const o of [e, ...mines]) {
      o.t = t;
      o.hit = hitFx ? 0.1 : 0;
    }
    G.en = [...mines, e];
    G.bul = [];
    drawObjects();
  };
}
{
  /* a Screamer, banking as it weaves */
  const e = enemy('drone', reach(3));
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
    drawObjects();
  };
}
/* the vehicles on a turntable, their turrets swinging */
for (const [id, r, up] of [['jeep', 5, 1.2], ['apc', 6.2, 1.5], ['tank', 6.8, 1.2], ['heavy', 10, 2.2], ['truck', 6.6, 1.4]] as const) {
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
  ENEMY.train = (t) => {
    for (const c of cars) for (const p of c.parts) p.hit = hitFx ? 0.1 : 0;
    G.train = { ph: 'fight', t, z: 60, v: 30, adv: 0, sg: 0, surges: 0, side: 1, cars, q: [], boomT: 0, total: 1 };
    from([0, -1, 60 - PITCH * 1.4], 84, -0.95 + Math.sin(t * 0.4) * 0.22, 0.2, drawTrain);
    G.train = null;
  };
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
}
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

/** each boss's reach from its centre and how far its middle sits above the core, in boss units */
const FRAME: Record<BossKind, [number, number]> = {
  bastion: [46, -6],
  maw: [56, 3],
  widow: [92, -24],
  reaper: [50, 0],
  hydra: [56, 2],
  kraken: [66, -6],
  vesper: [76, 0],
  gyre: [66, 0],
  ironclad: [40, 0],
  stormcrow: [32, 2],
  juggernaut: [42, 0],
  leviathan: [50, -4],
  warmachine: [42, -4],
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
  if (c.kind === 'kraken') {
    B.cleft = B.open;
    B.crip = c.open ? 'down' : undefined;
    for (const g of B.segs) g.gone = c.open ? 1 : undefined;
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

/** draw one subject the way the game does: black frame, the model, then the two-step bloom */
function frame(scale: number, draw: () => void) {
  const w = Math.round(W * scale),
    h = Math.round(H * scale);
  if (cv.width !== w || cv.height !== h) {
    cv.width = w;
    cv.height = h;
  }
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  draw();
  smx.clearRect(0, 0, sm.width, sm.height);
  smx.drawImage(cv, 0, 0, sm.width, sm.height);
  sm2x.clearRect(0, 0, sm2.width, sm2.height);
  sm2x.drawImage(sm, 0, 0, sm2.width, sm2.height);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.7;
  ctx.drawImage(sm, 0, 0, W, H);
  ctx.globalAlpha = 0.85;
  ctx.drawImage(sm2, 0, 0, W, H);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
/** the centre H×H square of the frame (the wide worm card takes a wider strip) */
const crop = (scale: number, wide: boolean) => {
  const cw = (wide ? W * 0.9 : H) * scale,
    ch = (wide ? H * 0.6 : H) * scale;
  return [(W * scale - cw) / 2, (H * scale - ch) / 2, cw, ch] as const;
};

/* the Three.js look, if this browser has WebGL. pick3 is the look chosen; the live models need WebGL for it,
   but the still pictures come in both looks either way */
const stage = makeStage(),
  S3: Record<string, Scene3> = stage ? scenes(stage, reach) : {};
let look3 = !!stage,
  pick3 = look3;
/** point a card's still picture at the right file for the chosen look */
const showStill = (img: HTMLImageElement, file: string) =>
  (img.src = `${import.meta.env.BASE_URL}enemies/${file}${pick3 ? '-3d' : ''}.webp`);

interface Card {
  el: HTMLElement;
  canvas: HTMLCanvasElement;
  img: HTMLImageElement;
  draw: Draw;
  draw3?: Scene3;
  /** the still picture's file name, without the look suffix */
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
    draw3: id && S3[id] ? S3[id] : stage ? recordedScene(stage, draw, kind ? () => look.core : undefined, dimOf(kind ?? id!)) : undefined,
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
  const g = c.canvas.getContext('2d')!;
  if (look3 && c.draw3 && stage) {
    render3(c, pw, ph);
    g.drawImage(stage.renderer.domElement, 0, 0, pw, ph);
    return;
  }
  const [, , cw] = crop(1, c.wide),
    scale = Math.min(3, Math.max(1, pw / cw));
  frame(scale, () => c.draw(clock));
  g.drawImage(cv, ...crop(scale, c.wide), 0, 0, pw, ph);
}
function render3(c: Card, w: number, h: number) {
  stage!.size(w, h, c.wide ? FOV_WIDE : FOV_SQUARE);
  c.draw3!(clock, hitFx);
  stage!.render();
}
function paint() {
  for (const c of cards) if (c.visible) paintCard(c);
}

/** export a 2048-pixel picture on pure black (the worm card exports wide) */
function save(c: Card) {
  if (look3 && c.draw3 && stage) {
    const h = 2048,
      w = c.wide ? Math.round((h * 0.9 * W) / (0.6 * H)) : h;
    render3(c, w, h);
    stage.renderer.domElement.toBlob((blob) => download(blob, c.name + ' 3d'), 'image/png');
    paint();
    return;
  }
  const scale = 2048 / (c.wide ? H * 0.6 : H);
  frame(scale, () => c.draw(clock));
  const [x, y, w, h] = crop(scale, c.wide),
    out = document.createElement('canvas');
  out.width = Math.round(w);
  out.height = Math.round(h);
  out.getContext('2d')!.drawImage(cv, x, y, w, h, 0, 0, out.width, out.height);
  out.toBlob((blob) => download(blob, c.name), 'image/png');
  frame(1, () => {});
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
    if (c) c.visible = e.isIntersecting;
  }
});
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
/* the look: current 2D lines or the new Three.js models */
const setLook = (v: boolean) => {
  pick3 = v;
  look3 = v && !!stage;
  for (const c of cards) showStill(c.img, c.file());
  paint();
};
for (const r of document.querySelectorAll<HTMLInputElement>('[name=look]')) {
  if (!stage && r.value === '3d') r.closest('label')!.append(' (still pictures only: this browser has no WebGL)');
  r.checked = (r.value === '3d') === pick3;
  r.addEventListener('change', () => r.checked && setLook(r.value === '3d'));
}
setLook(pick3);
hit.addEventListener('change', () => {
  hitFx = hit.checked;
  paint();
});

/* still pictures instead of the live canvases: the default with reduced motion, and remembered */
const stillsBox = document.querySelector<HTMLInputElement>('#stills')!,
  liveOnly = [play, pose, hit],
  look3Radio = document.querySelector<HTMLInputElement>('[name=look][value="3d"]')!;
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
  /* without WebGL the Three.js look is there only as still pictures */
  look3Radio.disabled = !v && !stage;
  if (look3Radio.disabled && look3Radio.checked) document.querySelector<HTMLInputElement>('[name=look][value="2d"]')!.click();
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
setStills(stills);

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
      paint();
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
  const out: Record<string, string> = {},
    shot = (name: string, wide: boolean, draw: () => void) => {
      /* 720 pixels tall: sharp at twice the card size */
      const scale = 720 / (wide ? H * 0.6 : H);
      frame(scale, draw);
      const [x, y, w, h] = crop(scale, wide),
        o = document.createElement('canvas');
      o.width = Math.round(w);
      o.height = Math.round(h);
      o.getContext('2d')!.drawImage(cv, x, y, w, h, 0, 0, o.width, o.height);
      out[name] = o.toDataURL('image/webp', 0.9);
    };
  /* the Three.js look: the same subject rendered by the stage at the same size */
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
    shot(stillName(id), WIDE.has(id), () => ENEMY[id](STILL_T));
    shot3(stillName(id), WIDE.has(id), S3[id] ?? recordedScene(stage!, ENEMY[id], undefined, dimOf(id)));
  }
  for (const kind of BORDER)
    for (const loop of [0, 1, 2])
      for (const open of [false, true])
        for (const reach of [false]) {
          const c: BossCard = { kind, loop, open, reach, b: makeBoss(kind, loop) };
          shot(stillName(kind, loop, open, reach), false, () => drawBoss(c, STILL_T));
          if (stage)
            shot3(
              stillName(kind, loop, open, reach),
              false,
              recordedScene(stage, (t) => drawBoss(c, t), () => look.core, dimOf(kind)),
            );
        }
  if (!stage) out.error = 'no WebGL';
  const pre = document.createElement('pre');
  pre.id = 'stills-out';
  pre.textContent = JSON.stringify(out);
  document.body.append(pre);
}
if (import.meta.env.DEV && new URLSearchParams(location.search).has('stills')) renderStills();
