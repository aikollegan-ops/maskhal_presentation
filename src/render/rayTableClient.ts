/**
 * Computes ray-tracer lookup tables in a small pool of Web Workers (brief §1.10 points 2 and 4).
 * The table for one camera position is split into blocks so that several cores share it.
 * Each consumer gets a channel with "latest wins" semantics: while a table is being computed,
 * only the newest request is kept, so dragging a slider never queues up stale work.
 */
import { planRayTable, DEFAULT_RAY_SAMPLES, type RadialMap, type RayTablePlan, type WormholeParams } from '../physics';
import type { RayBlockRequest, RayBlockResponse } from '../workers/rayTable.worker';

export interface GpuRayTable {
  readonly key: string;
  readonly params: WormholeParams;
  readonly plan: RayTablePlan;
  /** ψ per sample (float32 for the texture) and end side (+1, −1, 0). */
  readonly psi: Float32Array;
  readonly side: Int8Array;
  readonly ms: number;
  readonly mismatches: number;
  readonly maxDrift: number;
}

interface Job {
  readonly id: number;
  readonly key: string;
  readonly params: WormholeParams;
  readonly plan: RayTablePlan;
  readonly psi: Float32Array;
  readonly side: Int8Array;
  readonly t0: number;
  remaining: number;
  mismatches: number;
  maxDrift: number;
  readonly done: (t: GpuRayTable) => void;
}

function tableKey(params: WormholeParams, lc: number, n: number): string {
  return `${JSON.stringify(params)}|${lc}|${n}`;
}

class Pool {
  private readonly workers: Worker[] = [];
  private readonly jobs = new Map<number, Job>();
  private next = 1;
  private rr = 0;

  private ensure(): void {
    if (this.workers.length > 0) return;
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 2 : 2;
    const count = Math.max(1, Math.min(4, cores - 1));
    for (let i = 0; i < count; i++) {
      const w = new Worker(new URL('../workers/rayTable.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<RayBlockResponse>) => this.receive(e.data);
      this.workers.push(w);
    }
  }

  get size(): number {
    this.ensure();
    return this.workers.length;
  }

  run(params: WormholeParams, plan: RayTablePlan, key: string, done: (t: GpuRayTable) => void, blocksPerWorker = 8): void {
    this.ensure();
    const id = this.next++;
    const blocks = this.workers.length * blocksPerWorker;
    const job: Job = {
      id, key, params, plan, done,
      psi: new Float32Array(plan.n), side: new Int8Array(plan.n), t0: performance.now(),
      remaining: blocks, mismatches: 0, maxDrift: 0,
    };
    this.jobs.set(id, job);
    // Many small blocks, dealt out in turn, so the slow near-critical samples (around α_c) are shared by all workers.
    for (let b = 0; b < blocks; b++) {
      const i0 = Math.floor((b * plan.n) / blocks);
      const i1 = Math.floor(((b + 1) * plan.n) / blocks);
      const req: RayBlockRequest = { job: id, params, plan, i0, i1 };
      const w = this.workers[this.rr++ % this.workers.length] as Worker;
      w.postMessage(req);
    }
  }

  private receive(r: RayBlockResponse): void {
    const job = this.jobs.get(r.job);
    if (!job) return;
    job.psi.set(r.psi, r.i0);
    job.side.set(r.side, r.i0);
    job.mismatches += r.mismatches;
    job.maxDrift = Math.max(job.maxDrift, r.maxDrift);
    if (--job.remaining > 0) return;
    this.jobs.delete(job.id);
    job.done({
      key: job.key, params: job.params, plan: job.plan, psi: job.psi, side: job.side,
      ms: performance.now() - job.t0, mismatches: job.mismatches, maxDrift: job.maxDrift,
    });
  }
}

const pool = new Pool();
const cache = new Map<string, GpuRayTable>();
const CACHE_SIZE = 48;

function remember(t: GpuRayTable): void {
  cache.delete(t.key);
  cache.set(t.key, t);
  while (cache.size > CACHE_SIZE) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

/** One consumer's stream of table requests ("latest wins"). */
export class RayTableChannel {
  private busy = false;
  private pending: { params: WormholeParams; map: RadialMap; lc: number } | null = null;
  private lastKey = '';

  constructor(
    private readonly onTable: (t: GpuRayTable) => void,
    private readonly n = DEFAULT_RAY_SAMPLES,
  ) {}

  request(params: WormholeParams, map: RadialMap, lc: number): void {
    const key = tableKey(params, lc, this.n);
    if (key === this.lastKey && !this.busy) return;
    const hit = cache.get(key);
    if (hit) {
      this.pending = null;
      this.lastKey = key;
      this.onTable(hit);
      return;
    }
    this.pending = { params, map, lc };
    if (!this.busy) this.pump();
  }

  private pump(): void {
    const req = this.pending;
    if (!req) return;
    this.pending = null;
    this.busy = true;
    const key = tableKey(req.params, req.lc, this.n);
    const plan = planRayTable(req.map.wormhole, req.map, req.lc, this.n);
    pool.run(req.params, plan, key, (t) => {
      remember(t);
      this.busy = false;
      // Show the finished table unless a newer request is already waiting for the same consumer;
      // either way the image shown is always exact for the camera position it states.
      this.lastKey = key;
      this.onTable(t);
      this.pump();
    });
  }
}

/**
 * Tables for a whole list of camera positions (the flight's stations), computed a few at a time on
 * the shared worker pool. `cancel()` stops feeding new work (blocks already sent still finish).
 */
export class RayTableBatch {
  private cancelled = false;
  private nextIdx = 0;
  private done = 0;
  readonly tables: (GpuRayTable | null)[];

  constructor(
    private readonly params: WormholeParams,
    private readonly map: RadialMap,
    readonly lcs: readonly number[],
    private readonly onProgress: (done: number, total: number, batch: RayTableBatch) => void,
    private readonly n = 2048,
  ) {
    this.tables = lcs.map(() => null);
    const inFlight = Math.max(2, Math.min(4, pool.size));
    for (let k = 0; k < inFlight; k++) this.feed();
  }

  get complete(): boolean {
    return this.done === this.lcs.length;
  }

  cancel(): void {
    this.cancelled = true;
  }

  private feed(): void {
    if (this.cancelled || this.nextIdx >= this.lcs.length) return;
    const idx = this.nextIdx++;
    const lc = this.lcs[idx] as number;
    const key = tableKey(this.params, lc, this.n);
    const hit = cache.get(key);
    const finish = (t: GpuRayTable): void => {
      if (this.cancelled) return;
      this.tables[idx] = t;
      this.done++;
      this.onProgress(this.done, this.lcs.length, this);
      this.feed();
    };
    if (hit) {
      queueMicrotask(() => finish(hit));
      return;
    }
    const plan = planRayTable(this.map.wormhole, this.map, lc, this.n);
    pool.run(this.params, plan, key, finish, 2);
  }
}
