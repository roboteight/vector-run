/* Drawing the buildings in the way (game/tower.ts) into the landscape's paint queue, so the VR view draws them
   too, and the flashing climb arrow on the flat view. A low building is a steel block with lit windows; a tall
   tower is hazard amber with red beacons on its roof, cracking and burning as it's shot, then sinking into a heap
   of rubble. */
import { F, FAR, H, NEAR, W } from '../config';
import { ctx } from '../dom';
import { hsh } from '../level/rng';

/** a steady pseudo-random number from 0 to 1 (hsh gives -0.5 to 0.5) */
const h01 = (a: number, b: number) => hsh(a, b) + 0.5;
import { X, Y } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import type { Tower, V3 } from '../types';
import { askHop } from '../game/city';
import { slideNow } from '../game/slide';
import { heightOf, LOW_COL, TALL_COL } from '../game/tower';
import { C, cs, toScr } from './camera';
import { queue, type Line, type QItem } from './world';

const FILL = '#05080f';

function draw(t: Tower, now: number) {
  const dz = t.z - C.z;
  t.sx = null;
  t.rc = null;
  if (dz < -t.d - 4 || dz > FAR) return;
  const bx = X(t.z) + t.x,
    dn = t.dn ?? 0,
    by = Y(t.z) - 5 - dn,
    h = heightOf(t) + dn,
    x0 = -t.hw,
    x1 = t.hw,
    zA = t.z,
    zB = t.z + t.d,
    P3 = (x: number, y: number, z: number): V3 => cs(bx + x, by + y, z),
    col = t.hit > 0 ? '#ffffff' : t.tall ? TALL_COL : LOW_COL,
    q: QItem = { dz, quads: [], lines: [], nodes: [], fill: FILL, col },
    L = q.lines,
    down = t.fall != null;
  if (down && h < 4) {
    /* rubble: a low jagged heap across the track */
    const pts: V3[] = [];
    for (let i = 0; i <= 10; i++) {
      const x = x0 + ((x1 - x0) * i) / 10,
        y = i === 0 || i === 10 ? 0 : h * (0.5 + h01(t.seed + i, 3) * 0.7);
      pts.push(P3(x, y, zA + 2));
    }
    q.quads.push([[P3(x0, 0, zA + 2), ...pts, P3(x1, 0, zA + 2)], 1]);
    for (let i = 1; i < pts.length; i++) L.push([pts[i - 1], pts[i], 0.8]);
    for (let i = 1; i < 10; i += 2) L.push([pts[i], P3(x0 + ((x1 - x0) * i) / 10 + 1, 0, zB - 2), 0.45]);
    queue(q);
    return;
  }
  /* the faces you can see, which on a box never overlap: the front, a side if you're beside it, the roof if above */
  const camX = C.x - bx,
    camY = C.y - by;
  if (camX < x0) q.quads.push([[P3(x0, 0, zA), P3(x0, 0, zB), P3(x0, h, zB), P3(x0, h, zA)], 1]);
  if (camX > x1) q.quads.push([[P3(x1, 0, zA), P3(x1, h, zA), P3(x1, h, zB), P3(x1, 0, zB)], 1]);
  if (camY > h) q.quads.push([[P3(x0, h, zA), P3(x1, h, zA), P3(x1, h, zB), P3(x0, h, zB)], 1]);
  q.quads.push([[P3(x0, 0, zA), P3(x1, 0, zA), P3(x1, h, zA), P3(x0, h, zA)], 1]);
  /* outline */
  for (const x of [x0, x1])
    L.push(
      [P3(x, 0, zA), P3(x, h, zA), 1],
      [P3(x, h, zA), P3(x, h, zB), 0.8],
      [P3(x, 0, zA), P3(x, 0, zB), 0.6],
      [P3(x, 0, zB), P3(x, h, zB), 0.5],
    );
  L.push([P3(x0, h, zA), P3(x1, h, zA), 1], [P3(x0, h, zB), P3(x1, h, zB), 0.6], [P3(x0, 0, zA), P3(x1, 0, zA), 1]);
  /* floors and mullions across the front, fainter as they recede */
  const k = t.tall ? 1 - Math.max(0, t.hp) / t.max : 0;
  for (let y = 3.5; y < h - 0.5; y += 3.5) L.push([P3(x0, y, zA), P3(x1, y, zA), 0.35]);
  for (let x = x0 + 3; x < x1 - 0.5; x += 3) L.push([P3(x, 0, zA), P3(x, h, zA), 0.22]);
  /* windows: lit ones go dark, and fires break out, as a tower is shot up */
  const lit: V3[] = [],
    fire: [number, number][] = [];
  if (dz < 140)
    for (let y = 1.75; y < h; y += 3.5)
      for (let x = x0 + 1.5; x < x1; x += 3) {
        const r = h01(t.seed + Math.round(x * 7), Math.round(y * 3));
        if (r < k * 0.6) fire.push([x, y]);
        else if (r > 0.45 + k * 0.4) lit.push(P3(x, y, zA - 0.05));
      }
  q.nodes.push(...lit);
  /* cracks spreading across the front as it weakens: zigzags from the edges toward the middle */
  if (k > 0.05) {
    const n = Math.floor(k * 9);
    for (let i = 0; i < n; i++) {
      let x = h01(t.seed, i) < 0.5 ? x0 : x1,
        y = h * (0.15 + h01(t.seed + 1, i) * 0.75);
      const dir = x === x0 ? 1 : -1;
      for (let s = 0; s < 5; s++) {
        const nx = x + dir * (1 + h01(t.seed + 2, i * 9 + s) * 2.5),
          ny = y + (h01(t.seed + 3, i * 9 + s) - 0.55) * 3;
        L.push([P3(x, y, zA - 0.08), P3(nx, ny, zA - 0.08), 0.9]);
        x = nx;
        y = ny;
      }
    }
  }
  /* a tall tower's roof: an antenna and red beacons, blinking slowly (steady with Reduce motion) */
  const beacons: Line[] = [];
  if (t.tall && !down) {
    const mx = (x0 + x1) / 2,
      mz = (zA + zB) / 2;
    L.push([P3(mx, h, mz), P3(mx, h + 7, mz), 0.9]);
    if (S.calm || Math.sin(now * 3) > 0)
      for (const [x, y, z] of [
        [mx, h + 7, mz],
        [x0 + 0.6, h + 0.6, zA],
        [x1 - 0.6, h + 0.6, zA],
      ])
        beacons.push([P3(x - 0.6, y, z), P3(x + 0.6, y, z), 1], [P3(x, y - 0.6, z), P3(x, y + 0.6, z), 1]);
  }
  queue(q);
  /* fires: flickering tongues of flame in the broken windows */
  if (fire.length) {
    const fq: Line[] = [];
    for (const [x, y] of fire) {
      const fl = S.calm ? 0.8 : 0.5 + 0.5 * Math.sin(now * 9 + x * 3 + y);
      fq.push(
        [P3(x - 0.7, y - 1, zA - 0.1), P3(x, y + 1.6 * fl, zA - 0.1), 1],
        [P3(x, y + 1.6 * fl, zA - 0.1), P3(x + 0.7, y - 1, zA - 0.1), 1],
      );
    }
    queue({ dz: dz - 0.1, quads: [], lines: fq, nodes: [], col: '#ff6a2a' });
  }
  if (beacons.length) queue({ dz: dz - 0.2, quads: [], lines: beacons, nodes: [], col: '#ff2d3d' });
  /* a standing tall tower is a target: its front face's outline on screen, for aiming anywhere on it */
  if (t.tall && !t.gone) {
    const c = P3(0, h / 2, zA);
    if (c[2] > NEAR * 2) {
      const pts = [P3(x0, 0, zA), P3(x1, h, zA)].map((v) => [
        W / 2 + (v[0] / Math.max(NEAR, v[2])) * F,
        H / 2 - (v[1] / Math.max(NEAR, v[2])) * F,
      ]);
      t.rc = [
        Math.min(pts[0][0], pts[1][0]),
        Math.min(pts[0][1], pts[1][1]),
        Math.max(pts[0][0], pts[1][0]),
        Math.max(pts[0][1], pts[1][1]),
      ];
      [t.sx, t.sy] = toScr(W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F);
      t.sr = Math.max(10, (t.hw * F) / c[2]);
      t.cz = c[2];
    }
  }
}

export function queueTowers() {
  const now = performance.now() / 1000;
  for (const t of G.L.towers) draw(t, now);
}

/** the climb cue on the flat view: an up arrow above the reticle's row, flashing twice a second (steady with
    Reduce motion) while a building is coming and you're not up yet */
export function drawClimbCue() {
  sideCue();
  /* (the rail's cue: not out in a dogfight) */
  if ((!G.cue && !G.cueB) || G.dive || (G.af && G.af.ph !== 'offer')) return;
  if (!S.calm && Math.sin((performance.now() / 1000) * Math.PI * 4) < -0.2) return;
  arrow(H * 0.26, 1, 'AIM UP');
  /* (a low bridge: over or under, whichever you like) */
  if (G.cueB && !G.cue) arrow(H * 0.7, -1, 'OR DOWN');
}
/** a crossing in a city: an arrow either side, each filling as you hold your aim over there; amber when a tower is
    coming down and you have to */
function sideCue() {
  const h = askHop(),
    r = h ? null : slideNow();
  if (!h && r && (S.calm || Math.sin((performance.now() / 1000) * Math.PI * 4) > -0.5)) sideArrow(-r.s, Math.max(0, (G.lean || 0) * -r.s), TALL_COL, r.s < 0 ? 'LEAN RIGHT' : 'LEAN LEFT');
  if (!h || (!S.calm && h.fall && Math.sin((performance.now() / 1000) * Math.PI * 4) < -0.5)) return;
  for (const s of [-1, 1]) sideArrow(s, ((h.held ?? 0) * s) / 0.35, h.fall ? TALL_COL : '#ffffff', s < 0 ? 'AIM LEFT' : 'AIM RIGHT');
}
/** a big arrow at one side, filled this far (0 to 1) */
function sideArrow(s: number, fill: number, col: string, t: string) {
  {
    const x = W / 2 + s * W * 0.33,
      y = H * 0.36,
      k = Math.max(0, Math.min(1, fill)),
      path = () => {
        ctx.beginPath();
        [[34, 0], [4, -28], [4, -11], [-28, -11], [-28, 11], [4, 11], [4, 28]].forEach(([u, v], i) => (i ? ctx.lineTo(x + u * s, y + v) : ctx.moveTo(x + u * s, y + v)));
        ctx.closePath();
      };
    ctx.save();
    ctx.lineJoin = 'round';
    path();
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fill();
    if (k > 0) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.75;
      ctx.fillRect(s > 0 ? x - 28 : x + 28 - 62 * k, y - 28, 62 * k, 56);
      ctx.restore();
    }
    path();
    ctx.strokeStyle = col;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.font = "700 15px 'Chakra Petch', system-ui, sans-serif";
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.strokeText(t, x, y + 48);
    ctx.fillStyle = col;
    ctx.fillText(t, x, y + 48);
    ctx.restore();
  }
}
function arrow(y: number, k: 1 | -1, text: string) {
  const x = W / 2;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  [[0, -30], [26, -4], [10, -4], [10, 24], [-10, 24], [-10, -4], [-26, -4]].forEach(([u, v], i) => (i ? ctx.lineTo(x + u, y + v * k) : ctx.moveTo(x, y + v * k)));
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 4;
  ctx.strokeText(text, x, k > 0 ? y + 44 : y - 34);
  ctx.fillText(text, x, k > 0 ? y + 44 : y - 34);
  ctx.restore();
}
