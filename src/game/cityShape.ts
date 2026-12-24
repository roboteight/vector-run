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
/** how long the tower takes to come down, and where along the crossing it lies */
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
