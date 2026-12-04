/** Numerical quadrature helpers (pure, no DOM). */

// 8-point Gauss–Legendre nodes and weights on [−1, 1].
const GL8_X = [
  -0.9602898564975363, -0.7966664774136267, -0.525532409916329, -0.1834346424956498,
  0.1834346424956498, 0.525532409916329, 0.7966664774136267, 0.9602898564975363,
];
const GL8_W = [
  0.1012285362903763, 0.2223810344533745, 0.3137066458778873, 0.362683783378362,
  0.362683783378362, 0.3137066458778873, 0.2223810344533745, 0.1012285362903763,
];

/** 8-point Gauss–Legendre integral of f over [a, b]. Exact for polynomials of degree ≤ 15. */
export function gaussLegendre8(f: (x: number) => number, a: number, b: number): number {
  const h = 0.5 * (b - a);
  const m = 0.5 * (a + b);
  let s = 0;
  for (let i = 0; i < 8; i++) {
    s += (GL8_W[i] as number) * f(m + h * (GL8_X[i] as number));
  }
  return s * h;
}

/**
 * Composite 8-point Gauss–Legendre over [a, b] split into `segments` pieces.
 * With `log: true` the split points are spaced geometrically (requires 0 < a < b),
 * which suits integrands that vary on the scale of x itself.
 */
export function integrate(
  f: (x: number) => number,
  a: number,
  b: number,
  segments = 64,
  log = false,
): number {
  let s = 0;
  let x0 = a;
  for (let k = 1; k <= segments; k++) {
    const x1 = k === segments ? b : log ? a * Math.pow(b / a, k / segments) : a + ((b - a) * k) / segments;
    s += gaussLegendre8(f, x0, x1);
    x0 = x1;
  }
  return s;
}
