/* The game in a VR headset (Meta Quest and other WebXR headsets), in the VR edition only (vr.html).

   The game runs exactly as on the flat screen: the same update, the same camera on the rail, the same paint queue
   for the landscape and the same recorded models for enemies, bosses and fighters (render.ts, renderVR). This
   module turns those, which are all in camera space (x right, y up, z forward), into a Three.js scene around the
   player's head, which sits at the camera. Three.js looks down -z, so z flips on the way in.

   Comfort: the view never shakes or swerves, and rolls only in a barrel roll (an option; never with Reduce motion) (render.ts treats VR like Reduce motion), there are no speed
   lines, and the hit flash is a faint tint rather than a flash of the whole frame. In a dogfight, where you do turn,
   the horizon stays level, turns are slow and eased, and the edges of the view darken while it turns (an option).

   Controls: point a controller to aim and pull its trigger to fire. With a controller in each hand, each fires
   its own cannon (left hand the left cannon) at what it points at, from the gun in that hand; the pause menu can
   link both cannons to one hand, as they are with one controller. Grip fires the special weapon where that hand
   points. A is the
   nova, B pauses. X calls the satellite strike, Y the airstrike. Thumbstick left or right leans toward a hidden
   path, click it to side-step, flick it up to change special weapon and down for the deflector. Menus and the
   HUD float in front of you; point at a menu button and pull the trigger, or flick a thumbstick to move between
   buttons and press A. In a dogfight, the left stick steers instead (click it to boost, hold the click to brake) (the only
   stick, with one controller; its click rolls). Choices the flat game puts on buttons (join a dogfight, flee or fight)
   come up on a panel: point and pull the trigger, or push a stick up for the first and down for the second. How to play, on the title and pause menus, shows the controller with each button labelled. */
import { warmth } from '../game/warm';
import { gore } from '../game/gore';
import { crackNow, drawCracks } from '../render/cracks';
import { drawGlass } from '../render/gore';
import { isDunes } from '../level/dunes';
import { isMoon } from '../level/moon';
import { drawShields, shieldCol, shieldShown } from '../render/shields';
import { flashNow } from '../render/nuke';
import * as THREE from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { ECOL, F, GUN, H, HIT, isSpecial, PAL, SPEC, SPECIALS, W } from '../config';
import { FLARE_COL, FLARE_T, flarePos } from '../game/flares';
import { barrelRoll, dodge, lastShield, nova, ROLL_T, target } from '../game/combat';
import { cycleSpecial, fireSpecial, pickSpecial, toggleDeflector } from '../game/special';
import { chamberAt, ICON, rev, REV_T } from '../ui/revolver';
import { callAirstrike, callSatellite } from '../game/support';
import { X, Y } from '../level/track';
import { step } from '../loop';
import { cutWords, endCut } from '../game/strikeCut';
import { creditNow, endFinale, TITLE } from '../game/finale';
import { leanable } from '../game/update';
import { C, cs, fromScr, toScr } from '../render/camera';
import { aimSide, FILLB, inArk, paintQueue, PLATE, WALL } from '../render/world';
import { P, S, THM } from '../settings';
import { countGlow, glowEase } from '../render/fx';
import { sectorName } from '../game/endless';
import { G, inp, mode } from '../state';
import type { Bolt, V2, V3 } from '../types';
import { cvWorld } from '../game/carrierShape';
import { bossDoing, bossLeft, look } from '../game/boss';
import { shipHealth } from '../game/carrier';
import { isGun, thrust, youFly } from '../game/airfight';
import { followText, isBoss, leadAt, pressFollow } from '../game/follow';
import { drawRadar, radarText } from '../render/radar';
import { corners, MARK, MARK_CORE, marks, METER_H, meterCol, meters, rangeNow, strokes } from '../render/meters';
import { askHop } from '../game/city';
import { slideNow } from '../game/slide';
import { hot } from '../game/heat';
import { JET } from '../game/jets';
import { maxShield } from '../game/upgrades';
import { act, CALLOUTS, DETAILS, GUIDE, LEVELS, menuNow, OPTIONS, pause, vrRelabel, type Action } from '../ui/menu';
import { fit } from '../render/canvas';
import { vr } from './flag';
import { placeWorld, tidyWorlds } from './worlds';
import { Gun } from './guns';
import { buildArena, penOf, type Brush, moonsVR, planetVR } from './arena';
import { incoming, passWay } from '../game/passage';
import { landOf } from '../level/passage';
import { heavens } from '../render/ark';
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
  paneP: Panel,
  hudP: Panel,
  hudR: Panel,
  /** the radar, low in front of you between the two displays */
  radarP: Panel,
  hitP: Panel,
  revP: Panel,
  /** the choice panel (join a dogfight, flee or fight), the turn and evade arrow, and game messages at your left */
  askP: Panel,
  guideP: Panel,
  /** the big arrows out in front: aim up, left and right */
  cueP: Panel[],
  noteP: Panel,
  troP: Panel,
  /** the buttons as drawn on the menu canvas, for pointing at */
  menuRects: { a: string; x: number; y: number; w: number; h: number }[] = [],
  /** the button pointed at or picked with a thumbstick */
  hover = -1,
  drawnMenu = '',
  drawnHud = '';

/** the actions the VR menu offers: full screen and the trophy list make no sense in the headset */
const vrBtns = () => menuNow.btns.filter((b) => b[1] !== 'fs' && b[1] !== 'trophies' && b[1] !== 'news');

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

/** the screens you can close by shooting outside them, as a click outside does on the flat screen */
const shuts = () => !kb.open && [GUIDE, OPTIONS, LEVELS].includes(menuNow.title);
let menuV = -1,
  menuCols = 1;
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
    key = kb.open ? `kb|${hover}|${kb.text}|${kb.note}` : `${menuNow.v}|${hover}|${btns.map((b) => b[0]).join()}`;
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
    /* (the options are a long list: shorter buttons, closer together) */
    many = btns.length > 14,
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
  for (const l of menuNow.text.split('\n').flatMap((t) => wrap(x, t, inner)).slice(0, guide || menuNow.title === DETAILS ? 11 : 8)) {
    x.fillText(l, pad, y);
    y += guide ? 40 : 48;
  }
  y += 16;
  menuRects = [];
  x.font = `600 40px ${FONT}`;
  /* (a long menu goes in two columns, so it all fits) */
  menuCols = btns.length > 5 ? 2 : 1;
  const bw = menuCols > 1 ? (inner - 20) / 2 : inner,
    /* (however long the list grows, its last button, Back, stays on the panel, with the tip under it) */
    gap = many ? 8 : 18,
    bh = Math.min(many ? 66 : 84, (cv.height - 66 - y) / Math.ceil(btns.length / menuCols) - gap);
  btns.forEach(([label, a], i) => {
    const c = i % menuCols,
      /* (one left over on the last line takes the whole of it, as on the flat menus) */
      wide = menuCols > 1 && !c && i === btns.length - 1,
      r = { a, x: pad + c * (bw + 20), y, w: wide ? inner : bw, h: bh };
    menuRects.push(r);
    /* (a long name in smaller type, so it stays inside its button) */
    for (let px = menuCols > 1 ? 32 : 40; px > 18 && ((x.font = `600 ${px}px ${FONT}`), x.measureText(label).width > bw - (menuCols > 1 ? 44 : 64)); px--);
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
    x.fillText(label, r.x + (menuCols > 1 ? 22 : 32), r.y + bh / 2 + (menuCols > 1 ? 11 : 14));
    if (c === menuCols - 1 || i === btns.length - 1) y += r.h + gap;
  });
  x.font = `400 30px ${FONT}`;
  x.fillStyle = '#b4c8d2';
  for (const l of wrap(x, shuts() ? 'To go back, shoot outside this panel or press B.' : 'Point at a button and pull the trigger, or flick a thumbstick and press A.', inner)) {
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
  if (G.cueB) return 'Low bridge: point up to go over, down to go under';
  const hop = askHop();
  if (hop)
    return hop.fall
      ? 'Building collapsing! Point left or right to cross to another street'
      : `Point left or right to cross to another ${hop.valley ? 'valley' : 'street'}`;
  const slide = slideNow();
  if (slide?.night) return `Ranging shot! Point ${slide.s < 0 ? 'right' : 'left'} and hold to lean clear, or barrel roll`;
  if (slide) return `Rockslide! Point ${slide.s < 0 ? 'right' : 'left'} and hold to lean clear, or shoot the rocks`;
  if (hot()) return 'Cannons overheated: cooling down';
  if (!G.ssel || !G.sp[G.ssel]) return '';
  if (!used.fire) return `Squeeze a grip to fire ${SPEC[G.ssel].name}`;
  if (!used.swap && SPECIALS.filter((k) => G.sp[k] > 0).length > 1) return 'Push the right thumbstick up to switch special';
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
let paneKey = '';
/** only redrawn when a crack grows, or while blood is running down it (fifteen times a second is plenty, or three times that while the wipers go) */
function pane(on: boolean) {
  const lv = on ? crackNow() : 0,
    wet = on && (gore.glass.length > 0 || gore.smears.length > 0 || gore.wipe != null),
    key = `${lv.toFixed(2)}|${wet ? Math.round(performance.now() / (gore.wipe != null ? 22 : 66)) : 0}`;
  paneP.mesh.visible = on && (lv > 0 || wet);
  if (!paneP.mesh.visible || key === paneKey) return;
  paneKey = key;
  const { x, cv, tex } = paneP;
  x.clearRect(0, 0, cv.width, cv.height);
  x.save();
  x.scale(cv.width / W, cv.height / H);
  if (wet) drawGlass(x);
  drawCracks(x, lv);
  x.restore();
  tex.needsUpdate = true;
}
function drawHud() {
  const sh = G.shield,
    spec = G.ssel && G.sp[G.ssel] ? `${SPEC[G.ssel].name} ×${G.sp[G.ssel]}` : 'None',
    df = G.df ? 'On' : G.de < 0.2 ? 'Charging' : 'Ready',
    /* (in a dogfight: the bandits and carrier guns left) */
    /* (a boss: its name, how much is left of it and what it's up to) */
    ship = shipHealth(),
    air = ship ? `${G.cv!.flat ? 'Aircraft carrier' : 'Enemy carrier'}: ${Math.ceil((ship[0] / ship[1]) * 20) * 5}% left, ${G.cv!.ph === 'pull' ? 'hit its hull' : `${G.cv!.guns.filter((g) => !g.gone).length} guns`}` : G.boss && G.boss.phase === 'fight' ? `${look.name}: ${Math.ceil((bossLeft() / G.boss.total) * 20) * 5}% left, ${bossDoing()}` : G.af && G.af.ph !== 'offer' ? document.getElementById('h-pw')?.textContent || '' : '',
    msg = (G.cue || askHop() || slideNow() || hot() ? tip() : '') || radioText() || air || tip(),
    /* (redrawn while the one you just lost drops away) */
    lost = shieldShown(),
    key = `${lost == null ? '' : Math.round(lost * 30)}|${sectorName()}|${G.score}|${G.combo}|${sh}|${G.bombs}|${G.tier}|${G.loaded ? 'all' : G.ammo}|${maxShield()}|${Math.round((G.heat ?? 0) * 10)}|${spec}|${df}|${Math.round(G.de * 10)}|${msg}`;
  if (key === drawnHud) return;
  drawnHud = key;
  /* left: flight data */
  {
    const { x, cv } = hudP,
      w = cv.width;
    mfd(x, w, cv.height, 'FLIGHT');
    row(x, w, 100, G.endless ? 'Endless' : 'Sector', String(G.endless ?? G.sector));
    row(x, w, 150, 'Score', G.score.toLocaleString());
    row(x, w, 200, 'Combo', G.combo > 1 ? `×${G.combo}` : '—', G.combo > 1 ? AMBER : '#ffffff');
    row(x, w, 260, 'Shield', `${sh}/${maxShield()}`, shieldCol(sh));
    drawShields(x, w / 2, 273, 0.95);
    row(x, w, 358, 'Nova', String(G.bombs));
    row(
      x,
      w,
      406,
      'Cannon',
      `Mk ${ROMAN[G.tier] ?? G.tier}${G.loaded ? ' · ∞' : G.tier > 1 ? ` · ${G.ammo}` : ''}${hot() ? ' · hot' : (G.heat ?? 0) > 0.3 ? ` · heat ${Math.round(G.heat! * 10) * 10}%` : ''}`,
      hot() || (G.heat ?? 0) > 0.8 ? RED : '#ffffff',
    );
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
    /* (always there: which way changes what) */
    x.font = `600 23px ${FONT}`;
    x.fillStyle = '#ffffff';
    x.textAlign = 'center';
    x.fillText('Right stick  ▲ next special   ▼ deflector', w / 2, 224);
    x.textAlign = 'left';
    if (msg) {
      x.strokeStyle = AMBER;
      x.lineWidth = 2;
      x.strokeRect(22, 238, w - 44, cv.height - 260);
      x.font = `700 22px ${FONT}`;
      x.fillStyle = AMBER;
      x.fillText(
        radioText()
          ? '◆ ' + (document.querySelector('#h-radio small')?.textContent ?? 'Radio').toUpperCase()
          : air
            ? '◆ STATUS'
            : '◆ TIP',
        36,
        268,
      );
      x.font = `600 28px ${FONT}`;
      x.fillStyle = '#fff3c4';
      wrap(x, msg, w - 80)
        .slice(0, 5)
        .forEach((l, i) => x.fillText(l, 36, 302 + i * 34));
    }
    hudR.tex.needsUpdate = true;
  }
}

/** the special-weapon revolver, as on the flat screen: it fades in over the weapons display when you change weapon, turns the one you've picked to
    the top, and fades away */
let revTurn = 0,
  drawnRev = 0,
  revHover = -1;
function drawRev(play: boolean) {
  const now = performance.now(),
    age = now - rev.at,
    calm = S.calm,
    a = !play || !rev.at ? 0 : Math.max(0, Math.min(1, age / 140, (REV_T + 350 - age) / 350));
  revP.mesh.visible = a > 0;
  if (!a || !G.ssel) return;
  /* (it stays up while you point at it) */
  const p = pickRev(hands[aimH]),
    q = p.at ? p : pickRev(hands[1 - aimH]);
  revHover = q.i;
  if (q.at) rev.at = Math.max(rev.at, now - REV_T + 1400);
  const dt = Math.min(0.1, (now - drawnRev) / 1000);
  /* (put away since, or Reduce motion: straight there) */
  revTurn = calm || now - drawnRev > 400 ? rev.turn : revTurn + (rev.turn - revTurn) * Math.min(1, dt * 12);
  drawnRev = now;
  (revP.mesh.material as THREE.MeshBasicMaterial).opacity = a;
  const x = revP.x,
    n = revP.cv.width,
    c = n / 2,
    R = n * 0.335,
    r = n * 0.142;
  x.clearRect(0, 0, n, n);
  x.fillStyle = '#001418ee';
  x.strokeStyle = GUN;
  x.lineWidth = 3;
  x.beginPath();
  x.arc(c, c, R + r * 0.55, 0, 7);
  x.fill();
  x.stroke();
  /* the sight at the top, over the one you've picked */
  x.fillStyle = '#ffffff';
  x.beginPath();
  x.moveTo(c - 14, 2);
  x.lineTo(c + 14, 2);
  x.lineTo(c, 20);
  x.fill();
  SPECIALS.forEach((k, i) => {
    const t = ((i * (360 / SPECIALS.length) + revTurn - 90) * Math.PI) / 180,
      px = c + Math.cos(t) * R,
      py = c + Math.sin(t) * R,
      on = k === G.ssel,
      over = i === revHover,
      left = G.sp[k];
    x.beginPath();
    x.arc(px, py, r, 0, 7);
    x.fillStyle = over && left ? '#0a5a6a' : on ? '#00343e' : '#000000';
    x.fill();
    x.strokeStyle = on ? '#ffffff' : GUN;
    x.lineWidth = on ? 6 : 2.5;
    x.globalAlpha = left ? 1 : 0.5;
    x.setLineDash(left ? [] : [7, 6]);
    x.stroke();
    x.setLineDash([]);
    x.save();
    x.translate(px - 21, py - 42);
    x.scale(1.75, 1.75);
    x.lineWidth = 2;
    x.stroke(new Path2D(ICON[k]));
    x.restore();
    x.globalAlpha = 1;
    x.textAlign = 'center';
    x.font = `700 27px ${FONT}`;
    x.fillStyle = left ? '#ffffff' : DIM;
    x.fillText(left ? `×${left}` : 'empty', px, py + 36);
  });
  x.font = `700 30px ${FONT}`;
  x.fillStyle = '#ffffff';
  x.fillText(SPEC[G.ssel].name, c, c + 2);
  x.font = `600 25px ${FONT}`;
  x.fillStyle = GUN;
  x.fillText('▲ next, or', c, c + 32);
  x.fillText('point + trigger', c, c + 60);
  x.textAlign = 'left';
  revP.tex.needsUpdate = true;
}

/* ---------- choices, arrows and messages ---------- */

interface Ask {
  title: string;
  /** each choice, and the page's own button it presses */
  btns: [string, string][];
  /** time left to choose, 0 to 1 */
  k?: number;
  /** the offer of a dogfight or a boss: gold, its two choices side by side, as in the flat view (beta: marked as such) */
  offer?: { beta: boolean };
  /** just the word, huge and gold, with no panel behind it (the ending's "Victory") */
  big?: boolean;
  /** the ending's credits: what for above the name, a line under it, and how strongly it shows */
  credit?: { as: string; more: string; k: number };
}
const shownEl = (id: string) => {
  const el = document.getElementById(id);
  return el && !el.hidden ? el : null;
};
/** the choice up now, if any: the same ones as the flat game's, which stay in charge of what each does */
function askNow(): Ask | null {
  if (G.cut) {
    const w = cutWords();
    return w ? { title: w.who, btns: [], big: true, credit: w } : null;
  }
  if (mode === 'end' && G.fin && G.fin.t < TITLE) return { title: 'VICTORY', btns: [], big: true };
  if (mode === 'end' && G.fin) {
    const c = creditNow(G.fin.t);
    return c && { title: c.who, btns: [], big: true, credit: c };
  }
  if (mode !== 'play') return null;
  const of = shownEl('h-dfo');
  if (of)
    return {
      title: document.getElementById('h-dfo-t')!.textContent ?? '',
      btns: [
        [G.af?.bs || G.af?.ship ? 'Fly free' : 'Join Dog Fight', 'dfo-join'],
        [G.af?.bs || G.af?.ship ? 'Stay and circle it' : 'Stay on Rail', 'dfo-stay'],
      ],
      offer: { beta: !G.af?.bs && !G.af?.ship },
    };
  if (shownEl('h-clear')) return { title: 'All clear', btns: [] };
  return null;
}
const askRect = (i: number, a: Ask) => {
  if (!a.offer) return { x: 48, y: 150 + i * 138, w: 864, h: 118 };
  const first = a.offer.beta ? 500 : 390;
  return i ? { x: 48 + first + 16, y: 130, w: 848 - first, h: 130 } : { x: 48, y: 130, w: first, h: 130 };
};
/** the offer's gold, and the beta tag's violet, as on the page */
const OFFER = '#ffd23d',
  BETA = '#6a3df0';
let askHover = -1,
  drawnAsk = '';
/** where a ray meets a panel facing you, on its canvas; null if it misses */
function hitPanel(r: { o: V3; d: V3 } | null, p: Panel): { u: number; v: number; at: V3 } | null {
  const m = p.mesh.position;
  if (!r || r.d[2] <= 0.05) return null;
  const t = (-m.z - r.o[2]) / r.d[2],
    x = r.o[0] + r.d[0] * t,
    y = r.o[1] + r.d[1] * t,
    u = ((x - m.x + p.w / 2) / p.w) * p.cv.width,
    v = ((p.h / 2 - (y - m.y)) / p.h) * p.cv.height;
  return t < 0 || u < 0 || v < 0 || u > p.cv.width || v > p.cv.height ? null : { u, v, at: [x, y, -m.z] };
}
/** which choice a hand points at (-1 none), and where */
function pickAsk(h: Hand | undefined, a: Ask): { i: number; at: V3 | null } {
  const p = h ? hitPanel(inRig(ray(h)), askP) : null;
  if (!p) return { i: -1, at: null };
  return {
    i: a.btns.findIndex((_, i) => {
      const r = askRect(i, a);
      return p.u >= r.x && p.u <= r.x + r.w && p.v >= r.y && p.v <= r.y + r.h;
    }),
    at: p.at,
  };
}
/** which chamber of the weapon wheel a hand points at (-1 none), and where */
function pickRev(h: Hand | undefined): { i: number; at: V3 | null } {
  const r = h && revP.mesh.visible && mode === 'play' ? inRig(ray(h)) : null;
  if (!r) return { i: -1, at: null };
  /* (it's turned a little toward you, so into its own flat first) */
  const m = revP.mesh,
    inv = new THREE.Matrix4().compose(m.position, m.quaternion, m.scale).invert(),
    o = new THREE.Vector3(r.o[0], r.o[1], -r.o[2]).applyMatrix4(inv),
    d = new THREE.Vector3(r.d[0], r.d[1], -r.d[2]).transformDirection(inv),
    t = -o.z / d.z,
    x = o.x + d.x * t,
    y = o.y + d.y * t;
  if (!(t > 0) || Math.hypot(x, y) > revP.w / 2) return { i: -1, at: null };
  const at = new THREE.Vector3(x, y, 0.01).applyMatrix4(new THREE.Matrix4().compose(m.position, m.quaternion, m.scale));
  return { i: chamberAt((x / revP.w) * 2, (-y / revP.w) * 2, revTurn), at: [at.x, at.y, at.z] };
}
/** a scene is playing: how to skip it stays in view the whole time, under your view. A or X does it at once; so does holding a trigger (or a pinch,
    with no buttons at all) for most of a second, so a shot you were still firing never does */
const HOLD = 0.8;
let holdT = 0,
  /** both triggers have been let go since it began */
  loose = false;
function skipSign(dt: number) {
  const on = mode === 'end' && !!(G.cut || G.fin);
  if (!on) {
    holdT = 0;
    loose = false;
    return;
  }
  const down = hands.some((h) => h.trig);
  if (!down) loose = true;
  holdT = down && loose ? holdT + dt : 0;
  if (holdT >= HOLD) {
    holdT = 0;
    loose = false;
    buzz(0.4, 50);
    return G.cut ? endCut() : endFinale();
  }
  const { x } = hitP;
  hitP.mesh.visible = true;
  x.clearRect(0, 0, 640, 170);
  x.fillStyle = 'rgba(3, 6, 14, 0.85)';
  x.fillRect(40, 30, 560, 104);
  /* (it fills as you hold) */
  x.fillStyle = 'rgba(46, 232, 255, 0.4)';
  x.fillRect(40, 30, 560 * (holdT / HOLD), 104);
  x.strokeStyle = GUN;
  x.lineWidth = 4;
  x.strokeRect(40, 30, 560, 104);
  x.fillStyle = '#ffffff';
  x.textAlign = 'center';
  x.font = `700 40px ${FONT}`;
  x.fillText('Skip: press A', 320, 78);
  x.font = `600 28px ${FONT}`;
  x.fillText(G.cut ? 'or hold the trigger' : 'or hold the trigger. B pauses', 320, 116);
  hitP.tex.needsUpdate = true;
}
/** make a choice, by pressing the page's own button for it */
function answer(a: Ask, i: number) {
  const b = a.btns[i];
  if (!b) return false;
  document.getElementById(b[1])?.click();
  buzz(0.4, 50);
  return true;
}
function drawAsk(a: Ask) {
  const key = `${a.title}|${a.btns.map((b) => b[0]).join()}|${askHover}|${a.k == null ? '' : Math.ceil(a.k * 40)}|${a.credit ? a.credit.as + Math.ceil(a.credit.k * 20) : ''}`;
  if (key === drawnAsk) return;
  drawnAsk = key;
  const { x, cv } = askP,
    w = cv.width;
  x.clearRect(0, 0, w, cv.height);
  if (a.big) {
    x.textAlign = 'center';
    const c = a.credit,
      word = (t: string, y: number, col: string) => {
        x.strokeText(t, w / 2, y);
        x.fillStyle = col;
        x.fillText(t, w / 2, y);
      };
    x.globalAlpha = c ? c.k : 1;
    let px = c ? 150 : 260;
    do x.font = `700 ${(px -= 6)}px ${FONT}`;
    while (px > 60 && x.measureText(a.title).width > w - 90);
    x.lineWidth = 14;
    x.lineJoin = 'round';
    x.strokeStyle = '#000000';
    x.strokeText(a.title, w / 2, 230);
    x.shadowColor = '#ff9a3d';
    x.shadowBlur = 26;
    x.fillStyle = OFFER;
    x.fillText(a.title, w / 2, 230);
    x.shadowBlur = 0;
    if (c) {
      x.lineWidth = 9;
      x.font = `600 66px ${FONT}`;
      word(c.as, 78, '#ffffff');
      /* (a long one goes on two lines, broken near its middle) */
      const at = c.more.length > 50 ? c.more.indexOf(' ', c.more.length / 2) : -1,
        rows = at < 0 ? [c.more] : [c.more.slice(0, at), c.more.slice(at + 1)];
      for (let q = rows.length > 1 ? 54 : 66; q > 34 && rows.some((t) => x.measureText(t).width > w - 60); ) x.font = `600 ${(q -= 4)}px ${FONT}`;
      rows.forEach((t, i) => word(t, 324 + i * 58, '#ffffff'));
      x.globalAlpha = 1;
    }
    askP.tex.needsUpdate = true;
    return;
  }
  const last = a.btns.length ? askRect(a.btns.length - 1, a) : null,
    end = last ? last.y + last.h + 78 : 130;
  x.fillStyle = a.offer ? 'rgba(10, 6, 2, 0.92)' : 'rgba(3, 6, 14, 0.9)';
  x.strokeStyle = a.offer ? OFFER : a.k != null ? RED : GUN;
  x.lineWidth = 6;
  x.beginPath();
  x.roundRect(4, 4, w - 8, end - 8, 24);
  x.fill();
  x.stroke();
  x.textAlign = 'center';
  x.fillStyle = a.offer ? OFFER : a.btns.length ? '#ffffff' : AMBER;
  /* (a boss's name and title can be long: smaller, to fit) */
  const title = a.offer ? a.title.toUpperCase() : a.title;
  for (let px = a.offer ? 46 : 62; px > 26; px -= 2) {
    x.font = `700 ${px}px ${FONT}`;
    if (x.measureText(title).width < w - 80) break;
  }
  x.fillText(title, w / 2, 88);
  if (a.k != null) {
    x.fillStyle = AMBER;
    x.fillRect(48, 116, 864 * a.k, 14);
  }
  a.btns.forEach(([label], i) => {
    const r = askRect(i, a),
      on = i === askHover;
    if (a.offer) {
      /* the first filled gold, the other dark; whichever you point at gets a thick white edge */
      const beta = !i && a.offer.beta;
      x.beginPath();
      x.roundRect(r.x, r.y, r.w, r.h, 16);
      x.fillStyle = i ? '#05070c' : OFFER;
      x.fill();
      x.lineWidth = on ? 12 : 4;
      x.strokeStyle = on ? '#ffffff' : i ? '#c9d6de' : OFFER;
      x.stroke();
      x.font = `700 42px ${FONT}`;
      x.fillStyle = i ? '#ffffff' : '#140c00';
      const say = `${i ? '▼' : '▲'} ${label}`,
        long = x.measureText(say).width,
        x0 = r.x + (r.w - long - (beta ? 112 : 0)) / 2;
      x.textAlign = 'left';
      x.fillText(say, x0, r.y + 80);
      if (beta) {
        x.fillStyle = BETA;
        x.beginPath();
        x.roundRect(x0 + long + 18, r.y + 42, 94, 46, 8);
        x.fill();
        x.fillStyle = '#ffffff';
        x.font = `700 28px ${FONT}`;
        x.textAlign = 'center';
        x.fillText('BETA', x0 + long + 65, r.y + 75);
      }
      x.textAlign = 'center';
      return;
    }
    x.beginPath();
    x.roundRect(r.x, r.y, r.w, r.h, 16);
    x.lineWidth = 4;
    x.strokeStyle = GUN;
    x.fillStyle = on ? GUN : 'rgba(10, 30, 40, 0.9)';
    x.fill();
    x.stroke();
    x.fillStyle = on ? '#00141c' : '#ffffff';
    x.font = `700 50px ${FONT}`;
    x.fillText(`${i ? '▼' : '▲'}  ${label}`, w / 2, r.y + 76);
  });
  if (a.btns.length) {
    x.fillStyle = '#b4c8d2';
    x.font = `500 30px ${FONT}`;
    x.fillText(
      `Point and pull the trigger, or push a thumbstick up${a.btns.length > 1 ? ' or down' : ''}`,
      w / 2,
      end - 34,
    );
  }
  x.textAlign = 'left';
  askP.tex.needsUpdate = true;
}

/** the arrow at your side: turn to a bandit, or roll clear of fire (from the same places as the flat view's) */
let drawnGuide = '';
function drawGuide() {
  const roll = shownEl('h-roll'),
    l = shownEl('h-turn-l'),
    r = shownEl('h-turn-r'),
    t = l ?? r,
    say = roll?.querySelector('b')?.textContent ?? '';
  const fol = followText();
  let side = 0,
    text = '',
    sub = '',
    hot = false;
  if (!roll && fol && !t?.classList.contains('evade')) {
    /* (locking on, or how to follow it: no arrow) */
    side = 1;
    text = fol.replace(' to ', '\n').split('\n')[0];
    sub = fol.includes(' to ') ? `to ${fol.split(' to ')[1]}` : '';
  } else if (roll) {
    side = say.includes('left') ? -1 : 1;
    text = side < 0 ? 'Roll left' : 'Roll right';
    sub = roll.querySelector('small')?.textContent ?? '';
    hot = true;
  } else if (t) {
    side = l ? -1 : 1;
    text = t.querySelector('span')?.textContent ?? '';
    hot = t.classList.contains('evade');
    if (hot) sub = `Roll ${side < 0 ? 'left' : 'right'}`;
  } else {
    /* a hidden path or fork: which way to hold the stick, and that it's working */
    const p = leanable(),
      dir = inp.keys.ArrowLeft ? -1 : inp.keys.ArrowRight ? 1 : 0;
    if (p && (dir || p.side)) {
      side = dir || p.side;
      const way = side < 0 ? 'left' : 'right';
      text = passWay() ? 'Asteroid' : slideNow() ? (slideNow()!.night ? 'Ranging shot' : 'Rockslide') : dir ? `Steering ${way}` : 'Hidden path';
      sub = dir ? 'Keep holding' : `Hold stick ${way}`;
    }
  }
  guideP.mesh.visible = !!side;
  if (!side) return;
  guideP.mesh.position.x = side * 0.95;
  const key = `${side}|${text}|${sub}|${hot}`;
  if (key === drawnGuide) return;
  drawnGuide = key;
  const { x, cv } = guideP,
    w = cv.width,
    cx = w / 2,
    col = hot ? '#ff9a3d' : GUN;
  x.clearRect(0, 0, w, cv.height);
  x.strokeStyle = col;
  x.lineWidth = 18;
  x.lineCap = x.lineJoin = 'round';
  if (!fol || hot) for (const o of [-34, 34]) {
    x.beginPath();
    x.moveTo(cx + o - side * 26, 20);
    x.lineTo(cx + o + side * 26, 72);
    x.lineTo(cx + o - side * 26, 124);
    x.stroke();
  }
  x.textAlign = 'center';
  x.lineWidth = 8;
  x.strokeStyle = '#000000';
  x.font = `700 50px ${FONT}`;
  x.strokeText(text, cx, 190);
  x.fillStyle = col;
  x.fillText(text, cx, 190);
  if (sub) {
    x.font = `600 32px ${FONT}`;
    x.strokeText(sub, cx, 234);
    x.fillStyle = '#ffffff';
    x.fillText(sub, cx, 234);
  }
  guideP.tex.needsUpdate = true;
}

/** the big arrows the flat view draws over the track (render/tower.ts): climb over what's coming, cross to the next
    street or valley, or lean clear of a rockslide. Flashing twice a second, steady with Reduce motion */
const drawnCue = ['', '', '', ''];
function drawCues(play: boolean) {
  const out = play && !(G.af && G.af.ph !== 'offer') && !G.dive,
    h = out ? askHop() : null,
    r = out && !h ? slideNow() : null,
    lit = S.calm || Math.sin((performance.now() / 1000) * Math.PI * 4) > -0.4,
    bridge = !!G.cueB && !G.cue,
    side = (s: number) =>
      h
        ? { text: s < 0 ? 'POINT LEFT' : 'POINT RIGHT', col: h.fall ? '#ffb347' : '#ffffff', k: ((h.held ?? 0) * s) / 0.35, flash: !!h.fall }
        : r && -r.s === s
          ? { text: s < 0 ? 'LEAN LEFT' : 'LEAN RIGHT', col: '#ffb347', k: (G.lean || 0) * s, flash: true }
          : null,
    rock = out ? incoming() : null,
    go = (k: string, text: string, v: number) => (rock!.open!.includes(k) ? { text, col: '#ffd23d', k: v / 9, flash: true } : null),
    [ex, ey] = G.ev ?? [0, 0],
    all = rock ? [go('u', 'GO UP', ey), go('l', 'GO LEFT', -ex), go('r', 'GO RIGHT', ex), go('d', 'GO DOWN', -ey)] : [out && (G.cue || bridge) ? { text: bridge ? 'UP OR DOWN' : 'POINT UP', col: '#ffffff', k: 0, flash: true } : null, side(-1), side(1), null];
  all.forEach((c, i) => {
    const p = cueP[i];
    p.mesh.visible = !!c && (lit || !c.flash);
    if (!c) return;
    const k = Math.round(Math.max(0, Math.min(1, c.k)) * 10) / 10,
      key = `${c.text}|${c.col}|${k}`;
    if (key === drawnCue[i]) return;
    drawnCue[i] = key;
    const { x, cv } = p,
      w = cv.width,
      turn = i === 3 ? Math.PI / 2 : i === 0 ? -Math.PI / 2 : i === 1 ? Math.PI : 0,
      path = () => {
        x.beginPath();
        [[90, 0], [12, -76], [12, -32], [-80, -32], [-80, 32], [12, 32], [12, 76]].forEach(([u, v], j) => (j ? x.lineTo(u, v) : x.moveTo(u, v)));
        x.closePath();
      };
    x.clearRect(0, 0, w, cv.height);
    x.save();
    x.translate(w / 2, 110);
    x.rotate(turn);
    x.lineJoin = 'round';
    path();
    x.fillStyle = 'rgba(0, 0, 0, 0.7)';
    x.fill();
    if (k) {
      x.save();
      x.clip();
      x.fillStyle = c.col;
      x.globalAlpha = 0.75;
      x.fillRect(-80, -76, 170 * k, 152);
      x.restore();
    }
    path();
    x.strokeStyle = c.col;
    x.lineWidth = 10;
    x.stroke();
    x.restore();
    x.textAlign = 'center';
    x.font = `700 46px ${FONT}`;
    x.lineWidth = 9;
    x.lineJoin = 'round';
    x.strokeStyle = '#000000';
    x.strokeText(c.text, w / 2, 258);
    x.fillStyle = c.col;
    x.fillText(c.text, w / 2, 258);
    p.tex.needsUpdate = true;
  });
}

/** game messages, at your upper left as on the flat screen: the last three, a few seconds each */
let drawnNotes = '';
function drawNotes() {
  const now = performance.now(),
    ns = (vr.notes = vr.notes.filter((n) => n.until > now));
  noteP.mesh.visible = ns.length > 0;
  const key = ns.map((n) => n.txt).join('|');
  if (key === drawnNotes) return;
  drawnNotes = key;
  const { x, cv } = noteP;
  x.clearRect(0, 0, cv.width, cv.height);
  ns.forEach((n, i) => {
    const y = i * 84;
    x.fillStyle = 'rgba(3, 6, 14, 0.82)';
    x.fillRect(0, y, cv.width, 74);
    x.fillStyle = n.col;
    x.fillRect(0, y, 8, 74);
    x.fillStyle = '#ffffff';
    for (let px = 36; px > 20 && ((x.font = `600 ${px}px ${FONT}`), x.measureText(n.txt).width > cv.width - 48); px--);
    x.fillText(n.txt, 26, y + 49);
  });
  noteP.tex.needsUpdate = true;
}

/** a trophy won: a card on your right, across from the calls, while the page's own is up (game/trophies.ts) */
const CUP = new Path2D('M7 3h10v4a5 5 0 0 1-10 0zM7 5H4v1a3 3 0 0 0 3 3M17 5h3v1a3 3 0 0 1-3 3M12 12v4M8 20h8M9 16h6l1 4H8z');
function drawTrophy() {
  const el = shownEl('h-trophy'),
    small = el?.querySelector('small')?.textContent ?? '',
    name = el?.querySelector('b')?.textContent ?? '',
    key = el ? `${small}: ${name}` : '';
  troP.mesh.visible = !!el;
  if (key === vr.trophy) return;
  vr.trophy = key;
  if (!el) return;
  buzz(0.4, 160);
  const { x, cv } = troP,
    col = getComputedStyle(el).getPropertyValue('--tc').trim() || '#ffd23d';
  x.clearRect(0, 0, cv.width, cv.height);
  x.fillStyle = 'rgba(3, 6, 14, 0.9)';
  x.fillRect(0, 0, cv.width, cv.height);
  x.strokeStyle = col;
  x.lineWidth = 6;
  x.strokeRect(3, 3, cv.width - 6, cv.height - 6);
  x.save();
  x.translate(24, 28);
  x.scale(5.2, 5.2);
  x.lineWidth = 1.5;
  x.stroke(CUP);
  x.restore();
  x.textAlign = 'left';
  x.fillStyle = col;
  x.font = `600 32px ${FONT}`;
  x.fillText(small, 176, 74);
  x.fillStyle = '#ffffff';
  for (let px = 52; px > 26 && ((x.font = `700 ${px}px ${FONT}`), x.measureText(name).width > cv.width - 200); px--);
  x.fillText(name, 176, 134);
  troP.tex.needsUpdate = true;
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
/* round your head: the edges darken while the view turns, and all of it goes dark for the trip to and from the rail */
const shadeMat = new THREE.ShaderMaterial({
    uniforms: { dark: { value: 0 }, edge: { value: 0 } },
    vertexShader: `varying vec3 vD;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vD = mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec3 vD; uniform float dark; uniform float edge;
      void main() {
        float a = acos(clamp(-normalize(vD).z, -1.0, 1.0));
        gl_FragColor = vec4(0.0, 0.0, 0.0, max(dark, edge * smoothstep(0.42, 0.82, a)));
      }`,
    side: THREE.BackSide,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  }),
  shadeMesh = new THREE.Mesh(new THREE.SphereGeometry(5, 32, 20), shadeMat);
shadeMesh.renderOrder = 8;
shadeMesh.frustumCulled = false;
scene.add(shadeMesh);
/** the comfort shading this frame */
function shadeView(dt: number) {
  const f = G.af && G.af.ph !== 'offer' ? G.af : null,
    u = shadeMat.uniforms,
    turn =
      !S.vig || mode !== 'play'
        ? 0
        : G.brl && S.rolls === 'true' && !S.calm
          ? 0.45
          : f
            ? Math.min(1, Math.max(0, Math.abs(f.vt ?? 0) - 0.08) / 0.35)
            : 0;
  u.edge.value += (turn * 0.92 - u.edge.value) * Math.min(1, dt * 5);
  u.dark.value = Math.min(1, G.afk ?? 0);
  shadeMesh.position.copy(renderer!.xr.getCamera().position);
  shadeMesh.visible = u.dark.value > 0.01 || u.edge.value > 0.01;
}
/** you and everything that goes with you: your head, hands and displays. A barrel roll turns all of it round together,
    so what you point at stays under your aim while the world goes round */
const rig = new THREE.Group();
rig.add(cam);
scene.add(rig);
/** turn the rig as far as the roll has got, about the line ahead through your head */
function rollView() {
  const a = S.rolls === 'true' && mode === 'play' ? -rollTurn() : 0,
    p = cam.position,
    c = Math.cos(a),
    s = Math.sin(a);
  rig.rotation.z = a;
  rig.position.set(a ? p.x - (p.x * c - p.y * s) : 0, a ? p.y - (p.x * s + p.y * c) : 0, 0);
  rig.updateMatrixWorld(true);
}
/** a pointing ray as the displays see it, which turn with you */
function inRig(r: { o: V3; d: V3 } | null) {
  const a = rig.rotation.z;
  if (!r || !a) return r;
  const c = Math.cos(a),
    s = Math.sin(a),
    x = r.o[0] - rig.position.x,
    y = r.o[1] - rig.position.y;
  return {
    o: [x * c + y * s, y * c - x * s, r.o[2]] as V3,
    d: [r.d[0] * c + r.d[1] * s, r.d[1] * c - r.d[0] * s, r.d[2]] as V3,
  };
}
scene.background = new THREE.Color(0x000000);
halo.mesh.renderOrder = 1;
core.mesh.renderOrder = 2;
glows.mesh.renderOrder = 3;
hurtMesh.renderOrder = 9;
cursor.renderOrder = 11;
scene.add(fills.mesh, halo.mesh, core.mesh, glows.mesh, hurtMesh);
rig.add(cursor);

/** camera space → screen point at depth d (for effects, which live on the flat screen) */
/** a point on the flat view's screen, out at this depth. (Screen places bank and shake with the flat view, and the
    headset's world doesn't, so that comes off first: without it everything lands off to one side in a curve) */
const scr = (x: number, y: number, d: number): V3 => {
  const [u, v] = fromScr(x, y);
  return [((u - W / 2) / F) * d, (-(v - H / 2) / F) * d, d];
};
/** the line a shot takes: from the muzzle of the gun that fired it, along that controller's aiming line (Spread's outer
    shots fan out to its sides), as far as what it hits */
function shotLine(b: Bolt, gun: V3): [V3, V3] {
  const h =
      (b.g !== undefined ? hands.find((h) => h.c === b.g) : undefined) ??
      (hands[aimH]?.src ? hands[aimH] : hands[1 - aimH]),
    r = h && ray(h),
    far = b.o?.cz ?? 120;
  if (!r) return [gun, scr(b.x1, b.y1, far)];
  const s = (b.fan ?? 0) / F,
    n = Math.hypot(r.d[0], r.d[2]) || 1,
    d: V3 = [r.d[0] + (r.d[2] / n) * s, r.d[1], r.d[2] - (r.d[0] / n) * s],
    k = b.o && d[2] > 0.2 ? far / d[2] : far;
  return [h!.tip ?? gun, [r.o[0] + d[0] * k, r.o[1] + d[1] * k, r.o[2] + d[2] * k]];
}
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
        fc = rgb(inArk() ? WALL : fl[k]);
      for (const [a, b, c] of tris) fills.tri(all[a], all[b], all[c], fc, 1);
      core.poly(B.outer, lc, al, true);
      /* (its ribbed plates, and the wedge between the mouths) */
      const web = inArk() ? rgb(PLATE) : lc;
      for (const w of B.web.quads) fills.poly(w, fc, 1);
      for (const l of B.web.lines) core.add(l[0], l[1], web, al * (l[2] ?? 1) * 0.7);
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
    /* (far off the lines crowd together, so they ease off, or a street's end burns out to white) */
    const near = q.dz < 60,
      ease = Math.max(0.35, Math.min(1, 70 / Math.max(1, q.dz)));
    for (const l of q.lines) {
      const w = l[2] ?? 1;
      if (w < 0.02) continue;
      const b = (al * Math.max(1, Math.min(4, Math.round(w * 4)))) / 4;
      core.add(l[0], l[1], lc, b * ease);
      if (near) halo.add(l[0], l[1], lc, b * 0.1);
    }
    if (q.nodes.length && q.dz < 90) for (const v of q.nodes) glows.add(v, 0.45, rgb(p[0]), 1);
  }
}
/** distant hills and the horizon all the way round, over the open range */
function buildSky() {
  const sk = G.sk;
  if (sk?.s) heavens(penOf(brush), sk.s, sk.w);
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
  /* (the moon over the Dune sea) */
  if (isDunes(landOf(G.L, G.sector))) moonsVR(brush, sk.f);
  if (isMoon(landOf(G.L, G.sector))) planetVR(brush, sk.f);
}

/** the dogfight arena, drawn with this scene's batches */
const brush: Brush = {
  line: (a, b, c, k) => core.add(a, b, c, k),
  halo: (a, b, c, k) => halo.add(a, b, c, k),
  poly: (p, c, k) => fills.poly(p, c, k),
  glow: (v, s, c, k) => glows.add(v, s, c, k),
  world: (w) => placeWorld(scene, w, rgb, () => lineMat(1.4)),
  rgb,
};
/** a cyan diamond round the fighter you're chasing, or (Auto-follow) whatever your craft is going after */
function buildLock() {
  const f = G.af;
  const lead = f?.fol ?? f?.seek?.o,
    o = f?.lock ?? f?.tgt;
  if (!f || (!o && !lead) || f.ph !== 'fight') return;
  const a: V3 = lead ? leadAt(lead) : isGun(o!) ? cvWorld(G.cv!, o.l) : [o!.ap!.x, o!.ap!.y, o!.ap!.z],
    c = cs(...a),
    r = Math.max(lead && isBoss(lead) ? 30 : 5.5, Math.hypot(...c) * 0.06),
    col = rgb(GUN),
    at = (u: number, v: number): V3 => [c[0] + u * r, c[1] + v * r, c[2]];
  for (const [u, v] of [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ])
    for (const s of [-1, 1]) {
      const p = at(u, v),
        q = at(u ? u * 0.68 : s * 0.32, v ? v * 0.68 : s * 0.32);
      core.add(p, q, col, 1.4);
      halo.add(p, q, col, 0.5);
    }
}

/** enemies, bosses, fighters, the supply drop and the satellite beam, from the renderer's recording */
function buildParts() {
  for (const p of vr.parts) {
    if (p.world) {
      brush.world(p.world);
      continue;
    }
    const c = p.hot ? STRUCK : rgb(p.col),
      /* (a model's lines crowd together, more so the further off it is, and their glows add up to white with the detail
         lost: so the glow is faint, and it and the lines ease off with distance) */
      z = Math.max(1, p.v[0]?.[2] ?? 1),
      k = p.k ?? Math.min(p.tube ? 1.6 : 1, 0.6 + p.lw * 0.6) * (p.tube ? 1 : Math.max(0.28, Math.min(1, 40 / z))),
      soft = p.tube ? 0.55 : 0.09 * Math.min(1, 30 / z);
    for (let i = 0; i < p.e.length; i += 2) {
      const a = p.v[p.e[i]],
        b = p.v[p.e[i + 1]];
      if (!a || !b) continue;
      core.add(a, b, c, k);
      if (!p.quiet) halo.add(a, b, c, soft);
    }
    if (p.core) glows.add(p.core.at, p.core.r * 4, rgb(p.col), 1);
    /* the boss parts you shoot are solid, and tint orange when struck */
    if (p.faces && p.fill) {
      const fc = p.flash ? FC.copy(rgb(p.fill)).lerp(STRUCK, Math.min(1, p.flash)) : rgb(p.fill);
      for (const f of p.faces) {
        const pts = f.map((j) => p.v[j]);
        if (pts.every(Boolean)) fills.poly(pts, fc, 1);
      }
    }
  }
}
const FC = new THREE.Color(),
  STRUCK = new THREE.Color(HIT);
const ROCKET = new THREE.Color('#ffe0c2'),
  FLAME = new THREE.Color('#ff7a1a'),
  SMOKE = new THREE.Color('#ffd2b0'),
  FIRE_A = new THREE.Color('#ffd27a'),
  FIRE_B = new THREE.Color('#ff6a1f'),
  TRACER = new THREE.Color('#fff6c2');

/** the power meters: flat bars that face you, just above each target */
function buildMeters() {
  /* how far off what you're aiming at is, in small figures by your aim */
  const far = mode === 'play' ? rangeNow() : null;
  if (far) {
    const h = inp.dual && !target(inp.ax[1], inp.ay[1]) ? 0 : 1,
      [x, y] = inp.dual ? [inp.ax[h], inp.ay[h]] : [inp.rx, inp.ry],
      z = Math.min(60, far.z);
    for (const [a, b, c, d] of strokes(far.m)) core.add(scr(x + 24 + a * 8, y + 32 - b * 7, z), scr(x + 24 + c * 8, y + 32 - d * 7, z), RANGE, 1.1 * far.a);
  }
  /* what you can shoot on a boss you're flying round, in corner brackets */
  for (const m of marks()) {
    const col = rgb(m.hit ? HIT : m.core ? MARK_CORE : MARK);
    for (const [a, b, c, d] of corners(m.r, m.arm)) {
      const p = scr(m.x + a, m.y + b, m.cz).map((v) => v * 0.93) as V3,
        q = scr(m.x + c, m.y + d, m.cz).map((v) => v * 0.93) as V3;
      core.add(p, q, col, (m.core ? 2.4 : 1.6) * m.a);
    }
  }
  for (const m of meters(true)) {
    /* (a little nearer than what it's on, so it's never buried in it) */
    const c = (m.at ?? scr(m.x, m.y, m.cz)).map((v) => v * 0.94) as V3,
      d = Math.hypot(...c),
      u = d / F,
      n = Math.hypot(c[0], c[2]) || 1,
      rx = c[2] / n,
      rz = -c[0] / n,
      h = METER_H * 1.2,
      /* a point on it: px across from its middle, py up from its foot, in screen units; near: in front of the rest */
      at = (px: number, py: number, near = 0): V3 => {
        const q = 1 - near * 0.004;
        return [(c[0] + rx * px * u) * q, (c[1] + py * u) * q, (c[2] + rz * px * u) * q];
      },
      x0 = -m.w / 2,
      box = (a: number, b: number, y0: number, y1: number, near: number) => [at(a, y0, near), at(b, y0, near), at(b, y1, near), at(a, y1, near)];
    fills.poly(box(x0 - 2, -x0 + 2, -2, h + 2, 0), METER_BACK, m.a);
    if (m.was > m.k) fills.poly(box(x0, x0 + m.w * m.was, 0, h, 1), WHITE, m.a);
    if (m.k > 0) fills.poly(box(x0, x0 + m.w * m.k, 0, h, 2), rgb(meterCol(m.k)), m.a);
    core.poly(box(x0 - 2, -x0 + 2, -2, h + 2, 3), m.hit && !S.calm ? WHITE : METER_EDGE, 0.7 * m.a, true);
    if (m.arm != null) core.add(at(x0 + m.w * m.arm, -5, 3), at(x0 + m.w * m.arm, h + 5, 3), rgb(ECOL.pu), 1.4 * m.a);
  }
}
const RANGE = new THREE.Color('#d6f6ff');
const METER_BACK = new THREE.Color('#05080c'),
  METER_EDGE = new THREE.Color('#c8d6e0');

/** power-ups, enemy plasma, explosions and your cannon fire */
/** the gun under your belly, that the laser, Furnace and Cryo lance fire from, turned toward what you're aiming at; returns its muzzle */
function bellyGun(to: V3): V3 {
  const o: V3 = [0, -0.95, 0.75],
    d: V3 = [to[0] - o[0], to[1] - o[1], to[2] - o[2]],
    l = Math.hypot(...d) || 1,
    f = d.map((v) => v / l) as V3,
    m = Math.hypot(f[0], f[2]) || 1,
    r: V3 = [f[2] / m, 0, -f[0] / m],
    u: V3 = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]],
    c = rgb(GUN),
    P = (z: number, a: number, w: number): V3 => [0, 1, 2].map((i) => o[i] + f[i] * z + r[i] * Math.cos(a) * w + u[i] * Math.sin(a) * w) as V3,
    rings: [number, number][] = [[-0.25, 0.13], [0.1, 0.13], [0.14, 0.055], [0.6, 0.045], [0.62, 0.07], [0.7, 0.07]];
  rings.forEach(([z, w], i) => {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * 6.283,
        b = ((k + 1) / 8) * 6.283;
      core.add(P(z, a, w), P(z, b, w), c, 0.8);
      if (i) core.add(P(rings[i - 1][0], a, rings[i - 1][1]), P(z, a, w), c, 0.5);
    }
  });
  return P(0.72, 0, 0);
}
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
      /* (bigger out in a dogfight, where they start far off) */
      s = (o.hit > 0 ? 1.25 : 1) * (o.wp ? 1.8 : 1),
      ring: V3[] = [];
    for (let i = 0; i < nv; i++) {
      const a = sp ? (i * Math.PI) / 2 : (i * Math.PI) / 3 + Math.PI / 6;
      ring.push([c[0] + Math.cos(a) * (sp ? 2 : 1.7) * sq * s, c[1] + Math.sin(a) * (sp ? 2 : 1.7) * s, c[2]]);
    }
    core.poly(ring, WHITE, 1, true);
    halo.poly(ring, sp ? gc : pu, 0.8, true);
    glows.add(c, 3, sp ? gc : pu, 0.35);
  }
  /* fire, smoke and sparks off a boss's stripped side, and the flares it drops */
  for (const w of G.boss?.wr ?? G.crash?.wr ?? []) {
    const k = w.t / w.life,
      c = cs(...w.p);
    if (c[2] < 0.3) continue;
    if (w.k === 'smoke') glows.add(c, w.r + k * 9, SMOKE, 0.3 * (1 - k));
    else if (w.k === 'fire') glows.add(c, w.r * (1 - k * 0.6), k < 0.35 ? FIRE_A : FIRE_B, 0.95 * (1 - k));
    else core.add(cs(w.p[0] - w.v[0] * 0.05, w.p[1] - w.v[1] * 0.05, w.p[2] - w.v[2] * 0.05), c, FIRE_A, 1 - k);
  }
  for (const f of G.boss?.flr ?? []) {
    const c = cs(...f.p),
      fade = Math.min(1, (f.life - f.t) / 0.5);
    if (c[2] < 0.3) continue;
    glows.add(c, 4, rgb(FLARE_COL), fade);
    glows.add(c, 1.2, WHITE, fade);
    core.add(cs(f.p[0] - f.v[0] * 0.3, f.p[1] - f.v[1] * 0.3, f.p[2] - f.v[2] * 0.3), c, FIRE_B, 0.6 * fade);
  }
  const bul = rgb(ECOL.bul),
    hot = rgb('#ffb36b');
  for (const b of G.bul) {
    if (b.gone) continue;
    const c = cs(b.x, b.y, b.z);
    /* (in a dogfight shots can come from behind, and you can look round at them) */
    if (c[2] < 0.3 && !G.af) continue;
    if (b.fan) {
      /* a turbine hurled by the crippled Leviathan is a model, recorded with the rest (render/drone.ts): only its smoke is here */
      (b.trail ?? []).forEach((p, i) => {
        const q = cs(p[0], p[1], p[2]);
        if (q[2] > 0.3) glows.add(q, 1 + (i / 16) * 3.5, SMOKE, 0.14 * (1 - i / 16));
      });
      continue;
    }
    if (b.rkt) {
      /* a rocket: a pale body, a flame at its tail and puffs of smoke behind */
      const tail = cs(b.x - b.vx * 0.05, b.y - b.vy * 0.05, b.z - b.vz * 0.05);
      /* (the Ironclad's big missile: a thick body with fins) */
      if (b.big) {
        const sp = Math.hypot(b.vx, b.vy, b.vz) || 1,
          u: V3 = [b.vx / sp, b.vy / sp, b.vz / sp],
          h = Math.hypot(u[0], u[2]) || 1,
          a: V3 = [u[2] / h, 0, -u[0] / h],
          e: V3 = [u[1] * a[2], u[2] * a[0] - u[0] * a[2], -u[1] * a[0]],
          at = (l: number, x: number, y: number) => cs(b.x + u[0] * l + a[0] * x + e[0] * y, b.y + u[1] * l + a[1] * x + e[1] * y, b.z + u[2] * l + a[2] * x + e[2] * y),
          col = b.hit > 0 ? rgb(HIT) : ROCKET;
        for (let n = 0; n < 6; n++) {
          const p = [Math.cos(n * 1.047), Math.sin(n * 1.047)],
            q = [Math.cos((n + 1) * 1.047), Math.sin((n + 1) * 1.047)];
          fills.poly([at(-9, p[0], p[1]), at(-2, p[0], p[1]), at(-2, q[0], q[1]), at(-9, q[0], q[1])], rgb('#4a3a34'), 1);
          core.add(at(-9, p[0], p[1]), at(-2, p[0], p[1]), col, 0.9);
          core.add(at(-2, p[0], p[1]), at(0, 0, 0), col, 0.9);
          core.add(at(-2, p[0], p[1]), at(-2, q[0], q[1]), col, 0.7);
          if (n % 2) core.poly([at(-6, p[0], p[1]), at(-9, p[0] * 2.6, p[1] * 2.6), at(-9, p[0], p[1])], col, 0.9);
        }
      }
      /* (a seeking grenade: a fat round with a glowing red eye) */
      if (b.gr) glows.add(c, 1.7, rgb('#ff3d2e'), 0.9);
      core.add(tail, c, ROCKET, 1.2);
      glows.add(tail, 1.4, FLAME, 1);
      (b.trail ?? []).forEach((p, i) => {
        const q = cs(p[0], p[1], p[2]);
        if (q[2] > 0.3) glows.add(q, 0.6 + (i / 16) * 2.4, SMOKE, 0.13 * (1 - i / 16));
      });
      continue;
    }
    if (b.tr) {
      /* (a rail slug: a longer, brighter streak) */
      const s = b.rl ? 0.09 : 0.05;
      core.add(cs(b.x - b.vx * s, b.y - b.vy * s, b.z - b.vz * s), c, TRACER, 1);
      glows.add(c, b.rl ? 2 : 0.9, TRACER, b.rl ? 1 : 0.8);
      continue;
    }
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
  countGlow();
  for (const e of G.fx) {
    if (e.t < 0) continue;
    const k = e.t / e.life,
      a = 1 - k,
      col = rgb(e.col ?? '#ffffff'),
      at = scr(e.x, e.y, D);
    if (e.k === 'flash') glows.add(at, (e.r ?? 20) * u * 1.8, col, a * 0.7 * glowEase(e.x, e.y));
    else if (e.k === 'ball') glows.add(at, (e.r ?? 20) * u * (1 + k), col, a * 0.5 * glowEase(e.x, e.y));
    else if (e.k === 'tracer' && e.x2 != null && e.y2 != null) core.add(scr(e.x, e.y, 80), scr(e.x2, e.y2, 80), col, a);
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
    if (m.air) {
      /* (in a dogfight: out in the arena, wherever you're looking) */
      const p = m.air.tr.map((q) => cs(...q)),
        at = cs(...m.air.p),
        s = m.kind === 'swarm' ? 0.6 : 1,
        /* (it stays easy to see a long way off) */
        far = Math.max(1, Math.hypot(...at) / 45);
      for (let i = 1; i < p.length; i++) halo.add(p[i - 1], p[i], gc, (i / p.length) * s);
      if (p.length) core.add(p[Math.max(0, p.length - 4)], at, WHITE, 1);
      glows.add(at, 2.2 * s * far, gc, 1);
      glows.add(at, 0.8 * s * far, WHITE, 1);
      continue;
    }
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
    const from = bellyGun(end);
    halo.add(from, end, gc, 1.6 * fade);
    core.add(from, end, WHITE, 1.4 * fade);
    glows.add(end, 2.5, gc, 0.8 * fade);
  }
  /* the Furnace's fire or the Cryo lance's beam, from each gun to where you aim; and the guns' glow as they heat up */
  for (const [i, h] of hands.length ? [...hands.entries()] : ([[0, null]] as const)) {
    const k = handWarm(h ? h.c : 0, i);
    if (k) glows.add((h && h.src && h.tip) || gun, 0.05 + k * 0.07, rgb('#ff3a1c'), k * 0.6);
  }
  for (const j of G.jet ? [G.jet] : []) {
    const J = JET[j.k],
      c = rgb(J.col),
      fade = Math.min(1, j.t / 0.25, (J.t - j.t) / 0.12 + 0.15),
      far = j.k === 'flame' ? 45 : (target()?.cz ?? 60),
      end = scr(inp.rx, inp.ry, far),
      from = bellyGun(end),
      now = S.calm ? 0 : performance.now() / 1000;
    if (j.k === 'cryo') {
      halo.add(from, end, c, 1.6 * fade);
      core.add(from, end, WHITE, 1.4 * fade);
      glows.add(end, 2.2, c, 0.8 * fade);
      continue;
    }
    for (let i = 0; i < 22; i++) {
      const k = (i / 22 + now * 2.2) % 1,
        a = i * 2.4,
        w = 0.05 + (J.r * 0.75 * far * k * k) / F,
        p = lerp(from, end, k);
      glows.add(
        [p[0] + Math.cos(a) * w * 0.6, p[1] + Math.sin(a) * w * 0.6, p[2]],
        0.12 + w * 1.1,
        rgb(k < 0.25 ? '#fff0b0' : k < 0.6 ? '#ffb02e' : '#ff5a1a'),
        fade * (0.8 - k * 0.45),
      );
    }
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + now * 3,
        w = (J.r * 0.7 * far) / F;
      halo.add(from, [end[0] + Math.cos(a) * w, end[1] + Math.sin(a) * w, end[2]], c, 0.5 * fade);
    }
  }
  /* each bolt flies straight out of the gun in your hand, along its aiming line */
  for (const b of G.bo) {
    const k = Math.min(1, b.t / b.dur),
      [from, end] = (b.ray ??= shotLine(b, gun)),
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
  /** pushed over with a hidden path or fork coming up: when, and which way. Let go quickly and it's a roll after all */
  ln: { at: number; dir: number } | null;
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
      h: Hand = {
        grp,
        src: null,
        was: [],
        flick: 0,
        fx: 0,
        ln: null,
        trig: false,
        c: i,
        aim: null,
        tip: null,
        gun: new Gun(lineMat),
      };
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
      /* a choice is up: the trigger picks the one this hand points at. While the game holds still for it, that's all
         the trigger does */
      const a = askNow();
      if (a?.btns.length) {
        aimH = i;
        if (answer(a, pickAsk(h, a).i) || held()) return;
      }
      /* the weapon wheel is up: the trigger picks the chamber this hand points at, and doesn't fire */
      const w = pickRev(h).i;
      if (w >= 0) {
        if (pickSpecial(SPECIALS[w])) buzz(0.4, 40);
        return;
      }
      h.trig = true;
      if (mode === 'play') {
        aimH = i;
        inp.pFire = inp.gFire[h.c] = true;
        inp.cool = Math.min(inp.cool, 0);
        inp.gCool[h.c] = Math.min(inp.gCool[h.c], 0);
      } else {
        aimH = i;
        /* (the trigger you've been firing with doesn't skip the ending) */
        if (mode === 'end') return;
        if (!pickHover() && shuts()) act('back');
        else choose(hover);
      }
    });
    grp.addEventListener('selectend', () => {
      h.trig = false;
      inp.gFire[h.c] = false;
      inp.pFire = hands.some((x) => x.trig);
    });
    rig.add(grp);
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
  hover = Math.max(
    0,
    vrBtns().findIndex((b) => b[1] === 'code'),
  );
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
  if (pz <= 1) {
    /* (pointing out to your side or behind you: the edge of what it can aim at, never where it last pointed) */
    h.aim = [px < 0 ? -W : 2 * W, H / 2];
    return;
  }
  const s = toScr(W / 2 + (px / pz) * F, H / 2 - (py / pz) * F);
  h.aim = [Math.max(-W, Math.min(2 * W, s[0])), Math.max(-H, Math.min(2 * H, s[1]))];
}
/** point the reticle (and so the lock-on, the laser and the specials) where a hand points */
function aimWith(h: Hand) {
  if (!h.aim) return;
  inp.rx = h.aim[0];
  inp.ry = h.aim[1];
}

/** the game is holding still for a choice */
const held = () => G.af?.ph === 'offer';
/** in the middle of crossing to another street or valley */
const crossing = () => !G.af && !!G.L?.hops?.some((h) => G.z > h.z - G.v * 3 && G.z < h.z + h.len);
/** the hand whose thumbstick steers, when you steer in a dogfight: the left, or the only one */
function steerHand(): Hand | undefined {
  const f = G.af;
  if (!f || f.ph !== 'fight' || !youFly() || mode !== 'play') return;
  const on = hands.filter((h) => h.src?.gamepad);
  return on.find((h) => h.src!.handedness === 'left') ?? on[0];
}
/** past a small dead zone, 0 to 1 either way */
const stick = (v: number) => (Math.abs(v) < 0.15 ? 0 : (Math.sign(v) * (Math.abs(v) - 0.15)) / 0.85);

/** buttons and thumbsticks, and where each hand points; gives the aiming hand's gun tip */
function pollInput(): V3 {
  const play = mode === 'play';
  let lean = 0;
  /* (the browser's own pointer may have been left on a button as you went in, which would hold your aim in the middle) */
  inp.over = false;
  hands.forEach(aimOf);
  /* a controller in each hand, not linked: each fires its own cannon where it points */
  inp.dual =
    play && !vr.linked && hands.length === 2 && hands.every((h) => h.src && h.aim) && hands[0].c !== hands[1].c;
  for (const h of hands)
    if (h.aim) {
      inp.ax[h.c] = h.aim[0];
      inp.ay[h.c] = h.aim[1];
    }
  if (play) aimWith(hands[aimH].aim ? hands[aimH] : hands[1 - aimH]);
  const helm = steerHand(),
    wait = held();
  vr.steer = [0, 0];
  hands.forEach((h, i) => {
    const gp = h.src?.gamepad;
    if (!gp) return;
    const right = h.src!.handedness !== 'left',
      down = gp.buttons.map((b) => b.pressed),
      press = (i: number) => !!down[i] && !h.was[i];
    if (play && wait) {
      /* (only pausing and choosing, until you've chosen) */
      if (press(5) && right) pause();
    } else if (play) {
      if (press(1)) {
        used.fire = true;
        /* the special goes where the hand you squeezed points */
        aimH = i;
        aimWith(h);
        vr.muzzle = h.tip;
        fireSpecial();
        vr.muzzle = null;
      }
      if (press(3)) {
        /* (one controller, steering: its click rolls, the way you're steering) */
        if (h === helm && hands.filter((x) => x.src?.gamepad).length < 2) barrelRoll(Math.sign(gp.axes[2] ?? 0) || 1);
        /* (steering with the left stick, with the right one free to roll: its click is a boost) */
        else if (h === helm && youFly()) thrust(true);
        else dodge();
      }
      /* (X, or A with only one controller, follows what you've locked on to; the satellite is no use out there) */
      if (press(4) && !((!right || hands.filter((x) => x.src?.gamepad).length < 2) && pressFollow())) right ? nova() : callSatellite();
      if (press(5)) right ? pause() : callAirstrike();
    } else if (mode === 'end') {
      if (press(5) && !G.cut) pause();
      else if (press(4) || press(5)) G.cut ? endCut() : endFinale();
    } else {
      /* in a menu: A or X picks the highlighted button; B or Y backs out of the pause menu */
      if (press(4)) choose(hover);
      if (press(5) && kb.open) closeKeyboard();
      else if (press(5) && [GUIDE, OPTIONS, LEVELS].includes(menuNow.title)) act('back');
      else if (press(5) && mode === 'pause') act('resume');
    }
    const sx = gp.axes[2] ?? 0,
      sy = gp.axes[3] ?? 0;
    if (h === helm) {
      /* (let go of the click: a tap boosts) */
      if (!down[3] && h.was[3] && thrust(false)) pulse(h, 0.9, 220);
      vr.steer = [stick(sx), stick(sy)];
      /* (nothing is flicked, or left over for when you stop steering) */
      h.flick = Math.sign(sy) || 1;
      h.fx = Math.sign(sx) || 1;
      h.was = down;
      return;
    }
    if (Math.abs(sx) > 0.6) lean = Math.sign(sx);
    if (h.flick && Math.abs(sy) < 0.3) h.flick = 0;
    else if (!h.flick && Math.abs(sy) > 0.7) {
      h.flick = Math.sign(sy);
      const a = askNow();
      /* the stick reads negative when pushed up */
      if (a?.btns.length) answer(a, h.flick < 0 ? 0 : 1);
      else if (play && h.flick < 0) {
        used.swap = true;
        /* a click in the hand you flicked, as the chamber turns */
        if (cycleSpecial()) pulse(h, 0.4, 30);
      } else if (play) {
        toggleDeflector();
        pulse(h, G.df ? 0.5 : 0.2, G.df ? 60 : 30);
      } else if (kb.open) hover = moveKey(hover, 0, h.flick);
      else hover = Math.max(0, Math.min(menuRects.length - 1, (hover < 0 ? -menuCols : hover) + h.flick * menuCols));
    }
    /* on the keyboard, a flick left or right moves along the row */
    if (h.fx && Math.abs(sx) < 0.3) {
      h.fx = 0;
      if (h.ln && play && !wait && performance.now() - h.ln.at < 350) {
        barrelRoll(h.ln.dir);
        pulse(h, 0.8, 90);
      }
      h.ln = null;
    } else if (!h.fx && Math.abs(sx) > 0.7) {
      h.fx = Math.sign(sx);
      /* in play, a flick left or right is a barrel roll that way (holding it over still leans toward a hidden
         path) */
      if (play && wait) {
        /* (nothing to roll away from while the game holds still) */
      } else if (play && leanable()) {
        /* (holding it steers for the path, without a roll getting in the way) */
        h.ln = { at: performance.now(), dir: h.fx };
        pulse(h, 0.3, 30);
      } else if (play && crossing()) {
        /* (crossing over the roofs: a push that way is for steering, never a roll) */
      } else if (play) {
        barrelRoll(h.fx);
        pulse(h, 0.8, 90);
      } else if (kb.open) hover = moveKey(hover, h.fx, 0);
      else if (menuCols > 1) hover = Math.max(0, Math.min(menuRects.length - 1, hover + h.fx));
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

/** how far round a barrel roll has got, in radians */
function rollTurn() {
  if (!G.brl || S.calm) return 0;
  const k = Math.min(1, G.brl.t / ROLL_T);
  return G.brl.dir * Math.PI * 2 * k * k * (3 - 2 * k);
}
const boosting = () => (G.af?.boost ?? 0) > 0;
/** a boost: streaks rushing back past you, out at the sides so they never cover what's ahead (not with Reduce motion) */
function buildBoost() {
  if (!boosting() || S.calm) return;
  const k = Math.min(1, G.af!.boost! / 0.5),
    c = rgb(GUN),
    now = performance.now() / 1000;
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4,
      r = 7 + (i % 3) * 2,
      z = 60 - ((now * 1.6 + i / 18) % 1) * 70;
    halo.add([Math.cos(a) * r, Math.sin(a) * r, z], [Math.cos(a) * r, Math.sin(a) * r, z + 7], c, 0.5 * k);
    core.add([Math.cos(a) * r, Math.sin(a) * r, z], [Math.cos(a) * r, Math.sin(a) * r, z + 7], c, 0.6 * k);
  }
}
/** and streaks of light that wheel round you as you roll, out at the sides so they never cover what's ahead */
function buildRoll() {
  if (!G.brl || S.calm || S.rolls === 'true') return;
  const a0 = rollTurn(),
    fade = Math.sin(Math.PI * Math.min(1, G.brl.t / ROLL_T)),
    c = rgb(GUN);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - a0,
      at = (b: number, z: number): V3 => [Math.cos(b) * 3.2, Math.sin(b) * 3.2, z];
    halo.add(at(a, 2.5), at(a + G.brl.dir * 0.35, 5), c, 0.8 * fade);
    core.add(at(a, 2.5), at(a + G.brl.dir * 0.35, 5), c, 0.9 * fade);
  }
}

let lastT = 0;
/** how red a hand's cannon glows: its own firing, or with the two linked, the aiming hand's does it all */
const handWarm = (c: number, i: number) => (inp.dual ? warmth(c) : i === aimH || !hands.length ? Math.max(warmth(0), warmth(1)) : 0);
/** each hand's cannon follows the game: its Mark, recoil, heat, ammunition and lock; a flash at a muzzle that fired */
function updateGuns(dt: number) {
  hands.forEach((h, i) => {
    /* with a cannon in each hand each recoils on its own; linked, the aiming hand's gun does all the firing */
    const rec = inp.dual ? G.rec[h.c] : i === aimH ? Math.max(G.rec[0], G.rec[1]) : 0,
      locked = mode === 'play' && (inp.dual ? !!target(inp.ax[h.c], inp.ay[h.c]) : i === aimH && !!target());
    h.gun.update(G.tier, rec, dt, G.ammo, locked, S.calm, handWarm(h.c, i));
    /* a barrel roll with the view kept level: the guns spin once round in your hands instead */
    h.gun.root.rotation.z = S.rolls === 'true' ? 0 : -rollTurn();
    if (rec > 0.45 && h.tip && h.grp.visible) {
      glows.add(h.tip, 0.12 * rec, rgb(GUN), rec);
      glows.add(h.tip, 0.05 * rec, WHITE, rec);
    }
  });
}

function frame(t: number) {
  const dt = lastT ? Math.min(0.1, (t - lastT) / 1000) : 0;
  lastT = t;
  rollView();
  const gun = pollInput();
  step(t);
  updateGuns(dt);
  fitResolution();
  const play = mode === 'play';
  /* (under the sea there's only the dark) */
  if (G.cut?.film?.back) {
    if (G.cut.film.k !== 'sink') heavens(penOf(brush), 1 - G.cut.film.back(G.cut), 0);
  } else if (G.af && G.af.ph !== 'offer') {
    buildArena(brush);
    buildLock();
  } else {
    buildWorld();
    buildSky();
  }
  buildParts();
  buildObjects(gun);
  if (play) buildMeters();
  if (play) buildAims(gun);
  if (play) buildRoll();
  if (play) buildBoost();
  for (const h of hands) h.grp.visible = play && !!h.src;
  if (import.meta.env.DEV && showGuns) previewHands();
  /* the menu, or the HUD under your view while you play */
  menuP.mesh.visible = !play && mode !== 'end';
  hudP.mesh.visible = hudR.mesh.visible = play;
  pane(play && !G.fin && !G.cut);
  hitP.mesh.visible = false;
  skipSign(dt);
  radarP.mesh.visible = play && S.radar;
  if (radarP.mesh.visible) {
    radarP.x.clearRect(0, 0, 256, 256);
    drawRadar(radarP.x, 128, 112, 108);
    radarP.x.font = `700 20px ${FONT}`;
    radarP.x.textAlign = 'center';
    radarP.x.fillStyle = '#ffffff';
    radarP.x.fillText(radarText(), 128, 246);
    radarP.tex.needsUpdate = true;
  }
  cursor.visible = false;
  const ask = askNow();
  askP.mesh.visible = !!ask;
  /* (the big word stands well back, over the ships, not in your face) */
  askP.mesh.position.set(0, ask?.big ? (G.cut ? 3 : 1.9) : 0.3, ask?.big ? -6 : -2.3);
  askP.mesh.scale.setScalar(ask?.big ? 3.4 : 1);
  drawCues(mode === 'play' && !ask);
  guideP.mesh.visible = noteP.mesh.visible = false;
  if (ask) {
    const p = pickAsk(hands[aimH], ask),
      q = p.i < 0 ? pickAsk(hands[1 - aimH], ask) : p,
      at = q.at ?? p.at;
    askHover = q.i;
    drawAsk(ask);
    if (at && ask.btns.length) {
      cursor.visible = true;
      cursor.position.set(at[0], at[1], askP.mesh.position.z + 0.01);
    }
  }
  if (play) {
    drawNotes();
    if (!ask?.btns.length) drawGuide();
  }
  drawTrophy();
  drawRev(play);
  shadeView(dt);
  if (mode === 'end') {
    /* (nothing to point at: A skips it) */
  } else if (!play) {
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
  hurtMat.opacity = Math.max(lastShield() ? (S.calm ? 0.05 : 0.05 + 0.02 * Math.sin(performance.now() / 420)) : 0, (G.hurt / 0.7) * (S.calm ? 0.12 : 0.25));
  /* (a nuclear flash fills the whole view, a little softer than on a screen, since a headset sits right on your eyes) */
  const nuke = flashNow();
  if (nuke) {
    hurtMat.color.set(nuke.col).multiplyScalar(0.8);
    hurtMat.opacity = nuke.a;
  }
  if (G.hurt > lastHurt + 0.1) buzz(0.8, 160);
  if (G.bombs < lastBombs) buzz(1, 300);
  lastHurt = G.hurt;
  lastBombs = G.bombs;
  core.flush();
  halo.flush();
  fills.flush();
  glows.flush();
  tidyWorlds();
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
  radarP = panel(0.36, 0.36, 256, 256);
  radarP.mesh.position.set(0, -0.56, -1.2);
  radarP.mesh.rotation.x = -0.42;
  for (const [p, side] of [
    [hudP, -1],
    [hudR, 1],
  ] as const) {
    p.mesh.position.set(side * 0.72, -0.42, -1.25);
    p.mesh.rotation.set(-0.3, -side * 0.5, 0, 'YXZ');
  }
  /* (over the weapons display, clear of where you aim) */
  revP = panel(0.56, 0.56, 512, 512);
  revP.mesh.position.set(0.82, 0.08, -1.25);
  revP.mesh.rotation.set(0, -0.5, 0, 'YXZ');
  revP.mesh.visible = false;
  /* a choice: a little above eye level, over what it's about; the arrow at either side; messages at the upper left */
  askP = panel(1.4, 0.75, 960, 514);
  askP.mesh.position.set(0, 0.3, -2.3);
  guideP = panel(0.64, 0.4, 400, 250);
  guideP.mesh.position.set(0.95, 0.02, -2);
  cueP = [[0, 0.62], [-0.8, 0.42], [0.8, 0.42], [0, -0.05]].map(([px, py]) => {
    const p = panel(0.78, 0.56, 400, 286);
    p.mesh.position.set(px, py, -2.1);
    p.mesh.visible = false;
    rig.add(p.mesh);
    return p;
  });
  /* the sign for skipping a scene: low down, clear of what's going on */
  hitP = panel(0.34, 0.09, 640, 170);
  hitP.mesh.position.set(0, -0.325, -1.2);
  hitP.mesh.visible = false;
  hitP.mesh.name = 'low';
  rig.add(hitP.mesh);
  /* the glass in front of you, fixed to the cockpit: what cracks as your shields run out, and what alien blood lands on */
  paneP = panel(3.7, (3.7 * H) / W, 1000, Math.round((1000 * H) / W));
  paneP.mesh.position.set(0, 0.08, -1.95);
  paneP.mesh.renderOrder = 4;
  paneP.mesh.visible = false;
  rig.add(paneP.mesh);
  noteP = panel(0.9, 0.36, 640, 256);
  noteP.mesh.position.set(-1.05, 0.46, -1.8);
  noteP.mesh.rotation.set(0, 0.5, 0);
  troP = panel(0.9, 0.25, 720, 200);
  troP.mesh.position.set(1.05, 0.5, -1.6);
  troP.mesh.rotation.set(0.15, -0.5, 0);
  troP.mesh.visible = false;
  askP.mesh.visible = guideP.mesh.visible = noteP.mesh.visible = false;
  rig.add(troP.mesh, revP.mesh, menuP.mesh, hudP.mesh, hudR.mesh, radarP.mesh, askP.mesh, guideP.mesh, noteP.mesh);
  setupHands(r);
  renderer = r;
  return r;
}

function ended() {
  vr.on = false;
  fit();
  session = null;
  renderer?.setAnimationLoop(null);
  inp.pFire = inp.dual = false;
  inp.gFire = [false, false];
  inp.keys = {};
  vr.steer = [0, 0];
  vr.notes = [];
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
  fit();
  drawnMenu = drawnHud = drawnAsk = drawnGuide = drawnNotes = '';
  vr.notes = [];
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
/** dev server only: pretend to hold a controller (0 left, 1 right), pointing yaw right and pitch up (radians), with
    these buttons held and stick pushed; pull squeezes the trigger */
export function fakeHand(
  i: number,
  o: { yaw?: number; pitch?: number; buttons?: number[]; stick?: [number, number]; pull?: boolean; off?: boolean },
) {
  if (!import.meta.env.DEV) return;
  const h = hands[i],
    fire = (type: string, data?: unknown) =>
      (h.grp as unknown as { dispatchEvent(e: unknown): void }).dispatchEvent({ type, data });
  if (o.off) return fire('disconnected');
  const src = {
    handedness: i ? 'right' : 'left',
    gamepad: {
      buttons: Array.from({ length: 6 }, (_, n) => ({ pressed: !!o.buttons?.includes(n) })),
      axes: [0, 0, ...(o.stick ?? [0, 0])],
    },
  };
  if (!h.src) fire('connected', src);
  h.src = src as unknown as XRInputSource;
  h.grp.matrixAutoUpdate = true;
  h.grp.position.set(i ? 0.2 : -0.2, -0.25, -0.3);
  h.grp.rotation.set(o.pitch ?? 0, -(o.yaw ?? 0), 0, 'YXZ');
  if (!!o.pull !== h.trig) fire(o.pull ? 'selectstart' : 'selectend');
}
/** for the tests: the flight display's picture, and whether anything is up in the space just over the radar */
export const readOut = () => ({ flight: hudP.cv, low: hitP.mesh.visible });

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
  fit();
  r.setAnimationLoop(frame);
}
