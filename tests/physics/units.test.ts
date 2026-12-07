// Brief §5.1 test 8, plus Swedish number formatting.
import { describe, expect, it } from 'vitest';
import { BODY_LENGTH, C, G, PRESETS, R0, bodyTidalToSI, makeWormhole, pressureToSI, tension } from '../../src/physics';
import { formatDuration, formatNumber, formatWithUnit } from '../../src/ui/format';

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

describe('formatDuration', () => {
  it('picks s, min, h, dagar or år', () => {
    expect(formatDuration(0.00667)).toBe('0,00667 s');
    expect(formatDuration(90)).toBe('1,5 min');
    expect(formatDuration(7200)).toBe('2 h');
    expect(formatDuration(86_400)).toBe('1 dag');
    expect(formatDuration(3 * 86_400)).toBe('3 dagar');
    expect(formatDuration(2 * 365.25 * 86_400)).toBe('2 år');
  });
});

describe('Einstein constant shown in the introduction', () => {
  it('8πG/c⁴ ≈ 2,1 · 10⁻⁴³ N⁻¹ from CODATA G and c', async () => {
    const { EINSTEIN_K_TEX } = await import('../../src/content/sv');
    expect(EINSTEIN_K_TEX).toBe('2{,}1 \\cdot 10^{-43}\\,\\mathrm{N^{-1}}');
  });
});
