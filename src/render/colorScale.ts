/**
 * Colour scale for |ρ + p_r| on the embedding surface (pure, no WebGL).
 * Low values are dark blue-green, high values champagne and then near-white.
 */
export type ScaleMode = 'log' | 'linear';
export type Rgb = readonly [number, number, number];

/** Colour stops (sRGB 0–1) at t = 0, 1/3, 2/3, 1. */
export const RAMP: readonly (readonly [number, Rgb])[] = [
  [0, [0.04, 0.09, 0.15]],
  [0.34, [0.16, 0.36, 0.49]],
  [0.68, [0.89, 0.77, 0.56]],
  [1, [1, 0.96, 0.86]],
];

export const DEFAULT_DECADES = 4;

/** Colour for t ∈ [0, 1] by linear interpolation between the stops. */
export function rampColor(t: number): Rgb {
  const x = Math.min(1, Math.max(0, t));
  for (let i = 1; i < RAMP.length; i++) {
    const [t1, c1] = RAMP[i] as readonly [number, Rgb];
    const [t0, c0] = RAMP[i - 1] as readonly [number, Rgb];
    if (x <= t1) {
      const s = (x - t0) / (t1 - t0);
      return [c0[0] + s * (c1[0] - c0[0]), c0[1] + s * (c1[1] - c0[1]), c0[2] + s * (c1[2] - c0[2])];
    }
  }
  return (RAMP[RAMP.length - 1] as readonly [number, Rgb])[1];
}

/** Map a value ≥ 0 to t ∈ [0, 1] relative to vmax; log mode spans `decades` powers of ten below vmax. */
export function normalizeValue(v: number, vmax: number, mode: ScaleMode, decades = DEFAULT_DECADES): number {
  if (!(vmax > 0) || !(v > 0)) return 0;
  if (mode === 'linear') return Math.min(1, v / vmax);
  return Math.min(1, Math.max(0, 1 + Math.log10(v / vmax) / decades));
}

/** CSS linear-gradient for the legend bar (bottom = low, top = high when direction is "to top"). */
export function rampCss(direction: 'to top' | 'to right'): string {
  const stops = RAMP.map(([t, [r, g, b]]) => `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)}) ${(t * 100).toFixed(0)}%`);
  return `linear-gradient(${direction}, ${stops.join(', ')})`;
}
