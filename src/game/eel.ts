/* The giant eel's leap, kept apart so the enemy viewer can pose it with the same path.
   The head runs along u: out of the water on one side (u = 0), over the track (u = 0.5) and down into the
   water on the far side (u = 1), then dives on under the surface. The body follows the same path a step
   behind, so the whole eel pours over the track like a wave and is gone once its tail has dived. */

/** the head's place on the leap in the enemy viewer's picture: just before it dives, body arched overhead */
export const EEL_POSE = 0.97;
/** a segment this far along has dived out of sight for good */
export const EEL_END = 1.25;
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
  /* diving: on down into the water on the far side, carrying on along the arc's slope */
  const d = u - 1;
  return [side * (22 + 30 * d), -10 + 4.6 - 45 * d, 0];
}

/** the direction of travel at u, as an angle in the x-y plane */
export function eelAng(u: number, side: number): number {
  const a = eelAt(u - 0.01, side),
    b = eelAt(u + 0.01, side);
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}
