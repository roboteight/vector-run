/* The War Machine's shape ("The War Elephant", one of nine drafts, picked by Chris, who asked for missile turrets on its sides, Gatling guns on
   its knees and Vortexes): a four-legged siege beast. Where every part is, shared by the game and the drawing.
   The model (render/bossWar.ts) faces +z in units of its own and stands on y 0; the boss faces -z, in metres before its size, its middle
   WAR_BASE over the ground.
   Weapons: 0 its trunk (a storm gun), 1 and 2 its tusks (railguns), 3 and 4 the missile turrets on the top joints of its back legs, 5 to 8 a Gatling gun on the
   side of each knee. With all of those gone the tower on its back rises out of its armour: 9 and 10 its missile boxes, 11 the gun on top, 12
   and 13 the bays that launch Vortexes. The mortars on its haunches and the furnace in its chest can't be shot off, so it's never left with
   nothing to fight with. */
import type { Boss, V3 } from '../types';
import { swivel } from './gunshipShape';

export const U = 5.2,
  WAR_BASE = 34;
/** boss-local point to world, handed over by bossShape.ts (which needs this file first, so it can't be imported from there) */
let toWorld: ((x: number, y: number, z: number, rot: number) => V3) | null = null;
export const warWorld = (f: NonNullable<typeof toWorld>) => void (toWorld = f);
export const isTusk = (i: number) => i === 1 || i === 2,
  isFlank = (i: number) => i === 3 || i === 4,
  isKneeGun = (i: number) => i > 4 && i < 9,
  isTower = (i: number) => i > 8 && i < 14,
  isRack = (i: number) => i === 9 || i === 10,
  TOP = 11,
  /** its fighter bays, left and right */
  BAY = 12,
  isBay = (i: number) => i === 12 || i === 13,
  /** the radar dish and the aerials on its head: only there to be shot while it's calling Nightfall with them */
  DISH = 14,
  AERIALS = 15,
  isEar = (i: number) => i === DISH || i === AERIALS;
/** which of them have been shot off: 1 the dish, 2 the aerials, 3 both */
export const earGone = (b: Boss, i: number) => !!((b.dsh ?? 0) & (i === DISH ? 1 : 2));
/** calling Nightfall: how long you have to shoot its dish and its aerials off, and how long the strike takes to come down once you haven't */
export const CALL = 15,
  STRIKE = 1.1,
  /** how long Nightfall's beam takes to sweep over the ground from its feet to you, and when in the call it starts to */
  WALK = 3.2,
  SWEEPS = [3.4, 9.2];
/** where the beam comes down, and where it's got to, u of the way to you (ground height is the drawing's business) */
export const nightAt = (b: Boss, you: V3, u: number): [number, number] => {
  const [x, z] = b.at!,
    d = Math.hypot(you[0] - x, you[2] - z) || 1,
    a = Math.min(0.5, (46 * (b.S || 1)) / d),
    k = a + (1 - a) * u ** 1.3;
  return [x + (you[0] - x) * k, z + (you[2] - z) * k];
};
/** its big moves: how long each lasts, and when the blow lands */
export const ACT = {
  swing: { T: 2.9, hit: 1.75 },
  lance: { T: 3, hit: 1.5 },
  stomp: { T: 2.4, hit: 1.35 },
  wake: { T: 2.8, hit: 1.2 },
  rage: { T: 1.8, hit: 1 },
} as const;
export type WarAct = keyof typeof ACT;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  ease = (k: number) => {
    const t = clamp(k, 0, 1);
    return t * t * (3 - 2 * t);
  },
  side = (i: number) => (i % 2 ? -1 : 1);
/** a point on the model in the boss's own terms, and back */
export const warAt = (x: number, y: number, z: number): V3 => [-x * U, y * U - WAR_BASE, -z * U];
export const toModel = (p: V3): V3 => [-p[0] / U, (p[1] + WAR_BASE) / U, -p[2] / U];
/** its head, which turns to look at you and goes down as it charges: a point in the head's own frame, on the model */
export const NECK: V3 = [0, 7.6, 5.6];
export function warHead(b: Boss, x: number, y: number, z: number): V3 {
  /* (sitting up to call Nightfall, it looks straight ahead and throws its head back) */
  const up = sitting(b),
    e = (clamp(b.lzE ?? 0, -0.3, 0.25) - 0.5 * (b.nod ?? 0)) * (1 - up) + 0.12 * up;
  return toModel(swivel(warAt(...NECK), clamp(b.lzY ?? 0, -0.5, 0.5) * (1 - up), e, [-x * U, y * U, -z * U]));
}
/** how far it has sat back on its haunches to call Nightfall, 0 to 1 (from Chris): how far that tips it up, and how far its middle comes down */
export const sitting = (b: Boss) => ease(b.sit ?? 0),
  SIT = 0.86,
  SIT_LOW = 5;
/** how far through rearing up to stamp it is, 0 to 1 */
export const rearing = (b: Boss) => (b.wa?.k === 'stomp' ? Math.sin(Math.min(1, b.wa.t / ACT.stomp.hit) ** 1.6 * Math.PI) : 0);
/** its trunk, in its head's frame: it hangs down, and swings right across you, passing under its tusks (npm run check:arms) */
export function trunkPath(b: Boss): V3[] {
  const sway = Math.sin(b.t * 0.7) * 0.35,
    a = b.wa?.k === 'swing' ? b.wa.t : -1,
    s = b.wa?.i ?? 1,
    H = ACT.swing.hit,
    /* (drawn back to one side, then across to the other) */
    back = a < 0 ? 0 : ease(a / 0.9) * (1 - ease((a - H + 0.3) / 0.4)),
    over = a < 0 ? 0 : ease((a - H + 0.3) / 0.4) * (1 - ease((a - H - 0.35) / 0.7)),
    x = sway + s * (back * 5.4 - over * 5.2),
    out = back * 0.8 + over * 2.6,
    up = sitting(b),
    /* (sitting up, it throws it back over its head, as an elephant does) */
    high: V3[] = [[0, -0.3, 2.9], [0, -0.7, 5], [sway * 0.4, 1.2, 6.5], [sway, 3.9, 6]];
  return ([
    [0, -0.3, 2.9],
    [x * 0.08, -2.3, 4],
    [x * 0.55, -4.3 + (back + over) * 0.2, 4.7 + out * 0.6],
    [x, -4.9 + back * 3 + over * 1.4, 5.7 + out],
  ] as V3[]).map((p, i) => p.map((v, j) => v + (high[i][j] - v) * up) as V3);
}
/** a tusk, in its head's frame: where it's rooted and which way it points */
export const tuskAt = (s: number): [V3, V3] => [[s * 1.35, -1.1, 1.9], [s * 0.1, -0.1, 1]];
export const TUSK = 6.6;
/** where a missile turret turns: one on the top joint of each back leg, clear of the fighter bays above them */
export const flankAt = (i: number): V3 => [side(i - 3) * 4.75, 7.5, HIP(1, 1)[2]];
/** how far its tower has risen, and where things are on it */
export const tower = (b: Boss) => b.twr ?? 0;
export const SUNK = 1.9;
const deck = (b: Boss) => -SUNK * (1 - tower(b));
const LEG = 2.9;
export const HIP = (s: number, i: number): V3 => [s * 2.5, 6.2, i ? -3.8 : 3.2];
/** how much of its stride a foot spends planted, and how far one full stride takes it, in metres */
export const DUTY = 0.62,
  STRIDE = (1.9 / DUTY) * U;
/** a leg as it is now (s: which side, i: 0 in front, 1 behind), on the model: its foot flat on the ground however it's leaning */
export function warLeg(b: Boss, s: number, i: number): { hip: V3; knee: V3; foot: V3; up: V3 } {
  const sat = sitting(b),
    /* (sitting up, its back feet stay flat on the ground while the rest of it tips back) */
    tip = sat * (b.pitch ?? 0) * (i ? 1 : 0.95),
    up: V3 = [0, Math.cos(tip), Math.sin(tip)],
    hip = HIP(s, i),
    k = ((((b.gt ?? 0) + i * 0.25 + (s > 0 ? 0 : 0.5)) % 1) + 1) % 1,
    go = b.stp ?? [0, 0],
    moving = Math.min(1, Math.hypot(...go)),
    u = (k - DUTY) / (1 - DUTY),
    way = 0.95 * (k < DUTY ? 1 - (k / DUTY) * 2 : u * 2 - 1),
    rear = i ? 0 : rearing(b),
    foot: V3 = [s * (2.85 + rear * 0.9 + (i ? sat * 1.3 : 0)) - go[0] * way, 0, hip[2] + (i ? -0.3 : 0.2) - go[1] * way + rear * 0.4];
  if (toWorld) {
    const L = warAt(...foot),
      ground = toWorld(0, 0, 0, 0)[1] - (b.hgt ?? WAR_BASE) * (b.S || 1);
    for (let n = 0; n < (sat ? 7 : 2); n++) L[1] += (ground - toWorld(L[0], L[1], L[2], 0)[1]) / (b.S || 1);
    foot[1] = toModel(L)[1];
  }
  foot[1] += (k < DUTY ? 0 : Math.sin(u * Math.PI) * 0.85 * moving) + rear * 2.3;
  /* (sitting up, its front feet hang in front of its chest) */
  if (!i && sat) for (const [j, v] of [hip[0] + s * 0.35, hip[1] - 4.5, hip[2] + 0.5].entries()) foot[j] += (v - foot[j]) * sat;
  /* (it never stretches: with the ground out of reach, as it drops in, its feet hang under it) */
  {
    const v: V3 = [foot[0] - hip[0], foot[1] + up[1] * 0.9 - hip[1], foot[2] + up[2] * 0.9 - hip[2]],
      k = (LEG * 1.94) / (Math.hypot(...v) || 1);
    if (k < 1) for (const j of [0, 1, 2]) foot[j] = hip[j] + v[j] * k - up[j] * 0.9;
  }
  /* (two bones, bending forward in front and back behind) */
  const an: V3 = [foot[0], foot[1] + up[1] * 0.9, foot[2] + up[2] * 0.9],
    d: V3 = [an[0] - hip[0], an[1] - hip[1], an[2] - hip[2]],
    far = Math.hypot(...d) || 1,
    L = Math.min(LEG * 2 - 0.02, far),
    n = d.map((v) => v / far) as V3,
    h = Math.sqrt(LEG * LEG - (L * L) / 4),
    /* (which way it bends: round to the side and up as it sits, so its knees never go through the ground) */
    turn = i ? sat * 1.9 : 0,
    f: V3 = [s * Math.sin(turn), 0, (i ? -1 : 1) * Math.cos(turn)],
    dot = n[0] * f[0] + n[2] * f[2],
    q: V3 = [f[0] - dot * n[0], -dot * n[1], f[2] - dot * n[2]],
    m = Math.hypot(...q) || 1;
  return { hip, foot, up, knee: [hip[0] + (n[0] * L) / 2 + (q[0] * h) / m, hip[1] + (n[1] * L) / 2 + (q[1] * h) / m, hip[2] + (n[2] * L) / 2 + (q[2] * h) / m] };
}
/** which leg gun i is on: [side, front or back] */
export const kneeOf = (i: number): [number, number] => [side(i - 5), i < 7 ? 0 : 1];
function place(i: number, b: Boss): V3 {
  if (!i) {
    const p = trunkPath(b)[3];
    return warHead(b, p[0], p[1], p[2] + 0.9);
  }
  if (isTusk(i)) {
    const [p, d] = tuskAt(side(i - 1));
    return warHead(b, p[0] + d[0] * 3.4, p[1] + d[1] * 3.4, p[2] + d[2] * 3.4);
  }
  if (isFlank(i)) return flankAt(i);
  if (isEar(i)) return warHead(b, ...earAt(b, i === DISH ? 1 : -1, Math.max(b.nod ?? 0, sitting(b)))(i === DISH ? 0.52 : 0.6, 0.5));
  if (isKneeGun(i)) {
    const [s, j] = kneeOf(i),
      k = warLeg(b, s, j).knee;
    return [k[0] + s * 1.65, k[1], k[2] + 0.2];
  }
  const y = deck(b);
  return isRack(i) ? [side(i - 9) * 2.5, 11.4 + y, -0.4] : i === TOP ? [0, 13.3 + y, -0.4] : [side(i) * 1.75, 9.9 + y * 0.4, -4.3];
}
export const warPos = (i: number, b: Boss): V3 => warAt(...place(i, b));
export const warBox = (i: number): V3 => (!i ? [6, 6, 9] : isTusk(i) ? [4, 4, 15] : isEar(i) ? [7, 10, 4] : isFlank(i) ? [6, 6, 8] : isKneeGun(i) ? [4.5, 4.5, 7] : isRack(i) ? [5, 5.5, 8] : i === TOP ? [7, 5, 8] : [6, 5, 7]);
/** which way a gun points at rest, and how far either side it can turn */
export function warArc(i: number): [number, number] | null {
  if (!i) return [0, 0.8];
  if (isFlank(i)) return [-side(i - 3) * 0.45, 1.4];
  if (isKneeGun(i)) return [-side(i - 5) * 0.45, 1.2];
  return i === TOP ? [0, Math.PI] : isRack(i) ? [0, 0] : null;
}
export const warYaw = (b: Boss, i: number) => b.segs?.[i]?.yw ?? warArc(i)?.[0] ?? 0;
/** (its launchers are always tipped up a little) */
export const warEl = (b: Boss, i: number) => (isFlank(i) || isRack(i) ? 0.3 : 0) + (b.segs?.[i]?.el ?? 0);
/** which way gun i points, on the model */
export const warDir = (b: Boss, i: number): V3 => {
  const d = swivel([0, 0, 0], warYaw(b, i), warEl(b, i), [0, 0, -1]);
  return [-d[0], d[1], -d[2]];
};
/** its core: deep in its back, under the tower, until the tower is blown off it */
export const WAR_CORE: V3 = warAt(0, 11.2, -0.5);
/** the lens between its eyes that its beam comes from */
export const warLens = (b: Boss): V3 => warAt(...warHead(b, 0, 1.1, 3));
export const FURNACE: V3 = [0, 5.4, 5.1];
/** the mortars on its haunches */
export const mortarAt = (k: number): V3 => [(k % 2 ? -1 : 1) * 2.1, 9.3, -5 + (k >> 1) * 0.9];
export function warMuzzle(b: Boss, i: number, k: number): V3 {
  if (i === -2) return warAt(...mortarAt(k % 4));
  if (i < 0) return warAt(FURNACE[0] + (k % 2 ? 0.7 : -0.7), FURNACE[1], FURNACE[2] + 0.8);
  if (isTusk(i)) {
    const [p, d] = tuskAt(side(i - 1));
    return warAt(...warHead(b, p[0] + d[0] * TUSK, p[1] + d[1] * TUSK, p[2] + d[2] * TUSK));
  }
  const p = warPos(i, b),
    out = (x: number, y: number, z: number) => swivel(p, warYaw(b, i), warEl(b, i), [x * U, y * U, -z * U]);
  if (!i) return out(0, 0, 1.6);
  if (isKneeGun(i)) return out(0, 0, 2.2);
  if (isFlank(i)) return out(((k % 3) - 1) * 0.5, (Math.floor(k / 3) % 2) * 0.6 - 0.3, 1.5);
  if (isRack(i)) return out(((k % 3) - 1) * 0.45, (Math.floor(k / 3) % 2) * 0.55 - 0.2, 1.7);
  return i === TOP ? out(k % 2 ? 0.3 : -0.3, 0.1, 3) : p;
}
/** where an ear would be, on side s: u out from its head, v up. Each turns on its mount as the head does, so it always stands out to the side,
    ahead of the shoulders, and never swings back into its body (from Chris); k spreads it wider as it charges or rears up */
export const earAt = (b: Boss, s: number, k = 0, sway = 0) => {
  const a = -0.2 + sway - 0.12 * k + s * clamp(b.lzY ?? 0, -0.5, 0.5);
  return (u: number, v: number, z = 0): V3 => [s * (1.7 + u * 3 * Math.cos(a) + z * Math.sin(a)), v, 1.5 - u * 3 * Math.sin(a) + z * Math.cos(a)];
};
/** how far its dish sweeps to and fro */
export const SWAY = 0.12;
/** the crown of its head, where its signal to Nightfall goes up from */
export const crown = (b: Boss): V3 => warAt(...warHead(b, 0, 1.5, 2.3));
/** how far through its fight it is: its own weapons, the tower on its back, then its core */
export const warStage = (b: Boss): 0 | 1 | 2 => (b.segs.some((g) => !isTower(g.i) && !isEar(g.i) && !g.gone) ? 0 : b.segs.some((g) => isTower(g.i) && !g.gone) ? 1 : 2);
/** its body and limbs, as rods you can't shoot or fly through: ends and thickness */
export function warRods(b: Boss): [V3, V3, number][] {
  const h = (x: number, y: number, z: number) => warAt(...warHead(b, x, y, z)),
    out: [V3, V3, number][] = [
      [warAt(0, 7.1, -4.4), warAt(0, 7.1, 3.8), 12],
      [h(0, 0, 0.6), h(0, 0, 2.2), 8],
    ];
  if (warStage(b) < 2) out.push([warAt(0, 9.6, -0.6), warAt(0, 11.8 + deck(b), -0.6), 7]);
  for (const s of [-1, 1])
    for (const i of [0, 1]) {
      const l = warLeg(b, s, i);
      out.push([warAt(...l.hip), warAt(...l.knee), 5], [warAt(...l.knee), warAt(...l.foot), 5]);
    }
  if (!b.segs[0]?.gone) {
    const q = trunkPath(b);
    out.push([h(...q[0]), h(...q[2]), 3.5]);
  }
  return out;
}
