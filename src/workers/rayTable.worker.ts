/**
 * Web Worker: traces a block of samples of the ray-tracer lookup table (brief §1.10 point 2).
 * The main thread plans the table (segments, camera) and splits it over several workers.
 */
import { makeWormhole, traceRaySamples, type RayTablePlan, type WormholeParams } from '../physics';

export interface RayBlockRequest {
  readonly job: number;
  readonly params: WormholeParams;
  readonly plan: RayTablePlan;
  readonly i0: number;
  readonly i1: number;
}

export interface RayBlockResponse {
  readonly job: number;
  readonly i0: number;
  readonly psi: Float32Array;
  readonly side: Int8Array;
  readonly mismatches: number;
  readonly maxDrift: number;
  readonly steps: number;
}

let cachedKey = '';
let cached: ReturnType<typeof makeWormhole> | null = null;

self.onmessage = (e: MessageEvent<RayBlockRequest>): void => {
  const { job, params, plan, i0, i1 } = e.data;
  const key = JSON.stringify(params);
  if (cached === null || key !== cachedKey) {
    cached = makeWormhole(params);
    cachedKey = key;
  }
  const block = traceRaySamples(cached, plan, i0, i1);
  const psi = Float32Array.from(block.psi);
  const res: RayBlockResponse = {
    job, i0, psi, side: block.side, mismatches: block.mismatches, maxDrift: block.maxDrift, steps: block.totalSteps,
  };
  (self as unknown as Worker).postMessage(res, [psi.buffer, block.side.buffer]);
};
