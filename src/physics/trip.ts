/**
 * The whole trip of Morris & Thorne's traveler (brief §1.9, §2.2.7–2.2.8):
 * acceleration and tidal profiles along l ∈ [−L, L], their maxima in units of
 * Earth gravity, the survival verdict, and a simple search for one parameter
 * change that makes the trip survivable.
 *
 * Every quantity along the trip is a function of r alone (and of v), and the
 * trip passes every r ∈ [r0, r(L)] once on each side, so maxima are taken over
 * u ∈ [0, u(L)] with r = r0 + u².
 */
import { PARAM_RANGES, R0, makeWormhole, type Wormhole, type WormholeParams } from './families';
import { buildRadialMap, lOfU, uOfL, type RadialMap } from './geometry';
import { lateralTidal, radialTidal, travelerAcceleration } from './traveler';
import { BODY_LENGTH, C, G_EARTH, accelerationToSI, bodyTidalToSI } from './units';
import { checkWormhole } from './validity';

/** Traveler speed range (fraction of c) and trip half-length range (units of r0), brief §2.2.7 and §7. */
export const TRIP_RANGES = {
  v: { min: 0.001, max: 0.9, default: 0.01 },
  L: { min: 2, max: 200, default: 10 },
} as const;

/** Verdict thresholds in units of g⊕ (brief §2.2.8). */
export const COMFORT_LIMIT_G = 1;
export const SURVIVAL_LIMIT_G = 10;

export type Effect = 'accel' | 'radial' | 'lateral';
export const EFFECTS: readonly Effect[] = ['accel', 'radial', 'lateral'];

/** Accelerations at radius r in geometrized units: accel in 1/r0, tidal per unit body length in 1/r0². */
export function effectsAt(w: Wormhole, r: number, v: number): Record<Effect, number> {
  return { accel: travelerAcceleration(w, r, v), radial: radialTidal(w, r), lateral: lateralTidal(w, r, v) };
}

/** Geometrized value → m/s² → units of g⊕ (tidal values across the body length ξ = 2 m). */
export function effectToG(effect: Effect, geo: number, r0Meters: number): number {
  const si = effect === 'accel' ? accelerationToSI(geo, r0Meters) : bodyTidalToSI(geo, r0Meters, BODY_LENGTH);
  return si / G_EARTH;
}

export interface TripProfile {
  /** Proper distance l, increasing from −L to +L. */
  readonly l: Float64Array;
  readonly r: Float64Array;
  /** Geometrized values (see effectsAt). */
  readonly accel: Float64Array;
  readonly radial: Float64Array;
  readonly lateral: Float64Array;
}

/**
 * Samples along l ∈ [−L, L] for plotting, denser near the throat:
 * l_k = L sinh(c s_k)/sinh(c), s_k uniform in [−1, 1].
 */
export function tripProfile(w: Wormhole, map: RadialMap, L: number, v: number, n = 481): TripProfile {
  const c = Math.asinh(L / 0.25);
  const l = new Float64Array(n);
  const r = new Float64Array(n);
  const accel = new Float64Array(n);
  const radial = new Float64Array(n);
  const lateral = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const s = -1 + (2 * k) / (n - 1);
    const lk = (L * Math.sinh(c * s)) / Math.sinh(c);
    const u = uOfL(map, lk);
    const rk = R0 + u * u;
    const e = effectsAt(w, rk, v);
    l[k] = lk;
    r[k] = rk;
    accel[k] = e.accel;
    radial[k] = e.radial;
    lateral[k] = e.lateral;
  }
  return { l, r, accel, radial, lateral };
}

export interface EffectMax {
  /** Largest value over the trip, geometrized units. */
  readonly geo: number;
  /** The same in units of g⊕. */
  readonly g: number;
  /** |l| where it occurs (the trip passes it on both sides unless it is 0). */
  readonly absL: number;
}

export interface TripMaxima {
  readonly accel: EffectMax;
  readonly radial: EffectMax;
  readonly lateral: EffectMax;
  /** The largest of the three, in g⊕. */
  readonly worst: Effect;
  readonly worstG: number;
}

/** Largest f(u) on [0, uMax]: dense scan (graded towards the throat) plus golden-section refinement. */
function maxOnInterval(f: (u: number) => number, uMax: number): { u: number; value: number } {
  const N = 400;
  let bestK = 0;
  let best = -Infinity;
  const at = (k: number): number => uMax * (k / N) * (k / N);
  for (let k = 0; k <= N; k++) {
    const val = f(at(k));
    if (val > best) {
      best = val;
      bestK = k;
    }
  }
  let a = at(Math.max(0, bestK - 1));
  let b = at(Math.min(N, bestK + 1));
  const phi = (Math.sqrt(5) - 1) / 2;
  let x1 = b - phi * (b - a);
  let x2 = a + phi * (b - a);
  let f1 = f(x1);
  let f2 = f(x2);
  for (let it = 0; it < 60 && b - a > 1e-13 * Math.max(1, uMax); it++) {
    if (f1 > f2) {
      b = x2; x2 = x1; f2 = f1; x1 = b - phi * (b - a); f1 = f(x1);
    } else {
      a = x1; x1 = x2; f1 = f2; x2 = a + phi * (b - a); f2 = f(x2);
    }
  }
  const um = 0.5 * (a + b);
  const fm = f(um);
  return fm >= best ? { u: um, value: fm } : { u: at(bestK), value: best };
}

/** Maxima of the three effects over the trip l = +L → −L, in geometrized units and in g⊕. */
export function tripMaxima(w: Wormhole, map: RadialMap, L: number, v: number, r0Meters: number): TripMaxima {
  const uL = Math.abs(uOfL(map, L));
  const one = (effect: Effect): EffectMax => {
    const m = maxOnInterval((u) => effectsAt(w, R0 + u * u, v)[effect], uL);
    const geo = Math.max(0, m.value);
    return { geo, g: effectToG(effect, geo, r0Meters), absL: geo > 0 ? lOfU(map, m.u) : 0 };
  };
  const accel = one('accel');
  const radial = one('radial');
  const lateral = one('lateral');
  const all: Record<Effect, EffectMax> = { accel, radial, lateral };
  let worst: Effect = 'accel';
  for (const e of EFFECTS) if (all[e].g > all[worst].g) worst = e;
  return { accel, radial, lateral, worst, worstG: all[worst].g };
}

export type Verdict = 'survive' | 'uncomfortable' | 'torn';

/** ≤ 1 g: "Du överlever"; 1–10 g: "Obekvämt men överlevbart"; > 10 g: "Du slits isär" (brief §2.2.8). */
export function verdictFor(maxG: number): Verdict {
  if (maxG <= COMFORT_LIMIT_G) return 'survive';
  if (maxG <= SURVIVAL_LIMIT_G) return 'uncomfortable';
  return 'torn';
}

export type ParamKey = 'gamma' | 'M' | 'a' | 'A' | 'n';

export type Suggestion =
  | { readonly kind: 'none' }
  | { readonly kind: 'v'; readonly v: number; readonly maxG: number }
  | { readonly kind: 'param'; readonly param: ParamKey; readonly value: number; readonly params: WormholeParams; readonly maxG: number }
  | { readonly kind: 'r0'; readonly r0Meters: number; readonly maxG: number }
  | { readonly kind: 'impossible' };

export interface TripSetup {
  readonly params: WormholeParams;
  readonly L: number;
  readonly v: number;
  readonly r0Meters: number;
  /** Upper end of the r0 slider, metres. */
  readonly r0MaxMeters: number;
}

/** The current family's parameters plus the redshift parameters, with their slider ranges. */
function paramAxes(p: WormholeParams): { key: ParamKey; min: number; max: number; value: number; with: (x: number) => WormholeParams }[] {
  const s = p.shape;
  const rs = PARAM_RANGES.redshift;
  const out: { key: ParamKey; min: number; max: number; value: number; with: (x: number) => WormholeParams }[] = [];
  switch (s.family) {
    case 'B1':
      out.push({ key: 'gamma', ...PARAM_RANGES.B1.gamma, value: s.gamma, with: (x) => ({ ...p, shape: { family: 'B1', gamma: x } }) });
      break;
    case 'B2':
      out.push({ key: 'M', ...PARAM_RANGES.B2.M, value: s.M, with: (x) => ({ ...p, shape: { ...s, M: x } }) });
      out.push({ key: 'gamma', ...PARAM_RANGES.B2.gamma, value: s.gamma, with: (x) => ({ ...p, shape: { ...s, gamma: x } }) });
      break;
    case 'B3':
      out.push({ key: 'a', ...PARAM_RANGES.B3.a, value: s.a, with: (x) => ({ ...p, shape: { family: 'B3', a: x } }) });
      break;
  }
  out.push({ key: 'A', ...rs.A, value: p.redshift.A, with: (x) => ({ ...p, redshift: { ...p.redshift, A: x } }) });
  out.push({ key: 'n', ...rs.n, value: p.redshift.n, with: (x) => ({ ...p, redshift: { ...p.redshift, n: x } }) });
  return out;
}

/** Round x up to two significant digits. */
function ceil2(x: number): number {
  const e = Math.pow(10, Math.floor(Math.log10(x)) - 1);
  return Math.ceil(x / e - 1e-9) * e;
}

/**
 * One parameter change that brings every effect to ≤ 1 g⊕, by a simple search in this order:
 * 1. the speed v (log grid over its range; the change closest to the current v in log v),
 * 2. one of the wormhole's parameters (grid over each slider range, only valid wormholes;
 *    the smallest change relative to the slider range),
 * 3. the throat radius r0 (closed form, since tidal ∝ 1/r0² and acceleration ∝ 1/r0 at fixed L/r0).
 * Every candidate is checked with the same exact maxima as the verdict.
 */
export function suggestChange(setup: TripSetup, steps = 60): Suggestion {
  const { params, L, v, r0Meters } = setup;
  const w = makeWormhole(params);
  const map = buildRadialMap(w, L * 1.01 + 0.1);
  const now = tripMaxima(w, map, L, v, r0Meters);
  if (now.worstG <= COMFORT_LIMIT_G) return { kind: 'none' };

  // 1. Speed.
  {
    const lo = Math.log(TRIP_RANGES.v.min);
    const hi = Math.log(TRIP_RANGES.v.max);
    let best: { v: number; maxG: number; d: number } | null = null;
    for (let k = 0; k <= 3 * steps; k++) {
      const vk = Math.exp(lo + ((hi - lo) * k) / (3 * steps));
      const m = tripMaxima(w, map, L, vk, r0Meters);
      if (m.worstG <= COMFORT_LIMIT_G) {
        const d = Math.abs(Math.log(vk) - Math.log(v));
        if (!best || d < best.d) best = { v: vk, maxG: m.worstG, d };
      }
    }
    if (best) return { kind: 'v', v: best.v, maxG: best.maxG };
  }

  // 2. One wormhole parameter.
  {
    let best: { param: ParamKey; value: number; params: WormholeParams; maxG: number; d: number } | null = null;
    for (const ax of paramAxes(params)) {
      for (let k = 0; k <= steps; k++) {
        const x = ax.min + ((ax.max - ax.min) * k) / steps;
        const d = Math.abs(x - ax.value) / (ax.max - ax.min);
        if (best && d >= best.d) continue;
        const cand = ax.with(x);
        if (!checkWormhole(cand).valid) continue;
        const wc = makeWormhole(cand);
        const mc = buildRadialMap(wc, L * 1.01 + 0.1);
        const m = tripMaxima(wc, mc, L, v, r0Meters);
        if (m.worstG <= COMFORT_LIMIT_G) best = { param: ax.key, value: x, params: cand, maxG: m.worstG, d };
      }
    }
    if (best) return { kind: 'param', param: best.param, value: best.value, params: best.params, maxG: best.maxG };
  }

  // 3. Throat radius: a_SI = a_geo c²/r0, Δa_SI = t_geo c² ξ / r0².
  {
    const g = G_EARTH * COMFORT_LIMIT_G;
    const need = Math.max(
      (now.accel.geo * C * C) / g,
      Math.sqrt((Math.max(now.radial.geo, now.lateral.geo) * C * C * BODY_LENGTH) / g),
    );
    const r0New = ceil2(need);
    if (r0New > r0Meters && r0New <= setup.r0MaxMeters) {
      const m = tripMaxima(w, map, L, v, r0New);
      return { kind: 'r0', r0Meters: r0New, maxG: m.worstG };
    }
  }
  return { kind: 'impossible' };
}
