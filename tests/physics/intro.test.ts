// Geometry used by the introduction's figures.
import { describe, expect, it } from 'vitest';
import { PRESETS, buildRadialMap, ellisZ, flammZ, lightClockStretch, makeWormhole, zOfR } from '../../src/physics';

describe('introduction geometry', () => {
  it('Flamm: z(R_S) = 0 and dz/dr = 1/√(r/R_S − 1)', () => {
    for (const rs of [1, 2.5]) {
      expect(flammZ(rs, rs)).toBe(0);
      for (const r of [1.3, 2, 5, 9].map((x) => x * rs)) {
        const h = 1e-6 * r;
        const d = (flammZ(r + h, rs) - flammZ(r - h, rs)) / (2 * h);
        expect(d).toBeCloseTo(1 / Math.sqrt(r / rs - 1), 6);
      }
    }
    expect(flammZ(0.5, 1)).toBeNaN();
  });

  it('Ellis: same as the general embedding integral', () => {
    const map = buildRadialMap(makeWormhole(PRESETS.ellis), 400);
    for (const r of [1.01, 2, 6]) expect(ellisZ(r)).toBeCloseTo(zOfR(map, r), 5);
  });

  it('light clock: v = 0.6 gives 1.25, v = 0.8 gives 5/3', () => {
    expect(lightClockStretch(0)).toBe(1);
    expect(lightClockStretch(0.6)).toBeCloseTo(1.25, 14);
    expect(lightClockStretch(0.8)).toBeCloseTo(5 / 3, 14);
  });
});
