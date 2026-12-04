/**
 * Geodesics in the equatorial plane θ = π/2 (brief §1.7), affine parameter λ.
 *
 * Conserved: E = e^{2Φ} dt/dλ, L = r² dφ/dλ. κ = 1 (massive), 0 (light).
 *   dl/dλ = p
 *   dp/dλ = −E² e^{−2Φ} Φ′(r) (dr/dl) + L² (dr/dl) / r³
 *   dφ/dλ = L / r²
 * Constraint p² = E² e^{−2Φ} − L²/r² − κ sets initial conditions and is monitored.
 *
 * r(l) is needed at every step. Instead of interpolating a table we also carry
 * the signed coordinate u (r = r0 + u², sign(u) = sign(l)) with
 *   du/dλ = p / (dl/du),
 * which is the same geodesic written in the chart u; it gives r and dr/dl exactly
 * from the analytic b(r). This is not an approximation: the system above is
 * integrated unchanged, with r supplied exactly instead of interpolated.
 *
 * Integrator: Dormand–Prince 5(4) with adaptive step size (steps shrink
 * automatically near the throat where the forces vary fastest).
 */
import { R0, type Wormhole } from './families';
import { dldu, drdlOfU, lOfU, uOfL, type RadialMap } from './geometry';

export type Particle = { readonly kind: 'light' } | { readonly kind: 'massive'; readonly v: number };

export interface LaunchSpec {
  /** Start position (proper distance, l > 0 Sida A, l < 0 Sida B). */
  readonly l: number;
  /** Local direction in the static orthonormal frame; n_l > 0 means increasing l. Normalized internally. */
  readonly nl: number;
  readonly nPerp: number;
  readonly particle: Particle;
}

export interface GeodesicState {
  u: number;
  l: number;
  p: number;
  phi: number;
}

export interface Constants {
  readonly E: number;
  readonly L: number;
  readonly kappa: 0 | 1;
}

/** Initial state and constants for a static observer at l looking/launching in (n_l, n_⊥) (brief §1.7). */
export function initialConditions(
  w: Wormhole,
  map: RadialMap,
  spec: LaunchSpec,
): { state: GeodesicState; constants: Constants } {
  const norm = Math.hypot(spec.nl, spec.nPerp);
  const nl = spec.nl / norm;
  const nPerp = spec.nPerp / norm;
  const u = uOfL(map, spec.l);
  const r = R0 + u * u;
  const ePhi = Math.exp(w.phi(r));
  let E: number;
  let speed: number; // magnitude of local spatial momentum per unit "mass"
  let kappa: 0 | 1;
  if (spec.particle.kind === 'light') {
    E = 1;
    speed = 1 / ePhi; // local photon energy e^{−Φ}
    kappa = 0;
  } else {
    const v = spec.particle.v;
    const gamma = 1 / Math.sqrt(1 - v * v);
    E = gamma * ePhi;
    speed = gamma * v;
    kappa = 1;
  }
  return {
    state: { u, l: spec.l, p: speed * nl, phi: 0 },
    constants: { E, L: r * speed * nPerp, kappa },
  };
}

/** Relative violation of the normalization constraint, |p² + L²/r² + κ − E²e^{−2Φ}| / (E² e^{−2Φ}). */
export function constraintDrift(w: Wormhole, s: GeodesicState, c: Constants): number {
  const r = R0 + s.u * s.u;
  const e2 = c.E * c.E * Math.exp(-2 * w.phi(r));
  return Math.abs(s.p * s.p + (c.L * c.L) / (r * r) + c.kappa - e2) / e2;
}

/** Right-hand side for y = [u, l, p, φ]. */
function rhs(w: Wormhole, c: Constants, y: Float64Array, out: Float64Array): void {
  const u = y[0] as number;
  const p = y[2] as number;
  const r = R0 + u * u;
  const drdl = drdlOfU(w, u);
  const e2 = c.E * c.E * Math.exp(-2 * w.phi(r));
  out[0] = p / dldu(w, u);
  out[1] = p;
  out[2] = (-e2 * w.dphi(r) + (c.L * c.L) / (r * r * r)) * drdl;
  out[3] = c.L / (r * r);
}

/**
 * Asymptotic direction angle ψ of the ray in its plane: φ plus the angle of the local
 * momentum measured from "outward" (increasing |l| on the current side) (brief §1.10).
 */
export function directionAngle(s: GeodesicState, c: Constants): number {
  const r = R0 + s.u * s.u;
  const side = s.l >= 0 ? 1 : -1;
  return s.phi + Math.atan2(c.L / r, s.p * side);
}

export type Outcome = 'through' | 'back' | 'orbiting';

export interface GeodesicResult {
  readonly outcome: Outcome;
  /** +1 Sida A, −1 Sida B. */
  readonly startSide: 1 | -1;
  readonly endSide: 1 | -1;
  readonly throatCrossings: number;
  readonly final: GeodesicState;
  readonly constants: Constants;
  /** Asymptotic direction angle at the start and the end (see directionAngle). */
  readonly psiStart: number;
  readonly psiEnd: number;
  /** Largest relative constraint drift seen along the path. */
  readonly maxDrift: number;
  readonly steps: number;
  /** Path samples at every accepted step. */
  readonly path: { readonly lambda: number[]; readonly l: number[]; readonly r: number[]; readonly phi: number[] };
}

export interface IntegrateOptions {
  /** Stop when |l| ≥ lFar and moving outward. */
  readonly lFar: number;
  readonly maxSteps?: number;
  readonly rtol?: number;
  readonly atol?: number;
  /** Upper bound on |Δλ| per step (e.g. to get smooth drawn paths). */
  readonly maxStep?: number;
  /** Record the path (default true). */
  readonly recordPath?: boolean;
}

// Dormand–Prince 5(4) tableau.
const A21 = 1 / 5;
const A31 = 3 / 40, A32 = 9 / 40;
const A41 = 44 / 45, A42 = -56 / 15, A43 = 32 / 9;
const A51 = 19372 / 6561, A52 = -25360 / 2187, A53 = 64448 / 6561, A54 = -212 / 729;
const A61 = 9017 / 3168, A62 = -355 / 33, A63 = 46732 / 5247, A64 = 49 / 176, A65 = -5103 / 18656;
const B1 = 35 / 384, B3 = 500 / 1113, B4 = 125 / 192, B5 = -2187 / 6784, B6 = 11 / 84;
const E1 = 71 / 57600, E3 = -71 / 16695, E4 = 71 / 1920, E5 = -17253 / 339200, E6 = 22 / 525, E7 = -1 / 40;

export function integrateGeodesic(
  w: Wormhole,
  start: GeodesicState,
  c: Constants,
  opts: IntegrateOptions,
): GeodesicResult {
  const maxSteps = opts.maxSteps ?? 100000;
  const rtol = opts.rtol ?? 1e-12;
  const atol = opts.atol ?? 1e-12;
  const maxStep = opts.maxStep ?? Infinity;
  const record = opts.recordPath ?? true;
  const N = 4;
  const y = Float64Array.of(start.u, start.l, start.p, start.phi);
  const k1 = new Float64Array(N), k2 = new Float64Array(N), k3 = new Float64Array(N);
  const k4 = new Float64Array(N), k5 = new Float64Array(N), k6 = new Float64Array(N);
  const k7 = new Float64Array(N), yt = new Float64Array(N), yn = new Float64Array(N);

  const startSide: 1 | -1 = start.l > 0 || (start.l === 0 && start.p >= 0) ? 1 : -1;
  const path = { lambda: [] as number[], l: [] as number[], r: [] as number[], phi: [] as number[] };
  const push = (lam: number): void => {
    if (!record) return;
    path.lambda.push(lam);
    path.l.push(y[1] as number);
    path.r.push(R0 + (y[0] as number) ** 2);
    path.phi.push(y[3] as number);
  };
  const stateOf = (): GeodesicState => ({ u: y[0] as number, l: y[1] as number, p: y[2] as number, phi: y[3] as number });

  let lambda = 0;
  let h = Math.min(1e-2, maxStep);
  let steps = 0;
  let crossings = 0;
  let maxDrift = constraintDrift(w, start, c);
  let escaped = false;
  push(lambda);
  rhs(w, c, y, k1);

  while (steps < maxSteps) {
    const l0 = y[1] as number;
    if (Math.abs(l0) >= opts.lFar && (y[2] as number) * l0 > 0) {
      escaped = true;
      break;
    }
    for (let i = 0; i < N; i++) yt[i] = (y[i] as number) + h * A21 * (k1[i] as number);
    rhs(w, c, yt, k2);
    for (let i = 0; i < N; i++) yt[i] = (y[i] as number) + h * (A31 * (k1[i] as number) + A32 * (k2[i] as number));
    rhs(w, c, yt, k3);
    for (let i = 0; i < N; i++)
      yt[i] = (y[i] as number) + h * (A41 * (k1[i] as number) + A42 * (k2[i] as number) + A43 * (k3[i] as number));
    rhs(w, c, yt, k4);
    for (let i = 0; i < N; i++)
      yt[i] =
        (y[i] as number) +
        h * (A51 * (k1[i] as number) + A52 * (k2[i] as number) + A53 * (k3[i] as number) + A54 * (k4[i] as number));
    rhs(w, c, yt, k5);
    for (let i = 0; i < N; i++)
      yt[i] =
        (y[i] as number) +
        h *
          (A61 * (k1[i] as number) +
            A62 * (k2[i] as number) +
            A63 * (k3[i] as number) +
            A64 * (k4[i] as number) +
            A65 * (k5[i] as number));
    rhs(w, c, yt, k6);
    for (let i = 0; i < N; i++)
      yn[i] =
        (y[i] as number) +
        h *
          (B1 * (k1[i] as number) +
            B3 * (k3[i] as number) +
            B4 * (k4[i] as number) +
            B5 * (k5[i] as number) +
            B6 * (k6[i] as number));
    rhs(w, c, yn, k7);
    let err = 0;
    for (let i = 0; i < N; i++) {
      const e =
        h *
        (E1 * (k1[i] as number) +
          E3 * (k3[i] as number) +
          E4 * (k4[i] as number) +
          E5 * (k5[i] as number) +
          E6 * (k6[i] as number) +
          E7 * (k7[i] as number));
      const sc = atol + rtol * Math.max(Math.abs(y[i] as number), Math.abs(yn[i] as number));
      err = Math.max(err, Math.abs(e) / sc);
    }
    steps++;
    if (err <= 1) {
      const before = y[1] as number;
      y.set(yn);
      k1.set(k7);
      lambda += h;
      const after = y[1] as number;
      if (before * after < 0 || (before !== 0 && after === 0)) crossings++;
      maxDrift = Math.max(maxDrift, constraintDrift(w, stateOf(), c));
      push(lambda);
    }
    const factor = err === 0 ? 5 : Math.min(5, Math.max(0.2, 0.9 * Math.pow(err, -0.2)));
    h = Math.min(h * factor, maxStep);
  }

  const final = stateOf();
  const endSide: 1 | -1 = final.l >= 0 ? 1 : -1;
  const outcome: Outcome = !escaped ? 'orbiting' : endSide !== startSide ? 'through' : 'back';
  return {
    outcome,
    startSide,
    endSide,
    throatCrossings: crossings,
    final,
    constants: c,
    psiStart: directionAngle(start, c),
    psiEnd: directionAngle(final, c),
    maxDrift,
    steps,
    path,
  };
}

/** Launch from a static observer and integrate (convenience wrapper). */
export function traceGeodesic(
  w: Wormhole,
  map: RadialMap,
  spec: LaunchSpec,
  opts: IntegrateOptions,
): GeodesicResult {
  const { state, constants } = initialConditions(w, map, spec);
  return integrateGeodesic(w, state, constants, opts);
}

/** Re-derive l for a state's u (for checks: l carried by the ODE should match l(u)). */
export function lFromU(map: RadialMap, s: GeodesicState): number {
  return lOfU(map, s.u);
}
