import { describe, expect, it } from 'vitest';
import { PRESETS } from '../src/physics';
import { axisExponent, niceTicks, tickLabel } from '../src/ui/plot';
import { negativeIntervals } from '../src/ui/sections/exotic';
import { Store } from '../src/ui/state';

describe('plot helpers', () => {
  it('niceTicks gives round steps covering the range', () => {
    expect(niceTicks(0, 10, 5)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(niceTicks(1, 8, 6)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(niceTicks(-0.06, 0.02, 4)).toEqual([-0.06, -0.04, -0.02, 0, 0.02]);
  });
  it('tickLabel uses decimal comma and true minus', () => {
    expect(tickLabel(-0.04, 0.02)).toBe('−0,04');
    expect(tickLabel(2, 1)).toBe('2');
  });
  it('axisExponent factors out only very large or small scales', () => {
    expect(axisExponent(0.04)).toBe(0);
    expect(axisExponent(4.8e36)).toBe(36);
    expect(axisExponent(0)).toBe(0);
  });
  it('negativeIntervals finds the NEC-violating region', () => {
    expect(negativeIntervals([0, 1, 2, 3], [-1, -1, 1, 1])).toEqual([[0, 1.5]]);
    expect(negativeIntervals([0, 1, 2], [-1, -1, -1])).toEqual([[0, 2]]);
    expect(negativeIntervals([0, 1], [1, 1])).toEqual([]);
  });
});

describe('Store', () => {
  it('keeps the last valid wormhole when parameters become invalid', () => {
    const s = new Store();
    s.set({ params: PRESETS.positiveThroatDensity });
    expect(s.valid).toBe(true);
    const good = s.effective;
    s.set({ params: PRESETS.invalidNoFlareOut });
    expect(s.valid).toBe(false);
    expect(s.current.report.failed).toBe('flareOut');
    expect(s.effective).toBe(good);
    s.set({ params: PRESETS.ellis });
    expect(s.valid).toBe(true);
    expect(s.effective.params).toEqual(PRESETS.ellis);
  });
  it('every preset except the invalid one is valid', () => {
    for (const [id, p] of Object.entries(PRESETS)) {
      expect(new Store({ params: p }).valid).toBe(id !== 'invalidNoFlareOut');
    }
  });
  it('batches notifications', () => {
    const queued: (() => void)[] = [];
    const s = new Store({}, (cb) => { queued.push(cb); });
    let n = 0;
    s.subscribe(() => n++);
    s.set({ r0SI: 10 });
    s.set({ unit: 'si' });
    for (const cb of queued) cb();
    expect(n).toBe(1);
  });
  it('builds a geometry table for the effective wormhole (l axis)', () => {
    const t = new Store().geometryTable();
    expect(t.l.length).toBeGreaterThan(100);
  });
});

describe('M3 helpers', () => {
  it('necSummary: whole surface, only near the throat, or partial', async () => {
    const { necSummary } = await import('../src/ui/sections/form');
    expect(necSummary([-1, -0.5, -0.1], [1, 2, 3])).toEqual({ kind: 'all' });
    expect(necSummary([-1, -0.5, 0.2, 0.3], [1, 2, 3, 4])).toEqual({ kind: 'until', r: 2.5 });
    expect(necSummary([-1, 0.5, -0.2], [1, 2, 3])).toEqual({ kind: 'partial' });
  });
  it('decimate keeps first and last sample and at most the requested count', async () => {
    const { decimate } = await import('../src/ui/sections/banor');
    const a = Array.from({ length: 1000 }, (_, i) => i);
    const d = decimate(a, 100);
    expect(d).toHaveLength(100);
    expect(d[0]).toBe(0);
    expect(d[99]).toBe(999);
    expect(decimate([1, 2, 3], 100)).toEqual([1, 2, 3]);
  });
  it('Store.radialMap is cached per wormhole and reaches |l| = 400', () => {
    const s = new Store();
    const m = s.radialMap();
    expect(s.radialMap()).toBe(m);
    expect(m.lMax).toBeGreaterThanOrEqual(400);
    s.set({ params: PRESETS.ellis });
    expect(s.radialMap()).not.toBe(m);
  });
});

describe('Store defaults and Schwarzschild flag', () => {
  it('starts on the Morris–Thorne preset; choosing a wormhole clears the Schwarzschild view', () => {
    const s = new Store(undefined, (f) => f());
    expect(s.state.params).toEqual(PRESETS.mtWithMass);
    s.set({ schwarzschild: true });
    expect(s.state.schwarzschild).toBe(true);
    s.set({ params: PRESETS.ellis });
    expect(s.state.schwarzschild).toBe(false);
  });
});
