/**
 * Static-observer tables along a flight path (brief §1.10 point 7): one exact table per station,
 * computed in the worker pool. The renderer blends the two stations around the traveler.
 */
import { flightStations, stationBracket, type RadialMap, type WormholeParams } from '../physics';
import { RayTableBatch, type GpuRayTable } from './rayTableClient';

export interface TablePair {
  readonly t1: GpuRayTable;
  readonly t2: GpuRayTable;
  /** Weight of t2. */
  readonly w: number;
}

export class FlightTables {
  private batch: RayTableBatch | null = null;
  private key = '';
  stations: number[] = [];

  constructor(private readonly onProgress: (done: number, total: number) => void) {}

  /** Start (or keep) computing the tables for this wormhole and trip half-length L. */
  ensure(params: WormholeParams, map: RadialMap, L: number, count: number, throatSpacing = 0.3): void {
    const key = `${JSON.stringify(params)}|${L}|${count}|${throatSpacing}`;
    if (key === this.key) return;
    this.key = key;
    this.batch?.cancel();
    this.stations = flightStations(L, count, throatSpacing);
    this.batch = new RayTableBatch(params, map, this.stations, (done, total) => this.onProgress(done, total));
  }

  get complete(): boolean {
    return this.batch?.complete ?? false;
  }

  get progress(): number {
    if (!this.batch) return 0;
    return this.batch.tables.filter((t) => t !== null).length / this.stations.length;
  }

  /**
   * The two computed stations around l and the weight of the second. While tables are still being
   * computed, the nearest finished stations on either side are used instead.
   */
  pairAt(l: number): TablePair | null {
    const b = this.batch;
    if (!b) return null;
    const { i, w } = stationBracket(this.stations, l);
    const tables = b.tables;
    let a = i;
    while (a >= 0 && !tables[a]) a--;
    let c = i + 1;
    while (c < tables.length && !tables[c]) c++;
    const ta = a >= 0 ? tables[a] : null;
    const tc = c < tables.length ? tables[c] : null;
    if (ta && tc) {
      const la = this.stations[a] as number;
      const lc = this.stations[c] as number;
      const ww = a === i && c === i + 1 ? w : Math.min(1, Math.max(0, (la - l) / (la - lc)));
      return { t1: ta, t2: tc, w: ww };
    }
    const only = ta ?? tc;
    return only ? { t1: only, t2: only, w: 0 } : null;
  }
}
