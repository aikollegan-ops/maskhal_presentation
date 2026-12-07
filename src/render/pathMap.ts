/**
 * Monotonic compactification of the proper distance l for the 2D path diagram (brief §2.2.5).
 *   ϱ(l) = 1/2 + arctan(l / ℓ₀) / π,   ℓ₀ = 4 r₀,
 * so l → −∞ is the centre (ϱ = 0, Sida B), the throat l = 0 is the circle ϱ = 1/2,
 * and l → +∞ is the rim (ϱ = 1, Sida A).
 */
export const COMPACT_SCALE = 4;

export function compactify(l: number, scale = COMPACT_SCALE): number {
  return 0.5 + Math.atan(l / scale) / Math.PI;
}
