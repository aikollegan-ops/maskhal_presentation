// Brief §5.1 tests 4, 5 and 6.
import { describe, expect, it } from 'vitest';
import {
  PRESETS,
  buildRadialMap,
  initialConditions,
  integrateGeodesic,
  lFromU,
  makeWormhole,
  traceGeodesic,
  type LaunchSpec,
  type WormholeParams,
} from '../../src/physics';

const ellis = makeWormhole(PRESETS.ellis);
const ellisMap = buildRadialMap(ellis, 200);

/** Inward-moving light ray from l0 > 0 with impact parameter bImp = L/E (Φ = 0 here). */
function inwardRay(l0: number, bImp: number): LaunchSpec {
  const r = Math.sqrt(l0 * l0 + 1); // Ellis
  const nPerp = bImp / r;
  return { l: l0, nl: -Math.sqrt(1 - nPerp * nPerp), nPerp, particle: { kind: 'light' } };
}

describe('Ellis light rays: through or back', () => {
  it('L/E = 0.9 r0 passes through the throat', () => {
    const res = traceGeodesic(ellis, ellisMap, inwardRay(50, 0.9), { lFar: 100 });
    expect(res.constants.L / res.constants.E).toBeCloseTo(0.9, 12);
    expect(res.outcome).toBe('through');
    expect(res.endSide).toBe(-1);
  });

  it('L/E = 1.1 r0 turns back', () => {
    const res = traceGeodesic(ellis, ellisMap, inwardRay(50, 1.1), { lFar: 100 });
    expect(res.outcome).toBe('back');
    expect(res.throatCrossings).toBe(0);
  });
});

describe('Ellis light rays: weak-field deflection', () => {
  const lFar = 1e4;
  const map = buildRadialMap(ellis, 2e4);
  for (const bImp of [10, 15, 30]) {
    it(`impact parameter ${bImp} r0: deflection ≈ π r0²/(4 b²) within 5 %`, () => {
      const res = traceGeodesic(ellis, map, inwardRay(lFar, bImp), { lFar, recordPath: false });
      expect(res.outcome).toBe('back');
      const deflection = res.psiEnd - res.psiStart;
      const expected = (Math.PI * 1) / (4 * bImp * bImp);
      expect(deflection).toBeGreaterThan(0); // bent toward the wormhole
      expect(Math.abs(deflection - expected) / expected).toBeLessThan(0.05);
    });
  }
});

describe('normalization constraint drift < 1e−8', () => {
  const cases: { name: string; params: WormholeParams; spec: LaunchSpec }[] = [
    { name: 'Ellis, light, through', params: PRESETS.ellis, spec: { l: 30, nl: -1, nPerp: 0.02, particle: { kind: 'light' } } },
    { name: 'Ellis, light, near-critical', params: PRESETS.ellis, spec: { l: 30, nl: -1, nPerp: 0.0333, particle: { kind: 'light' } } },
    { name: 'Ellis, massive v = 0.5', params: PRESETS.ellis, spec: { l: 20, nl: -1, nPerp: 0.03, particle: { kind: 'massive', v: 0.5 } } },
    { name: 'M–T with mass, light', params: PRESETS.mtWithMass, spec: { l: 25, nl: -1, nPerp: 0.05, particle: { kind: 'light' } } },
    { name: 'M–T with mass, massive v = 0.3', params: PRESETS.mtWithMass, spec: { l: 25, nl: -1, nPerp: 0.05, particle: { kind: 'massive', v: 0.3 } } },
    { name: 'B3 a = 0.5, Φ ≠ 0, light, back', params: { shape: { family: 'B3', a: 0.5 }, redshift: { A: -0.6, n: 2 } }, spec: { l: 15, nl: -1, nPerp: 0.3, particle: { kind: 'light' } } },
    { name: 'B1 γ = 2.5, massive v = 0.8', params: { shape: { family: 'B1', gamma: 2.5 }, redshift: { A: 0.8, n: 0.7 } }, spec: { l: 40, nl: -1, nPerp: 0.01, particle: { kind: 'massive', v: 0.8 } } },
  ];
  for (const c of cases) {
    it(c.name, () => {
      const w = makeWormhole(c.params);
      const map = buildRadialMap(w, 200);
      const { state, constants } = initialConditions(w, map, c.spec);
      const res = integrateGeodesic(w, state, constants, { lFar: 60, maxSteps: 200000 });
      expect(res.maxDrift).toBeLessThan(1e-8);
      // The l carried by the ODE agrees with l(u) from the geometry module.
      expect(Math.abs(res.final.l - lFromU(map, res.final)) / Math.abs(res.final.l)).toBeLessThan(1e-8);
    });
  }

  it('a slow particle in a potential well stays near the throat ("Kretsar kring halsen")', () => {
    // Φ = −A/r with A = 1 is deepest at the throat; a slow particle cannot escape.
    const params: WormholeParams = { shape: { family: 'B1', gamma: 1 }, redshift: { A: 1, n: 1 } };
    const w = makeWormhole(params);
    const map = buildRadialMap(w, 200);
    const res = traceGeodesic(w, map, { l: 0.5, nl: 1, nPerp: 0.5, particle: { kind: 'massive', v: 0.1 } }, { lFar: 50, maxSteps: 20000 });
    expect(res.outcome).toBe('orbiting');
    expect(res.maxDrift).toBeLessThan(1e-8);
  });
});
