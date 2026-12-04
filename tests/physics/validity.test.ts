// Brief §5.1 test 3, plus edge cases from §1.4 and §7.
import { describe, expect, it } from 'vitest';
import { PRESETS, buildGeometryTable, checkWormhole, embeddingLimitRadius, makeWormhole, zAtL } from '../../src/physics';

describe('validity checks', () => {
  it('B3 with a = 1.3 fails flare-out', () => {
    const rep = checkWormhole(PRESETS.invalidNoFlareOut);
    expect(rep.flareOut.ok).toBe(false);
    expect(rep.valid).toBe(false);
    expect(rep.failed).toBe('flareOut');
  });

  for (const id of ['ellis', 'mtWithMass', 'positiveThroatDensity'] as const) {
    it(`preset ${id} passes`, () => {
      const rep = checkWormhole(PRESETS[id]);
      expect(rep.valid).toBe(true);
      expect(rep.throat.ok).toBe(true);
      expect(rep.noHorizon.ok).toBe(true);
      expect(rep.nec.violated).toBe(true);
    });
  }

  it('flags "almost no flare-out" when 1 − b′(r0) < 1e−3', () => {
    expect(checkWormhole({ shape: { family: 'B3', a: 0.9995 }, redshift: { A: 0, n: 1 } }).nearFlareOutLimit).toBe(true);
    expect(checkWormhole(PRESETS.ellis).nearFlareOutLimit).toBe(false);
  });

  it('B1 with strongly negative γ is not asymptotically flat within 1000 r0', () => {
    const rep = checkWormhole({ shape: { family: 'B1', gamma: -0.9 }, redshift: { A: 0, n: 1 } });
    expect(rep.failed).toBe('asymptoticFlatness');
  });

  it('nearly-flat throat still gives finite tables', () => {
    const w = makeWormhole({ shape: { family: 'B3', a: 0.9995 }, redshift: { A: 0, n: 1 } });
    const t = buildGeometryTable(w);
    for (let k = 0; k < t.n; k++) {
      expect(Number.isFinite(t.r[k])).toBe(true);
      expect(Number.isFinite(t.z[k])).toBe(true);
    }
  });

  it('B3 with a < 0: embedding ends where b = 0', () => {
    const params = { shape: { family: 'B3', a: -2 }, redshift: { A: 0, n: 1 } } as const;
    expect(checkWormhole(params).embeddingLimitR).toBeCloseTo(Math.exp(0.5), 12);
    const w = makeWormhole(params);
    const t = buildGeometryTable(w, 200, 4097, embeddingLimitRadius(params.shape));
    expect(Number.isFinite(t.lEmbedLimit)).toBe(true);
    expect(Number.isFinite(zAtL(t, 0.5 * t.lEmbedLimit))).toBe(true);
    // Right up to the limit (inside the table segment that straddles it).
    expect(Number.isFinite(zAtL(t, 0.9999 * t.lEmbedLimit))).toBe(true);
    expect(Number.isFinite(zAtL(t, -0.9999 * t.lEmbedLimit))).toBe(true);
    expect(Number.isNaN(zAtL(t, 1.01 * t.lEmbedLimit))).toBe(true);
  });
});
