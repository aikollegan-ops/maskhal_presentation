/**
 * Traveler model (brief §1.9; Morris & Thorne 1988, Sec. III E, Eqs. (41)–(50)).
 *
 * The traveler moves radially at constant speed v (fraction of c) as measured by
 * static observers, γ = 1/√(1 − v²). G = c = 1, lengths in units of r0, so
 * accelerations have unit 1/r0 and tidal accelerations per unit body length 1/r0².
 * Convert tidal values to an acceleration across the body (× ξ) with bodyTidalToSI in units.ts.
 */
import { R0, type Wormhole } from './families';
import { dldu, uOfL, type RadialMap } from './geometry';
import { integrate } from './quadrature';

export function lorentzGamma(v: number): number {
  return 1 / Math.sqrt(1 - v * v);
}

/**
 * Traveler's own acceleration, M&T Eq. (43): a = ∓(1 − b/r)^{1/2} e^{−Φ} (γ e^Φ)′.
 * With constant v, (γ e^Φ)′ = γ e^Φ Φ′, so |a| = γ |√(1 − b/r) Φ′|.
 */
export function travelerAcceleration(w: Wormhole, r: number, v: number): number {
  const s = Math.sqrt(Math.max(0, 1 - w.b(r) / r));
  return lorentzGamma(v) * Math.abs(s * w.dphi(r));
}

/**
 * Radial tidal acceleration per unit body length, M&T Eq. (47a)/(49):
 * |R_1'0'1'0'| = |(1 − b/r) [ −Φ″ − Φ′² + (b′r − b)/(2r(r − b)) Φ′ ]|.
 * Since (1 − b/r)/(r − b) = 1/r, this equals
 * |(1 − b/r)(−Φ″ − Φ′²) + (b′r − b) Φ′ / (2r²)|, which is finite at the throat.
 */
export function radialTidal(w: Wormhole, r: number): number {
  const b = w.b(r);
  const p1 = w.dphi(r);
  return Math.abs((1 - b / r) * (-w.ddphi(r) - p1 * p1) + ((w.db(r) * r - b) * p1) / (2 * r * r));
}

/**
 * Lateral tidal acceleration per unit body length, M&T Eq. (47b)/(50):
 * |R_2'0'2'0'| = |γ²/(2r²) [ v² (b′ − b/r) + 2 (r − b) Φ′ ]|.
 */
export function lateralTidal(w: Wormhole, r: number, v: number): number {
  const g = lorentzGamma(v);
  const b = w.b(r);
  return Math.abs(((g * g) / (2 * r * r)) * (v * v * (w.db(r) - b / r) + 2 * (r - b) * w.dphi(r)));
}

/**
 * Trip times for the trip l = +L → l = −L (M&T Eq. (41)), in units of r0/c.
 *   Δτ = ∫ dl / (v γ)        (traveler's proper time)
 *   Δt = ∫ dl / (v e^Φ)      (coordinate time = proper time of distant static observers)
 * Δt is integrated in u (r = r0 + u², dl = (dl/du) du) to avoid the throat singularity.
 */
export function tripTimes(
  w: Wormhole,
  map: RadialMap,
  L: number,
  v: number,
): { properTime: number; coordinateTime: number } {
  const properTime = (2 * L) / (v * lorentzGamma(v));
  const f = (u: number): number => dldu(w, u) * Math.exp(-w.phi(R0 + u * u));
  const coordinateTime = (2 * integrate(f, 0, uOfL(map, L), 128)) / v;
  return { properTime, coordinateTime };
}
