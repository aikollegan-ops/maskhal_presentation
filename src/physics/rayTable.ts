/**
 * Lookup table for the exact ray tracer (brief §1.10).
 *
 * A static observer (the camera) sits at proper distance l_c. Spherical symmetry means
 * every light ray stays in the plane spanned by the radial direction and the ray's own
 * direction, so what a pixel sees depends on one angle only: α ∈ [0, π], the angle
 * between the viewing direction and the direction towards the throat (decreasing |l|).
 *
 * For each α we trace the null geodesic from the camera in the viewing direction (static
 * spacetime: tracing forward equals tracing backward) and store
 *   side s = sign(l_end)   (+1 Sida A, −1 Sida B, 0 = never reaches infinity),
 *   ψ = asymptotic direction angle of the ray in its plane, measured from the camera's
 *       angular position, i.e. the azimuth φ_∞ that the ray reaches at r → ∞.
 *
 * Conventions: G = c = 1, r0 = 1, light rays normalized to E = 1.
 *
 * Exact classification. For light, p² = (dl/dλ)² = e^{−2Φ} − L²/r² (E = 1), so turning
 * points sit where L² V̂(r) = 1 with V̂(r) = e^{2Φ(r)}/r². V̂ has a single maximum on r ≥ r0,
 * at the photon sphere r_p (r0, or (A n)^{1/n} when Φ = −A(r0/r)^n has A n > 1). The
 * camera's local direction gives L = r_c e^{−Φ_c} sin α, so the critical angle where
 * rays switch from passing the throat to turning back is
 *   sin α_c = r_p e^{−Φ(r_p)} / (r_c e^{−Φ(r_c)}).
 * If the camera is inside the photon sphere (r_c < r_p), rays with α_c < α < π − α_c are
 * trapped between the two potential barriers (one on each side) and never reach infinity.
 *
 * Exact asymptotic angle. The ODE is integrated until the ray moves outward beyond the
 * photon sphere (it can then never turn back). The remaining change of φ out to infinity
 * is the exact integral
 *   Δφ = ∫_0^{1/r_end} L dx / ( √(1 − x b(1/x)) √(e^{−2Φ(1/x)} − L² x²) ),   x = 1/r,
 * evaluated with Gauss–Legendre quadrature. In flat space this reduces to the brief's
 * "final φ plus the angle of the local momentum".
 */
import { R0, type Wormhole } from './families';
import { uOfL, type RadialMap } from './geometry';
import { gaussLegendre8 } from './quadrature';

/** Radius of the photon sphere, the maximum of V̂(r) = e^{2Φ}/r² on r ≥ r0. */
export function photonSphereRadius(w: Wormhole): number {
  const { A, n } = w.params.redshift;
  // d ln V̂/dr = 2Φ′ − 2/r = (2/r)(A n r^{−n} − 1): one sign change, at r = (A n)^{1/n}.
  if (A <= 0) return R0;
  return Math.max(R0, Math.pow(A * n, 1 / n));
}

/** sin α_c for a camera at radius r_c (see the module comment). */
export function criticalSine(w: Wormhole, rc: number): number {
  const rp = photonSphereRadius(w);
  return (rp * Math.exp(-w.phi(rp))) / (rc * Math.exp(-w.phi(rc)));
}

export interface LightRayResult {
  /** +1 Sida A, −1 Sida B, 0 if the ray did not reach infinity within the step cap. */
  readonly side: 1 | -1 | 0;
  /** Asymptotic direction angle φ_∞ (radians); NaN when side = 0. */
  readonly psi: number;
  readonly steps: number;
  /** Largest relative drift of p² + L²/r² − e^{−2Φ} along the ray. */
  readonly maxDrift: number;
}

export interface LightRayOptions {
  readonly rtol?: number;
  readonly atol?: number;
  readonly maxSteps?: number;
  /** The ODE stops once the ray is outward bound beyond this radius (≥ 1.5 r_p is enforced). */
  readonly rStop?: number;
}

/** Minimum cos(angle to the radial direction) before the tail integral takes over. */
const TAIL_MIN_COS2 = 0.49;
const TAIL_SEGMENTS = 6;
/** Integrator tolerances for the table: ψ is accurate to about 1e−7 rad (tests compare with exact Ellis values). */
export const DEFAULT_RTOL = 1e-8;
export const DEFAULT_ATOL = 1e-9;

/**
 * Exact remaining Δφ from radius r (moving outward, beyond the photon sphere) to infinity,
 * for a light ray with E = 1 and angular momentum L ≥ 0. The substitution x = x_e s² removes the
 * leading endpoint behaviour at s = 0; fractional powers of x in b(1/x) and Φ(1/x) (and x ln x for B3)
 * leave only a weak, integrable non-smoothness there (tests check ψ to ~1e−7 for such cases).
 */
export function asymptoticTail(w: Wormhole, r: number, L: number): number {
  if (L === 0) return 0;
  const xe = 1 / r;
  const f = (s: number): number => {
    if (s === 0) return 0;
    const x = xe * s * s;
    const ri = 1 / x;
    const oneMinus = 1 - x * w.b(ri);
    const e2 = Math.exp(-2 * w.phi(ri));
    return (2 * xe * s * L) / (Math.sqrt(oneMinus) * Math.sqrt(e2 - L * L * x * x));
  };
  let sum = 0;
  for (let k = 0; k < TAIL_SEGMENTS; k++) sum += gaussLegendre8(f, k / TAIL_SEGMENTS, (k + 1) / TAIL_SEGMENTS);
  return sum;
}

// Dormand–Prince 5(4) tableau (same as geodesics.ts).
const A21 = 1 / 5;
const A31 = 3 / 40, A32 = 9 / 40;
const A41 = 44 / 45, A42 = -56 / 15, A43 = 32 / 9;
const A51 = 19372 / 6561, A52 = -25360 / 2187, A53 = 64448 / 6561, A54 = -212 / 729;
const A61 = 9017 / 3168, A62 = -355 / 33, A63 = 46732 / 5247, A64 = 49 / 176, A65 = -5103 / 18656;
const B1 = 35 / 384, B3 = 500 / 1113, B4 = 125 / 192, B5 = -2187 / 6784, B6 = 11 / 84;
const E1 = 71 / 57600, E3 = -71 / 16695, E4 = 71 / 1920, E5 = -17253 / 339200, E6 = 22 / 525, E7 = -1 / 40;

/**
 * Trace one light ray (E = 1) from a static observer at signed u_c (r_c = r0 + u_c²) in the
 * direction at angle α from the direction towards the throat.
 *
 * This is the geodesic system of brief §1.7 for κ = 0, written for the state (u, p, φ):
 *   du/dλ = p / (dl/du),   dp/dλ = (−e^{−2Φ} Φ′ + L²/r³) dr/dl,   dφ/dλ = L/r²,
 * where p = dl/dλ, dl/du = 2√r/√q and dr/dl = u√q/√r (q = (r − b)/u², exact at the throat).
 * l itself is not needed: r and the side follow from u.
 */
export function traceLightRay(w: Wormhole, uc: number, alpha: number, opts: LightRayOptions = {}): LightRayResult {
  const rtol = opts.rtol ?? DEFAULT_RTOL;
  const atol = opts.atol ?? DEFAULT_ATOL;
  const maxSteps = opts.maxSteps ?? 40000;
  const rp = photonSphereRadius(w);
  const rStop = Math.max(opts.rStop ?? 3, 1.5 * rp);
  const { A, n } = w.params.redshift;
  const side0 = uc >= 0 ? 1 : -1;
  const rc = R0 + uc * uc;
  const ePhiC = Math.exp(w.phi(rc));
  const L = (rc * Math.sin(alpha)) / ePhiC;
  const c: RhsConsts = { q: w.q, L, L2: L * L, A, n };

  const y = Float64Array.of(uc, (-side0 * Math.cos(alpha)) / ePhiC, 0);
  const yt = new Float64Array(3), yn = new Float64Array(3);
  const k1 = new Float64Array(3), k2 = new Float64Array(3), k3 = new Float64Array(3);
  const k4 = new Float64Array(3), k5 = new Float64Array(3), k6 = new Float64Array(3), k7 = new Float64Array(3);
  let maxDrift = lightDrift(c, y[0] as number, y[1] as number);

  let steps = 0;
  // First step: a small fraction of the distance scale at the camera.
  let h = 0.02 * Math.max(1, Math.sqrt(rc));
  lightRhs(c, y, k1);
  while (!outwardDone(c, rStop, y[0] as number, y[1] as number)) {
    if (steps >= maxSteps) return { side: 0, psi: NaN, steps, maxDrift };
    for (let i = 0; i < 3; i++) yt[i] = (y[i] as number) + h * A21 * (k1[i] as number);
    lightRhs(c, yt, k2);
    for (let i = 0; i < 3; i++) yt[i] = (y[i] as number) + h * (A31 * (k1[i] as number) + A32 * (k2[i] as number));
    lightRhs(c, yt, k3);
    for (let i = 0; i < 3; i++)
      yt[i] = (y[i] as number) + h * (A41 * (k1[i] as number) + A42 * (k2[i] as number) + A43 * (k3[i] as number));
    lightRhs(c, yt, k4);
    for (let i = 0; i < 3; i++)
      yt[i] = (y[i] as number) + h * (A51 * (k1[i] as number) + A52 * (k2[i] as number) + A53 * (k3[i] as number) + A54 * (k4[i] as number));
    lightRhs(c, yt, k5);
    for (let i = 0; i < 3; i++)
      yt[i] = (y[i] as number) + h * (A61 * (k1[i] as number) + A62 * (k2[i] as number) + A63 * (k3[i] as number) + A64 * (k4[i] as number) + A65 * (k5[i] as number));
    lightRhs(c, yt, k6);
    for (let i = 0; i < 3; i++)
      yn[i] = (y[i] as number) + h * (B1 * (k1[i] as number) + B3 * (k3[i] as number) + B4 * (k4[i] as number) + B5 * (k5[i] as number) + B6 * (k6[i] as number));
    lightRhs(c, yn, k7);
    let err = 0;
    for (let i = 0; i < 3; i++) {
      const e = h * (E1 * (k1[i] as number) + E3 * (k3[i] as number) + E4 * (k4[i] as number) + E5 * (k5[i] as number) + E6 * (k6[i] as number) + E7 * (k7[i] as number));
      const sc = atol + rtol * Math.max(Math.abs(y[i] as number), Math.abs(yn[i] as number));
      const r = Math.abs(e) / sc;
      if (r > err) err = r;
    }
    steps++;
    if (err <= 1) {
      y.set(yn);
      k1.set(k7);
      const d = lightDrift(c, y[0] as number, y[1] as number);
      if (d > maxDrift) maxDrift = d;
    }
    h *= err === 0 ? 5 : Math.min(5, Math.max(0.2, 0.9 * Math.pow(err, -0.2)));
  }
  const u = y[0] as number;
  const side: 1 | -1 = u >= 0 ? 1 : -1;
  return { side, psi: (y[2] as number) + asymptoticTail(w, R0 + u * u, L), steps, maxDrift };
}

interface RhsConsts {
  readonly q: (u2: number) => number;
  readonly L: number;
  readonly L2: number;
  readonly A: number;
  readonly n: number;
}

/** e^{−2Φ(r)} = e^{2A r^{−n}}. */
function e2Of(c: RhsConsts, r: number): number {
  return c.A === 0 ? 1 : Math.exp(2 * c.A * Math.pow(r, -c.n));
}

/** Relative violation of the null constraint p² + L²/r² = e^{−2Φ}. */
function lightDrift(c: RhsConsts, u: number, p: number): number {
  const r = R0 + u * u;
  const e2 = e2Of(c, r);
  return Math.abs(p * p + c.L2 / (r * r) - e2) / e2;
}

/** Outward bound (sign(u) = side), beyond rStop and within ~45° of radial: hand over to the tail integral. */
function outwardDone(c: RhsConsts, rStop: number, u: number, p: number): boolean {
  if (u * p <= 0) return false;
  const r = R0 + u * u;
  return r >= rStop && p * p >= TAIL_MIN_COS2 * e2Of(c, r);
}

/** Right-hand side for y = [u, p, φ]. */
function lightRhs(c: RhsConsts, y: Float64Array, out: Float64Array): void {
  const u = y[0] as number;
  const p = y[1] as number;
  const u2 = u * u;
  const r = R0 + u2;
  const sq = Math.sqrt(c.q(u2));
  const sr = Math.sqrt(r);
  let force = c.L2 / (r * r * r);
  if (c.A !== 0) {
    const rn = Math.pow(r, -c.n);
    // Φ = −A r^{−n}: Φ′ = A n r^{−n−1}, e^{−2Φ} = e^{2A r^{−n}}
    force -= Math.exp(2 * c.A * rn) * ((c.A * c.n * rn) / r);
  }
  out[0] = (p * sq) / (2 * sr);
  out[1] = (force * u * sq) / sr;
  out[2] = c.L / (r * r);
}

// ---------------------------------------------------------------------------
// Table over α with refinement towards the critical angle.

/** How a segment's samples are spaced: uniformly, or refined towards its left/right end. */
export type SegmentMode = 'none' | 'left' | 'right';

/**
 * One α-interval [a0, a1] with `count` samples starting at index i0 of the table.
 * For refined segments the distance δ from the critical end is
 *   δ(t) = δmin (δ1/δmin)^{t/T}           for t ≤ T (logarithmic part),
 *   δ(t) = δ1 + (t − T)/(1 − T) (D − δ1)   for t ≥ T (linear part),
 * with t ∈ [0, 1] the sample parameter counted from the critical end and D = a1 − a0;
 * δ1 makes the spacing continuous at t = T.
 */
export interface RaySegment {
  readonly a0: number;
  readonly a1: number;
  readonly i0: number;
  readonly count: number;
  readonly mode: SegmentMode;
  /** True if no ray in this segment reaches infinity (trapped between the barriers). */
  readonly trapped: boolean;
  readonly dMin: number;
  readonly d1: number;
}

export const LOG_FRACTION = 0.5;
/** δmin = D · DMIN_REL: closest sample to the critical angle. */
export const DMIN_REL = 1e-7;

function solveD1(D: number, dMin: number): number {
  // (D − δ1)/(1 − T) = δ1 ln(δ1/δmin)/T  (continuous spacing), by bisection.
  let lo = dMin * 1.0000001;
  let hi = D;
  const g = (d1: number): number => (D - d1) / (1 - LOG_FRACTION) - (d1 * Math.log(d1 / dMin)) / LOG_FRACTION;
  for (let i = 0; i < 200; i++) {
    const mid = 0.5 * (lo + hi);
    if (g(mid) > 0) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/** δ(t) for a refined segment. */
export function deltaOfT(seg: RaySegment, t: number): number {
  const D = seg.a1 - seg.a0;
  if (t <= LOG_FRACTION) return seg.dMin * Math.pow(seg.d1 / seg.dMin, t / LOG_FRACTION);
  return seg.d1 + ((t - LOG_FRACTION) / (1 - LOG_FRACTION)) * (D - seg.d1);
}

/** Inverse of deltaOfT, clamped to [0, 1]. */
export function tOfDelta(seg: RaySegment, delta: number): number {
  const D = seg.a1 - seg.a0;
  let t: number;
  if (delta <= seg.d1) t = (LOG_FRACTION * Math.log(Math.max(delta, seg.dMin) / seg.dMin)) / Math.log(seg.d1 / seg.dMin);
  else t = LOG_FRACTION + ((delta - seg.d1) / (D - seg.d1)) * (1 - LOG_FRACTION);
  return Math.min(1, Math.max(0, t));
}

/** α of the local sample parameter s ∈ [0, 1] (s = 0 at a0, s = 1 at a1). */
export function alphaOfS(seg: RaySegment, s: number): number {
  switch (seg.mode) {
    case 'none':
      return seg.a0 + s * (seg.a1 - seg.a0);
    case 'left':
      return seg.a0 + deltaOfT(seg, s);
    case 'right':
      return seg.a1 - deltaOfT(seg, 1 - s);
  }
}

/** Inverse of alphaOfS. */
export function sOfAlpha(seg: RaySegment, alpha: number): number {
  switch (seg.mode) {
    case 'none':
      return seg.a1 > seg.a0 ? Math.min(1, Math.max(0, (alpha - seg.a0) / (seg.a1 - seg.a0))) : 0;
    case 'left':
      return tOfDelta(seg, alpha - seg.a0);
    case 'right':
      return 1 - tOfDelta(seg, seg.a1 - alpha);
  }
}

function makeSegment(a0: number, a1: number, i0: number, count: number, mode: SegmentMode, trapped: boolean): RaySegment {
  const D = a1 - a0;
  if (mode === 'none' || !(D > 0)) return { a0, a1, i0, count, mode: 'none', trapped, dMin: 0, d1: 0 };
  const dMin = D * DMIN_REL;
  return { a0, a1, i0, count, mode, trapped, dMin, d1: solveD1(D, dMin) };
}

/** Camera, critical angle and segment layout of a table, without the traced samples. */
export interface RayTablePlan {
  /** Camera position (proper distance), signed u and radius. */
  readonly lc: number;
  readonly uc: number;
  readonly rc: number;
  readonly cameraSide: 1 | -1;
  /** Critical angle α_c (radians) and whether the camera is inside the photon sphere. */
  readonly alphaC: number;
  readonly insidePhotonSphere: boolean;
  readonly photonSphereR: number;
  /** Φ at the camera (for the redshift factor e^{−Φ(r_c)}). */
  readonly phiC: number;
  readonly n: number;
  readonly segments: readonly RaySegment[];
}

export interface RayTable extends RayTablePlan {
  /** Asymptotic direction angle per sample (NaN where side = 0). */
  readonly psi: Float64Array;
  /** End side per sample: +1, −1 or 0. */
  readonly side: Int8Array;
  /** Samples whose traced side disagrees with the exact classification (should be 0). */
  readonly mismatches: number;
  readonly maxDrift: number;
  readonly totalSteps: number;
}

export const DEFAULT_RAY_SAMPLES = 4096;
const TRAPPED_SAMPLES = 2;

/** Lay out the α samples for a static camera at proper distance lc (lc ≠ 0). */
export function planRayTable(w: Wormhole, map: RadialMap, lc: number, n = DEFAULT_RAY_SAMPLES): RayTablePlan {
  if (lc === 0) throw new RangeError('camera must not sit exactly at the throat');
  const uc = uOfL(map, lc);
  const rc = R0 + uc * uc;
  const cameraSide: 1 | -1 = lc > 0 ? 1 : -1;
  const rp = photonSphereRadius(w);
  const inside = rc < rp;
  const alphaC = Math.asin(Math.min(1, criticalSine(w, rc)));

  // Segments: [0, α_c] passes the throat (refined towards α_c); then either [α_c, π] turning back
  // (refined towards α_c) or, inside the photon sphere, a trapped band and [π − α_c, π].
  const segments: RaySegment[] = [];
  if (!inside) {
    const half = Math.floor(n / 2);
    segments.push(makeSegment(0, alphaC, 0, half, 'right', false));
    segments.push(makeSegment(alphaC, Math.PI, half, n - half, 'left', false));
  } else {
    const half = Math.floor((n - TRAPPED_SAMPLES) / 2);
    segments.push(makeSegment(0, alphaC, 0, half, 'right', false));
    segments.push(makeSegment(alphaC, Math.PI - alphaC, half, TRAPPED_SAMPLES, 'none', true));
    segments.push(makeSegment(Math.PI - alphaC, Math.PI, half + TRAPPED_SAMPLES, n - half - TRAPPED_SAMPLES, 'left', false));
  }
  return { lc, uc, rc, cameraSide, alphaC, insidePhotonSphere: inside, photonSphereR: rp, phiC: w.phi(rc), n, segments };
}

export interface SampleBlock {
  readonly psi: Float64Array;
  readonly side: Int8Array;
  readonly mismatches: number;
  readonly maxDrift: number;
  readonly totalSteps: number;
}

/** Trace the samples with indices [i0, i1) of a planned table (lets several workers share one table). */
export function traceRaySamples(
  w: Wormhole,
  plan: RayTablePlan,
  i0 = 0,
  i1 = plan.n,
  opts: LightRayOptions = {},
): SampleBlock {
  const psi = new Float64Array(i1 - i0);
  const side = new Int8Array(i1 - i0);
  let mismatches = 0;
  let maxDrift = 0;
  let totalSteps = 0;
  plan.segments.forEach((seg, k) => {
    // Expected end side: the first segment passes the throat, the last stays on the camera's side.
    const expected = seg.trapped ? 0 : k === 0 ? -plan.cameraSide : plan.cameraSide;
    const from = Math.max(seg.i0, i0);
    const to = Math.min(seg.i0 + seg.count, i1);
    for (let i = from; i < to; i++) {
      if (seg.trapped) {
        psi[i - i0] = NaN;
        side[i - i0] = 0;
        continue;
      }
      const s = seg.count > 1 ? (i - seg.i0) / (seg.count - 1) : 0;
      const res = traceLightRay(w, plan.uc, alphaOfS(seg, s), opts);
      psi[i - i0] = res.psi;
      side[i - i0] = res.side;
      totalSteps += res.steps;
      if (res.maxDrift > maxDrift) maxDrift = res.maxDrift;
      if (res.side !== expected) mismatches++;
    }
  });
  return { psi, side, mismatches, maxDrift, totalSteps };
}

/** Build the whole α lookup table for a static camera at proper distance lc (lc ≠ 0). */
export function buildRayTable(
  w: Wormhole,
  map: RadialMap,
  lc: number,
  n = DEFAULT_RAY_SAMPLES,
  opts: LightRayOptions = {},
): RayTable {
  const plan = planRayTable(w, map, lc, n);
  return { ...plan, ...traceRaySamples(w, plan, 0, n, opts) };
}

/** Segment containing α (the shader does the same search). */
export function segmentOf(table: Pick<RayTable, 'segments'>, alpha: number): RaySegment {
  const segs = table.segments;
  for (const seg of segs) if (alpha <= seg.a1) return seg;
  return segs[segs.length - 1] as RaySegment;
}

/**
 * Table lookup at α, as the fragment shader does it: linear interpolation of ψ between the
 * two neighbouring samples of the same segment. Returns side 0 inside a trapped band.
 */
export function lookupRay(
  table: Pick<RayTable, 'segments' | 'psi' | 'side'>,
  alpha: number,
): { side: number; psi: number } {
  const seg = segmentOf(table, alpha);
  if (seg.trapped) return { side: 0, psi: NaN };
  const x = seg.i0 + sOfAlpha(seg, alpha) * (seg.count - 1);
  const i = Math.min(Math.floor(x), seg.i0 + seg.count - 2);
  const f = x - i;
  const s0 = table.side[i] as number;
  const s1 = table.side[i + 1] as number;
  const sd = f < 0.5 ? s0 : s1;
  if (s0 === 0 || s1 === 0) return { side: sd, psi: sd === 0 ? NaN : f < 0.5 ? (table.psi[i] as number) : (table.psi[i + 1] as number) };
  return { side: sd, psi: (1 - f) * (table.psi[i] as number) + f * (table.psi[i + 1] as number) };
}
