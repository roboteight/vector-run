/* The enemy viewer (bestiary.html): draws every enemy and boss with the game's own renderer.
   A minimal straight-track run is set up so the renderer has a world to draw in; each subject is drawn into
   the shared hidden game canvas, bloomed like the game does it, and the middle square copied into its card. */
import './style.css';
import { F, H, TYPES, W } from '../config';
import { ctx, cv } from '../dom';
import { BDEF, BORDER, look } from '../game/bossShape';
import { bossDraw } from '../render/boss';
import { setCam } from '../render/camera';
import { sm, sm2, sm2x, smx } from '../render/canvas';
import { drawObjects } from '../render/objects';
import { setG } from '../state';
import type { Boss, BossKind, Bullet, Enemy, EnemyType, Game } from '../types';
import { makeStage } from '../render3d/stage';
import { FOV_SQUARE, FOV_WIDE, scenes, type Scene3 } from './three';

/* a flat, straight rail: X(z) = Y(z) = 0 everywhere */
const G = {
  L: { px: [], py: [], forks: [] },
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
setCam({ x: 0, y: 0, z: 0, cy: 1, sy: 0, cp: 1, sp: 0, yaw: 0, pitch: 0 });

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
  ['grub', 2.2],
  ['wisp', 2.4],
  ['imp', 2.6],
  ['orb', 3.5],
] as const) {
  const e = enemy(id, reach(r), id === 'imp' ? { ox: 0.001 } : {});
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
  bastion: [52, 0],
  maw: [68, 24],
  widow: [66, 0],
  reaper: [82, 20],
};
/** a boss in the given version (0 base, 1 Prime, 2 Omega) */
function makeBoss(kind: BossKind, loop: number): Boss {
  const def = BDEF[kind],
    S = Math.min(1.45, 1 + 0.15 * loop);
  return {
    kind,
    def,
    loop,
    S,
    phase: 'fight',
    t: 0,
    d: 0,
    z: reach(Math.max(loop ? 82 : 0, FRAME[kind][0]) * S),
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
    segs: Array.from({ length: def.n }, (_, i) => ({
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
  B.lg = c.reach ? 1 : 0;
  for (const g of B.segs) g.hit = hitFx ? 0.1 : 0;
  B.core.hit = hitFx && c.open ? 0.1 : 0;
  G.en = [];
  G.bul = [];
  G.boss = B;
  bossDraw();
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

/* the Three.js look, if this browser has WebGL */
const stage = makeStage(),
  S3: Record<string, Scene3> = stage ? scenes(stage, reach) : {};
let look3 = !!stage;

interface Card {
  el: HTMLElement;
  canvas: HTMLCanvasElement;
  draw: Draw;
  draw3?: Scene3;
  wide: boolean;
  name: string;
  visible: boolean;
}
const cards: Card[] = [];
for (const el of document.querySelectorAll<HTMLElement>('.card')) {
  const canvas = el.querySelector('canvas')!,
    id = el.dataset.id,
    kind = el.dataset.boss as BossKind | undefined,
    name = el.querySelector('h3')!.textContent!.trim();
  let draw: Draw;
  if (kind) {
    const c: BossCard = { kind, loop: 0, open: false, reach: false, b: makeBoss(kind, 0) },
      v = el.querySelector<HTMLSelectElement>('.var')!,
      o = el.querySelector<HTMLInputElement>('.open'),
      r = el.querySelector<HTMLInputElement>('.reach');
    v.addEventListener('change', () => ((c.loop = +v.value), paint()));
    o?.addEventListener('change', () => ((c.open = o.checked), paint()));
    r?.addEventListener('change', () => ((c.reach = r.checked), paint()));
    draw = (t) => drawBoss(c, t);
  } else draw = ENEMY[id!];
  const card: Card = { el, canvas, draw, draw3: id ? S3[id] : undefined, wide: el.classList.contains('wide'), name, visible: true };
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
const note = document.querySelector<HTMLElement>('#boss3d')!;
const setLook = (v: boolean) => {
  look3 = v && !!stage;
  note.hidden = !look3;
  paint();
};
for (const r of document.querySelectorAll<HTMLInputElement>('[name=look]')) {
  if (!stage && r.value === '3d') {
    r.disabled = true;
    r.closest('label')!.append(' (needs WebGL, which this browser doesn\'t have)');
  }
  r.checked = (r.value === '3d') === look3;
  r.addEventListener('change', () => r.checked && setLook(r.value === '3d'));
}
setLook(look3);
hit.addEventListener('change', () => {
  hitFx = hit.checked;
  paint();
});

/* keep the sector table in step with the boss data */
const rows = document.querySelectorAll<HTMLTableRowElement>('#sectors tr');
rows.forEach((tr, i) => {
  const n = i + 1,
    def = BDEF[BORDER[(n - 1) % 4]];
  tr.cells[4].textContent = String(Math.round((8 + n * 2) * Math.min(1, 7 / def.n)));
  tr.cells[5].textContent = String(30 + n * 10);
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
