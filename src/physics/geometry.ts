/**
 * Spatial geometry of the wormhole (brief §1.6): proper radial distance l(r),
 * embedding surface z(r), and tables r(l) used by later modules.
 *
 * Both l(r) = ∫ dr/√(1 − b/r) and z(r) = ∫ dr/√(r/b − 1) have integrands that
 * diverge as 1/√(r − r0) at the throat. With the substitution r = r0 + u²
 * (dr = 2u du) they become finite and smooth:
 *   dl/du = 2 √r / √q,    dz/du = 2 √(b / q),    q = (r − b)/u²  (Wormhole.q)
 * and are integrated with composite 8-point Gauss–Legendre in u.
 *
 * Side convention: l > 0 is "Sida A", l < 0 is "Sida B". We also use a signed
 * u with sign(u) = sign(l), so r = r0 + u² and l(u) is smooth and odd.
 */
import { R0, type Wormhole } from './families';
import { gaussLegendre8 } from './quadrature';

/** dl/du for u ≥ 0 (even in u). */
export function dldu(w: Wormhole, u: number): number {
  const u2 = u * u;
  return (2 * Math.sqrt(R0 + u2)) / Math.sqrt(w.q(u2));
}

/** dz/du for u ≥ 0 where b ≥ 0; NaN where b < 0 (no Euclidean embedding). */
export function dzdu(w: Wormhole, u: number): number {
  const u2 = u * u;
  const b = w.b(R0 + u2);
  return b >= 0 ? 2 * Math.sqrt(b / w.q(u2)) : NaN;
}

/** dr/dl = sign(l) √(1 − b/r), written as u √q / √r (no cancellation near the throat). */
export function drdlOfU(w: Wormhole, u: number): number {
  const u2 = u * u;
  return (u * Math.sqrt(w.q(u2))) / Math.sqrt(R0 + u2);
}

/** d²r/dl² = (b − b′r)/(2r²) (same on both sides). */
export function d2rdl2(w: Wormhole, r: number): number {
  return (w.b(r) - w.db(r) * r) / (2 * r * r);
}

/**
 * dz/dl = √(b/r) for the signed embedding height z(l) = sign(l)·z(r)
 * (z(l) is odd, so its derivative is even and positive). NaN where b < 0.
 */
export function dzdlOfU(w: Wormhole, u: number): number {
  const r = R0 + u * u;
  const b = w.b(r);
  return b >= 0 ? Math.sqrt(b / r) : NaN;
}

/**
 * Cumulative integrals l(u) and z(u) on a graded grid of u ≥ 0 (one side).
 * Exact up to Gauss–Legendre error on each segment (~1e−14 relative).
 */
export interface RadialMap {
  readonly wormhole: Wormhole;
  /** Grid nodes u_i ≥ 0, u_0 = 0. */
  readonly u: Float64Array;
  /** l(u_i) ≥ 0. */
  readonly l: Float64Array;
  /** z(u_i) ≥ 0, NaN beyond the embedding limit. */
  readonly z: Float64Array;
  /** Largest l on the grid. */
  readonly lMax: number;
  /** u where b = 0 (embedding ends), or Infinity. */
  readonly uEmbedLimit: number;
}

const FIRST_STEP = 2e-3;
const STEP_GROWTH = 1.04;
const U_CAP = 1e4; // r up to 1e8 r0: a safety cap for pathological inputs

export function buildRadialMap(w: Wormhole, lMax: number, embeddingLimitR = Infinity): RadialMap {
  const uEmbedLimit = Number.isFinite(embeddingLimitR) ? Math.sqrt(embeddingLimitR - R0) : Infinity;
  const us: number[] = [0];
  const ls: number[] = [0];
  const zs: number[] = [0];
  const fl = (u: number): number => dldu(w, u);
  const fz = (u: number): number => dzdu(w, u);
  let u0 = 0;
  let h = FIRST_STEP;
  let l = 0;
  let z = 0;
  while (l < lMax && u0 < U_CAP) {
    let u1 = u0 + h;
    // Put a node exactly at the embedding limit.
    if (u0 < uEmbedLimit && u1 > uEmbedLimit) u1 = uEmbedLimit;
    l += gaussLegendre8(fl, u0, u1);
    z = u1 <= uEmbedLimit ? z + gaussLegendre8(fz, u0, u1) : NaN;
    us.push(u1);
    ls.push(l);
    zs.push(z);
    u0 = u1;
    h *= STEP_GROWTH;
  }
  return {
    wormhole: w,
    u: Float64Array.from(us),
    l: Float64Array.from(ls),
    z: Float64Array.from(zs),
    lMax: l,
    uEmbedLimit,
  };
}

function at(a: Float64Array, i: number): number {
  return a[i] as number;
}

/** Largest i with arr[i] ≤ x (arr increasing), clamped to [0, n − 2]. */
function segmentIndex(arr: Float64Array, x: number): number {
  let lo = 0;
  let hi = arr.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (at(arr, mid) <= x) lo = mid;
    else hi = mid;
  }
  return Math.min(lo, arr.length - 2);
}

function assertInRange(map: RadialMap, au: number): void {
  const uLast = at(map.u, map.u.length - 1);
  if (au > uLast) throw new RangeError(`u = ${au} exceeds table range ${uLast}`);
}

/** l at |u| (≥ 0), exact by integrating from the nearest lower node. */
function lOfAbsU(map: RadialMap, au: number): number {
  assertInRange(map, au);
  const i = segmentIndex(map.u, au);
  const ui = at(map.u, i);
  return at(map.l, i) + (au > ui ? gaussLegendre8((x) => dldu(map.wormhole, x), ui, au) : 0);
}

/** Signed proper distance l for signed u (sign = side). */
export function lOfU(map: RadialMap, u: number): number {
  return Math.sign(u) * lOfAbsU(map, Math.abs(u));
}

/** Proper distance from the throat for radius r ≥ r0 (non-negative; choose the side's sign yourself). */
export function lOfR(map: RadialMap, r: number): number {
  return lOfAbsU(map, Math.sqrt(Math.max(0, r - R0)));
}

/** Embedding height z for radius r (≥ 0), NaN beyond the embedding limit. */
export function zOfR(map: RadialMap, r: number): number {
  const au = Math.sqrt(Math.max(0, r - R0));
  if (au > map.uEmbedLimit) return NaN;
  assertInRange(map, au);
  const i = segmentIndex(map.u, au);
  const ui = at(map.u, i);
  return at(map.z, i) + (au > ui ? gaussLegendre8((x) => dzdu(map.wormhole, x), ui, au) : 0);
}

/**
 * Signed u for signed l, by safeguarded Newton iteration on the exact l(u).
 * |l| must not exceed map.lMax.
 */
export function uOfL(map: RadialMap, l: number): number {
  const target = Math.abs(l);
  if (target === 0) return 0;
  if (target > map.lMax) throw new RangeError(`|l| = ${target} exceeds table range ${map.lMax}`);
  const i = segmentIndex(map.l, target);
  let lo = at(map.u, i);
  let hi = at(map.u, i + 1);
  const l0 = at(map.l, i);
  const l1 = at(map.l, i + 1);
  let u = lo + ((target - l0) / (l1 - l0)) * (hi - lo);
  for (let it = 0; it < 60; it++) {
    const f = lOfAbsU(map, u) - target;
    if (f > 0) hi = u;
    else lo = u;
    let next = u - f / dldu(map.wormhole, u);
    if (!(next > lo && next < hi)) next = 0.5 * (lo + hi);
    if (Math.abs(next - u) <= 1e-15 * Math.max(1, u)) {
      u = next;
      break;
    }
    u = next;
  }
  return Math.sign(l) * u;
}

/** Table on a symmetric l grid, denser near the throat (brief §1.6). */
export interface GeometryTable {
  readonly n: number;
  readonly lMax: number;
  readonly l: Float64Array;
  /** Signed u (sign = side). */
  readonly u: Float64Array;
  readonly r: Float64Array;
  readonly drdl: Float64Array;
  /** d²r/dl² (exact), for Hermite interpolation of dr/dl. */
  readonly d2rdl2: Float64Array;
  /** Embedding height, signed like l; NaN where no embedding exists. */
  readonly z: Float64Array;
  readonly dzdl: Float64Array;
  /** Largest |l| where the embedding exists (Infinity if everywhere). */
  readonly lEmbedLimit: number;
  readonly map: RadialMap;
}

export const DEFAULT_L_MAX = 200;
export const DEFAULT_TABLE_POINTS = 4097;

/**
 * Build the l-grid table. Grid: l_k = sinh(c s_k) with s_k uniform in [−1, 1] and
 * c = asinh(lMax), so spacing is ≈ c·2/(n−1) r0 at the throat and grows outward.
 */
export function buildGeometryTable(
  w: Wormhole,
  lMax = DEFAULT_L_MAX,
  n = DEFAULT_TABLE_POINTS,
  embeddingLimitR = Infinity,
): GeometryTable {
  const map = buildRadialMap(w, lMax * 1.001, embeddingLimitR);
  const c = Math.asinh(lMax);
  const l = new Float64Array(n);
  const u = new Float64Array(n);
  const r = new Float64Array(n);
  const drdl = new Float64Array(n);
  const dd = new Float64Array(n);
  const z = new Float64Array(n);
  const dzdl = new Float64Array(n);
  const half = (n - 1) / 2;
  for (let k = 0; k < n; k++) {
    const s = (k - half) / half;
    const lk = k === 0 ? -lMax : k === n - 1 ? lMax : Math.sinh(c * s);
    const uk = uOfL(map, lk);
    const rk = R0 + uk * uk;
    l[k] = lk;
    u[k] = uk;
    r[k] = rk;
    drdl[k] = drdlOfU(w, uk);
    dd[k] = d2rdl2(w, rk);
    z[k] = Math.sign(lk) * zOfR(map, rk);
    dzdl[k] = dzdlOfU(w, uk);
  }
  const lEmbedLimit = Number.isFinite(map.uEmbedLimit) ? lOfU(map, map.uEmbedLimit) : Infinity;
  return { n, lMax, l, u, r, drdl, d2rdl2: dd, z, dzdl, lEmbedLimit, map };
}

/** Cubic Hermite interpolation of values y with exact derivatives dy on the table's l grid. */
export function hermiteAtL(t: GeometryTable, y: Float64Array, dy: Float64Array, l: number): number {
  const i = segmentIndex(t.l, Math.min(Math.max(l, -t.lMax), t.lMax));
  const x0 = at(t.l, i);
  const h = at(t.l, i + 1) - x0;
  const s = (l - x0) / h;
  const s2 = s * s;
  const s3 = s2 * s;
  return (
    (2 * s3 - 3 * s2 + 1) * at(y, i) +
    (s3 - 2 * s2 + s) * h * at(dy, i) +
    (-2 * s3 + 3 * s2) * at(y, i + 1) +
    (s3 - s2) * h * at(dy, i + 1)
  );
}

/** r(l) by cubic Hermite interpolation of the table. */
export function rAtL(t: GeometryTable, l: number): number {
  return hermiteAtL(t, t.r, t.drdl, l);
}

/** dr/dl by cubic Hermite interpolation of the table. */
export function drdlAtL(t: GeometryTable, l: number): number {
  return hermiteAtL(t, t.drdl, t.d2rdl2, l);
}

/** Embedding height z(l) by cubic Hermite interpolation (NaN beyond the embedding limit). */
export function zAtL(t: GeometryTable, l: number): number {
  if (Math.abs(l) > t.lEmbedLimit) return NaN;
  const z = hermiteAtL(t, t.z, t.dzdl, l);
  // In the segment that straddles the embedding limit the outer node is NaN:
  // evaluate the exact integral there instead.
  return Number.isNaN(z) ? Math.sign(l) * zOfR(t.map, rAtL(t, l)) : z;
}
