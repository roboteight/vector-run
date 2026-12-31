/** what the Storm Crow leaves in the sky on its way in (game/crowFar.ts): the vapour off its wingtips, the ring it cracks in the air, and flares */
import { FLARE, RING, TRAIL } from '../game/crowFar';
import { S as PS } from '../settings';
import { G } from '../state';
import type { V3 } from '../types';
import { Solid } from './solid';

export function drawCrowSky() {
  const s = G.wid?.sky;
  if (!s) return;
  const m = new Solid((p) => p),
    t = s.trail;
  for (let i = 1; i < t.length; i++) {
    const k = 1 - t[i].t / TRAIL;
    for (const e of ['l', 'r'] as const) m.lines([[t[i - 1][e], t[i][e]]], '#d6e6ff', 1 + 3.4 * (1 - k) ** 0.5, 0.75 * k);
  }
  if (s.ring && s.ring.t < RING) {
    /* (square across the way it was flying) */
    const q = s.ring.t / RING,
      [a, b, c] = s.ring.n,
      n = Math.hypot(a, b, c) || 1,
      h = Math.hypot(a, c) || 1,
      U: V3 = [c / h, 0, -a / h],
      V: V3 = [(-b * a) / (n * h), h / n, (-b * c) / (n * h)],
      hoop = (r: number): V3[] => Array.from({ length: 29 }, (_, i) => [0, 1, 2].map((j) => s.ring!.p[j] + (U[j] * Math.cos(i * 0.2244) + V[j] * Math.sin(i * 0.2244)) * r) as V3);
    for (const [r, l] of [[24 + 120 * Math.sqrt(q), 4], [14 + 84 * Math.sqrt(q), 2]]) m.lines([hoop(r)], '#e8f0ff', l, 0.85 * (1 - q));
  }
  for (const f of s.flare) {
    const k = 1 - f.t / FLARE,
      w = PS.calm ? 1 : 0.85 + 0.15 * Math.sin(f.t * 19);
    m.glow(f.p, 15 * w, '#ffc45e', 0.85 * k);
    m.lines([[f.p, [f.p[0] - f.v[0] * 0.3, f.p[1] - f.v[1] * 0.3 + 1.5, f.p[2] - f.v[2] * 0.3]]], '#ffe6b0', 2, 0.7 * k);
  }
  m.paint();
}
