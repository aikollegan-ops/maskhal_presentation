// Brief §5.1 test 1: the Ellis wormhole (B1, γ = 1, Φ = 0) against closed forms.
import { describe, expect, it } from 'vitest';
import {
  PRESETS,
  buildGeometryTable,
  exoticMatterIntegral,
  lateralPressure,
  makeWormhole,
  radialPressure,
  rAtL,
  rho,
  zOfR,
} from '../../src/physics';

const w = makeWormhole(PRESETS.ellis);
const table = buildGeometryTable(w);

describe('Ellis wormhole', () => {
  it('table has ≥ 4096 points over l ∈ [−200, 200]', () => {
    expect(table.n).toBeGreaterThanOrEqual(4096);
    expect(table.l[0]).toBe(-200);
    expect(table.l[table.n - 1]).toBe(200);
  });

  it('r(l) = √(l² + r0²) within 1e−6 relative at every table point', () => {
    let worst = 0;
    for (let k = 0; k < table.n; k++) {
      const l = table.l[k] as number;
      const exact = Math.sqrt(l * l + 1);
      worst = Math.max(worst, Math.abs((table.r[k] as number) - exact) / exact);
    }
    expect(worst).toBeLessThan(1e-6);
  });

  it('cubic interpolation r(l) between table points is within 1e−6 relative', () => {
    let worst = 0;
    for (let i = 0; i <= 5000; i++) {
      const l = -199.9 + (399.8 * i) / 5000 + 1e-4 * Math.sin(i);
      const exact = Math.sqrt(l * l + 1);
      worst = Math.max(worst, Math.abs(rAtL(table, l) - exact) / exact);
    }
    expect(worst).toBeLessThan(1e-6);
  });

  it('z(r) = r0 arccosh(r/r0) within 1e−5', () => {
    for (const r of [1, 1 + 1e-8, 1.001, 1.1, 2, 5, 20, 100, 199]) {
      expect(Math.abs(zOfR(table.map, r) - Math.acosh(r))).toBeLessThan(1e-5);
    }
    for (let k = 0; k < table.n; k += 37) {
      const r = table.r[k] as number;
      const l = table.l[k] as number;
      expect(Math.abs((table.z[k] as number) - Math.sign(l) * Math.acosh(r))).toBeLessThan(1e-5);
    }
  });

  it('ρ = p_r = −r0²/(8π r⁴) and p_t = +r0²/(8π r⁴) within 1e−10', () => {
    for (const r of [1, 1.01, 1.5, 2, 3.7, 10, 100]) {
      const ref = 1 / (8 * Math.PI * r ** 4);
      expect(Math.abs(rho(w, r) + ref)).toBeLessThan(1e-10);
      expect(Math.abs(radialPressure(w, r) + ref)).toBeLessThan(1e-10);
      expect(Math.abs(lateralPressure(w, r) - ref)).toBeLessThan(1e-10);
    }
  });

  it('I = −2 r0 (1 − r0/R) within 1e−4', () => {
    for (const R of [2, 10, 50, 100]) {
      expect(Math.abs(exoticMatterIntegral(w, R) + 2 * (1 - 1 / R))).toBeLessThan(1e-4);
    }
  });
});
