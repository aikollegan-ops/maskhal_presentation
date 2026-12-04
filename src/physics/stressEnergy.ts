/**
 * Stress–energy measured by static observers (brief §1.5; Morris & Thorne 1988, Box 3).
 * Static orthonormal frame, G = c = 1, lengths in units of r0.
 *   ρ   energy density
 *   τ   radial tension,  p_r = −τ
 *   p_t lateral (tangential) pressure
 */
import { R0, type Wormhole } from './families';
import { integrate } from './quadrature';

const EIGHT_PI = 8 * Math.PI;

/** ρ = b′ / (8π r²) */
export function rho(w: Wormhole, r: number): number {
  return w.db(r) / (EIGHT_PI * r * r);
}

/** p_r = −τ = (1/8π) [ −b/r³ + 2 (1 − b/r) Φ′ / r ] */
export function radialPressure(w: Wormhole, r: number): number {
  const b = w.b(r);
  return (-b / (r * r * r) + (2 * (1 - b / r) * w.dphi(r)) / r) / EIGHT_PI;
}

/** τ = −p_r (radial tension). */
export function tension(w: Wormhole, r: number): number {
  return -radialPressure(w, r);
}

/** p_t = (1/8π) [ (1 − b/r)(Φ″ + Φ′² + Φ′/r) − (b′r − b)/(2r²) · (Φ′ + 1/r) ] */
export function lateralPressure(w: Wormhole, r: number): number {
  const b = w.b(r);
  const db = w.db(r);
  const p1 = w.dphi(r);
  const p2 = w.ddphi(r);
  return ((1 - b / r) * (p2 + p1 * p1 + p1 / r) - ((db * r - b) / (2 * r * r)) * (p1 + 1 / r)) / EIGHT_PI;
}

/** Radial null energy condition combination ρ + p_r = (1/8π)[ (b′r − b)/r³ + 2(1 − b/r)Φ′/r ]. */
export function necRadial(w: Wormhole, r: number): number {
  const b = w.b(r);
  return ((w.db(r) * r - b) / (r * r * r) + (2 * (1 - b / r) * w.dphi(r)) / r) / EIGHT_PI;
}

/** ρ + p_r at the throat, (b′(r0) − 1)/(8π r0²). Negative whenever flare-out holds. */
export function necAtThroat(w: Wormhole): number {
  return (w.db(R0) - 1) / (EIGHT_PI * R0 * R0);
}

/**
 * Visser's volume integral quantifier I = ∮ (ρ + p_r) dV with dV = 4π r² dr,
 * integrated from r0 to R on both sides (factor 2). Units: length (r0).
 * The integrand (ρ + p_r)·4πr² = ½[(b′ − b/r) + 2(r − b)Φ′] is finite at the throat.
 */
export function exoticMatterIntegral(w: Wormhole, R: number): number {
  const f = (r: number): number => {
    const b = w.b(r);
    return 0.5 * (w.db(r) - b / r + 2 * (r - b) * w.dphi(r));
  };
  return 2 * integrate(f, R0, R, 96, true);
}
