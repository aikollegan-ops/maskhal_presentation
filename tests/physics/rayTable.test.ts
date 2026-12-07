// Ray-tracer lookup table (brief §1.10) and rendering checks 5.2.1–5.2.2.
import { describe, expect, it } from 'vitest';
import {
  PRESETS,
  alphaOfS,
  asymptoticTail,
  buildRadialMap,
  buildRayTable,
  checkWormhole,
  criticalSine,
  directionAngle,
  initialConditions,
  integrateGeodesic,
  lookupRay,
  makeWormhole,
  photonSphereRadius,
  sOfAlpha,
  traceLightRay,
  uOfL,
  type WormholeParams,
} from '../../src/physics';
import { randomValidParams } from './helpers';

const ellis = makeWormhole(PRESETS.ellis);
const ellisMap = buildRadialMap(ellis, 400);

/** Carlson's symmetric elliptic integral R_F (duplication algorithm). */
function carlsonRF(x0: number, y0: number, z0: number): number {
  let x = x0, y = y0, z = z0;
  for (let i = 0; i < 60; i++) {
    const lam = Math.sqrt(x * y) + Math.sqrt(y * z) + Math.sqrt(z * x);
    x = (x + lam) / 4; y = (y + lam) / 4; z = (z + lam) / 4;
  }
  const A = (x + y + z) / 3;
  const X = 1 - x / A, Y = 1 - y / A, Z = -X - Y;
  const E2 = X * Y - Z * Z, E3 = X * Y * Z;
  return (1 - E2 / 10 + E3 / 14 + (E2 * E2) / 24 - (3 * E2 * E3) / 44) / Math.sqrt(A);
}

/** Incomplete elliptic integral of the first kind F(φ, k). */
function ellipticF(phi: number, k: number): number {
  const s = Math.sin(phi), c = Math.cos(phi);
  return s * carlsonRF(c * c, 1 - k * k * s * s, 1);
}

/**
 * Exact ψ for the Ellis wormhole (b = r0²/r, Φ = 0, r² = l² + r0²), camera at l_c > 0 on Sida A.
 * dφ/dl = L / √((l² + 1)(l² + 1 − L²)), whose integrals are elliptic (Byrd & Friedman 221.00, 213.00):
 *   L < 1: ∫_0^X = L·F(arctan(X/√(1 − L²)), L),   ∫_0^∞ = L·K(L)
 *   L > 1: ∫_{l_t}^X = F(arccos(l_t/X), 1/L),     ∫_{l_t}^∞ = K(1/L),   l_t² = L² − 1.
 */
function ellisIntegrals(X: number, L: number): { toX: number; toInf: number } {
  if (L < 1) {
    return { toX: L * ellipticF(Math.atan(X / Math.sqrt(1 - L * L)), L), toInf: L * ellipticF(Math.PI / 2, L) };
  }
  const lt = Math.sqrt(L * L - 1);
  return { toX: ellipticF(Math.acos(lt / X), 1 / L), toInf: ellipticF(Math.PI / 2, 1 / L) };
}

function ellisPsi(lc: number, alpha: number): { side: number; psi: number } {
  const rc = Math.sqrt(lc * lc + 1);
  const L = rc * Math.sin(alpha);
  const inward = alpha < Math.PI / 2;
  const { toX, toInf } = ellisIntegrals(lc, L);
  if (L < 1) return inward ? { side: -1, psi: toX + toInf } : { side: 1, psi: toInf - toX };
  return { side: 1, psi: inward ? toX + toInf : toInf - toX };
}

describe('photon sphere and critical angle', () => {
  it('photon sphere sits at the throat unless A n > 1', () => {
    expect(photonSphereRadius(ellis)).toBe(1);
    expect(photonSphereRadius(makeWormhole(PRESETS.mtWithMass))).toBe(1);
    const w = makeWormhole({ shape: { family: 'B1', gamma: 1 }, redshift: { A: 1, n: 3 } });
    expect(photonSphereRadius(w)).toBeCloseTo(Math.cbrt(3), 14);
  });

  it('Ellis: sin α_c = r0 / r_c', () => {
    for (const rc of [1.5, 4, 37]) expect(criticalSine(ellis, rc)).toBeCloseTo(1 / rc, 15);
  });
});

describe('Ellis: traced ψ equals the closed form', () => {
  for (const lc of [0.5, 3, 12, 100]) {
    it(`camera at l_c = ${lc} r0`, () => {
      const uc = uOfL(ellisMap, lc);
      const alphaC = Math.asin(1 / Math.sqrt(lc * lc + 1));
      const alphas = [0, 0.3 * alphaC, 0.97 * alphaC, 1.02 * alphaC, 0.7, 1.4, Math.PI / 2 + 0.2, 2.5, Math.PI];
      for (const a of alphas) {
        const res = traceLightRay(ellis, uc, a);
        const ref = ellisPsi(lc, a);
        expect(res.side).toBe(ref.side);
        expect(Math.abs(res.psi - ref.psi)).toBeLessThan(2e-7 * Math.max(1, Math.abs(ref.psi)));
      }
    });
  }
});

describe('asymptotic tail integral', () => {
  it('matches the Ellis closed form ∫_X^∞ f dl', () => {
    for (const [X, L] of [[3, 0.7], [5, 2.2], [40, 10]] as const) {
      const r = Math.sqrt(X * X + 1);
      const { toX, toInf } = ellisIntegrals(X, L);
      const ref = toInf - toX;
      expect(asymptoticTail(ellis, r, L)).toBeCloseTo(ref, 11);
    }
  });

  const handOver: WormholeParams[] = [
    PRESETS.mtWithMass,
    { shape: { family: 'B1', gamma: -0.3 }, redshift: { A: 0.4, n: 0.7 } },
    { shape: { family: 'B3', a: 0.5 }, redshift: { A: -0.5, n: 2.3 } },
    { shape: { family: 'B3', a: -1 }, redshift: { A: 0.3, n: 0.55 } },
  ];
  for (const params of handOver) {
    it(`ψ does not depend on where the ODE hands over to the tail: ${JSON.stringify(params)}`, () => {
      const w = makeWormhole(params);
      expect(checkWormhole(w).valid).toBe(true);
      const map = buildRadialMap(w, 400, checkWormhole(w).embeddingLimitR);
      const uc = uOfL(map, 5);
      for (const a of [0.1, 0.4, 1.2, 2]) {
        const near = traceLightRay(w, uc, a, { rStop: 3 });
        const far = traceLightRay(w, uc, a, { rStop: 60 });
        expect(near.side).toBe(far.side);
        expect(Math.abs(near.psi - far.psi)).toBeLessThan(2e-7);
      }
    });
  }
});

describe('specialised light-ray integrator agrees with the M1 geodesic integrator', () => {
  const cases: WormholeParams[] = [PRESETS.mtWithMass, PRESETS.positiveThroatDensity, ...randomValidParams(71, 'B2', 3)];
  for (const params of cases) {
    it(JSON.stringify(params), () => {
      const w = makeWormhole(params);
      const map = buildRadialMap(w, 400, checkWormhole(w).embeddingLimitR);
      const lc = 6;
      const uc = uOfL(map, lc);
      for (const a of [0.05, 0.5, 1.0, 2.0]) {
        const fast = traceLightRay(w, uc, a);
        const { state, constants } = initialConditions(w, map, {
          l: lc, nl: -Math.cos(a), nPerp: Math.sin(a), particle: { kind: 'light' },
        });
        const ref = integrateGeodesic(w, state, constants, { lFar: 80, recordPath: false });
        if (ref.outcome === 'orbiting') continue;
        // Reference ψ: final φ plus the exact tail from the reference's end point.
        const rEnd = 1 + ref.final.u * ref.final.u;
        const psiRef = ref.final.phi + asymptoticTail(w, rEnd, constants.L);
        expect(fast.side).toBe(ref.endSide);
        expect(Math.abs(fast.psi - psiRef)).toBeLessThan(1e-6);
        // The brief's flat-space estimate at l = 80 differs only by the remaining bending.
        expect(Math.abs(directionAngle(ref.final, constants) - psiRef)).toBeLessThan(5e-3);
      }
    });
  }
});

describe('ray table', () => {
  it('segment mapping round-trips', () => {
    const t = buildRayTable(ellis, ellisMap, 6, 256);
    for (const seg of t.segments) {
      for (const s of [0, 0.001, 0.2, 0.5, 0.77, 1]) {
        expect(sOfAlpha(seg, alphaOfS(seg, s))).toBeCloseTo(s, 9);
      }
    }
  });

  it('lookup reproduces stored samples', () => {
    const t = buildRayTable(ellis, ellisMap, 6, 512);
    for (const seg of t.segments) {
      for (const j of [0, 17, seg.count - 1]) {
        const a = alphaOfS(seg, j / (seg.count - 1));
        const r = lookupRay(t, a);
        expect(r.side).toBe(t.side[seg.i0 + j]);
        expect(r.psi).toBeCloseTo(t.psi[seg.i0 + j] as number, 6);
      }
    }
  });

  it('every traced side agrees with the exact classification (presets and random wormholes)', () => {
    const params: WormholeParams[] = [
      PRESETS.ellis, PRESETS.mtWithMass, PRESETS.positiveThroatDensity,
      ...randomValidParams(5, 'B1', 2), ...randomValidParams(6, 'B2', 2), ...randomValidParams(7, 'B3', 2),
    ];
    for (const p of params) {
      const w = makeWormhole(p);
      const map = buildRadialMap(w, 400, checkWormhole(w).embeddingLimitR);
      for (const lc of [-8, 0.3, 4]) {
        const t = buildRayTable(w, map, lc, 512);
        expect(t.mismatches).toBe(0);
        expect(t.maxDrift).toBeLessThan(1e-7);
      }
    }
  });

  it('camera inside the photon sphere: a trapped band, and those rays really stay trapped', () => {
    const w = makeWormhole({ shape: { family: 'B1', gamma: 1 }, redshift: { A: 1, n: 3 } });
    expect(checkWormhole(w).valid).toBe(true);
    const map = buildRadialMap(w, 400);
    const t = buildRayTable(w, map, 0.2, 512);
    expect(t.insidePhotonSphere).toBe(true);
    expect(t.segments).toHaveLength(3);
    expect(t.mismatches).toBe(0);
    const uc = uOfL(map, 0.2);
    for (const a of [t.alphaC + 0.05, Math.PI / 2, Math.PI - t.alphaC - 0.05]) {
      expect(lookupRay(t, a).side).toBe(0);
      expect(traceLightRay(w, uc, a, { maxSteps: 4000 }).side).toBe(0);
    }
  });

  it('a camera on Sida B sees Sida A through the throat', () => {
    const t = buildRayTable(ellis, ellisMap, -6, 256);
    expect(lookupRay(t, 0).side).toBe(1);
    expect(lookupRay(t, Math.PI).side).toBe(-1);
  });
});

describe('rendering checks (brief §5.2)', () => {
  it('5.2.1: α = 0 sees Sida B straight ahead; α = π sees Sida A undistorted', () => {
    for (const p of [PRESETS.ellis, PRESETS.mtWithMass, PRESETS.positiveThroatDensity]) {
      const w = makeWormhole(p);
      const map = buildRadialMap(w, 400);
      const t = buildRayTable(w, map, 6, 512);
      const front = lookupRay(t, 0);
      const back = lookupRay(t, Math.PI);
      expect(front.side).toBe(-1);
      expect(Math.abs(front.psi)).toBeLessThan(1e-12);
      expect(back.side).toBe(1);
      expect(Math.abs(back.psi)).toBeLessThan(1e-12);
    }
  });

  it('5.2.2: from l_c = 100 r0 the sky is almost undistorted except near the wormhole', () => {
    const t = buildRayTable(ellis, ellisMap, 100, 2048);
    // An undistorted sky has ψ = π − α (the viewing direction itself).
    let distortedSolidAngle = 0;
    const N = 4000;
    for (let k = 0; k < N; k++) {
      const a = (Math.PI * (k + 0.5)) / N;
      const r = lookupRay(t, a);
      const dev = r.side === 1 ? Math.abs(r.psi - (Math.PI - a)) : Infinity;
      if (dev > 0.5 * (Math.PI / 180)) distortedSolidAngle += 2 * Math.PI * Math.sin(a) * (Math.PI / N);
      if (a > Math.PI / 6) expect(dev).toBeLessThan(1e-3);
    }
    // Less than 1 % of the full sphere (a cone of about 6° around the wormhole) is shifted by more than half a degree.
    expect(distortedSolidAngle / (4 * Math.PI)).toBeLessThan(1e-2);
  });
});

describe('performance', () => {
  it('4096-sample table for the default hero camera', () => {
    const t0 = performance.now();
    const t = buildRayTable(ellis, ellisMap, 6, 4096);
    const ms = performance.now() - t0;
    console.log(`ray table 4096: ${ms.toFixed(1)} ms, ${(t.totalSteps / 4096).toFixed(1)} steps/ray`);
    expect(t.mismatches).toBe(0);
    // Single thread here; the site splits the table over up to 4 workers (measured ~65–85 ms in Chromium on 4 cores).
    expect(ms).toBeLessThan(2000);
  });
});
