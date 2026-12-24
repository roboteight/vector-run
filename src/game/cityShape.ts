/* Timings and shapes the city's drawing needs to know. */
import type { Span } from '../types';

/** the traffic lights: what the avenue sees (the side streets get the opposite) */
export function lights(t: number): 'green' | 'amber' | 'red' {
  const k = t % 15;
  return k < 7 ? 'green' : k < 8.5 ? 'amber' : 'red';
}
/** how far a skybridge hangs down at u across the avenue (-16 to 16), one end having given way: it swings down until it
    crosses your path, high on the side still holding it and down in the street on the other */
export const sagAt = (s: Span, u: number) =>
  s.hold ? ((s.y - 1.2) / 16) * (16 - s.hold * u) * Math.min(1, ((s.sag ?? 0) / SAG) ** 2) : 0;
export const SAG = 0.9;
/** a building that comes down across the avenue: how tall it stands, how far across and deep it is, and how many chunks it breaks into
    (floors, by two across and two deep) */
export const FALLER = { tall: 32, wide: 11, deep: 15, floors: 7 };
/** where one of its chunks is at t seconds (j: its floor; a and c: 0 or 1, across and along; luck 0 to 1). It drops where it stood, bottom first,
    and spills into the avenue, where the chunks pile up from kerb to kerb, as high as you fly. x: out from the middle of the avenue on its own side;
    y: from the rail; z: along from its near face */
export function heaped(t: number, j: number, a: number, c: number, luck: number, luck2: number) {
  const { tall, wide, deep, floors } = FALLER,
    fh = tall / floors,
    n = j * 2 + a,
    /* (its place in the heap: rows of five, four, three and two, from the street up) */
    row = n < 5 ? 0 : n < 9 ? 1 : n < 12 ? 2 : 3,
    k = n - [0, 5, 9, 12][row],
    many = 5 - row,
    x0 = 17 + (wide / 4) * (1 + 2 * a),
    y0 = -8 + (j + 0.5) * fh,
    x1 = (many / 2 - 0.5 - k) * 5.7 + (luck - 0.5) * 1.6,
    y1 = -17.6 + row * 5.4 + luck2 * 0.9,
    s = Math.max(0, t - CRACK_T - j * 0.12 - luck * 0.1),
    land = Math.sqrt((2 * (y0 - y1)) / GRAV),
    p = Math.min(1, s / land);
  return { x: x0 + (x1 - x0) * p, y: Math.max(y1, y0 - 0.5 * GRAV * s * s), z: (deep / 4) * (1 + 2 * c) + (luck2 - 0.5) * 4 * p, turn: (0.35 + luck * 1.3) * p * (luck2 < 0.5 ? -1 : 1), left: 1 - 0.1 * p };
}
/** a skybridge shot down breaks into lumps that drop into the street, each when it's ready. u: across the avenue; h: how high it was over the
    street. Gives how far it has dropped, and how far it has tumbled */
export function dropped(t: number, u: number, h: number, luck: number) {
  const s = Math.max(0, t - (Math.abs(u) / 16) * 0.12 - ((luck * 7.3) % 1) * 0.5),
    land = Math.sqrt((2 * Math.max(0, h)) / GRAV),
    f = Math.min(s, land);
  return { drop: 0.5 * GRAV * f * f, turn: (luck - 0.5) * 5 * (land ? f / land : 1), out: land ? f / land : 1 };
}
/** how long the building takes to come down, and where along the crossing its heap lies */
export const TOPPLE = 2.6,
  LIES = 0.45;
/** a building brought down by the airliner: how long it stands there cracking, and when most of it has landed */
export const CRACK_T = 0.3,
  TOPPLE_T = 1.7;
const GRAV = 38;
/** one chunk of it at t seconds. y: how high its middle started above the street; j: which floor it's from, 0 to 1; r1 to r3: its own luck, 0 to 1;
    back: it's in the row behind. Gives how far it has gone toward the street and along it, its height now, how far it has tumbled (radians), and how
    much of it is left. The bottom goes first, and the rest comes down on top of it */
export function crumbled(t: number, y: number, j: number, r1: number, r2: number, r3: number, back: boolean) {
  const s = Math.max(0, t - CRACK_T - j * 0.4 - r1 * 0.16),
    rest = 0.8 + r2 * (back ? 6 : 3.4),
    land = Math.sqrt((2 * Math.max(0, y - rest)) / GRAV),
    f = Math.min(s, land),
    /* (it slides on a little where it lands) */
    slid = land ? f / land + 0.12 * (1 - Math.exp(-4 * Math.max(0, s - land))) : 1;
  return {
    out: (back ? 2.5 : 3 + 13 * r3) * (0.25 + 0.75 * j) * slid * Math.min(1, land),
    along: (r1 - 0.5) * 7 * slid * Math.min(1, land),
    y: Math.min(y, Math.max(rest, y - 0.5 * GRAV * f * f)),
    turn: (0.5 + 1.5 * r2) * f,
    left: 1 - 0.38 * Math.min(1, s / Math.max(0.4, land)),
  };
}
