/* The sea's swell: how high the water stands at a place and moment. The water is drawn from it and everything afloat rides it, so they always agree.
   s is the size of the swell: how long its waves are, with their height growing more slowly. */
export function swell(x: number, z: number, t: number, s = 1, calm = false) {
  const q = x / s,
    w = z / s,
    /* (a long swell rolls more slowly than a short one) */
    v = (calm ? t * 0.35 : t) / Math.sqrt(s),
    h = 0.52 * Math.sin(w * 0.2 + q * 0.07 + v * 1.25) + 0.3 * Math.sin(q * 0.27 - w * 0.12 + v * 1.6) + 0.16 * Math.sin(w * 0.46 + q * 0.31 - v * 2.1);
  return h * Math.pow(s, 0.6) * (calm ? 0.45 : 1);
}
