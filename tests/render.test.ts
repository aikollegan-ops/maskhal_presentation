// Camera maths and the CPU version of the shader's per-pixel work (rendering checks 5.2.1 and 5.2.3).
import { describe, expect, it } from 'vitest';
import { PRESETS, buildRadialMap, buildRayTable, lookupRay, lorentzGamma, makeWormhole } from '../src/physics';
import {
  LC_MAX, LC_MIN, alphaOfDirection, apply3, lcFromSlider, skyDirectionWorld, skyMatrix, sliderFromLc, viewMatrix,
} from '../src/render/cameraMath';
import { renderGridImage, traceCpuFlightPixel, traceCpuPixel, type CpuView } from '../src/render/cpuRender';

const ellis = makeWormhole(PRESETS.ellis);
const map = buildRadialMap(ellis, 400);
const table = buildRayTable(ellis, map, 5, 1024);

describe('camera maths', () => {
  it('slider mapping covers both sides, never the throat itself, and round-trips', () => {
    expect(lcFromSlider(1)).toBeCloseTo(LC_MAX, 10);
    expect(lcFromSlider(-1)).toBeCloseTo(-LC_MAX, 10);
    expect(lcFromSlider(0)).toBe(LC_MIN);
    for (const x of [-0.9, -0.3, -0.01, 0.02, 0.5, 0.99]) expect(sliderFromLc(lcFromSlider(x))).toBeCloseTo(x, 10);
  });

  it('rotation matrices are orthonormal and yaw = pitch = 0 looks at the throat', () => {
    expect(apply3(viewMatrix(0, 0), [0, 0, -1])).toEqual([0, 0, -1]);
    const m = skyMatrix(0.7, 0.2);
    const v = apply3(m, [0.3, -0.4, 0.866]);
    expect(Math.hypot(...v)).toBeCloseTo(Math.hypot(0.3, -0.4, 0.866), 6);
  });
});

describe('CPU ray tracer (same steps as the shader)', () => {
  const view: CpuView = { width: 64, height: 48, fov: 1.1, yaw: 0, pitch: 0, skyTheta: 0, skyTilt: 0 };

  it('5.2.1: the centre of the view sees Sida B straight through; looking away sees Sida A undistorted', () => {
    const centre = traceCpuPixel(table, { ...view, width: 63, height: 47 }, 31, 23);
    expect(centre.side).toBe(-1);
    expect(centre.dir[2]).toBeCloseTo(1, 6);
    const away = traceCpuPixel(table, { ...view, width: 63, height: 47, yaw: Math.PI }, 31, 23);
    expect(away.side).toBe(1);
    expect(away.dir[2]).toBeCloseTo(1, 6); // undistorted: sky direction = viewing direction (+Z)
  });

  it('5.2.3: the coordinate grid is mirror-symmetric and changes continuously when the camera turns', () => {
    const img = renderGridImage(table, view);
    let asym = 0;
    for (let y = 0; y < view.height; y++) {
      for (let x = 0; x < view.width; x++) {
        const a = 4 * (y * view.width + x);
        const b = 4 * (y * view.width + (view.width - 1 - x));
        asym = Math.max(asym, Math.abs((img[a] as number) - (img[b] as number)));
      }
    }
    expect(asym).toBeLessThanOrEqual(2);
    // Turning by a tiny angle changes the image only a little (no seams or jumps).
    const turned = renderGridImage(table, { ...view, yaw: 1e-4 });
    let diff = 0;
    for (let i = 0; i < img.length; i++) diff += Math.abs((img[i] as number) - (turned[i] as number));
    expect(diff / img.length).toBeLessThan(1);
  });
});

describe('flight view (same steps as the flight shader)', () => {
  const view: CpuView = { width: 41, height: 31, fov: 1.2, yaw: 0, pitch: 0, skyTheta: 0, skyTilt: 0 };
  const near = 0.02;
  const tA = buildRayTable(ellis, map, near, 1024);
  const tB = buildRayTable(ellis, map, -near, 1024);

  it('with v = 0 the traveler on Sida A sees what the static camera sees', () => {
    for (const [x, y] of [[20, 15], [3, 4], [37, 28]] as const) {
      const a = traceCpuFlightPixel(table, view, 0, x, y);
      const b = traceCpuPixel(table, view, x, y);
      expect(a.side).toBe(b.side);
      for (let k = 0; k < 3; k++) expect(a.dir[k]).toBeCloseTo(b.dir[k] as number, 12);
    }
  });

  it('on Sida B, looking back at the throat equals the static camera there (mirror-corrected)', () => {
    const back = { ...view, yaw: Math.PI };
    for (const [x, y] of [[20, 15], [5, 9], [33, 22]] as const) {
      const a = traceCpuFlightPixel(tB, back, 0, x, y);
      const b = traceCpuPixel(tB, { ...view, cameraSide: -1 }, x, y);
      expect(a.side).toBe(b.side);
      for (let k = 0; k < 3; k++) expect(a.dir[k]).toBeCloseTo(b.dir[k] as number, 6);
    }
  });

  it('the view is continuous through the throat: just before and just after look almost the same', () => {
    let worst = 0;
    for (let y = 0; y < view.height; y += 3) {
      for (let x = 0; x < view.width; x += 3) {
        const a = traceCpuFlightPixel(tA, view, 0, x, y);
        const b = traceCpuFlightPixel(tB, view, 0, x, y);
        expect(a.side).toBe(b.side);
        worst = Math.max(worst, Math.hypot(a.dir[0] - b.dir[0], a.dir[1] - b.dir[1], a.dir[2] - b.dir[2]));
      }
    }
    expect(worst).toBeLessThan(0.1);
  });

  it('aberration: the forward pixel keeps its direction and gets D = √((1 + v)/(1 − v))', () => {
    const v = 0.6;
    const c = traceCpuFlightPixel(table, view, v, 20, 15);
    const s = traceCpuFlightPixel(table, view, 0, 20, 15);
    expect(c.side).toBe(s.side);
    for (let k = 0; k < 3; k++) expect(c.dir[k]).toBeCloseTo(s.dir[k] as number, 9);
    expect(c.D).toBeCloseTo(Math.sqrt(1.6 / 0.4), 9);
  });

  it('aberration off axis: the pixel looks up the static-frame direction with the same azimuth', () => {
    const v = 0.7;
    for (const [x, y] of [[33, 9], [4, 26], [28, 20]] as const) {
      // The traveler-frame direction of this pixel (yaw = pitch = 0, as in traceCpuFlightPixel).
      const t = Math.tan(view.fov / 2);
      const tx = (t * view.width) / view.height;
      const dc = [(((x + 0.5) / view.width) * 2 - 1) * tx, (1 - ((y + 0.5) / view.height) * 2) * t, -1];
      const n = Math.hypot(dc[0] as number, dc[1] as number, -1);
      const d = dc.map((q) => q / n) as [number, number, number];
      const cp = -d[2];
      const cs = (cp - v) / (1 - v * cp);
      const pl = Math.hypot(d[0], d[1]);
      const sn = Math.sqrt(1 - cs * cs);
      const ds: [number, number, number] = [(sn * d[0]) / pl, (sn * d[1]) / pl, -cs];
      const { side, psi } = lookupRay(table, alphaOfDirection(ds));
      const want = apply3(skyMatrix(0, 0), skyDirectionWorld(ds, side === 0 ? 0 : psi));
      const got = traceCpuFlightPixel(table, view, v, x, y);
      expect(got.side).toBe(side);
      for (let k = 0; k < 3; k++) expect(got.dir[k]).toBeCloseTo(want[k] as number, 9);
      expect(got.D).toBeCloseTo(1 / (lorentzGamma(v) * (1 - v * cp)), 12);
      // Aberration moves off-axis directions away from the direction of motion (cos θ < cos θ′).
      expect(cs).toBeLessThan(cp);
    }
  });
});
