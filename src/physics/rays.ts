/**
 * Launching light rays and massive particles from a static observer (brief §1.7, §2.2.5).
 *
 * The launch angle θ is measured in the static orthonormal frame from the direction
 * towards the throat: θ = 0 aims straight at the throat, θ = 90° is tangential and
 * θ > 90° points away. A negative θ is the mirror image (the path bends to the other
 * side of the radial line); the physics is symmetric under θ → −θ.
 */
import { traceGeodesic, type GeodesicResult, type Particle } from './geodesics';
import type { RadialMap } from './geometry';
import type { Wormhole } from './families';

export type Side = 1 | -1;

export interface RaySpec {
  /** +1 = Sida A (l > 0), −1 = Sida B (l < 0). */
  readonly side: Side;
  /** Start distance |l| from the throat, in r0 (> 0). */
  readonly distance: number;
  /** Launch angle in radians (see above). */
  readonly angle: number;
  readonly particle: Particle;
}

export const FAN_COUNT = 15;

/** Angles of a fan of `count` rays spread evenly over [centre − spread, centre + spread]. */
export function fanAngles(centre: number, spread: number, count = FAN_COUNT): number[] {
  if (count === 1) return [centre];
  return Array.from({ length: count }, (_, k) => centre + spread * (-1 + (2 * k) / (count - 1)));
}

/** Trace one ray until it escapes (|l| ≥ lFar moving outward) or the step cap is reached. */
export function traceRay(w: Wormhole, map: RadialMap, spec: RaySpec): GeodesicResult {
  const l = spec.side * spec.distance;
  const lFar = Math.min(Math.max(1.5 * spec.distance, spec.distance + 12), 0.95 * map.lMax);
  const nl = -spec.side * Math.cos(spec.angle);
  const speed = spec.particle.kind === 'light' ? 1 : Math.max(spec.particle.v, 0.05);
  return traceGeodesic(
    w,
    map,
    { l, nl, nPerp: Math.sin(spec.angle), particle: spec.particle },
    { lFar, maxSteps: 12000, rtol: 1e-10, atol: 1e-12, maxStep: 0.4 / speed },
  );
}

/** Smallest r reached along a traced path. */
export function minRadius(result: GeodesicResult): number {
  let m = Infinity;
  for (const r of result.path.r) m = Math.min(m, r);
  return m;
}
