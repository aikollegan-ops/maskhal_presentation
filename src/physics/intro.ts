/**
 * Exact geometry for the introduction's figures (pure functions, lengths in the stated units).
 */

/**
 * Flamm's embedding of the Schwarzschild space (t = const, equatorial plane):
 * dz/dr = 1/√(r/R_S − 1), so z(r) = 2√(R_S (r − R_S)) for r ≥ R_S (z = 0 at the horizon).
 */
export function flammZ(r: number, rs = 1): number {
  return r < rs ? NaN : 2 * Math.sqrt(rs * (r - rs));
}

/** Embedding of the Ellis wormhole (b = r0²/r, Φ = 0): z(r) = r0 arcosh(r/r0) (brief §5.1 test 1). */
export function ellisZ(r: number, r0 = 1): number {
  return r < r0 ? NaN : r0 * Math.acosh(r / r0);
}

/**
 * Light clock seen from a frame where it moves with speed v (in units of c): the light travels the
 * slanted path, so one tick takes γ = 1/√(1 − v²) times longer than for the clock at rest.
 */
export function lightClockStretch(v: number): number {
  return 1 / Math.sqrt(1 - v * v);
}
