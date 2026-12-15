/* The giant eel's leap, kept apart so the enemy viewer can pose it with the same path.
   The head runs along u: out of the water on one side (u = 0), over the track (u = 0.5) and down into the
   water on the far side (u = 1), where it settles with its head raised (u = EEL_REST). The body follows the
   same path a step behind, so while the eel rests it hangs over the track like a bridge. */

/** where the head stops and rests */
export const EEL_REST = 1.3;
/** how far behind the segment in front each body segment is along the path */
export const EEL_LAG = 0.068;
/** segments in a giant eel: enough that while it rests its tail is still in the water it rose from */
export const EEL_N = 22;
/** the water surface, below the rail */
export const WATER = -5.6;

/** a point on the leap: sideways offset, height and depth (all relative to the rail), for an eel leaping
    toward side (+1 means it comes up on the left and lands on the right) */
export function eelAt(u: number, side: number): [number, number, number] {
  if (u <= 1) {
    const x = -30 + 52 * u,
      y = -10 + 4.6 * u + 25 * Math.sin(Math.PI * u);
    return [side * x, y, 5 * Math.sin(Math.PI * u)];
  }
  /* settling: along the surface on the far side, the head lifting as it comes to rest */
  const s = Math.min(1, (u - 1) / (EEL_REST - 1)),
    e = s * s * (3 - 2 * s);
  return [side * (22 + 12 * s), WATER + 0.6 + 3.4 * e, -2 * e];
}

/** the direction of travel at u, as an angle in the x-y plane */
export function eelAng(u: number, side: number): number {
  const a = eelAt(u - 0.01, side),
    b = eelAt(u + 0.01, side);
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}
