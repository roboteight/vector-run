/* The glass in front of you cracks as your shields run out (from Chris): a first crack with three left, more with two, and a web of them with one. They grow
   in from the edges and never reach the middle, where you aim; get a shield back and the last of them close up. The flat view draws them over the
   picture, the headset on a pane fixed in the cockpit (vr/vr.ts). */
import { crunch, tone } from '../audio/sfx';
import { H, W } from '../config';
import { S } from '../settings';
import { G } from '../state';

type P2 = [number, number];
/** where something hit: on the edge of the view, which way in it points, from how few shields left it shows, and how many cracks run from it */
const HITS: { x: number; y: number; a: number; from: 1 | 2 | 3; n: number; len: number }[] = [
  { x: 1, y: 0.24, a: 2.85, from: 1, n: 5, len: 0.23 },
  { x: 0, y: 0.3, a: 0.3, from: 2, n: 5, len: 0.25 },
  { x: 0.79, y: 0, a: 1.85, from: 2, n: 4, len: 0.2 },
  { x: 0.2, y: 0, a: 1.35, from: 3, n: 6, len: 0.3 },
  { x: 1, y: 0.68, a: 3.4, from: 3, n: 5, len: 0.26 },
  { x: 0, y: 0.72, a: -0.25, from: 3, n: 5, len: 0.24 },
];
interface Crack { pts: P2[]; /** how far along the one it forks from it starts, 0 to 1 */ at: number }
const rnd = (n: number) => {
  const s = Math.sin(n * 91.7) * 43758.5453;
  return s - Math.floor(s);
};
/** kept out of the middle: how clear of it a point is, 1 at the edge */
const clear = (x: number, y: number) => Math.hypot((x / W - 0.5) / 0.5, (y / H - 0.48) / 0.5) > 0.56;
const MADE = HITS.map((h, i) => {
  const out: Crack[] = [];
  const run = (x: number, y: number, a: number, len: number, at: number, id: number, deep: number) => {
    const pts: P2[] = [[x, y]],
      N = 9;
    for (let k = 1; k <= N; k++) {
      a += (rnd(id * 13 + k) - 0.5) * 0.75;
      x += (Math.cos(a) * len) / N;
      y += (Math.sin(a) * len) / N;
      if (!clear(x, y)) break;
      pts.push([x, y]);
      if (deep && k > 1 && rnd(id * 7 + k * 3) < 0.34) run(x, y, a + (rnd(id + k) < 0.5 ? -1 : 1) * (0.5 + rnd(id * 3 + k) * 0.5), len * 0.45, at + (1 - at) * (k / N), id * 5 + k, deep - 1);
    }
    out.push({ pts, at });
  };
  for (let j = 0; j < h.n; j++) run(h.x * W, h.y * H, h.a + (j / (h.n - 1) - 0.5) * 2.1, W * h.len * (0.65 + 0.5 * rnd(i * 9 + j)), 0, i * 40 + j + 1, 2);
  return out;
});
/** how cracked it is: 0 none, up to 3; it follows the shields, quickly on the way up and slowly mending */
let now = 0,
  was = 0,
  run: unknown = null;
export const crackLevel = () => (G.unstop || G.shield > 3 ? 0 : Math.min(3, 4 - G.shield));
/** how much of it shows this frame, moving on toward what it should be */
export function crackNow() {
  const to = crackLevel(),
    t = performance.now(),
    dt = Math.min(0.1, (t - was) / 1000);
  was = t;
  if (run !== G || S.calm) {
    run = G;
    return (now = to);
  }
  return (now = to > now ? Math.min(to, now + dt * 4) : Math.max(to, now - dt * 1.2));
}
/** the sound of it, as a shield goes with only three or fewer left */
export function crackle(left: number) {
  if (left > 3) return;
  for (let i = 0; i < 5 - left; i++) {
    crunch(0.12, 0.07 + i * 0.03, 5200 - i * 700);
    tone(2300 - i * 330, 900, 0.07, 'triangle', 0.045, i * 0.05);
  }
}
export function drawCracks(x: CanvasRenderingContext2D, lv = crackNow()) {
  if (lv <= 0) return;
  x.save();
  x.lineJoin = 'round';
  x.lineCap = 'round';
  HITS.forEach((h, i) => {
    /* (each spreads further with every shield lost after it) */
    const g = Math.min(1, Math.max(0, lv - h.from + 1) * 0.62 + Math.max(0, lv - h.from) * 0.2);
    if (g <= 0) return;
    const lines = MADE[i].map((c) => {
        const k = Math.max(0, Math.min(1, (g - c.at * 0.8) / (1 - c.at * 0.8 || 1))) * (c.pts.length - 1),
          n = Math.floor(k),
          out = c.pts.slice(0, n + 1);
        if (n < c.pts.length - 1 && k > n) {
          const [a, b] = [c.pts[n], c.pts[n + 1]];
          out.push([a[0] + (b[0] - a[0]) * (k - n), a[1] + (b[1] - a[1]) * (k - n)]);
        }
        return out;
      }).filter((l) => l.length > 1),
      main = MADE[i].filter((c) => c.at === 0);
    /* the web between them, close in to where it was hit, and slivers of glass knocked white */
    const web: P2[][] = [];
    for (const [ring, need] of [[1, 0.35], [2, 0.6], [4, 0.85]])
      for (let j = 0; j < main.length - 1; j++) {
        const a = main[j].pts[ring],
          b = main[j + 1].pts[ring];
        if (g < need || !a || !b || rnd(i * 11 + j * 3 + ring) < 0.25) continue;
        web.push([a, [(a[0] + b[0]) / 2 + (rnd(j + ring) - 0.5) * 9, (a[1] + b[1]) / 2 + (rnd(j * 2 + ring) - 0.5) * 9], b]);
        if (rnd(i + j * 5 + ring) < 0.5) {
          x.beginPath();
          x.moveTo(h.x * W, h.y * H);
          x.lineTo(...a);
          x.lineTo(...b);
          x.closePath();
          x.globalAlpha = 0.09;
          x.fillStyle = '#e4f7ff';
          x.fill();
        }
      }
    const path = (l: P2[][], d: number) => {
      x.beginPath();
      for (const q of l) q.forEach((p, n) => (n ? x.lineTo(p[0] + d, p[1] + d) : x.moveTo(p[0] + d, p[1] + d)));
      x.stroke();
    };
    /* dark behind and pale in front, so they show against anything */
    x.globalAlpha = 0.65;
    x.strokeStyle = '#020608';
    x.lineWidth = 3.4;
    path([...lines, ...web], 1.2);
    x.globalAlpha = 0.85;
    x.strokeStyle = '#dff4ff';
    x.lineWidth = 1.5;
    path(lines, 0);
    x.lineWidth = 0.9;
    x.globalAlpha = 0.6;
    path(web, 0);
  });
  x.restore();
}
