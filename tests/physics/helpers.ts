import type { WormholeParams } from '../../src/physics';
import { PARAM_RANGES, checkWormhole } from '../../src/physics';

/** Deterministic PRNG (mulberry32) so random tests are reproducible. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function uniform(rand: () => number, r: { min: number; max: number }): number {
  return r.min + (r.max - r.min) * rand();
}

/** Random parameter set of the given family (may be invalid). */
export function randomParams(rand: () => number, family: 'B1' | 'B2' | 'B3'): WormholeParams {
  const redshift = { A: uniform(rand, PARAM_RANGES.redshift.A), n: uniform(rand, PARAM_RANGES.redshift.n) };
  switch (family) {
    case 'B1':
      return { shape: { family, gamma: uniform(rand, PARAM_RANGES.B1.gamma) }, redshift };
    case 'B2':
      return {
        shape: { family, M: uniform(rand, PARAM_RANGES.B2.M), gamma: uniform(rand, PARAM_RANGES.B2.gamma) },
        redshift,
      };
    case 'B3':
      return { shape: { family, a: uniform(rand, PARAM_RANGES.B3.a) }, redshift };
  }
}

/** `count` random *valid* parameter sets of the given family. */
export function randomValidParams(seed: number, family: 'B1' | 'B2' | 'B3', count: number): WormholeParams[] {
  const rand = rng(seed);
  const out: WormholeParams[] = [];
  while (out.length < count) {
    const p = randomParams(rand, family);
    if (checkWormhole(p).valid) out.push(p);
  }
  return out;
}
