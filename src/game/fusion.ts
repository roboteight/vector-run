/* Fusions: pick up two power-ups that go together within eight seconds of each other and they fuse for a while. */
import { GUN, H, W } from '../config';
import { tone } from '../audio/sfx';
import { announce } from '../dom';
import { popText } from '../render/fx';
import { G } from '../state';
import type { FuseKind, PowerKind } from '../types';

export const FUSE: Record<FuseKind, { name: string; does: string; of: [PowerKind[], PowerKind[]] }> = {
  storm: { name: 'Bullet storm', does: 'Spread and Rapid together, with no overheating and no shots used up', of: [['spread'], ['rapid']] },
  fire: { name: 'Firestorm', does: 'your missiles burst into flame and set everything near them alight', of: [['flame'], ['seek', 'swarm']] },
  spear: { name: 'Ice spear', does: 'your laser goes through every enemy round the reticle and freezes them', of: [['cryo'], ['laser']] },
};
const WITHIN = 8,
  LASTS = 20;
export const fused = (k: FuseKind) => G.fuse?.k === k;

/** every pickup passes through here */
export function fuse(k: PowerKind) {
  const was = G.last?.k;
  G.last = { k, t: WITHIN };
  if (!was) return;
  for (const f of Object.keys(FUSE) as FuseKind[]) {
    const [a, b] = FUSE[f].of;
    if (!((a.includes(was) && b.includes(k)) || (b.includes(was) && a.includes(k)))) continue;
    G.fuse = { k: f, t: LASTS };
    G.last = null;
    if (f === 'storm') G.pw.spread = G.pw.rapid = LASTS;
    popText(W / 2, H * 0.24, `Fusion: ${FUSE[f].name}!`, '#ffffff', 2.4);
    announce(`Fusion: ${FUSE[f].name}. For ${LASTS} seconds, ${FUSE[f].does}.`);
    G.fx.push({ k: 'ring', x: W / 2, y: H / 2, r: 30, gr: 700, col: GUN, t: 0, life: 0.6 }, { k: 'ring', x: W / 2, y: H / 2, r: 10, gr: 500, col: '#ffd23d', t: -0.1, life: 0.6 });
    tone(330, 1320, 0.45, 'square', 0.07);
    tone(660, 1980, 0.45, 'triangle', 0.06, 0.12);
    return;
  }
}
export function stepFusion(dt: number) {
  if (G.last && (G.last.t -= dt) <= 0) G.last = null;
  if (G.fuse && (G.fuse.t -= dt) <= 0) {
    announce(`${FUSE[G.fuse.k].name} over.`);
    tone(660, 330, 0.25, 'triangle', 0.05);
    G.fuse = null;
  }
}
