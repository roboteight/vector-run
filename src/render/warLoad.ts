/* What sector 8's train is hauling: the War Machine in pieces, chained down on flatbeds (Chris). The same legs, railgun tusks, head and radar dish as
   the machine you meet in sector 17 (render/bossWar.ts), at a size that fits under you as you cross over. */
import type { TrainCar, V3 } from '../types';
import { DARK, drum, limb, loft, rail, STEEL } from './forge';
import { hoop } from './mothership';
import { dets, louvres, seams, type Solid } from './solid';
import { add, lerp } from './xeno';

const A = '#7f86ff',
  B = '#c9ccff',
  HOT = '#ff6a2a',
  DECK = 2.7;
/** a strap over the load: up one side of the deck, over, and down the other */
function strap(m: Solid, z: number, w: number, h: number) {
  const P: V3[] = [[-4.1, DECK, z], [-w, DECK + h * 0.72, z], [-w * 0.55, DECK + h, z], [w * 0.55, DECK + h, z], [w, DECK + h * 0.72, z], [4.1, DECK, z]];
  for (let i = 1; i < P.length; i++) m.tube(P[i - 1], P[i], 0.17, 0.17, 5, HOT, { lit: 0.5, bias: 2 });
}
/** a cradle under it */
const chock = (m: Solid, z: number, w: number, h: number) =>
  m.block([-w, w, z - 0.7, z + 0.7], DECK, [-w * 0.6, w * 0.6, z - 0.5, z + 0.5], DECK + h, STEEL, { dark: 0.14, lit: 0.4, bias: 0.4 }, { left: seams(0.5), right: seams(0.5) });

export function warLoad(m: Solid, c: TrainCar) {
  const y = DECK + 3.5;
  if (c.load === 'leg') {
    /* a leg on its side: hip, thigh, knee, shin and that great round foot */
    const hip: V3 = [0, y, -7.6],
      knee: V3 = [0, y + 0.5, 0.4],
      an: V3 = [0, y, 7.4];
    for (const z of [-4.6, 3.6]) chock(m, z, 2.6, 1.2);
    drum(m, hip, [1, 0, 0], 3.3, 2.6, B, HOT);
    limb(m, hip, knee, 3.1, 2.5, A);
    limb(m, knee, an, 2.8, 2.3, A);
    drum(m, knee, [1, 0, 0], 2.5, 2.8, STEEL, HOT);
    m.tube(an, add(an, [0, 0, 1.3]), 2.7, 3.3, 12, B, { lit: 0.44 });
    m.tube(add(an, [0, 0, 1.3]), add(an, [0, 0, 2.3]), 3.5, 3.6, 12, STEEL, { lit: 0.46 });
    strap(m, -4, 3.4, 7.1);
    strap(m, 4, 3.2, 6.9);
  } else if (c.load === 'tusk') {
    /* both tusks side by side: you can see they're railguns */
    for (const z of [-5.4, 5]) chock(m, z, 3.6, 1.6);
    for (const s of [-1, 1]) {
      const p: V3 = [s * 2, DECK + 3.1, -8.8];
      rail(m, p, [0, 0, 1], 17.6, 1.3, s, A);
      for (let i = 0; i < 3; i++) m.tube([s * 2, DECK + 4.7, -8 + i * 1.5], [s * 2, DECK + 4.7, -6.9 + i * 1.5], 0.6, 0.6, 7, HOT, { dark: 0.2, lit: 0.45, bias: 1 });
    }
    strap(m, -2.6, 3.7, 5);
    strap(m, 6.6, 3.7, 5);
  } else if (c.load === 'head') {
    /* its head, eyes dark, looking back down the train */
    const o = DECK + 4.4;
    chock(m, -2, 3.2, 1.2);
    chock(m, 3.4, 3.2, 1.2);
    loft(m, [[-6.6, 2.4, o - 2.4, o + 2.4], [-4.8, 3.8, o - 3.2, o + 3.7], [0, 4.1, o - 3.5, o + 4.2], [4.4, 3.1, o - 3, o + 3.1]], B, { side: dets(louvres(0.55, 0.85, 0.2, 0.8, 4), seams(0.45)) });
    m.block([-2, 2, -7.6, -5.4], o - 2, [-1.5, 1.5, -6.6, -4.4], o + 3.6, A, { lit: 0.46, bias: 1 }, { back: louvres(0.2, 0.8, 0.15, 0.85, 5) });
    for (const s of [-1, 1]) {
      m.tube([s * 2.9, o + 1.2, -5.9], [s * 2.9, o + 1.2, -6.5], 0.8, 0.65, 8, DARK, { lit: 0.5, bias: 1.4 });
      /* (the empty sockets its tusks go in) */
      m.tube([s * 2.7, o - 1.9, -4.6], [s * 2.9, o - 2.1, -6.9], 1.15, 1.25, 9, STEEL, { lit: 0.48, bias: 1 });
    }
    for (let i = 0; i < 3; i++) m.tube([0, o, 4.4 + i * 1.5], [0, o, 5.6 + i * 1.5], 2.9 - i * 0.15, 2.8 - i * 0.15, 10, i % 2 ? STEEL : DARK, { lit: 0.42 });
    strap(m, 1.6, 4.3, 8.9);
  } else {
    /* the radar dish, propped up and leaning back, with its feed in front of it */
    const mid: V3 = [0, DECK + 4.7, 1.2],
      n: V3 = [0, 0.5, -0.87],
      at = (r: number, a: number, d: number): V3 => [Math.cos(a) * r * 1.02, mid[1] + Math.sin(a) * r * 0.87 + n[1] * d, mid[2] + Math.sin(a) * r * 0.5 + n[2] * d];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283,
        b = ((i + 1) / 12) * 6.283;
      m.face([at(0.5, a, 0), at(0.5, b, 0), at(2.6, b, 0.6), at(2.6, a, 0.6)], at(0, 0, 9), i % 2 ? A : B, { two: true, lit: 0.34 });
      m.face([at(2.6, a, 0.6), at(2.6, b, 0.6), at(4.3, b, 1.7), at(4.3, a, 1.7)], at(0, 0, 9), i % 2 ? B : A, { two: true, lit: 0.42, det: seams(0.5) });
      m.tube(at(4.3, a, 1.7), at(4.3, b, 1.7), 0.24, 0.24, 5, STEEL, { lit: 0.5, bias: 0.6 });
    }
    for (const a of [0.5, 2.6, 4.7]) m.tube(at(2.4, a, 0.6), at(0.3, a, 4), 0.14, 0.12, 5, STEEL, { lit: 0.5, bias: 1 });
    m.tube(at(0, 0, 3.6), at(0, 0, 4.6), 0.6, 0.35, 8, HOT, { lit: 0.5, bias: 1.4 });
    for (const s of [-1, 1]) limb(m, [s * 2.6, DECK, 6.4], lerp(at(1.6, s > 0 ? 0 : Math.PI, 0), [s * 2.6, DECK, 6.4], 0.05), 0.6, 0.45, STEEL);
    /* and its aerials, lying in a bundle behind */
    for (let i = 0; i < 4; i++) m.tube([-2.4 + i * 1.6, DECK + 0.6, 7.2], [-2.4 + i * 1.6, DECK + 0.6, -7.8], 0.34, 0.12, 6, i % 2 ? A : B, { lit: 0.48 });
    hoop(m, [0, DECK + 0.3, 8.4], 1.6, 0.2, 0.3, 10, 0, STEEL, { lit: 0.46 });
  }
}
