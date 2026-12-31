/* Flat view: the walls of a tunnel cover whatever is past them. The scenery is painted far to near and hides what's among it by itself, but
   everything painted after it (traffic, trains, convoys, enemies, crates, smoke) would show through the walls. So each frame render/world.ts
   works out the opening you can see down, narrower ring by ring, and anything painted later is cut to the opening at its own distance.
   The headset has real depth and needs none of this. (No game code in here: the model viewer uses it too, with no tunnels.) */
import { ctx } from '../dom';
import type { V2 } from '../types';

/** the way through as far as d ahead: one opening, or two past a fork */
export interface Bore {
  d: number;
  open: V2[][];
  path?: Path2D;
}
export const bore = { list: [] as Bore[], on: false };
/** how much nearer a ring must be than a thing to cover it: things stand right against the walls */
const SLACK = 3;
const nearest = (d: number) => {
  let r: Bore | null = null;
  for (const q of bore.list) if (q.d < d - SLACK) r = q;
  return r;
};
/** paint something d ahead, cut to what you can see of it down the tunnel */
export function through(d: number, draw: () => void) {
  const r = bore.on ? nearest(d) : null;
  if (r && !r.open.length) return;
  if (!r) {
    const on = bore.on;
    bore.on = false;
    draw();
    bore.on = on;
    return;
  }
  if (!r.path) {
    r.path = new Path2D();
    for (const o of r.open) {
      o.forEach(([x, y], i) => (i ? r.path!.lineTo(x, y) : r.path!.moveTo(x, y)));
      r.path.closePath();
    }
  }
  bore.on = false;
  ctx.save();
  ctx.clip(r.path);
  draw();
  ctx.restore();
  bore.on = true;
}
/** the same for a list already sorted far to near: neighbours behind the same ring are cut together */
export function throughAll<T extends { d: number; draw: () => void }>(items: T[]) {
  if (!bore.on || !bore.list.length) return items.forEach((i) => i.draw());
  for (let i = 0; i < items.length; ) {
    const r = nearest(items[i].d);
    let j = i + 1;
    while (j < items.length && nearest(items[j].d) === r) j++;
    const run = items.slice(i, j);
    through(items[i].d, () => run.forEach((q) => q.draw()));
    i = j;
  }
}
/** can you see this place on the (unrolled) view, d ahead? */
export function clearTo(x: number, y: number, d: number) {
  const r = nearest(d);
  return !r || r.open.some((o) => o.every(([ax, ay], i) => (o[(i + 1) % o.length][0] - ax) * (y - ay) - (o[(i + 1) % o.length][1] - ay) * (x - ax) >= 0));
}
/** the outline round some points, always the same way round */
export function hull(p: V2[]): V2[] {
  const s = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    half = (q: V2[]) => {
      const h: V2[] = [];
      for (const c of q) {
        while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (c[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (c[0] - h[h.length - 2][0]) <= 0) h.pop();
        h.push(c);
      }
      h.pop();
      return h;
    };
  return [...half(s), ...half(s.reverse())];
}
/** what two outlines share */
export function shared(a: V2[], b: V2[]): V2[] {
  let out = a;
  for (let i = 0; i < b.length && out.length; i++) {
    const [px, py] = b[i],
      [qx, qy] = b[(i + 1) % b.length],
      side = ([x, y]: V2) => (qx - px) * (y - py) - (qy - py) * (x - px),
      next: V2[] = [];
    out.forEach((c, k) => {
      const e = out[(k + 1) % out.length],
        s = side(c),
        t = side(e);
      if (s >= 0) next.push(c);
      if (s >= 0 !== t >= 0) next.push([c[0] + ((e[0] - c[0]) * s) / (s - t), c[1] + ((e[1] - c[1]) * s) / (s - t)]);
    });
    out = next;
  }
  return out.length > 2 ? out : [];
}
