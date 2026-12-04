// Brief §5.1 test 8, plus Swedish number formatting.
import { describe, expect, it } from 'vitest';
import { BODY_LENGTH, C, G, PRESETS, R0, bodyTidalToSI, makeWormhole, pressureToSI, tension } from '../../src/physics';
import { formatNumber, formatWithUnit } from '../../src/ui/format';

describe('SI units', () => {
  const ref = C ** 4 / (8 * Math.PI * G * 1000 ** 2);
  it('c⁴/(8πG r0²) for r0 = 1 km ≈ 4.8 · 10³⁶ Pa', () => {
    expect(Math.abs(ref - 4.8e36) / 4.8e36).toBeLessThan(0.01);
  });
  it('Ellis throat tension in SI for r0 = 1 km matches within 1 %', () => {
    const tau = pressureToSI(tension(makeWormhole(PRESETS.ellis), R0), 1000);
    expect(Math.abs(tau - ref) / ref).toBeLessThan(0.01);
  });
});

describe('tidal acceleration across the body', () => {
  it('is tidal per length × c² / r0² × ξ', () => {
    expect(bodyTidalToSI(0.01, 1000)).toBeCloseTo((0.01 / 1e6) * C * C * BODY_LENGTH, 0);
  });
});

describe('Swedish number formatting', () => {
  it('scientific notation with decimal comma and superscript exponent', () => {
    expect(formatNumber(4.815e36)).toBe('4,8 · 10³⁶');
    expect(formatNumber(1.5e-5)).toBe('1,5 · 10⁻⁵');
    expect(formatNumber(-2.25e7, 3)).toBe('−2,25 · 10⁷');
  });
  it('plain numbers in the readable range', () => {
    expect(formatNumber(2.5)).toBe('2,5');
    expect(formatNumber(0.0126)).toBe('0,013');
    expect(formatNumber(-120)).toBe('−120');
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(9999.7)).toBe('1,0 · 10⁴');
  });
  it('unit with non-breaking space', () => {
    expect(formatWithUnit(4.815e36, 'Pa')).toBe('4,8 · 10³⁶ Pa');
  });
});
