/* Timings the city's drawing needs to know. */

/** the traffic lights: what the avenue sees (the side streets get the opposite) */
export function lights(t: number): 'green' | 'amber' | 'red' {
  const k = t % 15;
  return k < 7 ? 'green' : k < 8.5 ? 'amber' : 'red';
}
/** how long the tower takes to come down, and where along the crossing it lies */
export const TOPPLE = 2.6,
  LIES = 0.45;
