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
