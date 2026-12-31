/* The Widow on the horizon, the Ironclad driving in or the Bastion marching in, the Hydra over the rooftops, or the Leviathan coming up, before the fight (game/widowFar.ts, ironFar.ts, bastionFar.ts, levFar.ts). */
import { look } from '../game/bossShape';
import { asBoss } from '../game/orb';
import { widowFade } from '../game/widowFar';
import { G } from '../state';
import { drawIronclad } from './bossIron';
import { drawBastion } from './bossBastion';
import { drawHydra } from './bossHydra';
import { drawGunship } from './bossGunship';
import { drawReaper } from './bossReaper';
import { drawCrow } from './bossCrow';
import { drawCrowSky } from './crowFar';
import { drawVesper } from './bossVesper';
import { drawIce } from './ice';
import { drawWhite } from './whiteout';
import { drawQueen } from './hiveQueen';
import { bossDraw } from './boss';
import { drawSpider } from './bossSpider';
import { cs } from './camera';
import { F, H, W } from '../config';
import { ctx } from '../dom';
import type { V3 } from '../types';
import { rec } from './record';
import { DUST } from '../game/ironFar';

const scr = (c: V3) => [W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F];
/** the dust it throws up: big soft-edged lumps that swell, drift up and thin away */
const SNOW = () => !!G.L.moon;
function dust(l: { x: number; y: number; z: number; t: number; r: number }[]) {
  const N = 12;
  for (const { p, c } of l.map((p) => ({ p, c: cs(p.x, p.y + 4 + p.t * 5, p.z) })).filter((q) => q.c[2] > 8).sort((a, b) => b.c[2] - a.c[2])) {
    const k = p.t / DUST,
      r = p.r * (0.45 + k * 0.9),
      fade = (1 - k) * 0.75,
      v: V3[] = Array.from({ length: N }, (_, i) => {
        const a = (i / N) * 6.283 + p.r,
          q = r * (0.86 + 0.16 * Math.sin(a * 3 + p.r * 7));
        return [c[0] + Math.cos(a) * q, c[1] + Math.sin(a) * q * 0.7, c[2]];
      });
    if (rec.on) {
      rec.parts.push({ v, e: v.flatMap((_, i) => [i, (i + 1) % N]), col: SNOW() ? '#c9c6ff' : '#8a7a66', lw: 1, k: fade * 0.6, solid: false, faces: [v.map((_, i) => i)], fill: SNOW() ? '#1d1d38' : '#1c1814' });
      continue;
    }
    ctx.beginPath();
    v.forEach((q, i) => {
      const [x, y] = scr(q);
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.closePath();
    ctx.globalAlpha = fade;
    ctx.fillStyle = SNOW() ? '#2a2a50' : '#2a241d';
    ctx.fill();
    ctx.strokeStyle = SNOW() ? '#cfccff' : '#a08c70';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function drawWidowFar() {
  const o = G.wid;
  if (!o || !o.b.z) return;
  const was = [look.col, look.core] as const;
  look.col = o.b.def.col;
  look.core = o.b.def.core;
  if (o.dust) dust(o.dust);
  drawCrowSky();
  asBoss(o.b, () => (o.b.kind === 'stormcrow' ? drawCrow(o.b, 1) : o.b.kind === 'leviathan' ? bossDraw() : o.b.kind === 'ironclad' ? drawIronclad(o.b, widowFade()) : o.b.kind === 'hydra' ? drawHydra(o.b, widowFade()) : o.b.kind === 'maw' ? drawGunship(o.b, widowFade()) : o.b.kind === 'reaper' ? drawReaper(o.b, widowFade()) : o.b.kind === 'vesper' ? drawVesper(o.b, 1) : o.b.kind === 'hivequeen' ? drawQueen(o.b, widowFade()) : o.b.kind === 'icebreaker' ? drawIce(o.b, widowFade()) : o.b.kind === 'whiteout' ? drawWhite(o.b, 1) : o.b.kind === 'bastion' ? drawBastion(o.b, widowFade()) : drawSpider(o.b, widowFade())));
  [look.col, look.core] = was;
}
