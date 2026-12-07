/**
 * Embedding-surface data for the 3D views (pure, no WebGL), brief §1.6 and §2.2.4.
 *
 * Sida A is the surface z(r) = +∫ dr/√(r/b − 1), Sida B its mirror image −z(r)
 * (the wormhole is symmetric, so one half is enough). We sample the signed
 * coordinate u (r = r0 + u²), which is smooth at the throat and puts rings
 * densely there; z comes from the exact integral in `zOfR`.
 */
import {
  R0, dzdu, necRadial, zOfR,
  type RadialMap, type Wormhole,
} from '../physics';

export interface SurfaceData {
  readonly n: number;
  /** u ≥ 0 per ring (r = r0 + u²). */
  readonly u: Float64Array;
  readonly r: Float64Array;
  /** Height z ≥ 0 of Sida A at each ring. */
  readonly z: Float64Array;
  /** dr/du = 2u and dz/du per ring, for exact surface normals. */
  readonly drdu: Float64Array;
  readonly dzdu: Float64Array;
  /** |ρ + p_r| per ring (geometrized, units of r0⁻²). */
  readonly value: Float64Array;
  /** ρ + p_r per ring (signed). */
  readonly nec: Float64Array;
  readonly maxValue: number;
  /** Outermost radius actually drawn. */
  readonly rEnd: number;
  /** Height of the outermost ring (Sida A); Sida B is at −zEnd. */
  readonly zEnd: number;
  /** True if the surface stops before the requested extent because b < 0 beyond (B3 with a < 0). */
  readonly limited: boolean;
  /** Requested extent. */
  readonly requestedR: number;
}

/**
 * Sample the surface out to radius `extentR` (≥ r0). `embeddingLimitR` is the radius beyond which
 * no Euclidean embedding exists (ValidityReport.embeddingLimitR).
 */
export function buildSurfaceData(
  w: Wormhole,
  map: RadialMap,
  extentR: number,
  embeddingLimitR = Infinity,
  rings = 160,
): SurfaceData {
  const limited = extentR > embeddingLimitR;
  const rEnd = Math.min(extentR, embeddingLimitR);
  const uEnd = Math.sqrt(Math.max(rEnd - R0, 1e-6));
  const n = rings;
  const u = new Float64Array(n);
  const r = new Float64Array(n);
  const z = new Float64Array(n);
  const drdu = new Float64Array(n);
  const dz = new Float64Array(n);
  const value = new Float64Array(n);
  const nec = new Float64Array(n);
  let maxValue = 0;
  for (let i = 0; i < n; i++) {
    const ui = (uEnd * i) / (n - 1);
    const ri = R0 + ui * ui;
    u[i] = ui;
    r[i] = ri;
    z[i] = zOfR(map, ri);
    drdu[i] = 2 * ui;
    dz[i] = dzdu(w, ui);
    nec[i] = necRadial(w, ri);
    value[i] = Math.abs(nec[i] as number);
    maxValue = Math.max(maxValue, value[i] as number);
  }
  return {
    n, u, r, z, drdu, dzdu: dz, value, nec, maxValue,
    rEnd, zEnd: z[n - 1] as number, limited, requestedR: extentR,
  };
}
