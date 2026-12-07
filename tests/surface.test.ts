import { describe, expect, it } from 'vitest';
import { PRESETS, buildRadialMap, checkWormhole, makeWormhole } from '../src/physics';
import { DEFAULT_DECADES, normalizeValue, rampColor } from '../src/render/colorScale';
import { compactify } from '../src/render/pathMap';
import { buildSurfaceData } from '../src/render/surfaceData';

const ellis = makeWormhole(PRESETS.ellis);
const map = buildRadialMap(ellis, 400);

describe('surface data', () => {
  it('Ellis: z = arccosh(r) and value = r0²/(8π r⁴)', () => {
    const s = buildSurfaceData(ellis, map, 8);
    expect(s.limited).toBe(false);
    expect(s.rEnd).toBeCloseTo(8, 12);
    for (const i of [0, 40, 100, 159]) {
      const r = s.r[i] as number;
      expect(s.z[i] as number).toBeCloseTo(Math.acosh(r), 5);
      // ρ + p_r = −r0²/(4π r⁴) for Ellis (ρ = p_r = −r0²/(8π r⁴)).
      expect(s.value[i] as number).toBeCloseTo(1 / (4 * Math.PI * r ** 4), 10);
    }
    expect(s.maxValue).toBeCloseTo(1 / (4 * Math.PI), 10);
  });

  it('curvature at the throat: d²r/dz² = (1 − b′(r0))/(2 r0)', () => {
    // Near the throat r ≈ r0 + (1/2) r'' z², so (r − r0)/z² → (1 − b′(r0))/4.
    for (const id of ['ellis', 'mtWithMass', 'positiveThroatDensity'] as const) {
      const w = makeWormhole(PRESETS[id]);
      const m = buildRadialMap(w, 400);
      const s = buildSurfaceData(w, m, 4, Infinity, 2001);
      const i = 3;
      const z = s.z[i] as number;
      expect(((s.r[i] as number) - 1) / (z * z)).toBeCloseTo((1 - w.db(1)) / 4, 3);
    }
  });

  it('B3 with a < 0 stops where b = 0 and says so', () => {
    const w = makeWormhole({ ...PRESETS.positiveThroatDensity, shape: { family: 'B3', a: -1 } });
    const rep = checkWormhole(w);
    const m = buildRadialMap(w, 400, rep.embeddingLimitR);
    const s = buildSurfaceData(w, m, 10, rep.embeddingLimitR);
    expect(rep.embeddingLimitR).toBeCloseTo(Math.E, 10);
    expect(s.limited).toBe(true);
    expect(s.rEnd).toBeCloseTo(Math.E, 10);
    expect(Number.isFinite(s.zEnd)).toBe(true);
  });

  it('is finite for every preset', () => {
    for (const id of ['ellis', 'mtWithMass', 'positiveThroatDensity'] as const) {
      const w = makeWormhole(PRESETS[id]);
      const rep = checkWormhole(w);
      const m = buildRadialMap(w, 400, rep.embeddingLimitR);
      const s = buildSurfaceData(w, m, 20, rep.embeddingLimitR);
      expect([...s.z].every(Number.isFinite)).toBe(true);
      expect([...s.dzdu].every(Number.isFinite)).toBe(true);
    }
  });
});

describe('colour scale and diagram map', () => {
  it('log scale spans the stated number of decades', () => {
    expect(normalizeValue(1, 1, 'log')).toBe(1);
    expect(normalizeValue(10 ** -DEFAULT_DECADES, 1, 'log')).toBeCloseTo(0, 12);
    expect(normalizeValue(1e-9, 1, 'log')).toBe(0);
    expect(normalizeValue(0, 1, 'log')).toBe(0);
    expect(normalizeValue(0.5, 1, 'linear')).toBe(0.5);
  });
  it('ramp ends are the first and last stops', () => {
    expect(rampColor(0)).toEqual([0.04, 0.09, 0.15]);
    expect(rampColor(1)).toEqual([1, 0.96, 0.86]);
  });
  it('compactification is monotonic with Sida B inside the throat circle', () => {
    expect(compactify(0)).toBeCloseTo(0.5, 12);
    expect(compactify(-3)).toBeLessThan(0.5);
    expect(compactify(3)).toBeGreaterThan(0.5);
    let prev = -1;
    for (let l = -400; l <= 400; l += 0.5) {
      const v = compactify(l);
      expect(v).toBeGreaterThan(prev);
      expect(v).toBeGreaterThan(0);
      expect(v).toBeLessThan(1);
      prev = v;
    }
  });
});
