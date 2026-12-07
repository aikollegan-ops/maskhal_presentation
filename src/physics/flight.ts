/**
 * First-person flight through the wormhole (brief §1.10 point 7, §2.2.9).
 *
 * The traveler moves radially from l = +L to l = −L at constant speed v relative to the static
 * observers (Morris & Thorne's model, brief §1.9). What she sees follows from the static observer's
 * view at the same place by special relativity, because her local frame and the static observer's
 * local orthonormal frame are related by a Lorentz boost with speed v along the radial direction
 * (M&T Eq. (42)):
 *   aberration: a light ray that the traveler sees at angle θ′ from her direction of motion arrives,
 *     in the static frame, at angle θ with cos θ = (cos θ′ − v) / (1 − v cos θ′);
 *   Doppler: the frequency she measures is D times the static observer's, D = 1 / (γ (1 − v cos θ′)).
 * The static observer's view is the exact ray-tracer table; the transformation is done per pixel.
 * Light from infinity reaches the static observer with the factor e^{−Φ}, so the total frequency
 * factor is D e^{−Φ(l)}.
 */
import { lorentzGamma } from './traveler';

/** cos θ in the static frame for a viewing direction at angle θ′ from the direction of motion (moving frame). */
export function aberrationCos(cosMoving: number, v: number): number {
  return (cosMoving - v) / (1 - v * cosMoving);
}

/** Inverse: cos θ′ in the moving frame for a static-frame angle θ. */
export function aberrationCosInverse(cosStatic: number, v: number): number {
  return (cosStatic + v) / (1 + v * cosStatic);
}

/** Frequency factor (moving / static) for a viewing direction at angle θ′ from the direction of motion. */
export function dopplerFactor(cosMoving: number, v: number): number {
  return 1 / (lorentzGamma(v) * (1 - v * cosMoving));
}

/**
 * Camera positions (proper distances) at which the static-observer tables are computed for a flight
 * from +L to −L: denser near the throat, l_k = L sinh(c s_k)/sinh(c) with s_k = 1 − 2k/(n − 1),
 * k = 0…n − 1, where n is count rounded up to an even number, so s_k is never 0 (the static observer
 * cannot sit exactly at the throat in the table code). Returned in flight order, from +L to −L.
 */
export function flightStations(L: number, count: number, throatSpacing = 0.3): number[] {
  const c = Math.asinh(L / throatSpacing);
  const out: number[] = [];
  const n = count % 2 === 0 ? count : count + 1;
  for (let k = 0; k < n; k++) {
    const s = 1 - (2 * k) / (n - 1);
    out.push((L * Math.sinh(c * s)) / Math.sinh(c));
  }
  return out;
}

/**
 * The two stations around l (stations in flight order, decreasing) and the weight of the second:
 * l = (1 − w) l_i + w l_{i+1}.
 */
export function stationBracket(stations: readonly number[], l: number): { i: number; w: number } {
  const n = stations.length;
  if (n < 2) return { i: 0, w: 0 };
  if (l >= (stations[0] as number)) return { i: 0, w: 0 };
  if (l <= (stations[n - 1] as number)) return { i: n - 2, w: 1 };
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((stations[mid] as number) >= l) lo = mid;
    else hi = mid;
  }
  const a = stations[lo] as number;
  const b = stations[hi] as number;
  return { i: lo, w: (a - l) / (a - b) };
}

/** Traveler's proper time since leaving l = +L, in units of r0/c (constant v: dτ = dl / (vγ)). */
export function flightProperTime(L: number, l: number, v: number): number {
  return (L - l) / (v * lorentzGamma(v));
}
