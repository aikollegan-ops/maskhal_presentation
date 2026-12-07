import { describe, expect, it } from 'vitest';
import { PRESETS, buildRadialMap, fanAngles, makeWormhole, minRadius, traceRay } from '../../src/physics';

const ellis = makeWormhole(PRESETS.ellis);
const map = buildRadialMap(ellis, 400);
const deg = Math.PI / 180;

describe('traceRay (Ellis, light)', () => {
  // Static observer at r: impact parameter L/E = r sin θ; through iff L/E < r0.
  const d = 6;
  const r = Math.sqrt(1 + d * d);
  const thetaCrit = Math.asin(1 / r);

  it('aims through the throat just inside the critical angle', () => {
    const res = traceRay(ellis, map, { side: 1, distance: d, angle: thetaCrit * 0.95, particle: { kind: 'light' } });
    expect(res.outcome).toBe('through');
    expect(res.endSide).toBe(-1);
  });
  it('turns back just outside the critical angle', () => {
    const res = traceRay(ellis, map, { side: 1, distance: d, angle: thetaCrit * 1.05, particle: { kind: 'light' } });
    expect(res.outcome).toBe('back');
    expect(res.endSide).toBe(1);
  });
  it('mirror angle gives the mirror outcome and path', () => {
    const a = traceRay(ellis, map, { side: 1, distance: d, angle: 5 * deg, particle: { kind: 'light' } });
    const b = traceRay(ellis, map, { side: 1, distance: d, angle: -5 * deg, particle: { kind: 'light' } });
    expect(b.outcome).toBe(a.outcome);
    expect(b.final.phi).toBeCloseTo(-a.final.phi, 8);
  });
  it('works from Sida B too (symmetry)', () => {
    const a = traceRay(ellis, map, { side: 1, distance: d, angle: thetaCrit * 0.9, particle: { kind: 'light' } });
    const b = traceRay(ellis, map, { side: -1, distance: d, angle: thetaCrit * 0.9, particle: { kind: 'light' } });
    expect(b.outcome).toBe('through');
    expect(b.endSide).toBe(1);
    expect(b.final.phi).toBeCloseTo(a.final.phi, 8);
  });
  it('minimum radius of a turning ray equals the impact parameter', () => {
    const theta = 20 * deg;
    const res = traceRay(ellis, map, { side: 1, distance: d, angle: theta, particle: { kind: 'light' } });
    // For Ellis with Φ = 0, r_min = L/E = r sin θ.
    expect(minRadius(res)).toBeCloseTo(r * Math.sin(theta), 3);
  });
  it('keeps the normalization constraint', () => {
    const res = traceRay(ellis, map, { side: 1, distance: d, angle: 7 * deg, particle: { kind: 'light' } });
    expect(res.maxDrift).toBeLessThan(1e-8);
  });
});

describe('massive particle and fan', () => {
  it('a fast particle aimed at the throat goes through', () => {
    const res = traceRay(ellis, map, { side: 1, distance: 8, angle: 0, particle: { kind: 'massive', v: 0.5 } });
    expect(res.outcome).toBe('through');
    expect(res.maxDrift).toBeLessThan(1e-8);
  });
  it('fanAngles are symmetric and span the requested range', () => {
    const a = fanAngles(0, 0.3, 15);
    expect(a).toHaveLength(15);
    expect(a[0]).toBeCloseTo(-0.3, 12);
    expect(a[14]).toBeCloseTo(0.3, 12);
    expect(a[7]).toBeCloseTo(0, 12);
  });
  it('a whole fan traces quickly', () => {
    const t0 = performance.now();
    for (const angle of fanAngles(0, 20 * deg)) traceRay(ellis, map, { side: 1, distance: 6, angle, particle: { kind: 'light' } });
    expect(performance.now() - t0).toBeLessThan(1500);
  });
});
