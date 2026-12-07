// Camera maths and the CPU version of the shader's per-pixel work (rendering checks 5.2.1 and 5.2.3).
import { describe, expect, it } from 'vitest';
import { PRESETS, buildRadialMap, buildRayTable, makeWormhole } from '../src/physics';
import { LC_MAX, LC_MIN, apply3, lcFromSlider, skyMatrix, sliderFromLc, viewMatrix } from '../src/render/cameraMath';
import { renderGridImage, traceCpuPixel, type CpuView } from '../src/render/cpuRender';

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
