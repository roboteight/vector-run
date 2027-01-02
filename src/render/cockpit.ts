/* The mech's forearm cannons (one look per Mark, from the concept art), their bolts, and the reticle. */
import { hot } from '../game/heat';
import { warmth } from '../game/warm';
import { ECOL, GUN, H, W, W0 } from '../config';
import { ctx, cv } from '../dom';
import { P, S } from '../settings';
import { target } from '../game/combat';
import { G, inp } from '../state';
import type { V2 } from '../types';
import { glow } from './canvas';
import { jag } from './fx';
import { circ, poly } from './shapes';
import { CUT, gunImg } from './gunArt';

interface Part {
  a: number[];
  closed?: number;
  fill?: number;
  glo?: number;
}
interface GunDef {
  P: Part[];
  /** muzzle points in gun space */
  mz: V2[];
}

const GUNS: (GunDef | null)[] = (() => {
  /* slight taper with distance from the shoulder gives the arms perspective */
  const T = (a: number[]) => a.map((c, i) => (i % 2 ? c * (1 - a[i - 1] * 0.0011) : c));
  const mk = (big: number) => {
    const P: Part[] = [],
      add = (a: number[], closed?: number, fill?: number, glo?: number) => P.push({ a: T(a), closed, fill, glo }),
      rect = (x0: number, x1: number, y: number, h: number, f?: number, g?: number) =>
        add([x0, y - h, x1, y - h, x1, y + h, x0, y + h], 1, f, g);
    const hexb = (x: number, y: number, r = 5) =>
      add(Array.from({ length: 6 }, (_, i) => [x + Math.cos(i * 1.047) * r, y + Math.sin(i * 1.047) * r]).flat(), 1);
    /* the forearm housing shared by every Mark */
    add([0, -52, 62, -52, 98, -38, 98, 36, 62, 46, 0, 46], 1, 1);
    add([14, -52, 14, -64, 52, -64, 62, -52], 1, 1);
    add([62, -52, 62, 46]);
    add([10, -38, 56, -38, 84, -27]);
    rect(12, 54, 24, 7);
    for (let x = 18; x <= 48; x += 6) add([x, 18, x, 30]);
    if (big) {
      hexb(24, -71);
      hexb(44, -71);
      hexb(82, -42, 4);
      hexb(82, 30, 4);
      add([4, 46, 12, 60, 40, 66, 72, 60, 94, 46]);
      add([16, 46, 24, 56, 48, 60, 74, 54]);
    }
    return { P, add, rect, mz: [] as V2[] };
  };
  /* Mk I: two stacked ribbed barrels with a flared muzzle */
  const g1 = mk(0);
  {
    const { add, rect } = g1;
    rect(98, 212, 20, 10, 1);
    for (let x = 110; x <= 190; x += 14) add([x, 10, x, 30]);
    rect(212, 226, 20, 12, 1);
    rect(98, 238, -14, 12, 1);
    for (let x = 108; x <= 200; x += 10) add([x, -26, x, -2]);
    add([98, -20, 238, -20]);
    add([98, -8, 238, -8]);
    rect(238, 252, -14, 16, 1);
    add([252, -24, 266, -21, 266, -7, 252, -4], 1, 1);
    g1.mz = [[266, -14]];
  }
  /* Mk II: three-barrel rotary cluster */
  const g2 = mk(1);
  {
    const { add, rect } = g2;
    rect(98, 112, -2, 32, 1);
    for (const y of [-20, -2, 16]) {
      rect(112, 256, y, 7, 1);
      add([112, y, 256, y]);
    }
    rect(150, 160, -2, 30, 1);
    rect(206, 216, -2, 30, 1);
    rect(256, 268, -2, 30, 1);
    for (const y of [-20, -2, 16]) add([262, y - 4, 268, y, 262, y + 4]);
    g2.mz = [[270, -2]];
  }
  /* Mk III: thick barrel with a glowing core window and coil rings */
  const g3 = mk(1);
  {
    const { add, rect } = g3;
    rect(98, 250, 0, 24, 1);
    rect(120, 236, 0, 7, 0, 1);
    add([98, -16, 250, -16]);
    add([98, 16, 250, 16]);
    for (let x = 108; x <= 240; x += 22) {
      add([x, -28, x, 28]);
      add([x + 5, -28, x + 5, 28]);
    }
    add([250, -18, 278, -30, 278, 30, 250, 18], 1, 1);
    add([60, -52, 84, -66, 124, -60, 150, -30]);
    add([40, 64, 96, 72, 140, 60, 160, 28]);
    g3.mz = [[280, 0]];
  }
  /* Mk IV: two stacked triple-barrel gatlings */
  const g4 = mk(1);
  {
    const { add, rect } = g4;
    for (const cy of [-22, 20]) {
      for (const dy of [-9, 0, 9]) rect(104, 266, cy + dy, 4, 1);
      rect(266, 276, cy, 16, 1);
      add([98, cy - 15, 104, cy - 15]);
      add([98, cy + 15, 104, cy + 15]);
    }
    rect(140, 152, -1, 46, 1);
    rect(206, 218, -1, 46, 1);
    rect(150, 206, -1, 5, 0, 1);
    add([60, -52, 92, -70, 140, -64, 160, -48]);
    add([40, 64, 104, 74, 150, 62, 170, 48]);
    add([28, 64, 60, 80, 120, 82, 180, 64]);
    g4.mz = [
      [278, -22],
      [278, 20],
    ];
  }
  return [null, g1, g2, g3, g4];
})();

/** arms fade and dip when you aim low, so targets behind them stay visible */
let GA = 1;

export function cockpit() {
  const { rx, ry } = inp;
  const lo = Math.max(0, Math.min(1, (ry - H * 0.5) / (H * 0.32)));
  GA = 1 - 0.65 * lo;
  const dip = lo * 46;
  ctx.globalAlpha = GA;
  ctx.lineJoin = 'round';
  const g = GUNS[G.tier] || GUNS[1]!,
    pulse = 0.55 + 0.3 * Math.sin(performance.now() / 120),
    art = gunImg(Math.min(4, Math.max(1, G.tier)));
  /* the 3D vector cannons, the same models as in VR, once their file has loaded; until then, or without WebGL,
     the painted ones */
  if (!g3Failed) {
    if (!g3) load3d();
    else {
      const layer = g3.drawGuns3d(cv.width, cv.height, rx, ry, G.tier, G.rec, G.ammo, !!target(), dip, G.mz, S.calm, [warmth(0), warmth(1)], W, H);
      if (layer) {
        G3 = layer;
        return;
      }
      g3Failed = true;
    }
  }
  if (art) {
    /* the art cannons are drawn after the glow pass (see artCockpit), so they stay crisp */
    ARG = [art, dip];
  } else [-1, 1].forEach((s, i) => {
    const bx = W / 2 + s * 200,
      by = H + 34 + dip,
      ang = Math.atan2(ry - by, rx - bx),
      rec = G.rec[i] * 14;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(ang);
    if (s > 0) ctx.scale(1, -1);
    ctx.translate(-rec, 0);
    ctx.fillStyle = '#000a12';
    for (const p of g.P)
      if (p.fill) {
        ctx.beginPath();
        poly(p.a, 1);
        ctx.fill();
      }
    ctx.beginPath();
    for (const p of g.P) poly(p.a, p.closed);
    ctx.strokeStyle = GUN;
    ctx.globalAlpha = 0.3 * GA;
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.globalAlpha = GA;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.45 * GA;
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.globalAlpha = GA;
    ctx.globalCompositeOperation = 'lighter';
    for (const p of g.P)
      if (p.glo) {
        ctx.beginPath();
        poly(p.a, 1);
        ctx.fillStyle = GUN;
        ctx.globalAlpha = pulse * GA;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = GA;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    if (G.rec[i] > 0) {
      ctx.globalAlpha = G.rec[i] * 0.6 * GA;
      for (const m of g.mz) {
        const my = m[1] * (1 - m[0] * 0.0011);
        ctx.drawImage(glow(GUN), m[0] - 30, my - 28, 56, 56);
      }
    }
    ctx.globalAlpha = GA;
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
    /* remember where the muzzles are on screen, for the bolts */
    const c = Math.cos(ang),
      sn = Math.sin(ang);
    G.mz[i] = g.mz.map((m) => {
      let my = m[1] * (1 - m[0] * 0.0011);
      if (s > 0) my = -my;
      const mx = m[0] - rec;
      return [bx + c * mx - sn * my, by + sn * mx + c * my];
    });
  });
  if (!art) brackets();
}

let ARG: [HTMLImageElement, number] | null = null;
/** the art cannons and the visor brackets, drawn on top of the glow; does nothing for the line-drawn cannons */
/* the 3D cannons' module, loaded the first time a cannon is drawn, and this frame's layer from it. The built game
   fetches it as its own file (guns3d.js, with Three.js), so the page itself stays small. */
let g3: typeof import('./guns3d') | null = null,
  g3Loading = false,
  g3Failed = false,
  G3: HTMLCanvasElement | null = null;
function load3d() {
  if (g3Loading) return;
  g3Loading = true;
  (import.meta.env.DEV
    ? import('./guns3d')
    : (import(/* @vite-ignore */ new URL('guns3d.js', document.baseURI).href) as Promise<typeof import('./guns3d')>)
  )
    .then((m) => (g3 = m))
    .catch(() => (g3Failed = true));
}

export function artCockpit() {
  if (G3) {
    ctx.globalAlpha = GA;
    ctx.drawImage(G3, 0, 0, W, H);
    brackets();
    ctx.globalAlpha = 1;
    G3 = null;
    return;
  }
  if (!ARG) return;
  ctx.globalAlpha = GA;
  artGuns(...ARG);
  brackets();
  ctx.globalAlpha = 1;
  ARG = null;
}

/* ---------- the cannons from the promo art ---------- */
/** promo pixels to screen units: the art is laid out for a 1344-wide view; a touch larger than its framing,
    since the game's buttons sit along the bottom */
const K = (W0 / 1344) * 1.2;
/** how far each cannon may swivel from its pose in the art, toward the reticle (radians): enough to follow
    your aim, never so much that it points somewhere odd */
const SWING_IN = 0.2,
  SWING_OUT = 0.14;

function artGuns(img: HTMLImageElement, dip: number) {
  const c = CUT['mk' + Math.min(4, Math.max(1, G.tier))],
    [cx, cy, cw, ch] = c.crop,
    [bx, by] = c.base,
    L = Math.hypot(c.muzzle[0] - bx, c.muzzle[1] - by),
    ux = (c.muzzle[0] - bx) / L,
    uy = (c.muzzle[1] - by) / L,
    /* the barrel's end after the flash was trimmed, relative to the swivel point */
    mx = (c.muzzle[0] - ux * c.back - bx) * K,
    my = (c.muzzle[1] - uy * c.back - by) * K,
    rest = Math.atan2(uy, ux),
    /* (in from the sides of a wider view, as the 3D ones are) */
    px = bx * K + (W - W0) / 2,
    py = H + 6 + dip;
  [-1, 1].forEach((s, i) => {
    /* work in the left cannon's frame: the right one is the same, mirrored */
    const rx = s < 0 ? inp.rx : W - inp.rx,
      want = Math.atan2(inp.ry - py, rx - px),
      d = Math.max(-SWING_OUT, Math.min(SWING_IN, want - rest)),
      kick = G.rec[i] * 12,
      cs = Math.cos(d),
      sn = Math.sin(d);
    ctx.save();
    if (s > 0) {
      ctx.translate(W, 0);
      ctx.scale(-1, 1);
    }
    ctx.translate(px - ux * kick, py - uy * kick);
    ctx.rotate(d);
    ctx.drawImage(img, (cx - bx) * K, (cy - by) * K, cw * K, ch * K);
    if (G.rec[i] > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = G.rec[i] * 0.7 * GA;
      ctx.drawImage(glow(GUN), mx - 30, my - 30, 60, 60);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = GA;
    }
    ctx.restore();
    /* where the muzzle is on screen, for the bolts */
    const x = px - ux * kick + cs * mx - sn * my,
      y = py - uy * kick + sn * mx + cs * my;
    G.mz[i] = [[s < 0 ? x : W - x, y]];
  });
}

function brackets() {
  /* corner brackets of the visor */
  const p = P();
  ctx.strokeStyle = p[1];
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const [x, y, a, b] of [
    [14, 14, 1, 1],
    [W - 14, 14, -1, 1],
    [14, H - 14, 1, -1],
    [W - 14, H - 14, -1, -1],
  ])
    poly([x, y + b * 34, x, y, x + a * 34, y]);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** cyan beams with a white core; Mk III and up crackle with lightning */
export function drawBolts() {
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (const b of G.bo) {
    const k = Math.min(1, b.t / b.dur),
      hx = b.x0 + (b.x1 - b.x0) * k,
      hy = b.y0 + (b.y1 - b.y0) * k,
      dx = b.x1 - b.x0,
      dy = b.y1 - b.y0,
      L = Math.hypot(dx, dy) || 1,
      tl = Math.min(170, L * k),
      tx = hx - (dx / L) * tl,
      ty = hy - (dy / L) * tl,
      s = 1 - k * 0.55,
      tw = 1 + ((b.tier || 1) - 1) * 0.18;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(hx, hy);
    ctx.strokeStyle = GUN;
    ctx.globalAlpha = 0.2 * GA;
    ctx.lineWidth = 8 * s * tw;
    ctx.stroke();
    ctx.globalAlpha = GA;
    ctx.lineWidth = 4 * s * tw;
    ctx.stroke();
    ctx.strokeStyle = '#c4f7ff';
    ctx.lineWidth = 1.3 * s * tw;
    ctx.stroke();
    if (b.tier > 2) {
      ctx.beginPath();
      jag(tx, ty, hx, hy, 7 * s);
      ctx.strokeStyle = '#bff8ff';
      ctx.globalAlpha = 0.85 * GA;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.globalAlpha = GA;
    }
    const r = 12 * s * tw;
    ctx.drawImage(glow(GUN), hx - r, hy - r, r * 2, r * 2);
  }
  ctx.lineCap = 'butt';
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

/** drawn after the glow pass, with a dark outline, so flashes and white beams never swallow it */
export function reticle(lock: boolean) {
  const { rx, ry } = inp,
    c = lock ? '#ffffff' : GUN;
  ctx.beginPath();
  circ(rx, ry, lock ? 13 : 18);
  for (const [a, b] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ])
    poly([rx + a * 26, ry + b * 26, rx + a * (lock ? 8 : 11), ry + b * (lock ? 8 : 11)]);
  if (lock) poly([rx, ry - 20, rx + 20, ry, rx, ry + 20, rx - 20, ry], 1);
  ctx.strokeStyle = '#000000';
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 5.5;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = c;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  if (G.pw.spread) {
    ctx.beginPath();
    ctx.arc(rx, ry, 30, -2.4, -0.74);
    ctx.strokeStyle = ECOL.pu;
    ctx.stroke();
  }
  /* how hot the cannons are: an arc filling under the reticle, red as they near the limit, dashed while they're locked */
  const heat = G.heat ?? 0;
  if (heat > 0.25) {
    ctx.beginPath();
    ctx.arc(rx, ry, 30, Math.PI - 0.6, Math.PI - 0.6 - (Math.PI - 1.2) * heat, true);
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (hot()) ctx.setLineDash([4, 4]);
    ctx.strokeStyle = heat > 0.8 || hot() ? '#ff5a3d' : '#ffb347';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.fillStyle = c;
  ctx.fillRect(rx - 1.5, ry - 1.5, 3, 3);
}
