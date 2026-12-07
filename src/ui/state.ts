/**
 * Global wormhole state shared by all sections (brief §2.1).
 *
 * `params` is what the sliders show and may be invalid. `effective` is the last
 * valid wormhole; every section except the builder shows it (dimmed while the
 * current parameters are invalid).
 */
import {
  PARAM_RANGES,
  PRESETS,
  TRIP_RANGES,
  buildGeometryTable,
  buildRadialMap,
  checkWormhole,
  makeWormhole,
  type GeometryTable,
  type RadialMap,
  type ShapeFamily,
  type ShapeParams,
  type ValidityReport,
  type Wormhole,
  type WormholeParams,
} from '../physics';

export type UnitMode = 'geo' | 'si';
export type ExoticAxis = 'r' | 'l';

export interface AppState {
  readonly params: WormholeParams;
  /** Throat radius in metres (1 m … 10 000 km). */
  readonly r0SI: number;
  readonly unit: UnitMode;
  /** Outer radius R of the exotic-matter integral, in units of r0. */
  readonly exoticR: number;
  readonly exoticAxis: ExoticAxis;
  /** Traveler speed v (fraction of c), shared by Resan, Överlever du? and Flyg igenom. */
  readonly tripV: number;
  /** The trip goes from l = +tripL to l = −tripL (units of r0). */
  readonly tripL: number;
  /** Builder only: the Schwarzschild (Einstein–Rosen) explanation is shown instead of a wormhole. */
  readonly schwarzschild: boolean;
}

export interface Evaluated {
  readonly params: WormholeParams;
  readonly wormhole: Wormhole;
  readonly report: ValidityReport;
}

export const R0_SI_MIN = 1;
export const R0_SI_MAX = 1e7;

export function defaultShape(family: ShapeFamily): ShapeParams {
  switch (family) {
    case 'B1':
      return { family, gamma: PARAM_RANGES.B1.gamma.default };
    case 'B2':
      return { family, M: PARAM_RANGES.B2.M.default, gamma: PARAM_RANGES.B2.gamma.default };
    case 'B3':
      return { family, a: PARAM_RANGES.B3.a.default };
  }
}

export function sameParams(a: WormholeParams, b: WormholeParams): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function evaluate(params: WormholeParams): Evaluated {
  const wormhole = makeWormhole(params);
  return { params, wormhole, report: checkWormhole(wormhole) };
}

type Scheduler = (cb: () => void) => void;
const defaultScheduler: Scheduler =
  typeof requestAnimationFrame === 'function' ? (cb) => requestAnimationFrame(() => cb()) : (cb) => queueMicrotask(cb);

export class Store {
  private s: AppState;
  private cur: Evaluated;
  private eff: Evaluated;
  private readonly listeners = new Set<() => void>();
  private queued = false;
  private tableFor: Evaluated | null = null;
  private table: GeometryTable | null = null;
  private mapFor: Evaluated | null = null;
  private map: RadialMap | null = null;

  constructor(
    initial?: Partial<AppState>,
    private readonly schedule: Scheduler = defaultScheduler,
  ) {
    this.s = {
      params: PRESETS.mtWithMass,
      r0SI: 1000,
      unit: 'geo',
      exoticR: PARAM_RANGES.exoticR.default,
      exoticAxis: 'r',
      tripV: TRIP_RANGES.v.default,
      tripL: TRIP_RANGES.L.default,
      schwarzschild: false,
      ...initial,
    };
    this.cur = evaluate(this.s.params);
    this.eff = this.cur.report.valid ? this.cur : evaluate(PRESETS.ellis);
  }

  get state(): Readonly<AppState> {
    return this.s;
  }

  /** The wormhole the sliders describe (possibly invalid). */
  get current(): Evaluated {
    return this.cur;
  }

  /** The last valid wormhole. */
  get effective(): Evaluated {
    return this.eff;
  }

  get valid(): boolean {
    return this.cur.report.valid;
  }

  set(patch: Partial<AppState>): void {
    const next = { ...this.s, ...(patch.params && patch.schwarzschild === undefined ? { schwarzschild: false } : {}), ...patch };
    if (patch.params && !sameParams(patch.params, this.s.params)) {
      this.cur = evaluate(patch.params);
      if (this.cur.report.valid) this.eff = this.cur;
    }
    this.s = next;
    this.queue();
  }

  /** Geometry table (r(l), z(l)) for the effective wormhole, built lazily and cached. */
  geometryTable(lMax = 30, n = 1025): GeometryTable {
    if (this.table === null || this.tableFor !== this.eff) {
      this.table = buildGeometryTable(this.eff.wormhole, lMax, n, this.eff.report.embeddingLimitR);
      this.tableFor = this.eff;
    }
    return this.table;
  }

  /**
   * Radial map (exact l(u), z(u) on a graded grid reaching |l| = 400 r0) for the effective wormhole,
   * built lazily and cached. Used for surfaces and geodesics.
   */
  radialMap(): RadialMap {
    if (this.map === null || this.mapFor !== this.eff) {
      this.map = buildRadialMap(this.eff.wormhole, 400, this.eff.report.embeddingLimitR);
      this.mapFor = this.eff;
    }
    return this.map;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Notify listeners now (used by tests). */
  flush(): void {
    this.queued = false;
    for (const fn of [...this.listeners]) fn();
  }

  private queue(): void {
    if (this.queued) return;
    this.queued = true;
    this.schedule(() => {
      if (this.queued) this.flush();
    });
  }
}
