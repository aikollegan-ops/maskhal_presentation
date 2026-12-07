// Flight: aberration, Doppler factor, stations (brief §1.10 point 7).
import { describe, expect, it } from 'vitest';
import {
  aberrationCos, aberrationCosInverse, dopplerFactor, flightProperTime, flightStations, lorentzGamma, stationBracket,
} from '../../src/physics';

describe('aberration and Doppler', () => {
  it('v = 0 changes nothing', () => {
    for (const c of [-1, -0.3, 0, 0.7, 1]) {
      expect(aberrationCos(c, 0)).toBe(c);
      expect(dopplerFactor(c, 0)).toBe(1);
    }
  });

  it('straight ahead and straight behind stay put; the inverse undoes the transformation', () => {
    for (const v of [0.01, 0.5, 0.9]) {
      expect(aberrationCos(1, v)).toBeCloseTo(1, 14);
      expect(aberrationCos(-1, v)).toBeCloseTo(-1, 14);
      for (const c of [-0.9, -0.2, 0.1, 0.6]) expect(aberrationCosInverse(aberrationCos(c, v), v)).toBeCloseTo(c, 13);
    }
  });

  it('a star at right angles in the static frame appears at cos θ′ = v ahead of the traveler', () => {
    for (const v of [0.1, 0.6, 0.9]) expect(aberrationCos(v, v)).toBeCloseTo(0, 14);
  });

  it('Doppler factor: √((1 + v)/(1 − v)) ahead, the inverse behind, 1/γ at right angles in the traveler frame', () => {
    for (const v of [0.1, 0.5, 0.9]) {
      expect(dopplerFactor(1, v)).toBeCloseTo(Math.sqrt((1 + v) / (1 - v)), 12);
      expect(dopplerFactor(-1, v)).toBeCloseTo(Math.sqrt((1 - v) / (1 + v)), 12);
      expect(dopplerFactor(0, v)).toBeCloseTo(1 / lorentzGamma(v), 14);
    }
  });
});

describe('flight stations', () => {
  it('run from +L to −L, symmetric, strictly decreasing, never at the throat, densest there', () => {
    const s = flightStations(10, 160);
    expect(s.length).toBe(160);
    expect(s[0]).toBeCloseTo(10, 12);
    expect(s[159]).toBeCloseTo(-10, 12);
    for (let k = 1; k < s.length; k++) expect(s[k]).toBeLessThan(s[k - 1] as number);
    for (let k = 0; k < s.length; k++) expect(s[k]).toBeCloseTo(-(s[159 - k] as number), 12);
    expect(s.every((x) => x !== 0)).toBe(true);
    const mid = Math.abs((s[79] as number) - (s[80] as number));
    const end = Math.abs((s[0] as number) - (s[1] as number));
    expect(mid).toBeLessThan(end / 10);
  });

  it('bracket finds the two neighbours and the weight', () => {
    const s = [4, 2, 1, -1, -2, -4];
    expect(stationBracket(s, 3)).toEqual({ i: 0, w: 0.5 });
    expect(stationBracket(s, 0)).toEqual({ i: 2, w: 0.5 });
    expect(stationBracket(s, 5)).toEqual({ i: 0, w: 0 });
    expect(stationBracket(s, -9)).toEqual({ i: 4, w: 1 });
  });

  it('proper time grows linearly: 2L/(vγ) for the whole trip', () => {
    expect(flightProperTime(10, -10, 0.5)).toBeCloseTo(20 / (0.5 * lorentzGamma(0.5)), 12);
    expect(flightProperTime(10, 10, 0.5)).toBe(0);
  });
});
