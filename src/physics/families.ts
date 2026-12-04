/**
 * Shape function b(r) and redshift function Φ(r) families (brief §1.3).
 *
 * Conventions: signature (−,+,+,+), G = c = 1, all lengths in units of the
 * throat radius r0, so r0 = 1 everywhere in this module.
 * Prime ′ means d/dr. All derivatives are analytic (no numerical differentiation).
 */

/** Throat radius in internal units. */
export const R0 = 1;

export type ShapeParams =
  | { readonly family: 'B1'; readonly gamma: number }
  | { readonly family: 'B2'; readonly M: number; readonly gamma: number }
  | { readonly family: 'B3'; readonly a: number };

export type ShapeFamily = ShapeParams['family'];

/** Φ(r) = −A (r0/r)^n. */
export interface RedshiftParams {
  readonly A: number;
  readonly n: number;
}

export interface WormholeParams {
  readonly shape: ShapeParams;
  readonly redshift: RedshiftParams;
}

/** A concrete wormhole: b, Φ and their analytic derivatives, as functions of r (r ≥ r0). */
export interface Wormhole {
  readonly params: WormholeParams;
  /** Shape function b(r). */
  b(r: number): number;
  /** b′(r) = db/dr. */
  db(r: number): number;
  /** Redshift function Φ(r). */
  phi(r: number): number;
  /** Φ′(r). */
  dphi(r: number): number;
  /** Φ″(r). */
  ddphi(r: number): number;
  /**
   * q(u²) = (r − b(r)) / u² with r = r0 + u², evaluated without cancellation
   * (expm1/log1p). q(0) = 1 − b′(r0). Used by the geometry and geodesic code,
   * where 1 − b/r = u² q / r.
   */
  q(u2: number): number;
}

/** Slider ranges and defaults (brief §1.3). */
export const PARAM_RANGES = {
  B1: { gamma: { min: -0.95, max: 3, default: 1 } },
  B2: { M: { min: 0, max: 0.45, default: 0.25 }, gamma: { min: 0.1, max: 3, default: 1 } },
  B3: { a: { min: -2, max: 1.5, default: 0.5 } },
  redshift: { A: { min: -1, max: 1, default: 0 }, n: { min: 0.5, max: 3, default: 1 } },
  /** Outer radius R for the exotic-matter integral, in units of r0. */
  exoticR: { min: 2, max: 100, default: 50 },
} as const;

export type PresetId = 'ellis' | 'mtWithMass' | 'positiveThroatDensity' | 'invalidNoFlareOut';

/** Presets (brief §1.3). Swedish button labels live in src/content/sv.ts. */
export const PRESETS: Readonly<Record<PresetId, WormholeParams>> = {
  ellis: { shape: { family: 'B1', gamma: 1 }, redshift: { A: 0, n: 1 } },
  mtWithMass: { shape: { family: 'B2', M: 0.25, gamma: 1 }, redshift: { A: 0.25, n: 1 } },
  positiveThroatDensity: { shape: { family: 'B3', a: 0.5 }, redshift: { A: 0, n: 1 } },
  invalidNoFlareOut: { shape: { family: 'B3', a: 1.3 }, redshift: { A: 0, n: 1 } },
};

/** Below this u², q(u²) is replaced by its exact limit 1 − b′(r0). */
const U2_TINY = 1e-200;

function shapeFunctions(s: ShapeParams): Pick<Wormhole, 'b' | 'db' | 'q'> {
  switch (s.family) {
    case 'B1': {
      // b(r) = r0 (r0/r)^γ
      const g = s.gamma;
      return {
        b: (r) => Math.pow(r, -g),
        db: (r) => -g * Math.pow(r, -g - 1),
        // r − b = u² − expm1(−γ ln(1 + u²))
        q: (u2) => (u2 < U2_TINY ? 1 + g : 1 - Math.expm1(-g * Math.log1p(u2)) / u2),
      };
    }
    case 'B2': {
      // b(r) = 2M + (r0 − 2M)(r0/r)^γ
      const { M, gamma: g } = s;
      const k = 1 - 2 * M;
      return {
        b: (r) => 2 * M + k * Math.pow(r, -g),
        db: (r) => -g * k * Math.pow(r, -g - 1),
        // r − b = u² − (1 − 2M) expm1(−γ ln(1 + u²))
        q: (u2) => (u2 < U2_TINY ? 1 + g * k : 1 - (k * Math.expm1(-g * Math.log1p(u2))) / u2),
      };
    }
    case 'B3': {
      // b(r) = r0 + a r0 ln(r/r0)
      const a = s.a;
      return {
        b: (r) => 1 + a * Math.log(r),
        db: (r) => a / r,
        // r − b = u² − a ln(1 + u²)
        q: (u2) => (u2 < U2_TINY ? 1 - a : 1 - (a * Math.log1p(u2)) / u2),
      };
    }
  }
}

export function makeWormhole(params: WormholeParams): Wormhole {
  const { A, n } = params.redshift;
  const shape = shapeFunctions(params.shape);
  return {
    params,
    ...shape,
    // Φ(r) = −A (r0/r)^n
    phi: (r) => -A * Math.pow(r, -n),
    dphi: (r) => A * n * Math.pow(r, -n - 1),
    ddphi: (r) => -A * n * (n + 1) * Math.pow(r, -n - 2),
  };
}

/**
 * Radius where b(r) = 0, beyond which the embedding surface z(r) does not exist
 * (a Euclidean embedding needs 0 ≤ b ≤ r). Only B3 with a < 0 has one:
 * r = r0 exp(−1/a). Infinity otherwise.
 */
export function embeddingLimitRadius(s: ShapeParams): number {
  return s.family === 'B3' && s.a < 0 ? Math.exp(-1 / s.a) : Infinity;
}
