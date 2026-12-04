// Brief §5.1 test 2, plus an independent check of p_t.
import { describe, expect, it } from 'vitest';
import {
  R0,
  lateralPressure,
  makeWormhole,
  necAtThroat,
  necRadial,
  radialPressure,
  rho,
  tension,
  type Wormhole,
} from '../../src/physics';
import { randomValidParams } from './helpers';

const families = ['B1', 'B2', 'B3'] as const;

describe('null energy condition at the throat', () => {
  for (const [i, family] of families.entries()) {
    it(`ρ + p_r = (b′(r0) − 1)/(8π r0²) for 20 random valid ${family} wormholes`, () => {
      for (const p of randomValidParams(100 + i, family, 20)) {
        const w = makeWormhole(p);
        const expected = (w.db(R0) - 1) / (8 * Math.PI);
        expect(Math.abs(rho(w, R0) + radialPressure(w, R0) - expected)).toBeLessThan(1e-14);
        expect(Math.abs(necRadial(w, R0) - expected)).toBeLessThan(1e-14);
        expect(necAtThroat(w)).toBeCloseTo(expected, 14);
        expect(expected).toBeLessThan(0);
      }
    });
  }
});

/** 5-point central difference, used only in tests to check analytic formulas. */
function derivative(f: (r: number) => number, r: number, h = 1e-3): number {
  return (-f(r + 2 * h) + 8 * f(r + h) - 8 * f(r - h) + f(r - 2 * h)) / (12 * h);
}

describe('lateral pressure p_t', () => {
  // Morris & Thorne (1988) Box 3: p = (r/2)[(ρ − τ)Φ′ − τ′] − τ (conservation of T^μν).
  // This is an independent route to p_t, using no part of the p_t formula.
  const check = (w: Wormhole): void => {
    for (const r of [1.01, 1.3, 2, 4.5, 12]) {
      const viaConservation =
        (r / 2) * ((rho(w, r) - tension(w, r)) * w.dphi(r) - derivative((x) => tension(w, x), r)) - tension(w, r);
      expect(Math.abs(lateralPressure(w, r) - viaConservation)).toBeLessThan(1e-10);
    }
  };
  for (const [i, family] of families.entries()) {
    it(`matches the conservation law for 10 random valid ${family} wormholes`, () => {
      for (const p of randomValidParams(200 + i, family, 10)) check(makeWormhole(p));
    });
  }
});
