/**
 * SI conversions for display (brief §1.8). Internally G = c = 1 and lengths are
 * in units of r0; r0Meters is the visitor's throat radius in metres.
 */

/** Speed of light in vacuum, m/s (exact, SI definition). */
export const C = 299_792_458;
/** Newtonian constant of gravitation, m³ kg⁻¹ s⁻², CODATA 2018. */
export const G = 6.6743e-11;
/** Earth gravity used as the comfort limit (brief §1.8). */
export const G_EARTH = 9.81;
/** Traveler body length ξ in metres (brief §1.9). */
export const BODY_LENGTH = 2;

/** Length: × r0 → m. */
export function lengthToSI(lGeo: number, r0Meters: number): number {
  return lGeo * r0Meters;
}

/** Energy density as mass density: ρ_geo [1/r0²] → [1/m²] → × c²/G → kg/m³. */
export function densityToSI(rhoGeo: number, r0Meters: number): number {
  return ((rhoGeo / (r0Meters * r0Meters)) * C * C) / G;
}

/** Pressure or tension: [1/r0²] → [1/m²] → × c⁴/G → Pa. */
export function pressureToSI(pGeo: number, r0Meters: number): number {
  return ((pGeo / (r0Meters * r0Meters)) * C ** 4) / G;
}

/** Tidal acceleration per metre of body length: [1/r0²] → [1/m²] → × c² → (m/s²)/m. */
export function tidalToSI(tidalGeo: number, r0Meters: number): number {
  return (tidalGeo / (r0Meters * r0Meters)) * C * C;
}

/** Tidal acceleration across the traveler's body: tidal per length × ξ (brief §1.9) → m/s². */
export function bodyTidalToSI(tidalGeo: number, r0Meters: number, bodyLength = BODY_LENGTH): number {
  return tidalToSI(tidalGeo, r0Meters) * bodyLength;
}

/** Acceleration: [1/r0] → [1/m] → × c² → m/s². */
export function accelerationToSI(aGeo: number, r0Meters: number): number {
  return (aGeo / r0Meters) * C * C;
}

/** Exotic-matter amount: I_geo [r0] → [m] → × c²/G → kg. */
export function massToSI(iGeo: number, r0Meters: number): number {
  return (iGeo * r0Meters * C * C) / G;
}

/** Time: [r0/c] → s. */
export function timeToSI(tGeo: number, r0Meters: number): number {
  return (tGeo * r0Meters) / C;
}
