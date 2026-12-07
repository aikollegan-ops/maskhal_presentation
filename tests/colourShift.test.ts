// Black-body colour shift (CPU mirror of the shader's shiftColor).
import { describe, expect, it } from 'vitest';
import { CHANNEL_NM, colourTemperature, planckLambda, shiftColour } from '../src/render/colourShift';

const bb = (T: number, k = 1): [number, number, number] =>
  CHANNEL_NM.map((l) => k * planckLambda(l, T)) as [number, number, number];

describe('black-body colour shift', () => {
  it('recovers the temperature of an exact black-body pixel', () => {
    for (const T of [2000, 3500, 5800, 10000, 30000]) {
      expect(colourTemperature(bb(T, 0.5 / planckLambda(550, T))) / T).toBeCloseTo(1, 3);
    }
  });

  it('D = 1 changes nothing', () => {
    expect(shiftColour(bb(5800, 3), 1)).toEqual(bb(5800, 3));
  });

  it('shifting a black body by D gives the black body at D·T, brightness included', () => {
    for (const [T, D] of [[5800, 1.36], [5800, 0.5], [3000, 4.17], [9000, 0.23]] as const) {
      const k = 1 / planckLambda(550, T);
      const got = shiftColour(bb(T, k), D);
      const want = bb(T * D, k);
      for (let i = 0; i < 3; i++) expect((got[i] as number) / (want[i] as number)).toBeCloseTo(1, 3);
    }
  });

  it('two shifts compose: shift(shift(c, D1), D2) = shift(c, D1·D2)', () => {
    const c = bb(5000, 1 / planckLambda(550, 5000));
    const a = shiftColour(shiftColour(c, 1.5), 0.6);
    const b = shiftColour(c, 0.9);
    for (let i = 0; i < 3; i++) expect((a[i] as number) / (b[i] as number)).toBeCloseTo(1, 3);
  });
});
