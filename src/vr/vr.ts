/* The game in a VR headset (Meta Quest and other WebXR headsets), in the VR edition only (vr.html).

   The game runs exactly as on the flat screen: the same update, the same camera on the rail, the same paint queue
   for the landscape and the same recorded models for enemies, bosses and fighters (render.ts, renderVR). This
   module turns those, which are all in camera space (x right, y up, z forward), into a Three.js scene around the
   player's head, which sits at the camera. Three.js looks down -z, so z flips on the way in.

   Comfort: the view never rolls, shakes or swerves (render.ts treats VR like Reduce motion), there are no speed
   lines, and the hit flash is a faint tint rather than a flash of the whole frame.

   Controls: point a controller to aim and pull its trigger to fire. With a controller in each hand, each fires
   its own cannon (left hand the left cannon) at what it points at, from the gun in that hand; the pause menu can
   link both cannons to one hand, as they are with one controller. Grip fires the special weapon where that hand
   points. A is the
   nova, B pauses. X calls the satellite strike, Y the airstrike. Thumbstick left or right leans toward a hidden
   path, click it to side-step, flick it up to change special weapon and down for the deflector. Menus and the
   HUD float in front of you; point at a menu button and pull the trigger, or flick a thumbstick to move between
   buttons and press A. How to play, on the title and pause menus, shows the controller with each button labelled. */
import * as THREE from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { ECOL, F, GUN, H, isSpecial, PAL, SPEC, SPECIALS, W } from '../config';
import { FLARE_COL, FLARE_T, flarePos } from '../game/flares';
import { barrelRoll, dodge, nova, target } from '../game/combat';
import { cycleSpecial, fireSpecial, toggleDeflector } from '../game/special';
import { callAirstrike, callSatellite } from '../game/support';
import { X, Y } from '../level/track';
import { step } from '../loop';
import { C, cs, toScr } from '../render/camera';
import { aimSide, FILLB, paintQueue } from '../render/world';
import { P, S, THM } from '../settings';
import { G, inp, mode } from '../state';
import type { V2, V3 } from '../types';
import { act, CALLOUTS, GUIDE, menuNow, pause, vrRelabel, type Action } from '../ui/menu';
import { vr } from './flag';
import { Gun } from './guns';
import { drawKeyboard, kb, KEYS, moveKey, openKeyboard, pressKey } from './keyboard';

/* ---------- colours ---------- */

const CC = new Map<string, THREE.Color>();
/** a CSS colour as a Three.js colour (linear), cached; an alpha suffix is dropped */
function rgb(css: string): THREE.Color {
  let c = CC.get(css);
  if (!c) {
    c = new THREE.Color();
    c.setStyle(css[0] === '#' && css.length === 9 ? css.slice(0, 7) : css);
    CC.set(css, c);
  }
  return c;
}
const WHITE = new THREE.Color(1, 1, 1);

/* ---------- batches rebuilt every frame ---------- */

/** every line material, so they all follow the headset's resolution */
const LINE_MATS: { m: LineMaterial; w: number }[] = [];
function lineMat(w: number, additive = true) {
  const m = new LineMaterial({
    vertexColors: true,
    linewidth: w,
    transparent: additive,
    depthWrite: !additive,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    toneMapped: false,
  });
  LINE_MATS.push({ m, w });
  return m;
}

/** glowing line segments, one draw call; colour times brightness, added on top of what's behind */
class Lines {
  n = 0;
  readonly pos: Float32Array;
  readonly col: Float32Array;
  readonly geo = new LineSegmentsGeometry();
  readonly mesh: LineSegments2;
  constructor(
    readonly cap: number,
    width: number,
  ) {
    this.pos = new Float32Array(cap * 6);
    this.col = new Float32Array(cap * 6);
    this.geo.setPositions(this.pos);
    this.geo.setColors(this.col);
    this.mesh = new LineSegments2(this.geo, lineMat(width));
    this.mesh.frustumCulled = false;
  }
  /** a segment between two camera-space points */
  add(a: V3, b: V3, c: THREE.Color, k: number) {
    if (this.n >= this.cap || k < 0.01) return;
    const i = this.n++ * 6,
      p = this.pos,
      q = this.col;
    p[i] = a[0];
    p[i + 1] = a[1];
    p[i + 2] = -a[2];
    p[i + 3] = b[0];
    p[i + 4] = b[1];
    p[i + 5] = -b[2];
    q[i] = q[i + 3] = c.r * k;
    q[i + 1] = q[i + 4] = c.g * k;
    q[i + 2] = q[i + 5] = c.b * k;
  }
  /** a closed or open polyline */
  poly(pts: V3[], c: THREE.Color, k: number, closed = false) {
    for (let i = 1; i < pts.length; i++) this.add(pts[i - 1], pts[i], c, k);
    if (closed && pts.length > 2) this.add(pts[pts.length - 1], pts[0], c, k);
  }
  flush() {
    for (const name of ['instanceStart', 'instanceColorStart']) {
      const buf = (this.geo.attributes[name] as THREE.InterleavedBufferAttribute).data;
      buf.clearUpdateRanges();
      buf.addUpdateRange(0, this.n * 6);
      buf.needsUpdate = true;
    }
    this.geo.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    this.n = 0;
  }
}

/** dark solid faces (tunnel walls, the fork wall), which hide what's behind them */
class Fills {
  n = 0;
  readonly pos: Float32Array;
  readonly col: Float32Array;
  readonly geo = new THREE.BufferGeometry();
  readonly mesh: THREE.Mesh;
  constructor(readonly cap: number) {
    this.pos = new Float32Array(cap * 9);
    this.col = new Float32Array(cap * 9);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(
      this.geo,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        /* pushed back a touch, so the glowing edges along them stay in front */
        polygonOffset: true,
        polygonOffsetFactor: 2,
        polygonOffsetUnits: 2,
        toneMapped: false,
      }),
    );
    this.mesh.frustumCulled = false;
  }
  tri(a: V3, b: V3, c: V3, col: THREE.Color, k: number) {
    if (this.n >= this.cap) return;
    const i = this.n++ * 9,
      p = this.pos,
      q = this.col;
    for (const [j, v] of [
      [0, a],
      [3, b],
      [6, c],
    ] as const) {
      p[i + j] = v[0];
      p[i + j + 1] = v[1];
      p[i + j + 2] = -v[2];
      q[i + j] = col.r * k;
      q[i + j + 1] = col.g * k;
      q[i + j + 2] = col.b * k;
    }
  }
  /** a convex polygon, as a fan */
  poly(pts: V3[], col: THREE.Color, k: number) {
    for (let i = 2; i < pts.length; i++) this.tri(pts[0], pts[i - 1], pts[i], col, k);
  }
  flush() {
    for (const name of ['position', 'color']) {
      const a = this.geo.attributes[name] as THREE.BufferAttribute;
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * 9);
      a.needsUpdate = true;
    }
    this.geo.setDrawRange(0, this.n * 3);
    this.mesh.visible = this.n > 0;
    this.n = 0;
  }
}

/** soft round glows (joints, plasma, explosions, hearts), sized in metres so they shrink with distance */
class Glows {
  n = 0;
  readonly pos: Float32Array;
  readonly tint: Float32Array;
  readonly size: Float32Array;
  readonly geo = new THREE.BufferGeometry();
  readonly mat = new THREE.ShaderMaterial({
    uniforms: { scale: { value: 800 } },
    vertexShader: `attribute float size; attribute vec3 tint; varying vec3 vT; uniform float scale;
      void main() {
        vT = tint;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(size * scale / max(0.05, -mv.z), 1.0, 256.0);
      }`,
    fragmentShader: `varying vec3 vT;
      void main() {
        float a = clamp(1.0 - length(gl_PointCoord - 0.5) * 2.0, 0.0, 1.0);
        gl_FragColor = vec4(vT * a * a, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  readonly mesh: THREE.Points;
  constructor(readonly cap: number) {
    this.pos = new Float32Array(cap * 3);
    this.tint = new Float32Array(cap * 3);
    this.size = new Float32Array(cap);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('tint', new THREE.BufferAttribute(this.tint, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Points(this.geo, this.mat);
    this.mesh.frustumCulled = false;
  }
  add(v: V3, size: number, c: THREE.Color, k: number) {
    if (this.n >= this.cap || k < 0.01) return;
    const i = this.n++,
      j = i * 3;
    this.pos[j] = v[0];
    this.pos[j + 1] = v[1];
    this.pos[j + 2] = -v[2];
    this.tint[j] = c.r * k;
    this.tint[j + 1] = c.g * k;
    this.tint[j + 2] = c.b * k;
    this.size[i] = size;
  }
  flush() {
    for (const name of ['position', 'tint', 'size']) {
      const a = this.geo.attributes[name] as THREE.BufferAttribute;
      a.needsUpdate = true;
    }
    this.geo.setDrawRange(0, this.n);
    this.mesh.visible = this.n > 0;
    this.n = 0;
  }
}

/* ---------- floating panels: the menu and the HUD ---------- */

interface Panel {
  cv: HTMLCanvasElement;
  x: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
  mesh: THREE.Mesh;
  w: number;
  h: number;
}
function panel(w: number, h: number, cw: number, ch: number): Panel {
  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    /* always on top of the scene, so nothing in the tunnel can hide a menu or the HUD */
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  mesh.renderOrder = 10;
  return { cv, x: cv.getContext('2d')!, tex, mesh, w, h };
}
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** wrap text to a width, as lines */
function wrap(x: CanvasRenderingContext2D, text: string, width: number) {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const t = line ? `${line} ${word}` : word;
    if (x.measureText(t).width > width && line) {
      out.push(line);
      line = word;
    } else line = t;
  }
  if (line) out.push(line);
  return out;
}

/* the menu: 1.6 m square, 2.4 m in front of where you started, at eye height */
const MENU_Z = -2.4,
  MENU_Y = 0;
let menuP: Panel,
  hudP: Panel,
  hudR: Panel,
  /** the buttons as drawn on the menu canvas, for pointing at */
  menuRects: { a: string; x: number; y: number; w: number; h: number }[] = [],
  /** the button pointed at or picked with a thumbstick */
  hover = -1,
  drawnMenu = '',
  drawnHud = '';

/** the actions the VR menu offers: full screen and the trophy list make no sense in the headset */
const vrBtns = () => menuNow.btns.filter((b) => b[1] !== 'fs' && b[1] !== 'trophies');

/* the controller picture for the instructions (Meta's art: public/controls/NOTICE.txt), loaded the first time
   they're opened; the menu is drawn again once it arrives */
let ctrlImg: HTMLImageElement | null = null;
function ctrlPic() {
  if (!ctrlImg) {
    ctrlImg = new Image();
    ctrlImg.onload = () => (drawnMenu = '');
    ctrlImg.src = '/controls/quest-touch-plus.png';
  }
  return ctrlImg.complete && ctrlImg.naturalWidth ? ctrlImg : null;
}

let menuV = -1;
function drawMenu() {
  /* a new menu starts with its first button picked, for the thumbstick */
  if (menuNow.v !== menuV) {
    menuV = menuNow.v;
    hover = 0;
    kb.open = false;
  }
  /* the keyboard only belongs to the pause menu */
  if (kb.open && mode !== 'pause') kb.open = false;
  const btns = vrBtns(),
    key = kb.open
      ? `kb|${hover}|${kb.text}|${kb.note}`
      : `${menuNow.v}|${hover}|${btns.map((b) => b[0]).join()}`;
  if (key === drawnMenu) return;
  drawnMenu = key;
  const { x, cv } = menuP,
    pad = 64,
    inner = cv.width - pad * 2;
  x.clearRect(0, 0, cv.width, cv.height);
  x.fillStyle = 'rgba(3, 6, 14, 0.94)';
  x.strokeStyle = GUN;
  x.lineWidth = 6;
  x.beginPath();
  x.roundRect(3, 3, cv.width - 6, cv.height - 6, 28);
  x.fill();
  x.stroke();
  if (kb.open) {
    drawKeyboard(x, cv, hover, FONT);
    menuRects = KEYS.map((k) => ({ a: k.k, x: k.x, y: k.y, w: k.w, h: k.h }));
    menuP.tex.needsUpdate = true;
    return;
  }
  x.textBaseline = 'alphabetic';
  x.fillStyle = '#ffffff';
  x.font = `700 68px ${FONT}`;
  x.fillText(menuNow.title, pad, 120);
  let y = 190;
  /* the instructions: the controller picture, light on the dark panel, then the controls in smaller type */
  const guide = menuNow.title === GUIDE,
    pic = guide ? ctrlPic() : null;
  if (pic) {
    const w = inner * 0.5,
      h = (w * pic.height) / pic.width,
      ox = pad + (inner - w) / 2,
      oy = 180,
      k = w / pic.width;
    x.save();
    x.filter = 'invert(1)';
    x.drawImage(pic, ox, oy, w, h);
    x.restore();
    /* each button labelled, as on the flat screen */
    x.strokeStyle = GUN;
    x.fillStyle = GUN;
    x.lineWidth = 3;
    x.font = `600 24px ${FONT}`;
    for (const [t, bx, by, lx, ly] of CALLOUTS) {
      const end = lx < bx - 40 ? 'right' : lx > bx + 40 ? 'left' : 'center';
      x.beginPath();
      x.moveTo(ox + bx * k, oy + by * k);
      x.lineTo(ox + lx * k, oy + (ly + 6) * k);
      x.stroke();
      x.beginPath();
      x.arc(ox + bx * k, oy + by * k, 6, 0, Math.PI * 2);
      x.stroke();
      x.textAlign = end;
      x.fillText(t, ox + lx * k + (end === 'right' ? -6 : end === 'left' ? 6 : 0), oy + ly * k);
    }
    x.textAlign = 'left';
    x.fillStyle = '#d8f6ff';
    y = oy + h + 50;
  }
  x.font = `400 ${guide ? 30 : 36}px ${FONT}`;
  x.fillStyle = '#d8f6ff';
  for (const l of wrap(x, menuNow.text, inner).slice(0, guide ? 11 : 6)) {
    x.fillText(l, pad, y);
    y += guide ? 40 : 48;
  }
  y += 16;
  menuRects = [];
  x.font = `600 40px ${FONT}`;
  btns.forEach(([label, a], i) => {
    const r = { a, x: pad, y, w: inner, h: 84 };
    menuRects.push(r);
    x.beginPath();
    x.roundRect(r.x, r.y, r.w, r.h, 14);
    if (i === hover) {
      x.fillStyle = GUN;
      x.fill();
      x.fillStyle = '#00141c';
    } else {
      x.lineWidth = 4;
      x.strokeStyle = GUN;
      x.stroke();
      x.fillStyle = '#ffffff';
    }
    x.fillText(label, r.x + 32, r.y + 56);
    y += r.h + 18;
  });
  x.font = `400 30px ${FONT}`;
  x.fillStyle = '#b4c8d2';
  for (const l of wrap(
    x,
    'Point at a button and pull the trigger, or flick a thumbstick up or down and press A.',
    inner,
  )) {
    y += 40;
    if (y < cv.height - 24) x.fillText(l, pad, y);
  }
  menuP.tex.needsUpdate = true;
}

const ROMAN = ['', 'I', 'II', 'III', 'IV'];
/** whether you've used the special controls in this session, so their tips stop showing */
const used = { fire: false, swap: false };
/** a controls tip for the HUD's bottom line, until you've used what it describes */
function tip() {
  if (G.cue) return 'Point up to climb over the building';
  if (!G.ssel || !G.sp[G.ssel]) return '';
  if (!used.fire) return `Squeeze a grip to fire ${SPEC[G.ssel].name}`;
  if (!used.swap && SPECIALS.filter((k) => G.sp[k] > 0).length > 1) return 'Push a thumbstick up to switch special';
  return '';
}
/** the radio call on the flat screen, if one is showing */
function radioText() {
  const el = document.getElementById('h-radio');
  if (!el || el.hidden) return '';
  return `${el.querySelector('b')?.textContent ?? ''} ${el.querySelector('span')?.textContent ?? ''}`.trim();
}
/* The HUD: two displays like a fighter jet's, low at your left and right, angled toward you and clear of where
   you aim, so nothing ever covers the fight. Left: flight data (sector, score, shield, nova, cannon). Right:
   weapons (special, deflector) and messages from base. Thin cyan strokes and corner brackets on dark glass, white
   values, amber for warnings and messages; every reading is spelled out in words or numbers as well as drawn. */
const AMBER = '#ffd23d',
  DIM = '#8fb3c0',
  RED = '#ff5a5a';
/** the display's frame: dark glass, corner brackets and a title tab */
function mfd(x: CanvasRenderingContext2D, w: number, h: number, title: string) {
  x.clearRect(0, 0, w, h);
  x.fillStyle = 'rgba(2, 8, 14, 0.62)';
  x.fillRect(8, 8, w - 16, h - 16);
  x.strokeStyle = GUN;
  x.lineWidth = 2;
  x.globalAlpha = 0.45;
  x.strokeRect(8, 8, w - 16, h - 16);
  x.globalAlpha = 1;
  x.lineWidth = 5;
  const c = 34;
  for (const [px, py, dx, dy] of [
    [6, 6, 1, 1],
    [w - 6, 6, -1, 1],
    [6, h - 6, 1, -1],
    [w - 6, h - 6, -1, -1],
  ]) {
    x.beginPath();
    x.moveTo(px, py + dy * c);
    x.lineTo(px, py);
    x.lineTo(px + dx * c, py);
    x.stroke();
  }
  x.font = `700 26px ${FONT}`;
  x.fillStyle = GUN;
  x.textAlign = 'center';
  x.fillText(title, w / 2, 40);
  x.textAlign = 'left';
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(w / 2 - 120, 52);
  x.lineTo(w / 2 + 120, 52);
  x.stroke();
}
/** a label at the left and its value at the right of one row */
function row(x: CanvasRenderingContext2D, w: number, y: number, label: string, value: string, col = '#ffffff') {
  x.font = `600 26px ${FONT}`;
  x.fillStyle = DIM;
  x.fillText(label, 30, y);
  const lw = x.measureText(label).width;
  x.font = `700 38px ${FONT}`;
  x.fillStyle = col;
  x.textAlign = 'right';
  for (let px = 38; px > 22 && x.measureText(value).width > w - 210; px -= 2) x.font = `700 ${px - 2}px ${FONT}`;
  x.fillText(value, w - 30, y);
  /* a faint dotted leader from the label to its value, to read across */
  const vx = w - 30 - x.measureText(value).width - 14;
  if (vx > 30 + lw + 14) {
    x.fillStyle = DIM;
    x.globalAlpha = 0.5;
    for (let px = 30 + lw + 14; px < vx; px += 12) x.fillRect(px, y - 8, 4, 3);
    x.globalAlpha = 1;
  }
  x.textAlign = 'left';
}
/** a bar with tick marks, filled to k (0 to 1), in n segments if given */
function bar(x: CanvasRenderingContext2D, bx: number, y: number, bw: number, k: number, col: string, n = 10) {
  const g = 4,
    sw = (bw - g * (n - 1)) / n;
  for (let i = 0; i < n; i++) {
    const on = k * n > i + 0.01;
    x.fillStyle = col;
    x.strokeStyle = col;
    x.lineWidth = 2;
    if (on) x.fillRect(bx + i * (sw + g), y, sw, 18);
    else {
      x.globalAlpha = 0.45;
      x.strokeRect(bx + i * (sw + g) + 1, y + 1, sw - 2, 16);
      x.globalAlpha = 1;
    }
  }
}
function drawHud() {
  const sh = G.shield,
    spec = G.ssel && G.sp[G.ssel] ? `${SPEC[G.ssel].name} ×${G.sp[G.ssel]}` : 'None',
    df = G.df ? 'On' : G.de < 0.2 ? 'Charging' : 'Ready',
    msg = (G.cue ? tip() : '') || radioText() || tip(),
    key = `${G.sector}|${G.score}|${G.combo}|${sh}|${G.bombs}|${G.tier}|${G.ammo}|${spec}|${df}|${Math.round(G.de * 10)}|${msg}`;
  if (key === drawnHud) return;
  drawnHud = key;
  /* left: flight data */
  {
    const { x, cv } = hudP,
      w = cv.width;
    mfd(x, w, cv.height, 'FLIGHT');
    row(x, w, 100, 'Sector', String(G.sector));
    row(x, w, 150, 'Score', G.score.toLocaleString());
    row(x, w, 200, 'Combo', G.combo > 1 ? `×${G.combo}` : '—', G.combo > 1 ? AMBER : '#ffffff');
    row(x, w, 260, 'Shield', `${sh}/5`, sh <= 1 ? RED : '#ffffff');
    bar(x, 30, 276, w - 60, sh / 5, sh <= 1 ? RED : GUN, 5);
    row(x, w, 346, 'Nova', String(G.bombs));
    row(x, w, 396, 'Cannon', `Mk ${ROMAN[G.tier] ?? G.tier}${G.tier > 1 ? ` · ${G.ammo}` : ''}`);
    hudP.tex.needsUpdate = true;
  }
  /* right: weapons, and messages from base */
  {
    const { x, cv } = hudR,
      w = cv.width;
    mfd(x, w, cv.height, 'WEAPONS');
    row(x, w, 100, 'Special', spec, G.ssel && G.sp[G.ssel] ? GUN : DIM);
    row(x, w, 160, 'Deflector', `${df} ${Math.round(G.de * 10) * 10}%`, G.df ? GUN : '#ffffff');
    bar(x, 30, 176, w - 60, G.de, G.df ? GUN : DIM);
    if (msg) {
      x.strokeStyle = AMBER;
      x.lineWidth = 2;
      x.strokeRect(22, 222, w - 44, cv.height - 244);
      x.font = `700 22px ${FONT}`;
      x.fillStyle = AMBER;
      x.fillText(radioText() ? '◆ BASE' : '◆ TIP', 36, 252);
      x.font = `600 28px ${FONT}`;
      x.fillStyle = '#fff3c4';
      wrap(x, msg, w - 80)
        .slice(0, 5)
        .forEach((l, i) => x.fillText(l, 36, 290 + i * 34));
    }
    hudR.tex.needsUpdate = true;
  }
}

/* ---------- the scene ---------- */

let renderer: THREE.WebGLRenderer | null = null,
  session: XRSession | null = null;
const scene = new THREE.Scene(),
  cam = new THREE.PerspectiveCamera(70, 1, 0.05, 3000),
  core = new Lines(24000, 2),
  halo = new Lines(12000, 7),
  fills = new Fills(12000),
  glows = new Glows(6000),
  /* a faint tint round your head when you're hit */
  hurtMat = new THREE.MeshBasicMaterial({
    color: 0xff2e2e,
    transparent: true,
    opacity: 0,
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
  }),
  hurtMesh = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), hurtMat),
  /* the menu cursor: a ring where the ray meets the panel */
  cursor = new THREE.Mesh(
    new THREE.RingGeometry(0.014, 0.024, 24),
    new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, depthWrite: false, toneMapped: false }),
  );
scene.background = new THREE.Color(0x000000);
halo.mesh.renderOrder = 1;
core.mesh.renderOrder = 2;
glows.mesh.renderOrder = 3;
hurtMesh.renderOrder = 9;
cursor.renderOrder = 11;
scene.add(fills.mesh, halo.mesh, core.mesh, glows.mesh, hurtMesh, cursor);

/** camera space → screen point at depth d (for effects, which live on the flat screen) */
const scr = (x: number, y: number, d: number): V3 => [((x - W / 2) / F) * d, (-(y - H / 2) / F) * d, d];
const lerp = (a: V3, b: V3, t: number): V3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** the landscape: the flat view's paint queue, as dark faces and glowing edges */
function buildWorld() {
  const p = P(),
    bone = S.pal === 'bone',
    al = 1 - (G.arena || 0) * 0.85,
    fl = bone ? FILLB : THM().fill;
  for (const q of paintQueue()) {
    const k = q.dz < 35 ? 0 : q.dz < 85 ? 1 : q.dz < 150 ? 2 : 3,
      lc = rgb(q.col || p[k]);
    if (q.bulk) {
      /* the fork wall: a solid face with two tunnel mouths, the way you're heading outlined in cyan and the
         bonus mouth glowing gold */
      const B = q.bulk,
        flat = (pl: V3[]) => pl.map((v) => new THREE.Vector2(v[0], v[1])),
        all = [B.outer, ...B.holes].flat(),
        tris = THREE.ShapeUtils.triangulateShape(flat(B.outer), B.holes.map(flat)),
        fc = rgb(fl[k]);
      for (const [a, b, c] of tris) fills.tri(all[a], all[b], all[c], fc, 1);
      core.poly(B.outer, lc, al, true);
      const sel = B.f.s || aimSide(B.f);
      B.holes.forEach((h, i) => {
        const sd = i ? 1 : -1,
          mid = h.reduce<V3>(
            (m, v) => [m[0] + v[0] / h.length, m[1] + v[1] / h.length, m[2] + v[2] / h.length],
            [0, 0, 0],
          );
        if (sd === B.f.rich && !B.f.s) glows.add(mid, 7, rgb(ECOL.pu), 0.5);
        if (sd === sel) {
          core.poly(h, rgb(GUN), 1.4, true);
          halo.poly(h, rgb(GUN), 0.5, true);
        } else core.poly(h, lc, al, true);
      });
    }
    if (q.quads.length) {
      const fc = rgb(q.fill || fl[k]);
      for (const [poly, a] of q.quads) fills.poly(poly, fc, Math.max(1, Math.round(a * 4)) / 4);
    }
    const near = q.dz < 60;
    for (const l of q.lines) {
      const w = l[2] ?? 1;
      if (w < 0.02) continue;
      const b = (al * Math.max(1, Math.min(4, Math.round(w * 4)))) / 4;
      core.add(l[0], l[1], lc, b * 1.3);
      if (near || q.col) halo.add(l[0], l[1], lc, b * 0.22);
    }
    if (q.nodes.length && q.dz < 90) for (const v of q.nodes) glows.add(v, 0.45, rgb(p[0]), 1);
  }
}
/** distant hills and the horizon all the way round, over the open range */
function buildSky() {
  const sk = G.sk;
  if (!sk || sk.f < 0.01) return;
  const p = P(),
    h = G.L.hills,
    R = 900,
    at = (bearing: number, lift: number): V3 => {
      const rel = bearing - C.yaw,
        e = lift - C.pitch,
        ce = Math.cos(e);
      return [Math.sin(rel) * ce * R, Math.sin(e) * R, Math.cos(rel) * ce * R];
    };
  const hc = rgb(p[2]),
    zc = rgb(p[3]);
  let prev: V3 | null = null,
    prevZ: V3 | null = null;
  for (let i = 0; i <= 72; i++) {
    const b = ((i * 5 - 180) * Math.PI) / 180,
      v = at(b, Math.atan((h[i % 72] * 2.2) / F)),
      z = at(b, 0);
    if (prev && prevZ) {
      core.add(prev, v, hc, sk.f);
      core.add(prevZ, z, zc, sk.f);
    }
    prev = v;
    prevZ = z;
  }
}

/** enemies, bosses, fighters, the supply drop and the satellite beam, from the renderer's recording */
function buildParts() {
  for (const p of vr.parts) {
    const c = p.hot ? WHITE : rgb(p.col),
      k = Math.min(1.6, 0.6 + p.lw * 0.6);
    for (let i = 0; i < p.e.length; i += 2) {
      const a = p.v[p.e[i]],
        b = p.v[p.e[i + 1]];
      if (!a || !b) continue;
      core.add(a, b, c, k);
      halo.add(a, b, c, p.tube ? 0.55 : 0.3);
    }
    if (p.core) glows.add(p.core.at, p.core.r * 4, rgb(p.col), 1);
    /* the boss parts you shoot are solid, and flash white when struck */
    if (p.faces && p.fill) {
      const fc = p.flash ? FC.copy(rgb(p.fill)).lerp(WHITE, Math.min(1, p.flash)) : rgb(p.fill);
      for (const f of p.faces) {
        const pts = f.map((j) => p.v[j]);
        if (pts.every(Boolean)) fills.poly(pts, fc, 1);
      }
    }
  }
}
const FC = new THREE.Color();

/** power-ups, enemy plasma, explosions and your cannon fire */
function buildObjects(gun: V3) {
  const pu = rgb(ECOL.pu),
    gc = rgb(GUN);
  for (const o of G.en) {
    if (o.type !== 'pu' || o.gone || o.sx == null) continue;
    /* the gold hex (or cyan diamond for a special weapon), spinning, always facing you */
    const c = cs(X(o.z) + o.ox, Y(o.z) + o.oy, o.z),
      sp = isSpecial(o.kind ?? 'shield'),
      nv = sp ? 4 : 6,
      sq = 0.55 + 0.45 * Math.abs(Math.cos(o.t * 2)),
      s = o.hit > 0 ? 1.25 : 1,
      ring: V3[] = [];
    for (let i = 0; i < nv; i++) {
      const a = sp ? (i * Math.PI) / 2 : (i * Math.PI) / 3 + Math.PI / 6;
      ring.push([c[0] + Math.cos(a) * (sp ? 2 : 1.7) * sq * s, c[1] + Math.sin(a) * (sp ? 2 : 1.7) * s, c[2]]);
    }
    core.poly(ring, WHITE, 1, true);
    halo.poly(ring, sp ? gc : pu, 0.8, true);
    glows.add(c, 3, sp ? gc : pu, 0.35);
  }
  const bul = rgb(ECOL.bul),
    hot = rgb('#ffb36b');
  for (const b of G.bul) {
    if (b.gone) continue;
    const c = cs(b.x, b.y, b.z);
    if (c[2] < 0.3) continue;
    glows.add(c, 1.6, bul, 1);
    glows.add(c, 0.55, hot, 1);
    core.add(cs(b.x - b.vx * 0.18, b.y - b.vy * 0.18, b.z - b.vz * 0.18), c, bul, 0.7);
  }
  /* decoy flares, with a short trail */
  const flc = rgb(FLARE_COL);
  for (const f of G.fl ?? []) {
    const p = flarePos(f),
      c = cs(...p),
      fade = Math.min(1, (FLARE_T - f.t) / 0.5);
    if (c[2] < 0.3) continue;
    glows.add(c, 2.2, flc, fade);
    glows.add(c, 0.6, WHITE, fade);
    core.add(cs(p[0] - f.vx * 0.12, p[1] - f.vy * 0.12 + 0.6, p[2] + 0.8), c, flc, 0.5 * fade);
  }
  /* effects live on the flat screen; they're placed at 30 m along the same line of sight */
  const D = 30,
    u = D / F;
  for (const e of G.fx) {
    if (e.t < 0) continue;
    const k = e.t / e.life,
      a = 1 - k,
      col = rgb(e.col ?? '#ffffff'),
      at = scr(e.x, e.y, D);
    if (e.k === 'flash') glows.add(at, (e.r ?? 20) * u * 2, col, a);
    else if (e.k === 'ball') glows.add(at, (e.r ?? 20) * u * (1 + k), col, a * 0.6);
    else if (e.k === 'spark' && e.vx != null && e.vy != null)
      core.add(at, scr(e.x - e.vx * 0.03, e.y - e.vy * 0.03, D), col, a * 1.4);
    else if (e.k === 'shard') {
      const l = (e.l ?? 6) / 2,
        ca = Math.cos(e.a ?? 0) * l,
        sa = Math.sin(e.a ?? 0) * l;
      core.add(scr(e.x - ca, e.y - sa, D), scr(e.x + ca, e.y + sa, D), col, a);
    } else if (e.k === 'ring') {
      const r = ((e.r ?? 10) + (e.gr ?? 0) * k) * u,
        pts: V3[] = [];
      for (let i = 0; i < 24; i++) {
        const t = (i / 24) * Math.PI * 2;
        pts.push([at[0] + Math.cos(t) * r, at[1] + Math.sin(t) * r, D]);
      }
      core.poly(pts, col, a, true);
    }
  }
  /* seekers, the swarm and the nuke: they fly on the flat view's screen, so each is placed along that line of
     sight, at a depth that runs from your hand out to its target as it flies */
  const nk = rgb('#ffd23d');
  for (const m of G.ms) {
    if (m.gone) continue;
    const small = m.kind === 'swarm',
      nuke = m.kind === 'nuke',
      c = nuke ? nk : gc,
      d = 4 + ((m.o?.cz ?? (nuke ? 70 : 45)) - 4) * Math.min(1, m.t / (nuke ? 1.4 : 0.7)),
      head = scr(m.x, m.y, d),
      tr = m.trail;
    for (let i = 1; i < tr.length; i++) {
      const a = i / tr.length;
      halo.add(scr(tr[i - 1][0], tr[i - 1][1], d), scr(tr[i][0], tr[i][1], d), c, a * (small ? 0.5 : 0.9));
    }
    const tail = tr.length ? scr(tr[tr.length - 1][0], tr[tr.length - 1][1], d) : head;
    core.add(tail, head, WHITE, 1);
    glows.add(head, (small ? 0.5 : nuke ? 2.4 : 1) * (d / 20), c, 1);
    glows.add(head, (small ? 0.2 : nuke ? 0.8 : 0.35) * (d / 20), WHITE, 1);
  }
  /* the laser: a beam from each gun to where you aim */
  if (G.lz > 0) {
    const fade = Math.min(1, G.lz / 0.3, (2.5 - G.lz) / 0.15 + 0.2),
      t = target(),
      end = scr(inp.rx, inp.ry, t?.cz ?? 60);
    for (const h of hands.length ? hands : [null]) {
      const from = (h && h.src && h.tip) || gun;
      halo.add(from, end, gc, 1.6 * fade);
      core.add(from, end, WHITE, 1.4 * fade);
    }
    glows.add(end, 2.5, gc, 0.8 * fade);
  }
  /* each bolt flies from the gun in your hand to what it was fired at */
  for (const b of G.bo) {
    const k = Math.min(1, b.t / b.dur),
      end = scr(b.x1, b.y1, b.o?.cz ?? 40),
      from = (b.g !== undefined && hands.find((h) => h.c === b.g)?.tip) || gun,
      head = lerp(from, end, k),
      tail = lerp(from, end, Math.max(0, k - 0.35)),
      tw = 1 + ((b.tier || 1) - 1) * 0.18;
    halo.add(tail, head, gc, 0.6 * tw);
    core.add(tail, head, WHITE, 1.2);
    glows.add(head, 0.9 * tw, gc, 1);
  }
}

/* ---------- controllers ---------- */

interface Hand {
  grp: THREE.Group;
  src: XRInputSource | null;
  /** buttons held last frame */
  was: boolean[];
  /** thumbstick flicked up or down last frame, waiting to come back to the middle */
  flick: number;
  /** the same, left or right */
  fx: number;
  trig: boolean;
  /** the cannon this hand fires when each hand has its own: 0 left, 1 right */
  c: number;
  /** where this hand points, on the flat view's screen, and the muzzle of its gun, this frame */
  aim: V2 | null;
  tip: V3 | null;
  gun: Gun;
}
let hands: Hand[] = [],
  /** the hand that aims: the last one to pull its trigger */
  aimH = 1;

function setupHands(r: THREE.WebGLRenderer) {
  hands = [0, 1].map((i) => {
    const grp = r.xr.getController(i),
      h: Hand = { grp, src: null, was: [], flick: 0, fx: 0, trig: false, c: i, aim: null, tip: null, gun: new Gun(lineMat) };
    grp.add(h.gun.root);
    grp.addEventListener('connected', (e) => {
      h.src = (e as unknown as { data: XRInputSource }).data;
      if (h.src.handedness === 'right') aimH = i;
      h.c = h.src.handedness === 'left' ? 0 : 1;
    });
    grp.addEventListener('disconnected', () => {
      h.src = null;
      h.trig = false;
      inp.gFire[h.c] = false;
    });
    grp.addEventListener('selectstart', () => {
      h.trig = true;
      if (mode === 'play') {
        aimH = i;
        inp.pFire = inp.gFire[h.c] = true;
        inp.cool = Math.min(inp.cool, 0);
        inp.gCool[h.c] = Math.min(inp.gCool[h.c], 0);
      } else {
        aimH = i;
        pickHover();
        choose(hover);
      }
    });
    grp.addEventListener('selectend', () => {
      h.trig = false;
      inp.gFire[h.c] = false;
      inp.pFire = hands.some((x) => x.trig);
    });
    scene.add(grp);
    return h;
  });
}

const tmpP = new THREE.Vector3(),
  tmpD = new THREE.Vector3(),
  tmpM = new THREE.Vector3();
/** a hand's pointing ray, in camera space */
function ray(h: Hand): { o: V3; d: V3 } | null {
  if (!h.src) return null;
  h.grp.updateMatrixWorld();
  tmpP.setFromMatrixPosition(h.grp.matrixWorld);
  tmpD.set(0, 0, -1).transformDirection(h.grp.matrixWorld);
  return { o: [tmpP.x, tmpP.y, -tmpP.z], d: [tmpD.x, tmpD.y, -tmpD.z] };
}

/** pick a menu button, or a key on the keyboard */
function choose(i: number) {
  const b = menuRects[i];
  if (!b) return;
  if (kb.open) {
    const r = pressKey(b.a);
    buzz(0.15, 15);
    if (r === 'close') closeKeyboard();
    else if (r) {
      /* a good code: back to the game, where it takes effect */
      closeKeyboard();
      act('resume');
      r();
      buzz(0.6, 120);
    }
    drawnMenu = '';
    return;
  }
  if (b.a === 'code') {
    openKeyboard();
    hover = 0;
  } else act(b.a as Action);
}
function closeKeyboard() {
  kb.open = false;
  /* back on the menu, with the Cheat code button picked */
  hover = Math.max(0, vrBtns().findIndex((b) => b[1] === 'code'));
  drawnMenu = '';
}

/** which menu button the aiming hand points at, and where on the panel */
function pickHover(): V3 | null {
  const r = ray(hands[aimH]) ?? ray(hands[1 - aimH]);
  if (!r || r.d[2] <= 0.05) return null;
  /* the panel faces you at -MENU_Z metres in camera space */
  const t = (-MENU_Z - r.o[2]) / r.d[2],
    hx = r.o[0] + r.d[0] * t,
    hy = r.o[1] + r.d[1] * t,
    u = ((hx + menuP.w / 2) / menuP.w) * menuP.cv.width,
    v = ((menuP.h / 2 - (hy - MENU_Y)) / menuP.h) * menuP.cv.height;
  if (u < 0 || v < 0 || u > menuP.cv.width || v > menuP.cv.height) return null;
  const i = menuRects.findIndex((b) => u >= b.x && u <= b.x + b.w && v >= b.y && v <= b.y + b.h);
  if (i >= 0) hover = i;
  return [hx, hy, -MENU_Z];
}

/** a short buzz in one controller */
function pulse(h: Hand, strength: number, ms: number) {
  const a = h.src?.gamepad?.hapticActuators?.[0] as { pulse?: (v: number, ms: number) => void } | undefined;
  a?.pulse?.(strength, ms);
}
/** a short buzz in every controller */
function buzz(strength: number, ms: number) {
  for (const h of hands) pulse(h, strength, ms);
}

let lastHurt = 0,
  lastBombs = 0;
/** where a hand points, 50 m out, on the flat view's screen (with its roll, as the lock-on expects), and the tip
    of its gun */
function aimOf(h: Hand) {
  h.aim = h.tip = null;
  const r = ray(h);
  if (!r) return;
  const D = 50,
    px = r.o[0] + r.d[0] * D,
    py = r.o[1] + r.d[1] * D,
    pz = r.o[2] + r.d[2] * D;
  h.gun.muzzle(tmpM);
  h.tip = [tmpM.x, tmpM.y, -tmpM.z];
  if (pz <= 1) return;
  const s = toScr(W / 2 + (px / pz) * F, H / 2 - (py / pz) * F);
  h.aim = [Math.max(-W, Math.min(2 * W, s[0])), Math.max(-H, Math.min(2 * H, s[1]))];
}
/** point the reticle (and so the lock-on, the laser and the specials) where a hand points */
function aimWith(h: Hand) {
  if (!h.aim) return;
  inp.rx = h.aim[0];
  inp.ry = h.aim[1];
}

/** buttons and thumbsticks, and where each hand points; gives the aiming hand's gun tip */
function pollInput(): V3 {
  const play = mode === 'play';
  let lean = 0;
  hands.forEach(aimOf);
  /* a controller in each hand, not linked: each fires its own cannon where it points */
  inp.dual = play && !vr.linked && hands.length === 2 && hands.every((h) => h.src && h.aim) && hands[0].c !== hands[1].c;
  for (const h of hands)
    if (h.aim) {
      inp.ax[h.c] = h.aim[0];
      inp.ay[h.c] = h.aim[1];
    }
  if (play) aimWith(hands[aimH].aim ? hands[aimH] : hands[1 - aimH]);
  hands.forEach((h, i) => {
    const gp = h.src?.gamepad;
    if (!gp) return;
    const right = h.src!.handedness !== 'left',
      down = gp.buttons.map((b) => b.pressed),
      press = (i: number) => !!down[i] && !h.was[i];
    if (play) {
      if (press(1)) {
        used.fire = true;
        /* the special goes where the hand you squeezed points */
        aimH = i;
        aimWith(h);
        fireSpecial();
      }
      if (press(3)) dodge();
      if (press(4)) right ? nova() : callSatellite();
      if (press(5)) right ? pause() : callAirstrike();
    } else {
      /* in a menu: A or X picks the highlighted button; B or Y backs out of the pause menu */
      if (press(4)) choose(hover);
      if (press(5) && kb.open) closeKeyboard();
      else if (press(5) && menuNow.title === GUIDE) act('back');
      else if (press(5) && mode === 'pause') act('resume');
    }
    const sx = gp.axes[2] ?? 0,
      sy = gp.axes[3] ?? 0;
    if (Math.abs(sx) > 0.6) lean = Math.sign(sx);
    if (h.flick && Math.abs(sy) < 0.3) h.flick = 0;
    else if (!h.flick && Math.abs(sy) > 0.7) {
      h.flick = Math.sign(sy);
      /* the stick reads negative when pushed up */
      if (play && h.flick < 0) {
        used.swap = true;
        /* a click in the hand you flicked, as the chamber turns */
        if (cycleSpecial()) pulse(h, 0.4, 30);
      } else if (play) {
        toggleDeflector();
        pulse(h, G.df ? 0.5 : 0.2, G.df ? 60 : 30);
      } else if (kb.open) hover = moveKey(hover, 0, h.flick);
      else hover = Math.max(0, Math.min(menuRects.length - 1, (hover < 0 ? -1 : hover) + h.flick));
    }
    /* on the keyboard, a flick left or right moves along the row */
    if (h.fx && Math.abs(sx) < 0.3) h.fx = 0;
    else if (!h.fx && Math.abs(sx) > 0.7) {
      h.fx = Math.sign(sx);
      /* in play, a flick left or right is a barrel roll that way (holding it over still leans toward a hidden
         path) */
      if (play) {
        barrelRoll(h.fx);
        pulse(h, 0.5, 40);
      } else if (kb.open) hover = moveKey(hover, h.fx, 0);
    }
    h.was = down;
  });
  inp.keys.ArrowLeft = play && lean < 0;
  inp.keys.ArrowRight = play && lean > 0;
  return (hands[aimH]?.tip ?? hands[1 - aimH]?.tip) || [0.15, -0.25, 0.3];
}

/** the aiming rays and the reticles where they point: one for each hand when each fires its own cannon */
function buildAims(gun: V3) {
  if (!inp.dual) return buildAim(hands[aimH], gun, target());
  for (const h of hands) if (h.tip) buildAim(h, h.tip, target(inp.ax[h.c], inp.ay[h.c]));
}

/** a hand's aiming ray and the reticle where it points */
function buildAim(h: Hand | undefined, gun: V3, t: ReturnType<typeof target>) {
  const r = h && ray(h);
  if (!r) return;
  const d = t ? t.cz : 30,
    end: V3 = [r.o[0] + r.d[0] * d, r.o[1] + r.d[1] * d, r.o[2] + r.d[2] * d],
    c = rgb(t ? '#ffffff' : GUN),
    rr = d * 0.02,
    ring: V3[] = [];
  halo.add(gun, end, rgb(GUN), 0.12);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    ring.push([end[0] + Math.cos(a) * rr, end[1] + Math.sin(a) * rr, end[2]]);
  }
  core.poly(ring, c, 1.2, true);
  halo.poly(ring, rgb(GUN), 0.4, true);
}

/* ---------- the frame ---------- */

/** keep line widths and glow sizes steady in pixels-per-degree, whatever the headset's resolution */
function fitResolution() {
  const layer = session?.renderState.baseLayer,
    xc = session ? renderer!.xr.getCamera().cameras[0] : cam;
  let w: number, h: number;
  if (layer) {
    w = layer.framebufferWidth / 2;
    h = layer.framebufferHeight;
  } else {
    const v = renderer!.getDrawingBufferSize(new THREE.Vector2());
    w = v.x;
    h = v.y;
  }
  if (!xc) return;
  const s = h / 760;
  for (const { m, w: lw } of LINE_MATS) {
    m.resolution.set(w, h);
    m.linewidth = lw * s;
  }
  glows.mat.uniforms.scale.value = (h * xc.projectionMatrix.elements[5]) / 2;
}

let lastT = 0;
/** each hand's cannon follows the game: its Mark, recoil, heat, ammunition and lock; a flash at a muzzle that fired */
function updateGuns(dt: number) {
  hands.forEach((h, i) => {
    /* with a cannon in each hand each recoils on its own; linked, the aiming hand's gun does all the firing */
    const rec = inp.dual ? G.rec[h.c] : i === aimH ? Math.max(G.rec[0], G.rec[1]) : 0,
      locked = mode === 'play' && (inp.dual ? !!target(inp.ax[h.c], inp.ay[h.c]) : i === aimH && !!target());
    h.gun.update(G.tier, rec, dt, G.ammo, locked, S.calm);
    if (rec > 0.45 && h.tip && h.grp.visible) {
      glows.add(h.tip, 0.12 * rec, rgb(GUN), rec);
      glows.add(h.tip, 0.05 * rec, WHITE, rec);
    }
  });
}

function frame(t: number) {
  const dt = lastT ? Math.min(0.1, (t - lastT) / 1000) : 0;
  lastT = t;
  const gun = pollInput();
  step(t);
  updateGuns(dt);
  fitResolution();
  const play = mode === 'play';
  buildWorld();
  buildSky();
  buildParts();
  buildObjects(gun);
  if (play) buildAims(gun);
  for (const h of hands) h.grp.visible = play && !!h.src;
  if (import.meta.env.DEV && showGuns) previewHands();
  /* the menu, or the HUD under your view while you play */
  menuP.mesh.visible = !play;
  hudP.mesh.visible = hudR.mesh.visible = play;
  cursor.visible = false;
  if (!play) {
    const at = pickHover();
    drawMenu();
    if (at) {
      cursor.visible = true;
      cursor.position.set(at[0], at[1], MENU_Z + 0.01);
      const r = ray(hands[aimH]);
      if (r) core.add(r.o, at, WHITE, 0.6);
    }
  } else drawHud();
  /* hits: a faint red tint round your head and a buzz in the controllers */
  hurtMesh.position.copy(renderer!.xr.getCamera().position);
  hurtMat.color.set(S.pal === 'bone' ? PAL.bone[0] : PAL.red[0]);
  hurtMat.opacity = Math.max(0, G.hurt / 0.7) * (S.calm ? 0.12 : 0.25);
  if (G.hurt > lastHurt + 0.1) buzz(0.8, 160);
  if (G.bombs < lastBombs) buzz(1, 300);
  lastHurt = G.hurt;
  lastBombs = G.bombs;
  core.flush();
  halo.flush();
  fills.flush();
  glows.flush();
  renderer!.render(scene, cam);
}

function setup() {
  const cv = document.createElement('canvas'),
    r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: false });
  r.xr.enabled = true;
  r.xr.setReferenceSpaceType('local');
  menuP = panel(1.6, 1.6, 1024, 1024);
  menuP.mesh.position.set(0, MENU_Y, MENU_Z);
  /* the two HUD displays: low at your left and right, turned and tilted to face you, clear of the middle */
  hudP = panel(0.5, 0.36, 640, 460);
  hudR = panel(0.5, 0.36, 640, 460);
  for (const [p, side] of [
    [hudP, -1],
    [hudR, 1],
  ] as const) {
    p.mesh.position.set(side * 0.72, -0.42, -1.25);
    p.mesh.rotation.set(-0.3, -side * 0.5, 0, 'YXZ');
  }
  scene.add(menuP.mesh, hudP.mesh, hudR.mesh);
  setupHands(r);
  renderer = r;
  return r;
}

function ended() {
  vr.on = false;
  session = null;
  renderer?.setAnimationLoop(null);
  inp.pFire = inp.dual = false;
  inp.gFire = [false, false];
  inp.keys = {};
  if (mode === 'play') pause();
  vrRelabel();
}

/** start VR; call straight from a button press */
export async function enterVR() {
  if (vr.on || !navigator.xr) return;
  const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] }),
    r = renderer ?? setup();
  await r.xr.setSession(s);
  r.xr.setFoveation(1);
  session = s;
  vr.on = true;
  drawnMenu = drawnHud = '';
  hover = 0;
  lastHurt = G.hurt;
  lastBombs = G.bombs;
  s.addEventListener('end', ended);
  /* the headset's own menu, or taking it off, pauses the run */
  s.addEventListener('visibilitychange', () => {
    if (s.visibilityState !== 'visible') pause();
  });
  r.setAnimationLoop(frame);
  vrRelabel();
}

export function exitVR() {
  return session?.end();
}

/* (development: hold both guns out in front of the preview's camera, to look at them without a headset) */
let showGuns = false;
function previewHands() {
  hands.forEach((h, i) => {
    const s = i ? 1 : -1;
    /* turned across the view, so you see them side on */
    h.grp.position.set(s * 0.13, 0.06 - i * 0.17, -0.34);
    h.grp.rotation.set(0, -s * 1.35, 0);
    h.grp.visible = true;
    /* (a controller's pose normally comes from the headset, which sets its matrix directly) */
    h.grp.matrixAutoUpdate = true;
  });
}
/** dev server only: draw the VR scene on the page from a fixed head, to check it without a headset */
export function preview(guns = false) {
  showGuns = guns;
  if (!import.meta.env.DEV) return;
  const r = renderer ?? setup(),
    cv = r.domElement;
  cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:50';
  document.body.append(cv);
  r.setSize(innerWidth, innerHeight, false);
  cam.aspect = innerWidth / innerHeight;
  cam.fov = 90;
  cam.updateProjectionMatrix();
  vr.on = true;
  r.setAnimationLoop(frame);
}
