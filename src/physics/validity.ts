/**
 * Validity checks for a wormhole (brief §1.4), shown live as a checklist.
 * Checks 2, 3 and 4 decide whether the wormhole is valid.
 */
import { R0, embeddingLimitRadius, makeWormhole, type Wormhole, type WormholeParams } from './families';
import { necAtThroat } from './stressEnergy';

export type FailedCheck = 'flareOut' | 'bBelowR' | 'asymptoticFlatness';

export interface ValidityReport {
  /** 1. b(r0) = r0 (true by construction). */
  readonly throat: { readonly ok: boolean; readonly bAtThroat: number };
  /** 2. b′(r0) < 1. */
  readonly flareOut: { readonly ok: boolean; readonly dbAtThroat: number };
  /** 3. b(r) < r for all r > r0 (log grid, 2000 points, r0(1 + 1e−6) … 1000 r0). */
  readonly bBelowR: { readonly ok: boolean; readonly firstFailureR: number | null };
  /** 4. |b/r| < 1e−2 at r = 1000 r0 (absolute value: b can be negative for B3 with a < 0). */
  readonly asymptoticFlatness: { readonly ok: boolean; readonly ratioAtFar: number };
  /** 5. Φ finite everywhere (always true for Φ = −A (r0/r)^n). */
  readonly noHorizon: { readonly ok: boolean };
  /** 6. ρ + p_r at the throat; < 0 means exotic matter is required (expected, not an error). */
  readonly nec: { readonly violated: boolean; readonly valueAtThroat: number };
  /** Checks 2, 3 and 4 all pass. */
  readonly valid: boolean;
  /** The first failed check among 2, 3, 4, or null. */
  readonly failed: FailedCheck | null;
  /** 0 < 1 − b′(r0) < 1e−3: almost no flare-out, tables are stiff (brief §7). */
  readonly nearFlareOutLimit: boolean;
  /** Radius beyond which no Euclidean embedding exists (b < 0), or Infinity. */
  readonly embeddingLimitR: number;
}

const GRID_POINTS = 2000;
const GRID_MIN = R0 * (1 + 1e-6);
const GRID_MAX = 1000 * R0;
const FLATNESS_LIMIT = 1e-2;
export const NEAR_FLARE_OUT_EPS = 1e-3;

export function checkWormhole(input: Wormhole | WormholeParams): ValidityReport {
  const w = 'b' in input ? input : makeWormhole(input);

  const bAtThroat = w.b(R0);
  const dbAtThroat = w.db(R0);
  const flareOutOk = dbAtThroat < 1;

  let firstFailureR: number | null = null;
  const ratio = GRID_MAX / GRID_MIN;
  for (let i = 0; i < GRID_POINTS; i++) {
    const r = GRID_MIN * Math.pow(ratio, i / (GRID_POINTS - 1));
    if (!(w.b(r) < r)) {
      firstFailureR = r;
      break;
    }
  }

  const ratioAtFar = w.b(GRID_MAX) / GRID_MAX;
  const flatOk = Math.abs(ratioAtFar) < FLATNESS_LIMIT;

  const phiOk = Number.isFinite(w.phi(R0)) && Number.isFinite(w.phi(GRID_MAX));
  const necValue = necAtThroat(w);

  const failed: FailedCheck | null = !flareOutOk
    ? 'flareOut'
    : firstFailureR !== null
      ? 'bBelowR'
      : !flatOk
        ? 'asymptoticFlatness'
        : null;

  return {
    throat: { ok: Math.abs(bAtThroat - R0) < 1e-12, bAtThroat },
    flareOut: { ok: flareOutOk, dbAtThroat },
    bBelowR: { ok: firstFailureR === null, firstFailureR },
    asymptoticFlatness: { ok: flatOk, ratioAtFar },
    noHorizon: { ok: phiOk },
    nec: { violated: necValue < 0, valueAtThroat: necValue },
    valid: failed === null,
    failed,
    nearFlareOutLimit: flareOutOk && 1 - dbAtThroat < NEAR_FLARE_OUT_EPS,
    embeddingLimitR: embeddingLimitRadius(w.params.shape),
  };
}
