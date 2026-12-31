/* Do any of the War Machine's parts pass through each other as it moves? (run with `npm run check:arms`)
   Its trunk, tusks, knee guns and leg turrets against its legs, body and one another, and its dish and aerials against them all, in the model's own units.
   Prints how deep each overlap goes, and when, for every move; fails if any is deeper than half a unit. */
import { createServer } from 'vite';
const s = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
const w = await s.ssrLoadModule('/src/game/warShape.ts');
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const seg = (a, b, r, n = 12) => Array.from({ length: n + 1 }, (_, i) => [a.map((v, j) => v + ((b[j] - v) * i) / n), r]);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
function parts(b) {
  const h = (p) => w.warHead(b, ...p),
    q = w.trunkPath(b),
    out = {
      trunk: [...seg(h(q[1]), h(q[2]), 0.65), ...seg(h(q[2]), h(q[3]), 0.55), ...seg(h(q[3]), add(h(q[3]), w.warDir(b, 0), 1.9), 0.45)],
      body: seg([0, 7.1, -3.6], [0, 7.1, 2.6], 2.6),
    };
  /* its dish and aerials, over the whole outline, swept as far as they go */
  for (const x of [-1, 1])
    for (const sw of x > 0 ? [-w.SWAY, w.SWAY] : [0]) {
      const E = w.earAt(b, x, Math.max(b.nod, w.rearing(b), w.sitting(b)), sw);
      out['ear' + x] = [...(out['ear' + x] ?? []), ...[0.35, 0.6, 0.85, 1.05].flatMap((u) => [-1.3, -0.4, 0.5, 1.4, 2.3].flatMap((v) => [-0.75, 0].map((z) => [h(E(u, v, z)), 0.15])))];
    }
  for (const x of [-1, 1]) {
    const [p, d] = w.tuskAt(x);
    out['tusk' + x] = seg(h(p), h(add(p, d, w.TUSK)), 0.4);
    for (const i of [0, 1]) {
      const l = w.warLeg(b, x, i),
        g = 5 + i * 2 + (x > 0 ? 0 : 1),
        c = add(l.knee, [x * 1.65, 0, 0.2]);
      out[`leg${x},${i}`] = [...seg(l.hip, l.knee, 0.95), ...seg(l.knee, l.foot, 0.9)];
      out[`knee gun${x},${i}`] = seg(add(c, w.warDir(b, g), -0.8), add(c, w.warDir(b, g), 2.4), 0.45);
      if (!i) continue;
      const f = x > 0 ? 3 : 4,
        at = w.flankAt(f);
      out[`flank${x},${i}`] = seg(add(at, w.warDir(b, f), -0.9), add(at, w.warDir(b, f), 0.9), 0.8);
    }
  }
  return out;
}
/* (joined to each other, or hung on the same leg) */
const joined = (a, b) => [a, b].some((x) => x === 'body') && [a, b].some((x) => x.startsWith('leg') || x.startsWith('tusk')) || (a.startsWith('leg') && b === 'knee gun' + a.slice(3));
const lines = [];
let deep = 0;
/* its body as boxes: half its width, bottom, top, back, front */
const BODY = [[3.35, 4.1, 7.65, -4.7, 3.05], [2.95, 4.7, 9.4, -4.6, 3.8], [2.2, 5.4, 9, 3.8, 5.4]];
const inBody = ([p, r]) => Math.max(...BODY.map(([x, y0, y1, z0, z1]) => r + Math.min(x - Math.abs(p[0]), p[1] - y0, y1 - p[1], p[2] - z0, z1 - p[2])));
for (const [name, len] of Object.entries({ walk: 1, swing: 2.9, 'swing left': 2.9, stomp: 2.4, charge: 1, sit: 1 })) {
  const best = {};
  for (let t = 0; t <= len; t += 0.05)
    for (const yaw of [-1, 0, 1])
      for (const go of name === 'walk' ? [[0, -1], [1, 0], [-1, 0], [0, 1]] : [[0, 0]]) {
        const k = name.split(' ')[0],
          b = { t: t + 2, hgt: w.WAR_BASE, gt: t % 1, stp: go, lzY: yaw * 0.5, lzE: 0, nod: k === 'charge' ? 1 : 0, sit: k === 'sit' ? t : 0, pitch: k === 'sit' ? w.SIT * w.sitting({ sit: t }) : 0, wa: k === 'swing' || k === 'stomp' ? { k, t, i: name === 'swing left' ? -1 : 1 } : undefined, segs: Array.from({ length: 14 }, (_, i) => ({ i, yw: (w.warArc(i)?.[0] ?? 0) + yaw * Math.min(1.2, w.warArc(i)?.[1] ?? 0) })) },
          P = parts(b),
          n = Object.keys(P);
        for (const [x, a] of n.entries())
          for (const c of n.slice(x + 1)) {
            if (joined(a, c) || joined(c, a)) continue;
            let v = 0;
            if ([a, c].includes('body') && [a, c].some((q) => q.startsWith('ear'))) v = Math.max(...P[a === 'body' ? c : a].map(inBody));
            else for (const [p, r] of P[a]) for (const [q, u] of P[c]) v = Math.max(v, r + u - dist(p, q));
            /* (nothing at all may touch its dish or aerials) */
            if (v > 0.1 && (a + c).includes('ear')) deep = 9;
            if (v > deep) deep = v;
            if (v > 0.1 && v > (best[a + ' x ' + c]?.[0] ?? 0)) best[a + ' x ' + c] = [+v.toFixed(2), +t.toFixed(2)];
          }
      }
  lines.push(name + ': ' + (Object.entries(best).sort((x, y) => y[1][0] - x[1][0]).slice(0, 8).map(([k, v]) => `${k} ${v[0]}@${v[1]}`).join(', ') || 'clear'));
}
console.log(lines.join('\n'));
await s.close();
process.exit(deep > 0.5 ? 1 : 0);
