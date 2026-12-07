// Trip profile, maxima, verdict and the survivability search (brief §2.2.7–2.2.8).
import { describe, expect, it } from 'vitest';
import {
  BODY_LENGTH, C, G_EARTH, PRESETS, R0, buildRadialMap, effectsAt, lorentzGamma, makeWormhole,
  suggestChange, tripMaxima, tripProfile, verdictFor, type TripSetup, type WormholeParams,
} from '../../src/physics';
import { randomValidParams } from './helpers';

const R0_MAX = 1e7;

function maxG(p: WormholeParams, L: number, v: number, r0: number): number {
  const w = makeWormhole(p);
  return tripMaxima(w, buildRadialMap(w, L * 1.01 + 0.1), L, v, r0).worstG;
}

describe('trip maxima', () => {
  it('Ellis (Φ = 0): only the lateral tide is non-zero, largest at the throat: γ²v² per unit length', () => {
    const w = makeWormhole(PRESETS.ellis);
    const map = buildRadialMap(w, 30);
    const v = 0.1;
    const m = tripMaxima(w, map, 20, v, 1000);
    expect(m.accel.geo).toBe(0);
    expect(m.radial.geo).toBe(0);
    const g2v2 = lorentzGamma(v) ** 2 * v * v;
    expect(m.lateral.geo).toBeCloseTo(g2v2, 14);
    expect(m.lateral.absL).toBeLessThan(1e-6);
    expect(m.worst).toBe('lateral');
    expect(m.lateral.g).toBeCloseTo((g2v2 * C * C * BODY_LENGTH) / (1000 * 1000 * G_EARTH), 3);
  });

  it('maxima bound every sample of the plotted profile, and the profile is symmetric in l', () => {
    for (const p of [PRESETS.mtWithMass, ...randomValidParams(31, 'B2', 3), ...randomValidParams(32, 'B3', 3)]) {
      const w = makeWormhole(p);
      const map = buildRadialMap(w, 60);
      const prof = tripProfile(w, map, 50, 0.3);
      const m = tripMaxima(w, map, 50, 0.3, 1000);
      const n = prof.l.length;
      for (let k = 0; k < n; k++) {
        expect(prof.accel[k]).toBeLessThanOrEqual(m.accel.geo * (1 + 1e-12));
        expect(prof.radial[k]).toBeLessThanOrEqual(m.radial.geo * (1 + 1e-12));
        expect(prof.lateral[k]).toBeLessThanOrEqual(m.lateral.geo * (1 + 1e-12));
        expect(prof.lateral[k]).toBeCloseTo(prof.lateral[n - 1 - k] ?? NaN, 12);
      }
      expect(prof.l[0]).toBeCloseTo(-50, 10);
      expect(prof.l[n - 1]).toBeCloseTo(50, 10);
    }
  });

  it('M&T example with mass: the reported maximum equals the effect at the reported l', () => {
    const w = makeWormhole(PRESETS.mtWithMass);
    const map = buildRadialMap(w, 30);
    const m = tripMaxima(w, map, 20, 0.2, 1000);
    for (const key of ['accel', 'radial', 'lateral'] as const) {
      const e = m[key];
      // r at |l| from a three-point profile (l = −|l|, 0, +|l|).
      const prof = tripProfile(w, map, Math.max(e.absL, 1e-9), 0.2, 3);
      const r = prof.r[2] ?? R0;
      expect(effectsAt(w, e.absL === 0 ? R0 : r, 0.2)[key]).toBeCloseTo(e.geo, 9);
    }
  });
});

describe('verdict', () => {
  it('uses the brief thresholds 1 g and 10 g', () => {
    expect(verdictFor(0)).toBe('survive');
    expect(verdictFor(1)).toBe('survive');
    expect(verdictFor(1.0001)).toBe('uncomfortable');
    expect(verdictFor(10)).toBe('uncomfortable');
    expect(verdictFor(10.01)).toBe('torn');
  });
});

describe('survivability search', () => {
  const base = { L: 20, r0MaxMeters: R0_MAX };

  it('Ellis, r0 = 1 km, v = 0.01: no speed or parameter is enough, r0 ≈ 1,4 · 10⁶ m is', () => {
    const s = suggestChange({ ...base, params: PRESETS.ellis, v: 0.01, r0Meters: 1000 });
    expect(s.kind).toBe('r0');
    if (s.kind !== 'r0') return;
    // Lateral tide at the throat: γ²v² c² ξ / r0² ≤ g⊕  →  r0 ≥ √(γ²v² c² ξ / g⊕) = 1,3537 · 10⁶ m.
    const need = Math.sqrt((lorentzGamma(0.01) ** 2 * 1e-4 * C * C * BODY_LENGTH) / G_EARTH);
    expect(Math.abs(need / 1.3537e6 - 1)).toBeLessThan(1e-4);
    expect(s.r0Meters).toBe(1.4e6);
    expect(s.maxG).toBeLessThanOrEqual(1);
  });

  it('Ellis, r0 = 1000 km: lowering the speed to just below 0,0074 c is enough', () => {
    const s = suggestChange({ ...base, params: PRESETS.ellis, v: 0.01, r0Meters: 1e6 });
    expect(s.kind).toBe('v');
    if (s.kind !== 'v') return;
    expect(s.v).toBeLessThan(0.00739);
    expect(s.v).toBeGreaterThan(0.0065);
    expect(s.maxG).toBeLessThanOrEqual(1);
  });

  it('every suggestion, applied, gives ≤ 1 g; survivable trips get none', () => {
    const cases: TripSetup[] = [
      ...randomValidParams(41, 'B1', 3).map((params) => ({ ...base, params, v: 0.05, r0Meters: 3e5 })),
      ...randomValidParams(42, 'B2', 3).map((params) => ({ ...base, params, v: 0.02, r0Meters: 2e6 })),
      ...randomValidParams(43, 'B3', 3).map((params) => ({ ...base, params, v: 0.01, r0Meters: 5e5 })),
    ];
    for (const c of cases) {
      const s = suggestChange(c, 30);
      switch (s.kind) {
        case 'none':
          expect(maxG(c.params, c.L, c.v, c.r0Meters)).toBeLessThanOrEqual(1);
          break;
        case 'v':
          expect(maxG(c.params, c.L, s.v, c.r0Meters)).toBeLessThanOrEqual(1);
          break;
        case 'param':
          expect(maxG(s.params, c.L, c.v, c.r0Meters)).toBeLessThanOrEqual(1);
          break;
        case 'r0':
          expect(maxG(c.params, c.L, c.v, s.r0Meters)).toBeLessThanOrEqual(1);
          break;
        case 'impossible':
          break;
      }
    }
  });
});
