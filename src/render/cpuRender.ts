/**
 * CPU version of the ray tracer's per-pixel work, with the coordinate-grid sky. Used at build time
 * for the static fallback image (brief §7: no WebGL2) and in tests. It follows the fragment
 * shader step by step: viewing direction → α → table lookup (side, ψ) → sky direction.
 */
import { aberrationCos, dopplerFactor, lookupRay, type RayTable } from '../physics';
import { alphaOfDirection, apply3, skyDirectionWorld, skyMatrix, viewMatrix } from './cameraMath';

export interface CpuView {
  readonly width: number;
  readonly height: number;
  /** Field of view across the shorter side (radians). */
  readonly fov: number;
  readonly yaw: number;
  readonly pitch: number;
  readonly skyTheta: number;
  readonly skyTilt: number;
  /** Side of the static camera (default +1). On Sida B the shader mirrors x (see RayTracerView.draw). */
  readonly cameraSide?: 1 | -1;
}

type Vec3 = [number, number, number];

/** Sky-frame direction seen by pixel (px, py) (pixel centres, y down), and the side it comes from. */
export function traceCpuPixel(
  table: Pick<RayTable, 'segments' | 'psi' | 'side'>,
  v: CpuView,
  px: number,
  py: number,
): { side: number; dir: Vec3 } {
  const t = Math.tan(v.fov / 2);
  const tx = v.width >= v.height ? (t * v.width) / v.height : t;
  const ty = v.width >= v.height ? t : (t * v.height) / v.width;
  const ux = ((px + 0.5) / v.width) * 2 - 1;
  const uy = 1 - ((py + 0.5) / v.height) * 2;
  const dc: Vec3 = [ux * tx, uy * ty, -1];
  const n = Math.hypot(...dc);
  const d0 = apply3(viewMatrix(v.yaw, v.pitch), [dc[0] / n, dc[1] / n, dc[2] / n]);
  const d: Vec3 = (v.cameraSide ?? 1) < 0 ? [-d0[0], d0[1], d0[2]] : d0;
  const { side, psi } = lookupRay(table, alphaOfDirection(d));
  const sky = skyDirectionWorld(d, side === 0 ? 0 : psi);
  return { side, dir: apply3(skyMatrix(v.skyTheta, v.skyTilt), sky) };
}

/**
 * The flight shader's per-pixel work for one table: traveler's frame (yaw = pitch = 0 looks along the
 * motion, towards decreasing l) → aberration with speed v → the table's world frame (z flipped on
 * Sida B) → lookup. Returns the sky direction, side and Doppler factor D.
 */
export function traceCpuFlightPixel(
  table: Pick<RayTable, 'segments' | 'psi' | 'side' | 'cameraSide'>,
  v: Omit<CpuView, 'cameraSide'>,
  speed: number,
  px: number,
  py: number,
): { side: number; dir: Vec3; D: number } {
  const t = Math.tan(v.fov / 2);
  const tx = v.width >= v.height ? (t * v.width) / v.height : t;
  const ty = v.width >= v.height ? t : (t * v.height) / v.width;
  const ux = ((px + 0.5) / v.width) * 2 - 1;
  const uy = 1 - ((py + 0.5) / v.height) * 2;
  const dc: Vec3 = [ux * tx, uy * ty, -1];
  const n = Math.hypot(...dc);
  let d = apply3(viewMatrix(v.yaw, v.pitch), [dc[0] / n, dc[1] / n, dc[2] / n]);
  let D = 1;
  if (speed > 0) {
    // Motion along −z in the traveler's frame.
    const cp = -d[2];
    const cs = aberrationCos(cp, speed);
    const perp: Vec3 = [d[0], d[1], 0];
    const pl = Math.hypot(perp[0], perp[1]);
    const sn = Math.sqrt(Math.max(0, 1 - cs * cs));
    d = pl > 1e-12 ? [(sn * perp[0]) / pl, (sn * perp[1]) / pl, -cs] : [0, 0, -cs];
    D = dopplerFactor(cp, speed);
  }
  const dw: Vec3 = [d[0], d[1], d[2] * table.cameraSide];
  const { side, psi } = lookupRay(table, alphaOfDirection(dw));
  const sky = skyDirectionWorld(dw, side === 0 ? 0 : psi);
  return { side, dir: apply3(skyMatrix(v.skyTheta, v.skyTilt), sky), D };
}

const STEP = Math.PI / 12;

function lineStrength(q: Vec3, w: number): number {
  const lat = Math.asin(Math.max(-1, Math.min(1, q[1])));
  const lon = Math.atan2(q[2], q[0]);
  const frac = (x: number): number => x - Math.floor(x);
  const dLat = Math.abs(frac(lat / STEP + 0.5) - 0.5) * STEP;
  const dLon = Math.abs(frac(lon / STEP + 0.5) - 0.5) * STEP * Math.cos(lat);
  const smooth = (a: number, b: number, x: number): number => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const l = Math.max(1 - smooth(0.6 * w, 1.6 * w, dLat), 1 - smooth(0.6 * w, 1.6 * w, dLon)) * 0.75;
  const eq = 1 - smooth(0.6 * w, 2.4 * w, Math.abs(lat));
  return Math.min(1, Math.max(l, eq));
}

/** RGBA image of the coordinate-grid sky (same colours as the shader's grid mode). */
export function renderGridImage(table: Pick<RayTable, 'segments' | 'psi' | 'side'>, v: CpuView): Uint8ClampedArray {
  const { width, height } = v;
  const dirs = new Float64Array(width * height * 3);
  const sides = new Int8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const { side, dir } = traceCpuPixel(table, v, x, y);
      const i = y * width + x;
      dirs.set(dir, 3 * i);
      sides[i] = side;
    }
  }
  const out = new Uint8ClampedArray(width * height * 4);
  const at = (i: number): Vec3 => [dirs[3 * i] as number, dirs[3 * i + 1] as number, dirs[3 * i + 2] as number];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const q = at(i);
      // Central differences for the pixel footprint (the shader uses dFdx/dFdy).
      const qx0 = at(x > 0 ? i - 1 : i);
      const qx1 = at(x + 1 < width ? i + 1 : i);
      const qy0 = at(y > 0 ? i - width : i);
      const qy1 = at(y + 1 < height ? i + width : i);
      const dist = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      const w = Math.max(dist(qx0, qx1) / 2, dist(qy0, qy1) / 2, 1e-5);
      const wc = Math.min(w, 0.035);
      const side = sides[i] as number;
      let rgb: Vec3 = [0, 0, 0];
      if (side !== 0) {
        const g = lineStrength(q, wc);
        const bg: Vec3 = side > 0 ? [0.02, 0.035, 0.07] : [0.07, 0.04, 0.015];
        const fg: Vec3 = side > 0 ? [0.45, 0.72, 1.0] : [1.0, 0.72, 0.36];
        rgb = [bg[0] + (fg[0] - bg[0]) * g, bg[1] + (fg[1] - bg[1]) * g, bg[2] + (fg[2] - bg[2]) * g];
      }
      out[4 * i] = Math.round(255 * rgb[0]);
      out[4 * i + 1] = Math.round(255 * rgb[1]);
      out[4 * i + 2] = Math.round(255 * rgb[2]);
      out[4 * i + 3] = 255;
    }
  }
  return out;
}
