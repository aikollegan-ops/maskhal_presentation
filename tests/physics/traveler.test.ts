// Brief §5.1 test 7, plus trip times.
import { describe, expect, it } from 'vitest';
import {
  PRESETS,
  R0,
  buildRadialMap,
  lateralTidal,
  lorentzGamma,
  makeWormhole,
  radialTidal,
  travelerAcceleration,
  tripTimes,
  type WormholeParams,
} from '../../src/physics';
import { randomValidParams } from './helpers';

describe('traveler with Φ = 0', () => {
  const params: WormholeParams[] = [
    PRESETS.ellis,
    PRESETS.positiveThroatDensity,
    { shape: { family: 'B2', M: 0.3, gamma: 2 }, redshift: { A: 0, n: 1 } },
  ];
  it('radial tidal acceleration and traveler acceleration are exactly zero', () => {
    for (const p of params) {
      const w = makeWormhole(p);
      for (const r of [1, 1.2, 3, 10, 150]) {
        for (const v of [0.001, 0.1, 0.9]) {
          expect(travelerAcceleration(w, r, v)).toBe(0);
        }
        expect(radialTidal(w, r)).toBe(0);
      }
    }
  });

  it('lateral tidal acceleration at the Ellis throat, v = 0.1, matches the hand value', () => {
    // b(r0) = r0, b′(r0) = −1, Φ′ = 0:
    // |γ²/(2r0²)·v²·(b′ − b/r)| = (1/0.99)/2 · 0.01 · 2 = 0.01/0.99 (units 1/r0²).
    const w = makeWormhole(PRESETS.ellis);
    expect(lateralTidal(w, R0, 0.1)).toBeCloseTo(0.01 / 0.99, 15);
  });
});

describe('traveler acceleration and tides with Φ ≠ 0', () => {
  it('acceleration equals √(1 − b/r) e^{−Φ} |d(γe^Φ)/dr| (M&T Eq. 43) by numerical differentiation', () => {
    for (const p of randomValidParams(7, 'B2', 5)) {
      const w = makeWormhole(p);
      const v = 0.4;
      for (const r of [1.05, 2, 6]) {
        const f = (x: number): number => lorentzGamma(v) * Math.exp(w.phi(x));
        const h = 1e-4;
        const df = (f(r + h) - f(r - h)) / (2 * h);
        const ref = Math.sqrt(1 - w.b(r) / r) * Math.exp(-w.phi(r)) * Math.abs(df);
        expect(Math.abs(travelerAcceleration(w, r, v) - ref)).toBeLessThan(1e-8);
      }
    }
  });

  it('radial tidal form without (r − b) in the denominator equals M&T Eq. (47a)', () => {
    for (const p of randomValidParams(8, 'B3', 5)) {
      const w = makeWormhole(p);
      for (const r of [1.1, 2.5, 9]) {
        const b = w.b(r);
        const p1 = w.dphi(r);
        const mt = Math.abs((1 - b / r) * (-w.ddphi(r) + ((w.db(r) * r - b) / (2 * r * (r - b))) * p1 - p1 * p1));
        expect(Math.abs(radialTidal(w, r) - mt)).toBeLessThan(1e-14);
      }
    }
  });
});

describe('trip times', () => {
  it('Ellis (Φ = 0): Δt = 2L/v and Δτ = 2L/(vγ)', () => {
    const w = makeWormhole(PRESETS.ellis);
    const map = buildRadialMap(w, 200);
    const { properTime, coordinateTime } = tripTimes(w, map, 100, 0.5);
    expect(coordinateTime).toBeCloseTo(400, 8);
    expect(properTime).toBeCloseTo(400 / lorentzGamma(0.5), 12);
  });
});
